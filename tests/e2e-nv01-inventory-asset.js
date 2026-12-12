/* E2E — NP-HAWK-FINANCE-NV01-001: NV-01 dashboard Inventory & Asset PIC (role ASSET, Diana).
   Banner, Global Filter, 4 kartu, Inventory/Asset Overview + donut klik, AI Insight, rekonsiliasi angka vs modul tujuan,
   edge case stok/aset, filter BU/Outlet, Periode Custom, RBAC, role lain tidak berubah, responsive.
   Run: node tests/e2e-nv01-inventory-asset.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctxB.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()));
  const results = [];
  const ok = (name, cond, info) => {
    results.push({ name, ok: !!cond });
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !info ? '' : ' — ' + info));
  };
  const wait = (ms = 200) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const go = async (nv) => { await S((n) => { location.hash = '#/nv/' + n; HAWK.render(); }, nv); await wait(250); };
  const as = async (uid) => { await S((id) => { HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(200); };
  const shot = async (name, opts = {}) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true, ...opts });
    await h.evaluate((e) => e.remove());
  };
  const txt = (sel) => p.$eval(sel, (e) => e.innerText.trim()).catch(() => null);
  const num = async (sel) => +String(await txt(sel)).replace(/\D/g, '');
  const cardN = (cls) => num(`.nv1-card.${cls} .nv1-num`);
  const leg = (box, k) => p.$eval(`${box} .nv1-leg[data-k="${k}"] b`, (e) => +e.innerText.replace(/\D/g, ''));
  /* NV-40 untuk ASSET kini ber-pager (NP-HAWK-FINANCE-NV40-001): jumlah baris = total "dari N" di pager */
  const rows = (sel = '#view') => S((sel) => { const c = document.getElementById('nv40-count'); if (c && sel === '#view') { const m = c.innerText.match(/dari (\d+)/); return m ? +m[1] : 0; } return [...document.querySelectorAll(`${sel} table tbody tr`)].filter((tr) => !tr.querySelector('td.empty') && !tr.closest('.dv')).length; }, sel);
  const clickThen = async (sel) => { await p.click(sel); await wait(350); };
  const back = async () => { await go(1); };

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => { localStorage.clear(); HAWK.store.reset ? HAWK.store.reset() : null; });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));
  await go(1);

  /* ---------- IMP-01 banner ---------- */
  ok('IMP-01: banner "Selamat pagi, Diana"', (await txt('.nv1-hero h2')) === 'Selamat pagi, Diana');
  ok('IMP-01: label role "Inventory & Asset PIC"', (await txt('.nv1-role')) === 'Inventory & Asset PIC');
  ok('IMP-01: RBAC role tetap ASSET (label saja)', (await S(() => HAWK.store.state.users.find((u) => u.id === 'U-AST').role)) === 'ASSET' && (await S(() => HAWK.ROLE_LABEL.ASSET)) === 'Asset / Facility PIC');
  const viewText = await txt('#view');
  ok('05.8: tanpa Quick Actions / Register / MRF / Realisasi 7P / panel tugas', !(await p.$('.nv1-hero .btn')) && !/Register aset|Register Produk|MRF menunggu|MRF dalam pemenuhan|Realisasi 7P|Tugas terbaru|Tugas & approval/.test(viewText));
  ok('05.1: urutan Banner → Filter → Kartu → Overview → AI Insight', await S(() => { const ids = ['.nv1-hero', '#nv1-filter', '#nv1-cards', '.nv1-ovgrid', '#nv1-ai'].map((s) => document.querySelector(s)); return ids.every(Boolean) && ids.every((e, i) => !i || ids[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING); }));
  ok('Final command: tepat 4 kartu, 2 overview, 2 donut, 1 AI Insight', (await p.$$('.nv1-card')).length === 4 && (await p.$$('.nv1-ov')).length === 2 && (await p.$$('.nv1-donut')).length === 2 && (await p.$$('#nv1-ai')).length === 1);
  await shot('01-nv01-desktop');

  /* ---------- IMP-03 cards vs data ---------- */
  const exp = await S(() => {
    const s = HAWK.store.state, u = s.users.find((x) => x.id === 'U-AST');
    const t = HAWK.tasks(s, u);
    return { task: t.filter((x) => x.kind !== 'approval').length, appr: t.filter((x) => x.kind === 'approval').length, mt: s.maintenance.filter((m) => HAWK.selectors.MNT.MT_OPEN.includes(m.status)).length }; // NV-55: request belum selesai
  });
  ok(`IMP-03: Tugas Saya = ${exp.task}, Menunggu Persetujuan = ${exp.appr}`, (await cardN('c-task')) === exp.task && (await cardN('c-appr')) === exp.appr);
  ok('IMP-03: Pending Stock Opname = 0 (belum ada opname di demo — nol asli)', (await cardN('c-op')) === 0);
  ok(`IMP-03: Pending Maintenance = ${exp.mt} request`, (await cardN('c-mt')) === exp.mt);

  /* ---------- IMP-04 inventory ---------- */
  ok('IMP-04: Total Stock Items 25 (gudang × item) & nilai Rp 28.943.000', (await num('#nv1-inv-items b')) === 25 && (await txt('#nv1-inv-value b')) === 'Rp 28.943.000');
  const st = {}; for (const k of ['NORMAL', 'LOW', 'OUT', 'OVER', 'NEG']) st[k] = await leg('#nv1-inv', k);
  ok('IMP-04: 5 status, Normal 16 · Low 8 · Out 1 · Over 0 · Negatif 0', JSON.stringify(st) === JSON.stringify({ NORMAL: 16, LOW: 8, OUT: 1, OVER: 0, NEG: 0 }), JSON.stringify(st));
  ok('IMP-04: jumlah status = total (tanpa dobel)', Object.values(st).reduce((a, b) => a + b, 0) === 25);
  ok('IMP-04: angka tengah donut = total', (await p.$eval('#nv1-inv svg text', (e) => e.textContent)) === '25');

  /* ---------- IMP-05 asset ---------- */
  const ac = {}; for (const k of ['GOOD', 'MAINT', 'DAMAGED', 'INACTIVE']) ac[k] = await leg('#nv1-ast', k);
  ok('IMP-05: Total Assets 7, NBV Rp 104.830.446', (await num('#nv1-ast-count b')) === 7 && (await txt('#nv1-ast-nbv b')) === 'Rp 104.830.446');
  ok('IMP-05: Good 5 · Under Maintenance 0 · Damaged 1 · Inactive 1 (= total)', JSON.stringify(ac) === JSON.stringify({ GOOD: 5, MAINT: 0, DAMAGED: 1, INACTIVE: 1 }), JSON.stringify(ac));

  /* ---------- IMP-06 AI ---------- */
  const insN = (await p.$$('#nv1-ai .nv1-ins')).length;
  ok('IMP-06: maks 2 insight prioritas, berlabel kategori + urgensi', insN === 2 && (await S(() => [...document.querySelectorAll('#nv1-ai .nv1-ins')].every((e) => /Inventory|Asset/.test(e.innerText) && /Priority/.test(e.innerText)))));
  ok('IMP-06: tanpa tab All/Inventory/Asset & tanpa tombol aksi insight', !(await p.$('#nv1-ai .tabs')) && !(await p.$('#nv1-ai [data-a]')));
  await shot('06-ai-insight', { clip: await (await p.$('#nv1-ai')).boundingBox() }).catch(() => {});

  /* ---------- clickable detail + reconciliation ---------- */
  await clickThen('.nv1-card.c-task');
  ok('Klik Tugas Saya → NV-02 filter tugas, baris = kartu', (await S(() => location.hash)).startsWith('#/nv/2') && (await p.$('#nv2-list .tab.on[data-v="TASK"]')) && (await rows()) === exp.task); // NV02-001: filter kind = tab Tugas Saya
  await back();
  await clickThen('.nv1-card.c-appr');
  ok('Klik Menunggu Persetujuan → NV-02 filter approval, baris = kartu', /kind=approval/.test(await S(() => location.hash)) && (await rows()) === exp.appr);
  await shot('14-nv02-approval');
  await back();
  await clickThen('.nv1-card.c-op');
  ok('Klik Pending Stock Opname → NV-46 Inventory Accuracy Center tab Stock Opname, daftar belum selesai = 0', (await S(() => location.hash)).startsWith('#/nv/46') && (await S(() => (document.querySelector('.nv46-tabs .tab.on') || {}).dataset.v)) === 'SO' && (await S(() => document.querySelectorAll('.nv46-sorow').length)) === 0 && !/Akses dibatasi/.test(await txt('#view')));
  await back();
  await clickThen('.nv1-card.c-mt');
  ok('Klik Pending Maintenance → NV-55 filter belum selesai, baris = kartu', (await S(() => location.hash)).startsWith('#/nv/55') && (await S(() => document.querySelector('.nv55-tabs .tab.on').dataset.v === 'REQ' && document.getElementById('nv55-r-st').value === 'OPEN')) && (await S(() => { const m = /dari (\d+)/.exec((document.getElementById('nv55-count') || {}).innerText || ''); return m ? +m[1] : 0; })) === exp.mt);
  await shot('08-nv55-pending');
  await back();
  for (const k of ['NORMAL', 'LOW', 'OUT']) {
    await clickThen(`#nv1-inv .nv1-leg[data-k="${k}"]`);
    ok(`Legend ${k} → NV-40 status terfilter, baris = ${st[k]}`, (await S(() => location.hash)).startsWith('#/nv/40') && (await p.$eval('#nv40-m-st', (e) => e.value)) === k && (await rows()) === st[k], String(await rows()));
    if (k === 'LOW') await shot('09-nv40-low-stock');
    if (k === 'OUT') await shot('10-nv40-out-of-stock');
    await back();
  }
  await S(() => document.querySelector('#nv1-inv .nv1-seg[data-k="LOW"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); // klik pada cincin donut
  await wait(350);
  ok('Segmen donut Low → NV-40 Low (segmen bisa diklik)', (await p.$eval('#nv40-m-st', (e) => e.value)) === 'LOW' && (await rows()) === st.LOW);
  await S(() => { const e = document.querySelector('#nv40-m-st'); e.value = 'OUT'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(250);
  await back();
  await clickThen('#nv1-inv .nv1-leg[data-k="LOW"]');
  ok('Klik ulang dari NV-01 membuang filter lokal lama di NV-40', (await p.$eval('#nv40-m-st', (e) => e.value)) === 'LOW' && (await rows()) === st.LOW);
  await back();
  await clickThen('#nv1-inv-items');
  ok('Total Stock Items → NV-40 semua status, baris = 25', (await p.$eval('#nv40-m-st', (e) => e.value)) === '' && (await rows()) === 25);
  await back();
  for (const k of ['OVER', 'NEG']) {
    await clickThen(`#nv1-inv .nv1-leg[data-k="${k}"]`);
    ok(`Legend ${k} → NV-40 ${k}, 0 baris (nol asli)`, (await p.$eval('#nv40-m-st', (e) => e.value)) === k && (await rows()) === 0);
    await shot(k === 'OVER' ? '11-nv40-overstock' : '12-nv40-negative');
    await back();
  }
  for (const k of ['GOOD', 'DAMAGED', 'INACTIVE', 'MAINT']) {
    await clickThen(`#nv1-ast .nv1-leg[data-k="${k}"]`);
    ok(`Legend aset ${k} → NV-53 kondisi terfilter, baris = ${ac[k]}`, (await S(() => location.hash)).startsWith('#/nv/53') && /NV-01:/.test(await txt('.nv53-chip')) && (await rows()) === ac[k]); // NV-53 Asset Control Center: filter NV-01 tampil sebagai chip
    if (k === 'DAMAGED') await shot('13-nv53-damaged');
    await back();
  }
  await clickThen('#nv1-ast-nbv');
  ok('Net Book Value → NV-53 semua aset fisik tanpa Registered & Disposed (7), kartu Net Book Value tampil', /Semua aset fisik/.test(await txt('.nv53-chip')) && (await rows()) === 7 && /Net Book Value/.test(await txt('#nv53-rcards')), await txt('#nv53-rcards'));
  await back();
  await clickThen('#nv1-ai-all');
  ok('Lihat seluruh insight → NV-03 tab AI Insight (NV03-001 D11, menggantikan NV-58)', (await S(() => location.hash)).startsWith('#/nv/3') && !!(await p.$('.nv3-tabs .tab.on[data-v="INS"]')) && /Low Stock/.test(await txt('#view')) && /Overdue Maintenance/.test(await txt('#view')));
  await shot('15-nv03-insight');
  await back();
  await p.click('#nv1-ai .nv1-ins');
  await wait(300);
  ok('Klik item insight membuka detail kondisi di modul tujuan (NV03-001 D11)', /#\/nv\/(40|53|46)\?/.test(await S(() => location.hash)) && (await rows()) > 0);
  await S(() => HAWK.ui.closeDrawer && HAWK.ui.closeDrawer());
  await go(1);

  /* ---------- IMP-02 Global Filter ---------- */
  await p.selectOption('#nv1-bu', 'BU-ESS');
  await wait(300);
  ok('Filter BU Essence: kartu & overview ikut scope (stok 1, aset 1, maintenance 0)', (await num('#nv1-inv-items b')) === 1 && (await num('#nv1-ast-count b')) === 1 && (await cardN('c-mt')) === 0 && (await cardN('c-appr')) === 0);
  ok('Filter BU sinkron dengan topbar', (await p.$eval('#sel-bu', (e) => e.value)) === 'BU-ESS');
  ok('Outlet hanya milik BU terpilih', await S(() => [...document.querySelectorAll('#nv1-br option')].slice(1).every((o) => HAWK.selectors.buOf(HAWK.store.state, o.value) === 'BU-ESS')));
  await p.selectOption('#nv1-bu', 'BU-SPA');
  await wait(250);
  await p.selectOption('#nv1-br', 'BR-UBD');
  await wait(300);
  const ubd = { items: await num('#nv1-inv-items b'), assets: await num('#nv1-ast-count b'), mt: await cardN('c-mt'), appr: await cardN('c-appr') };
  ok('Filter Outlet JAENS Spa Center: stok 8, aset 2, maintenance 1, approval 1', JSON.stringify(ubd) === JSON.stringify({ items: 8, assets: 2, mt: 1, appr: 1 }), JSON.stringify(ubd));
  await clickThen('#nv1-inv .nv1-leg[data-k="LOW"]');
  const ubdLow = await rows();
  ok('Navigasi membawa Outlet: NV-40 Low hanya Spa Center & = legend', (await S(() => [...document.querySelectorAll('#view table tbody tr td:first-child')].filter((td) => !td.closest('.dv')).every((td) => /Center/.test(td.innerText)))) && ubdLow > 0);
  await back();
  ok('Kembali ke NV-01: BU & Outlet tetap', (await p.$eval('#nv1-bu', (e) => e.value)) === 'BU-SPA' && (await p.$eval('#nv1-br', (e) => e.value)) === 'BR-UBD' && (await leg('#nv1-inv', 'LOW')) === ubdLow);
  await p.selectOption('#nv1-bu', 'BU-OFC');
  await wait(250);
  ok('Ganti BU mengosongkan Outlet yang tidak cocok', (await p.$eval('#nv1-br', (e) => e.value)) === 'ALL');
  await p.selectOption('#nv1-per', 'CUSTOM');
  await wait(250);
  ok('Periode Custom menampilkan Start/End Date', !!(await p.$('#nv1-from')) && !!(await p.$('#nv1-to')) && /Isi tanggal/.test(await txt('#nv1-per-err')));
  await p.fill('#nv1-from', '2026-11-05'); await p.dispatchEvent('#nv1-from', 'change'); await wait(200);
  await p.fill('#nv1-to', '2026-11-01'); await p.dispatchEvent('#nv1-to', 'change'); await wait(250);
  ok('Validasi Custom: mulai > akhir ditolak', /tidak boleh setelah/.test(await txt('#nv1-per-err')));
  await p.fill('#nv1-to', '2026-11-07'); await p.dispatchEvent('#nv1-to', 'change'); await wait(250);
  ok('Custom valid: tanpa error, overview diberi label "periode tidak berlaku"', !(await p.$('#nv1-per-err')) && /periode Custom tidak berlaku/.test(await txt('#nv1-inv .nv1-asof')));
  await shot('02-filter-custom', { clip: await (await p.$('#nv1-filter')).boundingBox() }).catch(() => {});
  await p.selectOption('#nv1-per', 'MTD'); await wait(200);
  ok('MTD tersedia & label periode benar', /1 Nov 2026 – 8 Nov 2026/.test(await txt('#nv1-per-text')));
  await p.click('#nv1-reset'); await wait(300);
  ok('Reset Filter: All BU, All Outlet, Daily', (await p.$eval('#nv1-bu', (e) => e.value)) === 'ALL' && (await p.$eval('#nv1-br', (e) => e.value)) === 'ALL' && (await p.$eval('#nv1-per', (e) => e.value)) === 'DAILY' && (await num('#nv1-inv-items b')) === 25);

  /* ---------- edge cases (state DEMO sementara) ---------- */
  await S(() => {
    const s = HAWK.store.state;
    s.stock.push({ wh: 'WH-PST', item: 'BHP-001', onHand: -2, reserved: 0, min: 1, max: 5, bin: 'PST-A-09', _t: 1 });
    s.stock.push({ wh: 'WH-PST', item: 'BHP-002', onHand: 3, reserved: 0, min: 6, max: 4, bin: 'PST-A-09', _t: 1 });
    s.stock.push({ wh: 'WH-PST', item: 'BHP-004', onHand: 2, reserved: 0, min: null, max: null, bin: 'PST-A-09', _t: 1 });
    s.stock.push({ wh: 'WH-PST', item: 'BHP-005', onHand: 9, reserved: 0, min: 1, max: 5, bin: 'PST-A-09', _t: 1 });
    s.opnames = [
      { id: 'OP-T-1', wh: 'WH-UBD', date: '2026-10-01T09:00:00', status: 'COUNTING', lines: [{ item: 'BHP-001' }, { item: 'BHP-002' }, { item: 'BHP-003' }], history: [], _t: 1 },
      { id: 'OP-T-2', wh: 'WH-SHN', date: '2026-11-02T09:00:00', status: 'SUBMITTED', lines: [{ item: 'BHP-001' }], history: [], _t: 1 },
      { id: 'OP-T-3', wh: 'WH-TRK', date: '2026-11-03T09:00:00', status: 'APPROVED', lines: [{ item: 'BHP-001' }], history: [], _t: 1 },
    ];
    s.workOrders.unshift({ id: 'WO-T-1', mt: 'MT-T', asset: 'AST-SHN-0002', assignee: 'T', status: 'OPEN', parts: [], cost: 0, history: [], _t: 1 });
    s.workOrders.unshift({ id: 'WO-T-2', mt: 'MT-T2', asset: 'AST-UBD-0001', assignee: 'T', status: 'WAITING_PARTS', parts: [], cost: 0, history: [], _t: 1 });
    s.assets.push({ id: 'AST-T-DSP', name: 'Aset disposed uji', cat: 'Uji', org: 'BR-UBD', location: '-', acquired: '2020-01-01', cost: 1000000, life: 12, method: 'Garis lurus', status: 'DISPOSED', condition: 'Rusak', lastService: '2025-01-01', serviceIntervalDays: 999, history: [], _t: 1 });
    HAWK.render();
  });
  await wait(300);
  const st2 = {}; for (const k of ['NORMAL', 'LOW', 'OUT', 'OVER', 'NEG']) st2[k] = await leg('#nv1-inv', k);
  ok('Edge: stok negatif masuk Negative (bukan Out of Stock)', st2.NEG === 1 && st2.OUT === 1);
  ok('Edge: SOH > Max → Overstock', st2.OVER === 1);
  ok('Edge: Min > Max dan Min/Max kosong → belum diklasifikasi (tidak dianggap Normal), dilaporkan', st2.NORMAL === 16 && /2 record belum diklasifikasi/.test(await txt('#nv1-inv')));
  ok('Edge: SOH = Min dihitung Low (bukan Normal) — 8 baris termasuk 2 SOH = Min', st2.LOW === 8);
  ok('Edge: total item 29 = 5 kategori + 2 belum diklasifikasi', (await num('#nv1-inv-items b')) === 29 && Object.values(st2).reduce((a, b) => a + b, 0) + 2 === 29);
  ok('Edge: Pending Stock Opname = 2 dokumen (COUNTING + SUBMITTED; APPROVED tidak), bukan jumlah item', (await cardN('c-op')) === 2);
  await clickThen('.nv1-card.c-op');
  ok('NV-46 daftar belum selesai = 2 (termasuk dari periode lalu)', (await S(() => document.querySelectorAll('.nv46-sorow').length)) === 2);
  await shot('07-nv46-pending-opname');
  await back();
  const ac2 = {}; for (const k of ['GOOD', 'MAINT', 'DAMAGED', 'INACTIVE']) ac2[k] = await leg('#nv1-ast', k);
  ok('Edge: WO berjalan → Under Maintenance; aset rusak dengan WO tidak dobel (Maintenance menang)', ac2.MAINT === 2 && ac2.DAMAGED === 0 && ac2.GOOD === 4 && ac2.INACTIVE === 1, JSON.stringify(ac2));
  ok('Edge: aset DISPOSED tidak dihitung (total tetap 7)', (await num('#nv1-ast-count b')) === 7);
  await clickThen('#nv1-ast .nv1-leg[data-k="MAINT"]');
  ok('NV-53 Under Maintenance = 2 baris', (await rows()) === 2);
  await back();
  await clickThen('#nv1-inv .nv1-leg[data-k="NEG"]');
  ok('NV-40 Negative = 1 baris', (await rows()) === 1);
  await back();
  await S(() => {
    const s = HAWK.store.state;
    s.stock = s.stock.filter((x) => !x._t); s.opnames = []; s.workOrders = s.workOrders.filter((x) => !x._t); s.assets = s.assets.filter((x) => !x._t);
    HAWK.render();
  });
  await wait(250);
  ok('Data uji dibersihkan', (await num('#nv1-inv-items b')) === 25 && (await cardN('c-op')) === 0);

  /* ---------- display states ---------- */
  await S(() => { const s = HAWK.store.state; s._stockBak = s.stock; s.stock = s.stock.filter(() => false); HAWK.render(); });
  await wait(250);
  ok('Empty state: tanpa stok → 0 + pesan, donut netral', (await p.$('#nv1-inv-empty')) && (await num('#nv1-inv-items b')) === 0);
  await S(() => { HAWK.selectors._ss = HAWK.selectors.stockStatus; HAWK.selectors.stockStatus = () => { throw new Error('Simulasi gagal memuat data stok'); }; HAWK.store.state.stock = HAWK.store.state._stockBak; HAWK.render(); });
  await wait(250);
  ok('Error state: data gagal → pesan error, tidak ditampilkan 0', !!(await p.$('#nv1-error')) && !(await p.$('.nv1-card')));
  await S(() => { const s = HAWK.store.state; HAWK.selectors.stockStatus = HAWK.selectors._ss; delete HAWK.selectors._ss; s.stock = s._stockBak; delete s._stockBak; HAWK.render(); });
  await wait(250);
  ok('State pulih', (await num('#nv1-inv-items b')) === 25);

  /* ---------- RBAC ---------- */
  ok('RBAC: ASSET boleh lihat NV-46, tetap tidak bisa opname.start/approve', await S(() => HAWK.canSee('ASSET', 46) && !HAWK.api.can('opname.start', { role: 'ASSET' }) && !HAWK.api.can('opname.approve', { role: 'ASSET' })));
  ok('RBAC: hanya Supervisor Outlet (proxy Outlet, D9 NV-46) yang ditambahkan ke NV-46', await S(() => !HAWK.canSee('STAFF', 46) && HAWK.canSee('SUPERVISOR', 46) && !HAWK.canSee('PURCHASING', 46)));

  /* ---------- keyboard ---------- */
  ok('Aksesibilitas: kartu, total dan legend adalah <button> (bisa Tab/Enter)', await S(() => [...document.querySelectorAll('.nv1-card,.nv1-stat,.nv1-leg')].every((e) => e.tagName === 'BUTTON')));
  await p.focus('#nv1-inv .nv1-leg[data-k="OUT"]');
  await p.keyboard.press('Enter');
  await wait(350);
  ok('Enter pada legend membuka tujuan', (await S(() => location.hash)).startsWith('#/nv/40'));
  await back();

  /* ---------- responsive ---------- */
  for (const [w, h, name] of [[1440, 900, 'desktop'], [820, 1180, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h });
    await wait(300);
    const ov = await S(() => document.documentElement.scrollWidth - window.innerWidth);
    const cols = await S(() => getComputedStyle(document.querySelector('.nv1-cards')).gridTemplateColumns.split(' ').length);
    ok(`Responsive ${name} ${w}px: tanpa overflow horizontal, kartu ${cols} kolom`, ov <= 1 && (w >= 1200 ? cols === 4 : cols === 2), `overflow ${ov}, cols ${cols}`);
    if (name !== 'desktop') await shot('16-responsive-' + name);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await wait(200);

  /* ---------- other roles unchanged ---------- */
  await as('U-WHS'); await go(1);
  ok('Role Gudang: NV-01 lama tetap (quick actions + MRF + 7P), bukan dashboard ASSET', !(await p.$('.nv1')) && /MRF menunggu/.test(await txt('#view')) && /Realisasi 7P/.test(await txt('#view')) && !!(await p.$('.hero .btn')));
  await shot('17-other-role-warehouse');
  await as('U-OWN'); await go(1);
  ok('Role Owner: NV-01 eksekutif tetap', !(await p.$('.nv1')) && /Revenue YTD/.test(await txt('#view')));
  await as('U-FIN'); await go(1);
  ok('Role Finance: NV-01 tetap', !(await p.$('.nv1')) && /Revenue YTD/.test(await txt('#view')));
  await as('U-AST');

  ok('Tanpa error console / page', errs.length === 0, errs.join(' | '));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass} lulus, ${results.length - pass} gagal`);
  await b.close();
  process.exit(results.length === pass ? 0 : 1);
})();
