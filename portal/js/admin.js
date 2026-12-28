/* Royal Ocean — staff admin panel */
(async function () {
  const me = await Auth.require(['admin', 'staff']);
  const isAdmin = me.role === 'admin';
  UI.demoBanner('Open the client portal in this browser to see your changes from the client’s side.');
  const D = new Proxy({}, { get: (_, k) => DB.data[k] }), E = UI.esc, I = UI.icon;
  const $ = id => document.getElementById(id);
  const dlg = $('dlg'), body = $('dlgBody'), view = $('view');
  const ACCESS = { full: 'Full access', tracking: 'Tracking only', finance: 'Finance only' };
  const today = () => new Date().toISOString().slice(0, 10);
  const ava = id => { const s = DB.staff(id); return s ? `<span class="who-ava" style="background:${s.color}">${E(s.name[0])}</span>${E(s.name)}` : '—'; };
  const company = id => (DB.client(id) || {}).company || '—';
  const portalUrl = () => location.href.replace(/admin\/.*$/, 'index.html');
  const open = html => { if (dlg.open) dlg.close(); dlg.className = ''; body.innerHTML = html; dlg.showModal(); };
  const close = () => dlg.close();

  /* ---------- header ---------- */
  $('idchips').innerHTML = `<span class="chip"><span>Staff Workspace</span></span><span class="chip"><span>Signed in:</span> ${E(me.name)}</span><span class="chip"><span>Role:</span> ${isAdmin ? 'Admin' : 'Staff'}</span><span class="chip"><span>Date:</span> ${UI.short(today())}</span>`;
  document.querySelectorAll('[data-ic]').forEach(b => b.innerHTML = I(b.dataset.ic));
  $('meBtn').textContent = me.name.slice(0, 2).toUpperCase();
  $('meBtn').style.background = me.color;
  $('mePop').innerHTML = `<div class="who"><b>${E(me.name)}</b><small class="muted">${E(me.title)} · ${isAdmin ? 'Admin' : 'Staff'}</small></div>${DB.live ? '' : '<a href="../dashboard.html" id="asClient">View client portal (demo client)</a>'}<button type="button" id="outBtn">${I('out')} Sign out</button>`;
  $('outBtn').onclick = Auth.logout;
  if (!DB.live) $('asClient').onclick = e => { e.preventDefault(); sessionStorage.setItem('rosl.portal.session', JSON.stringify({ id: 'c-1', kind: 'client' })); location.href = '../dashboard.html'; };
  const pops = () => document.querySelectorAll('.pop.open');
  const toggle = id => e => { e.stopPropagation(); const p = $(id), o = !p.classList.contains('open'); pops().forEach(x => x.classList.remove('open')); p.classList.toggle('open', o); };
  $('meBtn').onclick = toggle('mePop'); $('gearBtn').onclick = toggle('mePop'); $('bellBtn').onclick = toggle('bellPop');
  document.addEventListener('click', e => { if (!e.target.closest('.pop')) pops().forEach(x => x.classList.remove('open')); });

  /* ---------- numbers ---------- */
  const active = () => D.shipments.filter(s => s.stage < 6);
  const bal = v => v.amount - v.paid;
  const overdue = v => bal(v) > 0 && UI.days(v.due) < 0;
  /* Cash over the next 14 days. Overdue client money is left out until it arrives, overdue agent
     payments count as due today, and `low` is the most Royal Ocean has to cover from its own cash. */
  const HORIZON = 14;
  function cash() {
    const moves = D.invoices.filter(v => bal(v) > 0 && !overdue(v) && UI.days(v.due) <= HORIZON)
      .map(v => ({ due: v.due, name: company(v.clientId), ref: v.id, amt: bal(v) }))
      .concat(D.payables.filter(p => p.status !== 'Paid' && UI.days(p.due) <= HORIZON)
        .map(p => ({ due: p.due < today() ? today() : p.due, late: p.due < today(), name: p.agent, ref: p.id, amt: -p.amount })))
      .sort((a, b) => a.due.localeCompare(b.due) || a.amt - b.amt);
    let run = 0, low = 0, lowDay = null;
    moves.forEach(m => { run += m.amt; m.run = run; if (run < low) { low = run; lowDay = m.due; } });
    const sum = f => moves.filter(f).reduce((n, m) => n + Math.abs(m.amt), 0);
    return { moves, inn: sum(m => m.amt > 0), out: sum(m => m.amt < 0), outCount: moves.filter(m => m.amt < 0).length, net: run, low, lowDay,
      late: D.invoices.filter(overdue).reduce((n, v) => n + bal(v), 0) };
  }
  const signed = n => (n < 0 ? '−' : '+') + UI.money(Math.abs(n));
  const attention = s => s.delayed || (s.pending || []).length > 0 || s.buy > s.sell;

  const SECTIONS = [
    ['overview', 'Overview', 'grid'], ['jobs', 'Jobs', 'shipbox'], ['requests', 'Requests', 're'],
    ['clients', 'Clients', 'users'], ['finance', 'Finance', 'wallet'], ['team', 'Team', 'gear']
  ];
  function nav(cur) {
    const badge = { requests: D.requests.filter(r => r.status === 'Requested').length, overview: isAdmin ? D.approvals.filter(a => a.status === 'Pending').length : 0 };
    $('anav').innerHTML = SECTIONS.map(([k, l, ic]) => `<a href="#${k}"${k === cur ? ' aria-current="page"' : ''}>${I(ic)} ${l}${badge[k] ? `<span class="n">${badge[k]}</span>` : ''}</a>`).join('');
  }

  /* ---------- top cards (same layout as the client dashboard) ---------- */
  let donutDir = 'IMPORT', topQ = '';
  function tops() {
    const recv = D.invoices.reduce((n, v) => n + bal(v), 0), od = D.invoices.filter(overdue).reduce((n, v) => n + bal(v), 0);
    const K = cash(), net = K.net;
    const margin = active().reduce((n, s) => n + s.sell - s.buy, 0), sell = active().reduce((n, s) => n + s.sell, 0);
    const att = active().filter(attention);
    $('kToday').innerHTML = `<div class="hd"><h3><span class="live"></span>Today at Royal Ocean</h3><a class="link" href="#jobs">Manage</a></div>
      <div class="tiles">
        <a class="tile" href="#jobs"><small>Open jobs</small><b class="num">${active().length}</b><em class="${att.length ? 'warn' : 'up'}">${att.length} need attention</em></a>
        <a class="tile" href="#finance"><small>Receivables</small><b class="num">${UI.money(recv)}</b><em class="${od ? 'down' : 'up'}">${od ? UI.money(od) + ' overdue' : 'Nothing overdue'}</em></a>
        <a class="tile" href="#finance"><small>Agents · 14 days</small><b class="num">${UI.money(K.out)}</b><em class="warn">${K.outCount} payment${K.outCount === 1 ? '' : 's'}</em></a>
        <div class="tile"><small>Margin · open jobs</small><b class="num">${UI.money(margin)}</b><em class="${margin >= 0 ? 'up' : 'down'}">${sell ? (margin / sell * 100).toFixed(1) : 0}% of revenue</em></div>
      </div>
      <div class="net ${net < 0 ? 'neg' : ''}"><span>${net < 0 ? 'Cash gap' : 'Net cash in'} · 14 days</span><span class="num">${net < 0 ? '−' : '+'}${UI.money(Math.abs(net))}</span></div>`;

    const by = {};
    active().filter(s => s.dir === donutDir).forEach(s => { const p = DB.port(donutDir === 'IMPORT' ? s.pol : s.pod).name; by[p] = (by[p] || 0) + s.qty; });
    $('kPorts').innerHTML = `<div class="hd"><h3>Shipments by Port</h3><button class="link" type="button" id="jobsCsv">Download Full Report</button></div>
      <div class="seg" role="group" aria-label="Direction"><button type="button" data-dir="IMPORT" aria-pressed="${donutDir === 'IMPORT'}">Import</button><button type="button" data-dir="EXPORT" aria-pressed="${donutDir === 'EXPORT'}">Export</button></div>
      ${UI.donut(Object.entries(by).sort((a, b) => b[1] - a[1]), 'No open ' + donutDir.toLowerCase() + ' jobs')}`;
    $('kPorts').querySelectorAll('[data-dir]').forEach(b => b.onclick = () => { donutDir = b.dataset.dir; tops(); });
    $('jobsCsv').onclick = () => {
      const rows = [['Booking', 'Client', 'Direction', 'From', 'To', 'Container type', 'Qty', 'Mode', 'ETD', 'ETA', 'Status', 'Sell', 'Buy', 'Margin', 'Owner']]
        .concat(D.shipments.map(s => [s.booking, company(s.clientId), s.dir, DB.port(s.pol).name, DB.port(s.pod).name, s.type, s.qty, s.mode, s.etd, s.eta, DB.status(s).label, s.sell, s.buy, s.sell - s.buy, (DB.staff(s.owner) || {}).name || '']));
      UI.saveFile(`royal-ocean-jobs-${today()}.csv`, new Blob([rows.map(r => r.map(c => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })).catch(() => {});
    };

    const appr = D.approvals.filter(a => a.status === 'Pending');
    $('kAppr').innerHTML = `<div class="hd"><h3>Approvals Required</h3>${appr.length ? `<span class="badge pending">${appr.length} pending</span>` : ''}</div>
      <div class="stack">${appr.map(a => `<div class="act">
        <div class="r1"><span>${E(a.title.split(' — ')[0])}</span><span class="badge pending">Pending</span></div>
        <p class="lane">${E(a.title.split(' — ')[1] || '')}</p><p class="task muted" style="font-size:12px">${E(a.detail)}</p>
        ${isAdmin ? `<div class="btns" style="margin-top:10px"><button class="b gb sm" type="button" data-appr="${E(a.id)}" data-v="Approved">${I('check')} Approve</button><button class="b sm danger" type="button" data-appr="${E(a.id)}" data-v="Rejected">Reject</button></div>` : '<p class="muted" style="font-size:11px;margin-top:8px">Only the admin can approve.</p>'}
      </div>`).join('') || '<div class="empty">Nothing to approve. 🎉</div>'}</div>`;

    if (!$('kSearch').dataset.ready) {
      $('kSearch').innerHTML = `<div class="hd"><h3>Search Jobs</h3><button class="link" type="button" id="newJobTop">${I('plus')} New job</button></div>
        <label class="search">${I('search')}<span class="sr">Search jobs</span><input id="tq" type="search" placeholder="Booking, client, B/L or container"></label>
        <div class="stack res" id="tres"></div>`;
      $('kSearch').dataset.ready = 1;
      $('tq').oninput = e => { topQ = e.target.value; searchRes(); };
      $('newJobTop').onclick = () => jobForm(null);
    }
    searchRes();
    const n = appr.length + D.requests.filter(r => r.status === 'Requested').length;
    $('bellBtn').innerHTML = I('bell') + (n ? '<i class="dot"></i>' : '');
    $('bellPop').innerHTML = appr.map(a => `<div class="n"><b>${E(a.title)}</b><small>Waiting for approval</small></div>`)
      .concat(D.requests.filter(r => r.status === 'Requested').map(r => `<div class="n"><b>${E(company(r.clientId))}</b> asked for a booking<small>${E(DB.port(r.pol).name)} → ${E(DB.port(r.pod).name)} · ${E(r.type)} × ${E(r.qty)}</small></div>`))
      .concat(D.activity.slice(0, 3).map(a => `<div class="n">${E(a.t)}<small>${E(a.d)} · ${UI.ago(a.at)}</small></div>`)).join('') || '<div class="n">No new notifications</div>';
  }
  function searchRes() {
    const q = topQ.trim().toLowerCase();
    const hits = D.shipments.filter(s => !q || [s.booking, company(s.clientId), s.container, s.vessel, s.pol, s.pod, DB.port(s.pol).name, DB.port(s.pod).name].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (a.stage >= 6) - (b.stage >= 6) || attention(b) - attention(a) || a.eta.localeCompare(b.eta)).slice(0, 20);
    $('tres').innerHTML = hits.map(s => `<button class="act" type="button" data-open="${E(s.id)}">
      <div class="r1"><span>Booking ${E(s.booking)} • <em>${s.dir}</em></span><span class="badge ${DB.status(s).key}">${DB.status(s).label}</span></div>
      <p class="cap">${E(company(s.clientId))} • ${UI.date(s.eta)}</p><div class="big">${E(s.pol.slice(2))} → ${E(s.pod.slice(2))}</div></button>`).join('') || `<div class="empty">No job matches “${E(q)}”.</div>`;
  }

  /* ---------- overview ---------- */
  function overview() {
    const K = cash(), max = Math.max(K.inn, K.out, 1);
    const att = active().filter(attention);
    const newReq = D.requests.filter(r => r.status === 'Requested');
    view.innerHTML = `<div class="sec"><h2>Overview</h2><a class="b gb" href="#jobs">${I('shipbox')} All jobs</a></div>
      <div class="cols">
        <div class="colstack">
        <article class="card"><div class="hd"><h3>Jobs needing attention</h3><a class="link" href="#jobs">All jobs →</a></div>
          <div class="tbl-wrap"><table><thead><tr><th>Job</th><th>Client</th><th>Route</th><th>Owner</th><th>Issue</th><th>Status</th></tr></thead><tbody>
          ${att.map(s => `<tr class="click" data-job="${E(s.id)}"><td><b>${E(s.booking)}</b><small>${s.dir}</small></td><td>${E(company(s.clientId))}</td><td>${E(s.pol.slice(2))} → ${E(s.pod.slice(2))}</td><td>${ava(s.owner)}</td><td>${[s.delayed ? 'Delayed' : '', (s.pending || []).length ? 'Waiting on client docs' : '', s.buy > s.sell ? 'Loss-making' : ''].filter(Boolean).join(' · ')}</td><td><span class="badge ${DB.status(s).key}">${DB.status(s).label}</span></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nothing needs attention right now.</td></tr>'}
          </tbody></table></div></article>
        <article class="card"><div class="hd"><h3>New booking requests</h3><a class="link" href="#requests">All requests →</a></div>
          ${newReq.map(r => `<div class="ap"><b>${E(company(r.clientId))}</b><small>${E(DB.port(r.pol).name)} → ${E(DB.port(r.pod).name)} · ${E(r.type)} × ${E(r.qty)} · ready ${UI.short(r.ready)}</small><div class="btns"><a class="b" href="#requests">Open</a></div></div>`).join('') || '<p class="muted">No new requests.</p>'}
        </article>
        <article class="card feed"><div class="hd"><h3>Client portal activity</h3><span class="live"></span></div>
          ${D.activity.slice(0, 6).map(a => `<div class="it"><i style="background:var(--${{ green: 'green', blue: 'blue', orange: 'orange', red: 'red' }[a.c] || 'blue'})"></i><div><b>${E(a.t)}</b><small>${E(a.d)} · ${UI.ago(a.at)}</small></div></div>`).join('')}
        </article>
        </div>
        <article class="card cash"><div class="hd"><h3>Cash position · next 14 days</h3></div>
          <div class="line">Expected from clients <b class="num">${UI.money(K.inn)}</b></div><div class="bar"><i style="width:${K.inn / max * 100}%;background:var(--green)"></i></div>
          <div class="line">Due to agents &amp; carriers <b class="num">${UI.money(K.out)}</b></div><div class="bar"><i style="width:${K.out / max * 100}%;background:var(--red)"></i></div>
          <div class="net ${K.low < 0 ? 'neg' : ''}"><span>${K.low < 0 ? `Cash needed by ${UI.short(K.lowDay)}` : 'Client money covers every payment'}</span><span class="num">${K.low < 0 ? UI.money(-K.low) : signed(K.net)}</span></div>
          ${K.late ? `<p class="muted cashnote">${UI.money(K.late)} overdue from clients is not counted until it arrives.</p>` : ''}
          <h3 style="margin:16px 0 2px;font-size:13px">Day by day</h3>
          <ul class="flow">${K.moves.map(m => `<li><span>${UI.short(m.due)}</span><span>${E(m.name)}<small>${E(m.ref)}${m.late ? ' · payment overdue' : ''}</small></span><span class="num"><b>${signed(m.amt)}</b><small class="${m.run < 0 ? 'neg' : ''}">running ${signed(m.run)}</small></span></li>`).join('') || '<li class="muted">Nothing due in the next 14 days.</li>'}</ul>
          <h3 style="margin:16px 0 6px;font-size:13px">Overdue clients</h3>
          ${D.invoices.filter(overdue).map(v => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0"><div style="flex:1"><b style="font-weight:500">${E(company(v.clientId))}</b><small style="display:block;color:var(--red)">${E(v.id)} · overdue ${-UI.days(v.due)} days</small></div><b class="num">${UI.money(bal(v))}</b><button class="b" type="button" data-remind="${E(v.id)}">Remind</button></div>`).join('') || '<p class="muted">None 👍</p>'}
        </article>
      </div>`;
  }

  /* ---------- jobs ---------- */
  let jobFilter = 'open', jobOwner = '', jobQ = '';
  function jobs() {
    const list = D.shipments.filter(s => (jobFilter === 'all' || (jobFilter === 'open' ? s.stage < 6 : jobFilter === 'attention' ? s.stage < 6 && attention(s) : s.stage >= 6))
      && (!jobOwner || s.owner === jobOwner)
      && (!jobQ || [s.booking, company(s.clientId), s.container, s.pol, s.pod].join(' ').toLowerCase().includes(jobQ.toLowerCase())))
      .sort((a, b) => a.eta.localeCompare(b.eta));
    view.innerHTML = `<article class="card">
      <div class="hd"><h3>Jobs &amp; shipments</h3><button class="b gb" type="button" id="newJob">${I('plus')} New job</button></div>
      <div class="filters">
        <label class="search">${I('search')}<span class="sr">Search jobs</span><input id="jq" type="search" placeholder="Booking, client, container…" value="${E(jobQ)}"></label>
        <div class="pills">${[['open', 'Open'], ['attention', 'Needs attention'], ['done', 'Delivered'], ['all', 'All']].map(([k, l]) => `<button type="button" data-jf="${k}" aria-pressed="${jobFilter === k}">${l}</button>`).join('')}</div>
        <select class="sm" id="jo" aria-label="Owner"><option value="">All owners</option>${D.staff.map(s => `<option value="${E(s.id)}"${s.id === jobOwner ? ' selected' : ''}>${E(s.name)}</option>`).join('')}</select>
      </div>
      <div class="tbl-wrap"><table><thead><tr><th>Booking</th><th>Client</th><th>Route</th><th>Cargo</th><th>ETA</th><th>Owner</th><th class="right">Margin</th><th>Docs</th><th>Status</th></tr></thead><tbody>
      ${list.map(s => { const m = s.sell - s.buy; return `<tr class="click" data-job="${E(s.id)}"><td><b>${E(s.booking)}</b><small>${s.dir}</small></td><td>${E(company(s.clientId))}</td><td>${E(DB.port(s.pol).name)} → ${E(DB.port(s.pod).name)}</td><td>${E(s.type)} × ${E(s.qty)}<small>${E(s.mode)}</small></td><td>${UI.short(s.eta)}</td><td>${ava(s.owner)}</td><td class="right num ${m < 0 ? 'neg' : 'pos'}">${m < 0 ? '−' : ''}${UI.money(Math.abs(m))}</td><td>${(s.docs || []).length}/${DB.DOCS.length}${(s.pending || []).length ? ` <span class="badge pending">${s.pending.length} pending</span>` : ''}</td><td><span class="badge ${DB.status(s).key}">${DB.status(s).label}</span></td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">No jobs match.</td></tr>'}
      </tbody></table></div></article>`;
    $('jq').oninput = e => { jobQ = e.target.value; const pos = e.target.selectionStart; jobs(); $('jq').focus(); $('jq').setSelectionRange(pos, pos); };
    view.querySelectorAll('[data-jf]').forEach(b => b.onclick = () => { jobFilter = b.dataset.jf; jobs(); });
    $('jo').onchange = e => { jobOwner = e.target.value; jobs(); };
    $('newJob').onclick = () => jobForm(null);
  }

  function jobForm(id, fromReq) {
    const s = id ? DB.shipment(id) : null, r = fromReq || {};
    const ports = Object.keys(DB.PORTS).map(p => `<option value="${p}">${DB.port(p).name} (${p})</option>`).join('');
    const v = (k, d) => E(s ? s[k] : (r[k] != null ? r[k] : d));
    if (dlg.open) dlg.close();
    body.innerHTML = `<form id="jf"><h2>${s ? 'Booking ' + E(s.booking) : 'New job'}</h2>
      ${s ? `<p class="muted">${E(company(s.clientId))} · ${E(s.container)} · changes appear in the client’s portal straight away.</p>` : ''}
      <div class="row2"><div class="f"><label for="j-client">Client</label><select id="j-client" ${s ? 'disabled' : ''}>${D.clients.map(c => `<option value="${E(c.id)}">${E(c.company)}</option>`).join('')}</select></div>
        <div class="f"><label for="j-owner">Owner</label><select id="j-owner">${D.staff.map(x => `<option value="${E(x.id)}">${E(x.name)}</option>`).join('')}</select></div></div>
      <div class="row2"><div class="f"><label for="j-pol">From</label><select id="j-pol">${ports}</select></div><div class="f"><label for="j-pod">To</label><select id="j-pod">${ports}</select></div></div>
      <div class="row2"><div class="f"><label for="j-dir">Direction</label><select id="j-dir"><option>IMPORT</option><option>EXPORT</option></select></div>
        <div class="f"><label for="j-type">Container / cargo</label><input id="j-type" value="${v('type', '40ft High Cube')}"></div></div>
      <div class="row2"><div class="f"><label for="j-qty">Quantity</label><input id="j-qty" type="number" min="1" value="${v('qty', 1)}"></div>
        <div class="f"><label for="j-mode">Mode</label><select id="j-mode">${['FCL by Sea', 'LCL by Sea', 'Air', 'Road'].map(m => `<option>${m}</option>`).join('')}</select></div></div>
      <div class="row2"><div class="f"><label for="j-etd">ETD</label><input id="j-etd" type="date" value="${v('etd', r.ready || today())}"></div><div class="f"><label for="j-eta">ETA</label><input id="j-eta" type="date" value="${v('eta', today())}"></div></div>
      <div class="row2"><div class="f"><label for="j-vessel">Vessel / voyage</label><input id="j-vessel" value="${v('vessel', '')}"></div><div class="f"><label for="j-cont">Container no.</label><input id="j-cont" value="${v('container', '')}"></div></div>
      <div class="f"><label for="j-stage">Tracking status (client sees this)</label><select id="j-stage">${DB.STAGES.map((t, i) => `<option value="${i}">${i + 1}. ${t}</option>`).join('')}</select></div>
      <label class="check"><input type="checkbox" id="j-delay" ${s && s.delayed ? 'checked' : ''}> Mark as delayed</label>
      <div class="row2"><div class="f"><label for="j-sell">Sell (charge client) $</label><input id="j-sell" type="number" min="0" value="${v('sell', 0)}"></div><div class="f"><label for="j-buy">Buy (agent + carrier) $</label><input id="j-buy" type="number" min="0" value="${v('buy', 0)}"></div></div>
      <div class="f"><label>Documents available to client</label><div class="docs">${DB.DOCS.map(d => `<label class="check" style="font-size:12px;width:48%"><input type="checkbox" name="jdoc" value="${E(d)}" ${s && s.docs.includes(d) ? 'checked' : ''}> ${E(d)}</label>`).join('')}</div></div>
      <div class="f"><label for="j-file">Upload a document for the client</label><div class="row2"><select id="j-ftype">${DB.DOCS.concat(['Invoice', 'Other']).map(d => `<option>${E(d)}</option>`).join('')}</select><input id="j-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.xls,.xlsx,.doc,.docx"></div><small>The client can download it from their dashboard. Upload a new file to replace the old one.</small></div>
      <div class="f"><label for="j-req">Ask the client for a document</label><input id="j-req" placeholder="e.g. Submit Packing List"><small>${s && s.pending.length ? 'Currently waiting for: ' + s.pending.map(E).join(', ') : 'Shows in their “Actions Required”.'}</small></div>
      ${s && isAdmin ? '<details><summary>Price history</summary><div id="jLog"></div></details>' : ''}
      <div class="actions"><button class="b" type="button" id="jCancel">Cancel</button><button class="b or lg">${s ? 'Save changes' : 'Create job'}</button></div></form>`;
    if (dlg.open) dlg.close(); dlg.className = 'drawer'; dlg.showModal();
    const set = (i, val) => { if (val != null) $(i).value = val; };
    set('j-client', s ? s.clientId : r.clientId); set('j-owner', s ? s.owner : me.id); set('j-pol', s ? s.pol : r.pol || 'PKKHI'); set('j-pod', s ? s.pod : r.pod || 'AEJEA');
    set('j-dir', s ? s.dir : 'EXPORT'); set('j-mode', s ? s.mode : r.mode || 'FCL by Sea'); set('j-stage', s ? s.stage : 0);
    $('jCancel').onclick = close;
    if (s && isAdmin) priceHistory($('jLog'), s.id);
    $('jf').onsubmit = async e => {
      e.preventDefault();
      const btn = e.target.querySelector('.or'); btn.disabled = true;
      let x;
      try { x = s || { id: 's' + Date.now(), booking: await DB.nextNumber('job'), docs: [], pending: [], history: [] }; }
      catch (err) { btn.disabled = false; UI.toast('Couldn’t get a job number: ' + err.message); return; }
      const prevStage = s ? s.stage : -1;
      Object.assign(x, {
        clientId: s ? s.clientId : $('j-client').value, owner: $('j-owner').value, pol: $('j-pol').value, pod: $('j-pod').value, dir: $('j-dir').value,
        type: $('j-type').value, qty: +$('j-qty').value || 1, mode: $('j-mode').value, etd: $('j-etd').value, eta: $('j-eta').value,
        vessel: $('j-vessel').value, container: $('j-cont').value, stage: +$('j-stage').value, delayed: $('j-delay').checked,
        sell: +$('j-sell').value || 0, buy: +$('j-buy').value || 0,
        docs: [...body.querySelectorAll('[name=jdoc]:checked')].map(c => c.value)
      });
      const req = $('j-req').value.trim(); if (req && !x.pending.includes(req)) x.pending.push(req);
      if (!s) { D.shipments.push(x); if (fromReq) fromReq.status = 'Booked'; }
      if (x.stage !== prevStage) DB.log(`${x.booking} → ${DB.STAGES[x.stage]}`, `${company(x.clientId)} · updated by ${me.name}`, 'blue');
      if (x.buy > x.sell && x.sell > 0 && !D.approvals.some(a => a.ref === x.id && a.status === 'Pending')) D.approvals.push({ id: 'a' + Date.now(), ref: x.id, title: `Loss-making job ${x.booking}`, detail: `${me.name} · ${company(x.clientId)} · sell ${UI.money(x.sell)} vs buy ${UI.money(x.buy)}`, status: 'Pending' });
      const file = $('j-file').files[0];
      if (file) {
        if (file.size > 10 * 1024 * 1024) { btn.disabled = false; UI.toast('That file is over 10 MB.'); return; }
        await DB.save();
        try { await DB.uploadDoc(x, $('j-ftype').value, file, null, false); }
        catch (err) { btn.disabled = false; UI.toast('Upload failed: ' + err.message); return; }
      }
      DB.save(); close(); UI.toast(s ? 'Saved — the client sees the update now.' : `Job ${x.booking} created.`); route();
    };
  }
  // Leaves the style alone when another dialog has already opened in its place.
  dlg.addEventListener('close', () => { if (!dlg.open) dlg.className = ''; });

  /* ---------- requests ---------- */
  function requests() {
    const list = D.requests.slice().sort((a, b) => b.created.localeCompare(a.created));
    view.innerHTML = `<article class="card"><div class="hd"><h3>Booking requests from clients</h3></div>
      <p class="muted" style="margin:-4px 0 12px">Clients send these from “Rebook” or “New booking request” in their portal. Quote them, then convert to a job once confirmed.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Client</th><th>Route</th><th>Cargo</th><th>Ready</th><th>Notes</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr><td><b>${E(company(r.clientId))}</b><small>Sent ${UI.short(r.created)}</small></td><td>${E(DB.port(r.pol).name)} → ${E(DB.port(r.pod).name)}</td><td>${E(r.type)} × ${E(r.qty)}<small>${E(r.mode)}</small></td><td>${UI.short(r.ready)}</td><td style="max-width:220px">${E(r.notes || '—')}</td><td><span class="badge ${r.status.toLowerCase()}">${E(r.status)}</span></td>
        <td class="right" style="white-space:nowrap">${r.status === 'Requested' ? `<button class="b" type="button" data-rq="${E(r.id)}" data-v="Quoted">Mark quoted</button> ` : ''}${['Requested', 'Quoted'].includes(r.status) ? `<button class="b or" type="button" data-convert="${E(r.id)}">Convert to job</button> <button class="b danger" type="button" data-rq="${E(r.id)}" data-v="Declined">Decline</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No requests yet.</td></tr>'}
      </tbody></table></div></article>`;
  }

  /* ---------- clients & access ---------- */
  let userFilter = 'all';
  function clients() {
    const users = D.users.filter(u => userFilter === 'all' || u.status.toLowerCase() === userFilter);
    view.innerHTML = `<div class="grid4">
        <div class="card kpi"><small>Client companies</small><b>${D.clients.length}</b></div>
        <div class="card kpi"><small>Portal users</small><b>${D.users.length}</b></div>
        <div class="card kpi"><small>Signed in this week</small><b>${D.users.filter(u => u.lastLogin && UI.days(u.lastLogin) >= -7).length}</b></div>
        <div class="card kpi"><small>Invites not yet used</small><b>${D.users.filter(u => u.status === 'Invited').length}</b></div>
      </div>
      <article class="card" style="margin-top:12px"><div class="hd"><h3>Client logins</h3><div class="btns"><button class="b gb" type="button" id="newCo">${I('plus')} New client company</button><button class="b gb" type="button" id="newUser">${I('plus')} Create client login</button></div></div>
        <div class="filters"><div class="pills">${[['all', 'All users'], ['active', 'Active'], ['invited', 'Invite pending'], ['suspended', 'Suspended']].map(([k, l]) => `<button type="button" data-uf="${k}" aria-pressed="${userFilter === k}">${l}</button>`).join('')}</div></div>
        <div class="tbl-wrap"><table><thead><tr><th>Company</th><th>User</th><th>Access</th><th>Account manager</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead><tbody>
        ${users.map(u => { const c = DB.client(u.clientId) || {}; return `<tr><td><b>${E(c.company)}</b><small>ID ${E(c.id)}</small></td><td>${E(u.name)}<small>${E(u.email)}</small></td><td>${ACCESS[u.access]}</td><td>${ava(c.manager)}</td><td>${u.lastLogin ? UI.short(u.lastLogin) : 'Never'}</td><td><span class="badge ${u.status.toLowerCase()}">${u.status === 'Invited' ? 'Invite pending' : E(u.status)}</span></td><td class="right"><button class="b" type="button" data-user="${E(u.id)}">Manage</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">No users here.</td></tr>'}
        </tbody></table></div></article>
      <div class="cols3">${Object.entries({ full: 'Shipments, tracking, documents, rebooking and invoices.', tracking: 'Shipment status and documents only — for warehouse or logistics staff. No prices.', finance: 'Invoices, statements and payments only — for accounts teams.' }).map(([k, d]) => `<div class="card"><h3>${ACCESS[k]}</h3><p class="muted" style="margin-top:6px;font-size:12px">${d}</p></div>`).join('')}</div>`;
    view.querySelectorAll('[data-uf]').forEach(b => b.onclick = () => { userFilter = b.dataset.uf; clients(); });
    $('newUser').onclick = () => userForm();
    $('newCo').onclick = companyForm;
  }

  function shareBox(u, pw) {
    const c = DB.client(u.clientId);
    const msg = `Dear ${u.name},\n\nYour Royal Ocean client portal is ready. Track shipments, download documents and see invoices any time.\n\nSign in: ${portalUrl()}\nEmail: ${u.email}\nTemporary password: ${pw}\n\nYou'll set your own password the first time you sign in.\n\nRoyal Ocean Shipping & Logistics`;
    open(`<div class="in"><h2>Login ready for ${E(u.name)}</h2><p class="muted">${E(c.company)} · ${ACCESS[u.access]}</p>
      <div class="note warn">Copy this now — the temporary password is not shown again. Send it by email; avoid group chats.</div>
      <div class="secret" id="msg">${E(msg)}</div>
      <div class="actions"><a class="b" href="mailto:${E(u.email)}?subject=${encodeURIComponent('Your Royal Ocean portal login')}&body=${encodeURIComponent(msg)}">Open in email</a><button class="b or lg" type="button" id="copy">Copy message</button></div></div>`);
    $('copy').onclick = () => { navigator.clipboard.writeText(msg).then(() => UI.toast('Copied.'), () => UI.toast('Select the text and copy it manually.')); };
  }

  function userForm() {
    open(`<form id="uf"><h2>Create client login</h2><p class="muted">The client gets a temporary password and sets their own on first sign-in.</p>
      <div class="f"><label for="u-co">Client company</label><select id="u-co">${D.clients.map(c => `<option value="${E(c.id)}">${E(c.company)} (ID ${c.id})</option>`).join('')}</select></div>
      <div class="row2"><div class="f"><label for="u-name">Full name</label><input id="u-name" required></div><div class="f"><label for="u-email">Work email</label><input id="u-email" type="email" required></div></div>
      <div class="f"><label>Access level</label><div class="choice">${Object.entries(ACCESS).map(([k, l], i) => `<label><input type="radio" name="acc" value="${k}"${i ? '' : ' checked'}>${l}<small>${{ full: 'Everything', tracking: 'No prices', finance: 'Invoices only' }[k]}</small></label>`).join('')}</div></div>
      <div class="actions"><button class="b" type="button" id="uCancel">Cancel</button><button class="b or lg">Create login</button></div></form>`);
    $('uCancel').onclick = close;
    $('uf').onsubmit = async e => {
      e.preventDefault();
      const u = { clientId: $('u-co').value, name: $('u-name').value.trim(), email: $('u-email').value.trim().toLowerCase(), access: body.querySelector('[name=acc]:checked').value };
      const btn = e.target.querySelector('.or'); btn.disabled = true; btn.textContent = 'Creating…';
      try {
        const r = await DB.userAdmin('create_client_user', u);
        if (!DB.live) DB.log(`Login created for ${company(u.clientId)}`, `${u.name} · by ${me.name}`, 'orange');
        shareBox(u, r.tempPassword); route();
      } catch (err) { btn.disabled = false; btn.textContent = 'Create login'; UI.toast(err.message); }
    };
  }

  function companyForm() {
    open(`<form id="cf"><h2>New client company</h2>
      <div class="f"><label for="c-name">Company name</label><input id="c-name" required></div>
      <div class="row2"><div class="f"><label for="c-mgr">Account manager</label><select id="c-mgr">${D.staff.map(s => `<option value="${E(s.id)}">${E(s.name)}</option>`).join('')}</select></div>
        <div class="f"><label for="c-terms">Payment terms</label><select id="c-terms"><option>50% advance · balance on arrival</option><option>100% advance</option><option>100% before release</option><option>30 days on balance</option></select></div></div>
      <div class="actions"><button class="b" type="button" id="cCancel">Cancel</button><button class="b or lg">Add company</button></div></form>`);
    $('cCancel').onclick = close;
    $('cf').onsubmit = e => {
      e.preventDefault();
      const id = String(D.clients.length ? Math.max(...D.clients.map(c => +c.id || 0)) + 1 : 1001);
      D.clients.push({ id, company: $('c-name').value.trim(), status: 'Active', manager: $('c-mgr').value, terms: $('c-terms').value });
      DB.save(); close(); UI.toast('Company added — now create a login for them.'); route(); userForm(); $('u-co').value = id;
    };
  }

  function manageUser(id) {
    const u = D.users.find(x => x.id === id), c = DB.client(u.clientId);
    open(`<div class="in"><h2>${E(u.name)}</h2><p class="muted">${E(u.email)} · ${E(c.company)} · last sign-in ${u.lastLogin ? UI.short(u.lastLogin) : 'never'}</p>
      <div class="f"><label for="m-acc">Access level</label><select id="m-acc">${Object.entries(ACCESS).map(([k, l]) => `<option value="${k}"${k === u.access ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="btns"><button class="b" type="button" id="m-save">Save access</button><button class="b" type="button" id="m-reset">Reset password</button>
        ${isAdmin ? `<button class="b ${u.status === 'Suspended' ? '' : 'danger'}" type="button" id="m-sus">${u.status === 'Suspended' ? 'Re-activate' : 'Suspend access'}</button><button class="b danger" type="button" id="m-del">Delete login</button>` : ''}</div>
      ${isAdmin ? '' : '<small class="muted">Only an admin can suspend or delete a login.</small>'}</div>`);
    const act = async (action, extra, done) => {
      body.querySelectorAll('button').forEach(b => b.disabled = true);
      try { const r = await DB.userAdmin(action, Object.assign({ userId: u.id }, extra)); done(r); route(); }
      catch (err) { body.querySelectorAll('button').forEach(b => b.disabled = false); UI.toast(err.message); }
    };
    $('m-save').onclick = () => act('set_access', { access: $('m-acc').value }, () => { close(); UI.toast('Access updated.'); });
    $('m-reset').onclick = () => act('reset_password', {}, r => shareBox(u, r.tempPassword));
    if (isAdmin) {
      const suspended = u.status === 'Suspended';
      $('m-sus').onclick = () => act(suspended ? 'reactivate' : 'suspend', {}, () => {
        if (!DB.live) DB.log(`${u.name} ${suspended ? 're-activated' : 'suspended'}`, `${c.company} · by ${me.name}`, suspended ? 'green' : 'red');
        close(); UI.toast(suspended ? 'Access restored.' : 'Access suspended — they can no longer sign in.');
      });
      $('m-del').onclick = () => { if (confirm(`Delete ${u.name}'s login? They will no longer be able to sign in.`)) act('delete_user', {}, () => { close(); UI.toast('Login deleted.'); }); };
    }
  }

  /* ---------- finance ---------- */
  function finance() {
    const inv = D.invoices.slice().sort((a, b) => (bal(a) <= 0) - (bal(b) <= 0) || a.due.localeCompare(b.due));
    view.innerHTML = `<article class="card"><div class="hd"><h3>Client receivables</h3><div class="btns">${isAdmin ? `<button class="b" type="button" id="invSet">${I('gear')} Invoice settings</button>` : ''}<button class="b gb" type="button" id="newInv">${I('plus')} New invoice</button></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>Invoice</th><th>Client</th><th>Booking</th><th class="right">Amount</th><th class="right">Received</th><th class="right">Balance</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${inv.map(v => { const s = DB.shipment(v.shipmentId), b = bal(v), st = b <= 0 ? ['paid', 'Paid'] : overdue(v) ? ['overdue', `Overdue ${-UI.days(v.due)}d`] : v.paid ? ['due', 'Advance paid'] : ['due', 'Unpaid'];
        return `<tr><td><b>${E(v.id)}</b></td><td>${E(company(v.clientId))}</td><td>${E(s ? s.booking : '')}</td><td class="right num">${UI.money(v.amount)}</td><td class="right num">${UI.money(v.paid)}</td><td class="right num"><b>${UI.money(b)}</b>${v.doc && b > 0 ? `<small>${owedPkr(v)}</small>` : ''}</td><td>${UI.short(v.due)}</td><td><span class="badge ${st[0]}">${st[1]}</span></td><td class="right" style="white-space:nowrap">${v.doc ? `<button class="b" type="button" data-view="${E(v.id)}">View</button> ` : ''}${b > 0 ? `<button class="b" type="button" data-remind="${E(v.id)}">Remind</button> <button class="b or" type="button" data-recv="${E(v.id)}">Record payment</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div></article>
      <article class="card" style="margin-top:12px"><div class="hd"><h3>Agent &amp; carrier payables</h3><button class="b gb" type="button" id="newAp">${I('plus')} New payable</button></div>
      <div class="tbl-wrap"><table><thead><tr><th>Ref</th><th>Agent</th><th>Booking</th><th class="right">Amount</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${D.payables.slice().sort((a, b) => (a.status === 'Paid') - (b.status === 'Paid') || a.due.localeCompare(b.due)).map(p => { const s = DB.shipment(p.shipmentId); return `<tr><td><b>${E(p.id)}</b></td><td>${E(p.agent)}</td><td>${E(s ? s.booking : '')}</td><td class="right num">${UI.money(p.amount)}</td><td>${UI.short(p.due)}</td><td><span class="badge ${p.status === 'Paid' ? 'paid' : p.status === 'Awaiting approval' ? 'requested' : 'sent'}">${E(p.status)}</span></td><td class="right">${p.status !== 'Paid' && isAdmin ? `<button class="b" type="button" data-paid="${E(p.id)}">Mark paid</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div></article>
      ${isAdmin ? `<article class="card" style="margin-top:12px"><div class="hd"><h3>Price changes</h3></div><p class="muted" style="margin:-4px 0 12px">Every change to a price, payment or bank detail, and who made it. Only admins see this, and nobody can edit it here.</p><div id="fLog"></div></article>` : ''}`;
    financeForms();
    if (isAdmin) priceHistory($('fLog'));
  }

  /* Who changed which price. `jobId` limits it to one job. */
  const FIELD = { sell: 'Selling price', buy: 'Buying price', amount: 'Amount', paid: 'Received', due: 'Due date', doc: 'Charges or details', bank: 'Bank details', status: 'Status', agent: 'Agent', id: 'Number' };
  async function priceHistory(el, jobId) {
    let rows;
    try { rows = await DB.priceHistory(jobId); } catch (e) { el.innerHTML = '<p class="muted">Couldn’t load the history.</p>'; return; }
    const val = (r, x) => x == null || x === '' ? '—' : ['sell', 'buy', 'amount', 'paid'].includes(r.field) ? '$' + Number(x).toLocaleString('en-US') : r.field === 'due' ? UI.short(x) : E(x);
    const what = r => r.field === 'doc' ? 'edited' : r.field === 'bank' ? 'changed' : `${val(r, r.old)} → <b>${val(r, r.new)}</b>`;
    el.innerHTML = rows.length ? `<div class="tbl-wrap"><table><thead><tr><th>When</th><th>Who</th>${jobId ? '' : '<th>What</th>'}<th>Change</th></tr></thead><tbody>${rows.map(r => `<tr><td>${E(new Date(r.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td>${E(r.name)}</td>${jobId ? '' : `<td>${E(r.kind)}${r.ref === 'company' ? '' : ' ' + E(r.ref)}</td>`}<td>${FIELD[r.field] || E(r.field)}: ${what(r)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No changes yet.</p>';
  }

  /* Invoices are billed in PKR but tracked in USD, like jobs and agent payments, at the invoice's own exchange rate. */
  const owedPkr = v => Invoice.pkr(Math.round(bal(v) * v.doc.ex));

  function recvBox(v) {
    const inPkr = !!v.doc, owed = inPkr ? Math.round(bal(v) * v.doc.ex) : bal(v);
    open(`<form id="rf"><h2>Record payment · ${E(v.id)}</h2><p class="muted">${E(company(v.clientId))} · balance ${inPkr ? owedPkr(v) + ` (${UI.money(bal(v))})` : UI.money(owed)}</p>
      <div class="f"><label for="r-amt">Amount received ${inPkr ? 'PKR' : '$'}</label><input id="r-amt" type="number" inputmode="decimal" min="0.01" step="0.01" max="${owed}" value="${owed}" required></div>
      <div class="actions"><button class="b" type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="b or lg">Save</button></div></form>`);
    $('rf').onsubmit = ev => {
      ev.preventDefault();
      const got = +$('r-amt').value;
      v.paid = got >= owed ? v.amount : Math.min(v.amount, Math.round((v.paid + (inPkr ? got / v.doc.ex : got)) * 100) / 100);
      DB.log(`${company(v.clientId)} paid ${inPkr ? Invoice.pkr(got) : UI.money(got)}`, v.id, 'green'); close(); UI.toast('Payment recorded. The client sees it now.'); route();
    };
  }

  function viewInvoice(v) {
    open(`<div class="in"><h2>Invoice ${E(v.id)}</h2><div class="btns"><button class="b or" type="button" id="iv-pdf">${I('dl')} Download PDF</button><button class="b" type="button" id="iv-edit">${I('edit')} Edit</button></div>
      <div class="paper">${Invoice.svg(v.id, v.doc)}</div></div>`);
    dlg.className = 'wide';
    $('iv-pdf').onclick = e => Invoice.download(v.id, v.doc, e.currentTarget);
    $('iv-edit').onclick = () => invoiceForm(v);
  }

  const CHARGES = ['OCEAN FREIGHT', 'AIR FREIGHT', 'ROAD FREIGHT', 'HEAVY LOAD SURCHARGE', 'DOCUMENTATION', 'TERMINAL HANDLING', 'CUSTOMS CLEARANCE', 'TRANSPORTATION', 'DEMURRAGE', 'INSURANCE'];
  function invoiceForm(v) {
    const lastEx = (D.invoices.filter(x => x.doc).sort((a, b) => b.issued.localeCompare(a.issued))[0] || { doc: {} }).doc.ex || '';
    const port = c => { const p = DB.port(c); return [p.name, p.country].filter(Boolean).join(', ').toUpperCase(); };
    const fromJob = s => {
      const co = company(s.clientId).toUpperCase(), size = (String(s.type).match(/^(\d+)ft/) || [])[1], q = size ? s.qty + 'X' + size : String(s.qty);
      const old = (D.invoices.find(x => x.shipmentId === s.id && x.doc) || {}).doc || {};
      return Object.assign({ billTo: co, party: co, agent: '', rep: '', mbl: '', hbl: '', carrier: '', commodity: '', nw: '', gw: '' },
        Object.fromEntries(['billTo', 'party', 'agent', 'rep', 'mbl', 'hbl', 'carrier', 'commodity', 'nw', 'gw'].filter(k => old[k]).map(k => [k, old[k]])),
        { job: s.booking, file: '', vessel: (s.vessel || '').replace(' · ', ' / '), arrival: s.eta || '', jobDate: '', pol: port(s.pol), pod: port(s.pod), dest: port(s.pod), qty: q, containers: s.container || '' },
        { cur: 'USD', ex: lastEx, date: today(), discount: 0, advance: 0, lines: [{ d: /Air/.test(s.mode) ? 'AIR FREIGHT' : /Road/.test(s.mode) ? 'ROAD FREIGHT' : 'OCEAN FREIGHT', q, r: s.sell ? Math.round(s.sell / s.qty * 100) / 100 : '', c: 'USD', x: lastEx, t: 0 }] });
    };
    const ships = D.shipments.slice().sort((a, b) => (a.stage >= 6) - (b.stage >= 6) || b.booking.localeCompare(a.booking));
    let doc = v ? JSON.parse(JSON.stringify(v.doc)) : fromJob(ships[0]);
    const auto = v ? v.id : DB.peekNumber('invoice');
    const F = (k, label, o = {}) => `<div class="f"><label for="n-${k}">${label}</label>${o.area ? `<textarea id="n-${k}" data-k="${k}" rows="2">${E(doc[k])}</textarea>` : `<input id="n-${k}" data-k="${k}" value="${E(doc[k])}"${o.attr ? ' ' + o.attr : ''}>`}</div>`;
    const MONEY = 'type="number" inputmode="decimal" min="0" step="any"';
    const due = v ? v.due : '';
    open(`<form id="nf"><h2>${v ? 'Edit invoice' : 'New invoice'}</h2>
      <div class="row2"><div class="f"><label for="n-ship">Job</label><select id="n-ship" ${v ? 'disabled' : ''}>${ships.map(s => `<option value="${E(s.id)}"${v && v.shipmentId === s.id ? ' selected' : ''}>${E(s.booking)} · ${E(company(s.clientId))}</option>`).join('')}</select></div>
        <div class="f"><label for="n-id">Invoice no.</label><input id="n-id" required value="${E(auto)}" ${v ? 'disabled' : ''}>${v ? '' : '<small>Given automatically. Change it only if you need to.</small>'}</div></div>
      <div id="n-rest"></div>
      <datalist id="n-heads">${CHARGES.map(c => `<option value="${c}">`).join('')}</datalist>
      <div class="actions"><button class="b" type="button" id="n-cancel">Cancel</button><button class="b or lg">${v ? 'Save changes' : 'Create invoice'}</button></div></form>`);
    dlg.className = 'wide';
    const rest = $('n-rest');
    const draw = () => {
      const keepDue = $('n-due') ? $('n-due').value : due;
      rest.innerHTML = `<div class="row2">${F('date', 'Invoice date', { attr: 'type="date" required' })}<div class="f"><label for="n-due">Payment due</label><input id="n-due" type="date" required value="${E(keepDue)}"></div></div>
        <div class="row2">${F('billTo', 'Invoice to', { area: 1 })}${F('party', 'Shipper / consignee', { area: 1 })}</div>
        <details class="more"><summary>Shipment details</summary>
          <div class="row2">${F('mbl', 'MBL')}${F('hbl', 'HBL')}</div><div class="row2">${F('vessel', 'Vessel / voyage')}${F('carrier', 'Carrier')}</div>
          <div class="row2">${F('pol', 'Port of loading')}${F('pod', 'Port of discharge')}</div><div class="row2">${F('dest', 'Destination port')}${F('arrival', 'Arrival date', { attr: 'type="date"' })}</div>
          <div class="row2">${F('commodity', 'Commodity')}${F('qty', 'Quantity')}</div><div class="row2">${F('nw', 'Net weight')}${F('gw', 'Gross weight')}</div>
          ${F('containers', 'Container numbers', { area: 1 })}<div class="row2">${F('agent', 'Clearing agent')}${F('rep', 'Sales rep')}</div>
          <div class="row2">${F('file', 'File job no.', { attr: 'placeholder="Same as invoice no."' })}${F('jobDate', 'Job date', { attr: 'type="date"' })}</div></details>
        ${F('ex', 'Exchange rate (PKR for 1 USD)', { attr: MONEY + ' required' })}
        <h3>Charges</h3><div id="n-lines"></div>
        <button class="b" type="button" id="n-add">${I('plus')} Add charge</button>
        <div class="row2">${F('discount', 'Discount (PKR)', { attr: MONEY })}${v ? '' : F('advance', 'Advance already received (PKR)', { attr: MONEY })}</div>
        <dl class="sum" id="n-sum"></dl>`;
      $('n-add').onclick = () => { doc.lines.push({ d: '', q: 1, r: '', c: 'USD', x: doc.ex, t: 0 }); lines(); body.querySelector(`#l-d-${doc.lines.length - 1}`).focus(); };
      lines();
    };
    const lines = () => {
      $('n-lines').innerHTML = doc.lines.map((l, i) => { const f = (k, label, attr) => `<div class="f f-${k}"><label for="l-${k}-${i}">${label}</label><input id="l-${k}-${i}" data-i="${i}" data-lk="${k}" value="${E(l[k])}" ${attr}></div>`;
        return `<fieldset class="ln"><legend class="sr">Charge ${i + 1}</legend>${f('d', 'Charge', 'list="n-heads" required')}${f('q', 'Quantity', 'required placeholder="3X20"')}${f('r', 'Rate', MONEY + ' required')}
          <div class="f f-c"><label for="l-c-${i}">Currency</label><select id="l-c-${i}" data-i="${i}" data-lk="c"><option${l.c === 'USD' ? ' selected' : ''}>USD</option><option${l.c === 'PKR' ? ' selected' : ''}>PKR</option></select></div>
          ${f('x', 'Ex rate', MONEY + (l.c === 'PKR' ? ' disabled' : ' required'))}${f('t', 'Tax %', MONEY)}<div class="tot"><small>Total PKR</small><b class="num" data-tot="${i}"></b></div>
          <button class="ib" type="button" data-rm="${i}" aria-label="Remove charge ${i + 1}"${doc.lines.length < 2 ? ' disabled' : ''}>×</button></fieldset>`; }).join('');
      sum();
    };
    const sum = () => {
      const T = Invoice.calc(doc);
      T.lines.forEach((l, i) => { body.querySelector(`[data-tot="${i}"]`).textContent = Invoice.num(l.total); });
      $('n-sum').innerHTML = [['Total excluding tax', T.net], ['Sales tax', T.tax], ['Discount', -(+doc.discount || 0)], ...(+doc.advance ? [['Advance received', -doc.advance]] : []), ['Balance PKR', T.balance]].map(([k, n]) => `<div><dt>${k}</dt><dd class="num">${n < 0 ? '−' : ''}${Invoice.num(Math.abs(n))}</dd></div>`).join('') + `<div class="muted"><dt>Invoice value in USD</dt><dd class="num">${Invoice.num(T.usd)}</dd></div>`;
    };
    rest.oninput = e => {
      const d = e.target.dataset, val = e.target.value;
      if (d.k === 'ex') { doc.lines.forEach((l, i) => { if (String(l.x) === String(doc.ex)) { l.x = val; $('l-x-' + i).value = val; } }); doc.ex = val; }
      else if (d.k) doc[d.k] = val;
      else if (d.lk) { doc.lines[d.i][d.lk] = val; if (d.lk === 'c') return lines(); }
      sum();
    };
    rest.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { doc.lines.splice(b.dataset.rm, 1); lines(); } };
    if (!v) $('n-ship').onchange = e => { doc = fromJob(DB.shipment(e.target.value)); draw(); };
    $('n-cancel').onclick = close;
    draw();
    $('nf').onsubmit = async ev => {
      ev.preventDefault();
      ['ex', 'discount', 'advance'].forEach(k => { doc[k] = +doc[k] || 0; });
      doc.lines.forEach(l => { l.r = +l.r || 0; l.x = +l.x || 0; l.t = +l.t || 0; });
      doc.company = v ? doc.company : D.company;
      const T = Invoice.calc(doc), bad = doc.lines.findIndex(l => !Invoice.count(l.q));
      if (bad >= 0) { UI.toast('Start the quantity with a number, e.g. 1 or 3X20.'); $('l-q-' + bad).focus(); return; }
      if (!doc.ex || doc.lines.some(l => l.c === 'USD' && !l.x)) { UI.toast('Enter the exchange rate.'); return; }
      if (T.due <= 0) { UI.toast('The invoice total must be more than zero.'); return; }
      if (T.balance < 0) { UI.toast('The advance is more than the invoice total.'); return; }
      if (v && T.usd < v.paid) { UI.toast(`${UI.money(v.paid)} is already received, so the invoice can’t be lower than that.`); return; }
      const btn = ev.target.querySelector('.or'); btn.disabled = true;
      let inv = v;
      if (v) Object.assign(v, { amount: T.usd, due: $('n-due').value, issued: doc.date, doc });
      else {
        const typed = $('n-id').value.trim(), s = DB.shipment($('n-ship').value); let id = typed;
        if (typed === auto) { try { id = await DB.nextNumber('invoice'); } catch (err) { btn.disabled = false; UI.toast('Couldn’t get an invoice number: ' + err.message); return; } }
        else if (D.invoices.some(x => x.id === typed)) { btn.disabled = false; UI.toast('That invoice number already exists.'); return; }
        inv = { id, clientId: s.clientId, shipmentId: s.id, amount: T.usd, paid: Math.min(T.usd, Math.round(doc.advance / doc.ex * 100) / 100), due: $('n-due').value, issued: doc.date, doc };
        D.invoices.push(inv);
        DB.log(`Invoice ${id} created`, `${company(s.clientId)} · by ${me.name}`, 'blue');
      }
      route(); viewInvoice(inv); UI.toast(v ? 'Invoice updated.' : `Invoice ${inv.id} created. The client sees it now.`);
    };
  }

  function invoiceSettings() {
    const c = D.company, N = D.numbering;
    const f = (k, l, area) => `<div class="f"><label for="c-${k}">${l}</label>${area ? `<textarea id="c-${k}" rows="${area}">${E(c[k])}</textarea>` : `<input id="c-${k}" value="${E(c[k])}">`}</div>`;
    const num = (k, l) => `<h3>${l}</h3><div class="row2"><div class="f"><label for="q-${k}-p">Pattern</label><input id="q-${k}-p" value="${E(N[k].pattern)}" required></div>
        <div class="row2 keep"><div class="f"><label for="q-${k}-n">Next no.</label><input id="q-${k}-n" type="number" min="1" value="${N[k].monthly && N[k].period !== today().slice(0, 7) ? 1 : E(N[k].next)}" required></div><div class="f"><label for="q-${k}-d">Digits</label><input id="q-${k}-d" type="number" min="1" max="6" value="${E(N[k].digits)}" required></div></div></div>
      <label class="check"><input type="checkbox" id="q-${k}-m" ${N[k].monthly ? 'checked' : ''}> Start again from 1 every month</label><p class="muted">Next one: <b id="q-${k}-x"></b></p>`;
    open(`<form id="sf2"><h2>Invoice settings</h2>
      ${num('job', 'Job numbers')}${num('invoice', 'Invoice numbers')}<p class="muted">{MM} is the month, {YY} the year and {N} the running number.</p>
      <h3>Printed on every new invoice</h3>${f('name', 'Company name')}${f('address', 'Address', 2)}<div class="row2">${f('tel', 'Phone')}${f('mail', 'Email')}</div>${f('ntn', 'NTN')}${f('bank', 'Bank details', 5)}${f('notes', 'Notes', 5)}
      <div class="actions"><button class="b" type="button" id="s-cancel">Cancel</button><button class="b or lg">Save</button></div></form>`);
    const read = k => ({ pattern: $(`q-${k}-p`).value.trim(), next: +$(`q-${k}-n`).value, digits: +$(`q-${k}-d`).value, monthly: $(`q-${k}-m`).checked });
    const show = () => ['job', 'invoice'].forEach(k => { const q = read(k); $(`q-${k}-x`).textContent = DB.formatNumber(q.pattern, q.digits, q.next); });
    show(); $('sf2').oninput = show; $('s-cancel').onclick = close;
    $('sf2').onsubmit = async e => {
      e.preventDefault();
      const nums = { job: read('job'), invoice: read('invoice') };
      for (const q of Object.values(nums)) {
        if (!q.pattern.includes('{N}') || !/^[\w-]+$/.test(q.pattern.replace(/\{(MM|YY|N)\}/g, ''))) { UI.toast('A pattern needs {N}, and can only use letters, numbers and dashes around it.'); return; }
        if (q.monthly && !(q.pattern.includes('{MM}') && q.pattern.includes('{YY}'))) { UI.toast('Restarting every month needs {MM} and {YY} in the pattern, so numbers don’t repeat.'); return; }
      }
      const co = Object.fromEntries(['name', 'address', 'tel', 'mail', 'ntn', 'bank', 'notes'].map(k => [k, $('c-' + k).value.trim()]));
      try { await DB.saveInvoiceSettings(co, nums); close(); UI.toast('Saved. New invoices use these details.'); route(); }
      catch (err) { UI.toast('Couldn’t save: ' + err.message); }
    };
  }

  /* The portal can't send messages itself, so staff send the reminder from their own WhatsApp or email. */
  function remindBox(v) {
    const s = DB.shipment(v.shipmentId), late = overdue(v);
    const msg = `Dear ${company(v.clientId)} team,\n\nA reminder that ${v.doc ? `${owedPkr(v)} (${UI.money(bal(v))})` : UI.money(bal(v))} is ${late ? 'overdue' : 'due'} on invoice ${v.id}${s ? ` (booking ${s.booking})` : ''}. The due date ${late ? 'was' : 'is'} ${UI.short(v.due)}.\n\nPlease share the payment confirmation once it is sent.\n\nThank you,\n${me.name}\nRoyal Ocean Shipping & Logistics`;
    open(`<div class="in"><h2>Remind ${E(company(v.clientId))}</h2><p class="muted">${E(v.id)} · ${UI.money(bal(v))} · ${late ? `${-UI.days(v.due)} days overdue` : 'due ' + UI.short(v.due)}</p>
      <div class="f"><label for="rm-msg">Message</label><textarea id="rm-msg" rows="10">${E(msg)}</textarea></div>
      <div class="actions"><button class="b" type="button" id="rm-copy">Copy message</button><a class="b or lg" id="rm-wa" target="_blank" rel="noopener">Open in WhatsApp</a></div></div>`);
    const link = () => { $('rm-wa').href = 'https://wa.me/?text=' + encodeURIComponent($('rm-msg').value); };
    link(); $('rm-msg').oninput = link;
    const note = () => DB.log('Payment reminder prepared', `${company(v.clientId)} · ${v.id}`, 'orange');
    $('rm-wa').addEventListener('click', note);
    $('rm-copy').onclick = () => navigator.clipboard.writeText($('rm-msg').value).then(() => { note(); UI.toast('Copied. Paste it to the client.'); }, () => UI.toast('Select the text and copy it manually.'));
  }

  function payBox(p) {
    const s = DB.shipment(p.shipmentId), inv = D.invoices.filter(v => s && v.shipmentId === s.id), owed = inv.reduce((n, v) => n + bal(v), 0), got = inv.reduce((n, v) => n + v.paid, 0);
    open(`<div class="in"><h2>Mark ${UI.money(p.amount)} as paid?</h2><p class="muted">${E(p.agent)} · ${E(p.id)} · due ${UI.short(p.due)}</p>
      ${p.status === 'Awaiting approval' ? '<div class="note warn">This payment is still waiting for approval. Marking it paid also approves it.</div>' : ''}
      ${inv.length ? `<div class="note">Booking ${E(s.booking)}: the client has paid <b>${UI.money(got)}</b> and still owes <b>${UI.money(owed)}</b>.</div>` : ''}
      <div class="actions"><button class="b" type="button" id="py-no">Cancel</button><button class="b or lg" type="button" id="py-yes">Mark as paid</button></div></div>`);
    $('py-no').onclick = close;
    $('py-yes').onclick = () => {
      p.status = 'Paid';
      D.approvals.filter(a => a.ref === p.id && a.status === 'Pending').forEach(a => { a.status = 'Approved'; });
      DB.log(`Agent paid ${UI.money(p.amount)}`, p.agent, 'green'); close(); UI.toast('Payment recorded.'); route();
    };
  }

  function financeForms() {
    const shipOpts = D.shipments.slice().sort((a, b) => b.booking.localeCompare(a.booking)).map(x => `<option value="${E(x.id)}">${E(x.booking)} · ${E(company(x.clientId))}</option>`).join('');
    $('newInv').onclick = () => { if (D.shipments.length) invoiceForm(null); else UI.toast('Create a job first.'); };
    if (isAdmin) $('invSet').onclick = invoiceSettings;
    $('newAp').onclick = () => {
      open(`<form id="pf"><h2>New agent / carrier payable</h2>
        <div class="row2"><div class="f"><label for="p-id">Reference</label><input id="p-id" required placeholder="AP-320"></div><div class="f"><label for="p-ship">Booking</label><select id="p-ship">${shipOpts}</select></div></div>
        <div class="f"><label for="p-agent">Agent / carrier</label><input id="p-agent" required></div>
        <div class="row2"><div class="f"><label for="p-amt">Amount $</label><input id="p-amt" type="number" min="0" step="0.01" required></div><div class="f"><label for="p-due">Due date</label><input id="p-due" type="date" required></div></div>
        <label class="check"><input type="checkbox" id="p-appr" ${isAdmin ? '' : 'checked disabled'}> Needs admin approval before paying</label>
        <div class="actions"><button class="b" type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="b or lg">Add payable</button></div></form>`);
      $('pf').onsubmit = ev => {
        ev.preventDefault();
        const id = $('p-id').value.trim(); if (D.payables.some(p => p.id === id)) { UI.toast('That reference already exists.'); return; }
        const needs = $('p-appr').checked, sh = DB.shipment($('p-ship').value);
        D.payables.push({ id, agent: $('p-agent').value.trim(), shipmentId: sh ? sh.id : null, amount: +$('p-amt').value, due: $('p-due').value, status: needs ? 'Awaiting approval' : 'Scheduled' });
        if (needs) D.approvals.push({ id: 'a' + Date.now(), ref: id, title: `Agent payment ${UI.money(+$('p-amt').value)} — ${$('p-agent').value.trim()}`, detail: `${me.name} · ${sh ? 'Booking ' + sh.booking : ''} · ref ${id}`, status: 'Pending' });
        close(); UI.toast('Payable added.'); route();
      };
    };
  }

  /* ---------- team ---------- */
  function staffBox(s) {
    open(`<div class="in"><h2>${E(s.name)}</h2><p class="muted">${E(s.email)}</p>
      <div class="note"><b>Forgot their password or lost their phone?</b> This gives them a new temporary password and lets them set up two-step sign-in again.</div>
      <div class="actions"><button class="b" type="button" id="st-reset">Reset login</button></div>
      <div class="note warn" style="margin-top:14px"><b>Left the company?</b> Removing the login stops their access straight away. Their name stays in the price history.</div>
      <div class="f"><label for="st-to">Give their jobs and clients to</label><select id="st-to">${D.staff.filter(x => x.id !== s.id).map(x => `<option value="${E(x.id)}" ${x.id === me.id ? 'selected' : ''}>${E(x.name)}</option>`).join('')}</select></div>
      <label class="check"><input type="checkbox" id="st-sure"> Yes, remove ${E(s.name)}</label>
      <div class="actions"><button class="b danger" type="button" id="st-del" disabled>Remove login</button></div></div>`);
    $('st-sure').onchange = e => $('st-del').disabled = !e.target.checked;
    const run = (b, action, p, done) => b.onclick = async () => { b.disabled = true; try { const r = await DB.userAdmin(action, Object.assign({ userId: s.id }, p())); done(r); route(); } catch (err) { b.disabled = false; UI.toast(err.message); } };
    run($('st-reset'), 'reset_staff', () => ({}), r => staffLogin(s, r.tempPassword));
    run($('st-del'), 'remove_staff', () => ({ to: $('st-to').value }), () => { close(); UI.toast(`${s.name} no longer has access.`); });
  }
  const staffLogin = (p, pw) => open(`<div class="in"><h2>Login ready for ${E(p.name)}</h2><div class="note warn">Copy this now — it is not shown again.</div><div class="secret">Sign in: ${E(portalUrl())}?staff
Email: ${E(p.email)}
Temporary password: ${E(pw)}</div></div>`);

  function team() {
    view.innerHTML = `<article class="card"><div class="hd"><h3>Team &amp; roles</h3>${isAdmin ? `<button class="b gb" type="button" id="newStaff">${I('plus')} Add team member</button>` : ''}</div>
      <div class="tbl-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th class="right">Open jobs</th><th>Clients managed</th>${isAdmin ? '<th></th>' : ''}</tr></thead><tbody>
      ${D.staff.map(s => `<tr><td>${ava(s.id)}<small style="margin-left:30px">${E(s.title)}</small></td><td>${E(s.email)}</td><td><span class="badge ${s.role === 'admin' ? 'quoted' : 'done'}">${s.role === 'admin' ? 'Admin' : 'Staff'}</span></td><td class="right">${active().filter(x => x.owner === s.id).length}</td><td>${D.clients.filter(c => c.manager === s.id).map(c => E(c.company)).join(', ') || '—'}</td>${isAdmin ? `<td class="right">${s.id === me.id ? '' : `<button class="b" type="button" data-staff="${E(s.id)}">Manage</button>`}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>
      <div class="cols cols2"><div class="note"><b>Staff</b> can manage jobs, documents, booking requests and create client logins.</div><div class="note warn"><b>Admin</b> can also approve quotes and payments, record agent payments, and suspend or delete client logins, and reset or remove staff logins.</div></div></article>`;
    view.querySelectorAll('[data-staff]').forEach(b => b.onclick = () => staffBox(DB.staff(b.dataset.staff)));
    if (isAdmin) $('newStaff').onclick = () => {
      open(`<form id="sf"><h2>Add team member</h2>
        <div class="row2"><div class="f"><label for="s-name">Name</label><input id="s-name" required></div><div class="f"><label for="s-email">Work email</label><input id="s-email" type="email" required placeholder="name@royalosl.com"></div></div>
        <div class="row2"><div class="f"><label for="s-title">Job title</label><input id="s-title" placeholder="e.g. Documentation"></div><div class="f"><label for="s-role">Role</label><select id="s-role"><option value="staff">Staff</option><option value="admin">Admin</option></select></div></div>
        <div class="actions"><button class="b" type="button" onclick="this.closest('dialog').close()">Cancel</button><button class="b or lg">Create login</button></div></form>`);
      $('sf').onsubmit = async ev => {
        ev.preventDefault();
        const p = { name: $('s-name').value.trim(), email: $('s-email').value.trim().toLowerCase(), title: $('s-title').value.trim(), role: $('s-role').value };
        try {
          const r = await DB.userAdmin('create_staff', p);
          staffLogin(p, r.tempPassword);
          route();
        } catch (err) { UI.toast(err.message); }
      };
    };
  }

  /* ---------- router + delegated actions ---------- */
  function route() {
    DB.save();
    const k = (location.hash || '#overview').slice(1);
    const fn = { overview, jobs, requests, clients, finance, team }[k] || overview;
    const cur = fn === overview ? 'overview' : k;
    document.body.dataset.view = cur;
    nav(cur);
    tops();
    fn();
  }
  window.addEventListener('hashchange', () => { route(); if (matchMedia('(max-width:640px)').matches) scrollTo(0, 0); });

  /* On phones each table row is shown as a card, so every cell carries its column name. */
  const labelCells = () => view.querySelectorAll('tbody td:not([data-l]):not([colspan])').forEach(td => {
    td.dataset.l = td.closest('table').tHead.rows[0].cells[td.cellIndex].textContent;
  });
  new MutationObserver(labelCells).observe(view, { childList: true, subtree: true });

  document.addEventListener('click', e => {
    const row = e.target.closest('[data-job]');
    if (row && !e.target.closest('button,a')) return jobForm(row.dataset.job);
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.open) return jobForm(d.open);
    if (d.appr) { const a = D.approvals.find(x => x.id === d.appr); a.status = d.v; if (d.v === 'Approved' && a.title.startsWith('Agent payment')) { const p = D.payables.find(x => x.id === a.ref && x.status === 'Awaiting approval'); if (p) p.status = 'Scheduled'; } DB.log(`${d.v}: ${a.title}`, `by ${me.name}`, d.v === 'Approved' ? 'green' : 'red'); UI.toast(d.v + '.'); route(); }
    else if (d.view) viewInvoice(D.invoices.find(x => x.id === d.view));
    else if (d.remind) remindBox(D.invoices.find(x => x.id === d.remind));
    else if (d.rq) { const r = D.requests.find(x => x.id === d.rq); r.status = d.v; UI.toast(`Request ${d.v.toLowerCase()}.`); route(); }
    else if (d.convert) { jobForm(null, D.requests.find(x => x.id === d.convert)); }
    else if (d.user) manageUser(d.user);
    else if (d.paid) payBox(D.payables.find(x => x.id === d.paid));
    else if (d.recv) {
      recvBox(D.invoices.find(x => x.id === d.recv));
    }
  });

  DB.onChange = route;
  route();
})().catch(e => { if (e.message !== 'redirect') { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<div class="demo">Something went wrong loading the admin panel. Please refresh.</div>'); } });
