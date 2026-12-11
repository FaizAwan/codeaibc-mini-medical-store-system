/* Sales (POS): pick medicines, build a cart, complete sale.
   Deducts stock FEFO, blocks expired stock, shows printable receipt. */
(async function () {
  await DB.init();
  const user = Auth.guard(['owner', 'salesman']);
  if (!user) return;
  App.renderLayout(user, 'Sales (POS)');
  const esc = App.escapeHtml, money = App.money;

  let cart = []; // [{ medicineId, name, price, qty }]

  const page = document.getElementById('page-content');
  page.innerHTML = `
    <div class="two-col">
      <div class="card">
        <div class="card-head"><h3>Medicines</h3></div>
        <div class="toolbar"><input type="search" id="search" placeholder="Search medicine..."></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Price</th><th>Usable stock</th><th></th></tr></thead>
          <tbody id="med-rows"></tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Current sale</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Item</th><th>Qty</th><th>Amount</th><th></th></tr></thead>
          <tbody id="cart-rows"></tbody>
        </table></div>
        <p class="total-line">Total: <span id="cart-total">0.00</span></p>
        <div class="form-actions">
          <button class="btn btn-primary" id="complete-btn">Complete sale</button>
          <button class="btn" id="clear-btn">Clear</button>
        </div>
        <p class="error" id="pos-error"></p>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Sales history</h3></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Invoice</th><th>Items</th><th>Total</th><th></th></tr></thead>
        <tbody id="sale-rows"></tbody>
      </table></div>
    </div>
    <div id="receipt-area" class="card" style="display:none"></div>`;

  function drawMeds() {
    const q = document.getElementById('search').value;
    const list = DB.all('medicines').filter(m => App.matches(m.name, q));
    document.getElementById('med-rows').innerHTML = list.map(m => {
      const stock = DB.usableStock(m.id);
      return `<tr>
        <td>${esc(m.name)}</td><td>${money(m.price)}</td><td>${stock}</td>
        <td><button class="btn btn-sm btn-primary" data-add="${m.id}" ${stock <= 0 ? 'disabled' : ''}>Add</button></td>
      </tr>`;
    }).join('') || '<tr><td colspan="4" class="empty">No medicines found</td></tr>';
  }

  function drawCart() {
    const rows = cart.map((c, i) => `<tr>
      <td>${esc(c.name)}</td>
      <td><input type="number" min="1" value="${c.qty}" data-qty="${i}" style="width:80px"></td>
      <td>${money(c.qty * c.price)}</td>
      <td><button class="btn btn-sm btn-danger" data-remove="${i}">x</button></td></tr>`).join('');
    document.getElementById('cart-rows').innerHTML = rows || '<tr><td colspan="4" class="empty">Cart is empty</td></tr>';
    const total = cart.reduce((s, c) => s + c.qty * c.price, 0);
    document.getElementById('cart-total').textContent = money(total);
  }

  function drawHistory() {
    const sales = DB.all('sales').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    document.getElementById('sale-rows').innerHTML = sales.map(s => `<tr>
      <td>${esc(String(s.date).slice(0, 16).replace('T', ' '))}</td><td>${esc(s.invoice)}</td>
      <td>${(s.items || []).length}</td><td>${money(s.total)}</td>
      <td><button class="btn btn-sm" data-receipt="${s.id}">Receipt</button></td></tr>`).join('')
      || '<tr><td colspan="5" class="empty">No sales yet</td></tr>';
  }

  function receiptHtml(sale) {
    const lines = (sale.items || []).map(it =>
      `<tr><td>${esc(it.name)}</td><td>${it.qty}</td><td>${money(it.price)}</td><td>${money(it.qty * it.price)}</td></tr>`).join('');
    return `
      <div class="card-head no-print"><h3>Receipt</h3>
        <button class="btn btn-primary" id="print-receipt">🖨️ Print receipt</button></div>
      <div id="receipt">
        <h2>PharmaCare</h2>
        <p class="muted">Invoice: ${esc(sale.invoice)} &nbsp;|&nbsp; ${esc(new Date(sale.date).toLocaleString())}</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
          <tbody>${lines}</tbody>
        </table></div>
        <p class="total-line">Total: ${money(sale.total)}</p>
        <p class="muted">Thank you for choosing PharmaCare.</p>
      </div>`;
  }

  function showReceipt(id) {
    const sale = DB.find('sales', id);
    if (!sale) return;
    const area = document.getElementById('receipt-area');
    area.innerHTML = receiptHtml(sale);
    area.style.display = 'block';
    document.getElementById('print-receipt').onclick = App.printReport;
    area.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function addToCart(medicineId) {
    const m = DB.find('medicines', medicineId);
    if (!m) return;
    const line = cart.find(c => c.medicineId === medicineId);
    const stock = DB.usableStock(medicineId);
    const nextQty = (line ? line.qty : 0) + 1;
    if (nextQty > stock) { setError('Not enough usable stock for ' + m.name + '.'); return; }
    if (line) line.qty = nextQty;
    else cart.push({ medicineId, name: m.name, price: Number(m.price), qty: 1 });
    setError('');
    drawCart();
  }

  function setError(msg) { document.getElementById('pos-error').textContent = msg; }

  document.getElementById('search').addEventListener('input', drawMeds);
  document.getElementById('med-rows').addEventListener('click', e => {
    if (e.target.dataset.add) addToCart(e.target.dataset.add);
  });
  document.getElementById('cart-rows').addEventListener('click', e => {
    if (e.target.dataset.remove !== undefined) {
      cart.splice(Number(e.target.dataset.remove), 1);
      drawCart();
    }
  });
  document.getElementById('cart-rows').addEventListener('change', e => {
    if (e.target.dataset.qty !== undefined) {
      const c = cart[Number(e.target.dataset.qty)];
      const qty = Math.floor(Number(e.target.value));
      if (!qty || qty < 1) { setError('Quantity must be at least 1.'); drawCart(); return; }
      if (qty > DB.usableStock(c.medicineId)) {
        setError('Only ' + DB.usableStock(c.medicineId) + ' usable units of ' + c.name + ' in stock.');
        drawCart(); return;
      }
      c.qty = qty; setError(''); drawCart();
    }
  });
  document.getElementById('clear-btn').onclick = () => { cart = []; setError(''); drawCart(); };
  document.getElementById('complete-btn').onclick = () => {
    if (!cart.length) { setError('Add at least one medicine.'); return; }
    try {
      const sale = DB.recordSale(cart.map(c => ({ medicineId: c.medicineId, name: c.name, qty: c.qty, price: c.price })));
      cart = [];
      setError('');
      drawCart(); drawMeds(); drawHistory();
      showReceipt(sale.id);
    } catch (err) {
      setError(err.message);
    }
  };
  document.getElementById('sale-rows').addEventListener('click', e => {
    if (e.target.dataset.receipt) showReceipt(e.target.dataset.receipt);
  });

  drawMeds(); drawCart(); drawHistory();
})();