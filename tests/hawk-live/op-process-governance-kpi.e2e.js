/* HAWK Operational · NP-HAWK-OP-DASHBOARD-006 Bisnis Proses D14: Total Bisnis Proses + Total Tata Kelola (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-process-governance-kpi.e2e.js
   Arahan Aji 29 Nov 2026 15:15 WITA: tampil visual dulu; korelasi data sumber menyusul (NP terpisah).
   Total Tata Kelola = SIMULASI berlabel. Approved rate, Processed, diagram, tabel, Data & verifikasi dibandingkan
   dengan baseline main 4c4f035 (fixtures/op-process-kpi-baseline.json). DATA DEMO. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-process-kpi-baseline.json'), 'utf8'));
const pick = c => ({ key: c.key, label: c.label, value: c.value, unit: c.unit, direction: c.direction, note: c.note });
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
  const model = () => ev(() => { const m = OPX.analytics.model('process'); return { cards: m.cards.map(c => ({ key: c.key, label: c.label, value: c.value, unit: c.unit, direction: c.direction, note: c.note, simulated: !!c.simulated })), charts: m.charts.map(c => [c.id, c.title, c.type, JSON.stringify(c.categories), JSON.stringify(c.series.map(s => [s.name, s.values]))]), tableCols: m.table.columns, tableRows: m.table.rows.length }; });
  const dom = () => ev(() => [...document.querySelectorAll('#opx-root .an-kpis .an-kpi')].map(k => { const r = k.getBoundingClientRect(); return { w: k.dataset.widget, label: k.querySelector('.an-kpi-label').textContent, shown: k.querySelector('.an-kpi-label').innerText, main: k.querySelector('strong').textContent, sub: k.querySelector('.an-kpi-sub').textContent, warm: k.querySelector('.an-kpi-icon').classList.contains('warm'), y: Math.round(r.top), x: Math.round(r.left) }; }));

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await go('op-analytics-process');

  /* struktur & tampilan */
  const d = await dom();
  ok('T01 (NP-BISNIS-PROSES-002: Tata Kelola disembunyikan) Tiga kartu urut: TOTAL BISNIS PROSES · APPROVED RATE · PROCESSED', d.map(x => x.shown).join('|') === 'TOTAL BISNIS PROSES|APPROVED RATE|PROCESSED' && d.map(x => x.w).join() === 'bp-total,approved,processed', d.map(x => x.shown).join(' | '));
  ok('T02 Desktop 1440: tiga kartu dalam satu baris', d.length === 3 && d.every(x => x.y === d[0].y));
  ok('T03 Teks pendukung Total Bisnis Proses sesuai NV', d[0].sub === 'Jumlah bisnis proses Approved dalam periode terpilih.', d[0].sub);
  ok('T04 Ikon Approved rate (warm) dan Processed (hijau) sama seperti sebelum', d[1].warm === true && d[2].warm === false);
  await shot('AFTER-01-kpi-desktop', '#opx-root .an-kpis'); await shot('AFTER-02-dashboard-full');

  /* nilai vs data sumber (hitung ulang independen) */
  const m = await model();
  const indep = await ev(() => { const rows = OPX.analytics.ensure().records.filter(r => r.group === 'process' && r.status === 'verified'); const by = {}; rows.forEach(r => (by[r.values.documentRef] = by[r.values.documentRef] || []).push(r)); return Object.values(by).filter(l => { l.sort((a, b) => a.date.localeCompare(b.date)); const f = l.find(x => x.values.state === 'Approved'); const upto = l.filter(x => x.date <= '2026-10-31'); return f && f.date >= '2026-10-01' && f.date <= '2026-10-31' && upto[upto.length - 1].values.state === 'Approved'; }).length; });
  ok('T05 Total Bisnis Proses Okt 2026 = jumlah Document ID unik Approved (hitung ulang dari sumber)', m.cards[0].value === indep && d[0].main === String(indep), `${m.cards[0].value} = ${indep}`);
  ok('T06 Data Tata Kelola (simulasi) tetap ada: hitungan Okt 2026 = 1, kartu tidak ditampilkan', await ev(() => OPX.analytics.governanceApprovedCount(OPX.analytics.GOVERNANCE_SIMULATION, '2026-10-01', '2026-10-31')) === 1 && !m.cards.some(c => c.key === 'governance-total'));
  ok('T07 Approved rate & Processed identik dengan main (rumus, penyebut, nilai, catatan)', JSON.stringify(m.cards.slice(1).map(pick)) === JSON.stringify(base.oktAll.cards.slice(1)), JSON.stringify(m.cards.slice(1).map(c => c.value)));
  ok('T08 Diagram 01 Document contribution identik dengan main (Diagram 02 diuji di op-bisnis-proses-diagram02)', JSON.stringify(m.charts[0]) === JSON.stringify(base.oktAll.charts[0]));
  /* NP-HAWK-OP-DASHBOARD-013 (17 Des 2026): kolom tabel sengaja diganti 6 kolom NP-013; jumlah baris (dokumen) tetap sama */
  ok('T09 Tabel pendukung: jumlah dokumen identik, kolom = 6 kolom NP-013', m.tableRows === base.oktAll.tableRows && JSON.stringify(m.tableCols.map(c => c.label || c)) === JSON.stringify(['Nama Dokumen','Tanggal Pengajuan','Tanggal Pengesahan','Divisi','Kategori','Status']), JSON.stringify(m.tableCols));
  const mods = {}; for (const w of ['approved', 'processed']) { await p.click(`.an-kpi[data-widget="${w}"]`); await p.waitForTimeout(120); mods[w] = await ev(() => document.querySelector('.modal')?.innerText); await ev(() => OPX.closeModal && OPX.closeModal()); }
  ok('T10 Detail Approved rate & Processed identik dengan main', mods.approved === base.modals.approved && mods.processed === base.modals.processed);
  const md = []; for (const w of ['bp-total']) { await p.click(`.an-kpi[data-widget="${w}"]`); await p.waitForTimeout(120); md.push(await ev(() => { const t = document.querySelector('.modal')?.innerText || ''; return !!t && !/NaN|undefined/.test(t); })); await ev(() => OPX.closeModal && OPX.closeModal()); }
  ok('T11 Detail kartu baru terbuka memakai pola existing (tanpa NaN/undefined)', md.every(Boolean));

  /* aturan perhitungan dengan fixture terpisah */
  const calc = await ev(() => {
    const A = OPX.analytics, R = (ref, date, state, created) => ({ date, createdAt: created || date + 'T09:00:00+08:00', values: { documentRef: ref, state } });
    const c = (rows, f, t) => A.processApprovals(rows, f, t).count;
    const res = {};
    res.one = c([R('BP1', '2026-10-05', 'Approved')], '2026-10-01', '2026-10-31');
    res.processed = c([R('BP1', '2026-10-05', 'Processed')], '2026-10-01', '2026-10-31');
    res.three = c([R('A', '2026-10-02', 'Approved'), R('B', '2026-10-03', 'Approved'), R('C', '2026-10-04', 'Approved')], '2026-10-01', '2026-10-31');
    res.dup = c([R('A', '2026-10-02', 'Approved'), R('A', '2026-10-02', 'Approved'), R('A', '2026-10-09', 'Approved')], '2026-10-01', '2026-10-31');
    res.outside = c([R('A', '2026-09-30', 'Approved')], '2026-10-01', '2026-10-31');
    res.createdInApprovedOut = c([R('A', '2026-10-10', 'Processed'), R('A', '2026-11-03', 'Approved')], '2026-10-01', '2026-10-31');
    res.createdOutApprovedIn = c([R('A', '2026-09-10', 'Processed'), R('A', '2026-10-03', 'Approved')], '2026-10-01', '2026-10-31');
    res.reapprovedNextPeriod = c([R('A', '2026-10-05', 'Approved'), R('A', '2026-11-05', 'Approved')], '2026-11-01', '2026-11-30');
    res.revoked = c([R('A', '2026-10-05', 'Approved'), R('A', '2026-10-20', 'Processed')], '2026-10-01', '2026-10-31');
    res.noRef = c([{ date: '2026-10-05', values: { state: 'Approved' } }], '2026-10-01', '2026-10-31');
    res.bounds = [c([R('A', '2026-10-01', 'Approved')], '2026-10-01', '2026-10-31'), c([R('A', '2026-10-31', 'Approved')], '2026-10-01', '2026-10-31'), c([R('A', '2026-11-01', 'Approved')], '2026-10-01', '2026-10-31')];
    const bp = [R('BP1', '2026-10-10', 'Approved'), R('BP2', '2026-10-20', 'Approved'), R('BP3', '2026-11-05', 'Approved'), R('BP4', '2026-11-10', 'Approved')], gov = [{ id: 'TK1', state: 'Approved', approvedAt: '2026-11-15' }, { id: 'TK1', state: 'Approved', approvedAt: '2026-11-15' }];
    res.cross = [['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30'], ['2026-10-01', '2026-11-30']].map(([f, t]) => [c(bp, f, t), A.governanceApprovedCount(gov, f, t)]);
    res.govNotApproved = A.governanceApprovedCount([{ id: 'TK1', state: 'Processed', approvedAt: '' }], '2026-10-01', '2026-12-31');
    return res;
  });
  ok('T12 BP: 1 Approved → 1; Processed → 0; 3 unik → 3', calc.one === 1 && calc.processed === 0 && calc.three === 3, JSON.stringify([calc.one, calc.processed, calc.three]));
  ok('T13 BP: catatan ganda / approval berulang Document ID sama → 1', calc.dup === 1);
  ok('T14 BP: approval di luar periode dikeluarkan; dibuat di periode tapi approved di luar → 0; dibuat di luar tapi approved di periode → 1', calc.outside === 0 && calc.createdInApprovedOut === 0 && calc.createdOutApprovedIn === 1);
  ok('T15 BP: approval ulang di periode berikutnya tidak dihitung lagi; kembali Processed → tidak dihitung; tanpa Document ID → tidak dihitung', calc.reapprovedNextPeriod === 0 && calc.revoked === 0 && calc.noRef === 0);
  ok('T16 Batas tanggal: 1 Okt & 31 Okt masuk, 1 Nov keluar', JSON.stringify(calc.bounds) === '[1,1,0]');
  ok('T17 Contoh lintas periode NP: Okt 2/0, Nov 2/1, Okt–Nov 4/1 (tata kelola duplikat dihitung sekali)', JSON.stringify(calc.cross) === '[[2,0],[2,1],[4,1]]' && calc.govNotApproved === 0, JSON.stringify(calc.cross));

  /* filter */
  await ev(() => { OPX.state.outletId = 'CTR'; OPX.save(); OPX.render(); }); await p.waitForTimeout(200);
  const ctr = await model(); const ctrInd = await ev(() => new Set(OPX.analytics.records('process').filter(x => x.values.state === 'Approved').map(x => x.values.documentRef)).size);
  ok('T18 Filter outlet CTR: Total BP mengikuti outlet; Approved rate, Processed, diagram identik dengan main', ctr.cards[0].value === ctrInd && JSON.stringify(ctr.cards.slice(1).map(pick)) === JSON.stringify(base.oktCTR.cards.slice(1)) && JSON.stringify(ctr.charts[0]) === JSON.stringify(base.oktCTR.charts[0]), `BP=${ctr.cards[0].value}`);
  await shot('AFTER-03-filter-CTR', '#opx-root .an-kpis');
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-01-01'; OPX.save(); OPX.render(); }); await p.waitForTimeout(200);
  const jan = await model();
  ok('T19 Jan–Okt 2026: Total BP 22; Approved rate, Processed, Diagram 01 identik dengan main', jan.cards[0].value === indep && JSON.stringify(jan.cards.slice(1).map(pick)) === JSON.stringify(base.janOkt.cards.slice(1)) && JSON.stringify(jan.charts[0]) === JSON.stringify(base.janOkt.charts[0]));
  await ev(() => { OPX.ui.analyticsFrom = '2026-09-01'; OPX.ui.analyticsTo = '2026-09-30'; OPX.save(); OPX.render(); }); await p.waitForTimeout(200);
  const sep = await model(); const sepDom = await dom();
  ok('T20 Periode tanpa data (Sep 2026): semua kartu indikator tidak tersedia ("—"), bukan angka palsu', sep.cards.every(c => c.value === null) && sepDom.every(x => x.main === '—'), sepDom.map(x => x.main).join(' '));
  await shot('AFTER-04-empty-sep', '#opx-root .an-kpis');
  await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.save(); OPX.render(); });

  /* Data & verifikasi */
  await p.click('#opx-root [data-act="analytics-tab"][data-id="entry"]'); await p.waitForTimeout(300);
  const et = await ev(() => { const t = document.querySelector('#opx-root').innerText; const i = t.indexOf('Dashboard\nData & verifikasi'); return t.slice(i, i + 3000 - (t.length > i + 3000 ? 0 : 0)); });
  ok('T21 Tab Data & verifikasi identik dengan main', et.slice(0, base.entryText.length) === base.entryText);
  await ev(() => { OPX.ui.analyticsTab = 'dashboard'; OPX.render(); });

  /* akses 35 akun */
  const bad = [];
  for (const a of Object.keys(base.access)) {
    await as(a); await go('op-analytics-process');
    const r = await ev(() => { const can = OPX.analytics.canViewDashboard('process'); const m = can ? OPX.analytics.model('process') : null; return [can, OPX.analytics.canEnter('process'), OPX.analytics.records('process').length, m ? [m.cards.find(c => c.key === 'approved').value, m.cards.find(c => c.key === 'processed').value] : null, m ? m.cards.length : 0]; });
    const b = base.access[a]; const exp = b[3] ? [b[3][1], b[3][2]] : null;
    if (r[0] !== b[0] || r[1] !== b[1] || r[2] !== b[2] || JSON.stringify(r[3]) !== JSON.stringify(exp) || (r[0] && r[4] !== 3)) bad.push(a + JSON.stringify(r));
  }
  ok(`T22 ${Object.keys(base.access).length} akun: akses, scope data, Approved rate & Processed sama dengan main; yang berhak melihat 3 kartu`, bad.length === 0, bad.slice(0, 3).join(' | '));

  /* EN + responsive */
  await as('mgr-eni'); await go('op-analytics-process');
  await p.click('.lang-tog [data-lang=en]'); await p.waitForTimeout(300);
  const en = await dom();
  ok('T23 Mode EN: tiga kartu tampil', en.length === 3 && en[0].shown === 'TOTAL BISNIS PROSES' && en[1].shown === 'APPROVED RATE', en.map(x => x.shown).join(' | '));
  await p.click('.lang-tog [data-lang=id]'); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-process');
    const r = await ev(() => { const cs = [...document.querySelectorAll('#opx-root .an-kpis .an-kpi')]; const rects = cs.map(c => c.getBoundingClientRect()); return { n: cs.length, cols: new Set(rects.map(x => Math.round(x.left))).size, overlap: rects.some((a, i) => rects.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)), clip: cs.some(c => [...c.querySelectorAll('strong,.an-kpi-label')].some(t => t.scrollWidth > t.clientWidth + 1)), over: document.documentElement.scrollWidth > innerWidth + 1 }; });
    resp.push(n + ':' + JSON.stringify(r)); if (r.n !== 3 || r.overlap || r.clip || r.over || (w <= 760 && r.cols !== 2)) resp.push('FAIL');
    await shot('AFTER-05-' + n, '#opx-root .an-kpis');
  }
  ok('T24 Tablet & mobile: 3 kartu (Tata Kelola disembunyikan, NP-BISNIS-PROSES-002), 2 per baris di ≤760 px (breakpoint existing), tanpa overlap/terpotong/scroll horizontal', !resp.includes('FAIL'), resp.join(' '));

  ok('T25 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-process-governance-kpi-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
