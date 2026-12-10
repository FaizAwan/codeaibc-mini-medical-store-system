/* Batches & expiry: add, edit, delete, search. Owner only. */
(async function () {
  await DB.init();
  const user = Auth.guard(['owner']);
  if (!user) return;
  App.renderLayout(user, 'Batches & Expiry');
  const esc = App.escapeHtml;

  const page = document.getElementById('page-content');
  page.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <input type="search" id="search" placeholder="Search by medicine, batch no. or supplier...">
        <button class="btn btn-primary" id="add-btn">+ Add batch</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Medicine</th><th>Batch no.</th><th>Supplier</th><th>Quantity</th><th>Cost</th><th>Expiry</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
    </div>`;

  function options(list, selected, labelFn) {
    return list.map(x => `<option value="${x.id}" ${x.id === selected ? 'selected' : ''}>${esc(labelFn(x))}</option>`).join('');
  }

  function fields(b = {}) {
    const meds = DB.all('medicines'), sups = DB.all('suppliers');
    return `
      <div class="form-grid">
        <div><label>Medicine</label><select name="medicineId" required>${options(meds, b.medicineId, m => m.name)}</select></div>
        <div><label>Batch number</label><input name="batchNo" required value="${esc(b.batchNo || '')}"></div>
        <div><label>Supplier</label><select name="supplierId">${options(sups, b.supplierId, s => s.name)}</select></div>
        <div><label>Quantity</label><input name="quantity" type="number" min="0" required value="${b.quantity ?? ''}"></div>
        <div><label>Cost price</label><input name="costPrice" type="number" step="0.01" min="0" value="${b.costPrice ?? 0}"></div>
        <div><label>Expiry date</label><input name="expiryDate" type="date" required value="${b.expiryDate || ''}"></div>
      </div>`;
  }

  function validate(d) {
    if (!d.medicineId) throw new Error('Choose a medicine.');
    if (!d.batchNo || !d.batchNo.trim()) throw new Error('Batch number is required.');
    if (Number(d.quantity) < 0) throw new Error('Quantity cannot be negative.');
    if (!d.expiryDate) throw new Error('Expiry date is required.');
    return {
      medicineId: d.medicineId, batchNo: d.batchNo.trim(), supplierId: d.supplierId || '',
      quantity: Number(d.quantity), costPrice: Number(d.costPrice || 0), expiryDate: d.expiryDate
    };
  }

  function statusBadge(b) {
    const s = DB.batchStatus(b);
    if (s === 'expired') return '<span class="badge badge-expired">EXPIRED</span>';
    if (s === 'soon') return '<span class="badge badge-soon">Expiring soon</span>';
    return '<span class="badge badge-ok">OK</span>';
  }

  function draw() {
    const q = document.getElementById('search').value;
    const rows = DB.all('batches')
      .map(b => ({ b, m: DB.find('medicines', b.medicineId), s: DB.find('suppliers', b.supplierId) }))
      .filter(r => App.matches((r.m && r.m.name) + ' ' + r.b.batchNo + ' ' + (r.s && r.s.name), q))
      .sort((a, b) => a.b.expiryDate.localeCompare(b.b.expiryDate));
    document.getElementById('rows').innerHTML = rows.map(({ b, m, s }) => {
      const st = DB.batchStatus(b);
      const cls = st === 'expired' ? 'row-expired' : '';
      return `<tr class="${cls}">
        <td>${esc(m ? m.name : '?')}</td><td>${esc(b.batchNo)}</td><td>${esc(s ? s.name : '-')}</td>
        <td>${b.quantity}</td><td>${Number(b.costPrice || 0).toFixed(2)}</td><td>${esc(b.expiryDate)}</td>
        <td>${statusBadge(b)}</td>
        <td class="actions">
          <button class="btn btn-sm" data-edit="${b.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-del="${b.id}">Delete</button></td>
      </tr>`;
    }).join('') || '<tr><td colspan="8" class="empty">No batches found</td></tr>';
  }

  document.getElementById('search').addEventListener('input', draw);
  document.getElementById('add-btn').onclick = () => {
    if (!DB.all('medicines').length) { alert('Add a medicine first.'); return; }
    App.openModal('Add batch', fields(), d => { DB.insert('batches', validate(d)); draw(); });
  };
  document.getElementById('rows').addEventListener('click', e => {
    const edit = e.target.dataset.edit, del = e.target.dataset.del;
    if (edit) {
      const b = DB.find('batches', edit);
      App.openModal('Edit batch', fields(b), d => { DB.update('batches', edit, validate(d)); draw(); });
    }
    if (del && App.confirmDelete('Delete this batch? Stock in it will be removed.')) {
      DB.remove('batches', del); draw();
    }
  });
  draw();
})();