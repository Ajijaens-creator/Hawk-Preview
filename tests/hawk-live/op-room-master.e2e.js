/* HAWK Operational · NP-OP-ROOM-001 Room Master Data IMP v1.0 (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-room-master.e2e.js
   Baseline 24 room diambil dari main c60d762 (audit Phase 1, 1 Des 2026). Keputusan Aji: D1–D13 sesuai rekomendasi.
   DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const BL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-room-master-baseline.json'), 'utf8'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const MANAGE = ['mgr-eni', 'asm-tika', 'spv-CTR', 'spv-SHT', 'spv-TRL', 'spv-BSM'];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHklEQVR4nGP4/58BL2JgYGBAZhCQQgRQGQUYGBgAAKV8C/2HWKHzAAAAAElFTkSuQmCC', 'base64');
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n) }); };
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = async (id) => { await ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id); await p.waitForTimeout(250); };
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(400); };
  const rooms = () => ev(() => OPX.state.data.rooms.map(r => ({ ...r, photo: r.photo ? 'img' : '' })));
  const room = id => ev(i => { const r = OPX.getRoom(i); return r && { ...r, photo: r.photo ? r.photo.slice(0, 15) : '' }; }, id);
  const tiles = () => ev(() => [...document.querySelectorAll('.room-tile h3')].map(h => h.textContent));
  const view = async v => { await ev(v => OPX.actions['rm-view']({ dataset: { id: v } }), v); await p.waitForTimeout(150); };
  const tableCodes = () => ev(() => [...document.querySelectorAll('.rm-table tbody tr[data-room]')].map(t => t.dataset.room));
  /* submit form rm-save dengan nilai tertentu (lewat modal sungguhan) */
  const fillSave = async (vals, open = 'add', id) => {
    if (open === 'add') await ev(() => OPX.actions['rm-add']()); else await ev(i => OPX.actions['rm-edit']({ dataset: { id: i } }), id);
    await p.waitForTimeout(120);
    if (vals.outlet) { await p.selectOption('#rm-outlet', vals.outlet); }
    if ('name' in vals) await p.fill('#rm-name', vals.name);
    if (vals.type) await p.selectOption('#rm-type', vals.type);
    if ('cap' in vals) await p.fill('#rm-cap', String(vals.cap));
    if ('beds' in vals) await p.fill('#rm-beds', String(vals.beds));
    if ('floor' in vals) await p.fill('#rm-floor', vals.floor);
    for (const f of vals.fac || []) await p.check(`.rm-form input[value="${f}"]`);
    for (const f of vals.unfac || []) await p.uncheck(`.rm-form input[value="${f}"]`);
    if (vals.photo) { await p.setInputFiles('#rm-photo', { name: 'room.png', mimeType: 'image/png', buffer: PNG }); await p.waitForTimeout(400); }
    await p.click('.rm-form button[type=submit]'); await p.waitForTimeout(200);
    const r = await ev(() => ({ open: !!document.querySelector('.rm-form'), err: document.querySelector('.rm-error:not([hidden])')?.textContent || '' }));
    if (r.open) await ev(() => OPX.closeModal());
    return r;
  };
  const forge = (vals) => ev(v => { const fd = new FormData(); Object.entries(v).forEach(([k, x]) => [].concat(x).forEach(y => fd.append(k, y))); const n = OPX.state.data.rooms.length, snap = JSON.stringify(OPX.state.data.rooms); OPX.forms['rm-save'](fd); OPX.closeModal(); return { added: OPX.state.data.rooms.length - n, changed: snap !== JSON.stringify(OPX.state.data.rooms) }; }, vals);
  const posRooms = (o) => ev(o => { OPX.actions['booking-new'](); const s = document.querySelector('.modal select[name=outlet]'); if (s && o) { s.value = o; OPX.actions['booking-outlet'](s); } const r = [...document.querySelectorAll('.modal select[name=roomId] option')].map(x => x.value); OPX.closeModal(); return r; }, o);
  const book = (o, roomId, time) => ev(([o, roomId, time]) => { OPX.actions['booking-new'](); const f = document.querySelector('.modal form'); const fd = new FormData(f); fd.set('outlet', o); fd.set('roomId', roomId); fd.set('time', time); fd.set('duration', '60'); fd.set('therapistRole', 'head-therapist'); const n = OPX.state.data.bookings.length; OPX.forms['booking-save'](fd); OPX.closeModal(); const b = OPX.state.data.bookings.length > n ? OPX.state.data.bookings.at(-1) : null; return b && { id: b.id, roomId: b.roomId, status: b.status }; }, [o, roomId, time]);

  await go('op-rooms'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(700);

  /* T01 tombol per akun */
  const bad = [];
  const accounts = await ev(() => OPX.accounts.map(a => a.id));
  for (const id of accounts) {
    await as(id); await go('op-rooms');
    const s = await ev(() => ({ hash: location.hash, add: !!document.querySelector('[data-rm="add"]'), manage: !!document.querySelector('[data-rm="manage"]') }));
    const sec = /^security-/.test(id), want = { add: MANAGE.includes(id), manage: !sec };
    if (s.add !== want.add || s.manage !== want.manage || sec && await ev(() => !!document.querySelector('.room-tile'))) bad.push(id + JSON.stringify(s));
  }
  ok(`T01 Add Room hanya untuk Manager, Assistant & 4 Supervisor; Manage Rooms untuk semua role yang melihat Room & Facility (${accounts.length} akun)`, bad.length === 0, bad.slice(0, 4).join(' '));
  const perm = await ev(() => OPX.accounts.filter(a => OPX.defaultPermissions[a.role].includes('rooms.manage')).map(a => a.role));
  ok('T02 Capability rooms.manage hanya di role manager, assistant, supervisor (D3); permission lain tidak berubah', [...new Set(perm)].sort().join() === 'assistant,manager,supervisor' &&
    await ev(() => ['manager', 'assistant', 'supervisor', 'hospitality', 'head', 'reception', 'therapist', 'attendant', 'security'].every(r => OPX.defaultPermissions[r].filter(c => c !== 'rooms.manage').length === OPX.defaultPermissions[r].length - (['manager', 'assistant', 'supervisor'].includes(r) ? 1 : 0))));

  /* T03 24 room lama dipertahankan + dinormalisasi */
  await as('mgr-eni'); await go('op-rooms');
  const rs = await rooms(), diff = [];
  BL.rooms.forEach(b => { const r = rs.find(x => x.id === b.id); if (!r) return diff.push(b.id + ':missing'); for (const k of Object.keys(b)) if (JSON.stringify(r[k]) !== JSON.stringify(b[k])) diff.push(b.id + ':' + k); const t = b.type.split(' · '); if (r.code !== b.id || r.roomType !== t[0] || r.capacity !== parseInt(t[1]) || r.beds !== r.capacity || r.facilities.length || !r.active || r.readinessVerified !== true) diff.push(b.id + ':norm'); });
  ok('T03 24 room existing tetap (id, nama, status, label tipe); Room Code = id lama, tipe & kapasitas dari label lama, fasilitas kosong, Active', rs.length === 24 && diff.length === 0, diff.slice(0, 5).join(' '));
  const cards0 = await tiles();
  ok('T04 Monitoring card, tab status & Export Excel/PDF tetap ada (24 card Manager)', cards0.length === 24 && await ev(() => document.querySelectorAll('.filter-bar .tab').length === 5 && document.querySelectorAll('[data-op-export]').length === 2));
  await shot('AFTER-01-rooms-manager-buttons.png');

  /* T05 Add Room (Manager) */
  const r1 = await fillSave({ outlet: 'CTR', name: 'Lotus Suite', type: 'VIP', cap: 2, beds: 2, floor: 'Lantai 2 · sayap taman', fac: ['Jacuzzi', 'AC', 'Private Garden'], photo: true });
  const n1 = await room('CTR-R07');
  ok('T05 Add Room: kode otomatis CTR-R07, field tersimpan, status operasional Closed + menunggu verifikasi, master Active', !r1.open && n1 && n1.name === 'Lotus Suite' && n1.roomType === 'VIP' && n1.capacity === 2 && n1.beds === 2 && n1.floor === 'Lantai 2 · sayap taman' && n1.facilities.join() === 'AC,Jacuzzi,Private Garden' && n1.photo.startsWith('data:image/jpeg') && n1.status === 'closed' && n1.readinessVerified === false && n1.active === true && n1.type === 'VIP · 2 pax', JSON.stringify(n1 && { ...n1, note: undefined }));
  const c1 = await tiles();
  ok('T06 Room baru tampil di Room & Facility (card + foto) dan tercatat di audit trail', c1.includes('Lotus Suite') && c1.length === 25 && await ev(() => !!document.querySelector('.room-tile img.room-photo') && OPX.state.data.audit.some(a => a.action === 'ROOM_MASTER_CREATED_DEMO' && a.entityId === 'CTR-R07')));
  await shot('AFTER-02-room-card-new.png');

  /* T07 validasi */
  const v = [];
  for (const [vals, re] of [[{ outlet: 'CTR', name: '' }, /Room Name wajib/], [{ outlet: 'CTR', name: 'room 02' }, /sudah dipakai/], [{ outlet: 'CTR', name: 'LOTUS SUITE' }, /sudah dipakai/], [{ outlet: 'CTR', name: 'X1', cap: 0 }, /Capacity/], [{ outlet: 'CTR', name: 'X2', beds: -1 }, /Beds/], [{ outlet: 'CTR', name: 'X3', cap: 1.5 }, /Capacity/], [{ outlet: 'CTR', name: 'X4', beds: '' }, /Beds/]]) {
    const r = await fillSave(vals); if (!re.test(r.err)) v.push(JSON.stringify(vals) + '→' + r.err);
  }
  const fz = await forge({ outlet: 'XXX', name: 'Ghost', roomType: 'Single', capacity: '1', beds: '1' }), ft = await forge({ outlet: 'CTR', name: 'Ghost', roomType: 'Palace', capacity: '1', beds: '1' });
  ok('T07 Validasi: nama wajib, nama duplikat per outlet (tanpa beda huruf), kapasitas & bed > 0 bilangan bulat, outlet & tipe valid; pesan error tampil dan data tidak tersimpan', v.length === 0 && !fz.added && !ft.added && (await rooms()).length === 25, v.join(' | '));
  const r2 = await fillSave({ outlet: 'SHT', name: 'Room 02 Garden', type: 'Family', cap: 4, beds: 3 });
  ok('T08 Nama yang sama boleh di outlet lain; kode per outlet (SHT-R07)', !r2.open && (await room('SHT-R07'))?.roomType === 'Family');

  /* T09 Manage Rooms: kolom, search, filter */
  await view('manage');
  const head = await ev(() => [...document.querySelectorAll('.rm-table thead th')].map(t => t.textContent));
  ok('T09 Manage Rooms: kolom sesuai NP', head.join('|') === 'Room Code|Room Name|Outlet|Room Type|Capacity|Number of Beds|Facilities|Status|Action', head.join('|'));
  const f = {};
  f.all = (await tableCodes()).length;
  await p.fill('#rm-q', 'lotus'); await p.click('[data-act="rm-search"]'); await p.waitForTimeout(150); f.q = await tableCodes();
  await p.fill('#rm-q', ''); await p.click('[data-act="rm-search"]'); await p.waitForTimeout(150);
  await p.selectOption('[data-change="rm-outlet"]', 'SHT'); await p.waitForTimeout(150); f.o = await tableCodes();
  await p.selectOption('[data-change="rm-type"]', 'Family'); await p.waitForTimeout(150); f.t = await tableCodes();
  await p.selectOption('[data-change="rm-outlet"]', 'all'); await p.selectOption('[data-change="rm-type"]', 'all'); await p.waitForTimeout(150);
  ok('T10 Search room, filter outlet & filter room type berfungsi', f.all === 26 && f.q.join() === 'CTR-R07' && f.o.length === 7 && f.o.every(x => x.startsWith('SHT')) && f.t.join() === 'SHT-R07', JSON.stringify(f));
  await shot('AFTER-03-manage-rooms.png');

  /* T11 edit */
  const e1 = await fillSave({ name: 'Lotus VIP Suite', cap: 3, beds: 2, fac: ['Sauna'], unfac: ['AC'] }, 'edit', 'CTR-R07');
  const n2 = await room('CTR-R07');
  const e2 = await fillSave({ name: 'Room 01' }, 'edit', 'CTR-R07');
  ok('T11 Edit Room: perubahan tersimpan (nama, kapasitas, fasilitas, label tipe); outlet & kode terkunci; nama duplikat ditolak', !e1.open && n2.name === 'Lotus VIP Suite' && n2.capacity === 3 && n2.facilities.join() === 'Jacuzzi,Sauna,Private Garden' && n2.type === 'VIP · 3 pax' && n2.code === 'CTR-R07' && n2.outlet === 'CTR' && /sudah dipakai/.test(e2.err) && (await room('CTR-R07')).name === 'Lotus VIP Suite' && await ev(() => OPX.state.data.audit.some(a => a.action === 'ROOM_MASTER_UPDATED_DEMO')), e2.err);

  /* T12 room baru belum bisa di-booking sebelum verifikasi; setelah Ready bisa */
  await view('monitor');
  const before = await posRooms('CTR'), forgedBook = await book('CTR', 'CTR-R07', '18:00');
  await as('spv-CTR'); await go('op-rooms');
  await ev(() => { OPX.actions['room-open']({ dataset: { id: 'CTR-R07' } }); });
  await p.waitForTimeout(100); await p.selectOption('#room-state-select', 'ready'); await p.fill('#room-evidence', 'Inspeksi awal: AC, jacuzzi, linen dan amenities lengkap.'); await p.check('.modal [name=checked]'); await p.click('.modal form[data-form="room-state"] button[type=submit]'); await p.waitForTimeout(200);
  const n3 = await room('CTR-R07');
  await as('mgr-eni'); await go('op-pos');
  const after = await posRooms('CTR'), booked = await book('CTR', 'CTR-R07', '18:00');
  ok('T12 Room baru tidak bisa dipakai appointment sebelum verifikasi; setelah Supervisor set Ready (form readiness) muncul di POS dan bisa di-booking', !before.includes('CTR-R07') && !forgedBook && n3.status === 'ready' && n3.readinessVerified === true && after.includes('CTR-R07') && booked?.roomId === 'CTR-R07', JSON.stringify({ before, after, booked, s: n3.status }));
  ok('T13 Pilihan ruang POS dibaca dari Room Master per outlet (bukan daftar tetap): CTR tanpa Room 05 Maintenance, SHT punya SHT-R07 setelah verifikasi', after.every(x => x.startsWith('CTR-')) && !after.includes('CTR-R05') && after.includes('CTR-R01') && !(await posRooms('SHT')).includes('SHT-R07'));

  /* T14 deaktivasi diblokir bila ada booking aktif */
  await go('op-rooms'); await view('manage');
  const blocked = [];
  for (const id of ['CTR-R02', 'CTR-R07']) { await ev(i => OPX.actions['rm-deactivate']({ dataset: { id: i } }), id); await p.waitForTimeout(100); const t = await ev(() => document.querySelector('.modal')?.textContent || ''); await ev(() => OPX.closeModal()); if (!/Deactivate diblokir/.test(t) || !(await room(id)).active) blocked.push(id); }
  await ev(() => OPX.actions['rm-deactivate-confirm']({ dataset: { id: 'CTR-R02' } }));
  ok('T14 Deactivate diblokir untuk room dengan treatment berjalan (CTR-R02) atau booking Booked/Check-in (CTR-R07), termasuk aksi langsung', blocked.length === 0 && (await room('CTR-R02')).active === true, blocked.join());
  if (SHOTS) { await ev(() => OPX.actions['rm-deactivate']({ dataset: { id: 'CTR-R02' } })); await p.waitForTimeout(100); await shot('AFTER-04-deactivate-blocked.png'); await ev(() => OPX.closeModal()); }

  /* T15 selesaikan booking lalu deaktivasi: histori tetap, room hilang dari pilihan baru */
  for (const s of ['checked_in', 'in_progress', 'completed']) { await ev(([id, s]) => OPX.actions['booking-transition']({ dataset: { id, status: s } }), [booked.id, s]); await p.waitForTimeout(80); await ev(() => OPX.closeModal()); }
  const opBefore = (await room('CTR-R07')).status;
  await ev(() => OPX.actions['rm-deactivate']({ dataset: { id: 'CTR-R07' } })); await p.waitForTimeout(100);
  await p.click('.modal [data-act="rm-deactivate-confirm"]'); await p.waitForTimeout(200);
  const n4 = await room('CTR-R07');
  await view('monitor'); const c4 = await tiles();
  const hist = await ev(id => { const b = OPX.getBooking(id); return { room: b.roomId, name: OPX.getRoom(b.roomId)?.name, status: b.status }; }, booked.id);
  const issueOpts = await ev(() => { OPX.actions['issue-create'](); const s = document.querySelector('.modal select[name=outlet]'); s.value = 'CTR'; OPX.actions['issue-create-outlet'](s); const r = [...document.querySelectorAll('.modal [name=roomId] option')].map(o => o.value); OPX.closeModal(); return r; });
  await go('op-dashboard'); const cc = await ev(() => document.querySelector('#opx-view')?.innerText || '');
  ok('T15 Deactivate: master Inactive, status operasional tidak berubah, hilang dari card, POS & pilihan issue; histori booking & audit tetap', n4.active === false && n4.status === opBefore && !c4.includes('Lotus VIP Suite') && c4.length === 6 /* lingkup CTR setelah transisi booking */ && !(await posRooms('CTR')).includes('CTR-R07') && !issueOpts.includes('CTR-R07') && issueOpts.includes('CTR-R01') && hist.room === 'CTR-R07' && hist.name === 'Lotus VIP Suite' && hist.status === 'completed' && await ev(() => OPX.state.data.audit.some(a => a.action === 'ROOM_MASTER_DEACTIVATED_DEMO')), JSON.stringify({ n: n4.active, st: [n4.status, opBefore], c4: c4.length, lotus: c4.includes('Lotus VIP Suite'), issueOpts, hist }));
  await go('op-rooms'); await view('manage'); await p.selectOption('[data-change="rm-status"]', 'inactive'); await p.waitForTimeout(150);
  const inact = await tableCodes();
  ok('T16 Manage Rooms filter Inactive menampilkan room nonaktif dengan aksi Activate', inact.join() === 'CTR-R07' && await ev(() => !!document.querySelector('[data-act="rm-activate"][data-id="CTR-R07"]')));
  await p.click('[data-act="rm-activate"][data-id="CTR-R07"]'); await p.waitForTimeout(150);
  await p.selectOption('[data-change="rm-status"]', 'all');
  ok('T17 Activate: room kembali Active, muncul lagi di card & POS', (await room('CTR-R07')).active === true && (await posRooms('CTR')).includes('CTR-R07') && await ev(() => OPX.state.data.audit.some(a => a.action === 'ROOM_MASTER_ACTIVATED_DEMO')));
  ok('T18 Status master terpisah dari status operasional: room-state tidak mengubah Active; Active/Inactive tidak mengubah status operasional', await ev(() => { const r = OPX.getRoom('CTR-R06'); return r.active === true && r.status === 'ready'; }));

  /* T19 cakupan outlet Supervisor */
  await as('spv-SHT'); await go('op-rooms'); await view('manage');
  const sv = { codes: await tableCodes() };
  await ev(() => OPX.actions['rm-add']()); await p.waitForTimeout(100); sv.outlets = await ev(() => [...document.querySelectorAll('#rm-outlet option')].map(o => o.value)); await ev(() => OPX.closeModal());
  sv.forgeAdd = await forge({ outlet: 'CTR', name: 'Hack', roomType: 'Single', capacity: '1', beds: '1' });
  sv.forgeEdit = await forge({ id: 'CTR-R01', name: 'Hack', roomType: 'Single', capacity: '1', beds: '1' });
  await ev(() => OPX.actions['rm-deactivate-confirm']({ dataset: { id: 'CTR-R06' } }));
  const own = await fillSave({ name: 'Shanti Family 2', type: 'Family', cap: 3, beds: 3 });
  ok('T19 Supervisor (setara SPA Manager): hanya outlet sendiri (SHT); tambah/edit/deaktivasi outlet lain ditolak', sv.codes.length === 7 && sv.codes.every(c => c.startsWith('SHT')) && sv.outlets.join() === 'SHT' && !sv.forgeAdd.added && !sv.forgeEdit.changed && (await room('CTR-R06')).active === true && !own.open && (await room('SHT-R08'))?.name === 'Shanti Family 2', JSON.stringify(sv));

  /* T20 role read-only */
  const ro = [];
  for (const id of ['hosp-jro-okta', 'head-attendant-CTR', 'reception-CTR', 'therapist-CTR', 'attendant-CTR']) {
    await as(id); await go('op-rooms'); await view('manage');
    const s = await ev(() => ({ add: !!document.querySelector('[data-rm="add"]'), edit: document.querySelectorAll('.rm-table [data-act="rm-edit"]').length, editBtn: [...document.querySelectorAll('.rm-table [data-act="rm-edit"]')].every(b => b.textContent === 'Detail'), deact: document.querySelectorAll('.rm-table [data-act="rm-deactivate"],.rm-table [data-act="rm-activate"]').length }));
    const fa = await forge({ outlet: 'CTR', name: 'RO ' + id, roomType: 'Single', capacity: '1', beds: '1' }), fe = await forge({ id: 'CTR-R01', name: 'RO', roomType: 'Single', capacity: '1', beds: '1' });
    await ev(() => OPX.actions['rm-deactivate-confirm']({ dataset: { id: 'CTR-R06' } }));
    await ev(() => OPX.actions['rm-edit']({ dataset: { id: 'CTR-R01' } })); const dis = await ev(() => !!document.querySelector('.rm-form fieldset[disabled]') && !document.querySelector('.rm-form button[type=submit]')); await ev(() => OPX.closeModal());
    if (s.add || !s.edit || !s.editBtn || s.deact || fa.added || fe.changed || !dis || !(await room('CTR-R06')).active) ro.push(id + JSON.stringify(s));
  }
  ok('T20 Hospitality, Head, Reception, Therapist, Attendant: read-only (Detail saja, form terkunci, aksi langsung ditolak)', ro.length === 0, ro.join(' '));

  /* T21 persistensi + tidak ada duplikasi master */
  await as('mgr-eni'); await p.reload(); await p.waitForTimeout(600);
  const fin = await rooms();
  ok('T21 Setelah reload data tetap; satu master (id unik, 27 room), booking & issue lama utuh', fin.length === 27 && new Set(fin.map(r => r.id)).size === 27 && await ev(n => OPX.state.data.bookings.length === n + 1 && OPX.state.data.issues.length >= 4, BL.bookingCount));

  /* T22 ekspor tetap */
  await go('op-rooms');
  const dl = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('[data-act="rooms-export-xlsx"]')]);
  ok('T22 Export Excel tetap berjalan (room aktif)', !!dl[0] && /Room_Facility_.*\.xlsx$/.test(dl[0].suggestedFilename()));

  /* T23 portal lain, T24 EN, T25 responsif, T26 error */
  const portals = [];
  for (const file of ['hrd.html', 'finance.html', 'commercial.html']) { await p.goto(BASE + file); await p.waitForTimeout(500); const s = await ev(() => ({ nav: document.querySelectorAll('#nav a').length, h1: document.querySelector('#view h1')?.textContent || '' })); if (!s.nav || !s.h1) portals.push(file + JSON.stringify(s)); }
  ok('T23 Portal lain (HRD, Finance, Commercial) tetap tampil normal', portals.length === 0, portals.join(' '));
  await go('op-rooms'); await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300);
  const en = await ev(() => ({ add: !!document.querySelector('[data-rm="add"]'), manage: !!document.querySelector('[data-rm="manage"]'), lang: document.documentElement.lang }));
  await view('manage'); const enRows = (await tableCodes()).length;
  ok('T24 Mode EN: tombol & tabel Manage Rooms tetap tampil', en.add && en.manage && enRows === 27, JSON.stringify(en));
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h });
    for (const vw of ['monitor', 'manage']) { await go('op-rooms'); await view(vw); const r = await ev(() => document.documentElement.scrollWidth > innerWidth + 1); if (r) resp.push(n + ':' + vw); }
    await ev(() => OPX.actions['rm-add']()); await p.waitForTimeout(100); const m = await ev(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.modal').scrollWidth > document.querySelector('.modal').clientWidth + 1); if (m) resp.push(n + ':form');
    if (SHOTS && w === 390) await shot('AFTER-05-add-room-mobile-390.png');
    await ev(() => OPX.closeModal());
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T25 Laptop, tablet & mobile: monitoring, Manage Rooms & form tanpa scroll horizontal halaman', resp.length === 0, resp.join(' '));
  if (SHOTS) { await go('op-rooms'); await ev(() => OPX.actions['rm-edit']({ dataset: { id: 'CTR-R07' } })); await p.waitForTimeout(200); await shot('AFTER-06-edit-room.png'); await ev(() => OPX.closeModal()); }
  ok('T26 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-room-master-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
