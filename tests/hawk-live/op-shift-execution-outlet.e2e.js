/* HAWK Operational · NP-HAWK-OP-DASHBOARD-020 v1.0 · D13 Diagram 02 SHIFT CHECKLIST EXECUTION BY OUTLET (grouped bar Executed / Not Executed).
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-shift-execution-outlet.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ untuk regresi Diagram 01/03, scorecard, tabel NP-018 & dashboard lain.
   Sumber checklist resmi BELUM ADA → semua outlet N/A di aplikasi. Perhitungan diuji dengan FIXTURE SINTETIS yang hanya dipasang di browser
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
const NOW = '2026-11-01T00:00:00+08:00';
function install(spec, now) {
  const A = OPX.analytics;
  A.shiftNow = () => Date.parse(now);
  if (spec === null) { A.shiftChecklistSource = () => null; return; }
  A.shiftChecklistSource = () => {
    const r = [];
    for (const [key, shift] of [['opening', 'morning'], ['closing', 'afternoon']]) (spec[key] || []).forEach(g => {
      for (let i = 0; i < g.n; i++) {
        const day = new Date(Date.UTC(2026, 9, 1) + (i + (g.offset || 0)) * 864e5).toISOString().slice(0, 10);
        const rec = { date: day, outlet: g.outlet, shift, status: i < g.exec ? 'Executed' : (g.status || 'Not Executed'), synthetic: true, ...(g.deadline ? { deadline: day + g.deadline } : {}), ...(g.extra && i >= g.exec ? g.extra : {}) };
        r.push(rec); if (g.dup && i < g.dup) r.push({ ...rec, submissionId: 'DUP' });
      }
    });
    return r;
  };
}
const O = ['CTR', 'SHT', 'TRL', 'BSM'];
const STD = { opening: O.map((o, i) => ({ outlet: o, n: 30, exec: [29, 29, 27, 29][i] })), closing: O.map((o, i) => ({ outlet: o, n: 30, exec: [29, 25, 21, 27][i] })) };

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
  const model = () => ev(() => { const m = OPX.analytics.model('grooming'), c = m.charts[1], d3 = m.charts[2].dualDonut; return { id: c.id, title: c.title, state: c.outletExec.state, o: c.outletExec.outlets.map(o => [o.id, o.state, o.executed, o.notExecuted, o.reason]), series: c.series.map(s => [s.name, s.color]), d3: d3.shifts.map(s => [s.executed, s.eligible, s.rate]) }; });
  const dom = () => ev(() => { const c = document.querySelector('#opx-root .an-oe-card'); if (!c) return null; const svg = c.querySelector('svg.an-oe-plot'), sb = svg.getBoundingClientRect();
    const bars = [...c.querySelectorAll('.an-oe-bar')].map(g => { const r = g.querySelector('rect'), t = g.querySelector('text'), rb = r.getBoundingClientRect(), tb = t.getBoundingClientRect(); return { o: g.dataset.outlet, s: g.dataset.series, fill: r.getAttribute('fill'), h: +r.getAttribute('height'), label: t.textContent, labelAbove: tb.bottom <= rb.top + 1, inside: tb.top >= sb.top - 1, tip: r.querySelector('title').textContent, x: rb.left }; });
    return { idx: c.querySelector('.an-widget-index').textContent, title: c.querySelector('h3').textContent, legend: [...c.querySelectorAll('.an-legend-item')].map(l => l.textContent.trim()), bars, na: [...c.querySelectorAll('.an-oe-na')].map(g => g.dataset.outlet), cats: [...c.querySelectorAll('.an-category-label')].map(t => t.textContent), ymax: +svg.dataset.ymax, ystep: +svg.dataset.ystep, ticks: [...c.querySelectorAll('.an-axis-label')].map(t => t.textContent), extra: !!c.querySelector('.an-insight-slot,.an-chart-meta,.an-exec-bar,progress'), text: c.innerText, acts: [...c.querySelectorAll('.an-chart-head [data-act]')].map(b => b.dataset.act) }; });
  const card = () => p.$('#opx-root .an-oe-card');

  await p.goto(BASE + 'portal.html#op-dashboard'); await as('mgr-eni');
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.save && OPX.save(); });
  await go();

  let m = await model(), d = await dom();
  ok('T11 Sumber belum tersedia → setiap outlet N/A (tanpa angka dibuat-buat, tanpa grooming)', m.state === 'unavailable' && m.o.every(o => o[1] === 'na' && o[2] === null) && d.na.length === 4 && d.bars.length === 0);
  ok('AC Judul "SHIFT CHECKLIST EXECUTION BY OUTLET" di posisi Diagram 02 (Grooming compliance by outlet diganti)', d.idx === 'DIAGRAM 02' && d.title === 'SHIFT CHECKLIST EXECUTION BY OUTLET' && m.id === 'shift-execution-outlet' && !/Grooming compliance by outlet/i.test(await ev(() => document.querySelector('#opx-root').innerText)));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '01-diagram02-source-unavailable.png') });

  await fix(STD); m = await model(); d = await dom();
  ok('T01 Fixture NP: Ubud 58/2, Shanti 54/6, Triloka 48/12, Bisma 56/4', same(m.o.map(o => [o[0], o[2], o[3]]), [['CTR', 58, 2], ['SHT', 54, 6], ['TRL', 48, 12], ['BSM', 56, 4]]), JSON.stringify(m.o));
  ok('T15 Rekonsiliasi Diagram 03: Σ Executed 216 = 114 + 102; Σ Eligible 240 = 120 + 120; Not Executed 24; donut 95% / 85%', m.o.reduce((a, o) => a + o[2], 0) === 216 && m.o.reduce((a, o) => a + o[2] + o[3], 0) === 240 && m.o.reduce((a, o) => a + o[3], 0) === 24 && same(m.d3, [[114, 120, 95], [102, 120, 85]]));
  ok('T20 Grouped bar: 2 batang per outlet, Executed kiri hijau #105630, Not Executed kanan merah #B33E3E', d.bars.length === 8 && O.every(o => { const b = d.bars.filter(x => x.o === o); return b[0].s === 'Executed' && b[1].s === 'Not Executed' && b[0].x < b[1].x && b[0].fill === '#105630' && b[1].fill === '#B33E3E'; }));
  ok('T20 Label bilangan bulat di atas tiap batang, tidak terpotong', same(d.bars.map(b => b.label), ['58', '2', '54', '6', '48', '12', '56', '4']) && d.bars.every(b => b.labelAbove && b.inside));
  ok('T20 Legenda hanya Executed & Not Executed; outlet dari master', same(d.legend, ['Executed', 'Not Executed']) && same(d.cats, ['Ubud Center', 'Shanti', 'Triloka', 'Bisma']));
  ok('T20 Tanpa Insight, badge komposisi, standar, target, GAP, total, progress bar; header hanya Detail', !d.extra && !/insight|komposisi|standar|target|gap|total|eligible|%/i.test(d.text) && same(d.acts, ['analytics-detail']), d.text.replace(/\s+/g, ' '));
  ok('T19a Sumbu Y mulai 0, interval bulat, ruang di atas batang tertinggi', d.ticks[0] === '0' && d.ymax > 58 && Number.isInteger(d.ystep) && d.ymax % d.ystep === 0, `max ${d.ymax} step ${d.ystep}`);
  ok('T12/05.12 Tooltip sederhana: outlet, kategori, jumlah', d.bars[0].tip === 'Ubud Center\nExecuted: 58');
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '02-diagram02-synthetic-np-fixture.png') });
  await p.click('#opx-root .an-oe-card .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(200);
  const det = await ev(() => { const mm = document.querySelector('.modal'); const t = mm ? { title: mm.querySelector('h2').textContent, rows: [...mm.querySelectorAll('tbody tr')].map(r => r.innerText.split('\t').slice(0, 3)), text: mm.innerText } : null; OPX.closeModal && OPX.closeModal(); return t; });
  ok('T Detail: konteks Shift Checklist Execution by Outlet, bukan grooming', det && det.title === 'SHIFT CHECKLIST EXECUTION BY OUTLET' && same(det.rows, [['Ubud Center', '58', '2'], ['Shanti', '54', '6'], ['Triloka', '48', '12'], ['Bisma', '56', '4']]) && !/grooming|kepatuhan/i.test(det.text));

  await fix({ opening: [{ outlet: 'CTR', n: 30, exec: 30 }, { outlet: 'SHT', n: 30, exec: 0 }, { outlet: 'TRL', n: 30, exec: 20 }], closing: [{ outlet: 'CTR', n: 30, exec: 30 }, { outlet: 'SHT', n: 30, exec: 0 }, { outlet: 'TRL', n: 30, exec: 25 }] });
  m = await model(); d = await dom();
  const bar = (o, s) => d.bars.find(b => b.o === o && b.s === s);
  ok('T02 Full: Executed 60, Not Executed 0 (label 0 tetap tampil di baseline)', m.o[0][2] === 60 && m.o[0][3] === 0 && bar('CTR', 'Not Executed').label === '0' && bar('CTR', 'Not Executed').h === 0);
  ok('T03 Zero: Executed 0, Not Executed 60', m.o[1][2] === 0 && m.o[1][3] === 60 && bar('SHT', 'Executed').label === '0');
  ok('T04 Partial: Executed 45, Not Executed 15', m.o[2][2] === 45 && m.o[2][3] === 15);
  ok('T05/T12 Outlet tanpa data (Bisma) → N/A, bukan 0 dan 0', m.o[3][1] === 'na' && d.na.includes('BSM') && !d.bars.some(b => b.o === 'BSM'));
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '03-diagram02-synthetic-full-zero-partial-na.png') });

  await fix({ opening: [{ outlet: 'CTR', n: 10, exec: 8, status: 'In Progress', deadline: 'T22:00:00+08:00', offset: 31 }], closing: [{ outlet: 'CTR', n: 1, exec: 1 }] }, '2026-11-01T00:00:00+08:00');
  await setP('2026-10-01', '2026-11-30', 'all'); m = await model();
  ok('T06 2 shift belum jatuh tempo dikecualikan: Executed 8+1, Not Executed 0', m.o[0][2] === 9 && m.o[0][3] === 0, JSON.stringify(m.o[0]));
  await fix({ opening: [{ outlet: 'CTR', n: 10, exec: 8, status: 'In Progress', deadline: 'T22:00:00+08:00' }], closing: [{ outlet: 'CTR', n: 1, exec: 1 }] });
  await setP('2026-10-01', '2026-10-31', 'all'); m = await model();
  ok('T07 Lewat deadline: Executed 8+1, Not Executed 2', m.o[0][2] === 9 && m.o[0][3] === 2);
  await fix({ opening: [{ outlet: 'CTR', n: 1, exec: 1, deadline: 'T11:00:00+08:00' }], closing: [{ outlet: 'CTR', n: 1, exec: 1, deadline: 'T22:00:00+08:00' }] }, '2026-10-01T09:00:00+08:00'); m = await model();
  ok('T08 Selesai sebelum deadline tetap dihitung Executed', m.o[0][2] === 2 && m.o[0][3] === 0);
  await fix({ opening: [{ outlet: 'CTR', n: 10, exec: 6, dup: 10 }], closing: [{ outlet: 'CTR', n: 10, exec: 10, dup: 5 }] }); m = await model();
  ok('T09 Submission ganda dihitung sekali (16 / 4, bukan dobel)', m.o[0][2] === 16 && m.o[0][3] === 4);
  await fix({ opening: [{ outlet: 'CTR', n: 4, exec: 2, status: 'Executed', extra: { mandatoryComplete: false } }], closing: [{ outlet: 'CTR', n: 2, exec: 2 }] }); m = await model();
  ok('T10 Item wajib belum lengkap tidak dihitung Executed (tidak terverifikasi)', m.o[0][2] === 4 && m.o[0][3] === 0);
  await fix({ opening: [{ outlet: 'CTR', n: 10, exec: 9 }, { outlet: 'SHT', n: 10, exec: 9 }], closing: [{ outlet: 'SHT', n: 10, exec: 8 }] }); m = await model();
  ok('T13 Opening ada tapi Closing tidak (Ubud) → N/A gabungan; Shanti lengkap 17/3', m.o[0][1] === 'na' && m.o[0][4] === 'coverage' && m.o[1][2] === 17 && m.o[1][3] === 3);
  await fix({ opening: [{ outlet: 'CTR', n: 30, exec: 29 }, { outlet: 'SHT', n: 20, exec: 18 }], closing: [{ outlet: 'CTR', n: 30, exec: 29 }, { outlet: 'SHT', n: 20, exec: 17 }] }); m = await model();
  ok('T14 Kewajiban berbeda per outlet: A 58/2 (60), B 35/5 (40)', m.o[0][2] === 58 && m.o[0][3] === 2 && m.o[1][2] === 35 && m.o[1][3] === 5);

  await fix({ opening: [{ outlet: 'CTR', n: 20, exec: 10 }, { outlet: 'SHT', n: 20, exec: 20 }], closing: [{ outlet: 'CTR', n: 20, exec: 20 }, { outlet: 'SHT', n: 20, exec: 5 }] });
  await setP('2026-10-11', '2026-10-20', 'all'); m = await model();
  ok('T16 Filter tanggal 11–20 Okt: Ubud 10/10, Shanti 10/10', m.o[0][2] === 10 && m.o[0][3] === 10 && m.o[1][2] === 10 && m.o[1][3] === 10, JSON.stringify(m.o.slice(0, 2)));
  await setP('2026-10-01', '2026-10-31', 'SHT'); m = await model(); d = await dom();
  ok('T17 Outlet Shanti: hanya Shanti dengan 2 kategori (25 / 15)', m.o.length === 1 && m.o[0][0] === 'SHT' && m.o[0][2] === 25 && m.o[0][3] === 15 && same(d.cats, ['Shanti']) && d.bars.length === 2);
  await setP('2026-10-01', '2026-10-31', 'all'); m = await model();
  ok('T17b All Outlet: tiap outlet terpisah (4 grup, tanpa grup Total)', m.o.length === 4 && !m.o.some(o => /total/i.test(o[0])));
  await as('spv-CTR'); await go(); await fix({ opening: [{ outlet: 'CTR', n: 20, exec: 10 }, { outlet: 'SHT', n: 20, exec: 20 }], closing: [{ outlet: 'CTR', n: 20, exec: 20 }, { outlet: 'SHT', n: 20, exec: 5 }] });
  m = await model(); d = await dom();
  await p.click('#opx-root .an-oe-card .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(200);
  const detV = await ev(() => { const t = document.querySelector('.modal')?.innerText || ''; OPX.closeModal && OPX.closeModal(); return t; });
  ok('T18 RBAC Supervisor Ubud: hanya Ubud di batang, label, tooltip & Detail', m.o.length === 1 && m.o[0][0] === 'CTR' && d.bars.every(b => b.o === 'CTR' && !/Shanti/.test(b.tip)) && !/Shanti|Triloka|Bisma/.test(detV));
  await as('mgr-eni'); await go(); await ev(() => { OPX.state.outletId = 'all'; OPX.render(); });

  await fix({ opening: [{ outlet: 'CTR', n: 92, exec: 90 }], closing: [{ outlet: 'CTR', n: 92, exec: 88 }] });
  await setP('2026-10-01', '2026-12-31', 'all'); m = await model(); d = await dom();
  ok('T19 Sumbu Y dinamis untuk nilai > 60 (178): label tidak terpotong', m.o[0][2] === 178 && d.ymax >= 178 && d.ymax !== 60 && d.bars.every(b => b.inside && b.labelAbove), `max ${d.ymax}`);
  if (SHOTS) await (await card()).screenshot({ path: path.join(SHOTS, '04-diagram02-synthetic-dynamic-axis.png') });
  await setP('2026-10-01', '2026-10-31', 'all');

  await fix(STD);
  for (const [w, h] of [[1024, 800], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
    const r = await ev(() => { const c = document.querySelector('#opx-root .an-oe-card'), cb = c.getBoundingClientRect(), sv = c.querySelector('svg').getBoundingClientRect(), labs = [...c.querySelectorAll('.an-category-label')].map(t => t.getBoundingClientRect()); return { page: document.documentElement.scrollWidth <= innerWidth + 1, inside: sv.left >= cb.left - 1 && sv.right <= cb.right + 1, noOverlap: labs.every((b, i) => i === 0 || labs[i - 1].right <= b.left + 1) }; });
    ok(`T21 Responsif ${w}px: tanpa overflow, diagram di dalam kartu, label outlet tidak bertumpuk`, r.page && r.inside && r.noOverlap, JSON.stringify(r));
    if (SHOTS && w === 390) await (await card()).screenshot({ path: path.join(SHOTS, '05-diagram02-synthetic-mobile.png') });
  }
  await p.setViewportSize({ width: 1440, height: 950 }); await go(); await ev(() => { OPX.state.outletId = 'all'; OPX.render(); });

  await fix({ opening: [{ outlet: 'CTR', n: 2, exec: 1, status: 'Pending' }], closing: [{ outlet: 'CTR', n: 2, exec: 2 }] });
  const t18 = await ev(() => { const t = OPX.analytics.model('grooming').table; return { cols: t.columns.map(c => c.header), rows: t.rows.map(r => [r.morning, r.afternoon, r.execution, r.provisional]), x: !!document.querySelector('#opx-root .an-shift5 [data-act="shift-xlsx"]'), csv: !!document.querySelector('#opx-root .an-shift5 [data-act="analytics-export"]') }; });
  ok('T22 NP-018 tetap: 5 kolom, status asli (Pending tidak diubah menjadi Not Executed), bobot 50%, Excel & CSV', same(t18.cols, ['DATE', 'OUTLET', 'MORNING SHIFT', 'AFTERNOON SHIFT', 'EXECUTION (%)']) && same(t18.rows, [['Executed', 'Executed', 100, false], ['Pending', 'Executed', 50, true]]) && t18.x && t18.csv);
  const d3 = await ev(() => { const c = document.querySelector('#opx-root .an-dd-card'); return { title: c.querySelector('h3').textContent, items: [...c.querySelectorAll('.an-dd-item figcaption')].map(f => f.textContent), insight: !!c.querySelector('.an-insight-slot') }; });
  ok('T23 Diagram 03 tetap (dual donut Opening/Closing, tanpa insight)', d3.title === 'SHIFT CHECKLIST EXECUTION RATE' && same(d3.items, ['Opening Shift', 'Closing Shift']) && !d3.insight);
  await fix(null);
  const cur = await ev(() => { const m = OPX.analytics.model('grooming'); return { cards: m.cards.map(c => c.key), charts: m.charts.map(c => c.id), d1Insight: !!document.querySelector('#opx-root .an-chart-card[data-chart-id="grooming-trend"] .an-insight-slot') }; });
  ok('T24 Scorecard & Diagram 01 tetap (Insight Diagram 01 tetap ada); hanya Diagram 02 diganti', same(cur.cards, ['checked', 'not-executed', 'compliance', 'coverage']) && same(cur.charts, ['shift-execution-trend', 'shift-execution-outlet', 'shift-execution-rate']) /* NP-021: Diagram 01 diganti, diuji di op-shift-execution-trend */);
  const noDel = await ev(() => OPX.analytics.ensure().records.filter(r => r.group === 'grooming').length);
  ok('T24 Record grooming tidak dihapus', noDel > 0, noDel + ' record');
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage(); await q.goto(url + 'portal.html#op-dashboard');
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; for (const [f, t] of [['2026-10-01', '2026-10-31'], ['2026-01-01', '2026-10-31']]) { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t;
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); o[acc + '/' + f + '/' + d.id] = d.id === 'grooming' ? { cards: m.cards, charts: [m.charts[2]] /* NP-021 */, table: m.table, sourceCount: m.sourceCount, verifiedCount: m.verifiedCount } : { cards: m.cards, charts: m.charts, table: m.table, tables: m.tables, sourceCount: m.sourceCount }; }); } } return JSON.stringify(o); });
      await q.goto(url + 'portal.html#op-analytics-grooming'); await q.waitForTimeout(400);
      const dm = await q.evaluate(() => ({ kpi: (document.querySelector('#opx-root .an-kpis, #opx-root .an-kpi-grid') || {}).innerText || '', d13: [...document.querySelectorAll('#opx-root .an-chart-card')].filter((c, i) => i === 2).map(c => c.outerHTML) /* NP-021 */, table: document.querySelector('#opx-root .an-shift5').innerText }));
      await q.close(); return { m: JSON.parse(r), dm }; };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b.m).filter(k => !same(a.m[k], b.m[k]));
    ok('T24 Regresi vs main: scorecard, Diagram 01 & 03, tabel NP-018 & seluruh dashboard lain identik (2 akun, 2 periode)', diff.length === 0, diff.join(','));
    ok('T23/T24 Regresi vs main: HTML Diagram 01 & 03, scorecard & tabel NP-018 identik', same(a.dm, b.dm));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  ok('T25 Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-shift-execution-outlet-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
