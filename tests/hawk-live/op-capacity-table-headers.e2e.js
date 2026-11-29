/* HAWK Operational · NP-HAWK-OP-DASHBOARD-005 Capacity & Productivity Summary: header kolom (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-capacity-table-headers.e2e.js
   Hanya teks header tabel yang tampil: "Utilisasi ruang" → "Occupancy Room", "Tidak hadir" → "Absensi".
   CSV, Detail baris, nilai, Diagram 01/02 dibandingkan dengan baseline main 65b0755 (fixtures/op-capacity-table-baseline.json). DATA DEMO. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-capacity-table-baseline.json'), 'utf8'));
const HEADS = ['Outlet', 'Jam layanan', 'Occupancy Room', 'Absensi', 'Detail'];
const SHOWN = ['OUTLET', 'JAM LAYANAN', 'OCCUPANCY ROOM', 'ABSENSI', 'DETAIL'];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (n, sel) => { if (!SHOTS) return; await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); if (sel) { const el = await p.$(sel); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, n + '.png') }); } else await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(300); await ev(() => { window.__dl = []; OPX.download = (n, c) => window.__dl.push([n, c]); }); };
  const snap = () => ev(() => { const m = OPX.analytics.model('capacity'); const t = document.querySelector('.an-detail-table');
    return { title: t.querySelector('h3').textContent, heads: [...t.querySelectorAll('thead th')].map(x => x.textContent), shown: [...t.querySelectorAll('thead th')].map(x => x.innerText), rows: [...t.querySelectorAll('tbody tr')].map(r => [...r.querySelectorAll('td')].map(x => x.textContent)), foot: t.querySelector('.an-table-foot').innerText, cols: m.table.columns, data: m.table.rows,
      charts: m.charts.map(c => [c.id, c.title, c.type, c.unit, JSON.stringify(c.categories), JSON.stringify(c.series.map(s => [s.name, s.color, s.values]))]), cards: m.cards.map(c => [c.key, c.label, c.value]) }; });
  const csv = async () => { await ev(() => { window.__dl = []; }); await p.click('.an-detail-table [data-act="analytics-export"]'); await p.waitForTimeout(100); return ev(() => window.__dl[0]); };
  const keysOnly = cols => cols.map(c => [c.key, c.label, c.unit || null]);

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await go('op-analytics-capacity');

  const s = await snap(), b = base.oktAll;
  ok('T01 Header tabel: OUTLET · JAM LAYANAN · OCCUPANCY ROOM · ABSENSI (urutan tetap, kolom Detail tetap)', JSON.stringify(s.heads) === JSON.stringify(HEADS) && JSON.stringify(s.shown) === JSON.stringify(SHOWN), s.shown.join(' | '));
  ok('T02 Judul tabel tetap "Capacity & productivity summary" (DATA PENDUKUNG)', s.title === b.title && await ev(() => document.querySelector('.an-detail-table .an-widget-index').textContent === 'DATA PENDUKUNG'), s.title);
  ok('T03 Kunci kolom, label sumber dan satuan tidak berubah (outlet, hours, utilization, absence)', JSON.stringify(keysOnly(s.cols)) === JSON.stringify(keysOnly(b.cols)), JSON.stringify(keysOnly(s.cols)));
  ok('T04 Nilai tabel Okt 2026 · semua outlet identik dengan main (tampil & data mentah)', JSON.stringify(s.rows) === JSON.stringify(b.rows) && JSON.stringify(s.data) === JSON.stringify(b.data) && s.foot === b.foot, s.rows.map(r => r.slice(0, 4).join(' ')).join(' / '));
  const thStyle = await ev(() => { const th = [...document.querySelectorAll('.an-detail-table thead th')]; const st = th.map(x => { const c = getComputedStyle(x); return [c.fontSize, c.fontWeight, c.color, c.backgroundColor, c.textAlign, c.textTransform].join(); }); return st.every(x => x === st[0]); });
  ok('T05 Gaya header seragam dengan kolom lain (tanpa styling tambahan)', thStyle);
  await shot('AFTER-01-table-desktop-ID', '.an-detail-table');

  const c1 = await csv();
  ok('T06 CSV identik byte-per-byte dengan main (header tetap "Utilisasi ruang", "Tidak hadir")', JSON.stringify(c1) === JSON.stringify(b.csv), c1 && c1[1].split('\r\n')[0]);

  await p.click('.an-detail-table .an-row-open[data-act="analytics-detail"] >> nth=0'); await p.waitForTimeout(150);
  const rd = await ev(() => document.querySelector('.modal')?.innerText); await ev(() => OPX.closeModal && OPX.closeModal());
  ok('T07 Detail baris tetap berfungsi dan isinya sama dengan main', rd === base.rowDetail);
  await p.fill('#analytics-table-query', 'Shanti'); await p.click('[data-act="analytics-search"]'); await p.waitForTimeout(150);
  const sr = await ev(() => [...document.querySelectorAll('.an-detail-table tbody tr')].map(r => r.innerText)); await ev(() => { OPX.ui.analyticsQuery = ''; OPX.render(); });
  ok('T08 Pencarian "Shanti" tetap menghasilkan baris yang sama', JSON.stringify(sr) === JSON.stringify(base.search), JSON.stringify(sr));
  const pg = await ev(() => [...document.querySelectorAll('.an-table-pagination button')].map(x => x.disabled));
  ok('T09 Pagination tetap (1 halaman, tombol nonaktif)', JSON.stringify(pg) === '[true,true]');
  await p.click('.an-detail-table [data-act="analytics-source"]'); await p.waitForTimeout(120);
  const src = await ev(() => document.querySelector('.modal')?.innerText.split('\n')[0]); await ev(() => OPX.closeModal && OPX.closeModal());
  ok('T10 Lihat sumber & riwayat tetap', src === base.source, src);

  const diag = {};
  for (const w of ['room-category', 'utility-composition']) {
    await p.click(`.an-chart-card[data-chart-id="${w}"] [data-act="analytics-detail"] >> nth=0`); await p.waitForTimeout(120); const d = await ev(() => document.querySelector('.modal')?.innerText); await ev(() => OPX.closeModal && OPX.closeModal());
    await p.click(`.an-chart-card[data-chart-id="${w}"] [data-act="analytics-insight"]`); await p.waitForTimeout(120); const i = await ev(() => document.querySelector('.modal')?.innerText); await ev(() => OPX.closeModal && OPX.closeModal());
    diag[w] = { detail: d, insight: i, html: await ev(w => document.querySelector(`.an-chart-card[data-chart-id="${w}"]`).outerHTML, w) };
  }
  const dEq = w => ['detail', 'insight', 'html'].every(k => diag[w][k] === base.diag[w][k]);
  ok('T11 Diagram 01 Room revenue by category identik dengan main (data, warna, HTML, Detail, Insight)', dEq('room-category') && JSON.stringify(s.charts[0]) === JSON.stringify(b.charts[0]));
  ok('T12 Diagram 02 Utility composition identik dengan main (judul, donut, legend, jam, %, Detail, Insight)', dEq('utility-composition') && JSON.stringify(s.charts[1]) === JSON.stringify(b.charts[1]));
  ok('T13 Diagram 03–04 dan KPI Capacity identik dengan main', JSON.stringify(s.charts.slice(2)) === JSON.stringify(b.charts.slice(2)) && JSON.stringify(s.cards) === JSON.stringify(b.cards));
  await shot('AFTER-02-diagram01-02', '.an-charts');

  await ev(() => { OPX.state.outletId = 'CTR'; OPX.save(); OPX.render(); }); await p.waitForTimeout(200);
  const ctr = await snap(), c2 = await csv();
  ok('T14 Filter outlet CTR: header baru, nilai & CSV identik dengan main', JSON.stringify(ctr.heads) === JSON.stringify(HEADS) && JSON.stringify(ctr.rows) === JSON.stringify(base.oktCTR.rows) && JSON.stringify(c2) === JSON.stringify(base.oktCTR.csv) && JSON.stringify(ctr.charts) === JSON.stringify(base.oktCTR.charts));
  await shot('AFTER-03-filter-CTR', '.an-detail-table');
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-01-01'; OPX.save(); OPX.render(); }); await p.waitForTimeout(200);
  const jan = await snap(), c3 = await csv();
  ok('T15 Periode Jan–Okt 2026: header baru, nilai & CSV identik dengan main', JSON.stringify(jan.heads) === JSON.stringify(HEADS) && JSON.stringify(jan.rows) === JSON.stringify(base.janOkt.rows) && JSON.stringify(c3) === JSON.stringify(base.janOkt.csv) && JSON.stringify(jan.charts) === JSON.stringify(base.janOkt.charts));
  await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.save(); OPX.render(); });

  await p.click('.lang-tog [data-lang=en]'); await p.waitForTimeout(300);
  const en = await ev(() => [...document.querySelectorAll('.an-detail-table thead th')].map(x => x.innerText));
  ok('T16 Mode EN: header OCCUPANCY ROOM dan ABSENSI', JSON.stringify(en) === JSON.stringify(SHOWN), en.join(' | '));
  await shot('AFTER-04-table-EN', '.an-detail-table');
  await p.click('.lang-tog [data-lang=id]'); await p.waitForTimeout(300);

  const others = await ev(() => OPX.analytics.definitions.filter(d => d.id !== 'capacity').map(d => d.id)); const hdr = [];
  for (const id of others) { const t = await ev(i => { const m = OPX.analytics.model(i); return (m.tables?.length ? m.tables : [m.table]).filter(Boolean).flatMap(t => t.columns).filter(c => c.header !== undefined).length; }, id); if (t) hdr.push(id); }
  ok('T17 Tidak ada tabel dashboard lain yang memakai header tampilan khusus', hdr.length === 0, hdr.join(','));

  const bad = [];
  for (const a of Object.keys(base.access)) {
    await as(a); await go('op-analytics-capacity');
    const r = await ev(() => ({ can: OPX.analytics.canViewDashboard('capacity'), heads: [...document.querySelectorAll('.an-detail-table thead th')].map(x => x.textContent).join('|'), rows: document.querySelectorAll('.an-detail-table tbody tr').length }));
    if (r.can !== base.access[a][0] || r.rows !== base.access[a][1] || (r.can && r.heads !== HEADS.join('|'))) bad.push(a + JSON.stringify(r));
  }
  ok(`T18 ${Object.keys(base.access).length} akun: akses & jumlah baris sama dengan main; yang berhak melihat header baru`, bad.length === 0, bad.slice(0, 3).join(' | '));

  await as('mgr-eni'); const resp = [];
  for (const [w, h, n] of [[1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-capacity');
    const r = await ev(() => ({ heads: [...document.querySelectorAll('.an-detail-table thead th')].map(x => x.innerText).join('|'), over: document.documentElement.scrollWidth > innerWidth + 1, clip: [...document.querySelectorAll('.an-detail-table thead th')].some(t => t.scrollWidth > t.clientWidth + 1) }));
    resp.push(n + ':' + JSON.stringify(r)); if (r.heads !== SHOWN.join('|') || r.over || r.clip) resp.push('FAIL');
    await shot('AFTER-05-' + n, '.an-detail-table');
  }
  ok('T19 Tablet 1024/768 & mobile 390: header lengkap, tanpa terpotong atau scroll horizontal halaman', !resp.includes('FAIL'), resp.join(' '));

  ok('T20 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-capacity-table-headers-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
