/* Royal Ocean — client dashboard */
(async function () {
  const me = await Auth.require(['client']);
  UI.demoBanner('Changes you make here show up in the staff admin panel in this same browser.');
  const D = new Proxy({}, { get: (_, k) => DB.data[k] }), E = UI.esc, I = UI.icon;
  const client = DB.client(me.clientId);
  const manager = DB.staff(client.manager) || { name: 'Royal Ocean team', title: 'Customer service', email: '' };
  const can = {
    track: me.access !== 'finance',
    finance: me.access !== 'tracking',
    book: me.access === 'full'
  };
  const $ = id => document.getElementById(id);
  const dlg = $('dlg'), body = $('dlgBody');
  const IMG = 'img/container.jpg', SHIP = 'img/ship.jpg';
  let dirFilter = 'ALL', pastFilter = 'ALL', donutDir = 'IMPORT';

  document.querySelectorAll('[data-ic]').forEach(b => b.innerHTML = I(b.dataset.ic));

  const mine = () => DB.shipmentsFor(me.clientId);
  const ongoing = () => mine().filter(s => s.stage < 6).sort((a, b) => a.eta.localeCompare(b.eta));
  const past = () => mine().filter(s => s.stage >= 6).sort((a, b) => b.eta.localeCompare(a.eta));
  const code3 = c => c.slice(2);
  const pendingItems = () => mine().flatMap(s => (s.pending || []).map(t => ({ s, t })));

  /* ---------- header ---------- */
  function header() {
    $('idchips').innerHTML =
      `<span class="chip"><span>ID:</span> ${E(client.id)}</span>` +
      `<span class="chip"><span>Company Name:</span> ${E(client.company)}</span>` +
      `<span class="chip ok"><span>Status:</span> <b>${E(client.status)}</b></span>`;
    const ini = me.name.split(' ').map(x => x[0]).join('').slice(0, 2);
    $('meBtn').textContent = ini;
    $('mePop').innerHTML = `<div class="who"><b>${E(me.name)}</b><small class="muted">${E(me.email)}</small><br><small class="muted">${{ full: 'Full access', tracking: 'Tracking only', finance: 'Finance only' }[me.access]}</small></div>
      <button type="button" id="pwBtn">Change password</button>
      <button type="button" id="mgrBtn">Contact ${E(manager ? manager.name : 'account manager')}</button>
      <button type="button" id="outBtn">${I('out')} Sign out</button>`;
    $('outBtn').onclick = Auth.logout;
    $('pwBtn').onclick = changePassword;
    $('mgrBtn').onclick = contact;
    const items = pendingItems();
    $('bellBtn').innerHTML = I('bell') + (items.length ? '<i class="dot"></i>' : '');
    const notes = items.map(({ s, t }) => `<div class="n"><b>Booking #${E(s.booking)}</b> — ${E(t)}<small>Action needed</small></div>`)
      .concat(ongoing().slice(0, 3).map(s => `<div class="n"><b>Booking #${E(s.booking)}</b> is ${DB.status(s).label.toLowerCase()}<small>ETA ${UI.short(s.eta)} · ${E(DB.port(s.pod).name)}</small></div>`));
    $('bellPop').innerHTML = notes.join('') || '<div class="n">No new notifications</div>';
  }
  function popToggle(btn, pop) {
    btn.onclick = e => { e.stopPropagation(); const o = !pop.classList.contains('open'); document.querySelectorAll('.pop.open').forEach(p => p.classList.remove('open')); pop.classList.toggle('open', o); btn.setAttribute('aria-expanded', o); };
  }
  popToggle($('bellBtn'), $('bellPop')); popToggle($('meBtn'), $('mePop'));
  document.addEventListener('click', e => { if (!e.target.closest('.pop')) document.querySelectorAll('.pop.open').forEach(p => p.classList.remove('open')); });
  $('helpBtn').onclick = contact;
  $('gearBtn').onclick = e => { e.stopPropagation(); $('meBtn').click(); };

  /* ---------- top cards ---------- */
  function cardOngoing() {
    const s = ongoing()[0], el = $('ongoing');
    if (!s) { el.innerHTML = `<div class="hd"><h3>Ongoing Shipment</h3></div><div class="empty">No shipments in progress.</div>`; return; }
    const a = DB.port(s.pol), b = DB.port(s.pod);
    el.innerHTML = `<div class="hd"><h3><span class="live"></span>Ongoing Shipment</h3><button class="link" data-go="${s.id}">Manage</button></div>
      <div class="tags"><span class="tag">${E(s.mode)}</span><span class="tag">Booking # ${E(s.booking)}</span><span class="tag">${E(s.type.replace(' High Cube', ' HC'))} x${s.qty}</span></div>
      <div class="hero-img"><img src="${SHIP}" alt=""></div>
      <div class="leg"><span class="cap">Port of loading • ${UI.date(s.etd)}</span><span class="port"><span class="pi box">${I('shipbox')}</span>${E(a.name)} • ${E(a.country)}</span></div>
      <div class="leg"><span class="cap">Port of arrival • ${UI.date(s.eta)} (ETA)</span><span class="port"><span class="pi">${I('anchor')}</span>${E(b.name)} • ${E(b.country)}</span></div>`;
  }

  const PAL = ['url(#dg)', '#7a7a7a', '#a9a9a9', '#bcbcbc', '#cfcfcf', '#e0e0e0', '#949494'];
  const LEG = ['#7f9fe0', '#9a9a9a', '#b5b5b5', '#c4c4c4', '#d4d4d4', '#e2e2e2', '#a5a5a5'];
  function cardPorts() {
    const list = mine().filter(s => s.dir === donutDir);
    const by = {};
    list.forEach(s => { const p = DB.port(donutDir === 'IMPORT' ? s.pol : s.pod).name; by[p] = (by[p] || 0) + s.qty; });
    const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((n, r) => n + r[1], 0);
    const C = 2 * Math.PI * 42; let off = 0;
    const arcs = rows.map(([, v], i) => { const len = total ? v / total * C : 0; const g = rows.length > 1 ? 1.4 : 0; const a = `<circle cx="50" cy="50" r="42" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="17" stroke-dasharray="${Math.max(len - g, 0)} ${C}" stroke-dashoffset="${-off}"/>`; off += len; return a; }).join('');
    $('ports').innerHTML = `<div class="hd"><h3>Shipments by Port</h3><button class="link" id="csv">Download Full Report</button></div>
      <div class="seg" role="group" aria-label="Direction"><button type="button" data-dir="IMPORT" aria-pressed="${donutDir === 'IMPORT'}">Import</button><button type="button" data-dir="EXPORT" aria-pressed="${donutDir === 'EXPORT'}">Export</button></div>
      <div class="donut" role="img" aria-label="${rows.map(r => `${r[0]} ${r[1]}`).join(', ') || 'No data'}"><svg viewBox="0 0 100 100"><defs><linearGradient id="dg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#5aa5e6"/><stop offset=".55" stop-color="#b9bde8"/><stop offset="1" stop-color="#f0c3ad"/></linearGradient></defs><circle cx="50" cy="50" r="42" fill="none" stroke="#ececef" stroke-width="17"/>${arcs}</svg><div class="c"><small>Total</small><b class="num">${total}</b></div></div>
      <div class="legend">${rows.map(([p, v], i) => `<span style="color:${LEG[i % LEG.length]}"><i${i ? '' : ' class="g"'}></i><span style="color:var(--ink)">${E(p)} &nbsp;<span class="muted">${Math.round(v / total * 100)}%</span></span></span>`).join('') || '<span class="muted">No ' + donutDir.toLowerCase() + ' shipments yet</span>'}</div>`;
    $('ports').querySelectorAll('[data-dir]').forEach(b => b.onclick = () => { donutDir = b.dataset.dir; cardPorts(); });
    $('csv').onclick = downloadCsv;
  }

  function cardActions() {
    const items = pendingItems();
    $('actions').innerHTML = `<div class="hd"><h3>Shipment Actions Required</h3>${items.length ? `<button class="link see" type="button" id="seeAll">See All ${I('chev')}</button>` : ''}</div>
      <div class="stack">${items.map(({ s, t }, i) => `<button class="act" type="button" data-up="${s.id}" data-doc="${E(t)}">
        <div class="r1"><span>Booking # ${E(s.booking)} • <em>${s.dir}</em></span><span class="badge pending">Pending</span></div>
        <p class="lane">${code3(s.pol)} to ${code3(s.pod)}</p><p class="task">${E(t)}</p></button>`).join('') || '<div class="empty">You’re all caught up. 🎉</div>'}</div>`;
    if ($('seeAll')) $('seeAll').onclick = () => open(`<div class="in"><h2>Actions required (${items.length})</h2><div class="stack" style="max-height:none">${items.map(({ s, t }) => `<button class="act" type="button" data-up="${s.id}" data-doc="${E(t)}"><div class="r1"><span>Booking # ${E(s.booking)} • <em>${s.dir}</em></span><span class="badge pending">Pending</span></div><p class="lane">${code3(s.pol)} to ${code3(s.pod)}</p><p class="task">${E(t)}</p></button>`).join('')}</div></div>`);
  }

  function cardSearch(q) {
    const el = $('searchCard');
    if (!el.dataset.ready) {
      el.innerHTML = `<div class="hd"><h3>Search Shipments</h3></div>
        <label class="search">${I('search')}<span class="sr">Search shipments</span><input id="q" type="search" placeholder="B/L Number, booking or container"></label>
        <div class="stack res" id="qres"></div>`;
      el.dataset.ready = 1;
      $('q').oninput = e => cardSearch(e.target.value);
    }
    q = (q || '').trim().toLowerCase();
    const hits = mine().filter(s => !q || [s.booking, s.container, s.vessel, DB.port(s.pol).name, DB.port(s.pod).name, s.pod, s.pol].join(' ').toLowerCase().includes(q));
    $('qres').innerHTML = hits.map(s => `<button class="act" type="button" data-track="${s.id}">
      <div class="r1"><span>Booking # ${E(s.booking)} • <em>${s.dir}</em></span></div>
      <p class="cap">Port of discharge • ${UI.date(s.eta)}</p><div class="big">${code3(s.pod)}</div></button>`).join('') || '<div class="empty">No shipment matches “' + E(q) + '”.</div>';
  }

  /* ---------- tabs ---------- */
  const tabs = [['t-ship', 'p-ship', 'Shipments', 'shipbox'], ['t-rebook', 'p-rebook', 'Re-booking', 're'], ['t-fin', 'p-fin', 'Finance', 'wallet']];
  function tabLabels() {
    const counts = { 't-ship': ongoing().length + ' active', 't-rebook': D.requests.filter(r => r.clientId === me.clientId && r.status !== 'Booked').length + ' open', 't-fin': D.invoices.filter(v => v.clientId === me.clientId && v.amount > v.paid).length + ' unpaid' };
    tabs.forEach(([t, , l, ic]) => { $(t).innerHTML = `${I(ic)} ${l}<span class="sr">, ${counts[t]}</span>`; });
    if (!can.finance) $('t-fin').hidden = true;
    if (!can.track) { $('t-ship').hidden = true; $('t-rebook').hidden = true; select('t-fin'); }
  }
  function select(id) { tabs.forEach(([t, p]) => { $(t).setAttribute('aria-selected', t === id); $(p).hidden = t !== id; }); }
  tabs.forEach(([t]) => $(t).onclick = () => select(t));
  document.querySelector('.tabs').addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const vis = tabs.map(t => $(t[0])).filter(b => !b.hidden); const i = vis.indexOf(document.activeElement);
    const n = vis[(i + (e.key === 'ArrowRight' ? 1 : vis.length - 1)) % vis.length]; n.focus(); n.click();
  });

  const docChips = s => `<div class="docs">${DB.DOCS.filter(d => (s.docs || []).includes(d)).map(d => `<button class="doc" type="button" data-dl="${E(d)}" data-b="${s.booking}">${E(d)} ${I('dl')}</button>`).join('')}
    ${(s.pending || []).map(t => `<button class="doc missing" type="button" data-up="${s.id}" data-doc="${E(t)}">${E(t.replace(/^(Submit|Upload)\s/, ''))} needed ${I('up')}</button>`).join('')}</div>`;
  const meta = s => `<span class="mchip"><span>Container Type:</span> ${E(s.type)}<span>QTY:</span> ${s.qty}<span>Mode</span> ${E(s.mode)}</span>`;

  function panelShipments() {
    const on = ongoing().filter(s => dirFilter === 'ALL' || s.dir === dirFilter);
    const pa = past().filter(s => pastFilter === 'ALL' || s.dir === pastFilter);
    const sortSel = (id, v) => `<label class="sort">Sort By <select class="sm" id="${id}"><option value="ALL"${v === 'ALL' ? ' selected' : ''}>ALL</option><option${v === 'IMPORT' ? ' selected' : ''}>IMPORT</option><option${v === 'EXPORT' ? ' selected' : ''}>EXPORT</option></select></label>`;
    $('p-ship').innerHTML = `<div class="sec"><h2>Ongoing Shipment</h2>${sortSel('sortOn', dirFilter)}</div>
      <div class="list">${on.map(s => {
        const a = DB.port(s.pol), b = DB.port(s.pod), st = DB.status(s), pct = Math.round(s.stage / 6 * 100);
        return `<article class="bk" id="bk-${s.id}">
          <div class="top-row"><div class="head">Booking # ${E(s.booking)} • <em>${s.dir}</em> <span class="badge ${st.key}" title="${E(DB.STAGES[s.stage])} · ${pct}%">${st.label}</span></div>
            <div class="meta">${meta(s)}<button class="b gb" type="button" data-track="${s.id}">${I('route')} See Live Tracking</button></div></div>
          <div class="body">
            <div class="route"><div class="rail"><span class="pi box">${I('shipbox')}</span><i></i><span class="pi">${I('anchor')}</span></div><div>
              <div class="cap">Port of loading • ${UI.date(s.etd)}</div><div class="pt">${E(a.name)} • ${E(a.country)}</div>
              <div class="cap">Port of arrival • ${UI.date(s.eta)}</div><div class="pt">${E(b.name)} • ${E(b.country)}</div></div></div>
          </div>
          <div class="img"><img src="${IMG}" alt="" loading="lazy"></div>
          <div class="foot">${docChips(s)}<div class="btns"><button class="b gb" type="button" data-up="${s.id}">${I('up')} Upload Documents</button>${can.book ? `<button class="b gb" type="button" data-rebook="${s.id}">${I('re')} Rebook Shipment</button>` : ''}</div></div>
        </article>`;
      }).join('') || '<div class="empty">No ongoing shipments.</div>'}</div>
      <div class="sec"><h2>Past Shipment</h2>${sortSel('sortPast', pastFilter)}</div>
      <div class="list">${pa.map(s => `<article class="bk past">
          <div class="top-row"><div class="head">Booking # ${E(s.booking)} • <em>${s.dir}</em></div><div class="meta">${meta(s)}</div></div>
          <div class="body">
            <div class="big"><div><span class="cap">Port of loading • ${UI.date(s.etd)}</span><b>${code3(s.pol)}</b></div><span class="arrow">→</span><div><span class="cap">Port of arrival • ${UI.date(s.eta)}</span><b>${code3(s.pod)}</b></div></div></div>
          <div class="foot">${docChips(s)}${can.book ? `<div class="btns"><button class="b lg gb" type="button" data-rebook="${s.id}" data-edit="1">${I('edit')} Edit &amp; Rebook Shipment</button><button class="b lg gb" type="button" data-rebook="${s.id}">${I('re')} Rebook Shipment</button></div>` : ''}</div>
        </article>`).join('') || '<div class="empty">No past shipments.</div>'}</div>`;
    $('sortOn').onchange = e => { dirFilter = e.target.value; panelShipments(); };
    $('sortPast').onchange = e => { pastFilter = e.target.value; panelShipments(); };
  }

  function panelRebook() {
    const reqs = D.requests.filter(r => r.clientId === me.clientId).sort((a, b) => b.created.localeCompare(a.created));
    $('p-rebook').innerHTML = `<div class="sec"><h2>Booking requests</h2>${can.book ? `<button class="b dark" type="button" data-rebook="new">${I('plus')} New booking request</button>` : ''}</div>
      <p class="muted" style="margin:-6px 0 14px">Send a request and your account manager replies with a rate and sailing options — usually within 2 working hours.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Request</th><th>Route</th><th>Cargo</th><th>Cargo ready</th><th>Status</th></tr></thead><tbody>
      ${reqs.map(r => `<tr><td><b>RQ-${E(r.id.replace(/\D/g, '').padStart(3, '0'))}</b><small>Sent ${UI.short(r.created)}</small></td><td>${E(DB.port(r.pol).name)} → ${E(DB.port(r.pod).name)}</td><td>${E(r.type)} × ${r.qty}<small>${E(r.mode)}</small></td><td>${UI.short(r.ready)}</td><td><span class="badge ${r.status.toLowerCase()}">${E(r.status)}</span>${r.status === 'Quoted' ? '<small>Check your email for the rate</small>' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">No booking requests yet.</td></tr>'}
      </tbody></table></div>`;
  }

  function panelFinance() {
    const inv = D.invoices.filter(v => v.clientId === me.clientId).sort((a, b) => b.issued.localeCompare(a.issued));
    const out = inv.reduce((n, v) => n + v.amount - v.paid, 0);
    const next = inv.filter(v => v.amount > v.paid).sort((a, b) => a.due.localeCompare(b.due))[0];
    $('p-fin').innerHTML = `<div class="sec"><h2>Finance</h2><button class="b" type="button" id="stmt">${I('dl')} Download statement</button></div>
      <div class="grid4" style="margin-bottom:16px">
        <div class="card kpi"><small>Outstanding balance</small><b class="num">${UI.money(out)}</b><em class="${out ? 'warn' : 'up'}">${out ? 'Across ' + inv.filter(v => v.amount > v.paid).length + ' invoice(s)' : 'Nothing to pay'}</em></div>
        <div class="card kpi"><small>Next payment due</small><b class="num">${next ? UI.money(next.amount - next.paid) : '—'}</b><em class="${next && UI.days(next.due) < 0 ? 'down' : 'warn'}">${next ? (UI.days(next.due) < 0 ? 'Overdue ' + -UI.days(next.due) + ' days' : 'Due ' + UI.short(next.due)) : ''}</em></div>
        <div class="card kpi"><small>Payment terms</small><b style="font-size:16px;font-weight:500">${E(client.terms)}</b><em class="muted">Agreed with Royal Ocean</em></div>
        <div class="card kpi"><small>Paid this year</small><b class="num">${UI.money(inv.reduce((n, v) => n + v.paid, 0))}</b><em class="up">Thank you</em></div>
      </div>
      <div class="tbl-wrap"><table><thead><tr><th>Invoice</th><th>Booking</th><th class="right">Amount</th><th class="right">Paid</th><th class="right">Balance</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${inv.map(v => { const s = DB.shipment(v.shipmentId), bal = v.amount - v.paid, od = bal > 0 && UI.days(v.due) < 0;
        const st = bal <= 0 ? ['paid', 'Paid'] : od ? ['overdue', 'Overdue'] : v.paid > 0 ? ['due', 'Advance paid'] : ['due', 'Unpaid'];
        return `<tr><td><b>${E(v.id)}</b><small>Issued ${UI.short(v.issued)}</small></td><td>#${E(s ? s.booking : '')}</td><td class="right num">${UI.money(v.amount)}</td><td class="right num">${UI.money(v.paid)}</td><td class="right num"><b>${UI.money(bal)}</b></td><td>${UI.short(v.due)}</td><td><span class="badge ${st[0]}">${st[1]}</span></td><td class="right"><button class="b" type="button" data-inv="${E(v.id)}">${I('dl')} PDF</button>${bal > 0 ? ` <button class="b or" type="button" data-pay="${E(v.id)}">Pay</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">No invoices yet.</td></tr>'}
      </tbody></table></div>`;
    $('stmt').onclick = () => csv(`royal-ocean-statement-${client.id}.csv`, [['Invoice', 'Booking', 'Issued', 'Due', 'Amount', 'Paid', 'Balance']]
      .concat(inv.map(v => [v.id, (DB.shipment(v.shipmentId) || {}).booking || '', v.issued, v.due, v.amount, v.paid, v.amount - v.paid])));
  }

  /* ---------- dialogs ---------- */
  function open(html) { if (dlg.open) dlg.close(); body.innerHTML = html; dlg.showModal(); }

  function track(id) {
    const s = DB.shipment(id), a = DB.port(s.pol), b = DB.port(s.pod), pct = Math.round(s.stage / 6 * 100);
    open(`<div class="in"><h2>Booking # ${E(s.booking)}</h2>
      <div class="vessel"><div class="ends"><div><b>${E(s.pol)}</b><small>${E(a.name)}</small></div><span style="color:var(--orange);font-size:12px;font-weight:600">${pct}%</span><div style="text-align:right"><b>${E(s.pod)}</b><small>${E(b.name)}</small></div></div>
        <div class="pbar"><i style="width:${pct}%"></i></div><p>${E(s.vessel)} · ${E(s.container)}${s.qty > 1 ? ' +' + (s.qty - 1) + ' more' : ''}</p></div>
      ${s.delayed ? '<div class="note warn">This shipment is running late. Your account manager will confirm the new ETA.</div>' : ''}
      <div class="tl">${DB.STAGES.map((t, i) => { const cls = i < s.stage ? 'done' : i === s.stage ? 'cur' : 'todo';
        const when = i === 0 ? UI.short(s.etd) : i === 3 ? (i <= s.stage ? UI.short(s.etd) : 'ETD ' + UI.short(s.etd)) : i === 4 ? (i <= s.stage ? UI.short(s.eta) : 'ETA ' + UI.short(s.eta)) : i <= s.stage ? 'Completed' : 'Pending';
        return `<div class="s ${cls}"><i></i><div><b>${E(t)}</b><small>${when}${i === 3 ? ' · ' + E(a.name) : i === 4 ? ' · ' + E(b.name) : ''}</small></div></div>`; }).join('')}</div>
      <div class="actions"><button class="b" type="button" onclick="this.closest('dialog').close()">Close</button></div></div>`);
  }

  function upload(id, docName) {
    const s = DB.shipment(id);
    const opts = DB.DOCS.concat(['Other']);
    const guess = docName ? opts.find(o => docName.toLowerCase().includes(o.toLowerCase().split(' ')[0].toLowerCase())) : '';
    open(`<form id="upForm"><h2>Upload documents</h2><p class="muted">Booking # ${E(s.booking)} · ${E(DB.port(s.pol).name)} → ${E(DB.port(s.pod).name)}</p>
      ${docName ? `<div class="note warn">Requested by Royal Ocean: ${E(docName)}</div>` : ''}
      <div class="f"><label for="dt">Document type</label><select id="dt">${opts.map(o => `<option${o === guess ? ' selected' : ''}>${o}</option>`).join('')}</select></div>
      <div class="f"><label for="df">File</label><input id="df" type="file" required accept=".pdf,.jpg,.jpeg,.png,.xls,.xlsx,.doc,.docx"><small>PDF, image, Excel or Word · max 10 MB</small></div>
      <div class="f"><label for="dn">Note for your account manager (optional)</label><textarea id="dn" rows="2"></textarea></div>
      <div class="actions"><button class="b" type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="b or lg">Upload</button></div></form>`);
    $('upForm').onsubmit = async e => {
      e.preventDefault();
      const f = $('df').files[0]; if (!f) return;
      if (f.size > 10 * 1024 * 1024) { UI.toast('That file is over 10 MB.'); return; }
      const t = $('dt').value, key = t.toLowerCase().split(' ')[0];
      const resolve = docName || (s.pending || []).find(p => p.toLowerCase().includes(key)) || null;
      const btn = e.target.querySelector('.or'); btn.disabled = true; btn.textContent = 'Uploading…';
      try { await DB.uploadDoc(s, t, f, resolve, true); }
      catch (err) { btn.disabled = false; btn.textContent = 'Upload'; UI.toast('Upload failed: ' + err.message); return; }
      DB.log(`${client.company} uploaded a file`, `${t} · #${s.booking} · ${f.name}`, 'blue');
      dlg.close(); UI.toast(`${t} uploaded. Your account manager has been notified.`); render();
    };
  }

  function rebook(id, edit) {
    const s = id === 'new' ? null : DB.shipment(id);
    const ports = Object.keys(DB.PORTS);
    const sel = (nm, v) => `<select id="${nm}" ${s && !edit ? 'disabled' : ''}>${ports.map(p => `<option value="${p}"${p === v ? ' selected' : ''}>${DB.port(p).name} (${p})</option>`).join('')}</select>`;
    const types = ['20ft Standard', '40ft Standard', '40ft High Cube', '12 CBM', 'Air cargo'];
    open(`<form id="rbForm"><h2>${!s ? 'New booking request' : edit ? 'Edit & rebook shipment' : 'Rebook shipment'}</h2>
      <p class="muted">${s ? `Based on Booking # ${E(s.booking)}. ` : ''}We’ll confirm the rate and sailing before anything is booked.</p>
      <div class="row2"><div class="f"><label for="pol">From</label>${sel('pol', s ? s.pol : 'PKKHI')}</div><div class="f"><label for="pod">To</label>${sel('pod', s ? s.pod : 'AEJEA')}</div></div>
      <div class="row2"><div class="f"><label for="ty">Container / cargo</label><select id="ty" ${s && !edit ? 'disabled' : ''}>${types.map(t => `<option${s && t === s.type ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="f"><label for="qt">Quantity</label><input id="qt" type="number" min="1" value="${s ? s.qty : 1}" required></div></div>
      <div class="f"><label for="rd">Cargo ready date</label><input id="rd" type="date" required min="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="f"><label for="nt">Notes (optional)</label><textarea id="nt" rows="2" placeholder="Commodity, weight, special handling…"></textarea></div>
      <div class="actions"><button class="b" type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="b or lg">Send request</button></div></form>`);
    $('rbForm').onsubmit = e => {
      e.preventDefault();
      const ty = $('ty').value;
      const r = { id: 'r' + Date.now(), clientId: me.clientId, from: s ? s.id : null, pol: $('pol').value, pod: $('pod').value, type: ty, qty: +$('qt').value, mode: ty === 'Air cargo' ? 'Air' : ty === '12 CBM' ? 'LCL by Sea' : 'FCL by Sea', ready: $('rd').value, notes: $('nt').value, status: 'Requested', created: new Date().toISOString().slice(0, 10) };
      if (r.pol === r.pod) { UI.toast('Origin and destination can’t be the same port.'); return; }
      D.requests.push(r);
      DB.log(`${client.company} requested a booking`, `${DB.port(r.pol).name} → ${DB.port(r.pod).name} · ${r.type} × ${r.qty}`, 'orange');
      dlg.close(); UI.toast('Request sent — your account manager will reply with a rate.'); render(); select('t-rebook');
    };
  }

  function contact() {
    open(`<div class="in"><h2>Your account manager</h2>
      <div style="display:flex;gap:14px;align-items:center"><span class="avatar" style="width:52px;height:52px;font-size:18px">${E(manager.name[0])}</span><div><b style="font-size:16px">${E(manager.name)}</b><div class="muted">${E(manager.title)} · Royal Ocean</div></div></div>
      <p class="muted">Replies within 2 working hours, Monday–Saturday.</p>
      <div class="btns"><a class="b lg" href="mailto:${E(manager.email)}?subject=${encodeURIComponent('Client ' + client.id + ' — ' + client.company)}">Email ${E(manager.name)}</a></div></div>`);
  }

  function changePassword() {
    open(`<form id="cpForm"><h2>Change password</h2>
      <div class="f"><label for="c0">Current password</label><input id="c0" type="password" required autocomplete="current-password"></div>
      <div class="f"><label for="c1">New password</label><input id="c1" type="password" minlength="8" required autocomplete="new-password"><small>At least 8 characters.</small></div>
      <div class="actions"><button class="b" type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="b or lg">Save</button></div></form>`);
    $('cpForm').onsubmit = async e => {
      e.preventDefault();
      const r = await Auth.changePassword($('c0').value, $('c1').value);
      if (!r.ok) { UI.toast(r.error); return; }
      dlg.close(); UI.toast('Password updated.');
    };
  }

  function downloadCsv() {
    const rows = [['Booking', 'Direction', 'From', 'To', 'Container type', 'Qty', 'Mode', 'ETD', 'ETA', 'Status']]
      .concat(mine().map(s => [s.booking, s.dir, DB.port(s.pol).name, DB.port(s.pod).name, s.type, s.qty, s.mode, s.etd, s.eta, DB.status(s).label]));
    csv(`royal-ocean-shipments-${client.id}.csv`, rows);
  }
  function csv(name, rows) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(c => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- delegated clicks ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.track) track(t.dataset.track);
    else if (t.dataset.up) upload(t.dataset.up, t.dataset.doc);
    else if (t.dataset.rebook) rebook(t.dataset.rebook, !!t.dataset.edit);
    else if (t.dataset.dl) { const s = D.shipments.find(x => x.booking === t.dataset.b); if (s) DB.openDoc(s, t.dataset.dl).catch(err => UI.toast(err.message)); }
    else if (t.dataset.inv) { const v = D.invoices.find(x => x.id === t.dataset.inv), s = v && DB.shipment(v.shipmentId); if (s) DB.openDoc(s, 'Invoice').catch(err => UI.toast(err.message)); else UI.toast('Ask your account manager for this invoice PDF.'); }
    else if (t.dataset.pay) open(`<div class="in"><h2>Pay ${E(t.dataset.pay)}</h2><p>Please transfer to:</p><div class="secret">Royal Ocean Shipping &amp; Logistics PVT LTD
Bank: [your bank name]
IBAN: [your IBAN]
Reference: ${E(t.dataset.pay)}</div><p class="muted">Send the transfer slip to ${E(manager.name)} and we’ll mark it paid the same day. Online card payment can be added later.</p></div>`);
    else if (t.dataset.go) { select('t-ship'); const el = $('bk-' + t.dataset.go); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  });

  function render() {
    DB.save();
    header(); cardOngoing(); cardPorts(); cardActions(); cardSearch($('q') ? $('q').value : '');
    tabLabels(); panelShipments(); panelRebook(); panelFinance();
    if (!can.track) ['ongoing', 'ports', 'actions', 'searchCard'].forEach(id => $(id).hidden = true);
  }
  DB.onChange = render;
  render();
})().catch(e => { if (e.message !== 'redirect') { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<div class="demo">Something went wrong loading your dashboard. Please refresh, or contact Royal Ocean.</div>'); } });
