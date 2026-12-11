/* ===========================================================
   DB: all data lives in localStorage under one key.
   Tables: users, medicines, batches, suppliers, purchases, sales
   =========================================================== */
const DB = (function () {
  const KEY = 'pharmacy_db_v1';

  /* ---------- Helpers ---------- */
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function addDays(days) {
    const d = new Date(); d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  /* ---------- Password hashing (SHA-256 + salt, Web Crypto) ---------- */
  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function hashPassword(password, salt) {
    return sha256(salt + ':' + password);
  }

  /* ---------- Storage ---------- */
  function read() {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  }
  function write(data) { localStorage.setItem(KEY, JSON.stringify(data)); }

  /* ---------- Init with demo data ---------- */
  async function init() {
    if (read()) return;
    const salt1 = uid(), salt2 = uid();
    const data = {
      users: [
        { id: uid(), username: 'owner', name: 'Store Owner', role: 'owner', salt: salt1, passwordHash: await hashPassword('owner123', salt1) },
        { id: uid(), username: 'salesman', name: 'Sam Salesman', role: 'salesman', salt: salt2, passwordHash: await hashPassword('sales123', salt2) }
      ],
      suppliers: [
        { id: 'sup1', name: 'MediCore Pharma', phone: '0300-1111111', address: 'Lahore' },
        { id: 'sup2', name: 'HealthPlus Distributors', phone: '0321-2222222', address: 'Karachi' }
      ],
      medicines: [
        { id: 'med1', name: 'Paracetamol 500mg', category: 'Pain relief', unit: 'Tablet', price: 2.5, reorderLevel: 50 },
        { id: 'med2', name: 'Amoxicillin 250mg', category: 'Antibiotic', unit: 'Capsule', price: 8, reorderLevel: 30 },
        { id: 'med3', name: 'Cough Syrup 100ml', category: 'Cough & Cold', unit: 'Bottle', price: 4.5, reorderLevel: 20 },
        { id: 'med4', name: 'Vitamin C 1000mg', category: 'Vitamins', unit: 'Tablet', price: 1.8, reorderLevel: 40 }
      ],
      batches: [
        { id: uid(), medicineId: 'med1', batchNo: 'PCM-001', quantity: 200, expiryDate: addDays(400), supplierId: 'sup1', costPrice: 1.5 },
        { id: uid(), medicineId: 'med2', batchNo: 'AMX-010', quantity: 12, expiryDate: addDays(200), supplierId: 'sup2', costPrice: 5 },
        { id: uid(), medicineId: 'med3', batchNo: 'CSY-778', quantity: 60, expiryDate: addDays(-20), supplierId: 'sup1', costPrice: 3 },
        { id: uid(), medicineId: 'med4', batchNo: 'VTC-332', quantity: 90, expiryDate: addDays(25), supplierId: 'sup2', costPrice: 1 }
      ],
      purchases: [],
      sales: []
    };
    write(data);
  }

  /* ---------- Generic CRUD ---------- */
  function all(table) { return read()[table]; }
  function find(table, id) { return all(table).find(r => r.id === id) || null; }
  function insert(table, record) {
    const data = read();
    record.id = record.id || uid();
    data[table].push(record);
    write(data);
    return record;
  }
  function update(table, id, changes) {
    const data = read();
    const i = data[table].findIndex(r => r.id === id);
    if (i === -1) return null;
    data[table][i] = Object.assign({}, data[table][i], changes, { id });
    write(data);
    return data[table][i];
  }
  function remove(table, id) {
    const data = read();
    data[table] = data[table].filter(r => r.id !== id);
    write(data);
  }
  function saveAll(data) { write(data); }

  /* ---------- Stock logic ---------- */
  // Status of a batch: 'expired' | 'soon' (within 30 days) | 'ok'
  function batchStatus(batch) {
    if (!batch.expiryDate) return 'ok';
    if (batch.expiryDate < today()) return 'expired';
    if (batch.expiryDate <= addDays(30)) return 'soon';
    return 'ok';
  }
  // Total usable stock of a medicine (expired batches are NOT usable)
  function usableStock(medicineId) {
    return all('batches')
      .filter(b => b.medicineId === medicineId && batchStatus(b) !== 'expired')
      .reduce((s, b) => s + Number(b.quantity), 0);
  }
  function totalStock(medicineId) {
    return all('batches').filter(b => b.medicineId === medicineId).reduce((s, b) => s + Number(b.quantity), 0);
  }
  // Take quantity from usable batches, earliest expiry first (FEFO). Returns the
  // list of {batchId, batchNo, qty, costPrice} actually taken, or null if not enough stock.
  // Nothing is saved unless the full quantity is available.
  function takeStock(medicineId, qty) {
    const data = read();
    const usable = data.batches
      .filter(b => b.medicineId === medicineId && batchStatus(b) !== 'expired' && Number(b.quantity) > 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    const available = usable.reduce((s, b) => s + Number(b.quantity), 0);
    if (available < qty) return null;
    let need = qty;
    const taken = [];
    for (const b of usable) {
      if (need <= 0) break;
      const take = Math.min(need, Number(b.quantity));
      b.quantity = Number(b.quantity) - take;
      need -= take;
      taken.push({ batchId: b.id, batchNo: b.batchNo, qty: take, costPrice: Number(b.costPrice || 0) });
    }
    write(data);
    return taken;
  }

  // Add a purchase: creates a new batch with the received quantity, records expense.
  // Returns the batch. Throws if data is invalid.
  function receivePurchase(p) {
    const batch = insert('batches', {
      medicineId: p.medicineId,
      batchNo: p.batchNo,
      supplierId: p.supplierId || '',
      quantity: Number(p.quantity),
      costPrice: Number(p.costPrice || 0),
      expiryDate: p.expiryDate
    });
    insert('purchases', {
      date: new Date().toISOString(),
      invoice: 'PUR-' + Date.now().toString(36).toUpperCase(),
      supplierId: p.supplierId || '',
      medicineId: p.medicineId,
      batchId: batch.id,
      batchNo: p.batchNo,
      quantity: Number(p.quantity),
      costPrice: Number(p.costPrice || 0),
      total: Number(p.quantity) * Number(p.costPrice || 0)
    });
    return batch;
  }

  // Record a sale. items: [{medicineId, name, qty, price}]. Deducts stock (FEFO),
  // stores cost price per item so profit can be calculated. Returns the sale or throws.
  function recordSale(items) {
    // 1) Validate everything first so a failure never leaves partial stock changes
    for (const it of items) {
      const m = find('medicines', it.medicineId);
      if (!m) throw new Error('Medicine not found.');
      if (usableStock(it.medicineId) < it.qty) {
        throw new Error('Not enough usable stock for ' + m.name + '. Expired batches cannot be sold.');
      }
    }
    // 2) Deduct stock and build the sale lines with cost prices
    const lines = [];
    for (const it of items) {
      const taken = takeStock(it.medicineId, it.qty);
      if (!taken) throw new Error('Stock changed while selling. Please try again.');
      const costTotal = taken.reduce((s, t) => s + t.qty * t.costPrice, 0);
      lines.push({
        medicineId: it.medicineId,
        name: it.name,
        qty: it.qty,
        price: Number(it.price),
        costPrice: it.qty ? costTotal / it.qty : 0,
        batches: taken.map(t => ({ batchNo: t.batchNo, qty: t.qty }))
      });
    }
    const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
    return insert('sales', {
      date: new Date().toISOString(),
      invoice: 'INV-' + Date.now().toString(36).toUpperCase(),
      items: lines,
      total: total
    });
  }

  /* ---------- Analytics helpers (used by the dashboard) ---------- */
  // Sum of stock value at cost (quantity * cost price) for non-expired batches
  function stockValue() {
    return all('batches')
      .filter(b => batchStatus(b) !== 'expired')
      .reduce((s, b) => s + Number(b.quantity) * Number(b.costPrice || 0), 0);
  }
  // Total expenses = all purchases recorded
  function totalExpenses() {
    return all('purchases').reduce((s, p) => s + Number(p.total || 0), 0);
  }
  // Profit for one sale = sum of (selling price - cost price) per item.
  // Sales without items (older records) contribute 0 profit.
  function saleProfit(sale) {
    return (sale.items || []).reduce((s, it) => {
      const cost = Number(it.costPrice || 0);
      return s + (Number(it.price) - cost) * Number(it.qty);
    }, 0);
  }
  // Units sold per medicine, sorted by units (best sellers first)
  function bestSellers(limit) {
    const map = {};
    all('sales').forEach(sale => {
      (sale.items || []).forEach(it => {
        if (!map[it.medicineId]) map[it.medicineId] = { medicineId: it.medicineId, name: it.name || '?', units: 0, revenue: 0 };
        map[it.medicineId].units += Number(it.qty);
        map[it.medicineId].revenue += Number(it.price) * Number(it.qty);
      });
    });
    return Object.values(map).sort((a, b) => b.units - a.units).slice(0, limit || 5);
  }

  return {
    init, all, find, insert, update, remove, saveAll, read,
    hashPassword, uid, today, addDays, batchStatus, usableStock, totalStock, takeStock,
    receivePurchase, recordSale,
    stockValue, totalExpenses, saleProfit, bestSellers
  };
})();