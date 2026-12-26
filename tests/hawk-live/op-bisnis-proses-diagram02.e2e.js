/* HAWK Operational · NP-HAWK-OP-BISNIS-PROSES-002 Scorecard & Diagram 02 Bisnis Proses (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-bisnis-proses-diagram02.e2e.js
   Keputusan D1–D8 disetujui Aji 9 Des 2026 18:13 WITA (D3 = A: 24 dokumen lama tidak dipetakan, jumlahnya diungkap di Detail/Insight).
   Baseline main e022e8b: fixtures/op-bisnis-proses-d02-main.json (buat ulang: GEN=1 BASE=<url main> node …).
   Dataset rekonsiliasi BP-OP-001..003 & BP-TEST-* hanya di localStorage browser test (terisolasi), bukan data operasional. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS, GEN = process.env.GEN;
const FIX = path.join(__dirname, 'fixtures', 'op-bisnis-proses-d02-main.json');
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const sha = o => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex');
const OWNERS = ['Receptionist', 'Reservasi', 'Spa Therapist', 'Spa Attendant', 'SPV'];
/* Model semua dashboard (tanpa fungsi). Untuk 'process' hanya bagian yang TIDAK boleh berubah: 3 kartu, Diagram 01, tabel. */
const dumpModels = () => {
  const A = OPX.analytics, o = {};
  for (const acc of ['mgr-eni', 'spv-CTR', 'head-reception-CTR', 'head-therapist-CTR', 'hosp-jro-okta']) {
    OPX.actions['account-select']({ dataset: { id: acc } });
    for (const ot of (acc === 'mgr-eni' ? ['all', 'CTR'] : ['x'])) {
      if (ot !== 'x') OPX.state.outletId = ot; const k = acc + '/' + ot; o[k] = {};
      for (const d of A.definitions) {
        const m = A.model(d.id); if (!m) continue;
        let j = JSON.parse(JSON.stringify(m, (key, v) => typeof v === 'function' ? undefined : v));
        if (d.id === 'process') j = { cards: j.cards.filter(c => ['bp-total', 'approved', 'processed'].includes(c.key)), d01: j.charts.find(c => c.id === 'document-contribution'), table: j.table && j.table.variant === 'doclist' ? { columns: [['document', 'Document ID'], ['title', 'Bisnis proses'], ['outlet', 'Outlet'], ['state', 'Status'], ['year', 'Tahun'], ['version', 'Versi'], ['department', 'Pemilik']].map(([key, label]) => ({ key, label })), rows: j.table.rows.map(r => ({ document: r.document, title: r.name, outlet: r.outlet, state: r.state, year: r.year, version: r.version, department: r.owner })) } : j.table };
        /* NP-HAWK-OP-DASHBOARD-013 (17 Des 2026): tabel kini 6 kolom NP-013; kolom lama tetap ada sebagai data tersembunyi di baris → disusun ulang ke bentuk lama agar tetap dibandingkan dengan hash main (bukti data tidak berubah). Tampilan baru diuji di op-bp-doclist.e2e.js. */
        if (d.id === 'complaints' && j.cards && j.cards[3] && j.cards[3].key === 'ach-resolved') { /* NP-HAWK-OP-HANDLING-COMPLAIN-002 (23 Des 2026): kartu ke-4 kini ACH Resolved Time; kartu lama disusun ulang dari record yang sama agar bagian lain tetap dibandingkan dengan hash main. Kartu baru diuji di op-complaint-target.e2e.js. */ const hr = A.records('complaints', true).filter(x => x.values.state === 'Resolved' && x.values.resolvedAt).map(x => (Date.parse(x.values.resolvedAt) - Date.parse(x.values.openedAt)) / 36e5); j.cards[3] = { key: 'time', label: 'Avg resolved time', value: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length * 100) / 100 : null, unit: 'hours', direction: 'lower', target: null, standardStatus: 'pending', note: 'Kasus terbuka dikecualikan dari rerata resolusi dan tetap terlihat di tabel.' }; } if (d.id === 'revenue' && j.table && j.table.variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-014 (18 Des 2026): tabel Revenue kini DAILY REVENUE PERFORMANCE; ringkasan per outlet lama disusun ulang dari record yang sama agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-daily-revenue.e2e.js. */ const rr = A.records('revenue', true), fin = A.records('finance'), amt = x => Number(x.values.amount) || 0, tg = x => Number(x.values.revenueTarget) || 0, S = (a, f) => a.reduce((s, x) => s + f(x), 0); j.table = { columns: [['outlet', 'Outlet'], ['service', 'Service', 'currency'], ['retail', 'Retail', 'currency'], ['total', 'Total', 'currency'], ['target', 'Target demo', 'currency'], ['achievement', 'Pencapaian demo', 'percent']].map(([key, label, unit]) => ({ key, label, ...(unit ? { unit } : {}) })), rows: rr.length ? OPX.outlets.filter(o => OPX.scope([{ outlet: o.id }]).length).map(o => { const v = rr.filter(x => x.outlet === o.id), total = S(v, amt), target = S(fin.filter(x => x.outlet === o.id), tg); return { outlet: o.short, service: S(v.filter(x => x.values.category === 'Service'), amt), retail: S(v.filter(x => x.values.category === 'Retail'), amt), total, target: target || null, achievement: target > 0 ? total / target * 100 : null }; }) : [] }; } 
        if (d.id === 'capacity' && j.table && j.table.variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-015 (18 Des 2026): tabel Capacity kini harian per outlet (8 kolom); ringkasan per outlet lama disusun ulang dari record yang sama agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-capacity-summary.e2e.js. */ const rc = A.records('capacity', true), nv = (x, k) => Number(x.values[k]) || 0, S = (a, f) => a.reduce((s, x) => s + f(x), 0); j.table = { columns: [{ key: 'outlet', label: 'Outlet' }, { key: 'hours', label: 'Jam layanan', unit: 'hours' }, { key: 'utilization', label: 'Utilisasi ruang', unit: 'percent', header: 'Occupancy Room' }, { key: 'absence', label: 'Tidak hadir', unit: 'number', header: 'Absensi' }], rows: rc.length ? OPX.outlets.filter(o => OPX.scope([{ outlet: o.id }]).length).map(o => { const v = rc.filter(x => x.outlet === o.id), den = S(v, x => nv(x, 'availableRoomMinutes')); return { outlet: o.short, hours: S(v, x => nv(x, 'therapistMinutes')) / 60, utilization: den > 0 ? S(v, x => nv(x, 'roomMinutes')) / den * 100 : null, absence: S(v, x => nv(x, 'absenceCount')) }; }) : [] }; } 
        if (d.id === 'waste' && j.tables && j.tables[0] && j.tables[0].variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-016 (20 Des 2026): kedua tabel pendukung Waste kini per outlet + bulan; tabel bulanan lama disusun ulang dari record yang sama (rumus lama) agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-waste-accuracy.e2e.js. */ const rw = A.records('waste', true), nw = x => Number.isFinite(Number(x)) ? Number(x) : 0, vw = (x, k) => nw(x.values[k]), Sw = (a, f) => a.reduce((s, x) => s + nw(f(x)), 0), val = a => Sw(a, x => vw(x, 'quantity') * vw(x, 'unitCost')), pc = (a, b) => b > 0 ? a / b * 100 : null; const ws = rw.filter(x => x.values.kind === 'Waste'), st = rw.filter(x => x.values.kind === 'Stock opname'), sl = A.records('revenue'), mo = [...new Set(ws.map(x => x.date.slice(0, 7)))].sort(), sm = [...new Set(st.map(x => x.date.slice(0, 7)))].sort(), C = (key, label, unit) => ({ key, label, ...(unit ? { unit } : {}) }); j.tables = [{ title: 'Tracking waste table', columns: [C('month', 'Bulan'), C('service', 'Revenue service', 'currency'), C('bhp', 'Waste BHP', 'currency'), C('retail', 'Revenue retail', 'currency'), C('retailWaste', 'Waste retail', 'currency')], rows: rw.length ? mo.map(month => ({ month, service: sl.length ? Sw(sl.filter(x => x.date.startsWith(month) && x.values.category === 'Service'), x => vw(x, 'amount')) : null, bhp: val(ws.filter(x => x.date.startsWith(month) && x.values.category === 'BHP')), retail: sl.length ? Sw(sl.filter(x => x.date.startsWith(month) && x.values.category === 'Retail'), x => vw(x, 'amount')) : null, retailWaste: val(ws.filter(x => x.date.startsWith(month) && x.values.category === 'Retail')) })) : [] }, { title: 'Accuracy stock opname table', columns: [C('month', 'Bulan'), C('target', 'Target resmi', 'percent'), C('accuracy', 'Actual accuracy demo', 'percent'), C('matched', 'Baris sesuai', 'number'), C('checked', 'Baris diperiksa', 'number')], rows: rw.length ? sm.map(month => { const rr = st.filter(x => x.date.startsWith(month)), matched = rr.filter(x => vw(x, 'systemQty') === vw(x, 'countedQty')).length; return { month, target: null, accuracy: pc(matched, rr.length), matched, checked: rr.length }; }) : [] }]; } if (d.id === 'waste' && j.charts) j.charts = j.charts.filter(c => !c.trend); if (d.id === 'grooming' && j.table && j.table.variant === 'daily') { /* NP-HAWK-OP-DASHBOARD-018 (25 Des 2026): register grooming diganti SHIFT CHECKLIST EXECUTION SUMMARY (sumber terpisah); register lama disusun ulang dari record grooming yang sama agar tetap dibandingkan dengan hash main. Tabel baru diuji di op-shift-checklist-summary.e2e.js. */ const sh = id => (OPX.outlets.find(o => o.id === id) || {}).short || id; j.table = { columns: [['date', 'Tanggal'], ['outlet', 'Outlet'], ['employee', 'Employee ID demo'], ['dept', 'Departemen'], ['status', 'Hasil'], ['reference', 'Source ID']].map(([key, label]) => ({ key, label })), rows: A.records('grooming', true).map(x => ({ date: x.date, outlet: sh(x.outlet), employee: x.values.employeeRef, dept: x.values.department, status: x.values.checkStatus, reference: x.id })) }; } if (d.id === 'grooming' && j.charts && j.charts[2] && j.charts[2].dualDonut) { /* NP-HAWK-OP-DASHBOARD-019 (25 Des 2026): Diagram 03 kini SHIFT CHECKLIST EXECUTION RATE; diagram lama disusun ulang dari record grooming yang sama agar tetap dibandingkan dengan hash main. Diagram baru diuji di op-shift-execution-rate.e2e.js. */ const rg = A.records('grooming', true), ps = rg.filter(x => x.values.checkStatus === 'Sesuai'), os = OPX.outlets.filter(o => OPX.scope([{ outlet: o.id }]).length), t = 'Compliant checks contribution by outlet'; j.charts[2] = { id: 'grooming-contribution', title: t, type: 'donut', unit: 'number', categories: rg.length ? os.map(o => o.short) : [], series: [{ name: t, values: rg.length ? os.map(o => ps.filter(x => x.outlet === o.id).length) : [], color: '#065b2b' }], direction: 'neutral', width: 'half', note: 'Donut menunjukkan kontribusi jumlah pemeriksaan lulus, bukan perbandingan tingkat kepatuhan.' }; } if (d.id === 'grooming' && j.charts && j.charts[0] && j.charts[0].shiftTrend) { /* NP-HAWK-OP-DASHBOARD-021 (26 Des 2026): Diagram 01 kini SHIFT CHECKLIST EXECUTION TREND BY OUTLET; diagram lama disusun ulang dari record grooming yang sama agar tetap dibandingkan dengan hash main. Diagram baru diuji di op-shift-execution-trend.e2e.js. */ const rg = A.records('grooming', true), dt = [...new Set(rg.map(x => x.date))].sort(); j.charts[0] = { id: 'grooming-trend', title: 'Daily grooming compliance trend', type: 'line', unit: 'number', categories: dt, series: [{ name: 'Terlaksana', values: dt.map(x => rg.filter(y => y.date === x && y.values.checkStatus !== 'Belum diperiksa').length), color: '#065b2b' }, { name: 'Belum diperiksa', values: dt.map(x => rg.filter(y => y.date === x && y.values.checkStatus === 'Belum diperiksa').length), color: '#dfa24d' }], direction: 'neutral', width: 'full' }; } if (d.id === 'grooming' && j.charts && j.charts[1] && j.charts[1].outletExec) { /* NP-HAWK-OP-DASHBOARD-020 (26 Des 2026): Diagram 02 kini SHIFT CHECKLIST EXECUTION BY OUTLET; diagram lama disusun ulang dari record grooming yang sama agar tetap dibandingkan dengan hash main. Diagram baru diuji di op-shift-execution-outlet.e2e.js. */ const rg = A.records('grooming', true), os = OPX.outlets.filter(o => OPX.scope([{ outlet: o.id }]).length), cl = ['#065b2b', '#dfa24d', '#b64445']; j.charts[1] = { id: 'grooming-outlet', title: 'Grooming compliance by outlet', type: 'bar', unit: 'number', categories: rg.length ? os.map(o => o.short) : [], series: ['Sesuai', 'Perlu perbaikan', 'Belum diperiksa'].map((st, i) => ({ name: st, values: rg.length ? os.map(o => rg.filter(x => x.outlet === o.id && x.values.checkStatus === st).length) : [], color: cl[i] })), direction: 'neutral', width: 'half' }; } /* NP-017: Diagram 05/06 Waste baru, diuji di op-waste-accuracy-trend */ o[k][d.id] = j;
      }
    }
  }
  OPX.state.outletId = 'all'; OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } }); return o;
};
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
  const closeModal = () => ev(() => OPX.closeModal && OPX.closeModal());
  const d02 = () => ev(() => { const c = OPX.analytics.model('process').charts.find(x => x.id === 'process-role'); return { title: c.title, type: c.type, cats: c.categories, series: c.series.map(s => [s.name, s.values]), k: c.contribution }; });
  const cards = () => ev(() => OPX.analytics.model('process').cards.map(c => [c.key, c.value]));

  /* ── Baseline main (sekali, GEN=1) ── */
  if (GEN) {
    await fresh();
    const models = await ev(dumpModels);
    const extra = await ev(() => { const A = OPX.analytics; return { gov: A.governanceApprovedCount(A.GOVERNANCE_SIMULATION, '2026-10-01', '2026-10-31'), govList: A.GOVERNANCE_SIMULATION, access: Object.fromEntries(OPX.accounts.map(a => { OPX.actions['account-select']({ dataset: { id: a.id } }); return [a.id, [A.canViewDashboard('process'), A.canEnter('process'), A.records('process', true, { from: '2026-01-01', to: '2026-12-31' }).length]]; })) }; });
    const hash = {}; for (const k in models) { hash[k] = {}; for (const d in models[k]) hash[k][d] = sha(models[k][d]); }
    fs.writeFileSync(FIX, JSON.stringify({ base: 'main e022e8b', at: new Date().toISOString(), hash, ...extra }, null, 1));
    console.log('baseline ditulis', FIX); await browser.close(); return;
  }
  const main = JSON.parse(fs.readFileSync(FIX, 'utf8'));

  /* ── A. Scorecard ── */
  await fresh(); await as('mgr-eni'); await go('op-analytics-process');
  const dom = await ev(() => { const cs = [...document.querySelectorAll('#opx-root .an-kpis .an-kpi')]; const r = cs.map(c => c.getBoundingClientRect()); const g = document.querySelector('#opx-root .an-kpis').getBoundingClientRect(); return { labels: cs.map(c => c.querySelector('.an-kpi-label')?.textContent.trim()), w: r.map(x => Math.round(x.width)), top: r.map(x => Math.round(x.top)), h: r.map(x => Math.round(x.height)), right: Math.round(r[r.length - 1].right), gridRight: Math.round(g.right), left: Math.round(r[0].left), gridLeft: Math.round(g.left), page: document.querySelector('#opx-root').textContent }; });
  ok('T01 Tiga scorecard: Total Bisnis Proses · Approved rate · Processed (Total Tata Kelola tidak tampil)', dom.labels.length === 3 && /total bisnis proses/i.test(dom.labels[0]) && /approved rate/i.test(dom.labels[1]) && /processed/i.test(dom.labels[2]) && !/tata kelola/i.test(dom.page), dom.labels.join(' | '));
  ok('T02 Tiga kolom sejajar, lebar & tinggi sama, mengisi penuh baris (tanpa ruang kosong)', new Set(dom.top).size === 1 && Math.max(...dom.w) - Math.min(...dom.w) <= 1 && Math.max(...dom.h) - Math.min(...dom.h) <= 1 && Math.abs(dom.right - dom.gridRight) <= 1 && Math.abs(dom.left - dom.gridLeft) <= 1, JSON.stringify({ w: dom.w, h: dom.h }));
  await shot('AFTER-01-dashboard'); await shot('AFTER-02-scorecards', '#opx-root .an-kpis');
  const gov = await ev(() => ({ n: OPX.analytics.governanceApprovedCount(OPX.analytics.GOVERNANCE_SIMULATION, '2026-10-01', '2026-10-31'), list: OPX.analytics.GOVERNANCE_SIMULATION }));
  ok('T03 Data & fungsi Tata Kelola tetap ada dan identik dengan main (tidak dihapus)', gov.n === main.gov && JSON.stringify(gov.list) === JSON.stringify(main.govList), 'hitungan Okt ' + gov.n);
  const models = await ev(dumpModels);
  const diffs = []; let n = 0; for (const k in main.hash) for (const d in main.hash[k]) { if (d === 'pnl') continue; /* NP-HAWK-OP-DASHBOARD-012 (15 Des 2026): model pnl dikecualikan karena tabel PNL Summary sengaja diubah; kartu & Diagram 01–05 pnl tetap dibandingkan dengan main di op-pnl-data-labels/op-pnl-ytd-trend/op-pnl-margin, tabel di op-pnl-summary-table. */ n++; if (sha(models[k]?.[d]) !== main.hash[k][d]) diffs.push(k + ':' + d); }
  ok('T04 Formula & nilai 3 kartu, Diagram 01 dan tabel pendukung Bisnis Proses identik dengan main (6 lingkup)', !diffs.some(x => x.endsWith(':process')), diffs.filter(x => x.endsWith(':process')).join(','));
  ok('T05 Regresi: model semua dashboard lain (Tata Kelola/Grooming, Customer Review, Handling Complain, dst.) identik dengan main', n > 60 && !diffs.length, diffs.join(',') || n + ' model');
  const v = await cards();
  ok('T06 Nilai kartu data demo tetap 22 · 91,67% · 2 (mgr-eni, Okt 2026)', JSON.stringify(v) === JSON.stringify([['bp-total', 22], ['approved', 91.67], ['processed', 2]]), JSON.stringify(v));

  /* ── B. Diagram 02 visual (data demo lama, D3 = A) ── */
  await go('op-analytics-process');
  const g = await ev(() => { const s = document.querySelector('[data-chart-id="process-role"]'), d1 = document.querySelector('[data-chart-id="document-contribution"]'); const rects = [...s.querySelectorAll('svg rect')]; const labels = [...s.querySelectorAll('svg .an-value-label')].map(t => t.textContent); const axis = [...s.querySelectorAll('svg.an-plot .an-category-label')].map(t => t.childNodes[0].textContent); return { idx: s.querySelector('.an-widget-index').textContent, h3: s.querySelector('h3').textContent, info: s.querySelector('.an-chart-info')?.textContent, src: s.querySelector('.an-chart-source')?.textContent, fills: [...new Set(rects.map(r => r.getAttribute('fill')))], nRect: rects.length, labels, axis, legend: [...s.querySelectorAll('.an-legend span, .an-legend li')].map(x => x.textContent.trim()).filter(Boolean), detail: !!s.querySelector('[data-act="analytics-detail"][data-widget="process-role"]'), d1Left: Math.round(d1.getBoundingClientRect().left), d2Left: Math.round(s.getBoundingClientRect().left), d1Top: Math.round(d1.getBoundingClientRect().top), d2Top: Math.round(s.getBoundingClientRect().top) }; });
  const m0 = await d02();
  ok('T07 Judul Diagram 02 = "Business Process Completion by Process Owner", grouped bar, posisi kanan Diagram 01', g.idx === 'DIAGRAM 02' && g.h3 === 'Business Process Completion by Process Owner' && m0.type === 'bar' && g.d2Left > g.d1Left && g.d1Top === g.d2Top, g.h3);
  ok('T08 Tepat 5 kategori Pemilik Proses berurutan; kategori role lama tidak dipakai', JSON.stringify(m0.cats) === JSON.stringify(OWNERS) && g.axis.length === 5 && OWNERS.every((o, i) => g.axis[i] === o) && !g.axis.some(a => /Front Office|Security|Management|^Therapist|^Attendant/.test(a)), g.axis.join('|'));
  ok('T09 Seri Approved hijau existing #065b2b, Processed oranye existing #dfa24d', JSON.stringify(m0.series.map(s => s[0])) === '["Approved","Processed"]' && g.fills.join() === '#065b2b,#dfa24d', g.fills.join());
  ok('T10 Data lama (D3 = A): tidak dipetakan → 10 batang bernilai 0 dengan label "0"', m0.series.every(s => s[1].every(x => x === 0)) && g.labels.length === 10 && g.labels.every(l => l === '0'), g.labels.join(','));
  ok('T11 Teks keterangan & "Sumber: Input Data Tim" tampil di bawah judul', g.info === 'Jumlah bisnis proses pada masing-masing Pemilik Proses. Satu dokumen dapat memberikan kontribusi kepada beberapa bagian.' && g.src === 'Sumber: Input Data Tim', g.src);
  ok('T12 Dokumen lama tanpa Pemilik Proses diungkap: 24 dokumen terverifikasi, 24 belum terklasifikasi (tidak hilang diam-diam)', m0.k.documents === 24 && m0.k.unassigned === 24 && m0.k.total === 0, JSON.stringify(m0.k));
  await shot('AFTER-03-diagram02', '[data-chart-id="process-role"]'); await shot('AFTER-04-diagram01', '[data-chart-id="document-contribution"]');
  await p.click('[data-chart-id="process-role"] .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(250);
  const det0 = await ev(() => { const m = document.querySelector('.modal'); return { title: m.querySelector('#modal-title').textContent, rows: [...m.querySelectorAll('table')[0].querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent)), foot: [...m.querySelectorAll('table tfoot th')].map(c => c.textContent), note: m.querySelector('[data-contribution-note]')?.textContent || '' }; });
  ok('T13 Detail: 5 Pemilik Proses, total kontribusi, catatan dokumen unik & 24 dokumen belum memiliki Pemilik Proses', det0.title === 'Business Process Completion by Process Owner' && det0.rows.map(r => r[0]).join() === OWNERS.join() && det0.foot.join() === 'Total kontribusi,0,0' && /0 dokumen|dari 24 dokumen unik/.test(det0.note) && /24 dokumen belum memiliki Pemilik Proses/.test(det0.note) && /Sumber: Input Data Tim/.test(det0.note), det0.note.slice(0, 160));
  await shot('AFTER-05-detail-demo', '.modal'); await closeModal();
  await p.click('[data-chart-id="process-role"] [data-act="analytics-insight"]').catch(() => {}); await p.waitForTimeout(250);
  const ins = await ev(() => document.querySelector('.modal')?.textContent || '');
  ok('T14 Insight sesuai metode kontribusi; tidak menyatakan bagian terbanyak = kinerja terbaik', /dihitung sekali untuk setiap Pemilik Proses/.test(ins) && /tidak otomatis memiliki kinerja terbaik/.test(ins) && /24 dokumen belum memiliki Pemilik Proses/.test(ins), ins.length + ' karakter');
  await shot('AFTER-06-insight', '.modal'); await closeModal();

  /* ── C/D. Dataset terisolasi: hanya fixture, catatan process lain dikeluarkan dari storage browser test ── */
  const iso = await ev(() => {
    const A = OPX.analytics, act = id => OPX.actions['account-select']({ dataset: { id } }), st = A.ensure();
    const res = {};
    const reset = () => { st.records = st.records.filter(r => r.group !== 'process'); };
    const add = (ref, owners, state, date = '2026-10-20', version = '1.0', who = 'spv-CTR') => { act(who); return A.addRecord({ group: 'process', outlet: '', division: 'operasional', date, values: { documentRef: ref, title: 'Fixture ' + ref, createdYear: 2026, version, processOwners: owners, state, note: '' }, evidence: 'Fixture test ' + ref, status: 'submitted' }); };
    const verify = recs => { act('spv-SHT'); recs.forEach(r => A.reviewRecord(r.id, 'verified')); };
    const snap = keep => { if (!keep) act('mgr-eni'); const m = A.model('process'), c = m.charts.find(x => x.id === 'process-role'); return { cards: m.cards.map(x => x.value), a: c.series[0].values, p: c.series[1].values, k: c.contribution, n: st.records.filter(r => r.group === 'process').length }; };
    const run = docs => { reset(); verify(docs.map(d => add(...d))); return snap(); };
    res.tc01 = run([['BP-TEST-001', ['receptionist'], 'Approved']]);
    res.tc02 = run([['BP-TEST-002', ['receptionist', 'reservasi', 'spv'], 'Approved']]);
    res.tc03 = run([['BP-TEST-003', A.PROCESS_OWNERS.map(o => o.value), 'Approved']]);
    res.tc04 = run([['BP-TEST-004', ['spa-attendant', 'spv'], 'Processed']]);
    /* TC05: duplikat pilihan disimpan sekali oleh form 001; perhitungan juga kebal bila data mentah berisi duplikat */
    reset(); const dup = add('BP-TEST-005', ['spv', 'spv', 'receptionist', 'receptionist'], 'Approved'); verify([dup]);
    res.tc05stored = dup.values.processOwners.slice();
    st.records.find(r => r.id === dup.id).values.processOwners = ['spv', 'spv', 'receptionist', 'receptionist'];
    res.tc05 = snap();
    res.tc05direct = A.processOwnerContributions([{ values: { state: 'Processed', processOwners: ['spa-attendant', 'spa-attendant', 'spa-attendant'] } }]);
    /* Edge: semua Processed, dokumen kosong/lama, kategori lama */
    res.legacy = A.processOwnerContributions([{ values: { state: 'Approved', department: 'reception' } }, { values: { state: 'Approved', processOwners: [] } }, { values: { state: 'Processed', processOwners: ['security', 'management'] } }]);
    /* Kombinasi NB/NV */
    res.combo = run([['BP-OP-001', ['receptionist', 'reservasi', 'spv'], 'Approved'], ['BP-OP-002', ['spa-therapist'], 'Approved'], ['BP-OP-003', ['spa-attendant', 'spv'], 'Processed']]);
    /* Belum terverifikasi tidak masuk */
    add('BP-OP-004', ['receptionist'], 'Approved'); res.unverified = snap();
    /* Filter periode & outlet */
    act('mgr-eni'); OPX.ui.analyticsFrom = '2026-09-01'; OPX.ui.analyticsTo = '2026-09-30'; res.sep = snap(true);
    OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31';
    res.outlet = ['CTR', 'SHT', 'TRL', 'BSM'].map(o => { OPX.state.outletId = o; return A.model('process').charts.find(x => x.id === 'process-role').series.map(s => s.values.join('')).join('/'); }); OPX.state.outletId = 'all';
    OPX.save && OPX.save();
    return res;
  });
  const z = [0, 0, 0, 0, 0];
  ok('T15 TC01 satu Pemilik Proses: Receptionist Approved 1, Total Bisnis Proses 1', JSON.stringify(iso.tc01.a) === '[1,0,0,0,0]' && iso.tc01.k.total === 1 && iso.tc01.cards[0] === 1, JSON.stringify([iso.tc01.a, iso.tc01.cards]));
  ok('T16 TC02 tiga Pemilik Proses: Receptionist/Reservasi/SPV Approved 1, kontribusi 3, Total Bisnis Proses 1', JSON.stringify(iso.tc02.a) === '[1,1,0,0,1]' && iso.tc02.k.total === 3 && iso.tc02.cards[0] === 1 && iso.tc02.n === 1, JSON.stringify([iso.tc02.a, iso.tc02.cards]));
  ok('T17 TC03 lima Pemilik Proses: masing-masing 1, kontribusi 5, Total Bisnis Proses 1', JSON.stringify(iso.tc03.a) === '[1,1,1,1,1]' && iso.tc03.k.total === 5 && iso.tc03.cards[0] === 1 && iso.tc03.n === 1, JSON.stringify([iso.tc03.a, iso.tc03.cards]));
  ok('T18 TC04 Processed: Spa Attendant & SPV Processed 1, kontribusi Processed 2, kartu Processed 1', JSON.stringify(iso.tc04.p) === '[0,0,0,1,1]' && JSON.stringify(iso.tc04.a) === JSON.stringify(z) && iso.tc04.k.processedTotal === 2 && iso.tc04.cards[2] === 1, JSON.stringify([iso.tc04.p, iso.tc04.cards]));
  ok('T19 TC05 duplikat Pemilik Proses: tersimpan sekali, dihitung sekali, tanpa record tambahan', JSON.stringify(iso.tc05stored) === '["receptionist","spv"]' && JSON.stringify(iso.tc05.a) === '[1,0,0,0,1]' && iso.tc05.k.total === 2 && iso.tc05.n === 1 && JSON.stringify(iso.tc05direct.processed) === '[0,0,0,1,0]', JSON.stringify([iso.tc05stored, iso.tc05.a]));
  const c = iso.combo, recon = [['Unique Documents', 3, c.k.documents], ['Approved Documents', 2, c.cards[0]], ['Processed Documents', 1, c.cards[2]], ['Approved Rate', 66.67, c.cards[1]], ['Approved Contributions', 4, c.k.approvedTotal], ['Processed Contributions', 2, c.k.processedTotal], ['Total Contributions', 6, c.k.total]];
  ok('T20 Kombinasi NB/NV per Pemilik Proses: Approved 1/1/1/0/1 · Processed 0/0/0/1/1', JSON.stringify(c.a) === '[1,1,1,0,1]' && JSON.stringify(c.p) === '[0,0,0,1,1]', JSON.stringify([c.a, c.p]));
  ok('T21 Rekonsiliasi: dokumen unik 3, Total BP 2, Approved rate 66,67%, Processed 1, kontribusi 4 + 2 = 6 (kartu tidak memakai total kontribusi)', recon.every(r => r[1] === r[2]) && c.n === 3, recon.map(r => r[0] + '=' + r[2]).join(' · '));
  ok('T22 Dokumen belum terverifikasi tidak masuk diagram maupun kartu', JSON.stringify(iso.unverified.a) === JSON.stringify(c.a) && JSON.stringify(iso.unverified.cards) === JSON.stringify(c.cards) && iso.unverified.n === 4);
  ok('T23 Edge: Pemilik Proses kosong / kategori lama tidak dipetakan dan dihitung sebagai belum terklasifikasi', iso.legacy.total === 0 && iso.legacy.unassigned === 3 && iso.legacy.documents === 3, JSON.stringify(iso.legacy));
  ok('T24 Filter periode existing: September (tanpa dokumen) → 5 kategori tetap tampil bernilai 0', JSON.stringify(iso.sep.a) === JSON.stringify(z) && JSON.stringify(iso.sep.p) === JSON.stringify(z) && iso.sep.k.categories.length === 5, JSON.stringify(iso.sep.k.categories));
  ok('T25 Filter outlet existing: dokumen Divisi Operasional tampil sama di setiap outlet', iso.outlet.every(x => x === '11101/00011'), iso.outlet.join(' · '));

  /* Versi/revisi: revisi BP-OP-003 menjadi Approved → hanya versi terakhir yang dihitung */
  const rev = await ev(() => { const A = OPX.analytics, act = id => OPX.actions['account-select']({ dataset: { id } }); act('spv-CTR'); const r = A.addRecord({ group: 'process', outlet: '', division: 'operasional', date: '2026-10-25', values: { documentRef: 'BP-OP-003', title: 'Fixture BP-OP-003', createdYear: 2026, version: '1.1', processOwners: ['spa-attendant', 'spv'], state: 'Approved', note: 'revisi' }, evidence: 'Fixture revisi BP-OP-003', status: 'submitted' }); act('spv-SHT'); A.reviewRecord(r.id, 'verified'); act('mgr-eni'); const m = A.model('process'), c = m.charts.find(x => x.id === 'process-role'); return { a: c.series[0].values, p: c.series[1].values, k: c.contribution, cards: m.cards.map(x => x.value) }; });
  ok('T26 Versi/revisi existing: revisi BP-OP-003 v1.1 Approved menggantikan v1.0 (dokumen unik tetap 3)', JSON.stringify(rev.a) === '[1,1,1,1,2]' && JSON.stringify(rev.p) === '[0,0,0,0,0]' && rev.k.documents === 3 && rev.cards[2] === 0, JSON.stringify([rev.a, rev.cards]));
  /* kembalikan BP-OP-003 ke v1.0 untuk bukti visual rekonsiliasi */
  await ev(() => { const st = OPX.analytics.ensure(); st.records = st.records.filter(r => !(r.values?.documentRef === 'BP-OP-003' && r.values.version === '1.1')); OPX.save(); });

  /* Bukti visual dataset rekonsiliasi */
  await go('op-analytics-process');
  const vis = await ev(() => { const s = document.querySelector('[data-chart-id="process-role"]'); return { labels: [...s.querySelectorAll('svg .an-value-label')].map(t => t.textContent), kpi: [...document.querySelectorAll('#opx-root .an-kpis .an-kpi strong')].map(x => x.textContent.trim()) }; });
  ok('T27 Tampilan dataset rekonsiliasi: label batang 1/0 per pasangan, kartu 2 · 66,7% · 1', vis.labels.join() === '1,0,1,0,1,0,0,1,1,1' && /^2$/.test(vis.kpi[0]) && /66,7/.test(vis.kpi[1]) && /^1$/.test(vis.kpi[2]), vis.labels.join() + ' | ' + vis.kpi.join(' · '));
  await shot('AFTER-07-recon-dashboard'); await shot('AFTER-08-recon-diagram02', '[data-chart-id="process-role"]');
  await p.click('[data-chart-id="process-role"] .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(250);
  const det = await ev(() => { const m = document.querySelector('.modal'); return { rows: [...m.querySelectorAll('table')[0].querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent).join('/')), foot: [...m.querySelectorAll('table tfoot th')].map(c => c.textContent).join('/'), note: m.querySelector('[data-contribution-note]').textContent }; });
  ok('T28 Detail dataset rekonsiliasi konsisten dengan diagram: total kontribusi 4/2, 6 dari 3 dokumen unik', det.rows.join('|') === 'Receptionist/1/0|Reservasi/1/0|Spa Therapist/1/0|Spa Attendant/0/1|SPV/1/1' && det.foot === 'Total kontribusi/4/2' && /Total kontribusi 6 \(Approved 4 · Processed 2\) dari 3 dokumen unik/.test(det.note) && !/belum memiliki Pemilik Proses/.test(det.note), det.foot);
  await shot('AFTER-09-recon-detail', '.modal'); await closeModal();

  /* ── H. Akses & responsive ── */
  await fresh();
  const access = await ev(() => { const A = OPX.analytics; return Object.fromEntries(OPX.accounts.map(a => { OPX.actions['account-select']({ dataset: { id: a.id } }); return [a.id, [A.canViewDashboard('process'), A.canEnter('process'), A.records('process', true, { from: '2026-01-01', to: '2026-12-31' }).length, A.canViewDashboard('process') ? A.model('process').cards.length : 0]]; })); });
  const accBad = Object.entries(access).filter(([id, v]) => JSON.stringify(v.slice(0, 3)) !== JSON.stringify(main.access[id]) || (v[0] && v[3] !== 3));
  ok(`T29 ${Object.keys(access).length} akun: akses & lingkup data sama dengan main; semua yang berhak melihat 3 kartu tanpa Tata Kelola`, Object.keys(access).length === Object.keys(main.access).length && !accBad.length, accBad.slice(0, 3).map(x => x[0]).join(',') || Object.values(access).filter(v => v[0]).length + ' akun melihat dashboard');
  await as('mgr-eni');
  const resp = [];
  for (const [w, h, nm] of [[1280, 900, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-process');
    const r = await ev(() => { const cs = [...document.querySelectorAll('#opx-root .an-kpis .an-kpi')], rc = cs.map(c => c.getBoundingClientRect()), s = document.querySelector('[data-chart-id="process-role"]'), svg = s.querySelector('svg.an-plot').getBoundingClientRect(), texts = [...s.querySelectorAll('svg.an-plot text')].map(t => t.getBoundingClientRect()); return { n: cs.length, cols: new Set(rc.map(x => Math.round(x.left))).size, over: document.documentElement.scrollWidth > innerWidth + 1, textOut: texts.some(t => t.left < svg.left - 1 || t.right > svg.right + 1 || t.top < svg.top - 1), info: s.querySelector('.an-chart-info').scrollWidth <= s.querySelector('.an-chart-info').clientWidth + 1, cats: [...s.querySelectorAll('svg.an-plot .an-category-label')].map(t => t.childNodes[0].textContent).join('|') }; });
    resp.push(nm + ':' + JSON.stringify(r)); if (r.n !== 3 || r.over || r.textOut || !r.info || r.cats !== OWNERS.join('|') || (w >= 768 && r.cols !== 3) || (w <= 760 && r.cols !== 2)) resp.push('FAIL');
    await shot('AFTER-10-' + nm, '#opx-root .an-kpis'); await shot('AFTER-11-' + nm + '-d02', '[data-chart-id="process-role"]');
  }
  ok('T30 Responsive 1280/1024/768/390: 3 kartu (breakpoint existing), tanpa overflow, 5 nama Pemilik Proses & label terbaca', !resp.includes('FAIL'), resp.join(' '));
  ok('T31 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-bisnis-proses-diagram02-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, reconciliation: recon.map(([m, e, a]) => ({ measurement: m, expected: e, actual: a, result: e === a ? 'PASS' : 'FAIL' })), out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
