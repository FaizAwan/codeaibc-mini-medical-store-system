/* Purchases: receive stock from suppliers. Creates a batch (batch no., expiry)
   so stock increases, and records the purchase as an expense. Owner only. */
(async function () {
  await DB.init();
  const user = Auth.guard(['owner']);
  if (!user) return;
  App.renderLayout(user, 'Purchases');
  const esc = App.escapeHtml, money = App.money;

  const page = document.getElementById('page-content');
  page.innerHTML = `
    <div class="card">
      <div class="card-head"><h3>Receive new stock</h3></div>
      <form id="purchase-form" novalidate>
        <div class="form-grid" id="purchase-fields"></div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Receive stock</button>
        </div>
        <p class="error" id="purchase-error" role="alert"></p>
      </form>
    </div>
    <div class="card">
      <div class="toolbar">
        <input type="search" id="search" placeholder="Search by invoice, medicine or batch...">
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Invoice</th><th>Medicine</th><th>Supplier</th><th>Batch</th><th>Qty</th><th>Cost</th><th>Total</th></tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
    </div>`;

  function options(list, labelFn, selectedId) {
    return list.map(x => `<option value="${x.id}" ${x.id === selectedId ? 'selected' : ''}>${esc(labelFn(x))}</option>`).join('');
  }

  function drawFields() {
    document.getElementById('purchase-fields').innerHTML = `
      <div><label>Medicine</label><select name="medicineId" required>${options(DB.all('medicines'), m => m.name)}</select></div>
      <div><label>Supplier</label><select name="supplierId">${options(DB.all('suppliers'), s => s.name)}</select></div>
      <div><label>Batch number</label><input name="batchNo" required></div>
      <div><label>Quantity received</label><input name="quantity" type="number" min="1" required></div>
      <div><label>Cost price (per unit)</label><input name="costPrice" type="number" step="0.01" min="0" required></div>
      <div><label>Expiry date</label><input name="expiryDate" type="date" required></div>`;
  }

  function drawRows() {
    const q = document.getElementById('search').value;
    const list = DB.all('purchases')
      .map(p => ({ p, m: DB.find('medicines', p.medicineId), s: DB.find('suppliers', p.supplierId) }))
      .filter(r => App.matches(r.p.invoice + ' ' + (r.m && r.m.name) + ' ' + r.p.batchNo, q))
      .sort((a, b) => String(b.p.date).localeCompare(String(a.p.date)));
    document.getElementById('rows').innerHTML = list.map(({ p, m, s }) => `<tr>
      <td>${esc(String(p.date).slice(0, 10))}</td><td>${esc(p.invoice)}</td>
      <td>${esc(m ? m.name : '?')}</td><td>${esc(s ? s.name : '-')}</td>
      <td>${esc(p.batchNo)}</td><td>${p.quantity}</td><td>${money(p.costPrice)}</td><td>${money(p.total)}</td></tr>`).join('')
      || '<tr><td colspan="8" class="empty">No purchases yet</td></tr>';
  }

  document.getElementById('purchase-form').addEventListener('submit', e => {
    e.preventDefault();
    const err = document.getElementById('purchase-error');
    const d = Object.fromEntries(new FormData(e.target).entries());
    try {
      if (!d.medicineId) throw new Error('Choose a medicine.');
      if (!d.batchNo || !d.batchNo.trim()) throw new Error('Batch number is required.');
      if (!(Number(d.quantity) > 0)) throw new Error('Quantity must be greater than zero.');
      if (Number(d.costPrice) < 0) throw new Error('Cost price cannot be negative.');
      if (!d.expiryDate) throw new Error('Expiry date is required.');
      if (d.expiryDate < DB.today()) throw new Error('Expiry date is already past. Cannot receive expired stock.');
      DB.receivePurchase({
        medicineId: d.medicineId, supplierId: d.supplierId || '',
        batchNo: d.batchNo.trim(), quantity: Number(d.quantity),
        costPrice: Number(d.costPrice), expiryDate: d.expiryDate
      });
      err.textContent = '';
      e.target.reset();
      drawFields();
      drawRows();
      alert('Stock received and added to inventory.');
    } catch (ex) {
      err.textContent = ex.message;
    }
  });

  document.getElementById('search').addEventListener('input', drawRows);
  drawFields();
  drawRows();
})();