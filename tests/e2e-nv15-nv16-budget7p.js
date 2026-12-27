/* NP-HAWK-FIN-BUDGET7P-001 — uji UI nyata NV-15 (parameter revenue-based) & NV-16 (7P Performance Overview).
   Jalankan: node tests/e2e-nv15-nv16-budget7p.js [folder-screenshot] */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const shotDir = process.argv[2] || path.join(require('os').tmpdir(), 'budget7p');
fs.mkdirSync(shotDir, { recursive: true });
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${n}${c || !x ? '' : ' — ' + x}`); };
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const S = (f, a) => p.evaluate(f, a);
  const wait = (t = 200) => p.waitForTimeout(t);
  const go = async (nv, uid) => { await S(([n, u]) => { if (u) HAWK.setUser(u, { tour: false }); location.hash = '#/nv/' + n; HAWK.render(); }, [nv, uid]); await wait(); };
  const txt = (sel) => p.innerText(sel);
  const out = (k) => txt(`#rb [data-o="${k}"]`);
  const shot = async (n) => { const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed{visibility:hidden!important}' }); await S(() => scrollTo(0, 0)); await wait(120); await p.screenshot({ path: path.join(shotDir, n + '.png'), fullPage: true }); await h.evaluate((e) => e.remove()); };
  const setV = async (sel, v) => { await p.fill(sel, String(v)); };
  const pctIn = (k, f = 'pct') => `#rb-alloc input[data-f="${f}"][data-k="${k}"]`;
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await S(() => localStorage.clear());
  await p.reload();
  await wait(400);

  /* NV-15 */
  await go(15, 'U-FIN');
  const order = await S(() => ['rb-filter', 'rb-target', 'rb-alloc', 'rb-dept', 'rb-profit', 'rb-status'].map((i) => document.getElementById(i)).every((e, i, a) => e && (!i || a[i - 1].compareDocumentPosition(e) & 4)));
  ok('NV-15: urutan Filter → Target → Alokasi & toleransi → Departemen → Proyeksi → Status', order);
  ok('Target revenue read-only (tidak ada input revenue), sumber NV-10', !(await p.$('#rb-target input:not([data-f="minNet"])')) && /NV-10/.test(await txt('#rb-target')));
  ok('Service Budget, Retail Budget dan proyeksi gabungan tampil terpisah', /Service Budget/.test(await txt('#rb-alloc')) && /Retail Budget/.test(await txt('#rb-alloc')) && /Combined Spa Net Profit/.test(await txt('#rb-profit')));
  ok('P7 = Profit (Finance Cost); Net Profit bukan baris alokasi', /P7 Profit \(Finance Cost\)/.test(await txt('#rb-alloc')) && !(await p.$('[data-rb="PROFIT"]')));
  await shot('nv15-spa');
  const promo = await out('bud-PROMOTION');
  await setV(pctIn('PEOPLE'), 40);
  ok('Ubah % People → budget & validasi langsung dihitung ulang tanpa kehilangan fokus', /7\.380\.000\.000/.test(await out('bud-PEOPLE')) && (await S(() => document.activeElement.dataset.k)) === 'PEOPLE' && (await out('bud-PROMOTION')) === promo, await out('bud-PEOPLE'));
  ok('Biaya > 70% → indikator target belum terpenuhi', /belum terpenuhi/.test(await txt('#rb-profit [data-o="valid"]')) && /belum disimpan/.test(await out('dirty')));
  await shot('nv15-spa-over70');
  await setV(pctIn('PEOPLE', 'tol'), 10);
  ok('Toleransi mengubah rasio maksimum, bukan budget', (await out('max-PEOPLE')) === '44%' && /7\.380\.000\.000/.test(await out('bud-PEOPLE')), await out('max-PEOPLE'));
  await p.click('[data-a="rbSave"]');
  await wait();
  ok('Simpan → tersimpan di draft yang sama (v1 Draft)', await S(() => { const b = HAWK.store.state.budgets.find((x) => x.id === 'BGT-2027-SPA'); return b.cfg.alloc.PEOPLE.pct === 40 && b.cfg.alloc.PEOPLE.tol === 10 && b.status === 'DRAFT' && b.version === 1; }) && /tersimpan/.test(await out('dirty')));
  await p.reload();
  await wait(400);
  await go(15, 'U-FIN');
  ok('Setelah reload nilai tetap', (await p.inputValue(pctIn('PEOPLE'))) === '40');
  await go(21);
  await S(() => { HAWK.ui.local[21].b = 'BGT-2027-SPA'; HAWK.render(); });
  ok('T7 NV-21: peringatan tampil, tombol Ajukan tetap aktif', /Peringatan/.test(await txt('#rb-warn')) && !!(await p.$('[data-a="submit"]:not([disabled])')));
  await shot('nv21-warning');
  await go(15);
  await setV(pctIn('PEOPLE'), 32.3);
  await p.click('[data-a="rbSave"]');
  await wait();
  const dep = '#rb-dept input[data-d="DP-UBD-TRT"]';
  await setV(dep, 90);
  ok('Departemen melebihi pagu ditandai', /melebihi pagu/i.test(await out('dtot')));
  await p.click('[data-a="rbSave"]');
  await wait();
  ok('Penyimpanan alokasi departemen > 100% ditolak', await S(() => HAWK.store.state.budgets.find((x) => x.id === 'BGT-2027-SPA').cfg.depts.PEOPLE.find((d) => d.dept === 'DP-UBD-TRT').pct !== 90));
  await p.click('[data-a="rbCancel"]');
  await wait();
  await setV(pctIn('PLACE'), '');
  ok('Input kosong → N/A, bukan NaN', /N\/A/.test(await out('bud-PLACE')) && !/NaN|Infinity/.test(await txt('#rb')));
  await setV(pctIn('PLACE'), 12);
  await p.selectOption('#rb-filter [data-ch="selB"]', 'BGT-2027-ESS');
  await wait();
  ok('S01 pindah ke Essence: tanpa Retail, minimum 16%, parameter Spa tidak terbawa', !/Retail/.test(await txt('#rb-alloc h4')) && /16%/.test(await txt('#rb-profit')) && /4,4%/.test(await txt('[data-rb="PLACE"]')) && !(await p.$('#rb input')));
  await shot('nv15-essence');
  await p.selectOption('#rb-filter [data-ch="rbFy"]', '2026');
  await wait();
  ok('FY2026: tidak direklasifikasi, tanpa form alokasi', /tidak direklasifikasi/.test(await txt('#rb')) && !(await p.$('#rb-alloc')));
  await p.selectOption('#rb-filter [data-ch="rbFy"]', '2027');
  await S(() => { HAWK.ui.local[15].b = 'BGT-2027-SPA'; HAWK.render(); });
  await p.selectOption('#rb-filter [data-ch="unit"]', 'BR-UBD');
  await wait();
  ok('Pilih outlet: basis mengikuti porsi outlet dan berlabel indikatif', /indikatif/.test(await txt('#rb-target')) && !/NaN/.test(await txt('#rb')));
  await go(15, 'U-BUM');
  ok('BU Manager hanya melihat parameter', !!(await p.$('#rb-alloc')) && !(await p.$('#rb input')) && !(await p.$('[data-a="rbSave"]')));

  /* NV-10 */
  await S(() => { HAWK.setUser('U-OWN', { tour: false }); location.hash = '#/nv/10'; HAWK.ui.local[10] = { fy: 2027 }; HAWK.render(); });
  await wait();
  await setV('#tg-t-TGT-2027-SPA', 4000000000);
  await p.click('[data-a="save"][data-p="TGT-2027-SPA"]');
  await wait();
  await go(15, 'U-FIN');
  await S(() => { HAWK.ui.local[15] = { b: 'BGT-2027-SPA' }; HAWK.render(); });
  ok('Rincian Retail di NV-10 mengalir ke NV-15, total Spa tetap 20,5 M', /16\.500\.000\.000/.test(await txt('#rb-target')) && /4\.000\.000\.000/.test(await txt('#rb-target')) && /20\.500\.000\.000/.test(await txt('#rb-target')));

  /* NV-16 */
  await go(16);
  ok('Tab lama dipertahankan dan drill-down tetap tab awal', (await p.$$('[data-tab="tab"]')).length === 3 && !!(await p.$('#p7-drill')));
  await p.click('[data-tab="tab"][data-v="alloc"]');
  await wait();
  ok('Tab Alokasi per budget tetap berfungsi', /Alokasi per unit/.test(await txt('#view')));
  await p.click('[data-tab="tab"][data-v="perf"]');
  await wait();
  const heads = await p.$$eval('#perf-table thead th', (h) => h.length);
  ok('Tabel utama 13 kolom, ringkasan 10 kartu', heads === 13 && (await p.$$('#perf-sum .kpi')).length === 10, String(heads));
  ok('Enterprise 7P: Core tanpa Spa Retail', /tanpa Spa Retail/.test(await txt('#perf-sum')));
  await shot('nv16-enterprise-7p');
  await p.click('[data-a="pfEnt"][data-v="FIN"]');
  await wait();
  ok('Enterprise Financial berlabel Combined — Before Intercompany Elimination', /Combined — Before Intercompany Elimination/.test(await txt('#perf-combined')) && !/Consolidated/i.test(await txt('#perf')));
  await shot('nv16-enterprise-financial');
  await p.selectOption('#p7-filters [data-k="bu"]', 'BU-SPA');
  await wait();
  ok('Spa: tiga pilihan performa', (await p.$$('[data-a="pfView"]')).length === 3 && /Revenue Service/.test(await txt('#perf-table')));
  ok('Status berupa teks (On Target / Over Tolerance)', /On Target/.test(await txt('[data-perf="PEOPLE"]')) && /Over Tolerance/.test(await txt('[data-perf="PROMOTION"]')));
  const sums = await S(() => { const s = HAWK.store.state; const u = s.users.find((x) => x.id === 'U-FIN'); const r = HAWK.P7.performance(s, u, { bu: 'BU-SPA', per: 'YTD' }); return HAWK.U.rp(Math.round(r.units[0].service.costA), { short: true }); });
  ok('Angka layar = engine 7P', (await txt('#perf-sum')).includes(sums), sums);
  await shot('nv16-spa-service');
  await p.click('[data-a="pfView"][data-v="RETAIL"]');
  await wait();
  ok('Retail: HPP target 55% vs aktual 56%, Within Tolerance', /55,00%/.test(await txt('#perf-table')) && /56,00%/.test(await txt('#perf-table')) && /Within Tolerance/.test(await txt('[data-perf="PRODUCT_RETAIL"]')));
  await shot('nv16-spa-retail');
  await p.click('[data-a="pfView"][data-v="TOTAL"]');
  await wait();
  ok('Total Spa: status Service tetap terlihat; biaya belum terpetakan jadi exception', /Status target Service/.test(await txt('#perf-svc-status')) && /belum terpetakan/.test(await txt('#perf-ex')));
  await shot('nv16-spa-total');
  /* S05: Service gagal, Retail untung */
  await S(() => { const s = HAWK.store.state; const u = s.users.find((x) => x.id === 'U-FIN'); const l = s.budgets.find((b) => b.id === 'BGT-2026-SPA').lines; l.find((x) => x.p === 'PEOPLE').baseActual = 6500000000; const x = HAWK.P7.performance(s, u, { bu: 'BU-SPA', per: 'YTD' }).units[0]; l.find((y) => y.p === 'PROFIT').baseActual += Math.round(x.unmapped); HAWK.render(); });
  await wait();
  ok('S05 di layar: Service Not Achieved walau Retail untung, total laba tampil', /Not Achieved/.test(await txt('#perf-svc-status')) && !/Pending/.test(await txt('#perf-total')), await txt('#perf-svc-status'));
  await p.click('[data-perf="PEOPLE"] [data-nav="23"]');
  await wait();
  ok('Detail Action membuka NV-23 dengan filter People & Spa', /nv\/23/.test(await S(() => location.hash)) && (await S(() => { const f = HAWK.ui.local._p7.f; return f.p + f.bu; })) === 'PEOPLEBU-SPA');
  await go(16, 'U-SPV');
  await p.click('[data-tab="tab"][data-v="perf"]').catch(() => {});
  await wait();
  ok('Supervisor: rasio N/A tanpa membuka revenue BU', !/NaN|undefined/.test(await txt('#perf')) && !/Rp 13,28 M/.test(await txt('#perf')));
  await go(16, 'U-HOD');
  await wait();
  ok('Head of Division: tidak ada error, pesan data tidak tersedia', !/Gagal menampilkan|NaN|undefined/.test(await txt('#view')));

  /* responsif */
  await go(16, 'U-FIN');
  for (const w of [390, 768, 1024]) {
    await p.setViewportSize({ width: w, height: 844 });
    const o = [];
    await go(20);
    const shell = Math.max(0, await S(() => document.documentElement.scrollWidth - innerWidth)); // lebar bawaan shell (NV-20 tidak diubah)
    for (const nv of [15, 16, 10]) { await go(nv); o.push(await S(() => document.documentElement.scrollWidth - innerWidth)); }
    ok(`Responsif ${w}px tanpa overflow tambahan dari shell (NV-15, NV-16, NV-10)`, o.every((x) => x <= shell), `${o.join()} shell ${shell}`);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await go(15);
  await shot('nv15-mobile');
  ok('Tanpa error JavaScript', !errs.length, errs.join(' | '));
  await br.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
