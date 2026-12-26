/* HAWK Operational · NP-HAWK-OP-BISNIS-PROSES-001 Form Input Dokumen Bisnis Proses (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-bisnis-proses-form.e2e.js
   Keputusan D1–D8 disetujui Aji 9 Des 2026 13:42 WITA: dokumen Divisi Operasional (tanpa outlet), Tanggal Pengesahan = tanggal catatan,
   Tahun Pembuatan & Pemilik Proses (multi) = field baru, akses Head via pemetaan Pemilik Proses, Diagram 02 tidak diubah.
   Baseline: fixtures/op-bisnis-proses-baseline.json & op-bisnis-proses-models-main.json (main 385299b). Fixture BP-TEST-* hanya di test. DATA DEMO. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-bisnis-proses-baseline.json'), 'utf8'));
const hashes = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-bisnis-proses-models-main.json'), 'utf8')).hash;
const sha = o => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex');
const OWNERS = ['Receptionist', 'Reservasi', 'Spa Therapist', 'Spa Attendant', 'SPV'];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'id-ID', deviceScaleFactor: SHOTS ? 2 : 1 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const noToast = () => p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  const shot = async (n, sel) => { if (!SHOTS) return; await noToast(); if (sel) { const el = await p.$(sel); await el.screenshot({ path: path.join(SHOTS, n + '.png') }); } else await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async r => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(300); };
  const fresh = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400); };
  const openForm = async () => { await p.click('[data-act="analytics-entry"]'); await p.waitForTimeout(200); };
  const closeModal = () => ev(() => OPX.closeModal && OPX.closeModal());
  const chips = () => ev(() => [...document.querySelectorAll('.modal [data-ms-chips] .ms-chip')].map(c => c.firstChild.textContent.trim()));
  const hidden = () => ev(() => [...document.querySelectorAll('.modal [data-ms-values] input')].map(i => i.value));
  const counter = () => ev(() => document.querySelector('.modal [data-ms-counter]').textContent);
  const panelOpen = () => ev(() => !document.querySelector('.modal .ms-panel').hidden);
  const pick = async (labels, { all } = {}) => { if (!(await panelOpen())) await p.click('.modal .ms-trigger'); if (all) await p.check('.modal [data-ms-all]'); for (const l of labels || []) await p.check(`.modal [data-ms-opt][data-label="${l}"]`); await p.click('.modal [data-act="ms-apply"]'); await p.waitForTimeout(60); };
  const model = () => ev(() => { const m = OPX.analytics.model('process'); return { cards: m.cards.map(c => [c.key, c.label, c.value]), charts: m.charts.map(c => [c.id, c.categories, c.series]), cols: m.table.columns.map(c => c.label), rows: m.table.rows }; });

  /* ── Baseline regresi: storage bersih, semua dashboard identik dengan main ── */
  await fresh();
  const models = await ev(() => { const A = OPX.analytics, o = {}; for (const acc of ['mgr-eni', 'spv-CTR', 'head-reception-CTR', 'head-therapist-CTR', 'hosp-jro-okta']) { OPX.actions['account-select']({ dataset: { id: acc } }); for (const ot of (acc === 'mgr-eni' ? ['all', 'CTR'] : ['x'])) { if (ot !== 'x') OPX.state.outletId = ot; const k = acc + '/' + ot; o[k] = {}; for (const d of A.definitions) { const m = A.model(d.id); if (!m) continue; const j = JSON.parse(JSON.stringify(m, (key, v) => typeof v === 'function' ? undefined : v)); if (d.id === 'process' && j.table) j.table.rows = j.table.rows.map(r => ({ ...r, year: undefined })); if (d.id === 'complaints' && j.cards && j.cards[3] && j.cards[3].key === 'ach-resolved') { /* NP-HAWK-OP-HANDLING-COMPLAIN-002 (23 Des 2026): kartu ke-4 kini ACH Resolved Time; kartu lama disusun ulang dari record yang sama agar bagian lain tetap dibandingkan dengan hash main. Kartu baru diuji di op-complaint-target.e2e.js. */ const hr = A.records('complaints', true).filter(x => x.values.state === 'Resolved' && x.values.resolvedAt).map(x => (Date.parse(x.values.resolvedAt) - Date.parse(x.values.openedAt)) / 36e5); j.cards[3] = { key: 'time', label: 'Avg resolved time', value: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length * 100) / 100 : null, unit: 'hours', direction: 'lower', target: null, standardStatus: 'pending', note: 'Kasus terbuka dikecualikan dari rerata resolusi dan tetap terlihat di tabel.' }; } if (d.id === 'revenue' && j.table && j.table.variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-014 (18 Des 2026): tabel Revenue kini DAILY REVENUE PERFORMANCE; ringkasan per outlet lama disusun ulang dari record yang sama agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-daily-revenue.e2e.js. */ const rr = A.records('revenue', true), fin = A.records('finance'), amt = x => Number(x.values.amount) || 0, tg = x => Number(x.values.revenueTarget) || 0, S = (a, f) => a.reduce((s, x) => s + f(x), 0); j.table = { columns: [['outlet', 'Outlet'], ['service', 'Service', 'currency'], ['retail', 'Retail', 'currency'], ['total', 'Total', 'currency'], ['target', 'Target demo', 'currency'], ['achievement', 'Pencapaian demo', 'percent']].map(([key, label, unit]) => ({ key, label, ...(unit ? { unit } : {}) })), rows: rr.length ? OPX.outlets.filter(o => OPX.scope([{ outlet: o.id }]).length).map(o => { const v = rr.filter(x => x.outlet === o.id), total = S(v, amt), target = S(fin.filter(x => x.outlet === o.id), tg); return { outlet: o.short, service: S(v.filter(x => x.values.category === 'Service'), amt), retail: S(v.filter(x => x.values.category === 'Retail'), amt), total, target: target || null, achievement: target > 0 ? total / target * 100 : null }; }) : [] }; } if (d.id === 'capacity' && j.table && j.table.variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-015 (18 Des 2026): tabel Capacity kini harian per outlet (8 kolom); ringkasan per outlet lama disusun ulang dari record yang sama agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-capacity-summary.e2e.js. */ const rc = A.records('capacity', true), nv = (x, k) => Number(x.values[k]) || 0, S = (a, f) => a.reduce((s, x) => s + f(x), 0); j.table = { columns: [{ key: 'outlet', label: 'Outlet' }, { key: 'hours', label: 'Jam layanan', unit: 'hours' }, { key: 'utilization', label: 'Utilisasi ruang', unit: 'percent', header: 'Occupancy Room' }, { key: 'absence', label: 'Tidak hadir', unit: 'number', header: 'Absensi' }], rows: rc.length ? OPX.outlets.filter(o => OPX.scope([{ outlet: o.id }]).length).map(o => { const v = rc.filter(x => x.outlet === o.id), den = S(v, x => nv(x, 'availableRoomMinutes')); return { outlet: o.short, hours: S(v, x => nv(x, 'therapistMinutes')) / 60, utilization: den > 0 ? S(v, x => nv(x, 'roomMinutes')) / den * 100 : null, absence: S(v, x => nv(x, 'absenceCount')) }; }) : [] }; } if (d.id === 'waste' && j.tables && j.tables[0] && j.tables[0].variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-016 (20 Des 2026): kedua tabel pendukung Waste kini per outlet + bulan; tabel bulanan lama disusun ulang dari record yang sama (rumus lama) agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-waste-accuracy.e2e.js. */ const rw = A.records('waste', true), nw = x => Number.isFinite(Number(x)) ? Number(x) : 0, vw = (x, k) => nw(x.values[k]), Sw = (a, f) => a.reduce((s, x) => s + nw(f(x)), 0), val = a => Sw(a, x => vw(x, 'quantity') * vw(x, 'unitCost')), pc = (a, b) => b > 0 ? a / b * 100 : null; const ws = rw.filter(x => x.values.kind === 'Waste'), st = rw.filter(x => x.values.kind === 'Stock opname'), sl = A.records('revenue'), mo = [...new Set(ws.map(x => x.date.slice(0, 7)))].sort(), sm = [...new Set(st.map(x => x.date.slice(0, 7)))].sort(), C = (key, label, unit) => ({ key, label, ...(unit ? { unit } : {}) }); j.tables = [{ title: 'Tracking waste table', columns: [C('month', 'Bulan'), C('service', 'Revenue service', 'currency'), C('bhp', 'Waste BHP', 'currency'), C('retail', 'Revenue retail', 'currency'), C('retailWaste', 'Waste retail', 'currency')], rows: rw.length ? mo.map(month => ({ month, service: sl.length ? Sw(sl.filter(x => x.date.startsWith(month) && x.values.category === 'Service'), x => vw(x, 'amount')) : null, bhp: val(ws.filter(x => x.date.startsWith(month) && x.values.category === 'BHP')), retail: sl.length ? Sw(sl.filter(x => x.date.startsWith(month) && x.values.category === 'Retail'), x => vw(x, 'amount')) : null, retailWaste: val(ws.filter(x => x.date.startsWith(month) && x.values.category === 'Retail')) })) : [] }, { title: 'Accuracy stock opname table', columns: [C('month', 'Bulan'), C('target', 'Target resmi', 'percent'), C('accuracy', 'Actual accuracy demo', 'percent'), C('matched', 'Baris sesuai', 'number'), C('checked', 'Baris diperiksa', 'number')], rows: rw.length ? sm.map(month => { const rr = st.filter(x => x.date.startsWith(month)), matched = rr.filter(x => vw(x, 'systemQty') === vw(x, 'countedQty')).length; return { month, target: null, accuracy: pc(matched, rr.length), matched, checked: rr.length }; }) : [] }]; } if (d.id === 'waste' && j.charts) j.charts = j.charts.filter(c => !c.trend); if (d.id === 'grooming' && j.table && j.table.variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-018 (25 Des 2026): register grooming diganti SHIFT CHECKLIST EXECUTION SUMMARY (sumber terpisah); register lama disusun ulang dari record grooming yang sama agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-shift-checklist-summary.e2e.js. */ const sh = id => (OPX.outlets.find(o => o.id === id) || {}).short || id; j.table = { columns: [['date', 'Tanggal'], ['outlet', 'Outlet'], ['employee', 'Employee ID demo'], ['dept', 'Departemen'], ['status', 'Hasil'], ['reference', 'Source ID']].map(([key, label]) => ({ key, label })), rows: A.records('grooming', true).map(x => ({ date: x.date, outlet: sh(x.outlet), employee: x.values.employeeRef, dept: x.values.department, status: x.values.checkStatus, reference: x.id })) }; } if (d.id === 'grooming' && j.charts && j.charts[2] && j.charts[2].dualDonut) { /* NP-HAWK-OP-DASHBOARD-019 (25 Des 2026): Diagram 03 kini SHIFT CHECKLIST EXECUTION RATE; diagram lama disusun ulang dari record grooming yang sama agar tetap dibandingkan dengan hash main. Diagram baru diuji di op-shift-execution-rate.e2e.js. */ const rg = A.records('grooming', true), ps = rg.filter(x => x.values.checkStatus === 'Sesuai'), os = OPX.outlets.filter(o => OPX.scope([{ outlet: o.id }]).length), t = 'Compliant checks contribution by outlet'; j.charts[2] = { id: 'grooming-contribution', title: t, type: 'donut', unit: 'number', categories: rg.length ? os.map(o => o.short) : [], series: [{ name: t, values: rg.length ? os.map(o => ps.filter(x => x.outlet === o.id).length) : [], color: '#065b2b' }], direction: 'neutral', width: 'half', note: 'Donut menunjukkan kontribusi jumlah pemeriksaan lulus, bukan perbandingan tingkat kepatuhan.' }; } /* NP-017: Diagram 05/06 Waste baru, diuji di op-waste-accuracy-trend */ o[k][d.id] = j; } } } OPX.state.outletId = 'all'; return o; });
  const diffs = []; let n = 0; for (const k in hashes) for (const d in hashes[k]) { if (d === 'process' || d === 'pnl') continue; /* NP-HAWK-OP-DASHBOARD-012 (15 Des 2026): model pnl dikecualikan karena tabel PNL Summary sengaja diubah; kartu & Diagram 01–05 pnl tetap dibandingkan dengan main di op-pnl-data-labels/op-pnl-ytd-trend/op-pnl-margin, tabel di op-pnl-summary-table. */ /* NP-BISNIS-PROSES-002: kartu & Diagram 02 process diubah sengaja; bagian lain process dibandingkan dengan main e022e8b di op-bisnis-proses-diagram02.e2e.js T04 */ n++; if (sha(models[k]?.[d]) !== hashes[k][d]) diffs.push(k + ':' + d); }
  ok('T23 Regresi: model 13 dashboard lain × 6 lingkup identik dengan main (kartu, diagram, tabel; kolom Tahun dicek di T22)', n === 72 && !diffs.length, diffs.join(',') || n + ' model');
  const access = await ev(() => { const o = {}; for (const a of OPX.accounts) { OPX.actions['account-select']({ dataset: { id: a.id } }); o[a.id] = [a.role, a.dept, a.outlet, OPX.analytics.canEnter('process'), OPX.analytics.records('process', true, { from: '2026-01-01', to: '2026-12-31' }).length]; } return o; });
  ok('T24 Akses data historis tidak berubah: 35 akun, izin input & jumlah dokumen terlihat sama dengan main', JSON.stringify(access) === JSON.stringify(base.canEnterAll), Object.values(access).filter(v => v[3]).length + ' akun bisa input');

  /* ── Form ── */
  await as('spv-CTR'); await go('op-analytics-process'); await openForm();
  const f = await ev(() => { const m = document.querySelector('.modal'); return { title: m.querySelector('#modal-title').textContent, notice: m.querySelector('.notice strong').textContent, labels: [...m.querySelectorAll('form .field')].map(l => (l.querySelector('.ms-label') || l.childNodes[0]).textContent.trim()), divOpts: [...m.querySelectorAll('select[name=division] option')].map(o => [o.value, o.textContent, o.selected]), outletSelect: !!m.querySelector('select[name=outlet]'), outletHidden: m.querySelector('input[type=hidden][name=outlet]')?.value, date: m.querySelector('input[name=date]'), btns: [...m.querySelectorAll('form > .row button.btn')].map(b => b.textContent.trim()) }; });
  ok('T01 Judul modal, notice Process owner → Supervisor / Manager dan tombol existing tetap', f.title === 'Input sumber · Dokumen bisnis proses' && f.notice === 'Process owner → Supervisor / Manager' && f.btns.join('|') === 'Simpan draft|Kirim untuk verifikasi', f.btns.join('|'));
  ok('T02 Urutan field: Divisi · Tanggal Pengesahan · Document ID · Judul · Tahun Pembuatan · Versi · Pemilik Proses · Status · Ringkasan · Bukti', f.labels.join('|') === 'Divisi|Tanggal Pengesahan|Document ID|Judul bisnis proses|Tahun Pembuatan|Versi|Pemilik Proses|Status dokumen|Ringkasan perubahan|Bukti / referensi pemeriksaan', f.labels.join('|'));
  ok('T03 Divisi: satu pilihan Operasional, terisi default; tidak ada pilihan outlet', JSON.stringify(f.divOpts) === JSON.stringify([['operasional', 'Operasional', true]]) && !f.outletSelect && f.outletHidden === '');
  const pos = await ev(() => { const g = s => document.querySelector('.modal ' + s).closest('.field').getBoundingClientRect(); const r = { div: g('select[name=division]'), date: g('input[name=date]'), doc: g('[name=v_documentRef]'), title: g('[name=v_title]'), year: g('[name=v_createdYear]'), ver: g('[name=v_version]'), own: g('.ms-trigger'), st: g('[name=v_state]'), note: g('[name=v_note]') }; return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v.x)])); });
  ok('T04 Layout dua kolom: kiri Divisi/Document ID/Tahun/Pemilik/Ringkasan, kanan Tanggal/Judul/Versi/Status', [pos.div, pos.doc, pos.year, pos.own, pos.note].every(x => Math.abs(x - pos.div) <= 2) && [pos.date, pos.title, pos.ver, pos.st].every(x => Math.abs(x - pos.date) <= 2) && pos.date > pos.div, JSON.stringify(pos));
  const dt = await ev(() => { const i = document.querySelector('.modal input[name=date]'); return { type: i.type, req: i.required, val: i.value }; });
  await p.fill('.modal input[name=date]', '2026-10-15');
  ok('T05 Tanggal Pengesahan = date picker wajib, dapat dipilih (bukan otomatis tanggal hari ini)', dt.type === 'date' && dt.req && dt.val === '2026-10-31' && await ev(() => document.querySelector('.modal input[name=date]').value) === '2026-10-15', dt.val);
  const yr = await ev(() => { const i = document.querySelector('.modal [name=v_createdYear]'); return { type: i.type, min: i.min, max: i.max, step: i.step, val: i.value, now: new Date().getFullYear() }; });
  ok('T06 Tahun Pembuatan: input angka 2000–2100, bilangan bulat, default tahun berjalan (tidak di-hardcode)', yr.type === 'number' && yr.min === '2000' && yr.max === '2100' && yr.step === '1' && yr.val === String(yr.now), JSON.stringify(yr));
  ok('T07 Pemilik Proses tertutup: "Pilih Pemilik Proses" dan 0 dari 5 bagian dipilih', await ev(() => document.querySelector('.modal .ms-trigger').textContent.trim()) === 'Pilih Pemilik Proses' && await counter() === '0 dari 5 bagian dipilih' && !(await panelOpen()));
  await shot('AFTER-01-form-default', '.modal');
  await p.click('.modal .ms-trigger');
  const opts = await ev(() => [...document.querySelectorAll('.modal .ms-panel .ms-opt')].map(l => l.textContent.trim()));
  ok('T08 Dropdown terbuka: checkbox Pilih Semua + tepat lima bagian berurutan, tombol Terapkan', opts.join('|') === 'Pilih Semua|' + OWNERS.join('|') && await ev(() => !!document.querySelector('.modal [data-act=ms-apply]')), opts.join('|'));
  await shot('AFTER-02-pemilik-proses-dropdown', '.modal');
  await p.click('.modal .ms-trigger');
  const single = [];
  for (const o of OWNERS) { await pick([o]); single.push((await chips()).join() === o && (await hidden()).length === 1); await p.click('.modal .ms-chip-x'); }
  ok('T09 Setiap bagian dapat dipilih satu per satu (Receptionist, Reservasi, Spa Therapist, Spa Attendant, SPV)', single.every(Boolean), single.join());
  await pick(['Receptionist', 'Reservasi', 'SPV']);
  ok('T10 Pilih beberapa: chip Receptionist ×, Reservasi ×, SPV × dan "3 dari 5 bagian dipilih"', (await chips()).join('|') === 'Receptionist|Reservasi|SPV' && await counter() === '3 dari 5 bagian dipilih' && (await hidden()).join() === 'receptionist,reservasi,spv');
  await shot('AFTER-03-pemilik-proses-3-dipilih', '.modal');
  await p.click('.modal .ms-trigger');
  const pend = await ev(() => { const a = document.querySelector('.modal [data-ms-all]'); return { ind: a.indeterminate, txt: document.querySelector('.modal [data-act=ms-apply]').textContent }; });
  await p.check('.modal [data-ms-all]'); await p.click('.modal [data-act=ms-apply]');
  const fit = await ev(() => { const f = document.querySelector('.modal .ms-field').getBoundingClientRect(); return [...document.querySelectorAll('.modal .ms-chip')].every(c => { const r = c.getBoundingClientRect(); return r.left >= f.left - 1 && r.right <= f.right + 1 && r.width > 20; }); });
  ok('T11 Pilih Semua: lima bagian terpilih, semua chip terlihat (wrap, tidak terpotong)', (await chips()).join('|') === OWNERS.join('|') && await counter() === '5 dari 5 bagian dipilih' && fit && pend.ind && pend.txt === 'Terapkan (3)', pend.txt);
  await shot('AFTER-04-pemilik-proses-semua', '.modal');
  await p.click('.modal .ms-chip-x[data-value="reservasi"]');
  ok('T12 Hapus satu pilihan lewat × → 4 dari 5', !(await chips()).includes('Reservasi') && await counter() === '4 dari 5 bagian dipilih' && !(await hidden()).includes('reservasi'));
  await p.click('.modal .ms-trigger'); await p.uncheck('.modal [data-ms-all]'); await p.check('.modal [data-ms-all]'); await p.uncheck('.modal [data-ms-all]'); await p.click('.modal [data-act=ms-apply]');
  ok('T13 Batalkan semua (uncheck Pilih Semua) → field kosong, 0 dari 5', !(await chips()).length && !(await hidden()).length && await counter() === '0 dari 5 bagian dipilih');
  await p.click('.modal .ms-trigger'); await p.check('.modal [data-ms-opt][data-label="SPV"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(80);
  const escModal = await ev(() => !!document.querySelector('.modal'));
  await p.click('.modal .ms-trigger'); await p.check('.modal [data-ms-opt][data-label="SPV"]'); await p.click('.modal [name=v_title]'); await p.waitForTimeout(80);
  ok('T14 Esc / klik di luar menutup dropdown tanpa menerapkan pilihan; modal tetap terbuka', escModal && !(await panelOpen()) && !(await chips()).length);

  /* Submit validasi */
  await p.fill('.modal [name=v_documentRef]', 'BP-UI-001'); await p.fill('.modal [name=v_title]', 'SOP Penerimaan Tamu'); await p.fill('.modal [name=v_version]', '1.0'); await p.selectOption('.modal [name=v_state]', 'Approved'); await p.fill('.modal [name=evidence]', 'Uji UI dokumen divisi');
  await p.click('.modal [data-act=analytics-submit-form]'); await p.waitForTimeout(200);
  const reqErr = await ev(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '));
  ok('T15 Kirim tanpa Pemilik Proses ditolak (wajib minimal 1, mengikuti aturan wajib existing)', /Lengkapi Pemilik Proses/.test(reqErr) && !!(await ev(() => document.querySelector('.modal'))), reqErr.slice(0, 80));
  await noToast(); await p.fill('.modal [name=v_createdYear]', '2027'); await pick(['Receptionist']); await p.click('.modal [data-act=analytics-submit-form]'); await p.waitForTimeout(200);
  const yErr = await ev(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '));
  ok('T16 Tahun Pembuatan setelah tahun Tanggal Pengesahan ditolak', /Tahun Pembuatan tidak boleh setelah tahun Tanggal Pengesahan/.test(yErr), yErr.slice(0, 80));
  await noToast(); await p.fill('.modal [name=v_createdYear]', '2025'); await pick(['Reservasi', 'SPV']);
  await p.click('.modal [data-act=analytics-save-draft]'); await p.waitForTimeout(250);
  const draft = await ev(() => OPX.analytics.ensure().records.find(r => r.values.documentRef === 'BP-UI-001'));
  ok('T17 Simpan: satu catatan, Divisi Operasional tanpa outlet, tanggal 2026-10-15, Tahun Pembuatan 2025 (berbeda dari tahun pengesahan), 3 Pemilik Proses', draft && draft.outlet === '' && draft.values.division === 'operasional' && draft.date === '2026-10-15' && draft.values.createdYear === 2025 && JSON.stringify(draft.values.processOwners) === '["receptionist","reservasi","spv"]' && draft.status === 'draft' && !('department' in draft.values) && !('year' in draft.values), JSON.stringify(draft?.values));
  /* buka kembali & edit */
  await p.click(`[data-act="analytics-entry"][data-record="${draft.id}"]`); await p.waitForTimeout(200);
  const reopen = { chips: await chips(), date: await ev(() => document.querySelector('.modal input[name=date]').value), year: await ev(() => document.querySelector('.modal [name=v_createdYear]').value), div: await ev(() => document.querySelector('.modal select[name=division]')?.value) };
  ok('T18 Dokumen dibuka kembali: seluruh Pemilik Proses, Tanggal Pengesahan, Tahun Pembuatan dan Divisi tampil kembali', reopen.chips.join('|') === 'Receptionist|Reservasi|SPV' && reopen.date === '2026-10-15' && reopen.year === '2025' && reopen.div === 'operasional', JSON.stringify(reopen));
  await shot('AFTER-05-dibuka-kembali', '.modal');
  await p.click('.modal .ms-chip-x[data-value="reservasi"]'); await pick(['Spa Therapist']); await p.click('.modal [data-act=analytics-submit-form]'); await p.waitForTimeout(250);
  const edited = await ev(id => OPX.analytics.ensure().records.filter(r => r.values.documentRef === 'BP-UI-001').map(r => ({ id: r.id, s: r.status, o: r.values.processOwners, v: r.version, rev: (r.revisions || []).length })), draft.id);
  ok('T19 Edit pilihan tersimpan benar pada ID yang sama (tidak membuat catatan baru), revisi tercatat', edited.length === 1 && edited[0].id === draft.id && edited[0].s === 'submitted' && JSON.stringify(edited[0].o) === '["receptionist","spa-therapist","spv"]' && edited[0].v === 2 && edited[0].rev === 1, JSON.stringify(edited));
  await p.click(`[data-act="analytics-record"][data-record="${draft.id}"]`); await p.waitForTimeout(150);
  const det = await ev(() => document.querySelector('.modal').innerText);
  ok('T20 Detail catatan: Divisi / Tanggal Pengesahan "Operasional (divisi) · 15/10/2026", Pemilik Proses lengkap', /Divisi \/ Tanggal Pengesahan/i.test(det) && /Operasional \(divisi\) · 15\/10\/2026/.test(det) && /Receptionist, Spa Therapist, SPV/.test(det) && /Tahun Pembuatan\s*2025/.test(det), det.replace(/\s+/g, ' ').slice(0, 160));
  await shot('AFTER-06-detail-tampil-kembali', '.modal'); await closeModal();

  /* ── Integritas data: fixture BP-TEST-001..003 (terpisah dari data demo) ── */
  await fresh(); await as('mgr-eni'); await go('op-analytics-process');
  const before = await model();
  const integ = await ev(() => {
    const A = OPX.analytics, act = id => OPX.actions['account-select']({ dataset: { id } }); act('spv-CTR');
    const mk = (ref, owners) => A.addRecord({ group: 'process', outlet: '', division: 'operasional', date: '2026-10-20', values: { documentRef: ref, title: 'Fixture ' + ref, createdYear: 2026, version: '1.0', processOwners: owners, state: 'Approved', note: '' }, evidence: 'Fixture test ' + ref, status: 'submitted' });
    const ids = [mk('BP-TEST-001', ['receptionist']), mk('BP-TEST-002', ['receptionist', 'reservasi', 'spv']), mk('BP-TEST-003', A.PROCESS_OWNERS.map(o => o.value))].map(r => r.id);
    const own = (() => { try { A.reviewRecord(ids[0], 'verified'); return 'verified'; } catch (e) { return 'blocked'; } })();
    act('mgr-eni'); const kpiSubmitted = A.model('process').cards.map(c => c.value);
    act('head-therapist-CTR'); const thSee = A.records('process', false).filter(r => /BP-TEST/.test(r.values.documentRef)).map(r => r.values.documentRef);
    act('head-reception-CTR'); const rcSee = A.records('process', false).filter(r => /BP-TEST/.test(r.values.documentRef)).map(r => r.values.documentRef), rcReview = A.canReview(A.ensure().records.find(r => r.id === ids[1]));
    act('head-attendant-SHT'); const atSee = A.records('process', false).filter(r => /BP-TEST/.test(r.values.documentRef)).map(r => r.values.documentRef);
    act('spv-SHT'); const shtReview = ids.map(id => A.canReview(A.ensure().records.find(r => r.id === id))); ids.forEach(id => A.reviewRecord(id, 'verified'));
    const dupl = (() => { try { mk('BP-TEST-002', ['spv']); return 'accepted'; } catch (e) { return 'rejected'; } })();
    const stored = A.ensure().records.filter(r => /BP-TEST/.test(r.values.documentRef)).map(r => [r.values.documentRef, r.status, r.values.processOwners.length]);
    const dd = (() => { act('spv-CTR'); const r = A.addRecord({ group: 'process', outlet: '', division: 'operasional', date: '2026-10-21', values: { documentRef: 'BP-TEST-DUP', title: 'Dup', createdYear: 2026, version: '1', processOwners: ['spv', 'spv', 'receptionist', 'receptionist'], state: 'Processed', note: '' }, evidence: 'Fixture duplikat', status: 'draft' }); const o = r.values.processOwners; A.ensure().records.splice(A.ensure().records.indexOf(r), 1); return o; })();
    const bad = (() => { try { A.addRecord({ group: 'process', outlet: '', division: 'operasional', date: '2026-10-21', values: { documentRef: 'BP-TEST-BAD', title: 'Bad', createdYear: 2026, version: '1', processOwners: ['security'], state: 'Processed' }, evidence: 'Fixture invalid', status: 'submitted' }); return 'accepted'; } catch (e) { return 'rejected'; } })();
    const badDiv = (() => { try { A.addRecord({ group: 'process', outlet: '', division: 'hrd', date: '2026-10-21', values: { documentRef: 'BP-TEST-DIV', title: 'Bad', createdYear: 2026, version: '1', processOwners: ['spv'], state: 'Processed' }, evidence: 'Fixture divisi', status: 'submitted' }); return 'accepted'; } catch (e) { return 'rejected'; } })();
    act('mgr-eni');
    return { ids, own, kpiSubmitted, thSee, rcSee, rcReview, atSee, shtReview, dupl, stored, dd, bad, badDiv };
  });
  ok('T21 Data belum terverifikasi tidak masuk KPI (kartu sama dengan sebelum input)', JSON.stringify(integ.kpiSubmitted) === JSON.stringify(before.cards.map(c => c[2])), integ.kpiSubmitted.join());
  ok('T22a Workflow: pembuat tidak dapat memverifikasi catatannya sendiri; Supervisor outlet lain dapat memverifikasi dokumen divisi', integ.own === 'blocked' && integ.shtReview.every(Boolean));
  ok('T25 Akses Head (D5): Head Reception melihat & meninjau dokumen ber-Receptionist; Head Therapist hanya BP-TEST-003; Head Attendant outlet lain hanya BP-TEST-003', integ.rcSee.join() === 'BP-TEST-001,BP-TEST-002,BP-TEST-003' && integ.rcReview === true && integ.thSee.join() === 'BP-TEST-003' && integ.atSee.join() === 'BP-TEST-003', JSON.stringify([integ.rcSee, integ.thSee, integ.atSee]));
  ok('T26 Tanpa duplikasi: 3 dokumen = 3 catatan (1, 3 dan 5 Pemilik Proses); input ulang Document ID+versi pada tanggal sama ditolak', JSON.stringify(integ.stored) === JSON.stringify([['BP-TEST-001', 'verified', 1], ['BP-TEST-002', 'verified', 3], ['BP-TEST-003', 'verified', 5]]) && integ.dupl === 'rejected', JSON.stringify(integ.stored));
  ok('T27 Pilihan ganda dipadatkan (tidak ada bagian dobel); bagian/divisi di luar daftar ditolak', JSON.stringify(integ.dd) === '["receptionist","spv"]' && integ.bad === 'rejected' && integ.badDiv === 'rejected', JSON.stringify(integ.dd));
  await go('op-analytics-process'); const after = await model();
  const tbl = after.rows.filter(r => /BP-TEST/.test(r.document));
  ok('T28 Satu dokumen = satu: Total Bisnis Proses naik tepat 3 (bukan 9), Approved rate & Processed dihitung per Document ID', after.cards[0][2] === before.cards[0][2] + 3 && after.cards[1][2] === Math.round((22 + 3) / (24 + 3) * 10000) / 100 && after.cards[2][2] === before.cards[2][2] && tbl.length === 3, `${before.cards[0][2]} → ${after.cards[0][2]} · ${after.cards[1][2]}%`);
  ok('T29 Diagram 02 per Pemilik Proses (NP-002): fixture menambah Approved 3/2/1/1/2 (satu kontribusi per pemilik), Processed tetap; Diagram 01 menambah 3 dokumen', JSON.stringify(after.charts[1][2][0].values) === JSON.stringify(before.charts[1][2][0].values.map((v, i) => v + [3, 2, 1, 1, 2][i])) && JSON.stringify(after.charts[1][2][1].values) === JSON.stringify(before.charts[1][2][1].values) && after.charts[0][2][0].values.reduce((a, b) => a + b, 0) === before.charts[0][2][0].values.reduce((a, b) => a + b, 0) + 3);
  ok('T30 Tabel: kolom sama; dokumen divisi tampil "Operasional (divisi)", Pemilik dipisah koma, Tahun = Tahun Pembuatan', JSON.stringify(after.cols) === JSON.stringify(before.cols) && tbl[1].outlet === 'Operasional (divisi)' && tbl[1].owner === 'Receptionist, Reservasi, SPV' && tbl[1].year === 2026 && tbl[2].owner === OWNERS.join(', ') /* NP-013 (17 Des 2026): kolom Pemilik disembunyikan dari tabel, nilainya tetap di baris (owner) & modal Detail */, JSON.stringify(tbl[1]));
  const per = await ev(() => { const o = {}; for (const ot of ['CTR', 'SHT']) { OPX.state.outletId = ot; o[ot] = OPX.analytics.model('process').table.rows.filter(r => /BP-TEST/.test(r.document)).length; } OPX.state.outletId = 'all'; return o; });
  ok('T31 Filter outlet: dokumen divisi berlaku untuk semua outlet (tampil di Ubud dan Shanti), dihitung sekali di Semua outlet', per.CTR === 3 && per.SHT === 3 && tbl.length === 3, JSON.stringify(per));
  await shot('AFTER-07-dashboard-dengan-fixture');
  await p.click('.an-tab[data-tab="entry"], [data-act="analytics-tab"][data-tab="entry"]').catch(() => {});

  /* Historis */
  const hist = await ev(() => { const rows = OPX.analytics.model('process').table.rows.filter(r => /^DOC-DEMO/.test(r.document)); return rows; });
  const baseRows = base['mgr-eni'].model.rows;
  ok('T22 Data historis: 24 dokumen per outlet tetap (outlet, versi, status, Pemilik lama); Tahun lama ditandai "(berlaku)", tidak dimaknai ulang', hist.length === baseRows.length && hist.every((r, i) => { const b = baseRows[i]; return r.document === b.document && r.outlet === b.outlet && r.state === b.state && r.version === b.version && r.owner === b.department && r.year === b.year + ' (berlaku)' /* NP-013: department → owner (tersembunyi) */; }), hist[0] && JSON.stringify(hist[0]));
  const legacyId = await ev(() => OPX.analytics.ensure().records.find(r => r.group === 'process' && r.values.documentRef === 'DOC-DEMO-CTR-0').id);
  await ev(id => OPX.actions['analytics-record']({ dataset: { record: id, id: 'process' } }), legacyId); await p.waitForTimeout(150);
  const ldet = await ev(() => document.querySelector('.modal').innerText);
  ok('T32 Detail dokumen historis: Outlet tetap, "Tahun berlaku (data lama) 2026" dan "Pemilik proses (data lama) reception" tetap tertelusur', /Outlet \/ Tanggal Pengesahan/i.test(ldet) && /Ubud/.test(ldet) && /Tahun berlaku \(data lama\)\s*2026/.test(ldet) && /Pemilik proses \(data lama\)\s*reception/.test(ldet), ldet.replace(/\s+/g, ' ').slice(0, 200));
  await shot('AFTER-08-detail-historis', '.modal'); await closeModal();

  /* Form lain tidak berubah */
  await as('mgr-eni');
  const other = await ev(() => { const r = {}; for (const [dash, g] of [['grooming', 'grooming'], ['complaints', 'complaints']]) { OPX.actions['analytics-entry']({ dataset: { id: dash, group: g } }); const m = document.querySelector('.modal'); r[g] = { labels: [...m.querySelector('form .grid-2').querySelectorAll('label.field')].slice(0, 2).map(l => l.childNodes[0].textContent.trim()), outlet: !!m.querySelector('select[name=outlet]'), division: !!m.querySelector('[name=division]'), ms: !!m.querySelector('[data-ms]') }; OPX.closeModal(); } return r; });
  ok('T33 Form sumber lain (Grooming, Complaint) tetap Outlet + Tanggal kejadian, tanpa Divisi/multi-select', ['grooming', 'complaints'].every(g => other[g].labels.join('|') === 'Outlet|Tanggal kejadian' && other[g].outlet && !other[g].division && !other[g].ms), JSON.stringify(other));

  /* Responsif */
  const resp = {};
  for (const [w, h] of [[1280, 800], [1024, 768], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await as('spv-SHT'); await go('op-analytics-process'); await openForm(); await pick([], { all: true });
    resp[w] = await ev(() => { const m = document.querySelector('.modal'), body = m.querySelector('form'), f = m.querySelector('.ms-field').getBoundingClientRect(); return { over: body.scrollWidth > body.clientWidth + 1 || document.documentElement.scrollWidth > window.innerWidth + 1, chips: [...m.querySelectorAll('.ms-chip')].filter(c => { const r = c.getBoundingClientRect(); return r.left >= f.left - 1 && r.right <= f.right + 1; }).length }; });
    if (w === 390) { await p.click('.modal .ms-trigger'); resp.panel = await ev(() => { const r = document.querySelector('.modal .ms-panel').getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth; }); await shot('AFTER-10-mobile-390-dropdown'); await p.click('.modal .ms-trigger'); await shot('AFTER-09-mobile-390-semua-dipilih'); }
    if (w === 1024) await shot('AFTER-11-tablet-1024', '.modal');
    await closeModal();
  }
  ok('T34 Responsif 1280 / 1024 / 390: tanpa overflow horizontal, lima chip terlihat, dropdown di dalam layar', [1280, 1024, 390].every(w => !resp[w].over && resp[w].chips === 5) && resp.panel === true, JSON.stringify(resp));
  ok('T35 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-bisnis-proses-form-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
