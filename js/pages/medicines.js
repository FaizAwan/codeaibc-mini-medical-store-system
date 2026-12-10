/* Medicines: add, edit, delete, search. Salesman = read-only view of stock. */
(async function () {
  await DB.init();
  const user = Auth.guard(['owner', 'salesman']);
  if (!user) return;
  App.renderLayout(user, 'Medicines');
  const esc = App.escapeHtml, money = App.money;
  const isOwner = user.role === 'owner';

  const page = document.getElementById('page-content');
  page.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <input type="search" id="search" placeholder="Search by name or category...">
        ${isOwner ? '<button class="btn btn-primary" id="add-btn">+ Add medicine</button>' : ''}
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Category</th><th>Unit</th><th>Price</th><th>Stock</th><th>Reorder</th><th>Status</th>${isOwner ? '<th>Actions</th>' : ''}</tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
    </div>`;

  function fields(m = {}) {
    return `
      <div class="form-grid">
        <div><label>Name</label><input name="name" required value="${esc(m.name || '')}"></div>
        <div><label>Category</label><input name="category" value="${esc(m.category || '')}"></div>
        <div><label>Unit</label><input name="unit" value="${esc(m.unit || 'Tablet')}"></div>
        <div><label>Selling price</label><input name="price" type="number" step="0.01" min="0" required value="${m.price ?? ''}"></div>
        <div><label>Reorder level</label><input name="reorderLevel" type="number" min="0" required value="${m.reorderLevel ?? 10}"></div>
      </div>`;
  }

  function validate(d) {
    if (!d.name || !d.name.trim()) throw new Error('Name is required.');
    if (Number(d.price) < 0) throw new Error('Price cannot be negative.');
    return {
      name: d.name.trim(), category: (d.category || '').trim(), unit: (d.unit || '').trim(),
      price: Number(d.price), reorderLevel: Number(d.reorderLevel || 0)
    };
  }

  function draw() {
    const q = document.getElementById('search').value;
    const list = DB.all('medicines').filter(m => App.matches(m.name, q) || App.matches(m.category, q));
    document.getElementById('rows').innerHTML = list.map(m => {
      const stock = DB.usableStock(m.id);
      const low = stock <= Number(m.reorderLevel);
      const cls = low ? 'row-low' : '';
      const status = low ? '<span class="badge badge-low">Low stock</span>' : '<span class="badge badge-ok">OK</span>';
      return `<tr class="${cls}">
        <td>${esc(m.name)}</td><td>${esc(m.category)}</td><td>${esc(m.unit)}</td>
        <td>${money(m.price)}</td><td>${stock}</td><td>${m.reorderLevel}</td><td>${status}</td>
        ${isOwner ? `<td class="actions">
          <button class="btn btn-sm" data-edit="${m.id}">Edit</button>
          <button class="btn btn-sm btn-danger" data-del="${m.id}">Delete</button></td>` : ''}
      </tr>`;
    }).join('') || '<tr><td colspan="8" class="empty">No medicines found</td></tr>';
  }

  document.getElementById('search').addEventListener('input', draw);

  if (isOwner) {
    document.getElementById('add-btn').onclick = () =>
      App.openModal('Add medicine', fields(), d => { DB.insert('medicines', validate(d)); draw(); });

    document.getElementById('rows').addEventListener('click', e => {
      const edit = e.target.dataset.edit, del = e.target.dataset.del;
      if (edit) {
        const m = DB.find('medicines', edit);
        App.openModal('Edit medicine', fields(m), d => { DB.update('medicines', edit, validate(d)); draw(); });
      }
      if (del) {
        const hasBatches = DB.all('batches').some(b => b.medicineId === del);
        if (hasBatches) { alert('This medicine has batches. Delete its batches first.'); return; }
        if (App.confirmDelete()) { DB.remove('medicines', del); draw(); }
      }
    });
  }
  draw();
})();