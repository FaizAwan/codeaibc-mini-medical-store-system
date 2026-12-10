/* Suppliers: add, edit, delete, search. Owner only. */
(async function () {
  await DB.init();
  const user = Auth.guard(['owner']);
  if (!user) return;
  App.renderLayout(user, 'Suppliers');
  const esc = App.escapeHtml;

  document.getElementById('page-content').innerHTML = `
    <div class="card">
      <div class="toolbar">
        <input type="search" id="search" placeholder="Search suppliers...">
        <button class="btn btn-primary" id="add-btn">+ Add supplier</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Phone</th><th>Address</th><th>Actions</th></tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
    </div>`;

  function fields(s = {}) {
    return `
      <div class="form-grid">
        <div><label>Name</label><input name="name" required value="${esc(s.name || '')}"></div>
        <div><label>Phone</label><input name="phone" value="${esc(s.phone || '')}"></div>
        <div><label>Address</label><input name="address" value="${esc(s.address || '')}"></div>
      </div>`;
  }
  function validate(d) {
    if (!d.name || !d.name.trim()) throw new Error('Supplier name is required.');
    return { name: d.name.trim(), phone: (d.phone || '').trim(), address: (d.address || '').trim() };
  }
  function draw() {
    const q = document.getElementById('search').value;
    const list = DB.all('suppliers').filter(s => App.matches(s.name + ' ' + s.phone, q));
    document.getElementById('rows').innerHTML = list.map(s => `
      <tr><td>${esc(s.name)}</td><td>${esc(s.phone)}</td><td>${esc(s.address)}</td>
      <td class="actions">
        <button class="btn btn-sm" data-edit="${s.id}">Edit</button>
        <button class="btn btn-sm btn-danger" data-del="${s.id}">Delete</button></td></tr>`
    ).join('') || '<tr><td colspan="4" class="empty">No suppliers found</td></tr>';
  }

  document.getElementById('search').addEventListener('input', draw);
  document.getElementById('add-btn').onclick = () =>
    App.openModal('Add supplier', fields(), d => { DB.insert('suppliers', validate(d)); draw(); });
  document.getElementById('rows').addEventListener('click', e => {
    const edit = e.target.dataset.edit, del = e.target.dataset.del;
    if (edit) {
      const s = DB.find('suppliers', edit);
      App.openModal('Edit supplier', fields(s), d => { DB.update('suppliers', edit, validate(d)); draw(); });
    }
    if (del && App.confirmDelete()) { DB.remove('suppliers', del); draw(); }
  });
  draw();
})();