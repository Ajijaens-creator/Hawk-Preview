/* HAWK Operational · NP-HAWK-OP-DASHBOARD-022 v1.0 · D13 scorecard OPENING / CLOSING SHIFT EXECUTION (menggantikan 4 kartu grooming).
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-shift-scorecards.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ untuk regresi Diagram 01–03, tabel NP-018 & dashboard lain.
   Sumber checklist resmi BELUM ADA → kedua kartu N/A di aplikasi. Perhitungan diuji dengan FIXTURE SINTETIS yang hanya dipasang di browser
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
function install(recs, now) { const A = OPX.analytics; A.shiftNow = () => Date.parse(now); A.shiftChecklistSource = recs === null ? () => null : () => recs.map(r => ({ synthetic: true, ...r })); }
const day = (from, i) => new Date(Date.parse(from + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10);
/* spec: {outlet: [openingExec, closingExec]} untuk n hari mulai `from`; sisanya Not Executed */
function build(from, n, spec) { const r = [];
  for (const [o, [op, cl]] of Object.entries(spec)) for (let i = 0; i < n; i++) { r.push({ date: day(from, i), outlet: o, shift: 'morning', status: i < op ? 'Executed' : 'Not Executed' }); r.push({ date: day(from, i), outlet: o, shift: 'afternoon', status: i < cl ? 'Executed' : 'Not Executed' }); }
  return r; }
