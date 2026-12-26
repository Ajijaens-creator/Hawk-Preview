/* HAWK Operational · NP-HAWK-OP-DASHBOARD-019 v1.1 · D13 Diagram 03 SHIFT CHECKLIST EXECUTION RATE (dual donut Opening / Closing Shift).
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-shift-execution-rate.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ (salinan main) untuk regresi Diagram 01/02, scorecard, tabel NP-018 & dashboard lain.
   Sumber checklist resmi BELUM ADA (A.shiftChecklistSource → null) → kedua donut N/A di aplikasi. Perhitungan diuji dengan FIXTURE SINTETIS
   yang hanya dipasang di browser uji (bukan data operasional, bukan turunan grooming). Jam "sekarang" di-set lewat A.shiftNow di browser uji. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + String(info).replace(/\s*\n\s*/g, ' ') : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NOW = '2026-11-01T00:00:00+08:00';

/* spec: { opening: [{outlet, n, exec, status?, deadline?, extra?}], closing: [...] } → record sintetis per tanggal unik */
function install(spec, now) {
  const A = OPX.analytics;
  A.shiftNow = () => Date.parse(now);
  if (spec === null) { A.shiftChecklistSource = () => null; return; }
  A.shiftChecklistSource = () => {
    const r = [];
    for (const [key, shift] of [['opening', 'morning'], ['closing', 'afternoon']]) (spec[key] || []).forEach(g => {
      for (let i = 0; i < g.n; i++) {
        const day = new Date(Date.UTC(2026, 9, 1) + (i + (g.offset || 0)) * 864e5).toISOString().slice(0, 10);
        const status = i < g.exec ? 'Executed' : (g.status || 'Not Executed');
        const rec = { date: day, outlet: g.outlet, shift, status, synthetic: true, ...(g.deadline ? { deadline: day + g.deadline } : {}), ...(g.extra || {}) };
        r.push(rec); if (g.dup && i < g.dup) r.push({ ...rec, submissionId: 'DUP' });
      }
    });
    return r;
  };
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-grooming'); await p.waitForTimeout(300); };
  const fix = async (spec, now = NOW) => { await p.evaluate(`(${install.toString()})(${JSON.stringify(spec)}, ${JSON.stringify(now)})`); await ev(() => OPX.render()); await p.waitForTimeout(120); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; if (o) OPX.state.outletId = o; OPX.render(); }, [f, t, o]); await p.waitForTimeout(120); };
  const rate = () => ev(() => { const c = OPX.analytics.model('grooming').charts[2]; return { id: c.id, title: c.title, state: c.dualDonut.state, s: c.dualDonut.shifts.map(s => ({ k: s.key, l: s.label, ex: s.executed, el: s.eligible, nd: s.notDue, un: s.unverified, r: s.rate, gap: s.gap, t: s.target })) }; });
  const dom = () => ev(() => { const c = document.querySelector('#opx-root .an-dd-card'); if (!c) return null; return { idx: c.querySelector('.an-widget-index').textContent, title: c.querySelector('h3').textContent, items: [...c.querySelectorAll('.an-dd-item')].map(f => ({ shift: f.dataset.shift, state: f.dataset.state, val: f.querySelector('.an-dd-value').textContent, cap: f.querySelector('figcaption').textContent, arc: f.querySelector('.an-dd-arc')?.getAttribute('stroke') || null, dash: f.querySelector('.an-dd-arc')?.getAttribute('stroke-dasharray') || null, w: Math.round(f.querySelector('svg').getBoundingClientRect().width), x: Math.round(f.getBoundingClientRect().left) })), text: c.innerText, svgs: c.querySelectorAll('.an-dd-svg').length, buttons: [...c.querySelectorAll('.an-chart-head [data-act]')].map(b => b.dataset.act), extra: !!c.querySelector('.an-legend,.an-insight-slot,.an-chart-meta,.an-donut-legend,progress,.an-exec-bar') }; });
  const card = () => p.$('#opx-root .an-dd-card');

  await p.goto(BASE + 'portal.html#op-dashboard'); await as('mgr-eni');
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.ui.analyticsQuery = ''; OPX.save && OPX.save(); });
  await go();

  /* T10 sumber nyata belum tersedia */
  const r0 = await rate(), d0 = await dom();
  ok('T10 Sumber checklist belum tersedia → kedua donut N/A, tanpa angka dibuat-buat, tanpa data grooming', r0.state === 'unavailable' && r0.s.every(s => s.r === null) && d0.items.every(i => i.val === 'N/A' && i.state === 'na' && !i.arc));
  ok('AC Judul "SHIFT CHECKLIST EXECUTION RATE" di posisi Diagram 03 (menggantikan Compliant checks contribution by outlet)', d0.idx === 'DIAGRAM 03' && d0.title === 'SHIFT CHECKLIST EXECUTION RATE' && r0.id === 'shift-execution-rate' && !/Compliant checks/i.test(await ev(() => document.querySelector('#opx-root').innerText)));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '01-diagram03-source-unavailable.png') });

  /* T01 standar: 4 outlet × 30 hari = 120 per shift */
  const O = ['CTR', 'SHT', 'TRL', 'BSM'];
  await fix({ opening: O.map((o, i) => ({ outlet: o, n: 30, exec: [29, 29, 28, 28][i] })), closing: O.map((o, i) => ({ outlet: o, n: 30, exec: [26, 26, 25, 25][i] })) });
  let r = await rate(), d = await dom();
  ok('T01 Opening 114/120 = 95%, Closing 102/120 = 85%', r.s[0].ex === 114 && r.s[0].el === 120 && r.s[0].r === 95 && r.s[1].ex === 102 && r.s[1].el === 120 && r.s[1].r === 85, JSON.stringify(r.s.map(s => [s.ex, s.el, s.r])));
  ok('T01 Tampilan: 95% di tengah donut kiri, 85% di donut kanan', d.items[0].val === '95%' && d.items[1].val === '85%');
  ok('T14 Struktur: tepat 2 donut, Opening kiri & Closing kanan, label shift di bawah', d.svgs === 2 && d.items.length === 2 && d.items[0].cap === 'Opening Shift' && d.items[1].cap === 'Closing Shift' && d.items[0].x < d.items[1].x);
  ok('T14 Ukuran donut sama & proporsional', d.items[0].w === d.items[1].w && d.items[0].w >= 120, d.items.map(i => i.w).join('/'));
  ok('T14 Warna: Opening hijau tua, Closing emas/oranye; sisa abu-abu', d.items[0].arc === '#0b5527' && d.items[1].arc === '#d08a12');
  ok('T14 Tanpa target, GAP, jumlah shift, legenda, ringkasan, progress bar, info pendukung atau insight', !d.extra && !/target|gap|eligible|executed|overall|insight|legend/i.test(d.text) && d.text.replace(/\s+/g, ' ').trim() === 'DIAGRAM 03 SHIFT CHECKLIST EXECUTION RATE Detail 95% Opening Shift 85% Closing Shift', d.text.replace(/\s+/g, ' '));
  ok('AC Header Diagram 03 tetap dengan aksi Detail saja', same(d.buttons, ['analytics-detail']));
  ok('AC Target 100% & GAP = Rate − 100 tetap dihitung (tidak ditampilkan)', r.s[0].t === 100 && r.s[0].gap === -5 && r.s[1].gap === -15);
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '02-diagram03-synthetic-95-85.png') });
  await p.click('#opx-root .an-dd-card .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(200);
  const det = await ev(() => { const m = document.querySelector('.modal'); const t = m ? { title: m.querySelector('h2').textContent, rows: [...m.querySelectorAll('tbody tr')].map(r => r.innerText.split('\t')), text: m.innerText } : null; OPX.closeModal && OPX.closeModal(); return t; });
  ok('T Detail: konteks Shift Checklist Execution Rate (bukan grooming), Executed/Eligible per shift', det && det.title === 'SHIFT CHECKLIST EXECUTION RATE' && det.rows.length === 2 && det.rows[0][0] === 'Opening Shift' && det.rows[0][1] === '114' && det.rows[0][2] === '120' && !/grooming|kepatuhan/i.test(det.text), det && JSON.stringify(det.rows));
  await p.click('#opx-root .an-dd-card .an-dd'); await p.waitForTimeout(200);
  const det2 = await ev(() => { const ok = document.querySelector('.modal h2')?.textContent; OPX.closeModal && OPX.closeModal(); return ok; });
  ok('T Detail juga terbuka dengan klik visual donut', det2 === 'SHIFT CHECKLIST EXECUTION RATE');

  /* T02 / T03 / T04 */
  await fix({ opening: O.map(o => ({ outlet: o, n: 30, exec: 30 })), closing: O.map(o => ({ outlet: o, n: 30, exec: 0 })) });
  r = await rate(); d = await dom();
  ok('T02 Full: 120/120 = 100%, cincin penuh warna executed', r.s[0].r === 100 && d.items[0].val === '100%' && d.items[0].state === 'full' && d.items[0].dash && Number(d.items[0].dash.split(' ')[1]) < 0.01);
  ok('T03 Zero: 0/120 = 0%, cincin abu-abu (tanpa busur)', r.s[1].el === 120 && r.s[1].r === 0 && d.items[1].val === '0%' && d.items[1].state === 'zero' && !d.items[1].arc);
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '03-diagram03-synthetic-100-0.png') });
  await fix({ opening: [], closing: [] }); r = await rate(); d = await dom();
  ok('T04 Tanpa shift eligible → N/A (tanpa pembagian nol)', r.state === 'ok' && r.s.every(s => s.el === 0 && s.r === null) && d.items.every(i => i.val === 'N/A' && !i.arc) && !/NaN|Infinity/.test(d.text));

  /* T05 belum jatuh tempo: 4 Closing In Progress, deadline 1 Nov 22:00 WITA, sekarang 1 Nov 12:00 WITA */
  await fix({ opening: [{ outlet: 'CTR', n: 2, exec: 2 }], closing: [{ outlet: 'CTR', n: 4, exec: 0, status: 'In Progress', deadline: 'T22:00:00+08:00', offset: 31 }] }, '2026-11-01T12:00:00+08:00');
  await setP('2026-10-01', '2026-11-30', 'all'); r = await rate(); d = await dom();
  ok('T05 4 Closing belum melewati deadline dikecualikan dari penyebut → N/A', r.s[1].nd === 4 && r.s[1].el === 0 && r.s[1].r === null && d.items[1].val === 'N/A', JSON.stringify(r.s[1]));
  await fix({ opening: [], closing: [{ outlet: 'CTR', n: 4, exec: 0, status: 'Pending', deadline: 'T22:00:00+08:00', offset: 31 }] }, '2026-11-01T12:00:00+08:00'); r = await rate();
  ok('T05b Pending sebelum deadline dikecualikan', r.s[1].nd === 4 && r.s[1].el === 0);
  await setP('2026-10-01', '2026-10-31', 'all');

  /* T06 selesai sebelum deadline */
  await fix({ opening: [{ outlet: 'CTR', n: 1, exec: 1, deadline: 'T11:00:00+08:00' }], closing: [] }, '2026-10-01T09:00:00+08:00'); r = await rate();
  ok('T06 Executed sebelum deadline tetap masuk pembilang & penyebut (100%)', r.s[0].ex === 1 && r.s[0].el === 1 && r.s[0].r === 100);

  /* T07 lewat deadline: 8 Executed + 2 In Progress */
  await fix({ opening: [], closing: [{ outlet: 'CTR', n: 10, exec: 8, status: 'In Progress', deadline: 'T22:00:00+08:00' }] }); r = await rate(); d = await dom();
  ok('T07 10 shift lewat deadline, 8 Executed, 2 belum selesai → 80%', r.s[1].ex === 8 && r.s[1].el === 10 && r.s[1].r === 80 && d.items[1].val === '80%' && d.items[1].state === 'partial');
  await fix({ opening: [{ outlet: 'CTR', n: 4, exec: 2, status: 'Pending', deadline: 'T11:00:00+08:00', extra: { obligationVerified: true } }, { outlet: 'SHT', n: 4, exec: 2, status: 'Pending', deadline: 'T11:00:00+08:00' }] }); r = await rate();
  ok('T07b Pending lewat deadline: masuk penyebut hanya bila kewajiban shift terverifikasi', r.s[0].ex === 4 && r.s[0].el === 6 && r.s[0].un === 2, JSON.stringify(r.s[0]));
  await fix({ opening: [{ outlet: 'CTR', n: 3, exec: 0, status: 'In Progress' }, { outlet: 'SHT', n: 2, exec: 0, status: 'In Progress', deadline: 'T11:00:00' }, { outlet: 'TRL', n: 2, exec: 2 }] }); r = await rate();
  ok('T Data tidak terverifikasi (tanpa deadline / tanpa zona waktu) tidak diasumsikan → dikecualikan', r.s[0].un === 5 && r.s[0].el === 2 && r.s[0].r === 100);
  await fix({ opening: [{ outlet: 'CTR', n: 2, exec: 2, extra: { mandatoryComplete: false } }, { outlet: 'SHT', n: 2, exec: 2 }] }); r = await rate();
  ok('T Executed tanpa seluruh item wajib selesai tidak diakui', r.s[0].ex === 2 && r.s[0].un === 2);

  /* T08 duplikat */
  await fix({ opening: [{ outlet: 'CTR', n: 10, exec: 5, dup: 10 }] }); r = await rate();
  ok('T08 Submission ganda dihitung sekali (5/10 = 50%, tidak membengkak)', r.s[0].ex === 5 && r.s[0].el === 10 && r.s[0].r === 50);
  await p.evaluate(() => { const A = OPX.analytics, base = A.shiftChecklistSource; A.shiftChecklistSource = () => [...base(), { date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Not Executed' }]; });
  r = await rate();
  ok('T08b Duplikat bertentangan → tidak terverifikasi (submission terakhir tidak dianggap otoritatif)', r.s[0].un === 1 && r.s[0].el === 9 && r.s[0].ex === 4);

  /* T09 agregasi berbobot */
  await fix({ opening: [{ outlet: 'CTR', n: 10, exec: 10 }, { outlet: 'SHT', n: 30, exec: 15 }] }); r = await rate(); d = await dom();
  ok('T09 All Outlet = 25/40 = 62,5% (bukan rata-rata 75%)', r.s[0].ex === 25 && r.s[0].el === 40 && r.s[0].r === 62.5 && d.items[0].val === '62,5%', d.items[0].val);

  /* T11 sebagian sumber */
  await fix({ opening: [{ outlet: 'CTR', n: 10, exec: 9 }], closing: [] }); d = await dom();
  ok('T11 Opening terverifikasi tampil 90%, Closing tanpa data N/A', d.items[0].val === '90%' && d.items[1].val === 'N/A');
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '04-diagram03-synthetic-partial-source.png') });

  /* T12 filter tanggal, T13 outlet & RBAC */
  await fix({ opening: [{ outlet: 'CTR', n: 20, exec: 10 }, { outlet: 'SHT', n: 20, exec: 20 }], closing: [{ outlet: 'CTR', n: 20, exec: 20 }, { outlet: 'SHT', n: 20, exec: 5 }] });
  await setP('2026-10-01', '2026-10-05', 'all'); r = await rate();
  ok('T12 Filter tanggal 01–05 Okt: Opening 10/10 = 100%, Closing 10/10 = 100%', r.s[0].el === 10 && r.s[0].r === 100 && r.s[1].el === 10 && r.s[1].r === 100);
  await setP('2026-10-11', '2026-10-20', 'all'); r = await rate();
  ok('T12b Filter 11–20 Okt: Opening 10/20 = 50%, Closing 10/20 = 50%', r.s[0].ex === 10 && r.s[0].el === 20 && r.s[1].ex === 10 && r.s[1].el === 20);
  await setP('2026-10-01', '2026-10-31', 'CTR'); r = await rate();
  ok('T13 Outlet Ubud Center: Opening 50%, Closing 100%', r.s[0].r === 50 && r.s[1].r === 100);
  await setP('2026-10-01', '2026-10-31', 'SHT'); r = await rate();
  ok('T13b Outlet Shanti: Opening 100%, Closing 25%', r.s[0].r === 100 && r.s[1].r === 25);
  await setP('2026-10-01', '2026-10-31', 'all'); r = await rate();
  ok('T13c All Outlet: Opening 30/40 = 75%, Closing 25/40 = 62,5%', r.s[0].r === 75 && r.s[1].r === 62.5);
  await as('spv-SHT'); await go(); await fix({ opening: [{ outlet: 'CTR', n: 20, exec: 10 }, { outlet: 'SHT', n: 20, exec: 20 }], closing: [{ outlet: 'CTR', n: 20, exec: 20 }, { outlet: 'SHT', n: 20, exec: 5 }] }); r = await rate();
  ok('T13d RBAC: Supervisor Shanti hanya menghitung outlet Shanti (data outlet lain tidak terpapar)', r.s[0].el === 20 && r.s[0].r === 100 && r.s[1].r === 25);
  await as('mgr-eni'); await go(); await ev(() => { OPX.state.outletId = 'all'; OPX.render(); });

  /* T15 responsif */
  await fix({ opening: O.map((o, i) => ({ outlet: o, n: 30, exec: [29, 29, 28, 28][i] })), closing: O.map((o, i) => ({ outlet: o, n: 30, exec: [26, 26, 25, 25][i] })) });
  for (const [w, h] of [[1024, 800], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
    const m = await ev(() => { const c = document.querySelector('#opx-root .an-dd-card'), cr = c.getBoundingClientRect(), it = [...c.querySelectorAll('.an-dd-item')].map(f => f.getBoundingClientRect()); return { page: document.documentElement.scrollWidth <= innerWidth + 1, inside: it.every(b => b.left >= cr.left - 1 && b.right <= cr.right + 1), noOverlap: it[0].right <= it[1].left + 1, eq: Math.abs(it[0].width - it[1].width) < 1, minW: Math.min(...[...c.querySelectorAll('.an-dd-svg')].map(s => s.getBoundingClientRect().width)) }; });
    ok(`T15 Responsif ${w}px: tanpa overflow halaman, kedua donut di dalam kartu, tidak bertumpuk, ukuran sama`, m.page && m.inside && m.noOverlap && m.eq && m.minW >= 100, JSON.stringify(m));
    if (SHOTS && w === 390) await (await card()).screenshot({ path: path.join(SHOTS, '05-diagram03-synthetic-mobile.png') });
  }
  await p.setViewportSize({ width: 1440, height: 950 }); await go(); await ev(() => { OPX.state.outletId = 'all'; OPX.render(); });

  /* T16 NP-018 tetap */
  await fix({ opening: [{ outlet: 'CTR', n: 2, exec: 1, status: 'Pending' }], closing: [{ outlet: 'CTR', n: 2, exec: 2 }] });
  const t18 = await ev(() => { const t = OPX.analytics.model('grooming').table; return { cols: t.columns.map(c => c.header), rows: t.rows.map(r => [r.morning, r.afternoon, r.execution, r.provisional]), x: !!document.querySelector('#opx-root .an-shift5 [data-act="shift-xlsx"]'), csv: !!document.querySelector('#opx-root .an-shift5 [data-act="analytics-export"]'), frz: document.querySelectorAll('#opx-root .an-shift5 tbody tr:first-child .an-dfrz').length, bar: !!document.querySelector('#opx-root .an-shift5 .an-exec-bar'), total: /grand total/i.test(document.querySelector('#opx-root .an-shift5').innerText) }; });
  ok('T16 NP-018: 5 kolom, Morning/Afternoon, bobot 50%, progress bar, freeze, Excel, CSV, tanpa Grand Total (tidak memakai aturan eligibility Diagram 03)', same(t18.cols, ['DATE', 'OUTLET', 'MORNING SHIFT', 'AFTERNOON SHIFT', 'EXECUTION (%)']) && same(t18.rows, [['Executed', 'Executed', 100, false], ['Pending', 'Executed', 50, true]]) && t18.x && t18.csv && t18.frz === 2 && t18.bar && !t18.total, JSON.stringify(t18.rows));

  /* T17 regresi */
  await fix(null);
  const cur = await ev(() => { const m = OPX.analytics.model('grooming'); return { cards: m.cards.map(c => c.key), charts: m.charts.map(c => c.id) }; });
  ok('T17 Scorecard (4) & Diagram 01 grooming tetap; Diagram 03 diganti (Diagram 02 = NP-020)', same(cur, { cards: ['checked', 'not-executed', 'compliance', 'coverage'], charts: ['shift-execution-trend', 'shift-execution-outlet', 'shift-execution-rate'] /* NP-021: Diagram 01 diganti */ /* NP-020: Diagram 02 diganti, diuji di op-shift-execution-outlet */ }));
  const noDel = await ev(() => OPX.analytics.ensure().records.filter(r => r.group === 'grooming').length);
  ok('T17 Record grooming tidak dihapus', noDel > 0, noDel + ' record');
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage(); await q.goto(url + 'portal.html#op-dashboard');
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; for (const [f, t] of [['2026-10-01', '2026-10-31'], ['2026-01-01', '2026-10-31']]) { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t;
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); o[acc + '/' + f + '/' + d.id] = d.id === 'grooming' ? { cards: m.cards, charts: [m.charts[2]] /* NP-021: Diagram 01 diuji di op-shift-execution-trend; NP-020: Diagram 02 diuji di op-shift-execution-outlet */, table: m.table, sourceCount: m.sourceCount, verifiedCount: m.verifiedCount } : { cards: m.cards, charts: m.charts, table: m.table, tables: m.tables, sourceCount: m.sourceCount }; }); } } return JSON.stringify(o); });
      await q.goto(url + 'portal.html#op-analytics-grooming'); await q.waitForTimeout(400);
      const dm = await q.evaluate(() => ({ kpi: (document.querySelector('#opx-root .an-kpis, #opx-root .an-kpi-grid') || {}).innerText || '', d12: [...document.querySelectorAll('#opx-root .an-chart-card')].filter((c, i) => i === 2) /* NP-020/021 */.map(c => c.innerText), table: document.querySelector('#opx-root .an-shift5').innerText }));
      await q.close(); return { m: JSON.parse(r), dm }; };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b.m).filter(k => !same(a.m[k], b.m[k]));
    ok('T17 Regresi vs main: scorecard, Diagram 01/02, tabel NP-018 D13 & seluruh dashboard lain identik (2 akun, 2 periode)', diff.length === 0, diff.join(','));
    ok('T17 Regresi vs main: tampilan scorecard, Diagram 01/02 & tabel NP-018 identik', same(a.dm, b.dm));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  ok('T18 Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-shift-execution-rate-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
