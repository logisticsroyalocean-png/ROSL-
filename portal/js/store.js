/* Royal Ocean portal — data + sign-in layer.
 *
 * Two backends behind one interface (`DB`, `Auth`):
 *   LIVE  — Supabase (auth, Postgres with row-level security, file storage).
 *           Switched on by filling in js/config.js.
 *   DEMO  — sample data kept in this browser's localStorage. Not secure; for
 *           trying the portal only. Used while js/config.js is empty.
 */
(function () {
  const KEY = 'rosl.portal.v3';
  const SESSION = 'rosl.portal.session';
  const DAY = 864e5;
  const iso = n => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);

  const PORTS = {
    PKKHI: ['Karachi', 'Pakistan'], PKBQM: ['Port Qasim', 'Karachi'], PKLHE: ['Lahore', 'Pakistan'],
    AEJEA: ['Jebel Ali', 'UAE'], GBFXT: ['Felixstowe', 'UK'], KEMBA: ['Mombasa', 'Kenya'],
    CNNGB: ['Ningbo', 'China'], CNSHA: ['Shanghai', 'China'], CNTXG: ['Tianjin', 'China'],
    KRPUS: ['Busan', 'Korea'], DEHAM: ['Hamburg', 'Germany'], BEANR: ['Antwerp', 'Belgium'], SAJED: ['Jeddah', 'Saudi Arabia']
  };

  const STAGES = ['Booking confirmed', 'Cargo received', 'Export customs cleared', 'Vessel departed', 'Arrived at destination', 'Import customs cleared', 'Delivered'];

  const DOCS = ['Booking Confirmation', 'B/L Draft', 'OBL Scan', 'Packing List', 'Commercial Invoice', 'Certificate of Origin'];

  /* Job and invoice numbers: {MM} month, {YY} year, {N} running number, e.g. ROSL-{MM}{YY}{N} → ROSL-082642. */
  const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const period = () => localDay().slice(0, 7);
  const numberFor = (pattern, digits, n, date) => pattern.replace('{MM}', date.slice(5, 7)).replace('{YY}', date.slice(2, 4)).replace('{N}', String(n).padStart(digits, '0'));

  // Shown on invoices until the admin fills in Finance → Invoice settings. Real bank details belong there, never in this public file.
  const COMPANY = {
    name: 'Royal Ocean Shipping & Logistics', address: 'Office address, Karachi, Pakistan', tel: '+923132054736', mail: 'info@royalosl.com', ntn: '0000000-0',
    bank: 'Bank Name: Sample Bank\nBranch Add: Sample Branch, Karachi\nTitle of Account: Royal Ocean Shipping And Logistics\nAccount Number: 0000 0000 0000\nIBAN: PK00 XXXX 0000 0000 0000 0000',
    notes: '1. This is a computer generated invoice and does not need any signature.\n\n2. Any discrepancies noted in the invoice should be brought to our notice within 7 days from the date of invoice.'
  };

  function seed() {
    // [running number, day the job was opened]
    const JOB = Object.fromEntries(Object.entries({ 2431: [1, -80], 2455: [2, -65], 2476: [1, -25], 2482: [2, -12], 2488: [3, -9], 2491: [4, -7], 2493: [5, -4], 2497: [6, -3], 2499: [7, 0] }).map(([k, [n, d]]) => [k, numberFor('ROSL-{MM}{YY}{N}', 2, n, iso(d))]));
    const staff = [
      { id: 'u-mj', name: 'Mujtaba', email: 'mujtaba@royalosl.com', password: 'admin123', role: 'admin', title: 'Managing Director', color: '#ff880e' },
      { id: 'u-wd', name: 'Pricing', email: 'pricing@demo.com', password: 'staff123', role: 'staff', title: 'Rates & overseas agents', color: '#4d6dd6' },
      { id: 'u-rh', name: 'Operations', email: 'operations@demo.com', password: 'staff123', role: 'staff', title: 'Shipments & clients', color: '#6b47c7' },
      { id: 'u-as', name: 'Accounts', email: 'accounts@demo.com', password: 'staff123', role: 'staff', title: 'Invoices & payments', color: '#1e8e5a' }
    ];
    const clients = [
      { id: '5732', company: 'Al-Noor Textiles', status: 'Active', manager: 'u-rh', terms: '50% advance · balance on arrival' },
      { id: '5733', company: 'Sindh Rice Co.', status: 'Active', manager: 'u-wd', terms: '50% advance · balance on arrival' },
      { id: '5734', company: 'Hamza Apparel', status: 'Active', manager: 'u-rh', terms: '100% before release' },
      { id: '5735', company: 'Gulf Trade FZE', status: 'Active', manager: 'u-rh', terms: '30 days on balance' },
      { id: '5736', company: 'Indus Machinery', status: 'Suspended', manager: 'u-mj', terms: '100% advance' }
    ];
    const users = [
      { id: 'c-1', clientId: '5732', name: 'Imran Qureshi', email: 'demo@client.com', password: 'client123', role: 'client', access: 'full', status: 'Active', lastLogin: iso(0), mustChange: false },
      { id: 'c-2', clientId: '5732', name: 'Sana Malik', email: 'accounts@alnoortextiles.com', password: 'Temp-4821', role: 'client', access: 'finance', status: 'Active', lastLogin: iso(-1), mustChange: false },
      { id: 'c-3', clientId: '5733', name: 'Bilal Ahmed', email: 'bilal@sindhrice.pk', password: 'Temp-1180', role: 'client', access: 'full', status: 'Active', lastLogin: iso(0), mustChange: false },
      { id: 'c-4', clientId: '5734', name: 'Hamza Sheikh', email: 'ops@hamzaapparel.com', password: 'Temp-9022', role: 'client', access: 'tracking', status: 'Active', lastLogin: iso(-3), mustChange: false },
      { id: 'c-5', clientId: '5735', name: 'Omar Rahman', email: 'omar@gulftrade.ae', password: 'Temp-7310', role: 'client', access: 'full', status: 'Invited', lastLogin: null, mustChange: true },
      { id: 'c-6', clientId: '5736', name: 'Faisal Khan', email: 'faisal@indusmach.pk', password: 'Temp-6644', role: 'client', access: 'full', status: 'Suspended', lastLogin: iso(-42), mustChange: false }
    ];
    const S = (o) => Object.assign({ docs: [], pending: [], history: [] }, o);
    const shipments = [
      S({ id: 's1', booking: JOB[2482], clientId: '5732', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 10, pol: 'PKBQM', pod: 'AEJEA', etd: iso(-9), eta: iso(3), stage: 3, vessel: 'MSC ANNA · Voy 451W', container: 'MSCU 7781240', owner: 'u-wd', sell: 18400, buy: 16900, docs: ['Booking Confirmation', 'B/L Draft', 'OBL Scan'], pending: ['Submit Packing List'] }),
      S({ id: 's2', booking: JOB[2491], clientId: '5732', dir: 'EXPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 4, pol: 'PKKHI', pod: 'GBFXT', etd: iso(-4), eta: iso(17), stage: 3, vessel: 'MAERSK KENSINGTON · 249W', container: 'MRKU 2210438', owner: 'u-rh', sell: 9200, buy: 8100, docs: ['Booking Confirmation', 'B/L Draft'], pending: ['Upload B/L Draft approval'] }),
      S({ id: 's3', booking: JOB[2497], clientId: '5732', dir: 'IMPORT', mode: 'FCL by Sea', type: '20ft Standard', qty: 2, pol: 'CNNGB', pod: 'PKKHI', etd: iso(-2), eta: iso(14), stage: 1, vessel: 'COSCO PRIDE · 088W', container: 'CSNU 6650912', owner: 'u-wd', sell: 4600, buy: 3950, docs: ['Booking Confirmation'], pending: ['Submit Commercial Invoice'] }),
      S({ id: 's4', booking: JOB[2455], clientId: '5732', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 10, pol: 'PKBQM', pod: 'AEJEA', etd: iso(-60), eta: iso(-38), stage: 6, vessel: 'MSC ANNA · Voy 443W', container: 'MSCU 7710022', owner: 'u-wd', sell: 18100, buy: 16500, docs: ['Booking Confirmation', 'B/L Draft', 'OBL Scan'] }),
      S({ id: 's5', booking: JOB[2431], clientId: '5732', dir: 'EXPORT', mode: 'LCL by Sea', type: '12 CBM', qty: 1, pol: 'PKKHI', pod: 'BEANR', etd: iso(-75), eta: iso(-49), stage: 6, vessel: 'CMA CGM TAGE · 0FE3W', container: 'CMAU 5521873', owner: 'u-rh', sell: 2900, buy: 2400, docs: ['Booking Confirmation', 'B/L Draft', 'OBL Scan'] }),
      S({ id: 's6', booking: JOB[2488], clientId: '5733', dir: 'EXPORT', mode: 'FCL by Sea', type: '20ft Standard', qty: 2, pol: 'PKBQM', pod: 'KEMBA', etd: iso(-6), eta: iso(5), stage: 4, vessel: 'ONE HARMONY · 031W', container: 'ONEU 1188234', owner: 'u-wd', sell: 7600, buy: 6480, docs: ['Booking Confirmation', 'B/L Draft'], pending: ['Upload signed Certificate of Origin'] }),
      S({ id: 's7', booking: JOB[2493], clientId: '5734', dir: 'EXPORT', mode: 'LCL by Sea', type: '12 CBM', qty: 1, pol: 'PKKHI', pod: 'GBFXT', etd: iso(-1), eta: iso(24), stage: 2, vessel: 'HMM OSLO · 012W', container: 'HMMU 4401227', owner: 'u-rh', sell: 3470, buy: 3060, docs: ['Booking Confirmation'] }),
      S({ id: 's8', booking: JOB[2476], clientId: '5736', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft Standard', qty: 1, pol: 'CNNGB', pod: 'PKKHI', etd: iso(-20), eta: iso(8), stage: 3, delayed: true, vessel: 'EVER LIBRA · 1129W', container: 'EGHU 9033412', owner: 'u-mj', sell: 3900, buy: 4080, docs: ['Booking Confirmation', 'B/L Draft'] }),
      S({ id: 's9', booking: JOB[2499], clientId: '5735', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 3, pol: 'CNSHA', pod: 'AEJEA', etd: iso(2), eta: iso(21), stage: 0, vessel: 'OOCL TOKYO · 054W', container: 'OOLU 3321456', owner: 'u-wd', sell: 8700, buy: 8180, docs: ['Booking Confirmation'] })
    ];
    // [no., shipment, issued, due, paid in USD, commodity]
    const invoices = [
      [4, 's1', -10, 9, 9200, 'COTTON TOWELS'], [5, 's2', -5, 20, 4600, 'COTTON TOWELS'], [1, 's4', -58, -30, 18100, 'COTTON TOWELS'],
      [3, 's7', -20, -9, 0, 'GARMENTS'], [6, 's6', -8, 6, 3800, 'RICE'], [2, 's8', -45, -21, 0, 'MACHINE PARTS']
    ].map(([n, sid, issued, due, paid, commodity]) => {
      const s = shipments.find(x => x.id === sid), id = numberFor('ROSL-{MM}{YY}{N}', 3, n, iso(issued)), co = clients.find(c => c.id === s.clientId).company.toUpperCase();
      const box = (/^\d+ft/.test(s.type) ? s.type.slice(0, 2) : ''), port = c => PORTS[c].join(', ').toUpperCase(), docs = 95;
      return { id, clientId: s.clientId, shipmentId: sid, amount: s.sell, paid, due: iso(due), issued: iso(issued), doc: {
        company: COMPANY, billTo: co, party: co, agent: '', rep: '', mbl: '', hbl: '', job: s.booking, file: '', vessel: s.vessel.replace(' · ', ' / '), arrival: s.eta, jobDate: '', date: iso(issued),
        pol: port(s.pol), pod: port(s.pod), dest: port(s.pod), carrier: s.vessel.split(' ')[0], commodity, nw: '', gw: '', qty: s.qty + (box ? 'X' + box : ''), containers: s.container, cur: 'USD', ex: 282, discount: 0, advance: 0,
        lines: [{ d: s.mode === 'Air' ? 'AIR FREIGHT' : 'OCEAN FREIGHT', q: box ? s.qty + 'X' + box : s.qty, r: Math.round((s.sell - docs) / s.qty * 100) / 100, c: 'USD', x: 282, t: 0 }, { d: 'DOCUMENTATION', q: 1, r: docs, c: 'USD', x: 282, t: 0 }]
      } };
    });
    const payables = [
      { id: 'AP-311', agent: 'Gulf Star Shipping (Dubai)', shipmentId: 's1', amount: 4200, due: iso(4), status: 'Awaiting approval' },
      { id: 'AP-309', agent: 'Seaway Freight (Mombasa)', shipmentId: 's6', amount: 2950, due: iso(7), status: 'Scheduled' },
      { id: 'AP-305', agent: 'Ningbo Ocean Agency', shipmentId: 's3', amount: 3950, due: iso(10), status: 'Scheduled' },
      { id: 'AP-301', agent: 'Euro Cargo Line (UK)', shipmentId: 's2', amount: 8100, due: iso(14), status: 'Scheduled' }
    ];
    const approvals = [
      { id: 'a1', title: 'Quote Q-3391 below 10% margin', detail: 'Pricing · Sindh Rice Co. · 2 × 40ft PQM → JED · 7.2% margin', status: 'Pending' },
      { id: 'a2', ref: 'AP-311', title: 'Agent payment $4,200 — Gulf Star Shipping', detail: 'Operations · Booking ' + JOB[2482] + ' · release before arrival', status: 'Pending' },
      { id: 'a3', title: 'Credit terms for Gulf Trade FZE', detail: 'Operations · 30-day balance on ~$18k/month', status: 'Pending' }
    ];
    const requests = [
      { id: 'r1', clientId: '5732', from: 's5', pol: 'PKKHI', pod: 'BEANR', type: '12 CBM', qty: 1, mode: 'LCL by Sea', ready: iso(12), notes: 'Same cargo as last time', status: 'Quoted', created: iso(-2) }
    ];
    const activity = [
      { t: 'Al-Noor Textiles signed in', d: 'Viewed Booking ' + JOB[2482] + ' tracking', c: 'green', at: Date.now() - 2 * 6e4 },
      { t: 'Sindh Rice Co. uploaded a file', d: 'Certificate of Origin draft · ' + JOB[2488], c: 'blue', at: Date.now() - 18 * 6e4 },
      { t: 'Hamza Apparel viewed invoice', d: '' + invoices[3].id + ' · overdue 9 days', c: 'orange', at: Date.now() - 64 * 6e4 }
    ];
    return { staff, clients, users, shipments, invoices, payables, approvals, requests, activity, company: COMPANY,
      numbering: { job: { pattern: 'ROSL-{MM}{YY}{N}', digits: 2, next: 8, monthly: true, period: period() }, invoice: { pattern: 'ROSL-{MM}{YY}{N}', digits: 3, next: 7, monthly: true, period: period() } } };
  }

  const CFG = window.ROSL_CONFIG || {};
  const LIVE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
  const sb = LIVE ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;
  const BUCKET = 'documents';
  const slug = s => String(s).replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  const tempPassword = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ', r = crypto.getRandomValues(new Uint32Array(3)); return 'RO-' + a[r[0] % 24] + a[r[1] % 24] + '-' + (1000 + r[2] % 9000); };

  let db, me = null, onChange = null;

  /* ═════════════ DEMO backend (browser storage) ═════════════ */
  function demoLoad() {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || !db.shipments) { db = seed(); demoSave(); }
    let s; try { s = JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { s = null; }
    const u = s && (s.kind === 'staff' ? db.staff : db.users).find(x => x.id === s.id);
    me = u ? Object.assign({ kind: s.kind }, u) : null;
  }
  function demoSave() { demoPriceLog(); localStorage.setItem(KEY, JSON.stringify(db)); }
  // The live database records price changes itself (price_log in schema.sql); this copies that for the sample data.
  function demoPriceLog() {
    let old; try { old = JSON.parse(localStorage.getItem(KEY)); } catch (e) { old = null; }
    db.priceLog = db.priceLog || [];
    if (!old || !old.shipments) return;
    const add = (kind, ref, refId, field, a, b) => { if (String(a ?? '') !== String(b ?? '')) db.priceLog.unshift({ at: Date.now(), name: me ? me.name : '', kind, ref, refId, field, old: a, new: b }); };
    [['shipments', 'Job', 'booking', ['sell', 'buy']], ['invoices', 'Invoice', 'id', ['amount', 'paid', 'due']], ['payables', 'Agent payment', 'id', ['agent', 'amount', 'due', 'status']]].forEach(([t, kind, ref, fields]) => db[t].forEach(o => {
      const p = old[t].find(x => x.id === o.id);
      fields.forEach(f => { if (p || (typeof o[f] === 'number' && o[f])) add(kind, o[ref], o.id, f, p && p[f], o[f]); });
      if (t === 'invoices' && p && JSON.stringify(p.doc) !== JSON.stringify(o.doc)) add(kind, o.id, o.id, 'doc', 'before', 'after');
    }));
    add('Invoice settings', 'company', 'company', 'bank', (old.company || {}).bank, db.company.bank);
  }

  /* ═════════════ LIVE backend (Supabase) ═════════════ */
  // [jsKey, column] per table; only these fields are ever sent.
  const MAP = {
    clients: [['id'], ['company'], ['status'], ['manager'], ['terms']],
    shipments: [['id'], ['booking'], ['clientId', 'client_id'], ['dir'], ['mode'], ['type'], ['qty'], ['pol'], ['pod'], ['etd'], ['eta'], ['stage'], ['delayed'], ['vessel'], ['container'], ['owner'], ['docs'], ['pending']],
    shipment_costs: [['id', 'shipment_id'], ['sell'], ['buy']],
    invoices: [['id'], ['clientId', 'client_id'], ['shipmentId', 'shipment_id'], ['amount'], ['paid'], ['due'], ['issued'], ['doc']],
    payables: [['id'], ['agent'], ['shipmentId', 'shipment_id'], ['amount'], ['due'], ['status']],
    approvals: [['id'], ['ref'], ['title'], ['detail'], ['status']],
    requests: [['id'], ['clientId', 'client_id'], ['from', 'from_shipment'], ['pol'], ['pod'], ['type'], ['qty'], ['mode'], ['ready'], ['notes'], ['status'], ['created']]
  };
  const NUM = ['qty', 'stage', 'sell', 'buy', 'amount', 'paid'];
  const toRow = (t, o) => { const r = {}; MAP[t].forEach(([k, c]) => { let v = o[k]; if (v === '' && /^(etd|eta|due|issued|ready|created|manager|owner|from|shipmentId)$/.test(k)) v = null; if (v !== undefined) r[c || k] = v; }); return r; };
  const fromRow = (t, row) => { const o = {}; MAP[t].forEach(([k, c]) => { let v = row[c || k]; if (NUM.includes(k) && v != null) v = Number(v); o[k] = v; }); return o; };
  let snap = {};
  const takeSnap = () => {
    snap = {};
    ['clients', 'invoices', 'payables', 'approvals', 'requests'].forEach(t => { snap[t] = {}; db[t].forEach(o => snap[t][o.id] = JSON.stringify(toRow(t, o))); });
    snap.shipments = {}; snap.shipment_costs = {};
    db.shipments.forEach(o => { snap.shipments[o.id] = JSON.stringify(toRow('shipments', o)); snap.shipment_costs[o.id] = JSON.stringify(toRow('shipment_costs', o)); });
  };

  async function must(p) { const { data, error } = await p; if (error) throw new Error(error.message); return data; }

  async function liveLoad() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { me = null; db = emptyDb(); return; }
    const prof = await must(sb.from('profiles').select('*'));
    const { data: level } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    const mine = prof.find(p => p.id === session.user.id);
    if (!mine) { me = null; db = emptyDb(); return; }
    const isStaff = ['admin', 'staff'].includes(mine.role);
    if (isStaff && (!level || level.currentLevel !== 'aal2')) {   // the database shows staff nothing until they enter their code
      db = emptyDb(); me = { kind: 'staff', needsCode: true, id: mine.id, name: mine.name, email: mine.email, role: mine.role, mustChange: mine.must_change }; return;
    }
    const q = t => sb.from(t).select('*');
    const [clients, ships, costs, invoices, payables, approvals, requests, activity, numbering, settings] = await Promise.all([
      must(q('clients')), must(q('shipments').order('eta')), isStaff ? must(q('shipment_costs')) : [],
      must(q('invoices')), isStaff ? must(q('payables')) : [], isStaff ? must(q('approvals').order('created_at')) : [],
      must(q('requests')), isStaff ? must(q('activity').order('at', { ascending: false }).limit(30)) : [],
      isStaff ? must(q('numbering')) : [], isStaff ? must(q('settings').eq('key', 'company')) : []
    ]);
    const price = Object.fromEntries(costs.map(c => [c.shipment_id, { sell: Number(c.sell), buy: Number(c.buy) }]));
    const person = p => ({ id: p.id, name: p.name || p.email, email: p.email, role: p.role, title: p.title || '', color: p.color || '#4d6dd6' });
    db = {
      staff: prof.filter(p => ['admin', 'staff'].includes(p.role)).map(person),
      users: prof.filter(p => p.role === 'client').map(p => ({ id: p.id, clientId: p.client_id, name: p.name, email: p.email, role: 'client', access: p.access, status: p.status, lastLogin: p.last_login, mustChange: p.must_change })),
      clients: clients.map(r => fromRow('clients', r)),
      shipments: ships.map(r => Object.assign(fromRow('shipments', r), price[r.id] || { sell: 0, buy: 0 }, { docs: r.docs || [], pending: r.pending || [] })),
      invoices: invoices.map(r => fromRow('invoices', r)),
      payables: payables.map(r => fromRow('payables', r)),
      approvals: approvals.map(r => fromRow('approvals', r)),
      requests: requests.map(r => fromRow('requests', r)),
      activity: activity.map(a => ({ t: a.t, d: a.d, c: a.c, at: new Date(a.at).getTime() })),
      numbering: Object.fromEntries(numbering.map(n => [n.kind, n])), company: Object.assign({}, COMPANY, settings.length ? settings[0].value : {})
    };
    const base = mine.role === 'client' ? db.users.find(u => u.id === mine.id) : db.staff.find(u => u.id === mine.id);
    me = base ? Object.assign({ kind: mine.role === 'client' ? 'client' : 'staff', mustChange: mine.must_change }, base) : null;
    takeSnap();
  }
  const emptyDb = () => ({ staff: [], users: [], clients: [], shipments: [], invoices: [], payables: [], approvals: [], requests: [], activity: [], numbering: {}, company: COMPANY });

  // Send only what changed since the last load/save. The database rules decide what is allowed.
  let saving = Promise.resolve();
  function liveSave() {
    const job = async () => {
      const isStaff = me && me.kind === 'staff';
      const tables = isStaff ? ['clients', 'shipments', 'shipment_costs', 'invoices', 'payables', 'approvals', 'requests'] : ['requests'];
      for (const t of tables) {
        const list = t === 'shipment_costs' ? db.shipments : db[t];
        for (const o of list) {
          const row = toRow(t, o), js = JSON.stringify(row), prev = snap[t] && snap[t][o.id];
          if (prev === js) continue;
          if (prev === undefined && t !== 'shipment_costs') await must(sb.from(t).insert(row));
          else if (t === 'shipment_costs') await must(sb.from(t).upsert(row));
          else await must(sb.from(t).update(row).eq('id', o.id));
          snap[t] = snap[t] || {}; snap[t][o.id] = js;
        }
      }
    };
    saving = saving.then(job).catch(async e => {
      UI.toast('Couldn’t save: ' + e.message);
      await liveLoad(); if (onChange) onChange();
    });
    return saving;
  }

  async function callFn(action, payload) {
    const { data, error } = await sb.functions.invoke('manage-users', { body: Object.assign({ action }, payload) });
    if (error) {
      let msg = error.message;
      try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch (e) { /* keep generic message */ }
      throw new Error(msg);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  }

  const ready = LIVE ? liveLoad().catch(e => { console.error(e); me = null; db = emptyDb(); }) : Promise.resolve(demoLoad());

  /* ═════════════ shared interface used by the pages ═════════════ */
  const DB = {
    live: LIVE,
    ready,
    get data() { return db; },
    set onChange(fn) { onChange = fn; },
    save() { return LIVE ? liveSave() : Promise.resolve(demoSave()); },
    reset() { localStorage.removeItem(KEY); demoLoad(); },
    async refresh() { if (LIVE) { await saving; await liveLoad(); } },
    PORTS, STAGES, DOCS,
    port(code) { const p = PORTS[code] || [code, '']; return { code, name: p[0], country: p[1] }; },
    staff(id) { return db.staff.find(s => s.id === id); },
    client(id) { return db.clients.find(c => c.id === id); },
    shipment(id) { return db.shipments.find(s => s.id === id); },
    shipmentsFor(clientId) { return db.shipments.filter(s => s.clientId === clientId); },
    status(s) {
      if (s.delayed) return { key: 'delayed', label: 'Delayed' };
      if (s.stage >= 6) return { key: 'delivered', label: 'Delivered' };
      if (s.stage === 5) return { key: 'customs', label: 'Customs' };
      if (s.stage === 4) return { key: 'port', label: 'At Port' };
      if (s.stage >= 3) return { key: 'transit', label: 'In Transit' };
      return { key: 'port', label: s.stage === 0 ? 'Booked' : 'At Origin' };
    },
    log(t, d, c) {
      db.activity.unshift({ t, d, c: c || 'blue', at: Date.now() }); db.activity = db.activity.slice(0, 30);
      if (LIVE) { if (me) sb.from('activity').insert({ t: String(t).slice(0, 200), d: String(d || '').slice(0, 300), c: c || 'blue' }).then(() => {}); }
      else demoSave();
    },
    /** Number the next job or invoice will get. Only a preview: nextNumber() reserves it. */
    peekNumber(kind) {
      const c = db.numbering[kind]; if (!c) return '';
      return numberFor(c.pattern, c.digits, c.monthly && c.period !== period() ? 1 : c.next, localDay());
    },
    formatNumber: (pattern, digits, n) => numberFor(pattern, digits, n, localDay()),
    /** Reserve the next number. Skips any already used, e.g. typed in by hand. */
    async nextNumber(kind) {
      if (LIVE) { const v = String(await must(sb.rpc('next_number', { p_kind: kind }))); const [row] = await must(sb.from('numbering').select('*').eq('kind', kind)); if (row) db.numbering[kind] = row; return v; }
      const c = db.numbering[kind]; let v;
      do { v = DB.peekNumber(kind); c.next = (c.monthly && c.period !== period() ? 1 : c.next) + 1; c.period = period(); }
      while (kind === 'job' ? db.shipments.some(s => s.booking === v) : db.invoices.some(i => i.id === v));
      demoSave(); return v;
    },
    /** Admin only. */
    async saveInvoiceSettings(company, numbering) {
      if (LIVE) {
        await must(sb.from('settings').upsert({ key: 'company', value: company }));
        for (const kind of Object.keys(numbering)) await must(sb.from('numbering').update(Object.assign({ period: period() }, numbering[kind])).eq('kind', kind));
      }
      db.company = company;
      for (const kind of Object.keys(numbering)) Object.assign(db.numbering[kind], numbering[kind], { period: period() });
      if (!LIVE) demoSave();
    },

    /** Admin only: newest price changes, optionally for one job. */
    async priceHistory(refId) {
      if (!LIVE) return (db.priceLog || []).filter(r => !refId || r.refId === refId).slice(0, 50);
      await saving;
      let q = sb.from('price_log').select('*').order('id', { ascending: false }).limit(50);
      if (refId) q = q.eq('ref_id', refId);
      return (await must(q)).map(r => Object.assign(r, { at: new Date(r.at).getTime() }));
    },

    /** Store a document file for a shipment. byClient: the client uploaded it (resolves their pending request). */
    async uploadDoc(s, type, file, resolve, byClient) {
      if (LIVE) {
        const path = `${s.clientId}/${s.booking}/${slug(type)}__${Date.now()}__${slug(file.name.replace(/\.[^.]+$/, ''))}${(file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase()}`;
        await must(sb.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type || undefined }));
        if (byClient) await must(sb.rpc('client_upload_doc', { p_shipment: s.id, p_doc: type, p_resolve: resolve || null }));
      }
      if (type !== 'Other' && type !== 'Invoice' && !s.docs.includes(type)) s.docs.push(type);
      if (resolve) s.pending = s.pending.filter(p => p !== resolve);
      if (byClient) { if (LIVE) { snap.shipments[s.id] = JSON.stringify(toRow('shipments', s)); } else demoSave(); }
    },

    /** Open the latest uploaded file of this document type. */
    async openDoc(s, type) {
      if (!LIVE) { UI.download(type, s.booking); return; }
      const files = await must(sb.storage.from(BUCKET).list(`${s.clientId}/${s.booking}`, { limit: 100, search: slug(type) + '__' }));
      const f = (files || []).filter(x => x.name.startsWith(slug(type) + '__')).sort((a, b) => b.name.localeCompare(a.name))[0];
      if (!f) { UI.toast(`${type} hasn’t been uploaded yet.`); return; }
      const { signedUrl } = await must(sb.storage.from(BUCKET).createSignedUrl(`${s.clientId}/${s.booking}/${f.name}`, 120));
      window.open(signedUrl, '_blank', 'noopener');
    },

    /** Login management (staff). Live: runs in the manage-users server function. */
    async userAdmin(action, p) {
      if (LIVE) { const r = await callFn(action, p); await DB.refresh(); return r; }
      const u = p.userId && db.users.find(x => x.id === p.userId);
      if (action === 'create_client_user' || action === 'create_staff') {
        const email = String(p.email).trim().toLowerCase();
        if (db.users.concat(db.staff).some(x => x.email.toLowerCase() === email)) throw new Error('A login with that email already exists.');
        const pw = tempPassword();
        if (action === 'create_staff') db.staff.push({ id: 'u-' + Date.now(), name: p.name, email, password: pw, role: p.role === 'admin' ? 'admin' : 'staff', title: p.title || '', color: '#00a3c1' });
        else db.users.push({ id: 'c-' + Date.now(), clientId: p.clientId, name: p.name, email, password: pw, role: 'client', access: p.access, status: 'Invited', lastLogin: null, mustChange: true });
        demoSave(); return { tempPassword: pw };
      }
      const st = p.userId && p.userId !== me.id && db.staff.find(x => x.id === p.userId);
      if (st && action === 'reset_staff') { st.password = tempPassword(); demoSave(); return { tempPassword: st.password }; }
      if (st && action === 'remove_staff') {
        db.shipments.forEach(s => { if (s.owner === st.id) s.owner = p.to; }); db.clients.forEach(c => { if (c.manager === st.id) c.manager = p.to; });
        db.staff.splice(db.staff.indexOf(st), 1); DB.log(`${st.name} removed from the team`, `by ${me.name}`, 'red'); return { ok: true };
      }
      if (!u) throw new Error('Login not found.');
      if (action === 'reset_password') { const pw = tempPassword(); u.password = pw; u.mustChange = true; if (u.status !== 'Suspended') u.status = 'Invited'; demoSave(); return { tempPassword: pw }; }
      if (action === 'set_access') u.access = p.access;
      if (action === 'suspend') u.status = 'Suspended';
      if (action === 'reactivate') u.status = u.lastLogin ? 'Active' : 'Invited';
      if (action === 'delete_user') db.users.splice(db.users.indexOf(u), 1);
      demoSave(); return { ok: true };
    }
  };

  const Auth = {
    /** kind: 'client' | 'staff'. Resolves { ok, error, user }. */
    async login(email, password, kind) {
      email = String(email || '').trim().toLowerCase();
      const bad = { ok: false, error: 'That email and password don’t match. Try again, or tap “Forgot password?”.' };
      const paused = { ok: false, error: 'This account is paused. Please contact your Royal Ocean account manager.' };
      if (LIVE) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return /banned/i.test(error.message) ? paused : /confirm/i.test(error.message) ? { ok: false, error: 'This login isn’t activated yet. Ask your account manager.' } : bad;
        await liveLoad();
        if (!me) { await sb.auth.signOut(); return { ok: false, error: 'This login has no portal access yet. Ask Royal Ocean to set it up.' }; }
        if (me.kind === 'client') {
          const c = DB.client(me.clientId);
          if (me.status === 'Suspended' || !c || c.status === 'Suspended') { await sb.auth.signOut(); return paused; }
          await sb.rpc('mark_login');
          DB.log(`${c.company} signed in`, me.name, 'green');
        }
        return { ok: true, user: me };
      }
      const pool = kind === 'staff' ? db.staff : db.users;
      const u = pool.find(x => x.email.toLowerCase() === email);
      if (!u || u.password !== password) return bad;
      if (kind === 'client') {
        const c = DB.client(u.clientId);
        if (u.status === 'Suspended' || (c && c.status === 'Suspended')) return paused;
        if (!u.mustChange) u.status = 'Active';
        u.lastLogin = new Date().toISOString().slice(0, 10);
        DB.log(`${c ? c.company : 'A client'} signed in`, u.name, 'green');
      }
      demoSave();
      sessionStorage.setItem(SESSION, JSON.stringify({ id: u.id, kind }));
      me = Object.assign({ kind }, u);
      return { ok: true, user: me };
    },
    async logout() {
      if (LIVE) await sb.auth.signOut(); else sessionStorage.removeItem(SESSION);
      location.href = Auth.root() + 'index.html';
    },
    current() { return me; },
    /** Staff second step. Returns the authenticator to ask for, { passwordFirst } if a password must be chosen before set-up, or a new one to set up ({ setup: { qr, secret, uri } }). */
    async twoStep(needsPassword) {
      const { all, totp } = await must(sb.auth.mfa.listFactors());
      if (totp.length) return { id: totp[0].id };
      if (needsPassword) return { passwordFirst: true };
      for (const f of all) await must(sb.auth.mfa.unenroll({ factorId: f.id }));   // left over from an unfinished set-up
      const f = await must(sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Royal Ocean' }));
      return { id: f.id, setup: { qr: 'data:image/svg+xml,' + encodeURIComponent(f.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '')), secret: f.totp.secret, uri: f.totp.uri } };
    },
    async enterCode(factorId, code) {
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) return { ok: false, error: /invalid|expired/i.test(error.message) ? 'That code didn’t work. Use the newest one in your app.' : error.message };
      await liveLoad();
      return me && !me.needsCode ? { ok: true, user: me } : { ok: false, error: 'Please sign in again.' };
    },
    async cancelSignIn() { await sb.auth.signOut(); me = null; },
    /** Waits for data, then redirects to the login page unless the user has one of `roles`. */
    async require(roles) {
      await ready;
      if (!me || !roles.includes(me.role) || me.mustChange || me.needsCode) { location.replace(Auth.root() + 'index.html'); throw new Error('redirect'); }
      return me;
    },
    root() { return location.pathname.includes('/admin/') ? '../' : ''; },
    /** First sign-in: replace the temporary password. */
    async setPassword(pw) {
      if (LIVE) {
        const { error } = await sb.auth.updateUser({ password: pw });
        if (error) return { ok: false, error: error.message };
        await sb.rpc('password_changed');
      } else {
        const u = db.users.concat(db.staff).find(x => x.id === me.id); u.password = pw; u.mustChange = false; u.status = u.status === 'Invited' ? 'Active' : u.status; demoSave();
      }
      me.mustChange = false; me.status = me.status === 'Invited' ? 'Active' : me.status;
      return { ok: true };
    },
    async changePassword(current, pw) {
      if (LIVE) {
        const { error: e1 } = await sb.auth.signInWithPassword({ email: me.email, password: current });
        if (e1) return { ok: false, error: 'Current password is not correct.' };
        const { error } = await sb.auth.updateUser({ password: pw });
        return error ? { ok: false, error: error.message } : { ok: true };
      }
      const u = db.users.concat(db.staff).find(x => x.id === me.id);
      if (u.password !== current) return { ok: false, error: 'Current password is not correct.' };
      u.password = pw; demoSave(); return { ok: true };
    },
    async sendReset(email) {
      if (!LIVE) return { ok: false };
      const { error } = await sb.auth.resetPasswordForEmail(String(email).trim().toLowerCase(), { redirectTo: location.href.split('?')[0].split('#')[0] + '?reset=1' });
      return { ok: !error, wait: !!error && error.status === 429, error: error && error.message };
    }
  };
  /* small shared UI helpers */
  const UI = {
    esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
    money(n) { return '$' + Math.round(n).toLocaleString('en-US'); },
    date(d) { if (!d) return '—'; const x = new Date(d + (d.length === 10 ? 'T00:00:00' : '')); return x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(); },
    short(d) { if (!d) return '—'; const x = new Date(d + 'T00:00:00'); return x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }); },
    ago(t) { const m = Math.round((Date.now() - t) / 6e4); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; return Math.round(h / 24) + ' d ago'; },
    days(d) { return Math.round((new Date(d + 'T00:00:00') - new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00')) / DAY); },
    toast(msg) {
      let t = document.querySelector('.toast');
      if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
      t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
    },
    /* donut chart + legend used by both the client dashboard and the admin panel. rows = [[label, value], ...] */
    donut(rows, empty) {
      const PAL = ['url(#dg)', '#7a7a7a', '#a9a9a9', '#bcbcbc', '#cfcfcf', '#e0e0e0', '#949494'];
      const LEG = ['#7f9fe0', '#9a9a9a', '#b5b5b5', '#c4c4c4', '#d4d4d4', '#e2e2e2', '#a5a5a5'];
      const total = rows.reduce((n, r) => n + r[1], 0), C = 2 * Math.PI * 42, g = rows.length > 1 ? 1.4 : 0; let off = 0;
      const arcs = rows.map(([, v], i) => { const len = total ? v / total * C : 0; const a = `<circle cx="50" cy="50" r="42" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="17" stroke-dasharray="${Math.max(len - g, 0)} ${C}" stroke-dashoffset="${-off}"/>`; off += len; return a; }).join('');
      return `<div class="donut" role="img" aria-label="${UI.esc(rows.map(r => `${r[0]} ${r[1]}`).join(', ') || 'No data')}"><svg viewBox="0 0 100 100"><defs><linearGradient id="dg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#5aa5e6"/><stop offset=".55" stop-color="#b9bde8"/><stop offset="1" stop-color="#f0c3ad"/></linearGradient></defs><circle cx="50" cy="50" r="42" fill="none" stroke="#ececef" stroke-width="17"/>${arcs}</svg><div class="c"><small>Total</small><b class="num">${total}</b></div></div>
        <div class="legend">${rows.map(([p, v], i) => `<span style="color:${LEG[i % LEG.length]}"><i${i ? '' : ' class="g"'}></i><span style="color:var(--ink)">${UI.esc(p)} &nbsp;<span class="muted">${Math.round(v / total * 100)}%</span></span></span>`).join('') || `<span class="muted">${UI.esc(empty || 'No data yet')}</span>`}</div>`;
    },
    icon(name) {
      const p = {
        dl: '<path d="M8 2v8m0 0 3-3m-3 3L5 7M3 13h10"/>',
        up: '<path d="M8 11V3m0 0 3 3M8 3 5 6M3 13h10"/>',
        re: '<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2v3h-3"/>',
        edit: '<path d="M10.5 3.5l2 2L6 12H4v-2l6.5-6.5Z"/>',
        route: '<circle cx="4" cy="4" r="1.6"/><circle cx="12" cy="12" r="1.6"/><path d="M5.5 4H10a2 2 0 0 1 0 4H6a2 2 0 0 0 0 4h4.5"/>',
        ship: '<path d="M2 10h12l-1.5 3h-9L2 10Zm2-1V6h8v3M6 6V4h4v2"/>',
        anchor: '<circle cx="8" cy="3.5" r="1.5"/><path d="M8 5v9M5 7.5h6M2.5 9.5a5.5 5.5 0 0 0 11 0"/>',
        search: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/>',
        bell: '<path d="M4 11V7a4 4 0 0 1 8 0v4l1 1H3l1-1Zm3 3h2"/>',
        gear: '<circle cx="8" cy="8" r="2"/><path d="M8 1.5v2m0 9v2M1.5 8h2m9 0h2M3.4 3.4l1.4 1.4m6.4 6.4 1.4 1.4m0-9.2-1.4 1.4M4.8 11.2l-1.4 1.4"/>',
        headset: '<path d="M3 9V8a5 5 0 0 1 10 0v1"/><rect x="2.5" y="9" width="2.5" height="4" rx="1"/><rect x="11" y="9" width="2.5" height="4" rx="1"/><path d="M12.2 13a3 3 0 0 1-3 2H8"/>',
        shipbox: '<rect x="1" y="2.5" width="14" height="11" rx="3"/><path d="M4 9.5h8l-1 2H5l-1-2Zm1.5-.5V7.5h5V9M7 7.5V6.5h2v1"/>',
        chev: '<path d="m6 4 4 4-4 4"/>',
        users: '<circle cx="6" cy="5.5" r="2.5"/><path d="M1.5 13.5a4.5 4.5 0 0 1 9 0M11 3.2a2.5 2.5 0 0 1 0 4.6M12.5 9.5a4.5 4.5 0 0 1 2 4"/>',
        grid: '<rect x="2" y="2" width="5" height="5" rx="1.5"/><rect x="9" y="2" width="5" height="5" rx="1.5"/><rect x="2" y="9" width="5" height="5" rx="1.5"/><rect x="9" y="9" width="5" height="5" rx="1.5"/>',
        check: '<path d="m3 8.5 3 3 7-7"/>',
        help: '<circle cx="8" cy="8" r="6"/><path d="M6.3 6.3a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1V10M8 12v.01"/>',
        box: '<path d="M2 5l6-3 6 3v6l-6 3-6-3V5Zm0 0 6 3 6-3M8 8v6"/>',
        wallet: '<rect x="2" y="4" width="12" height="9" rx="2"/><path d="M2 7h12M11 10h1"/>',
        plus: '<path d="M8 3v10M3 8h10"/>',
        out: '<path d="M10 3h3v10h-3M7 11l3-3-3-3M10 8H2"/>'
      }[name] || '';
      return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    },
    demoBanner(extra) {
      if (LIVE) return;
      const b = document.createElement('div');
      b.className = 'demo';
      b.innerHTML = `<b>Demo mode</b> Sample data, stored only in this browser. ${extra || ''} <button type="button" id="demoReset">Reset demo data</button>`;
      document.body.prepend(b);
      b.querySelector('#demoReset').onclick = () => { if (confirm('Reset all demo data to the starting sample?')) { DB.reset(); location.reload(); } };
    },
    /** Simple "download" of a document: real files come from storage once a backend exists. */
    /* Hand a generated file to the browser. */
    async saveFile(name, blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    download(name, booking) {
      const text = `Royal Ocean Shipping & Logistics\n\n${name}\nBooking ${booking}\n\n(Demo file — in the live portal this is the real document uploaded by our team.)\n`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      a.download = `${name.replace(/[^\w]+/g, '-')}-${booking}.txt`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  };

  window.DB = DB; window.Auth = Auth; window.UI = UI;
})();
