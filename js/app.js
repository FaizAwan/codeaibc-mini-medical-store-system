/* ===========================================================
   App: shared layout (sidebar by role), helpers for pages
   =========================================================== */
const App = (function () {
  // Menu items and which roles can see them. icon = key in ICONS.
  const MENU = [
    { href: 'dashboard.html', label: 'Dashboard', icon: 'home', roles: ['owner', 'salesman'] },
    { href: 'sales.html', label: 'Sales', icon: 'receipt', roles: ['owner', 'salesman'] },
    { href: 'medicines.html', label: 'Medicines', icon: 'pill', roles: ['owner', 'salesman'] },
    { href: 'batches.html', label: 'Batches & Expiry', icon: 'box', roles: ['owner'] },
    { href: 'purchases.html', label: 'Purchases', icon: 'cart', roles: ['owner'] },
    { href: 'suppliers.html', label: 'Suppliers', icon: 'truck', roles: ['owner'] }
  ];

  // Simple stroke icons (Feather-style, inline SVG)
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    receipt: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    pill: '<path d="m10.5 3.5 10 10a4.95 4.95 0 0 1-7 7l-10-10a4.95 4.95 0 0 1 7-7z"/><path d="m8.5 8.5 7 7"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
    truck: '<rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>'
  };
  function icon(name) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  // Shared PharmaCare logo (same file as the login page, relative path).
  // If the image cannot load, the original icon is shown instead.
  function logoHtml(className) {
    return `<img class="logo-img ${className || ''}" src="images/logo.png" alt="PharmaCare logo" width="150" height="150" decoding="async"
      onerror="this.style.display='none'; this.nextElementSibling.style.display='grid';"><span class="brand-fallback" style="display:none">${icon('pill')}</span>`;
  }

  // Build sidebar + wrap page content. Call with the page's own user.
  function renderLayout(user, pageTitle) {
    const current = location.pathname.split('/').pop() || 'index.html';
    const links = MENU.filter(m => m.roles.includes(user.role))
      .map(m => `<a href="${m.href}" class="${m.href === current ? 'active' : ''}">${icon(m.icon)}<span>${m.label}</span></a>`)
      .join('');
    const initial = escapeHtml((user.name || '?').trim().charAt(0).toUpperCase());
    const shell = document.getElementById('app-shell');
    shell.innerHTML = `
      <div class="sidebar-overlay" id="sidebar-overlay"></div>
      <div class="layout">
        <aside class="sidebar" id="sidebar">
          <div class="brand brand-logo">
            <span class="brand-mark">${logoHtml('brand-logo-img')}</span>
            <span class="brand-text"><span class="w-pharma">Pharma</span><span class="w-care">Care</span><sup>TM</sup></span>
          </div>
          <div class="nav-label">Menu</div>
          <nav>${links}</nav>
          <div class="user">
            <span class="avatar">${initial}</span>
            <div><strong>${escapeHtml(user.name)}</strong>${escapeHtml(user.role)}</div>
          </div>
          <button class="btn btn-sm" id="logout-btn">${icon('logout')}<span>Log out</span></button>
        </aside>
        <main class="main">
          <div class="topbar">
            <div class="topbar-left">
              <button class="btn icon-btn menu-toggle" id="menu-btn" aria-label="Open menu">${icon('menu')}</button>
              <span class="page-logo">${logoHtml('page-logo-img')}</span>
              <h2>${pageTitle}</h2>
            </div>
            <div class="topbar-right">
              <span class="date-chip">${new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <button class="theme-switch" type="button" aria-label="Toggle theme"></button>
            </div>
          </div>
          <div id="page-content"></div>
        </main>
      </div>`;
    document.getElementById('logout-btn').onclick = () => Auth.logout();
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    const setOpen = open => { sidebar.classList.toggle('open', open); overlay.classList.toggle('open', open); };
    document.getElementById('menu-btn').onclick = () => setOpen(!sidebar.classList.contains('open'));
    overlay.onclick = () => setOpen(false);
    // Sync theme icon on freshly created toggle button
    if (window.Theme) Theme.apply(Theme.current());
  }

  // Simple modal helpers
  function openModal(title, bodyHtml, onSave) {
    closeModal();
    const bd = document.createElement('div');
    bd.className = 'modal-backdrop open';
    bd.id = 'modal-backdrop';
    bd.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <h3>${title}</h3>
        <form id="modal-form">${bodyHtml}
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Save</button>
            <button type="button" class="btn" id="modal-cancel">Cancel</button>
          </div>
          <p class="error" id="modal-error"></p>
        </form>
      </div>`;
    document.body.appendChild(bd);
    document.getElementById('modal-cancel').onclick = closeModal;
    bd.addEventListener('click', e => { if (e.target === bd) closeModal(); });
    document.getElementById('modal-form').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        await onSave(fd);
        closeModal();
      } catch (err) {
        document.getElementById('modal-error').textContent = err.message;
      }
    });
  }
  function closeModal() {
    const old = document.getElementById('modal-backdrop');
    if (old) old.remove();
  }

  function confirmDelete(message) { return confirm(message || 'Delete this item? This cannot be undone.'); }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function money(n) { return Number(n || 0).toFixed(2); }
  function matches(text, q) { return String(text || '').toLowerCase().includes(q.trim().toLowerCase()); }

  // Print only the report area
  function printReport() { window.print(); }

  return { renderLayout, openModal, closeModal, confirmDelete, escapeHtml, money, matches, printReport, icon, logoHtml };
})();