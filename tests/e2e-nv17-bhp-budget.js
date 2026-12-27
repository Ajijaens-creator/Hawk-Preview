/* NP-HAWK-FINANCE-NV17-001 — uji UI nyata NV-17 (4 tab, filter global, toleransi, akses).
   Jalankan: node tests/e2e-nv17-bhp-budget.js [folder-screenshot] */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const shotDir = process.argv[2] || path.join(require('os').tmpdir(), 'nv17-bhp');
fs.mkdirSync(shotDir, { recursive: true });
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${n}${c || !x ? '' : ' — ' + x}`); };
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const S = (f, a) => p.evaluate(f, a);
  const wait = (t = 150) => p.waitForTimeout(t);
  const login = async (uid) => { await S((u) => { HAWK.setUser(u, { tour: false }); HAWK.ui.local[17] = {}; location.hash = '#/nv/17'; HAWK.render(); }, uid); await wait(250); };
  const tab = async (k) => { await p.click(`[data-tab="t"][data-v="${k}"]`); await wait(); };
  const flt = async (k, v) => { await p.selectOption(`#nv17-${k}`, String(v)); await wait(); };
  const txt = (sel) => p.innerText(sel);
  const kpi = (k) => txt(`[data-kpi="${k}"] .val`);
  const opts = (k) => S((id) => [...document.querySelectorAll(`#nv17-${id} option`)].map((o) => o.textContent), k);
  const fits = () => S(() => [...document.querySelectorAll('#nv17 .tbl-wrap')].every((e) => e.scrollWidth <= e.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth + 1);
  const shot = async (n) => { const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed{visibility:hidden!important}' }); await S(() => scrollTo(0, 0)); await wait(100); await p.screenshot({ path: path.join(shotDir, n + '.png'), fullPage: true }); await h.evaluate((e) => e.remove()); };
  const state = () => S(() => { const s = HAWK.store.state; return JSON.stringify([s.budgets, s.pos, s.mrfs, s.stock, s.ledger, s.journals, s.targets, s.itemBudgets]); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await S(() => localStorage.clear());
  await p.reload();
  await wait(400);

  await login('U-FIN');
  const before = await state();
  ok('Empat tab tampil, Budget Overview terbuka pertama', (await S(() => [...document.querySelectorAll('[data-tab="t"]')].map((e) => e.textContent).join('|'))) === 'Budget Overview|BHP Usage Plan|Purchase Plan|Actual & Variance' && !!(await p.$('#nv17-kpi')));
  ok('Filter global: 6 filter wajib', await S(() => ['fbu', 'floc', 'ffy', 'fkind', 'fcat', 'fver'].every((k) => document.getElementById('nv17-' + k))));
  ok('Sepuluh KPI', (await p.$$('#nv17-kpi .kpi')).length === 10);
  ok('KPI Spa 2026: Original 1,62 M, Flexible 1,33 M, ratio 10% dan 9,27%', (await kpi('original')) === 'Rp 1,62 M' && (await kpi('flexible')) === 'Rp 1,33 M' && (await kpi('ratio')) === '10,00%' && (await kpi('ratioActual')) === '9,27%');
  ok('Original dan Revised tampil berdampingan, commitment terpisah', /Original Budget[\s\S]*Revised Budget[\s\S]*Commitment \/ Outstanding/.test(await txt('#nv17')));
  ok('Budget Alert menandai outlet yang melewati toleransi', /Triloka/.test(await txt('#nv17-alert')));
  ok('Overview muat di 1440px', await fits());
  await shot('tab1-overview');
  await p.click('[data-a="toVar"]');
  await wait();
  ok('View Variance Detail membuka tab Actual & Variance', !!(await p.$('#nv17-variance')));
  ok('Selisih Original, Flexible, Standard dan ratio tampil', (await p.$$('#nv17-variance [data-var]')).length === 3 && /pp/.test(await txt('#nv17-ratio')));
  ok('Tanpa opname: Data Not Available, bukan nol', /Data Not Available/.test(await txt('#nv17-stock')));

  await tab('USE');
  ok('Usage Plan: kolom wajib', await S(() => { const h = [...document.querySelectorAll('#nv17-usage th')].map((e) => e.textContent); return ['Item Code', 'Item Name', 'BHP Classification', 'Business Unit', 'Outlet', 'Unit of Measure', 'Estimated Usage Quantity', 'Estimated Unit Cost', 'Estimated Total Cost'].every((x) => h.includes(x)); }));
  ok('Usage Plan muat di 1440px', await fits());
  await shot('tab2-usage-plan');
  await p.click('#nv17-usage [data-a="detail"]');
  await wait();
  ok('View Detail: histori treatment, ingredient, standard qty', /Histori treatment Agu 2026, Sep 2026, Okt 2026/.test(await txt('#modal-body')) && /Balinese Massage 60 menit[\s\S]*50 ml/.test(await txt('#modal-body')));
  await shot('tab2-detail');
  await p.keyboard.press('Escape');
  await p.click('[data-a="sub"][data-v="live"]');
  await wait();
  ok('Tampilan existing: item budget bulan berjalan tetap ada', /Item budget → MRF/.test(await txt('#nv17')) && !!(await p.$('[data-ch="br"]')));
  await p.selectOption('[data-ch="br"]', 'BR-SHN');
  await wait();
  ok('Pilihan cabang existing tetap bekerja', await S(() => HAWK.ui.local[17].br === 'BR-SHN'));
  await p.click('[data-a="sub"][data-v="plan"]');
  await wait();
  ok('Tampilan existing: rencana SKU FY2027 tetap ada', /SKU \/ item/i.test(await txt('#nv17')) && !!(await p.$('[data-a="openLine"]')));

  await tab('BUY');
  ok('Purchase Plan: kolom wajib', await S(() => { const h = [...document.querySelectorAll('#nv17-purchase th')].map((e) => e.textContent); return ['Item Code', 'Item Name', 'UoM', 'Estimated Usage', 'Stock on Hand', 'Outstanding Order', 'Target Ending Stock', 'Estimated Purchase Quantity', 'Estimated Unit Price', 'Estimated Purchase Cost'].every((x) => h.includes(x)); }));
  ok('Purchase Plan muat di 1440px', await fits());
  ok('Item tanpa data stok → N/A dengan alasan', /N\/A[\s\S]*belum terdaftar di stok/.test(await txt('#nv17-purchase')));
  ok('Tidak ada tombol yang membuat PR atau PO', !(await S(() => [...document.querySelectorAll('#nv17 button')].some((b) => /buat|ajukan|order|PO\b|PR\b/i.test(b.textContent)))));
  await shot('tab3-purchase-plan');
  await flt('fcat', 'OPEX');
  ok('Filter berlaku lintas tab; PO pusat tampil terpisah', /PO20261100001/.test(await txt('#nv17-central')) && !/PO20261100001/.test(await txt('#nv17-purchase')));
  await tab('OVR');
  ok('Operational Expense: Flexible & Standard N/A', (await kpi('flexible')) === 'N/A' && (await kpi('standard')) === 'N/A' && (await kpi('ratio')) === 'N/A');
  await flt('fcat', 'DIRECT');
  await flt('fbu', 'BU-ESS');
  ok('Essence: Standard HPP N/A dan TO VERIFY', (await kpi('standard')) === 'N/A' && /TO VERIFY/.test(await txt('#nv17-issues')));
  await flt('fbu', 'ALL');
  ok('Gabungan Spa + Essence: Standard tidak dijumlah parsial', (await kpi('standard')) === 'N/A' && (await kpi('original')) === 'Rp 3,72 M');
  await flt('fbu', 'BU-SPA');
  await flt('ffy', 2027);
  ok('FY2027: Original dari 15%, realisasi N/A, status belum disetujui', (await kpi('ratio')) === '15,00%' && (await kpi('actual')) === 'N/A' && /belum disetujui/.test(await txt('#nv17-issues')));
  await shot('tab1-fy2027');
  await flt('ffy', 2026);
  await flt('fkind', 'C');
  await flt('ffrom', 3);
  await flt('fto', 5);
  ok('Periode Custom Mar–Mei', /Custom · Mar–Mei 2026/.test(await txt('#nv17-filter')));
  await tab('USE');
  await p.click('[data-a="sub"][data-v="est"]');
  await wait();
  ok('Periode yang sudah lewat diarahkan ke bulan berjalan', /sudah lewat/.test(await txt('#nv17')));
  await p.click('[data-a="planPer"]');
  await wait();
  ok('Tombol pindah ke November 2026', /Monthly · Nov 2026/.test(await txt('#nv17-filter')) && !!(await p.$('#nv17-usage')));
  await flt('floc', 'BR-UBD');
  ok('Filter outlet membatasi baris', (await S(() => new Set([...document.querySelectorAll('#nv17-usage tbody tr')].map((r) => r.children[4].textContent)).size)) === 1);
  ok('Membuka semua tab dan filter tidak mengubah data transaksi', (await state()) === before);

  /* toleransi */
  await flt('fkind', 'YTD');
  await flt('floc', 'BR-TRK');
  await tab('VAR');
  const over = () => txt('#nv17-variance [data-var="shv"]');
  ok('Triloka vs Standard: Over Tolerance pada 5%', /Over Tolerance/.test(await over()));
  const bud = await S(() => JSON.stringify(HAWK.store.state.budgets));
  await p.click('[data-a="tol"]');
  await wait();
  await p.fill('#tol-pct', '10');
  await p.fill('#tol-note', 'Uji toleransi');
  await shot('tab4-tolerance');
  await p.click('[data-a="tolSave"]');
  await wait(250);
  ok('Toleransi 10%: status menjadi Within, budget tidak berubah', /Within Tolerance/.test(await over()) && (await S(() => JSON.stringify(HAWK.store.state.budgets))) === bud);
  await p.click('[data-a="tol"]');
  await wait();
  ok('Riwayat perubahan mencatat siapa dan nilai lama → baru', /Asri[\s\S]*5% → 10%[\s\S]*Uji toleransi/.test(await txt('#modal-body')));
  await p.keyboard.press('Escape');

  /* opname dengan selisih (dokumen existing NV-46) */
  await S(() => {
    const u = (id) => HAWK.store.state.users.find((x) => x.id === id);
    const call = (op, d, id) => { const r = HAWK.api.call(op, d, u(id)); if (!r.ok) throw new Error(op + ' ' + r.error.message); return r.data; };
    const o = call('iac.create', { wh: 'WH-UBD', type: 'SPECIAL', items: ['BHP-005'], date: '2026-11-08' }, 'U-AST');
    call('iac.start', { id: o.id }, 'U-AST');
    call('iac.submit', { id: o.id, counts: [9] }, 'U-AST');
    call('iac.review', { id: o.id }, 'U-AST');
  }).catch((e) => ok('Menyiapkan opname', false, e.message));
  await login('U-FIN');
  await tab('VAR');
  ok('Selisih opname tampil: −3, Pending Investigation', /-3[\s\S]*Pending Investigation/.test(await txt('#nv17-stock')), await txt('#nv17-stock'));
  await shot('tab4-actual-variance');
  await p.click('#nv17-stock tbody [data-nav="46"]');
  await wait(300);
  ok('Drill-down ke Stock Opname NV-46', /#\/nv\/46/.test(await S(() => location.hash)));

  /* akses */
  await login('U-SPV');
  ok('Supervisor: hanya outlet sendiri', (await opts('floc')).join() === 'JAENS Spa Center (Ubud)' && !(await p.$('#nv17-units')));
  await tab('VAR');
  ok('Supervisor tidak dapat mengatur toleransi', !(await p.$('[data-a="tol"]')));
  await login('U-BUM');
  ok('BU Manager Spa: tanpa Essence', (await opts('fbu')).join() === 'JAENS Spa');
  await login('U-BUE');
  ok('BU Manager Essence: hanya Essence', (await opts('fbu')).length === 1 && /Essence/.test((await opts('fbu'))[0]));
  await login('U-HOD');
  ok('Head Divisi di luar outlet: tidak ada data', /Tidak ada outlet Spa atau Essence/.test(await txt('#view')));
  await login('U-AOM');
  ok('Asisten Manager Operasional: revenue mengikuti batas akses existing', (await kpi('actualRev')) === 'N/A' && (await kpi('actual')) !== 'N/A');
  await login('U-TAX');
  await tab('VAR');
  ok('Finance selain Finance Manager tidak dapat mengatur toleransi', !(await p.$('[data-a="tol"]')));

  await p.setViewportSize({ width: 390, height: 844 });
  await login('U-FIN');
  for (const k of ['OVR', 'USE', 'BUY', 'VAR']) {
    await tab(k);
    ok(`Mobile 390px tab ${k}: halaman tidak melebar`, await S(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await shot('mobile-' + k.toLowerCase());
  }
  ok('Tidak ada error JavaScript', !errs.length, errs.slice(0, 3).join(' | '));
  await br.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
