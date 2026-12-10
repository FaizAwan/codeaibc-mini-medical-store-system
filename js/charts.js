/* ===========================================================
   Charts: dependency-free SVG charts.
   - bars(): simple bar chart (kept for other pages)
   - donut(): donut chart with legend
   - lineChart(): interactive area/line chart with hover tooltip
   - hBars(): horizontal bars (best sellers)
   =========================================================== */
const Charts = (function () {
  const COLORS = ['#0d9488', '#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0284c7', '#db2777'];
  let uidCounter = 0;
  function uid(p) { return (p || 'c') + (++uidCounter); }

  // data: [{ label, value }]
  function bars(data, opts) {
    opts = opts || {};
    const width = 640, height = 240, padL = 44, padB = 34, padT = 16, padR = 12;
    const innerW = width - padL - padR, innerH = height - padT - padB;
    const max = Math.max(1, ...data.map(d => d.value));
    const niceMax = Math.ceil(max / 4 / 10) * 10 * 4 || 4;
    const slot = innerW / Math.max(data.length, 1);
    const barW = Math.min(44, slot * 0.6);

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const y = padT + innerH - (innerH * i / 4);
      const val = Math.round(niceMax * i / 4);
      grid += `<line x1="${padL}" x2="${width - padR}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-dasharray="4 4"/>`;
      grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${val}</text>`;
    }
    let bodies = '';
    data.forEach((d, i) => {
      const h = (d.value / niceMax) * innerH;
      const x = padL + i * slot + (slot - barW) / 2;
      const y = padT + innerH - h;
      const gradId = uid('bg');
      bodies += `
        <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#14b8a6"/><stop offset="100%" stop-color="#0b3d68"/></linearGradient></defs>
        <rect class="grow-bar" style="animation-delay:${i * 60}ms" x="${x}" y="${y}" width="${barW}" height="${Math.max(h, 2)}" rx="8" fill="url(#${gradId})">
          <title>${d.label}: ${d.value}</title></rect>
        <text x="${x + barW / 2}" y="${height - 12}" text-anchor="middle" font-size="11" fill="var(--muted)">${d.label}</text>`;
    });
    return `<div class="chart-wrap"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${opts.label || 'Bar chart'}">${grid}${bodies}</svg></div>`;
  }

  // data: [{ label, value }] -> donut with legend
  function donut(data, opts) {
    opts = opts || {};
    const total = data.reduce((s, d) => s + d.value, 0);
    const size = 180, r = 66, stroke = 22, c = 2 * Math.PI * r;
    let offset = 0, segs = '';
    const legend = [];
    data.forEach((d, i) => {
      const color = COLORS[i % COLORS.length];
      const frac = total ? d.value / total : 0;
      const len = frac * c;
      segs += `<circle class="donut-seg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none"
        stroke="${color}" stroke-width="${stroke}" stroke-dasharray="${len} ${c - len}"
        stroke-dashoffset="${-offset}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${d.label}: ${d.value}</title></circle>`;
      offset += len;
      legend.push(`<div><span><i style="background:${color}"></i>${d.label}</span><strong>${d.value}</strong></div>`);
    });
    const empty = total === 0 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${stroke}"/>` : '';
    return `<div class="donut-wrap">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${opts.label || 'Donut chart'}">
        ${empty}${segs}
        <text x="${size / 2}" y="${size / 2 - 2}" text-anchor="middle" font-size="22" font-weight="700" fill="var(--text)">${total}</text>
        <text x="${size / 2}" y="${size / 2 + 16}" text-anchor="middle" font-size="11" fill="var(--muted)">${opts.centerLabel || 'units'}</text>
      </svg>
      <div class="donut-legend">${legend.join('') || '<span class="muted">No stock yet</span>'}</div>
    </div>`;
  }

  // Interactive area/line chart. Call Charts.mountLine(container, series) after inserting html.
  // series: { labels: [], datasets: [{ name, values: [], color }] }
  function lineChart(series, opts) {
    opts = opts || {};
    const id = uid('line');
    return `<div class="chart-wrap line-chart" id="${id}" data-series='${escapeAttr(JSON.stringify(series))}' data-prefix="${escapeAttr(opts.prefix || '')}"></div>
      <div class="chart-legend">${series.datasets.map(d => `<span style="--dot:${d.color}">${d.name}</span>`).join('')}</div>`;
  }
  function escapeAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function drawLine(el) {
    const series = JSON.parse(el.dataset.series);
    const prefix = el.dataset.prefix || '';
    const W = 680, H = 260, pl = 48, pr = 16, pt = 18, pb = 30;
    const iw = W - pl - pr, ih = H - pt - pb;
    const n = series.labels.length;
    const all = series.datasets.flatMap(d => d.values);
    const max = Math.max(1, ...all);
    const niceMax = Math.ceil(max / 4 / 10) * 10 * 4 || 4;
    const x = i => pl + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
    const y = v => pt + ih - (v / niceMax) * ih;

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales analytics chart">`;
    const defs = [];
    for (let g = 0; g <= 4; g++) {
      const yy = pt + ih - (ih * g / 4);
      svg += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" stroke="var(--border)" stroke-dasharray="4 4"/>`;
      svg += `<text x="${pl - 8}" y="${yy + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${Math.round(niceMax * g / 4)}</text>`;
    }
    const step = Math.max(1, Math.ceil(n / 8));
    series.labels.forEach((lab, i) => {
      if (i % step === 0 || i === n - 1) {
        svg += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--muted)">${lab}</text>`;
      }
    });
    series.datasets.forEach((ds, di) => {
      const gid = uid('ar');
      defs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${ds.color}" stop-opacity=".35"/><stop offset="100%" stop-color="${ds.color}" stop-opacity="0"/></linearGradient>`);
      const pts = ds.values.map((v, i) => [x(i), y(v)]);
      const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
      if (di === 0 && pts.length) {
        const area = line + ` L${x(n - 1)} ${pt + ih} L${x(0)} ${pt + ih} Z`;
        svg += `<path d="${area}" fill="url(#${gid})"/>`;
      }
      svg += `<path d="${line}" fill="none" stroke="${ds.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="line-path"/>`;
      pts.forEach(p => { svg += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${ds.color}"/>`; });
    });
    svg += `<line class="hover-line" x1="0" x2="0" y1="${pt}" y2="${pt + ih}" stroke="var(--muted)" stroke-dasharray="3 3" style="display:none"/>`;
    svg += `<rect x="${pl}" y="${pt}" width="${iw}" height="${ih}" fill="transparent" class="hit"/>`;
    svg += `</svg><div class="chart-tip" style="display:none"></div>`;

    el.innerHTML = `<div class="chart-stage"><svg style="display:none"><defs>${defs.join('')}</defs></svg>${svg}</div>`;
    // Move gradient defs into the real svg so they render
    const realSvg = el.querySelector('svg:not([style])');
    const defsNode = el.querySelector('svg[style] defs');
    if (realSvg && defsNode) realSvg.insertAdjacentHTML('afterbegin', `<defs>${defs.join('')}</defs>`);

    const hit = el.querySelector('.hit');
    const hoverLine = el.querySelector('.hover-line');
    const tip = el.querySelector('.chart-tip');
    hit.addEventListener('mousemove', e => {
      const rect = realSvg.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * W;
      let idx = Math.round(((sx - pl) / iw) * (n - 1));
      idx = Math.max(0, Math.min(n - 1, idx));
      const px = x(idx);
      hoverLine.setAttribute('x1', px); hoverLine.setAttribute('x2', px);
      hoverLine.style.display = '';
      tip.style.display = 'block';
      tip.innerHTML = `<strong>${series.labels[idx]}</strong>` + series.datasets.map(d =>
        `<div><i style="background:${d.color}"></i>${d.name}: ${prefix}${Number(d.values[idx]).toFixed(2)}</div>`).join('');
      const left = (px / W) * rect.width;
      tip.style.left = Math.min(left + 12, rect.width - 150) + 'px';
      tip.style.top = '10px';
    });
    hit.addEventListener('mouseleave', () => { hoverLine.style.display = 'none'; tip.style.display = 'none'; });
  }

  // Find every line chart on the page and draw it
  function mountAll(root) {
    (root || document).querySelectorAll('.line-chart').forEach(drawLine);
  }

  // data: [{ label, value }] -> horizontal bars
  function hBars(data, opts) {
    opts = opts || {};
    const max = Math.max(1, ...data.map(d => d.value));
    if (!data.length) return '<p class="muted">No sales yet.</p>';
    return `<div class="hbars">${data.map((d, i) => {
      const pct = (d.value / max) * 100;
      return `<div class="hbar-row">
        <div class="hbar-label" title="${escapeAttr(d.label)}">${d.label}</div>
        <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%;background:${COLORS[i % COLORS.length]};animation-delay:${i * 80}ms"></div></div>
        <div class="hbar-val">${opts.format ? opts.format(d.value) : d.value}</div>
      </div>`;
    }).join('')}</div>`;
  }

  return { bars, donut, lineChart, mountAll, hBars, COLORS };
})();