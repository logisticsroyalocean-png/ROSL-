/* Royal Ocean portal — data + sign-in layer.
 *
 * DEMO MODE: everything below lives in this browser's localStorage so the
 * portal can be clicked through end-to-end with no server. It is NOT secure:
 * anyone can read localStorage. Before real client data goes in, replace the
 * functions in `Auth` and `DB` with calls to a real backend (e.g. Supabase
 * Auth + Postgres with row-level security). The pages only talk to `Auth` and
 * `DB`, so nothing else has to change.
 */
(function () {
  const KEY = 'rosl.portal.v1';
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

  function seed() {
    const staff = [
      { id: 'u-mj', name: 'Mujtaba', email: 'mujtaba@royalosl.com', password: 'admin123', role: 'admin', title: 'Managing Director', color: '#ff880e' },
      { id: 'u-wd', name: 'Wadood', email: 'wadood@royalosl.com', password: 'staff123', role: 'staff', title: 'Pricing & Overseas', color: '#4d6dd6' },
      { id: 'u-rh', name: 'Raahim', email: 'raahim@royalosl.com', password: 'staff123', role: 'staff', title: 'Commercial Ops', color: '#6b47c7' },
      { id: 'u-as', name: 'Asad', email: 'asad@royalosl.com', password: 'staff123', role: 'staff', title: 'Brand & Positioning', color: '#1e8e5a' }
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
      S({ id: 's1', booking: '2482', clientId: '5732', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 10, pol: 'PKBQM', pod: 'AEJEA', etd: iso(-9), eta: iso(3), stage: 3, vessel: 'MSC ANNA · Voy 451W', container: 'MSCU 7781240', owner: 'u-wd', sell: 18400, buy: 16900, docs: ['Booking Confirmation', 'B/L Draft', 'OBL Scan'], pending: ['Submit Packing List'] }),
      S({ id: 's2', booking: '2491', clientId: '5732', dir: 'EXPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 4, pol: 'PKKHI', pod: 'GBFXT', etd: iso(-4), eta: iso(17), stage: 3, vessel: 'MAERSK KENSINGTON · 249W', container: 'MRKU 2210438', owner: 'u-rh', sell: 9200, buy: 8100, docs: ['Booking Confirmation', 'B/L Draft'], pending: ['Upload B/L Draft approval'] }),
      S({ id: 's3', booking: '2497', clientId: '5732', dir: 'IMPORT', mode: 'FCL by Sea', type: '20ft Standard', qty: 2, pol: 'CNNGB', pod: 'PKKHI', etd: iso(-2), eta: iso(14), stage: 1, vessel: 'COSCO PRIDE · 088W', container: 'CSNU 6650912', owner: 'u-wd', sell: 4600, buy: 3950, docs: ['Booking Confirmation'], pending: ['Submit Commercial Invoice'] }),
      S({ id: 's4', booking: '2455', clientId: '5732', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 10, pol: 'PKBQM', pod: 'AEJEA', etd: iso(-60), eta: iso(-38), stage: 6, vessel: 'MSC ANNA · Voy 443W', container: 'MSCU 7710022', owner: 'u-wd', sell: 18100, buy: 16500, docs: ['Booking Confirmation', 'B/L Draft', 'OBL Scan'] }),
      S({ id: 's5', booking: '2431', clientId: '5732', dir: 'EXPORT', mode: 'LCL by Sea', type: '12 CBM', qty: 1, pol: 'PKKHI', pod: 'BEANR', etd: iso(-75), eta: iso(-49), stage: 6, vessel: 'CMA CGM TAGE · 0FE3W', container: 'CMAU 5521873', owner: 'u-rh', sell: 2900, buy: 2400, docs: ['Booking Confirmation', 'B/L Draft', 'OBL Scan'] }),
      S({ id: 's6', booking: '2488', clientId: '5733', dir: 'EXPORT', mode: 'FCL by Sea', type: '20ft Standard', qty: 2, pol: 'PKBQM', pod: 'KEMBA', etd: iso(-6), eta: iso(5), stage: 4, vessel: 'ONE HARMONY · 031W', container: 'ONEU 1188234', owner: 'u-wd', sell: 7600, buy: 6480, docs: ['Booking Confirmation', 'B/L Draft'], pending: ['Upload signed Certificate of Origin'] }),
      S({ id: 's7', booking: '2493', clientId: '5734', dir: 'EXPORT', mode: 'LCL by Sea', type: '12 CBM', qty: 1, pol: 'PKKHI', pod: 'GBFXT', etd: iso(-1), eta: iso(24), stage: 2, vessel: 'HMM OSLO · 012W', container: 'HMMU 4401227', owner: 'u-rh', sell: 3470, buy: 3060, docs: ['Booking Confirmation'] }),
      S({ id: 's8', booking: '2476', clientId: '5736', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft Standard', qty: 1, pol: 'CNNGB', pod: 'PKKHI', etd: iso(-20), eta: iso(8), stage: 3, delayed: true, vessel: 'EVER LIBRA · 1129W', container: 'EGHU 9033412', owner: 'u-mj', sell: 3900, buy: 4080, docs: ['Booking Confirmation', 'B/L Draft'] }),
      S({ id: 's9', booking: '2499', clientId: '5735', dir: 'IMPORT', mode: 'FCL by Sea', type: '40ft High Cube', qty: 3, pol: 'CNSHA', pod: 'AEJEA', etd: iso(2), eta: iso(21), stage: 0, vessel: 'OOCL TOKYO · 054W', container: 'OOLU 3321456', owner: 'u-wd', sell: 8700, buy: 8180, docs: ['Booking Confirmation'] })
    ];
    const invoices = [
      { id: 'INV-1142', clientId: '5732', shipmentId: 's1', amount: 18400, paid: 9200, due: iso(9), issued: iso(-10) },
      { id: 'INV-1146', clientId: '5732', shipmentId: 's2', amount: 9200, paid: 4600, due: iso(20), issued: iso(-5) },
      { id: 'INV-1121', clientId: '5732', shipmentId: 's4', amount: 18100, paid: 18100, due: iso(-30), issued: iso(-58) },
      { id: 'INV-1138', clientId: '5734', shipmentId: 's7', amount: 3470, paid: 0, due: iso(-9), issued: iso(-20) },
      { id: 'INV-1140', clientId: '5733', shipmentId: 's6', amount: 7600, paid: 3800, due: iso(6), issued: iso(-8) },
      { id: 'INV-1109', clientId: '5736', shipmentId: 's8', amount: 7900, paid: 0, due: iso(-21), issued: iso(-45) }
    ];
    const payables = [
      { id: 'AP-311', agent: 'Gulf Star Shipping (Dubai)', shipmentId: 's1', amount: 4200, due: iso(4), status: 'Awaiting approval' },
      { id: 'AP-309', agent: 'Seaway Freight (Mombasa)', shipmentId: 's6', amount: 2950, due: iso(7), status: 'Scheduled' },
      { id: 'AP-305', agent: 'Ningbo Ocean Agency', shipmentId: 's3', amount: 3950, due: iso(10), status: 'Scheduled' },
      { id: 'AP-301', agent: 'Euro Cargo Line (UK)', shipmentId: 's2', amount: 8100, due: iso(14), status: 'Scheduled' }
    ];
    const approvals = [
      { id: 'a1', title: 'Quote Q-3391 below 10% margin', detail: 'Wadood · Sindh Rice Co. · 2 × 40ft PQM → JED · 7.2% margin', status: 'Pending' },
      { id: 'a2', title: 'Agent payment $4,200 — Gulf Star Shipping', detail: 'Raahim · Booking #2482 · release before arrival', status: 'Pending' },
      { id: 'a3', title: 'Credit terms for Gulf Trade FZE', detail: 'Raahim · 30-day balance on ~$18k/month', status: 'Pending' }
    ];
    const requests = [
      { id: 'r1', clientId: '5732', from: 's5', pol: 'PKKHI', pod: 'BEANR', type: '12 CBM', qty: 1, mode: 'LCL by Sea', ready: iso(12), notes: 'Same cargo as last time', status: 'Quoted', created: iso(-2) }
    ];
    const activity = [
      { t: 'Al-Noor Textiles signed in', d: 'Viewed Booking #2482 tracking', c: 'green', at: Date.now() - 2 * 6e4 },
      { t: 'Sindh Rice Co. uploaded a file', d: 'Certificate of Origin draft · #2488', c: 'blue', at: Date.now() - 18 * 6e4 },
      { t: 'Hamza Apparel viewed invoice', d: 'INV-1138 · overdue 9 days', c: 'orange', at: Date.now() - 64 * 6e4 }
    ];
    return { staff, clients, users, shipments, invoices, payables, approvals, requests, activity, seq: 2500 };
  }

  let db;
  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || !db.shipments) { db = seed(); save(); }
    return db;
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
  load();

  const DB = {
    get data() { return db; },
    save,
    reset() { localStorage.removeItem(KEY); load(); },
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
    log(t, d, c) { db.activity.unshift({ t, d, c: c || 'blue', at: Date.now() }); db.activity = db.activity.slice(0, 30); save(); },
    nextBooking() { db.seq += 1; save(); return String(db.seq); }
  };

  const Auth = {
    /** kind: 'client' | 'staff'. Returns { ok, error, user }. */
    login(email, password, kind) {
      email = String(email || '').trim().toLowerCase();
      const pool = kind === 'staff' ? db.staff : db.users;
      const u = pool.find(x => x.email.toLowerCase() === email || (kind === 'client' && x.clientId === email));
      if (!u || u.password !== password) return { ok: false, error: 'That email and password don’t match. Check the details your account manager sent you.' };
      if (kind === 'client') {
        const c = DB.client(u.clientId);
        if (u.status === 'Suspended' || (c && c.status === 'Suspended')) return { ok: false, error: 'This account is paused. Please contact your Royal Ocean account manager.' };
        u.status = 'Active'; u.lastLogin = new Date().toISOString().slice(0, 10);
        DB.log(`${c ? c.company : 'A client'} signed in`, u.name, 'green');
      }
      save();
      sessionStorage.setItem(SESSION, JSON.stringify({ id: u.id, kind }));
      return { ok: true, user: u };
    },
    logout() { sessionStorage.removeItem(SESSION); location.href = Auth.root() + 'index.html'; },
    current() {
      let s; try { s = JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { s = null; }
      if (!s) return null;
      const u = (s.kind === 'staff' ? db.staff : db.users).find(x => x.id === s.id);
      return u ? Object.assign({ kind: s.kind }, u) : null;
    },
    /** Redirects to the login page unless the signed-in user has one of `roles`. */
    require(roles) {
      const u = Auth.current();
      if (!u || !roles.includes(u.role)) { location.replace(Auth.root() + 'index.html'); throw new Error('redirect'); }
      return u;
    },
    root() { return location.pathname.includes('/admin/') ? '../' : ''; },
    setPassword(userId, pw) { const u = db.users.find(x => x.id === userId); if (u) { u.password = pw; u.mustChange = false; save(); } },
    tempPassword() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ', n = Math.floor(1000 + Math.random() * 9000); return 'RO-' + a[Math.floor(Math.random() * a.length)] + a[Math.floor(Math.random() * a.length)] + '-' + n; }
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
        help: '<circle cx="8" cy="8" r="6"/><path d="M6.3 6.3a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1V10M8 12v.01"/>',
        box: '<path d="M2 5l6-3 6 3v6l-6 3-6-3V5Zm0 0 6 3 6-3M8 8v6"/>',
        wallet: '<rect x="2" y="4" width="12" height="9" rx="2"/><path d="M2 7h12M11 10h1"/>',
        plus: '<path d="M8 3v10M3 8h10"/>',
        out: '<path d="M10 3h3v10h-3M7 11l3-3-3-3M10 8H2"/>'
      }[name] || '';
      return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    },
    demoBanner(extra) {
      const b = document.createElement('div');
      b.className = 'demo';
      b.innerHTML = `<b>Demo mode</b> Sample data, stored only in this browser. ${extra || ''} <button type="button" id="demoReset">Reset demo data</button>`;
      document.body.prepend(b);
      b.querySelector('#demoReset').onclick = () => { if (confirm('Reset all demo data to the starting sample?')) { DB.reset(); location.reload(); } };
    },
    /** Simple "download" of a document: real files come from storage once a backend exists. */
    download(name, booking) {
      const text = `Royal Ocean Shipping & Logistics\n\n${name}\nBooking #${booking}\n\n(Demo file — in the live portal this is the real document uploaded by our team.)\n`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      a.download = `${name.replace(/[^\w]+/g, '-')}-${booking}.txt`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  };

  window.DB = DB; window.Auth = Auth; window.UI = UI;
})();
