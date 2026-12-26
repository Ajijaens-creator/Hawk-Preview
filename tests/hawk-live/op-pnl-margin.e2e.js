/* HAWK Operational · NP-HAWK-OP-DASHBOARD-010 Diagram 05 Net Profit Margin & Achievement (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-pnl-margin.e2e.js
   Baseline (fixtures/op-pnl-margin-baseline.json) diambil dari main f7632c3 dengan CAPTURE=1 (BASE menunjuk ke main).
   Keputusan Aji 2 Des 2026: D1 = kotak D04 & D05 sejajar tinggi; D2–D9 sesuai rekomendasi ("oke" 17:42 WITA).
   Fixture keuangan hanya disuntikkan di halaman tes lalu dikembalikan; data sumber tidak diubah. DATA DEMO / SIMULASI. */
'use strict';
/* NP-HAWK-OP-DASHBOARD-012 (15 Des 2026): PNL Summary Table & CSV-nya sengaja diubah (21 kolom, Grand Total); dikecualikan dari baseline lama, diuji di op-pnl-summary-table.e2e.js. */
/* NP-HAWK-OP-BISNIS-PROSES-002 (9 Des 2026): Diagram 02 Bisnis Proses (process-role) diganti sengaja; dikecualikan dari baseline lama, diuji di op-bisnis-proses-diagram02.e2e.js. */
const noBpD02 = l => (l || []).filter(([c]) => c !== 'process-role');
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS, CAPTURE = !!process.env.CAPTURE;
const FX = path.join(__dirname, 'fixtures', 'op-pnl-margin-baseline.json');
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hash = s => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const nb = s => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const FILTERS = { oktAll: ['2026-10-01', '2026-10-31', 'all'], oktCTR: ['2026-10-01', '2026-10-31', 'CTR'], janOkt: ['2026-01-01', '2026-10-31', 'all'], sep: ['2026-09-01', '2026-09-30', 'all'] };
const D5 = '#opx-root [data-chart-id="profit-margin"]', D4 = '#opx-root [data-chart-id="expense-outlet"]';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(250); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; if (o) OPX.state.outletId = o; }, [f, t, o]); await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.waitForTimeout(120); };
  const setF = (k) => setP(...FILTERS[k]);
  const noToast = () => ev(() => document.querySelectorAll('.toast,.toasts,[class*="toast"]').forEach(e => e.remove()));
  const shot = async (sel, name) => { if (!SHOTS) return; await noToast(); const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.screenshot({ path: path.join(SHOTS, name) }); };
  const rowShot = async (name) => { if (!SHOTS) return; await noToast(); await p.locator(D4).scrollIntoViewIfNeeded(); const b = await ev(([a, c]) => { const x = document.querySelector(a).getBoundingClientRect(), y = document.querySelector(c).getBoundingClientRect(); return { x: x.left - 12, y: Math.min(x.top, y.top) - 12 + scrollY, w: y.right - x.left + 24, h: Math.max(x.bottom, y.bottom) - Math.min(x.top, y.top) + 24 }; }, [D4, D5]); await p.screenshot({ path: path.join(SHOTS, name), fullPage: true, clip: { x: b.x, y: b.y, width: b.w, height: b.h } }); };
  /* Semua yang tidak boleh berubah: KPI, tabel, Diagram 01–04 (label NP-008 di D02, YTD NP-009 di D03), filter. */
  const pageSnap = async () => { const s = await ev(() => ({ kpi: [...document.querySelectorAll('#opx-root .an-kpi')].map(k => k.innerText), tables: [...document.querySelectorAll('#opx-root .an-report-main table')].map(t => t.outerHTML), others: [...document.querySelectorAll('#opx-root .an-chart-card')].filter(c => c.dataset.chartId !== 'profit-margin').map(c => [c.dataset.chartId, c.outerHTML]), filters: document.querySelector('#opx-root .an-filters')?.outerHTML || '', ui: [OPX.ui.analyticsFrom, OPX.ui.analyticsTo, OPX.state.outletId] }));
    return { kpi: s.kpi, tables: s.tables.map(hash), others: s.others.map(([i, h]) => [i, hash(h)]), filters: hash(s.filters), ui: s.ui }; };
  const detailOf = async (chartId) => { await p.click(`#opx-root [data-chart-id="${chartId}"] .an-chart-head [data-act="analytics-detail"]`); await p.waitForTimeout(150); const t = await ev(() => document.querySelector('.modal')?.innerHTML || ''); await ev(() => OPX.closeModal && OPX.closeModal()); return t; };
  const allCharts = async () => { const res = {}; const ids = await ev(() => OPX.analytics.visibleDefinitions().map(d => d.id)); for (const id of ids) { await go('op-analytics-' + id); await ev(() => OPX.render()); const cs = await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card:not(.an-trend-card):not(.an-dd-card):not(.an-oe-card):not(.an-st-card):not([data-chart-id="grooming-contribution"]):not([data-chart-id="grooming-trend"]):not([data-chart-id="grooming-outlet"])')].map(c => [c.dataset.chartId, c.outerHTML])); res[id] = cs.filter(([c]) => c !== 'profit-margin').map(([c, h]) => [c, hash(h)]); } return res; }; /* NP-017: Diagram 05/06 Waste diuji di op-waste-accuracy-trend */ /* NP-019: Diagram 03 D13 diganti, diuji di op-shift-execution-rate */
  const csv = async () => ev(() => { let got = null; const keep = OPX.download; OPX.download = (n, d) => { got = n + '|' + d; }; try { OPX.actions['analytics-export']({ dataset: { id: 'pnl' } }); } finally { OPX.download = keep; } return got; });
  const geom = () => ev(([a, c]) => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top + scrollY), w: Math.round(b.width), h: Math.round(b.height) }; }; const inner = s => { const e = document.querySelector(s + ' .an-donut-layout'); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; }; return { d4: r(a), d5: r(c), d4inner: inner(a) }; }, [D4, D5]);

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni');

  if (CAPTURE) {
    const fx = { source: 'Hawk-Preview main f7632c3, 2 Dec 2026', filters: {}, allCharts: {}, access: {} };
    for (const k of Object.keys(FILTERS)) { await setF(k); fx.filters[k] = await pageSnap(); fx.filters[k].details = {}; for (const c of ['profit-contribution', 'profit-outlet', 'profit-trend', 'expense-outlet']) fx.filters[k].details[c] = hash(await detailOf(c)); fx.filters[k].csv = hash(await csv()); }
    await setF('oktAll'); fx.geom = await geom(); fx.allCharts = await allCharts();
    const accounts = await ev(() => OPX.accounts.map(a => a.id));
    for (const id of accounts) { await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-pnl'); await ev(() => OPX.render()); fx.access[id] = await ev(() => { const can = OPX.analytics.canViewDashboard('pnl'); const r = can ? OPX.analytics.records('finance', true) : []; return { can, outletId: OPX.state.outletId, outlets: [...new Set(r.map(x => x.outlet))].sort(), records: r.length, cards: [...document.querySelectorAll('#opx-root .an-chart-card')].map(c => c.dataset.chartId) }; }); }
    fs.writeFileSync(FX, JSON.stringify(fx, null, 1)); console.log('baseline ditulis', FX); await browser.close(); return;
  }
  const BL = JSON.parse(fs.readFileSync(FX, 'utf8'));
  if (BL.allCharts && BL.allCharts.grooming) BL.allCharts.grooming = BL.allCharts.grooming.filter(([c]) => c !== 'grooming-contribution' && c !== 'grooming-outlet' && c !== 'grooming-trend'); /* NP-021: Diagram 01 D13 diganti (diuji di op-shift-execution-trend) */ /* NP-020: Diagram 02 D13 diganti (diuji di op-shift-execution-outlet) */ /* NP-019: Diagram 03 D13 diganti (diuji di op-shift-execution-rate); Diagram 01/02 tetap dibandingkan */
  const money = v => nb(new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(v));
  const view = () => ev(sel => { const c = document.querySelector(sel); if (!c) return null; const q = s => c.querySelector(s); const ring = 2 * Math.PI * 74;
    return { idx: q('.an-widget-index')?.textContent, title: q('h3')?.textContent, reason: q('.an-margin')?.dataset.marginReason || null, empty: !!q('.an-empty-chart'),
      segs: [...c.querySelectorAll('.an-margin-seg')].map(s => ({ name: s.dataset.seg, frac: Number(s.getAttribute('stroke-dasharray').split(' ')[0]) / ring, color: s.getAttribute('stroke'), tip: s.querySelector('title').textContent })),
      center: [...c.querySelectorAll('.an-margin-donut text')].map(t => t.textContent).join(' '),
      info: q('.an-margin-info')?.innerText.replace(/\s+/g, ' ') || '',
      rows: [...c.querySelectorAll('.an-margin-row')].map(r => ({ k: r.dataset.row, name: r.querySelector('span').innerText.replace(/\s+/g, ' ').trim(), amt: r.querySelector('b').textContent, pct: r.querySelector('em').textContent, title: r.querySelector('b').title, neg: r.querySelector('b').classList.contains('neg') })),
      target: Object.fromEntries([...c.querySelectorAll('.an-margin-target > div')].map(d => [d.dataset.k, { v: d.querySelector('strong').textContent, cls: d.className, color: getComputedStyle(d.querySelector('strong')).color }])),
      status: q('.an-margin-status') ? { k: q('.an-margin-status').dataset.status, text: q('.an-margin-status').textContent.replace(/^[✓!]\s*/, ''), color: getComputedStyle(q('.an-margin-status')).color } : null,
      insight: q('.an-insight-slot')?.innerText.replace(/\s+/g, ' ') || '', meta: q('.an-chart-meta')?.innerText || '', text: c.innerText,
      progress: c.querySelectorAll('progress,[role="progressbar"],.an-outlet-progress,.progress').length }; }, D5);
  /* Fixture: ledger Finance diganti sementara. spec = {outlet:[revenue, expense]} pada bulan Oktober 2026. Net profit tetap dihitung dashboard (Revenue − Expense). */
  const withLedger = async (spec, fn, outlet = 'all', from = '2026-10-01', to = '2026-10-31') => {
    await ev(([spec]) => { const st = OPX.analytics.ensure(); window.__keepRecs = st.records; const tpl = st.records.find(r => r.group === 'finance'); const rows = Object.entries(spec).map(([o, [rev, exp]]) => ({ ...tpl, id: 'FX-M-' + o, outlet: o, date: '2026-10-31', status: 'verified', values: { ...tpl.values, revenue: rev, expense: exp, profitTarget: Math.round(rev * .35) } })); st.records = st.records.filter(r => r.group !== 'finance').concat(rows); }, [spec]);
    try { await setP(from, to, outlet); return await fn(); } finally { await ev(() => { OPX.analytics.ensure().records = window.__keepRecs; OPX.render(); }); } };
  const ink = 'rgb(43, 39, 33)';
  const redC = await ev(() => getComputedStyle(document.querySelector('.opx') || document.body).getPropertyValue('--red').trim());

  /* T01–T11 Oktober 2026, semua outlet (data demo) */
  await setF('oktAll');
  const v = await view(), g = await geom(), cards = await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card')].map(c => c.dataset.chartId));
  const kpi = await ev(() => [...document.querySelectorAll('#opx-root .an-kpi strong')].map(k => k.innerText.replace(/\s+/g, ' ')));
  ok('T01 Diagram 05 tersedia: "DIAGRAM 05" · "Net Profit Margin & Achievement", diagram ke-5 setelah Diagram 04', v && v.idx === 'DIAGRAM 05' && v.title === 'Net Profit Margin & Achievement' && same(cards, ['profit-contribution', 'profit-outlet', 'profit-trend', 'expense-outlet', 'profit-margin']), cards.join(','));
  ok('T02 Desktop: Diagram 05 di kanan Diagram 04, rata atas dan tinggi sama (D1); posisi & lebar D04 sama dengan main, isi visual D04 tidak berubah ukuran', g.d5.y === g.d4.y && g.d5.x > g.d4.x + g.d4.w && g.d5.h === g.d4.h && g.d5.w === g.d4.w && g.d4.x === BL.geom.d4.x && g.d4.y === BL.geom.d4.y && g.d4.w === BL.geom.d4.w && same(g.d4inner, BL.geom.d4inner), `D04 ${JSON.stringify(g.d4)} (main h ${BL.geom.d4.h}) · D05 ${JSON.stringify(g.d5)}`);
  ok('T03 Donut tepat 2 segmen (Expense oranye, Net Profit hijau tua); Revenue bukan segmen; proporsi = 65,43% / 34,57% dari Revenue', same(v.segs.map(s => s.name), ['Expense', 'Net Profit']) && same(v.segs.map(s => s.color), ['#dfa24d', '#065b2b']) && Math.abs(v.segs[0].frac - 304361100 / 465200000) < 1e-5 && Math.abs(v.segs[1].frac - 160838900 / 465200000) < 1e-5 && v.segs[0].tip.startsWith('Expense: ') && v.segs[1].tip.startsWith('Net Profit: '), v.segs.map(s => s.name + ' ' + s.frac.toFixed(5)).join(' · '));
  ok('T04 Tengah donut = Net Profit Margin aktual "34,57% Net Profit Margin"; bukan persentase pencapaian', v.center === '34,57% Net Profit Margin', v.center);
  ok('T05 Ringkasan keuangan: Revenue Rp 465,2 jt 100% · Expense Rp 304,4 jt 65,43% · Net Profit Rp 160,8 jt 34,57%; nominal = KPI existing; nilai penuh di tooltip', same(v.rows.map(r => [r.k, nb(r.amt), r.pct]), [['revenue', 'Rp 465,2 jt', '100%'], ['expense', 'Rp 304,4 jt', '65,43%'], ['profit', 'Rp 160,8 jt', '34,57%']]) && same(v.rows.map(r => nb(r.amt)), kpi.slice(0, 3).map(nb)) && same(v.rows.map(r => nb(r.title)), [465200000, 304361100, 160838900].map(money)) && /basis 100%/.test(v.rows[0].name), v.rows.map(r => r.amt + ' ' + r.pct).join(' / '));
  ok('T06 Target summary: Actual 34,57% · Target 35% · Gap −0,43 pp (merah); Actual & Target warna teks utama', v.target.actual.v === '34,57%' && v.target.target.v === '35%' && v.target.gap.v === '−0,43 pp' && /neg/.test(v.target.gap.cls) && v.target.actual.color === ink && v.target.target.color === ink && v.target.gap.color !== ink, JSON.stringify(v.target));
  ok('T07 Status "Target belum tercapai" berwarna merah (token --red) + teks, bukan warna saja', v.status && v.status.k === 'below' && v.status.text === 'Target belum tercapai' && v.status.color === 'rgb(182, 65, 56)' && redC === '#b64138', JSON.stringify(v.status));
  ok('T08 Insight dinamis di slot insight existing: "Target belum tercapai. Net Profit Margin masih kurang 0,43 poin persentase untuk mencapai target 35%."', v.insight.includes('Target belum tercapai. Net Profit Margin masih kurang 0,43 poin persentase untuk mencapai target 35%.') && /Insight simulasi/.test(v.insight), v.insight.slice(0, 150));
  ok('T09 Tidak ada Achievement Percentage, progress bar, KPI tambahan, filter tambahan atau kontrol edit target', v.progress === 0 && !/pencapaian|achievement %|achievement percentage/i.test(v.text.replace('Net Profit Margin & Achievement', '').replace(/NET PROFIT MARGIN & ACHIEVEMENT/i, '')) && (await ev(() => document.querySelectorAll('#opx-root .an-kpi').length)) === 4 && (await ev(s => document.querySelectorAll(s + ' input,' + s + ' select').length, D5)) === 0);
  const det = await detailOf('profit-margin'), detTxt = await ev(h => { const d = document.createElement('div'); d.innerHTML = h; return d.innerText; }, det);
  const rowsDet = await ev(h => { const d = document.createElement('div'); d.innerHTML = h; return [...d.querySelectorAll('[data-margin-detail] tr')].map(r => [...r.children].map(c => c.textContent.replace(/[\u00a0\u202f]/g, ' '))); }, det);
  ok('T10 Detail Diagram 05: nilai penuh Rp, rincian 4 outlet (37,00 / 35,50 / 34,00 / 32,50%) + total tertimbang 34,57% (bukan rata-rata 34,75%), gap & status, 4 catatan', rowsDet.length === 6 && same(rowsDet.slice(1, 5).map(r => r[5]), ['37,00%', '35,50%', '34,00%', '32,50%']) && same(rowsDet[5].slice(1, 8), [money(465200000), money(304361100), money(160838900), '65,43%', '34,57%', '−0,43 pp', 'Target belum tercapai']) && same(rowsDet.slice(1, 5).map(r => r[7]), ['Melampaui target', 'Melampaui target', 'Target belum tercapai', 'Target belum tercapai']) && /4 catatan/.test(detTxt) && /Target belum tercapai/.test(detTxt), rowsDet.map(r => r.slice(0, 1).concat(r.slice(5)).join(' ')).join(' | '));
  if (SHOTS) { await noToast(); await p.click(`${D5} .an-chart-head [data-act="analytics-detail"]`); await p.waitForTimeout(200); await p.locator('.modal').first().screenshot({ path: path.join(SHOTS, 'AFTER-04-detail.png') }); await ev(() => OPX.closeModal && OPX.closeModal()); }
  await p.click(`${D5} [data-act="analytics-standard"]`); await p.waitForTimeout(150);
  const std = await ev(() => ({ html: document.querySelector('.modal')?.innerHTML || '', inputs: document.querySelectorAll('.modal input,.modal select,.modal form').length })); await ev(() => OPX.closeModal && OPX.closeModal());
  ok('T11 "Lihat standar" Diagram 05: target tetap 35% hanya-baca (tanpa form/input), insight modal memakai data yang sama', /data-margin-standard/.test(std.html) && /35%/.test(std.html) && std.inputs === 0);
  if (SHOTS) { await rowShot('AFTER-01-diagram04-05-okt-all.png'); await noToast(); await p.screenshot({ path: path.join(SHOTS, 'AFTER-02-pnl-page.png'), fullPage: true }); await shot(D5, 'AFTER-03-diagram05-okt-all.png'); }

  /* T12 kasus perhitungan 9.1 (fungsi presentasi, presisi penuh) */
  const calc = await ev(() => { const f = OPX.analytics.profitMargin, M = 1e6; return [[465.2 * M, 304.4 * M, 160.8 * M], [100 * M, 65 * M, 35 * M], [100 * M, 60 * M, 40 * M], [100 * M, 100 * M, 0], [100 * M, 110 * M, -10 * M], [100 * M, 0, 100 * M], [0, 10 * M, -10 * M], [-100 * M, 10 * M, -110 * M], [null, 65 * M, 35 * M], [100 * M, 65 * M, null]].map(a => { const r = f(...a); return [r.margin === null ? null : Math.round(r.margin * 1e4) / 1e4, r.gap === null ? null : Math.round(r.gap * 1e4) / 1e4, r.status, r.reason]; }); });
  const exp = [[34.5658, -0.4342, 'below', null], [35, 0, 'achieved', null], [40, 5, 'above', null], [0, -35, 'below', null], [-10, -45, 'below', 'loss'], [100, 65, 'above', null], [null, null, null, 'revenue'], [null, null, null, 'revenue'], [null, null, null, 'missing'], [null, null, null, 'missing']];
  ok('T12 Kasus 9.1 (10 kasus): margin, gap pp, status & alasan sesuai (Below/Achieved/Above/Zero profit/Negatif/Zero expense/Revenue 0/Revenue negatif/Revenue hilang/Net Profit hilang)', same(calc, exp), JSON.stringify(calc));

  /* T13–T18 fixture tampilan */
  const M = 1e6, one = (rev, exp) => ({ CTR: [rev, exp] });
  const fxv = async (spec, name, outlet = 'all') => withLedger(spec, async () => { const x = await view(); if (SHOTS && name) await shot(D5, name); return x; }, outlet);
  const ach = await fxv(one(100 * M, 65 * M), 'AFTER-06-fixture-tercapai.png', 'CTR');
  ok('T13 Tepat 35%: 35,00% · 0,00 pp (tanpa tanda) · "Target tercapai" hijau · insight tercapai', ach.target.actual.v === '35,00%' && ach.target.gap.v === '0,00 pp' && ach.status.k === 'achieved' && ach.status.color === 'rgb(22, 132, 94)' && /pos/.test(ach.target.gap.cls) && ach.insight.includes('Target tercapai. Net Profit Margin telah mencapai target sebesar 35%.'), ach.target.gap.v + ' · ' + ach.status.text);
  const abv = await fxv(one(100 * M, 60 * M), 'AFTER-07-fixture-melampaui.png', 'CTR');
  ok('T14 Di atas target 40%: +5,00 pp hijau · "Melampaui target" · insight "melampaui target sebesar 5,00 poin persentase"', abv.target.actual.v === '40,00%' && abv.target.gap.v === '+5,00 pp' && abv.status.k === 'above' && abv.status.color === 'rgb(22, 132, 94)' && abv.insight.includes('Melampaui target. Net Profit Margin telah melampaui target sebesar 5,00 poin persentase.'), abv.target.gap.v);
  const lo = await fxv(one(100000, 65001), '', 'CTR'), hi = await fxv(one(100000, 64999), '', 'CTR');
  ok('T15 Presisi: 34,999% tampil 35,00% tetapi status "Target belum tercapai", gap −0,001 pp (bukan −0,00), insight menyebut pembulatan; 35,001% → Melampaui target +0,001 pp', lo.target.actual.v === '35,00%' && lo.status.k === 'below' && lo.target.gap.v === '−0,001 pp' && /kurang 0,001 poin persentase.*pembulatan/.test(lo.insight) && hi.status.k === 'above' && hi.target.gap.v === '+0,001 pp' && !/−0,00 pp/.test(lo.text + hi.text), lo.target.gap.v + ' / ' + hi.target.gap.v);
  const zp = await fxv(one(100 * M, 100 * M), '', 'CTR'), ze = await fxv(one(100 * M, 0), '', 'CTR');
  ok('T16 Zero profit (0,00% · −35,00 pp · donut 1 segmen Expense 100%) dan zero expense (100,00% · +65,00 pp · donut 1 segmen Net Profit); segmen nol tidak digambar', zp.target.actual.v === '0,00%' && zp.target.gap.v === '−35,00 pp' && same(zp.segs.map(s => s.name), ['Expense']) && Math.abs(zp.segs[0].frac - 1) < 1e-5 && ze.target.actual.v === '100,00%' && ze.target.gap.v === '+65,00 pp' && same(ze.segs.map(s => s.name), ['Net Profit']), zp.segs.length + '/' + ze.segs.length);
  const loss = await fxv(one(100 * M, 110 * M), 'AFTER-08-fixture-rugi.png', 'CTR');
  ok('T17 Net Profit negatif: tidak ada donut, keterangan rugi; nilai Rp −10 jt (merah), margin −10,00%, gap −45,00 pp, "Target belum tercapai"', loss.reason === 'loss' && loss.segs.length === 0 && /Rugi/.test(loss.info) && /−10,00%/.test(loss.info) && nb(loss.rows[2].amt) === 'Rp −10 jt' && loss.rows[2].neg && loss.rows[2].pct === '−10,00%' && loss.rows[1].pct === '110,00%' && loss.target.gap.v === '−45,00 pp' && loss.status.k === 'below', loss.info.slice(0, 80));
  const zr = await fxv(one(0, 10 * M), 'AFTER-09-fixture-revenue-nol.png', 'CTR'), nr = await fxv(one(-100 * M, 10 * M), '', 'CTR');
  ok('T18 Revenue nol / negatif: tidak ada donut & status; %, margin, gap = N/A; nominal tetap tampil; tidak ada pembagian nol (tanpa NaN/Infinity)', [zr, nr].every(x => x.reason === 'revenue' && x.segs.length === 0 && x.status.k === 'na' && x.target.actual.v === 'N/A' && x.target.gap.v === 'N/A' && x.rows.every(r => r.pct === 'N/A') && !/NaN|Infinity/.test(x.text)) && nb(zr.rows[1].amt) === 'Rp 10 jt' && nb(nr.rows[0].amt) === 'Rp −100 jt', zr.info.slice(0, 60));
  const negE = await fxv(one(100 * M, -5 * M), '', 'CTR');
  const mism = await withLedger(one(100 * M, 60 * M), async () => { await ev(() => { const A = OPX.analytics; window.__keepModel = A.model; A.model = id => { const m = window.__keepModel(id); if (id === 'pnl') m.charts.forEach(c => { if (c.margin) c.margin = A.profitMargin(100e6, 60e6, 30e6); }); return m; }; OPX.render(); }); try { const x = await view(); if (SHOTS) await shot(D5, 'AFTER-10-fixture-komposisi-tidak-valid.png'); return x; } finally { await ev(() => { OPX.analytics.model = window.__keepModel; }); } }, 'CTR');
  ok('T19 Komposisi tidak valid: Expense negatif dan 60 + 30 ≠ 100 jt → donut tidak dipaksakan 100%, keterangan selisih, nilai sumber tetap', negE.reason === 'negative-expense' && negE.segs.length === 0 && mism.reason === 'mismatch' && mism.segs.length === 0 && /tidak sama dengan Revenue/.test(mism.info) && nb(mism.rows[2].amt) === 'Rp 30 jt' && mism.rows[2].pct === '30,00%' && mism.rows[1].pct === '60,00%', mism.info.slice(0, 90));
  const agg = await fxv({ CTR: [100 * M, 60 * M], SHT: [300 * M, 210 * M] }, 'AFTER-11-fixture-agregasi.png');
  ok('T20 Agregasi All Outlet A 40% + B 30% = 130/400 = 32,50% (bukan rata-rata 35%), gap −2,50 pp, Target belum tercapai', agg.target.actual.v === '32,50%' && agg.target.gap.v === '−2,50 pp' && agg.status.k === 'below', agg.target.actual.v);

  /* T21 filter outlet & periode (data demo) */
  const outl = {}; for (const o of ['CTR', 'SHT', 'TRL', 'BSM']) { await setP('2026-10-01', '2026-10-31', o); const x = await view(); outl[o] = [x.target.actual.v, x.target.target.v, x.target.gap.v, x.status.k]; if (SHOTS && o === 'CTR') await shot(D5, 'AFTER-05-ubud-center.png'); }
  ok('T21 Filter outlet Oktober: Ubud 37,00% +2,00 · Shanti 35,50% +0,50 · Triloka 34,00% −1,00 · Bisma 32,50% −2,50; target tetap 35%', same(outl, { CTR: ['37,00%', '35%', '+2,00 pp', 'above'], SHT: ['35,50%', '35%', '+0,50 pp', 'above'], TRL: ['34,00%', '35%', '−1,00 pp', 'below'], BSM: ['32,50%', '35%', '−2,50 pp', 'below'] }), JSON.stringify(outl));
  await setF('janOkt'); const jo = await view(); if (SHOTS) await shot(D5, 'AFTER-12-jan-okt.png');
  await setF('sep'); const se = await view();
  await setP('2026-11-01', '2026-11-30', 'all'); const nov = await view(); if (SHOTS) await shot(D5, 'AFTER-13-nov-kosong.png');
  ok('T22 Filter periode: Jan–Okt Rp 4,1 M / 34,57% · Sep Rp 423,5 jt / 34,57%; Nov 2026 (tanpa ledger) → empty state existing, tanpa nilai lama/nol', nb(jo.rows[0].amt) === 'Rp 4,1 M' && jo.target.actual.v === '34,57%' && nb(se.rows[0].amt) === 'Rp 423,5 jt' && se.target.actual.v === '34,57%' && nov.empty && nov.rows.length === 0 && !nov.status && !/Rp 0|465,2/.test(nov.text), `${jo.rows[0].amt} · ${se.rows[0].amt} · nov empty ${nov.empty}`);

  /* T23 regresi: KPI, D01–D04 (NP-008, NP-009), tabel, Detail, CSV, filter identik dengan main */
  const diffs = [];
  for (const k of Object.keys(FILTERS)) { await setF(k); const s = await pageSnap(); ['kpi', 'others', 'filters', 'ui'].forEach(f => { if (!same(s[f], BL.filters[k][f])) diffs.push(k + ':' + f); }); for (const c of ['profit-contribution', 'profit-outlet', 'profit-trend', 'expense-outlet']) if (hash(await detailOf(c)) !== BL.filters[k].details[c]) diffs.push(k + ':detail:' + c); }
  ok('T23 Oktober, Oktober·Ubud, Jan–Okt, September: KPI, Diagram 01, 02 (label NP-008), 03 (YTD NP-009), 04, tabel, Detail D01–D04, ekspor CSV & filter global identik dengan main', diffs.length === 0, diffs.join(' '));
  await setF('oktAll');
  const np8 = await ev(() => document.querySelectorAll('#opx-root [data-chart-id="profit-outlet"] .an-data-label').length), np9 = await ev(() => ({ plot: !!document.querySelector('#opx-root [data-chart-id="profit-trend"] .an-ytd-plot'), lines: document.querySelectorAll('#opx-root [data-chart-id="profit-trend"] .an-ytd-series').length, total: !!document.querySelector('.an-ytd-total') }));
  ok('T24 NP-008 & NP-009 tetap: Diagram 02 12 label data; Diagram 03 YTD 4 garis tanpa kotak total', np8 === 12 && np9.plot && np9.lines === 4 && !np9.total, `${np8} label · ${JSON.stringify(np9)}`);
  const now = await allCharts(), cd = [];
  Object.keys(BL.allCharts).forEach(id => { if (!same(noBpD02(now[id]), noBpD02(BL.allCharts[id]))) cd.push(id); });
  let marginElsewhere = 0; for (const d of Object.keys(BL.allCharts)) { await go('op-analytics-' + d); await ev(() => OPX.render()); marginElsewhere += await ev(() => document.querySelectorAll('#opx-root .an-margin').length - document.querySelectorAll('#opx-root [data-chart-id="profit-margin"] .an-margin').length); }
  ok('T25 Semua diagram di 14 dashboard identik dengan main (selain Diagram 05 baru); varian margin hanya di P&L', cd.length === 0 && Object.keys(now).length === Object.keys(BL.allCharts).length && marginElsewhere === 0, cd.join(','));

  /* T26 akses 35 akun */
  const acc = await ev(() => OPX.accounts.map(a => a.id)), accDiff = []; let spv = null;
  for (const id of acc) { await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-pnl'); await ev(() => OPX.render());
    const a = await ev(() => { const can = OPX.analytics.canViewDashboard('pnl'); const r = can ? OPX.analytics.records('finance', true) : []; return { can, outletId: OPX.state.outletId, outlets: [...new Set(r.map(x => x.outlet))].sort(), records: r.length, cards: [...document.querySelectorAll('#opx-root .an-chart-card')].map(c => c.dataset.chartId) }; });
    const b = BL.access[id]; if (!b || a.can !== b.can || a.outletId !== b.outletId || !same(a.outlets, b.outlets) || a.records !== b.records || !same(a.cards.filter(c => c !== 'profit-margin'), b.cards) || (a.can && a.cards.length && !a.cards.includes('profit-margin'))) accDiff.push(id);
    if (a.can && a.outlets.length === 1 && a.outlets[0] === 'BSM' && !spv) { const x = await view(); const d = await detailOf('profit-margin'); spv = { id, v: x, rows: (d.match(/<tr>/g) || []).length, otherOutlet: /Ubud Center|Shanti|Triloka/.test(d) }; if (SHOTS) await shot(D5, 'AFTER-14-supervisor-bisma.png'); } }
  ok('T26 35 akun: akses P&L, scope & jumlah ledger sama dengan main; Diagram 05 ikut tampil bagi yang berhak; RBAC tidak berubah', acc.length === 35 && accDiff.length === 0, accDiff.join(','));
  ok('T27 Supervisor Bisma: Diagram 05 hanya Bisma (32,50% · −2,50 pp), Detail tanpa outlet lain', spv && spv.v.target.actual.v === '32,50%' && spv.v.target.gap.v === '−2,50 pp' && !spv.otherOutlet, spv && spv.id);
  await as('mgr-eni');

  /* T28 EN, T29 responsive, T30 konsol */
  await setF('oktAll'); await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300);
  const en = await view(); ok('T28 Mode EN: Diagram 05 tetap tampil dengan nilai sama', en && en.target.actual.v === '34,57%' && en.segs.length === 2, en && en.target.gap.v);
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.waitForTimeout(150);
    const r = await ev(([a, c]) => { const d4 = document.querySelector(a).getBoundingClientRect(), d5 = document.querySelector(c), b5 = d5.getBoundingClientRect(); const cut = [...d5.querySelectorAll('.an-margin-row b,.an-margin-row em,.an-margin-row span,.an-margin-target strong,.an-margin-status,.an-margin-donut svg')].some(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > b5.right + 1 || el.getBoundingClientRect().left < b5.left - 1); return { side: Math.abs(b5.top - d4.top) < 1 && b5.left > d4.right, below: b5.top >= d4.bottom - 1, sameH: Math.abs(b5.height - d4.height) < 1, cut, over: document.documentElement.scrollWidth > innerWidth + 1 }; }, [D4, D5]);
    if (!(r.side ? r.sameH : r.below) || r.cut || r.over) resp.push(n + ':' + JSON.stringify(r));
    out.push({ name: `info ${n}`, ok: true, info: r.side ? 'D05 di kanan D04, tinggi sama' : 'D05 di bawah D04' });
    if (SHOTS && (w === 390 || w === 1024)) await shot(D5, `AFTER-15-${n}.png`);
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T29 Laptop, tablet & mobile 390: berdampingan (tinggi sama) atau di bawah D04 sesuai grid existing; nilai tidak terpotong; tanpa scroll horizontal', resp.length === 0, resp.join(' '));
  ok('T30 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const real = out.filter(x => !/^info /.test(x.name));
  fs.writeFileSync(path.join(__dirname, 'op-pnl-margin-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: real.length - fail, fail, out }, null, 2));
  console.log(`\n${real.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