const OCT = build('2026-10-01', 31, { CTR: [31, 29], SHT: [30, 28], TRL: [28, 26], BSM: [29, 29] });
const SEP = build('2026-09-01', 30, { CTR: [28, 28], SHT: [27, 28], TRL: [27, 27], BSM: [28, 28] });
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
  const fix = async (recs, now = LATE) => { await p.evaluate(`(${install.toString()})(${JSON.stringify(recs)}, ${JSON.stringify(now)})`); await ev(() => OPX.render()); await p.waitForTimeout(150); };
  const model = () => ev(() => { const m = OPX.analytics.model('grooming'); return { cards: m.cards.map(c => ({ key: c.key, v: c.value, ex: c.shiftExec.executed, el: c.shiftExec.eligible, st: c.shiftExec.state, ch: c.change ? c.change.delta : null })),
    d3: m.charts[2].dualDonut.shifts.map(s => [s.executed, s.eligible, s.rate]), d2: m.charts[1].outletExec.outlets.map(o => [o.id, o.executed, o.notExecuted]),
    d1: m.charts[0].shiftTrend.outlets.map(o => o.points.reduce((a, q) => [a[0] + (q.executed || 0), a[1] + (q.eligible || 0)], [0, 0])) }; });
  const dom = () => ev(() => { const box = document.querySelector('#opx-root .an-kpis'); const cs = [...document.querySelectorAll('#opx-root .an-kpi')];
    return { boxCls: box && box.className, n: cs.length, cards: cs.map(c => { const b = c.getBoundingClientRect(), st = getComputedStyle(c); return { title: c.querySelector('.an-kpi-label').textContent, val: c.querySelector('.an-sc-value')?.textContent, chg: c.querySelector('.an-sc-change')?.textContent, cls: c.querySelector('.an-sc-change')?.className, cnt: c.querySelector('.an-sc-count')?.textContent, tgt: c.querySelector('.an-sc-target')?.textContent, x: b.left, w: Math.round(b.width), accent: st.borderTopColor, order: [...c.querySelectorAll('.an-kpi-label,.an-sc-value,.an-sc-change,.an-sc-count,.an-sc-target')].map(e => ['an-kpi-label', 'an-sc-value', 'an-sc-change', 'an-sc-count', 'an-sc-target'].find(k => e.classList.contains(k))), vs: parseFloat(getComputedStyle(c.querySelector('.an-sc-value') || c).fontSize), text: c.innerText }; }), page: document.querySelector('#opx-root').innerText }; });
  const sc = () => p.$('#opx-root .an-kpis');
  const detail = async i => { await p.click(`#opx-root .an-kpi >> nth=${i}`); await p.waitForTimeout(200);
    return ev(() => { const mm = document.querySelector('.modal'); const t = mm ? { title: mm.querySelector('h2').textContent, rows: [...mm.querySelectorAll('tbody tr')].map(r => [...r.children].map(td => td.textContent)), text: mm.innerText } : null; OPX.closeModal && OPX.closeModal(); return t; }); };

  await p.goto(BASE + 'portal.html#op-dashboard'); await as('mgr-eni');
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.save && OPX.save(); });
  await go();
  let m = await model(), d = await dom();
  ok('TC-17 Sumber belum tersedia → kedua kartu N/A (persen, perbandingan, hitungan), tanpa angka grooming', m.cards.every(c => c.v === null && c.st === 'unavailable') && d.cards.every(c => c.val === 'N/A' && c.chg === 'N/A vs periode lalu' && c.cnt === 'N/A' && c.tgt === 'Target: 100%'));
  ok('TC-01 Tepat 2 kartu; 4 kartu grooming lama tidak tampil di D13', d.n === 2 && !/Grooming check|Not executed|Grooming compliance|Check coverage/.test(d.page) && same(m.cards.map(c => c.key), ['opening-execution', 'closing-execution']));
  if (SHOTS) await (await sc()).screenshot({ path: path.join(SHOTS, '01-scorecards-source-unavailable.png') });

  await fix(OCT.concat(SEP)); m = await model(); d = await dom();
  ok('TC-02 OPENING kiri, CLOSING kanan, lebar sama 50:50', d.cards[0].title === 'OPENING SHIFT EXECUTION' && d.cards[1].title === 'CLOSING SHIFT EXECUTION' && d.cards[0].x < d.cards[1].x && Math.abs(d.cards[0].w - d.cards[1].w) <= 1 && /an-kpis-shift/.test(d.boxCls), JSON.stringify(d.cards.map(c => [c.x, c.w])));
  ok('TC-03 All Outlet: Opening 118/124 = 95,2%; Closing 112/124 = 90,3% (berbobot, presisi penuh)', m.cards[0].ex === 118 && m.cards[0].el === 124 && Math.abs(m.cards[0].v - 11800 / 124) < 1e-9 && m.cards[1].ex === 112 && d.cards[0].val === '95,2%' && d.cards[1].val === '90,3%' && d.cards[0].cnt === '118 dari 124 shift tereksekusi' && d.cards[1].cnt === '112 dari 124 shift tereksekusi');
  ok('TC-06 Periode lalu (Sep 110/120 & 111/120): Opening ▲ +3,5 pp hijau; Closing ▼ −2,2 pp merah', m.cards[0].ch === 3.5 && m.cards[1].ch === -2.2 && d.cards[0].chg === '▲ +3,5 pp vs periode lalu' && /good/.test(d.cards[0].cls) && d.cards[1].chg === '▼ −2,2 pp vs periode lalu' && /bad/.test(d.cards[1].cls), JSON.stringify([d.cards[0].chg, d.cards[1].chg]));
  ok('TC-24 Target: 100% di kedua kartu; tanpa GAP/rasio/progress', d.cards.every(c => c.tgt === 'Target: 100%' && !/gap|progress|capaian/i.test(c.text)) && !(await ev(() => !!document.querySelector('#opx-root .an-kpis progress, #opx-root .an-kpis .an-progress'))));
  ok('05.4 Urutan: judul → persentase → perubahan → hitungan → target; persentase paling besar', d.cards.every(c => same(c.order, ['an-kpi-label', 'an-sc-value', 'an-sc-change', 'an-sc-count', 'an-sc-target']) && c.vs >= 26));
  ok('05.2/05.3 Aksen Opening hijau #105630, Closing emas #b58a32', d.cards[0].accent === 'rgb(16, 86, 48)' && d.cards[1].accent === 'rgb(181, 138, 50)', d.cards.map(c => c.accent).join());
  ok('TC-21 Sama dengan Diagram 03 (hitungan & persentase identik)', same(m.cards.map(c => [c.ex, c.el, c.v]), m.d3), JSON.stringify(m.d3));
  ok('TC-22 Rekonsiliasi Diagram 02: Σ Executed 230, Eligible 248, belum tereksekusi 18', m.d2.reduce((a, o) => a + o[1], 0) === 230 && m.d2.reduce((a, o) => a + o[1] + o[2], 0) === 248 && m.cards[0].ex + m.cards[1].ex === 230 && m.cards[0].el + m.cards[1].el === 248);
  ok('06.13 Rekonsiliasi Diagram 01: Σ interval = 230 / 248', m.d1.reduce((a, x) => a + x[0], 0) === 230 && m.d1.reduce((a, x) => a + x[1], 0) === 248);
  if (SHOTS) await (await sc()).screenshot({ path: path.join(SHOTS, '02-scorecards-synthetic-all-outlet.png') });
  let det = await detail(0);
  ok('05.6 Detail Opening: per outlet berwenang (Executed/Eligible/rate), periode lalu & target, bukan grooming', det && det.title === 'OPENING SHIFT EXECUTION' && same(det.rows, [['Ubud Center', '31', '31', '100%'], ['Shanti', '30', '31', '96,77%'], ['Triloka', '28', '31', '90,32%'], ['Bisma', '29', '31', '93,55%']]) && /Periode lalu: 91,67%/.test(det.text) && /Target: 100%/.test(det.text) && !/grooming|kepatuhan/i.test(det.text), JSON.stringify(det && det.rows));

  await setP('2026-10-01', '2026-10-31', 'TRL'); m = await model(); d = await dom();
  ok('TC-04 Outlet Triloka: Opening 28/31 = 90,3%; Closing 26/31 = 83,9%', m.cards[0].ex === 28 && m.cards[0].el === 31 && d.cards[0].val === '90,3%' && d.cards[1].val === '83,9%' && d.cards[1].cnt === '26 dari 31 shift tereksekusi');
  if (SHOTS) await (await sc()).screenshot({ path: path.join(SHOTS, '03-scorecards-synthetic-triloka.png') });
  await setP('2026-10-01', '2026-10-31', 'all');

  await fix(build('2026-10-01', 10, { CTR: [10, 0] }).filter(r => r.shift === 'morning').concat(build('2026-10-01', 20, { SHT: [10, 0] }).filter(r => r.shift === 'morning'))); m = await model(); d = await dom();
  ok('TC-05 Eligible tidak sama: 10/10 + 10/20 = 66,7% (bukan 75%)', m.cards[0].ex === 20 && m.cards[0].el === 30 && d.cards[0].val === '66,7%');
  ok('TC-16 Tanpa obligasi Closing → N/A (bukan 0% atau 100%)', m.cards[1].v === null && d.cards[1].val === 'N/A' && d.cards[1].cnt === 'N/A');
  ok('TC-08 Periode lalu tanpa data → persentase tetap tampil, perbandingan N/A netral', m.cards[0].ch === null && d.cards[0].chg === 'N/A vs periode lalu' && /flat/.test(d.cards[0].cls));

  await fix(build('2026-10-01', 31, { CTR: [31, 0], SHT: [31, 0], TRL: [31, 0], BSM: [31, 0] }).concat(build('2026-09-01', 30, { CTR: [30, 5] }))); m = await model(); d = await dom();
  ok('TC-14 124/124 = 100%; TC-15 0/124 = 0%', d.cards[0].val === '100,0%' && d.cards[0].cnt === '124 dari 124 shift tereksekusi' && d.cards[1].val === '0,0%' && d.cards[1].cnt === '0 dari 124 shift tereksekusi', JSON.stringify(d.cards.map(c => c.val)));
  ok('TC-07 Tidak berubah (100% → 100%) → ■ 0,0 pp netral', m.cards[0].ch === 0 && d.cards[0].chg === '■ 0,0 pp vs periode lalu' && /flat/.test(d.cards[0].cls));
  if (SHOTS) await (await sc()).screenshot({ path: path.join(SHOTS, '04-scorecards-synthetic-100-0.png') });

  /* kelayakan */
  await setP('2026-10-01', '2026-10-01');
  const dl = (h) => `2026-10-01T${h}:00+08:00`;
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', deadline: dl('11:00') }, { date: '2026-10-01', outlet: 'CTR', shift: 'afternoon', status: 'In Progress', deadline: dl('22:00') },
    { date: '2026-10-01', outlet: 'SHT', shift: 'morning', status: 'Pending', deadline: dl('11:00') }, { date: '2026-10-01', outlet: 'SHT', shift: 'afternoon', status: 'Pending', deadline: dl('22:00') }], dl('09:00')); m = await model();
  ok('TC-09/TC-10/TC-11/TC-18 Sebelum deadline: Opening selesai dini dihitung (1/1); Pending & In Progress belum jatuh tempo dikecualikan; Closing N/A', m.cards[0].ex === 1 && m.cards[0].el === 1 && m.cards[1].v === null, JSON.stringify(m.cards));
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', deadline: dl('11:00') }, { date: '2026-10-01', outlet: 'CTR', shift: 'afternoon', status: 'In Progress', deadline: dl('22:00') },
    { date: '2026-10-01', outlet: 'SHT', shift: 'morning', status: 'Pending', deadline: dl('11:00'), obligationVerified: true }, { date: '2026-10-01', outlet: 'SHT', shift: 'afternoon', status: 'Pending', deadline: dl('22:00') }], '2026-10-01T23:00:00+08:00'); m = await model();
  ok('TC-12 Lewat deadline: In Progress & Pending terverifikasi masuk penyebut saja (Opening 1/2, Closing 0/1); Pending tak terverifikasi tidak diasumsikan', m.cards[0].ex === 1 && m.cards[0].el === 2 && m.cards[1].ex === 0 && m.cards[1].el === 1, JSON.stringify(m.cards));
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed' }, { date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', submissionId: 'DUP' }, { date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', submissionId: 'DUP2' }]); m = await model();
  ok('TC-13 Submission ganda dihitung sekali (1/1)', m.cards[0].ex === 1 && m.cards[0].el === 1);
  await fix([{ date: '2026-10-01', outlet: 'CTR', shift: 'morning', status: 'Executed', mandatoryComplete: false }, { date: '2026-10-01', outlet: 'SHT', shift: 'morning', status: 'Executed' }]); m = await model();
  ok('06.7 Item wajib belum lengkap tidak dihitung Executed (1/1, bukan 2/2)', m.cards[0].ex === 1 && m.cards[0].el === 1);

  await fix(OCT.concat(SEP)); await setP('2026-10-11', '2026-10-20'); m = await model();
  ok('TC-19 Rentang 11–20 Okt dihitung ulang (Opening 40/40; Closing 40/40) dan pembanding 1–10 Okt', m.cards[0].ex === 40 && m.cards[0].el === 40 && m.cards[1].el === 40 && m.cards[0].ch === 0, JSON.stringify(m.cards));
  await setP('2026-10-01', '2026-10-31', 'all');
  await as('spv-CTR'); await go(); await setP('2026-10-01', '2026-10-31'); await fix(OCT.concat(SEP)); m = await model(); d = await dom(); det = await detail(1);
  ok('TC-20 Supervisor Ubud: kartu hanya Ubud (31/31, 29/31) dan Detail hanya Ubud', m.cards[0].ex === 31 && m.cards[0].el === 31 && m.cards[1].ex === 29 && det.rows.length === 1 && det.rows[0][0] === 'Ubud Center' && !/Shanti|Triloka|Bisma/.test(det.text));
  await as('mgr-eni'); await go(); await setP('2026-10-01', '2026-10-31', 'all'); await fix(OCT.concat(SEP));

  for (const [w, h] of [[1024, 800], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200); d = await dom();
    const r = await ev(() => ({ page: document.documentElement.scrollWidth <= innerWidth + 1, clip: [...document.querySelectorAll('#opx-root .an-sc-card *')].filter(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').length }));
    ok(`TC-25 Responsif ${w}px: tanpa overflow/terpotong (${w > 560 ? '2 kolom seimbang' : '1 kolom'})`, r.page && r.clip === 0 && (w > 560 ? d.cards[0].x < d.cards[1].x && Math.abs(d.cards[0].w - d.cards[1].w) <= 1 : Math.abs(d.cards[0].x - d.cards[1].x) < 1), JSON.stringify([r, d.cards.map(c => [c.x, c.w])]));
    if (SHOTS && w === 390) await (await sc()).screenshot({ path: path.join(SHOTS, '05-scorecards-synthetic-mobile.png') });
  }
  await p.setViewportSize({ width: 1440, height: 950 });

  await p.click('.lang-tog [data-lang=en]'); await p.waitForTimeout(400); d = await dom();
  ok('TC-26 Bahasa EN: "118 of 124 shifts executed", "vs previous period"; angka tetap format lokal', d.cards[0].cnt === '118 of 124 shifts executed' && d.cards[0].chg === '▲ +3,5 pp vs previous period' && d.cards[0].tgt === 'Target: 100%', JSON.stringify([d.cards[0].cnt, d.cards[0].chg]));
  await p.click('.lang-tog [data-lang=id]'); await p.waitForTimeout(300); d = await dom();
  ok('TC-26 Kembali ke ID: teks Indonesia pulih', d.cards[0].cnt === '118 dari 124 shift tereksekusi');

  const reg = await ev(() => { const m = OPX.analytics.model('grooming'), t = m.table; return { cols: t.columns.map(c => c.header), x: !!document.querySelector('#opx-root .an-shift5 [data-act="shift-xlsx"]'), csv: !!document.querySelector('#opx-root .an-shift5 [data-act="analytics-export"]'), charts: m.charts.map(c => c.id), titles: [...document.querySelectorAll('#opx-root .an-chart-card h3')].map(h => h.textContent), verify: !!document.querySelector('#opx-root [data-act="analytics-tab"][data-id="entry"]'), rows: t.rows.slice(0, 1).map(r => [r.morning, r.afternoon, r.execution]) }; });
  ok('TC-23 NP-018 tetap: 5 kolom, bobot 50/50, Excel & CSV', same(reg.cols, ['DATE', 'OUTLET', 'MORNING SHIFT', 'AFTERNOON SHIFT', 'EXECUTION (%)']) && reg.x && reg.csv && same(reg.rows, [['Executed', 'Executed', 100]]));
  ok('TC-27 Diagram 01–03 tetap; Data & verifikasi tetap ada', same(reg.charts, ['shift-execution-trend', 'shift-execution-outlet', 'shift-execution-rate']) && same(reg.titles, ['SHIFT CHECKLIST EXECUTION TREND BY OUTLET', 'SHIFT CHECKLIST EXECUTION BY OUTLET', 'SHIFT CHECKLIST EXECUTION RATE']) && reg.verify);
  const otherCards = await ev(async () => { location.hash = '#op-analytics-revenue'; await new Promise(r => setTimeout(r, 400)); const b = document.querySelector('#opx-root .an-kpis'); return { n: document.querySelectorAll('#opx-root .an-kpi').length, cls: b.className, sc: document.querySelectorAll('#opx-root .an-sc-card').length }; });
  ok('TC-27 Dashboard lain tetap memakai kartu lama (Revenue tanpa .an-sc-card/.an-kpis-shift)', otherCards.n > 2 && otherCards.sc === 0 && !/an-kpis-shift/.test(otherCards.cls), JSON.stringify(otherCards));
  await go();
  const noDel = await ev(() => OPX.analytics.ensure().records.filter(r => r.group === 'grooming').length);
  ok('04.1 Record grooming tidak dihapus', noDel > 0, noDel + ' record');
  await fix(null);
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage(); await q.goto(url + 'portal.html#op-dashboard');
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; for (const [f, t] of [['2026-10-01', '2026-10-31'], ['2026-01-01', '2026-10-31']]) { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t;
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); o[acc + '/' + f + '/' + d.id] = d.id === 'grooming' ? { charts: m.charts, table: m.table, sourceCount: m.sourceCount, verifiedCount: m.verifiedCount } : { cards: m.cards, charts: m.charts, table: m.table, tables: m.tables, sourceCount: m.sourceCount }; }); } } return JSON.stringify(o); });
      await q.goto(url + 'portal.html#op-analytics-grooming'); await q.waitForTimeout(400);
      const dm = await q.evaluate(() => ({ charts: [...document.querySelectorAll('#opx-root .an-chart-card')].map(c => c.outerHTML), table: document.querySelector('#opx-root .an-shift5').innerText }));
      await q.close(); return { m: JSON.parse(r), dm }; };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b.m).filter(k => !same(a.m[k], b.m[k]));
    ok('TC-27 Regresi vs main: Diagram 01–03, tabel NP-018 & seluruh dashboard lain identik (2 akun, 2 periode)', diff.length === 0, diff.join(','));
    ok('TC-27 Regresi vs main: HTML Diagram 01–03 & tabel NP-018 identik', same(a.dm, b.dm));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  ok('TC-28 Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-shift-scorecards-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
