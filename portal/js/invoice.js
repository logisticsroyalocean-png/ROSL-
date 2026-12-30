/* Royal Ocean — invoice totals, the printed A4 page, and its PDF.
 *
 * An invoice carries everything it prints in `doc`, so it still reads the same after
 * the shipment or the company details change:
 *   { company, billTo, party, agent, rep, mbl, hbl, job, file, vessel, arrival, jobDate, date, pol, pod, dest,
 *     carrier, commodity, nw, gw, qty, containers, cur, ex, discount, advance,
 *     lines: [{ d: description, q: quantity ("3X20" or 1), r: rate, c: 'USD'|'PKR', x: exchange rate, t: sales tax % }] }
 * Line amounts are in the line's currency; tax and totals are in PKR.
 */
window.Invoice = (function () {
  const E = UI.esc, r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const num = n => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pkr = n => 'PKR ' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const day = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }) : '';

  // "3X20" is three containers of 20ft, so the charge is three times the rate.
  const count = q => { const m = String(q == null ? '' : q).match(/^\s*(\d+(?:\.\d+)?)/); return m ? +m[1] : 0; };

  function calc(doc) {
    const lines = doc.lines.map(l => {
      const amount = r2(count(l.q) * (+l.r || 0)), base = r2(amount * (l.c === 'PKR' ? 1 : +l.x || 0)), tax = r2(base * (+l.t || 0) / 100);
      return { amount, base, tax, total: r2(base + tax) };
    });
    const net = r2(lines.reduce((n, l) => n + l.base, 0)), tax = r2(lines.reduce((n, l) => n + l.tax, 0));
    const grand = r2(net + tax), due = r2(grand - (+doc.discount || 0)), balance = r2(due - (+doc.advance || 0));
    return { lines, net, tax, grand, due, balance, usd: +doc.ex ? r2(due / doc.ex) : 0 };
  }

  const ONES = 'ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN'.split(' ');
  const TENS = '- - TWENTY THIRTY FORTY FIFTY SIXTY SEVENTY EIGHTY NINETY'.split(' ');
  const whole = n => {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    for (const [v, w] of [[1e9, 'BILLION'], [1e6, 'MILLION'], [1e3, 'THOUSAND'], [100, 'HUNDRED']])
      if (n >= v) return whole(Math.floor(n / v)) + ' ' + w + (n % v ? ' ' + whole(n % v) : '');
  };
  function words(n) {
    const paisa = Math.round(Math.max(n, 0) * 100), p = paisa % 100;
    return whole((paisa - p) / 100) + (p ? ' AND ' + whole(p) + ' PAISA' : '') + ' ONLY';
  }

  /* ---------- page layout, in mm ----------
   * Returns pages of drawing steps that both the on-screen page and the PDF use, so they can't differ. */
  const W = 210, H = 297, L = 10, R = 200, GREEN = '#003300', PT = 0.3528, LEAD = 1.22;
  const pen = document.createElement('canvas').getContext('2d');
  const width = (t, pt, bold) => { pen.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial, sans-serif`; return pen.measureText(t).width / 100 * pt * PT; };
  function wrap(text, max, pt, bold) {
    const out = [];
    String(text == null ? '' : text).split('\n').forEach(par => {
      let cur = '';
      par.trim().split(/\s+/).forEach(w => {
        while (width(w, pt, bold) > max && w.length > 1) { // a single long word, e.g. an email address
          let k = w.length - 1; while (k > 1 && width(w.slice(0, k), pt, bold) > max) k--;
          if (cur) { out.push(cur); cur = ''; }
          out.push(w.slice(0, k)); w = w.slice(k);
        }
        const next = cur ? cur + ' ' + w : w;
        if (width(next, pt, bold) > max) { out.push(cur); cur = w; } else cur = next;
      });
      out.push(cur);
    });
    return out;
  }

  function layout(id, doc) {
    const T = calc(doc), co = doc.company || {}, pages = [[]];
    let y = 10;
    const put = o => pages[pages.length - 1].push(o);
    const box = (x, y0, w, h, fill) => put({ k: 'rect', x, y: y0, w, h, fill });
    const text = (x, y0, lines, pt, o = {}) => lines.forEach((t, i) => t && put({ k: 'text', x, y: y0 + pt * PT * (0.95 + i * LEAD), t, pt, b: o.b, a: o.a || 'l', c: o.c || '#000000' }));
    const tall = (n, pt) => n * pt * PT * LEAD;
    const need = h => { if (y + h > H - 10) { pages.push([]); y = 10; return true; } };
    // one row of boxes: [x0, x1, label, value]
    const row = (cells, min) => {
      const c = cells.map(([a, b, label, val]) => ({ a, b, lab: label ? wrap(label, b - a - 2, 9, true) : [], val: val ? wrap(val, b - a - 2, 9) : [] }));
      const h = Math.max(min, ...c.map(q => tall(q.lab.length + q.val.length, 9) + 2.4));
      need(h);
      c.forEach(q => { box(q.a, y, q.b - q.a, h); text(q.a + 1, y + 1, q.lab, 9, { b: 1 }); text(q.a + 1, y + 1 + tall(q.lab.length, 9), q.val, 9); });
      y += h;
    };
    const bar = (t, h, pt) => { need(h); box(L, y, R - L, h, GREEN); text((L + R) / 2, y + (h - pt * PT) / 2 - 0.2, [t], pt, { b: 1, a: 'c', c: '#ffffff' }); y += h; };

    // letterhead
    put({ k: 'img', x: L + 2, y, w: 43.4, h: 24 });
    text(131, y + 2, [String(co.name || '').toUpperCase()], 16, { b: 1, a: 'c' });
    const addr = wrap(co.address, 130, 9);
    text(131, y + 11, addr, 9, { a: 'c' });
    text(131, y + 11.5 + tall(addr.length, 9), [`TEL#: ${co.tel || ''}    MAIL: ${co.mail || ''}`], 9, { a: 'c' });
    y += 27;
    box(L, y, R - L, 7); text(105, y + 1.5, [`NTN # ${co.ntn || ''}`], 11, { a: 'c' }); y += 7;
    bar('INVOICE', 7, 13);

    // shipment details
    const M = 108.2, x1 = 59.4, x2 = 138.8;
    row([[L, M, 'INVOICE TO', doc.billTo], [M, R, 'SHIPPER / CONSIGNEE', doc.party]], 17);
    row([[L, M, 'Clearing Agent', doc.agent], [M, R, 'Sales Rep', doc.rep]], 9.5);
    row([[L, x1, 'MBL', doc.mbl], [x1, M, 'HBL', doc.hbl], [M, x2, 'Job No', doc.job], [x2, R, 'Invoice No', id]], 10);
    row([[L, x1, 'Vessel / Voyage', doc.vessel], [x1, M, 'File Job No', doc.file || id], [M, x2, 'Arrival Date', day(doc.arrival)], [x2, 167, 'Job Date', day(doc.jobDate)], [167, R, 'Invoice Date', day(doc.date)]], 10);
    row([[L, x1, 'POL', doc.pol], [x1, M, 'Port of Discharge', doc.pod], [M, x2, 'Destination Port', doc.dest], [x2, R, 'Carrier', doc.carrier]], 10);
    row([[L, x1, 'Commodity', doc.commodity], [x1, 75.6, 'N Weight', doc.nw], [75.6, 92, 'G Weight', doc.gw], [92, M, 'Qty', doc.qty], [M, x2, 'Currency', doc.cur], [x2, R, 'Exchange Rate', String(doc.ex || '')]], 10);
    const cont = wrap('Container # ' + (doc.containers || ''), R - L - 2, 9, true), ch = tall(cont.length, 9) + 1.8;
    need(ch); box(L, y, R - L, ch); text(L + 1, y + 0.8, cont, 9, { b: 1 }); y += ch;

    // charges
    const X = [10, 19, 59.4, 75.6, 92, 108.2, 123, 141, 154, 173, 200];
    const HEAD = ['S No', 'Charges', 'Quantity', 'Rate', 'Currency', 'Ex Rate', 'Amount', 'Sales\nTax %', 'Sales Tax\nAmount', 'Total\nAmount'];
    const head = () => { HEAD.forEach((t, i) => { box(X[i], y, X[i + 1] - X[i], 9, GREEN); const ls = t.split('\n'); text((X[i] + X[i + 1]) / 2, y + (9 - tall(ls.length, 8.5)) / 2, ls, 8.5, { b: 1, a: 'c', c: '#ffffff' }); }); y += 9; };
    need(16); head();
    doc.lines.forEach((l, i) => {
      const c = T.lines[i], name = wrap(l.d, X[2] - X[1] - 2, 8.5), h = Math.max(6, tall(name.length, 8.5) + 2);
      if (need(h)) head();
      const vals = [i + 1, null, l.q, num(l.r), l.c, l.c === 'PKR' ? '1.000' : Number(l.x || 0).toFixed(3), num(c.amount), num(l.t), num(c.tax), num(c.total)];
      vals.forEach((v, j) => { box(X[j], y, X[j + 1] - X[j], h); if (j !== 1) text(j === 9 ? X[10] - 1 : (X[j] + X[j + 1]) / 2, y + 1.3, wrap(v, X[j + 1] - X[j] - 1, 8.5).slice(0, 1), 8.5, { a: j === 9 ? 'r' : 'c' }); });
      text(X[1] + 1, y + 1.3, name, 8.5);
      y += h;
    });

    // totals beside the notes
    const sums = [['Invoice Total Excluding Tax', T.net], ['Sales Tax Total', T.tax], ['Grand Total', T.grand], ['Discount', +doc.discount || 0]];
    if (+doc.advance) sums.push(['Advance Received', +doc.advance]);
    sums.push(['Balance (PKR)', T.balance]);
    const inWords = wrap(words(T.balance), R - M - 2, 9), notes = wrap('Note:\n' + (co.notes || ''), M - L - 3, 9);
    const wh = tall(inWords.length + 1, 9) + 3, bh = Math.max(sums.length * 6 + wh, tall(notes.length, 9) + 4);
    need(bh); box(L, y, M - L, bh); text(L + 1, y + 2, notes, 9);
    sums.forEach(([t, v], i) => { const yy = y + i * 6; box(M, yy, 154 - M, 6); box(154, yy, R - 154, 6); text(M + 1, yy + 1.4, [t], 9, { b: 1 }); text(R - 1, yy + 1.4, [num(v)], 9, { a: 'r', b: t.startsWith('Balance') }); });
    const wy = y + sums.length * 6; box(M, wy, R - M, y + bh - wy); text(M + 1, wy + 1, ['IN WORDS'], 9, { b: 1 }); text(M + 1, wy + 1 + tall(1, 9), inWords, 9);
    y += bh;

    const bank = wrap(co.bank, R - L - 4, 11), kh = tall(bank.length, 11) + 6;
    if (y + 6 + kh > H - 10) { pages.push([]); y = 10; }
    bar('Bank Details', 5.5, 9);
    box(L, y, R - L, kh); text(L + 2, y + 3, bank, 11);
    return pages;
  }

  const MARK = () => Auth.root() + 'img/mark.png';
  function svg(id, doc) {
    return layout(id, doc).map(ops => `<svg class="a4" viewBox="0 0 ${W} ${H}" role="img" aria-label="Invoice ${E(id)}">${ops.map(o =>
      o.k === 'rect' ? `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill || 'none'}" stroke="#000" stroke-width=".25"/>`
      : o.k === 'img' ? `<image href="${MARK()}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}"/>`
      : `<text x="${o.x}" y="${o.y}" font-size="${o.pt * PT}" fill="${o.c}" text-anchor="${{ l: 'start', c: 'middle', r: 'end' }[o.a]}"${o.b ? ' font-weight="700"' : ''}>${E(o.t)}</text>`).join('')}</svg>`).join('');
  }

  let lib;
  const loadLib = () => lib = lib || new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = Auth.root() + 'js/vendor/jspdf-4.2.1.min.js';
    s.onload = ok; s.onerror = () => { lib = null; no(new Error('Couldn’t load the PDF tool. Check your connection.')); };
    document.head.appendChild(s);
  });
  async function markData() {
    const u = MARK(); if (u.startsWith('data:')) return u;
    const b = await (await fetch(u)).blob();
    return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
  }
  async function pdf(id, doc) {
    const [img] = await Promise.all([markData(), loadLib()]);
    const p = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    p.setProperties({ title: `Invoice ${id}`, author: (doc.company || {}).name || '' });
    p.setLineWidth(0.25);
    layout(id, doc).forEach((ops, i) => {
      if (i) p.addPage();
      ops.forEach(o => {
        if (o.k === 'rect') { if (o.fill) p.setFillColor(o.fill); p.rect(o.x, o.y, o.w, o.h, o.fill ? 'FD' : 'S'); }
        else if (o.k === 'img') p.addImage(img, 'PNG', o.x, o.y, o.w, o.h, undefined, 'FAST');
        else { p.setFont('helvetica', o.b ? 'bold' : 'normal'); p.setFontSize(o.pt); p.setTextColor(o.c); p.text(o.t, o.x, o.y, { align: { l: 'left', c: 'center', r: 'right' }[o.a] }); }
      });
    });
    return p.output('blob');
  }
  async function download(id, doc, btn) {
    if (btn) btn.disabled = true;
    try { await UI.saveFile(`Invoice-${id}.pdf`, await pdf(id, doc)); }
    catch (e) { if (e.code !== 'declined') UI.toast(e.message || 'Couldn’t make the PDF.'); }
    if (btn) btn.disabled = false;
  }

  return { calc, words, count, svg, pdf, download, num, pkr };
})();
