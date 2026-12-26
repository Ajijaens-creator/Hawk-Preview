/* HAWK Operational · NP-HAWK-OP-DASHBOARD-021 v1.0 · D13 Diagram 01 SHIFT CHECKLIST EXECUTION TREND BY OUTLET (multi-series line per outlet).
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-shift-execution-trend.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ untuk regresi Diagram 02/03, scorecard, tabel NP-018 & dashboard lain.
   Sumber checklist resmi BELUM ADA → semua titik N/A di aplikasi. Perhitungan diuji dengan FIXTURE SINTETIS yang hanya dipasang di browser
   uji (bukan data operasional, bukan grooming). "Sekarang" di-set lewat A.shiftNow. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + String(info).replace(/\s*\n\s*/g, ' ') : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const r2 = v => v === null ? null : Math.round(v * 100) / 100;
/* recs: daftar record mentah sintetis {date, outlet, shift, status, deadline?, ...} */
function install(recs, now) {
  const A = OPX.analytics; A.shiftNow = () => Date.parse(now);
  A.shiftChecklistSource = recs === null ? () => null : () => recs.map(r => ({ synthetic: true, ...r }));
}
const day = (from, i) => new Date(Date.parse(from + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10);
/* Bangun record per outlet: tiap hari ada morning + afternoon; `exec` per interval = jumlah slot Executed, sisanya Not Executed (dari akhir). */
function build(from, lens, spec) {
  const r = [];
  for (const [outlet, ivs] of Object.entries(spec)) { let d = 0;
    ivs.forEach((ex, k) => { const slots = []; for (let i = 0; i < lens[k]; i++) for (const sh of ['morning', 'afternoon']) slots.push([day(from, d + i), sh]);
      slots.forEach(([date, shift], s) => r.push({ date, outlet, shift, status: s < ex ? 'Executed' : 'Not Executed' })); d += lens[k]; }); }
  return r;
}
const NOV = build('2026-11-01', [7, 7, 7, 7, 2], { CTR: [13, 14, 13, 14, 4], SHT: [12, 13, 12, 13, 4], TRL: [10, 11, 12, 12, 3], BSM: [12, 13, 14, 13, 4] });
const EXPECT = { CTR: [92.86, 100, 92.86, 100, 100], SHT: [85.71, 92.86, 85.71, 92.86, 100], TRL: [71.43, 78.57, 85.71, 85.71, 75], BSM: [85.71, 92.86, 100, 92.86, 100] };
/* Fixture NP-020 (Okt 1–30, opening/closing terpisah) untuk rekonsiliasi dengan Diagram 02/03 */
function std() { const r = [], op = { CTR: 29, SHT: 29, TRL: 27, BSM: 29 }, cl = { CTR: 29, SHT: 25, TRL: 21, BSM: 27 };
  for (const o of Object.keys(op)) for (let i = 0; i < 30; i++) { r.push({ date: day('2026-10-01', i), outlet: o, shift: 'morning', status: i < op[o] ? 'Executed' : 'Not Executed' }); r.push({ date: day('2026-10-01', i), outlet: o, shift: 'afternoon', status: i < cl[o] ? 'Executed' : 'Not Executed' }); }
  return r; }
const LATE = '2027-07-01T00:00:00+08:00';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-grooming'); await p.waitForTimeout(300); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; if (o) OPX.state.outletId = o; OPX.render(); }, [f, t, o]); await p.waitForTimeout(120); };
  const fix = async (recs, now = LATE) => { await p.evaluate(`(${install.toString()})(${JSON.stringify(recs)}, ${JSON.stringify(now)})`); await ev(() => OPX.render()); await p.waitForTimeout(120); };
  const model = () => ev(() => { const m = OPX.analytics.model('grooming'), c = m.charts[0], t = c.shiftTrend; return { id: c.id, title: c.title, state: t.state, mode: t.mode, days: t.days,
    iv: t.intervals.map(i => [i.from, i.to, i.short, i.long]), o: t.outlets.map(o => ({ id: o.id, color: o.color, v: o.values, p: o.points.map(q => [q.executed, q.eligible, q.reason]) })),
    d2: m.charts[1].outletExec.outlets.map(o => [o.id, o.executed, o.notExecuted]), d3: m.charts[2].dualDonut.shifts.map(s => [s.executed, s.eligible, s.rate]) }; });
  const dom = () => ev(() => { const c = document.querySelector('#opx-root .an-st-card'); if (!c) return null; const svg = c.querySelector('svg.an-st-plot'), sb = svg.getBoundingClientRect();
    return { idx: c.querySelector('.an-widget-index').textContent, title: c.querySelector('h3').textContent, legend: [...c.querySelectorAll('.an-st-legend .an-legend-item')].map(l => [l.dataset.outlet, l.textContent.trim(), l.querySelector('svg :first-child').getAttribute('fill')]),
      series: [...c.querySelectorAll('.an-st-series')].map(g => ({ o: g.dataset.outlet, lines: [...g.querySelectorAll('.an-st-line')].map(l => [l.getAttribute('stroke'), l.getAttribute('points').split(' ').length]), pts: [...g.querySelectorAll('.an-st-point')].map(q => ({ fill: q.getAttribute('fill'), i: q.dataset.interval, v: +q.dataset.value, tip: q.querySelector('title').textContent, inside: (() => { const b = q.getBoundingClientRect(); return b.top >= sb.top - 1 && b.bottom <= sb.bottom + 1; })() })) })),
      ticks: [...c.querySelectorAll('.an-axis-label')].map(t => t.textContent), xt: [...c.querySelectorAll('.an-st-tick')].map(t => t.textContent), na: !!c.querySelector('.an-st-na'),
      extra: !!c.querySelector('.an-insight-slot,.an-chart-meta,.an-trend-summary,.an-trend-target,.an-trend-modes,progress,.an-trend-label'), text: c.innerText, acts: [...c.querySelectorAll('.an-chart-head [data-act]')].map(b => b.dataset.act),
      buttons: c.querySelectorAll('button').length, mode: svg.dataset.mode }; });
  const card = () => p.$('#opx-root .an-st-card');
  const openDetail = async () => { await p.click('#opx-root .an-st-card .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(200);
    return ev(() => { const mm = document.querySelector('.modal'); const t = mm ? { title: mm.querySelector('h2').textContent, head: [...mm.querySelectorAll('thead th')].map(x => x.textContent), rows: [...mm.querySelectorAll('tbody tr')].map(r => [...r.children].map(td => td.textContent.trim())), text: mm.innerText } : null; OPX.closeModal && OPX.closeModal(); return t; }); };

  await p.goto(BASE + 'portal.html#op-dashboard'); await as('mgr-eni');
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.save && OPX.save(); });
  await go();

  let m = await model(), d = await dom();
  ok('T24 Sumber belum tersedia → semua titik N/A, tanpa garis/angka rekaan dan tanpa grooming', m.state === 'unavailable' && m.o.every(o => o.v.every(v => v === null) && o.p.every(q => q[2] === 'source')) && d.series.every(s => !s.lines.length && !s.pts.length) && d.na);
  ok('AC Judul "SHIFT CHECKLIST EXECUTION TREND BY OUTLET" di posisi Diagram 01 (Daily grooming compliance trend diganti)', d.idx === 'DIAGRAM 01' && d.title === 'SHIFT CHECKLIST EXECUTION TREND BY OUTLET' && m.id === 'shift-execution-trend' && !/Daily grooming compliance trend/i.test(await ev(() => document.querySelector('#opx-root').innerText)));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '01-diagram01-source-unavailable.png') });

  await setP('2026-11-01', '2026-11-30', 'all'); await fix(NOV); m = await model(); d = await dom();
  ok('T06/05.14 30 hari → mingguan; minggu Minggu–Sabtu terpotong ke rentang: 1–7, 8–14, 15–21, 22–28, 29–30 Nov', m.mode === 'weekly' && same(m.iv.map(i => [i[0], i[1]]), [['2026-11-01', '2026-11-07'], ['2026-11-08', '2026-11-14'], ['2026-11-15', '2026-11-21'], ['2026-11-22', '2026-11-28'], ['2026-11-29', '2026-11-30']]), JSON.stringify(m.iv));
  ok('T05.14 Fixture NP: nilai per outlet & interval sesuai tabel (92,86 / 100 / 85,71 / 71,43 / 75 …)', Object.entries(EXPECT).every(([o, e]) => same(m.o.find(x => x.id === o).v.map(r2), e)), JSON.stringify(m.o.map(o => o.v.map(r2))));
  ok('T11/T13/T14 13/14 = 92,86%; 14/14 = 100%; titik tidak kumulatif (interval 2 = 100%, bukan 27/28)', r2(m.o[0].v[0]) === 92.86 && m.o[0].v[1] === 100 && same(m.o[0].p[1].slice(0, 2), [14, 14]));
  ok('T26 Rekonsiliasi Diagram 02: Σ interval per outlet = 58/60, 54/60, 48/60, 56/60', same(m.o.map(o => [o.id, o.p.reduce((a, q) => a + q[0], 0), o.p.reduce((a, q) => a + q[1] - q[0], 0)]), m.d2) && same(m.d2, [['CTR', 58, 2], ['SHT', 54, 6], ['TRL', 48, 12], ['BSM', 56, 4]]), JSON.stringify(m.d2));
  ok('T27 Rekonsiliasi Diagram 03: Σ Executed D01 = Opening + Closing; Σ Eligible = 240', m.o.reduce((a, o) => a + o.p.reduce((b, q) => b + q[0], 0), 0) === m.d3[0][0] + m.d3[1][0] && m.o.reduce((a, o) => a + o.p.reduce((b, q) => b + q[1], 0), 0) === 240 && m.d3[0][1] + m.d3[1][1] === 240);
  ok('T01 All Outlet: 4 garis independen + 4 legenda, tanpa garis rata-rata gabungan', d.series.length === 4 && same(d.legend.map(l => l[1]), ['Ubud Center', 'Shanti', 'Triloka', 'Bisma']) && d.series.every(s => s.lines.length === 1 && s.lines[0][1] === 5 && s.pts.length === 5) && !/all outlet|average|rata/i.test(d.text));
  ok('T29/05.3 Warna outlet NV-021: Ubud #105630, Shanti #DFA34B, Triloka #437CB5, Bisma #9165B5; legenda, garis & marker sama', same(d.legend.map(l => l[2]), ['#105630', '#DFA34B', '#437CB5', '#9165B5']) && d.series.every((s, i) => s.lines[0][0] === d.legend[i][2] && s.pts.every(q => q.fill === d.legend[i][2])));
  ok('T32 Sumbu Y tetap 0–100%; titik 100% tidak terpotong', same(d.ticks.slice(0, 5), ['0%', '25%', '50%', '75%', '100%']) && d.series.every(s => s.pts.every(q => q.inside)));
  ok('T32 Tanpa garis target, Insight, ringkasan, label permanen, tombol interval atau filter tambahan; header hanya Detail', !d.extra && same(d.acts, ['analytics-detail']) && d.buttons === 2 && !/target|gap|insight|harian|mingguan|bulanan|daily|weekly|monthly/i.test(d.text), d.text.replace(/\s+/g, ' '));
  ok('T31 Tooltip: interval + outlet + persentase aktual (tanpa target/GAP)', d.series[0].pts[2].tip === '15–21 November 2026\nUbud Center: 92,86%\nShanti: 85,71%\nTriloka: 85,71%\nBisma: 100%', d.series[0].pts[2].tip);
  ok('T28 Label sumbu X interval mingguan', same(d.xt, ['1–7 Nov', '8–14 Nov', '15–21 Nov', '22–28 Nov', '29–30 Nov']), d.xt.join(','));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '02-diagram01-synthetic-np-fixture-weekly.png') });
  let det = await openDetail();
  ok('T Detail: konteks Shift Checklist Execution Trend by Outlet (interval × outlet, hitungan asli), bukan grooming', det && det.title === 'SHIFT CHECKLIST EXECUTION TREND BY OUTLET' && same(det.head, ['Interval', 'Ubud Center', 'Shanti', 'Triloka', 'Bisma']) && det.rows[0][1] === '92,86% (13/14)' && det.rows.length === 5 && !/grooming|kepatuhan/i.test(det.text), JSON.stringify(det && det.rows[0]));

  /* interval otomatis & batas */
  const modeOf = async (f, t) => { await setP(f, t); const x = await model(); return [x.mode, x.days, x.iv.length]; };
  ok('T03 1 hari → harian, 1 titik per outlet, tanpa koordinat invalid', same(await modeOf('2026-11-05', '2026-11-05'), ['daily', 1, 1]) && (await dom()).series.every(s => s.pts.length === 1 && s.lines.length === 0 && s.pts.every(q => q.inside)));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '03-diagram01-synthetic-one-day.png') });
  ok('T04 7 hari → harian (7 titik)', same(await modeOf('2026-11-01', '2026-11-07'), ['daily', 7, 7]));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '04-diagram01-synthetic-daily.png') });
  ok('T05 8 hari → mingguan', (await modeOf('2026-11-01', '2026-11-08'))[0] === 'weekly');
  ok('T06 31 hari → mingguan', same((await modeOf('2027-01-01', '2027-01-31')).slice(0, 2), ['weekly', 31]));
  ok('T07 32 hari → bulanan', same((await modeOf('2027-01-01', '2027-02-01')).slice(0, 2), ['monthly', 32]));
  await setP('2026-11-04', '2026-11-20'); m = await model();
  ok('T08 Minggu parsial: hanya tanggal dalam rentang (4–7, 8–14, 15–20 Nov)', same(m.iv.map(i => [i[0], i[1]]), [['2026-11-04', '2026-11-07'], ['2026-11-08', '2026-11-14'], ['2026-11-15', '2026-11-20']]) && same(m.o[0].p.map(q => q[1]), [8, 14, 12]), JSON.stringify(m.iv));
  await fix(build('2027-01-15', [17, 28, 10], { CTR: [30, 56, 15] })); await setP('2027-01-15', '2027-03-10'); m = await model();
  ok('T09 Bulan parsial 15 Jan–10 Mar: Jan 15–31, Feb penuh, Mar 1–10; 30/34, 56/56, 15/20', m.mode === 'monthly' && same(m.iv.map(i => [i[0], i[1]]), [['2027-01-15', '2027-01-31'], ['2027-02-01', '2027-02-28'], ['2027-03-01', '2027-03-10']]) && same(m.o[0].p.map(q => [q[0], q[1]]), [[30, 34], [56, 56], [15, 20]]), JSON.stringify(m.o[0].p));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '05-diagram01-synthetic-monthly-partial.png') });
  await fix(build('2026-11-20', [11, 31, 9], { CTR: [20, 62, 9] })); await setP('2026-11-20', '2027-01-09'); m = await model(); d = await dom();
  ok('T10 Lintas tahun: Nov 26 → Des 26 → Jan 27 berurutan, label bertahun', same(m.iv.map(i => i[2]), ['Nov 26', 'Des 26', 'Jan 27']) && same(m.iv.map(i => i[3]), ['November 2026 (20–30)', 'Desember 2026', 'Januari 2027 (1–9)']) && same(m.o[0].p.map(q => [q[0], q[1]]), [[20, 22], [62, 62], [9, 18]]), JSON.stringify(m.iv));

  /* kalkulasi */
  await setP('2026-10-01', '2026-10-02', 'all');
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed' }, { date: '2026-10-01', outlet: 'CTR', shift: 'afternoon', status: 'In Progress', deadline: '2026-10-01T22:00:00+08:00' },
    { date: '2026-10-02', outlet: 'CTR', shift: 'morning', status: 'Executed' }, { date: '2026-10-02', outlet: 'CTR', shift: 'afternoon', status: 'Not Executed' }], '2026-10-01T12:00:00+08:00');
  m = await model();
  ok('T17 Closing belum jatuh tempo dikecualikan: hari 1 = 1/1 = 100%', same(m.o[0].p[0].slice(0, 2), [1, 1]) && m.o[0].v[0] === 100);
  ok('T18 Closing lewat deadline / Not Executed: hari 2 = 1/2 = 50%', same(m.o[0].p[1].slice(0, 2), [1, 2]) && m.o[0].v[1] === 50);
  const t18 = await ev(() => OPX.analytics.model('grooming').table.rows.filter(r => r.outlet === 'Ubud Center' || r.outletId === 'CTR').map(r => [r.morning, r.afternoon, r.execution, r.provisional]));
  ok('T17 Tabel NP-018 tetap: bobot 50% & status sementara tidak berubah', same(t18, [['Executed', 'In Progress', 50, true], ['Executed', 'Not Executed', 50, false]]), JSON.stringify(t18));
  await setP('2026-10-01', '2026-10-08'); m = await model();
  ok('T12 Agregasi berbobot: (1+1)/(1+2) = 66,67%, bukan 75%', m.mode === 'weekly' && same(m.o[0].p[0].slice(0, 2), [2, 3]) && r2(m.o[0].v[0]) === 66.67, JSON.stringify(m.o[0].p));
  await setP('2026-10-01', '2026-10-01');
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', deadline: '2026-10-01T11:00:00+08:00' }, { date: '2026-10-01', outlet: 'CTR', shift: 'afternoon', status: 'Executed', deadline: '2026-10-01T22:00:00+08:00' }], '2026-10-01T09:00:00+08:00'); m = await model();
  ok('T19 Selesai sebelum deadline tetap dihitung (2/2)', same(m.o[0].p[0].slice(0, 2), [2, 2]));
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed' }, { date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', submissionId: 'DUP' }, { date: '2026-10-01', outlet: 'CTR', shift: 'afternoon', status: 'Not Executed' }, { date: '2026-10-01', outlet: 'CTR', shift: 'afternoon', status: 'Not Executed', submissionId: 'DUP' }]); m = await model();
  ok('T20 Submission ganda dihitung sekali (1/2)', same(m.o[0].p[0].slice(0, 2), [1, 2]));
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', mandatoryComplete: false }, { date: '2026-10-01', outlet: 'CTR', shift: 'afternoon', status: 'Executed' }]); m = await model();
  ok('T21 Item wajib belum lengkap tidak dihitung Executed (1/1, bukan 2/2)', same(m.o[0].p[0].slice(0, 2), [1, 1]));
  await setP('2026-11-01', '2026-11-07');
  await fix(build('2026-11-01', [7], { CTR: [14], SHT: [0], TRL: [7] }).concat([{ date: '2026-11-01', outlet: 'BSM', shift: 'morning', status: 'Executed' }]));
  m = await model(); d = await dom();
  ok('T14/T15 Harian penuh 100% & nol 0% (eligible ada, tidak ada Executed)', m.o[0].v.every(v => v === 100) && m.o[1].v.every(v => v === 0));
  ok('T23 Cakupan tidak lengkap (Bisma hanya Opening 1 Nov) → N/A untuk outlet & interval itu; outlet lain tetap', m.o[3].p[0][2] === 'coverage' && m.o[3].v.every(v => v === null) && m.o[2].v.some(v => v !== null));
  ok('T16 Tanpa shift eligible → N/A, bukan 0%', m.o[3].p.slice(1).every(q => q[2] === 'none') && !d.series[3].pts.length);
  await fix(build('2026-11-01', [3], { CTR: [6] }).concat(build('2026-11-05', [3], { CTR: [3] }))); m = await model(); d = await dom();
  ok('T22 Titik hilang (4 Nov) → N/A, garis diputus (2 segmen), tidak diinterpolasi', m.o[0].v[3] === null && d.series[0].lines.length === 2 && d.series[0].pts.length === 6 && d.series[0].pts.find(q => q.i === '2026-11-06').tip.includes('Ubud Center: 50%'), JSON.stringify(d.series[0].lines));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '06-diagram01-synthetic-missing-point.png') });
  await fix(build('2026-11-01', [7], { CTR: [13] }).concat(build('2026-11-01', [5], { SHT: [8] }))); m = await model();
  ok('T25 Kewajiban berbeda per outlet: A 13/14 = 92,86%; B 8/10 = 80%', same(m.o[0].p.reduce((a, q) => [a[0] + (q[0] || 0), a[1] + (q[1] || 0)], [0, 0]), [13, 14]) && same(m.o[1].p.reduce((a, q) => [a[0] + (q[0] || 0), a[1] + (q[1] || 0)], [0, 0]), [8, 10]));
  await setP('2026-11-01', '2026-11-30'); m = await model();
  ok('T25b Mingguan dengan kewajiban berbeda: Ubud 13/14 = 92,86%, Shanti 8/10 = 80%', r2(m.o[0].v[0]) === 92.86 && m.o[1].v[0] === 80);

  /* rekonsiliasi fixture NP-020 */
  await setP('2026-10-01', '2026-10-31', 'all'); await fix(std()); m = await model();
  const sum = (k) => m.o.reduce((a, o) => a + o.p.reduce((b, q) => b + (q[k] || 0), 0), 0);
  ok('T26/T27 Fixture NP-020 (Okt): Σ D01 = 216 executed / 240 eligible; D02 per outlet cocok; D03 95% / 85%', sum(0) === 216 && sum(1) === 240 && same(m.o.map(o => [o.id, o.p.reduce((a, q) => a + (q[0] || 0), 0), o.p.reduce((a, q) => a + (q[1] || 0) - (q[0] || 0), 0)]), m.d2) && same(m.d3, [[114, 120, 95], [102, 120, 85]]), JSON.stringify([sum(0), sum(1), m.d2, m.d3]));

  /* filter outlet & RBAC */
  await setP('2026-11-01', '2026-11-30', 'all'); await fix(NOV);
  for (const [o, name, col] of [['CTR', 'Ubud Center', '#105630'], ['SHT', 'Shanti', '#DFA34B'], ['TRL', 'Triloka', '#437CB5'], ['BSM', 'Bisma', '#9165B5']]) {
    await setP('2026-11-01', '2026-11-30', o); d = await dom(); m = await model();
    ok(`T02/T29 Outlet ${name}: hanya garis & legenda ${name}, warna tetap ${col}`, d.series.length === 1 && d.series[0].o === o && same(d.legend, [[o, name, col]]) && same(m.o[0].v.map(r2), EXPECT[o]) && !d.series[0].pts.some(q => q.tip.split('\n').length !== 2));
  }
  await setP('2026-11-01', '2026-11-30', 'all');
  await as('spv-CTR'); await go(); await setP('2026-11-01', '2026-11-30'); await fix(NOV); m = await model(); d = await dom(); det = await openDetail();
  const payload = await ev(() => JSON.stringify(OPX.analytics.model('grooming').charts[0]));
  ok('T30 RBAC Supervisor Ubud: hanya Ubud di garis, legenda, tooltip, Detail & payload diagram', m.o.length === 1 && m.o[0].id === 'CTR' && d.series.length === 1 && d.series[0].pts.every(q => !/Shanti|Triloka|Bisma/.test(q.tip)) && !/Shanti|Triloka|Bisma/.test(det.text) && !/"SHT"|"TRL"|"BSM"|Shanti|Triloka|Bisma/.test(payload));
  await as('mgr-eni'); await go(); await ev(() => { OPX.state.outletId = 'all'; OPX.render(); }); await setP('2026-11-01', '2026-11-30', 'all'); await fix(NOV);

  /* rentang tanggal mengubah interval otomatis, warna tetap */
  const cols = [];
  for (const [f, t, md] of [['2026-11-01', '2026-11-05', 'daily'], ['2026-11-01', '2026-11-30', 'weekly'], ['2026-10-01', '2026-12-31', 'monthly']]) { await setP(f, t); d = await dom(); cols.push([d.mode, d.legend.map(l => l[2]).join()]); }
  ok('T28/T29 Ganti rentang: harian → mingguan → bulanan otomatis, warna outlet tetap', same(cols.map(c => c[0]), ['daily', 'weekly', 'monthly']) && new Set(cols.map(c => c[1])).size === 1, JSON.stringify(cols));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '07-diagram01-synthetic-monthly.png') });
  await setP('2026-11-01', '2026-11-30');

  for (const [w, h] of [[1024, 800], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
    const r = await ev(() => { const c = document.querySelector('#opx-root .an-st-card'), cb = c.getBoundingClientRect(), sv = c.querySelector('svg').getBoundingClientRect(), ls = [...c.querySelectorAll('.an-st-tick')].map(t => t.getBoundingClientRect()); return { page: document.documentElement.scrollWidth <= innerWidth + 1, inside: sv.left >= cb.left - 1 && sv.right <= cb.right + 1, noOverlap: ls.every((b, i) => i === 0 || ls[i - 1].right <= b.left + 1) }; });
    ok(`T33 Responsif ${w}px: tanpa overflow, diagram di dalam kartu, label interval tidak bertumpuk`, r.page && r.inside && r.noOverlap, JSON.stringify(r));
    if (SHOTS && w === 390) await (await card()).screenshot({ path: path.join(SHOTS, '08-diagram01-synthetic-mobile.png') });
  }
  await p.setViewportSize({ width: 1440, height: 950 }); await go(); await ev(() => { OPX.state.outletId = 'all'; OPX.render(); }); await setP('2026-10-01', '2026-10-31', 'all');

  /* regresi */
  await fix(std());
  const reg = await ev(() => { const m = OPX.analytics.model('grooming'), t = m.table; const c2 = document.querySelector('#opx-root .an-oe-card'), c3 = document.querySelector('#opx-root .an-dd-card');
    return { cols: t.columns.map(c => c.header), x: !!document.querySelector('#opx-root .an-shift5 [data-act="shift-xlsx"]'), csv: !!document.querySelector('#opx-root .an-shift5 [data-act="analytics-export"]'),
      d2: { title: c2.querySelector('h3').textContent, idx: c2.querySelector('.an-widget-index').textContent, bars: c2.querySelectorAll('.an-oe-bar').length, insight: !!c2.querySelector('.an-insight-slot') },
      d3: { title: c3.querySelector('h3').textContent, idx: c3.querySelector('.an-widget-index').textContent, items: [...c3.querySelectorAll('.an-dd-item figcaption')].map(f => f.textContent) },
      cards: m.cards.map(c => c.key), charts: m.charts.map(c => c.id), insights: document.querySelectorAll('#opx-root .an-insight-slot').length }; });
  ok('T34 NP-018 tetap: 5 kolom, Excel & CSV', same(reg.cols, ['DATE', 'OUTLET', 'MORNING SHIFT', 'AFTERNOON SHIFT', 'EXECUTION (%)']) && reg.x && reg.csv);
  ok('T36 Diagram 02 tetap (grouped bar NP-020, 8 batang, tanpa Insight)', reg.d2.idx === 'DIAGRAM 02' && reg.d2.title === 'SHIFT CHECKLIST EXECUTION BY OUTLET' && reg.d2.bars === 8 && !reg.d2.insight);
  ok('T35 Diagram 03 tetap (dual donut Opening/Closing)', reg.d3.idx === 'DIAGRAM 03' && reg.d3.title === 'SHIFT CHECKLIST EXECUTION RATE' && same(reg.d3.items, ['Opening Shift', 'Closing Shift']));
  ok('T37 Scorecard tetap (4 kartu); urutan diagram D01 baru, D02, D03; tidak ada Insight tersisa di D13', same(reg.cards, ['checked', 'not-executed', 'compliance', 'coverage']) && same(reg.charts, ['shift-execution-trend', 'shift-execution-outlet', 'shift-execution-rate']) && reg.insights === 0);
  const otherIns = await ev(async () => { location.hash = '#op-analytics-revenue'; await new Promise(r => setTimeout(r, 400)); return document.querySelectorAll('#opx-root .an-insight-slot').length; });
  ok('T37 Insight dashboard lain tetap ada (Revenue)', otherIns > 0, otherIns + ' insight');
  await go();
  const noDel = await ev(() => OPX.analytics.ensure().records.filter(r => r.group === 'grooming').length);
  ok('T37 Record grooming tidak dihapus', noDel > 0, noDel + ' record');
  await fix(null);
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage(); await q.goto(url + 'portal.html#op-dashboard');
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; for (const [f, t] of [['2026-10-01', '2026-10-31'], ['2026-01-01', '2026-10-31']]) { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t;
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); o[acc + '/' + f + '/' + d.id] = d.id === 'grooming' ? { cards: m.cards, charts: m.charts.slice(1), table: m.table, sourceCount: m.sourceCount, verifiedCount: m.verifiedCount } : { cards: m.cards, charts: m.charts, table: m.table, tables: m.tables, sourceCount: m.sourceCount }; }); } } return JSON.stringify(o); });
      await q.goto(url + 'portal.html#op-analytics-grooming'); await q.waitForTimeout(400);
      const dm = await q.evaluate(() => ({ kpi: (document.querySelector('#opx-root .an-kpis, #opx-root .an-kpi-grid') || {}).innerText || '', d23: [...document.querySelectorAll('#opx-root .an-chart-card')].slice(1).map(c => c.outerHTML), table: document.querySelector('#opx-root .an-shift5').innerText }));
      await q.close(); return { m: JSON.parse(r), dm }; };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b.m).filter(k => !same(a.m[k], b.m[k]));
    ok('T37 Regresi vs main: scorecard, Diagram 02 & 03, tabel NP-018 & seluruh dashboard lain identik (2 akun, 2 periode)', diff.length === 0, diff.join(','));
    ok('T35/T36 Regresi vs main: HTML Diagram 02 & 03, scorecard & tabel NP-018 identik', same(a.dm, b.dm));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  ok('T38 Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-shift-execution-trend-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
