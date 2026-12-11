/* Advanced dashboard: welcome hero, totals, revenue, profit, expenses, stock,
   alerts, today's orders, best sellers, interactive analytics, printable report. */
(async function () {
  await DB.init();
  const user = Auth.guard(['owner', 'salesman']);
  if (!user) return;
  App.renderLayout(user, 'Dashboard');
  const esc = App.escapeHtml, money = App.money;
  const isOwner = user.role === 'owner';
  let range = 7; // analytics range in days

  // Sum of a sale's total for a given YYYY-MM-DD
  function saleDay(s) { return String(s.date || '').slice(0, 10); }

  // Build analytics series for the last `days` days
  function analyticsSeries(days) {
    const sales = DB.all('sales');
    const labels = [], revenue = [], profit = [], orders = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = DB.addDays(-i);
      const list = sales.filter(s => saleDay(s) === day);
      labels.push(day.slice(5));
      revenue.push(list.reduce((s, x) => s + Number(x.total || 0), 0));
      profit.push(list.reduce((s, x) => s + DB.saleProfit(x), 0));
      orders.push(list.length);
    }
    return {
      labels,
      datasets: [
        { name: 'Revenue', values: revenue, color: '#0d9488' },
        { name: 'Profit', values: profit, color: '#2563eb' },
        { name: 'Orders', values: orders, color: '#16a34a' }
      ]
    };
  }

  // Welcome hero card: PharmaCare logo, greeting, tagline and today's date.
  // If the logo cannot load, the image is hidden and the text stays in place.
  function heroHtml() {
    const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return `
      <section class="card dash-hero" aria-labelledby="dash-welcome">
        <div class="dash-hero-logo">
          <img
            src="https://codeaibc.commandercity.org/images/logo.png"
            width="80"
            height="80"
            alt="PharmaCare logo"
            loading="eager"
            decoding="async"
            onerror="this.closest('.dash-hero-logo').classList.add('is-missing')">
        </div>
        <div class="dash-hero-text">
          <h2 id="dash-welcome">Welcome back, ${esc(user.name)}</h2>
          <p class="dash-hero-tagline">Your Health, Our Priority</p>
          <p class="dash-hero-date muted">${esc(todayLabel)}</p>
        </div>
      </section>`;
  }

  function render() {
    const medicines = DB.all('medicines');
    const batches = DB.all('batches');
    const sales = DB.all('sales');
    const purchases = DB.all('purchases');
    const today = DB.today();

    // Revenue & profit
    const todaySales = sales.filter(s => saleDay(s) === today);
    const todayRevenue = todaySales.reduce((s, x) => s + Number(x.total || 0), 0);
    const todayProfit = todaySales.reduce((s, x) => s + DB.saleProfit(x), 0);
    const totalSalesAmt = sales.reduce((s, x) => s + Number(x.total || 0), 0);
    const totalProfit = sales.reduce((s, x) => s + DB.saleProfit(x), 0);
    const expenses = DB.totalExpenses();

    // Stock
    const totalUnits = batches.filter(b => DB.batchStatus(b) !== 'expired').reduce((s, b) => s + Number(b.quantity), 0);
    const stockValue = DB.stockValue();
    const lowStock = medicines.filter(m => DB.usableStock(m.id) <= Number(m.reorderLevel));
    const expired = batches.filter(b => DB.batchStatus(b) === 'expired' && b.quantity > 0);
    const soon = batches.filter(b => DB.batchStatus(b) === 'soon' && b.quantity > 0);

    const medName = b => { const m = DB.find('medicines', b.medicineId); return esc(m ? m.name : '?'); };

    const alertHtml = [
      ...expired.map(b => `<div class="alert alert-danger">⛔ Expired: ${medName(b)} batch ${esc(b.batchNo)} (${esc(b.expiryDate)}, qty ${b.quantity})</div>`),
      ...soon.map(b => `<div class="alert alert-warning">⚠️ Expiring soon: ${medName(b)} batch ${esc(b.batchNo)} on ${esc(b.expiryDate)}</div>`),
      ...lowStock.map(m => `<div class="alert alert-info">📉 Low stock: ${esc(m.name)} has ${DB.usableStock(m.id)} (reorder at ${m.reorderLevel})</div>`)
    ].join('');

    const todayOrders = todaySales.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const recent = sales.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8);
    const best = DB.bestSellers(5).map(x => ({ label: esc(x.name), value: x.units }));
    const nearExpiry = [...expired, ...soon].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    const rangeBtn = d => `<button class="btn btn-sm ${range === d ? 'btn-primary' : ''}" data-range="${d}">${d} days</button>`;

    document.getElementById('page-content').innerHTML = `
      ${heroHtml()}

      <div class="stats">
        <div class="card stat c-teal"><div class="stat-top"><span class="label">Today's revenue</span><span class="stat-icon">${App.icon('receipt')}</span></div><div class="value">${money(todayRevenue)}</div><div class="trend">${todaySales.length} orders today</div></div>
        <div class="card stat c-navy"><div class="stat-top"><span class="label">Total sales</span><span class="stat-icon">${App.icon('cart')}</span></div><div class="value">${money(totalSalesAmt)}</div><div class="trend">${sales.length} transactions</div></div>
        <div class="card stat c-green"><div class="stat-top"><span class="label">Total profit</span><span class="stat-icon">${App.icon('home')}</span></div><div class="value">${money(totalProfit)}</div><div class="trend">Today: ${money(todayProfit)}</div></div>
        <div class="card stat c-amber"><div class="stat-top"><span class="label">Expenses</span><span class="stat-icon">${App.icon('truck')}</span></div><div class="value">${money(expenses)}</div><div class="trend">${purchases.length} purchases</div></div>
      </div>

      <div class="stats">
        <div class="card stat c-teal"><div class="stat-top"><span class="label">Total medicines</span><span class="stat-icon">${App.icon('pill')}</span></div><div class="value">${medicines.length}</div></div>
        <div class="card stat c-navy"><div class="stat-top"><span class="label">Available stock</span><span class="stat-icon">${App.icon('box')}</span></div><div class="value">${totalUnits}</div><div class="trend">Value at cost: ${money(stockValue)}</div></div>
        <div class="card stat c-amber"><div class="stat-top"><span class="label">Low stock</span><span class="stat-icon">${App.icon('box')}</span></div><div class="value">${lowStock.length}</div></div>
        <div class="card stat c-red"><div class="stat-top"><span class="label">Expired batches</span><span class="stat-icon">${App.icon('box')}</span></div><div class="value">${expired.length}</div><div class="trend">${soon.length} expiring soon</div></div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Sales analytics</h3>
          <div class="no-print" id="range-btns">${rangeBtn(7)}${rangeBtn(30)}</div></div>
        ${Charts.lineChart(analyticsSeries(range), { prefix: '' })}
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-head"><h3>Best-selling medicines</h3></div>
          ${Charts.hBars(best, { format: v => v + ' units' })}
        </div>
        <div class="card">
          <div class="card-head"><h3>Stock mix</h3></div>
          ${Charts.donut(medicines.map(m => ({ label: m.name, value: DB.usableStock(m.id) })), { label: 'Stock by medicine', centerLabel: 'units' })}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Alerts</h3></div>
        ${alertHtml || '<p class="muted">No alerts. Everything looks good.</p>'}
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-head"><h3>Expired &amp; near-expiry medicines</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th>Status</th></tr></thead>
            <tbody>${nearExpiry.map(b => `<tr class="${DB.batchStatus(b) === 'expired' ? 'row-expired' : ''}">
              <td>${medName(b)}</td><td>${esc(b.batchNo)}</td><td>${esc(b.expiryDate)}</td>
              <td>${DB.batchStatus(b) === 'expired' ? '<span class="badge badge-expired">Expired</span>' : '<span class="badge badge-soon">Soon</span>'}</td></tr>`).join('')
              || '<tr><td colspan="4" class="empty">Nothing expired or expiring</td></tr>'}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Today's orders &amp; transactions</h3><span class="badge badge-ok">${todaySales.length} today</span></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Time</th><th>Invoice</th><th>Items</th><th>Total</th></tr></thead>
            <tbody>${todayOrders.map(s => `<tr><td>${esc(String(s.date).slice(11, 16) || '-')}</td><td>${esc(s.invoice)}</td><td>${(s.items || []).length}</td><td>${money(s.total)}</td></tr>`).join('')
              || '<tr><td colspan="4" class="empty">No orders today</td></tr>'}</tbody>
          </table></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Recent transactions</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Invoice</th><th>Total</th></tr></thead>
          <tbody>${recent.map(s => `<tr><td>${esc(saleDay(s))}</td><td>${esc(s.invoice)}</td><td>${money(s.total)}</td></tr>`).join('')
            || '<tr><td colspan="3" class="empty">No sales yet</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="card" id="report">
        <div class="card-head no-print">
          <h3>Printable report</h3>
          <button class="btn btn-primary" id="print-btn">🖨️ Print report</button>
        </div>
        <h2>Pharmacy Stock &amp; Sales Report</h2>
        <p class="muted">Generated: ${esc(new Date().toLocaleString())}</p>
        <p><strong>Total sales:</strong> ${money(totalSalesAmt)} &nbsp; <strong>Total profit:</strong> ${money(totalProfit)} &nbsp;
           <strong>Expenses:</strong> ${money(expenses)} &nbsp; <strong>Today's revenue:</strong> ${money(todayRevenue)}</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Medicine</th><th>Category</th><th>Price</th><th>Usable stock</th><th>Reorder level</th></tr></thead>
          <tbody>${medicines.map(m => `<tr><td>${esc(m.name)}</td><td>${esc(m.category)}</td><td>${money(m.price)}</td><td>${DB.usableStock(m.id)}</td><td>${m.reorderLevel}</td></tr>`).join('')}</tbody>
        </table></div>
        <h3 style="margin-top:1rem">Expired batches</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th>Qty</th></tr></thead>
          <tbody>${expired.map(b => `<tr class="row-expired"><td>${medName(b)}</td><td>${esc(b.batchNo)}</td><td>${esc(b.expiryDate)}</td><td>${b.quantity}</td></tr>`).join('')
            || '<tr><td colspan="4" class="empty">None</td></tr>'}</tbody>
        </table></div>
      </div>`;

    document.getElementById('print-btn').onclick = App.printReport;
    document.getElementById('range-btns').addEventListener('click', e => {
      const d = Number(e.target.dataset.range);
      if (d) { range = d; render(); }
    });
    Charts.mountAll(document.getElementById('page-content'));
  }

  render();
})();