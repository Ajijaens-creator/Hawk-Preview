/* HAWK Operational · NP-HAWK-OP-CUSTOMER-REVIEW-001 Customer Review scorecard 4 → 10 (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-customer-review-scorecard.e2e.js
   Perhitungan diuji dengan fixture terpisah (bukan data demo). Diagram, Customer Satisfaction dan akses dibandingkan
   dengan baseline main 7957fdf (fixtures/op-reviews-baseline.json). DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const KEYS = ['', '-rating', '-satisfied', '-dissatisfied', '-target'];
const LABELS = ['Satisfaction Rate', 'Satisfied Feedback', 'Dissatisfied Feedback', 'Dissatisfied Target'];
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-reviews-baseline.json'), 'utf8'));
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (n, sel) => { if (!SHOTS) return; await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); if (sel) { const el = await p.$(sel); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, n + '.png') }); } else await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(300); };
  const cards = () => ev(() => [...document.querySelectorAll('.an-kpi-group')].map(g => ({ group: g.dataset.group, title: g.querySelector('.an-kpi-group-title').textContent, cards: [...g.querySelectorAll('.an-kpi')].map(c => { const r = c.getBoundingClientRect(); return { widget: c.dataset.widget, label: c.querySelector('.an-kpi-label').textContent, main: c.querySelector('strong').textContent, sub: (c.querySelector('.an-kpi-sub,.an-kpi-status') || {}).textContent, foot: c.querySelector('.an-kpi-foot').textContent.trim(), cls: c.className, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) }; }) })));
  const charts = () => ev(() => OPX.analytics.model('reviews').charts.map(c => [c.id, c.title, c.type, JSON.stringify(c.categories), JSON.stringify(c.series.map(s => [s.name, s.values]))]));
  const satis = () => ev(() => { const s = OPX.analytics.model('satisfaction'); return { cards: s.cards.map(c => [c.key, c.label, c.value, c.note]), charts: s.charts.map(c => [c.id, c.title, c.type, JSON.stringify(c.categories), JSON.stringify(c.series.map(x => [x.name, x.values]))]) }; });

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await go('op-analytics-reviews'); await p.waitForTimeout(300);

  /* T01–T03 struktur & layout */
  const g = await cards();
  const keysOk = g.length === 2 && g[0].group === 'online' && g[1].group === 'offline' && g.every(x => x.cards.length === 5 && x.cards.every((c, i) => c.widget === x.group + KEYS[i]));
  ok('T01 Tepat 10 scorecard: grup Online di atas, Offline di bawah, urutan Review · Rate · Satisfied · Dissatisfied · Target', keysOk && g[0].title === 'Online Review Performance' && g[1].title === 'Offline Review Performance', g.map(x => x.cards.map(c => c.widget).join(',')).join(' / '));
  ok('T02 Label sesuai NV', g[0].cards[0].label === 'Online Review' && g[1].cards[0].label === 'Offline Review' && g.every(x => x.cards.slice(1).every((c, i) => c.label === LABELS[i])));
  const row = x => x.cards.every(c => c.y === x.cards[0].y);
  const aligned = g[0].cards.every((c, i) => c.x === g[1].cards[i].x && c.w === g[1].cards[i].w) && g[1].cards[0].y > g[0].cards[0].y;
  const sameW = g.flatMap(x => x.cards).every(c => Math.abs(c.w - g[0].cards[0].w) <= 1);
  ok('T03 Desktop 1440: 5 × 2, tiap kelompok satu baris, kolom Online sejajar Offline, ukuran seragam', row(g[0]) && row(g[1]) && aligned && sameW, `w=${g[0].cards[0].w}`);
  await shot('AFTER-01-desktop-full'); await shot('AFTER-02-online-row', '.an-kpi-group[data-group="online"]'); await shot('AFTER-03-offline-row', '.an-kpi-group[data-group="offline"]');

  /* T04 nilai = dihitung ulang dari catatan terverifikasi (independen dari implementasi) */
  const indep = await ev(() => {
    const r = OPX.analytics.records('feedback'), res = {};
    for (const ch of ['Online', 'Offline']) {
      const rows = r.filter(x => x.values.channel === ch), valid = rows.filter(x => [1, 2, 3, 4, 5].includes(Number(x.values.rating)) && x.values.rating !== '');
      const sat = valid.filter(x => Number(x.values.rating) >= 4).length, dis = valid.length - sat;
      res[ch] = { n: rows.length, rate: valid.reduce((s, x) => s + Number(x.values.rating), 0) / valid.length, sat, dis, valid: valid.length, sp: sat / valid.length * 100, dp: dis / valid.length * 100 };
    }
    return res;
  });
  const f1 = v => v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const expect = (x, o, word) => [String(o.n), f1(o.rate), f1(o.sp) + '%', f1(o.dp) + '%', '2%'].every((v, i) => x.cards[i].main === v) && x.cards[2].sub === `${o.sat} dari ${o.valid} ${word}` && x.cards[3].sub === `${o.dis} dari ${o.valid} ${word}` && x.cards[4].sub === (o.dp <= 2 ? 'Achieved' : 'Not Achieved');
  ok('T04 Online: jumlah, rata-rata rating, % puas/tidak puas dan status sama dengan hitung ulang dari data sumber', expect(g[0], indep.Online, 'review'), g[0].cards.map(c => c.main + '|' + c.sub).join(' · '));
  ok('T05 Offline: jumlah, rata-rata rating, % puas/tidak puas dan status sama dengan hitung ulang dari data sumber', expect(g[1], indep.Offline, 'feedback'), g[1].cards.map(c => c.main + '|' + c.sub).join(' · '));
  ok('T06 Tidak ada angka contoh NV yang di-hardcode (data demo Online 4,6 / 97,9% berbeda dari contoh 4,8 / 95,8%)', g[0].cards[1].main !== '4,8' || indep.Online.rate.toFixed(1) === '4.8');
  ok('T07 Supporting info & arah: Maximum: 5, Higher/Lower is better, Maximum 2%', g.every(x => x.cards[1].sub === 'Maximum: 5' && x.cards[1].foot === 'Higher is better' && x.cards[2].foot === 'Higher is better' && x.cards[3].foot === 'Lower is better' && x.cards[4].foot === 'Maximum 2%'));
  const st = await ev(() => [...document.querySelectorAll('.an-kpi-status')].map(s => [s.className, getComputedStyle(s).color]));
  ok('T08 Status teks + warna token: Not Achieved merah, Achieved hijau; Satisfied hijau', st[0][0].includes('not-achieved') && st[0][1] === 'rgb(178, 59, 46)' && st[1][0].includes('achieved') && st[1][1] === 'rgb(31, 107, 58)' && g.every(x => x.cards[2].cls.includes('an-kpi-good')), JSON.stringify(st));
  await shot('AFTER-04-status-achieved', '.an-kpi-group[data-group="offline"] .an-kpi-target'); await shot('AFTER-05-status-not-achieved', '.an-kpi-group[data-group="online"] .an-kpi-target');

  /* T09–T12 perhitungan dengan fixture terpisah */
  const calc = await ev(() => {
    const A = OPX.analytics, mk = (list) => list.map(r => ({ values: { rating: r } }));
    const rep = (v, n) => Array(n).fill(v);
    const on = A.reviewStats(mk([...rep(5, 46), ...rep(2, 2)])), off = A.reviewStats(mk([...rep(5, 79), ...rep(1, 1)]));
    const avg = A.reviewStats(mk([...rep(5, 40), ...rep(4, 6), 3, 2]));
    const cls = [1, 2, 3, 4, 5].map(v => A.reviewStats(mk([v])).satisfied);
    const edge = [0, 1.9, 2, 2.01, 100].map(v => A.reviewTargetAchieved(v));
    const raw = A.reviewStats(mk([...rep(5, 49), 2])), raw2 = A.reviewStats(mk([...rep(5, 4899), ...rep(2, 101)]));
    const empty = A.reviewStats([]), bad = A.reviewStats(mk(['', null, undefined, 0, 6, 3.5, 'x', 4]));
    return { on: [on.total, on.satisfied, on.dissatisfied, A.reviewFormat(on.satisfiedPct, 'percent'), A.reviewFormat(on.dissatisfiedPct, 'percent'), on.achieved], off: [off.total, off.satisfied, off.dissatisfied, A.reviewFormat(off.satisfiedPct, 'percent'), A.reviewFormat(off.dissatisfiedPct, 'percent'), off.achieved], avg: [avg.total, avg.rate, A.reviewFormat(avg.rate, 'rating')], cls, edge, raw: [raw.dissatisfiedPct, raw.achieved], raw2: [raw2.dissatisfiedPct, A.reviewFormat(raw2.dissatisfiedPct, 'percent'), raw2.achieved], empty: [empty.rate, empty.satisfiedPct, empty.dissatisfiedPct, empty.achieved, A.reviewFormat(empty.rate, 'rating')], bad: [bad.total, bad.valid, bad.satisfied, bad.dissatisfied, bad.rate] };
  });
  ok('T09 Fixture Online 48 (46 puas, 2 tidak): 95,8% / 4,2% → Not Achieved', JSON.stringify(calc.on) === JSON.stringify([48, 46, 2, '95,8%', '4,2%', false]), JSON.stringify(calc.on));
  ok('T10 Fixture Offline 80 (79 puas, 1 tidak): 98,8% / 1,3% → Achieved', JSON.stringify(calc.off) === JSON.stringify([80, 79, 1, '98,8%', '1,3%', true]), JSON.stringify(calc.off));
  ok('T11 Fixture rata-rata 229 / 48 = 4,770833 → tampil 4,8', calc.avg[0] === 48 && Math.abs(calc.avg[1] - 229 / 48) < 1e-12 && calc.avg[2] === '4,8', JSON.stringify(calc.avg));
  ok('T12 Klasifikasi: rating 4 & 5 Satisfied, 1–3 Dissatisfied (tanpa Neutral)', JSON.stringify(calc.cls) === '[0,0,0,1,1]', JSON.stringify(calc.cls));
  ok('T13 Edge target: 0% / 1,9% / 2% Achieved; 2,01% / 100% Not Achieved', JSON.stringify(calc.edge) === '[true,true,true,false,false]', JSON.stringify(calc.edge));
  ok('T14 Status memakai nilai sebelum pembulatan (2,02% tampil "2,0%" tetap Not Achieved; 2% tepat Achieved)', calc.raw2[1] === '2,0%' && calc.raw2[2] === false && calc.raw[0] === 2 && calc.raw[1] === true, JSON.stringify([calc.raw, calc.raw2]));
  ok('T15 Total 0 → indikator turunan N/A, tanpa Achieved', calc.empty.slice(0, 4).every(v => v === null) && calc.empty[4] === 'N/A', JSON.stringify(calc.empty));
  ok('T16 Rating kosong / tidak valid tidak diklasifikasikan dan tidak dirata-ratakan (8 baris, 1 valid)', JSON.stringify(calc.bad) === JSON.stringify([8, 1, 1, 0, 4]), JSON.stringify(calc.bad));

  /* T17 drill-down tetap */
  let det = [];
  for (const w of g.flatMap(x => x.cards.map(c => c.widget))) { await p.click(`.an-kpi[data-widget="${w}"]`); await p.waitForTimeout(80); det.push(await ev(() => { const m = document.querySelector('.modal'); return !!m && !/NaN|undefined/.test(m.innerText) && /Telusuri data sumber/.test(m.innerText); })); await ev(() => OPX.closeModal && OPX.closeModal()); }
  ok('T17 Klik setiap scorecard membuka Detail + "Telusuri data sumber" (drill-down existing)', det.length === 10 && det.every(Boolean), JSON.stringify(det));

  /* T18–T20 filter */
  await ev(() => { OPX.state.outletId = 'CTR'; OPX.save(); OPX.render(); }); await p.waitForTimeout(200);
  const ctr = await cards(); const ctrN = await ev(() => { const r = OPX.analytics.records('feedback'); return [r.every(x => x.outlet === 'CTR'), r.filter(x => x.values.channel === 'Online').length, r.filter(x => x.values.channel === 'Offline').length]; });
  ok('T18 Filter outlet CTR: semua scorecard mengikuti outlet', ctrN[0] && ctr[0].cards[0].main === String(ctrN[1]) && ctr[1].cards[0].main === String(ctrN[2]) && ctr[1].cards[3].main === '0,0%' && ctr[1].cards[4].sub === 'Achieved', ctr.map(x => x.cards.map(c => c.main).join(' ')).join(' / '));
  await shot('AFTER-06-filter-outlet-CTR', '.an-kpi-groups');
  const ctrCharts = await charts();
  ok('T19 Diagram saat filter CTR identik dengan main', JSON.stringify(ctrCharts) === JSON.stringify(base.oktCTR.reviewsCharts));
  await ev(() => { OPX.state.outletId = 'all'; OPX.save(); const f = document.querySelector('form[data-form="analytics-filter"]'); f.from.value = '2026-09-01'; f.to.value = '2026-09-30'; f.requestSubmit(); }); await p.waitForTimeout(250);
  const emp = await cards();
  ok('T20 Periode tanpa data (Sep 2026): semua indikator N/A, status N/A (tidak Achieved), tanpa error', emp.every(x => x.cards.slice(0, 4).every(c => c.main === 'N/A') && x.cards[4].sub === 'N/A' && x.cards[4].cls.includes(' na')), emp.map(x => x.cards.map(c => c.main + '|' + c.sub).join(' ')).join(' / '));
  await shot('AFTER-07-empty-state', '.an-kpi-groups');
  await p.click('[data-act="analytics-reset-dates"]'); await p.waitForTimeout(250);
  const rs = await ev(() => [OPX.ui.analyticsFrom, OPX.ui.analyticsTo]); const afterReset = await cards();
  ok('T21 Reset tetap berjalan (kembali ke Okt 2026) dan scorecard kembali terisi', rs.join() === '2026-10-01,2026-10-31' && afterReset[0].cards[0].main === String(indep.Online.n), rs.join());

  /* T22–T25 regresi di halaman yang sama */
  ok('T22 Diagram 01–05 Customer Review identik dengan main (judul, kategori, nilai)', JSON.stringify(await charts()) === JSON.stringify(base.oktAll.reviewsCharts));
  const ui = await ev(() => ({ tabs: [...document.querySelectorAll('[data-act="analytics-tab"]')].map(x => x.textContent.trim()).join('|'), std: [...document.querySelectorAll('#opx-root button')].some(b => b.textContent.trim() === 'Standar'), input: [...document.querySelectorAll('#opx-root button')].some(b => /Input data tim/.test(b.textContent)), quick: document.querySelectorAll('[data-act="analytics-quick-period"], .an-quick button').length, old: document.querySelectorAll('#opx-root .an-kpis').length }));
  ok('T23 Tab Dashboard / Data & verifikasi, tombol Standar dan Input data tim tetap ada', ui.tabs === 'Dashboard|Data & verifikasi' && ui.std && ui.input && ui.old === 0, JSON.stringify(ui));
  await p.click('#opx-root [data-act="analytics-tab"][data-id="entry"]'); await p.waitForTimeout(200);
  const entry = await ev(() => OPX.ui.analyticsTab === 'entry' && /Input data operasional|Sumber data & verifikasi/.test(document.querySelector('#opx-root').innerText));
  await ev(() => { OPX.ui.analyticsTab = 'dashboard'; OPX.render(); });
  ok('T24 Tab Data & verifikasi tetap berfungsi', entry);
  const sat = await satis();
  ok('T25 Customer Satisfaction (kartu & diagram) identik dengan main', JSON.stringify(sat) === JSON.stringify({ cards: base.oktAll.satisfactionCards, charts: base.oktAll.satisfactionCharts }));
  await go('op-analytics-satisfaction');
  ok('T26 Dashboard lain tetap memakai grid kartu lama (Customer Satisfaction 4 kartu .an-kpis, tanpa grup)', await ev(() => document.querySelectorAll('#opx-root .an-kpis .an-kpi').length === 4 && !document.querySelector('.an-kpi-groups')));

  /* T27 EN */
  await go('op-analytics-reviews'); await p.click('.lang-tog [data-lang=en]'); await p.waitForTimeout(300);
  const en = await cards();
  ok('T27 Mode EN: 10 scorecard dan label sama', en.length === 2 && en[0].cards.length === 5 && en[1].cards.length === 5 && en[0].cards[1].label === 'Satisfaction Rate' && en[1].title === 'Offline Review Performance');
  await shot('AFTER-08-desktop-EN');
  await p.click('.lang-tog [data-lang=id]'); await p.waitForTimeout(300);

  /* T28 akses 35 akun sama dengan main */
  const accts = await ev(() => OPX.accounts.map(a => a.id)); const bad = [];
  for (const a of accts) {
    await as(a); await go('op-analytics-reviews');
    const r = await ev(() => [OPX.analytics.canViewDashboard('reviews'), OPX.analytics.canEnter('feedback'), OPX.analytics.records('feedback').length]);
    const n = await ev(() => document.querySelectorAll('.an-kpi-groups .an-kpi').length);
    if (JSON.stringify(r) !== JSON.stringify(base.access[a]) || (r[0] && n !== 10)) bad.push(a + JSON.stringify([r, n]));
  }
  ok(`T28 ${accts.length} akun: akses, scope data dan hak input sama dengan main; yang berhak melihat 10 scorecard`, bad.length === 0 && accts.length === Object.keys(base.access).length, bad.slice(0, 3).join(' | '));

  /* T29 responsive */
  await as('mgr-eni'); const resp = [];
  for (const [w, h, n] of [[1280, 900, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-reviews');
    const r = await ev(() => { const cs = [...document.querySelectorAll('.an-kpi-groups .an-kpi')]; const rects = cs.map(c => c.getBoundingClientRect()); const overlap = rects.some((a, i) => rects.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)); const clip = cs.some(c => [...c.querySelectorAll('strong,.an-kpi-label,.an-kpi-sub,.an-kpi-status')].some(t => t.scrollWidth > t.clientWidth + 1)); return { n: cs.length, overlap, clip, over: document.documentElement.scrollWidth > innerWidth + 1, groups: document.querySelectorAll('.an-kpi-group').length }; });
    resp.push(n + ':' + JSON.stringify(r)); if (r.n !== 10 || r.overlap || r.clip || r.over || r.groups !== 2) resp.push('FAIL');
    await shot('AFTER-09-' + n, '.an-kpi-groups');
  }
  ok('T29 Laptop 1280, tablet 1024/768, mobile 390: 10 indikator, 2 kelompok, tanpa overlap, terpotong atau scroll horizontal', !resp.includes('FAIL'), resp.join(' '));

  ok('T30 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-customer-review-scorecard-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
