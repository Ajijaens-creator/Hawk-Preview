/* E2E — NP-HAWK-FINANCE-NV54-INTEGRATION-001: NV-54 Asset Information & Document Integration.
   NV-54 tetap read-only. Semua data diisi lewat sumber resmi yang sudah ada (NV-53 Edit master = asset.updateMaster,
   NV-53 Acquisition Tracking = asset.linkAcquisition, dokumen = asset.attachDoc) dan harus tampil otomatis di NV-54.
   Cek: identitas (barcode/brand/model/serial/spec/foto), vendor + PR/PO/GRN/Bill, garansi, 4 jenis dokumen,
   Not available (alasan tampil) vs Not applicable (akuisisi proyek tanpa PO), aset migrasi tanpa referensi rekaan,
   pencarian barcode (NV-54, NV-53, NV-04), export, tanpa form input di NV-54. Seed tidak diubah (state browser direset).
   Run: node tests/e2e-nv54-integration.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()));
  const results = [];
  const ok = (name, cond, info) => {
    results.push({ name, ok: !!cond });
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || info === undefined ? '' : ' — ' + JSON.stringify(info)));
  };
  const wait = (ms = 200) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const as = async (uid) => { await S((id) => { HAWK.ui.closeModal && HAWK.ui.closeModal(); HAWK.setUser(id, { tour: false }); HAWK.setScope('ALL', 'ALL'); HAWK.render(); }, uid); await wait(150); };
  const go = async (nv, qs = '') => { await S(([n, q]) => { HAWK.ui.closeModal(); location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(250); };
  const call = async (uid, op, payload) => { await as(uid); return S(([o, pl]) => { const res = HAWK.api.call(o, pl, HAWK.currentUser()); if (res.ok) HAWK.store.save && HAWK.store.save(); return { ok: res.ok, error: res.error, data: res.ok && res.data ? JSON.parse(JSON.stringify(res.data)) : null }; }, [op, payload]); };
  const txt = (sel) => S((q) => (document.querySelector(q) || {}).innerText || '', sel);
  const html = (sel) => S((q) => (document.querySelector(q) || {}).innerHTML || '', sel);
  const has = (sel) => S((q) => !!document.querySelector(q), sel);
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const pdf = 'data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK';
  const MIG = 'AST-UBD-0001';

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await wait(200);

  console.log('Baseline: aset migrasi tanpa data master (IMP-01)');
  await as('U-AST');
  await go(54, '?id=' + MIG);
  ok('NV-54 tanpa label BLOCKED di Asset Information', (await S(() => document.querySelectorAll('.nv54-grid .badge').length ? [...document.querySelectorAll('.nv54-grid .badge')].every((x) => !/BLOCKED/.test(x.innerText)) : true)) && !/BLOCKED/.test(await txt('.nv54-grid')));
  ok('Barcode belum dibuat → Not Generated + alasan tampil (bukan hanya tooltip)', /Barcode\s*Not Generated\s*Kode kategori "HVAC" belum diisi/.test(await txt('#nv54-id')));
  ok('Brand / Model / Specification kosong → alasan tampil', /Brand\s*Not available\s*Belum diisi/.test(await txt('#nv54-id')) && /Model\s*Not available\s*Belum diisi/.test(await txt('#nv54-id')));
  ok('Migrasi: PR/PO/Receiving/Bill = Not available (data sebelum sistem), bukan Not applicable, tanpa referensi rekaan', /PO Reference\s*Not available\s*Data akuisisi sebelum sistem/.test(await txt('#nv54-acq')) && !/Not applicable/.test(await txt('#nv54-acq')) && !/PO20|PR20|GR20|BL20/.test(await txt('#nv54-acq')));
  ok('Migrasi: Capitalization Reference tetap saldo awal migrasi', /Saldo awal migrasi\s*OPEN-AST-UBD-0001/.test(await txt('#nv54-acq')));
  ok('Garansi kosong → Not available + alasan; status = Not Available (bukan "tanpa garansi")', /Warranty Expiry Date\s*Not available\s*Tidak tercatat/.test(await txt('#nv54-war-kv')) && /bukan berarti tanpa garansi/.test(await txt('#nv54-war-kv')));
  ok('Dokumen: 4 jenis Not available + Asset Photo Not available', (await S(() => [...document.querySelectorAll('.nv54-grid .nv53-doct')].filter((d) => /Not available/.test(d.innerText)).length)) === 4 && /Asset Photo\s*Not available/.test(await txt('#nv54-docs')));
  await shot('01-before-master');

  console.log('Sumber resmi NV-53 Edit master → tampil otomatis di NV-54 (IMP-02/03)');
  const vendor = await S(() => HAWK.store.state.suppliers[0]);
  const wS = '2026-10-01', wE = '2027-10-01';
  await call('U-AST', 'bc.setCode', { kind: 'CAT', key: 'HVAC', code: 'HVAC' });
  const gb = await call('U-AST', 'asset.genBarcode', { id: MIG });
  ok('Barcode otomatis dari NV-53 (asset.genBarcode) = SPA-HVAC-0001', gb.ok && gb.data.generated[0].barcode === 'SPA-HVAC-0001', gb.error);
  let r = await call('U-AST', 'asset.updateMaster', { id: MIG, changes: { brand: 'Daikin', model: 'FTKC25', serial: 'SN-INT-0001', spec: 'Split 1 PK R32', vendor: vendor.id, warrantyStart: wS, warranty: wE, warrantyProvider: 'PT Daikin Service', warrantyNotes: 'Kompresor 3 tahun', photos: [png] } });
  ok('asset.updateMaster (NV-53) sukses', r.ok, r.error);
  await go(54, '?id=' + MIG);
  const idT = await txt('#nv54-id');
  ok('Barcode / Brand / Model / Serial / Spec tampil dari Asset Master', /SPA-HVAC-0001/.test(idT) && /Daikin/.test(idT) && /FTKC25/.test(idT) && /SN-INT-0001/.test(idT) && /Split 1 PK R32/.test(idT) && !/Not available/.test(idT));
  ok('Vendor tampil dari Supplier Master', (await txt('#nv54-acq')).includes(vendor.name));
  const warT = await txt('#nv54-war-kv');
  ok('Garansi Start / Expiry / Provider / Notes tampil, Status terhitung (bukan Not Available)', warT.includes(await S((d) => HAWK.U.date(d), wS)) && warT.includes(await S((d) => HAWK.U.date(d), wE)) && /PT Daikin Service/.test(warT) && /Kompresor 3 tahun/.test(warT) && !/Not available/.test(warT) && /hari lagi/.test(warT));
  ok('Asset Photo tampil (thumbnail)', await has('#nv54-docs img.nv53-thumb'));

  r = await call('U-AST', 'asset.updateMaster', { id: MIG, changes: { warranty: '2027-12-31' } });
  await go(54, '?id=' + MIG);
  ok('Perubahan garansi di sumber langsung tersinkron ke NV-54', r.ok && (await txt('#nv54-war-kv')).includes(await S((d) => HAWK.U.date(d), '2027-12-31')));

  console.log('Dokumen pendukung lewat penyimpanan yang ada (asset.attachDoc) (IMP-05)');
  const types = await S(() => Object.keys(HAWK.selectors.ACQL.DOC_TYPES));
  let allOk = true;
  for (const t of types) { const x = await call('U-AST', 'asset.attachDoc', { id: MIG, type: t, file: { name: `${t.toLowerCase()}-int.${t === 'WARRANTY' ? 'png' : 'pdf'}`, data: t === 'WARRANTY' ? png : pdf } }); allOk = allOk && x.ok; }
  ok('4 jenis dokumen tersimpan (Invoice, Warranty Card, Receiving Evidence, Supporting Documents)', allOk && types.length === 4);
  await go(54, '?id=' + MIG);
  ok('NV-54 menampilkan ke-4 dokumen otomatis (nama file + tautan)', await S((ts) => ts.every((t) => { const d = document.querySelector(`.nv54-grid .nv53-doct[data-t="${t}"]`); return d && d.querySelector('a[download]') && d.innerText.includes(t.toLowerCase() + '-int'); }), types));
  ok('NV-54 read-only: tanpa input file / tombol hapus dokumen / form di Asset Information', !(await has('.nv54-grid input')) && !(await has('.nv54-grid [data-a="docDel"]')) && !(await has('.nv54-grid textarea')) && !(await has('.nv54-grid select')));
  await shot('02-after-master-docs');

  console.log('Pencarian barcode (IMP-01)');
  await p.fill('#nv54-q', 'SPA-HVAC-0001'); await p.press('#nv54-q', 'Enter'); await wait(250);
  ok('NV-54: cari barcode → 1 aset cocok (AST-UBD-0001)', /1 aset cocok/.test(await txt('#view')) && (await S(() => [...document.querySelectorAll('#nv54-asset option')].filter((o) => o.value).map((o) => o.value).join()) === 'AST-UBD-0001'));
  await p.click('#nv54-reset'); await wait(200);
  await go(53, '?tab=REG');
  await S(() => { const el = document.getElementById('nv53-q'); el.value = 'SPA-HVAC-0001'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(250);
  ok('NV-53 Asset Register: cari barcode → aset ditemukan', (await txt('#view')).includes('AST-UBD-0001'));
  await go(4);
  await p.fill('#nv4-q', 'SPA-HVAC-0001'); await p.press('#nv4-q', 'Enter'); await wait(250);
  const g = await txt('#view');
  ok('NV-04 Global Search: cari barcode aset → hasil Aset AST-UBD-0001 (sebelumnya tidak ditemukan)', g.includes('AST-UBD-0001'));

  console.log('Aset baru: Acquisition Tracking (asset.linkAcquisition) → NV-54 (IMP-04)');
  r = await call('U-AST', 'asset.register', { name: 'Kursi Pedicure INT', cat: 'Peralatan Treatment', org: 'BR-UBD', plannedLocation: 'Lantai 1', qty: 1 });
  const NEW = r.data && r.data.id;
  ok('Register aset baru (Registered)', r.ok && r.data.status === 'REGISTERED', r.error);
  await go(54, '?id=' + NEW);
  ok('Belum ditautkan → PR/PO/Receiving/Bill Not available "Belum ditautkan"', /PO Reference\s*Not available\s*Belum ditautkan/.test(await txt('#nv54-acq')));
  const src = await S(() => { const s = HAWK.store.state; const po = s.pos.find((x) => x.id === 'PO20261000016'); const pr = ((po.lines[0].mrfRefs || [])[0] || {}).mrf || null; const g = s.grns.find((x) => x.po === po.id); const bl = s.bills.find((x) => x.po === po.id || (g && x.grn === g.id)); return { po: po.id, sup: po.supplier, pr, grn: g && g.id, bill: bl && bl.id }; });
  const link = { id: NEW, po: src.po, line: 0 };
  if (src.pr) link.pr = src.pr;
  if (src.grn) link.grn = src.grn;
  if (src.bill) link.bill = src.bill;
  r = await call('U-AST', 'asset.linkAcquisition', link);
  ok('linkAcquisition PO (+PR/GRN/Bill bila ada di data) sukses', r.ok, r.error);
  await go(54, '?id=' + NEW);
  const aq = await txt('#nv54-acq');
  ok('NV-54: PO Reference tampil otomatis dari tautan', aq.includes(src.po));
  ok('NV-54: PR / GRN / Bill tampil bila ditautkan, Not available bila tidak (tanpa rekaan)', (src.pr ? aq.includes(src.pr) : /PR Reference\s*Not available/.test(aq)) && (src.grn ? aq.includes(src.grn) : /Receiving Reference\s*Not available/.test(aq)) && (src.bill ? aq.includes(src.bill) : /Bill Reference\s*Not available/.test(aq)));
  ok('NV-54: Vendor otomatis = supplier PO', aq.includes(await S((id) => HAWK.selectors.supplierName(HAWK.store.state, id), src.sup)));
  r = await call('U-AST', 'asset.linkAcquisition', { id: NEW, unlink: true });
  r = await call('U-AST', 'asset.linkAcquisition', { id: NEW, project: 'PRJ-2026-03' });
  ok('linkAcquisition proyek tanpa PO sukses', r.ok, r.error);
  await go(54, '?id=' + NEW);
  const aq2 = await txt('#nv54-acq');
  ok('Akuisisi proyek tanpa PO → PR/PO/Receiving/Bill = Not applicable (bukan Not available)', (await S(() => document.querySelectorAll('#nv54-acq .nv54-nap').length)) === 4 && /PO Reference\s*Not applicable\s*Akuisisi proyek tanpa PO/.test(aq2));
  ok('Other acquisition source = proyek', aq2.includes('PRJ-2026-03'));
  await shot('03-project-not-applicable');

  console.log('Export (IMP-06)');
  await go(54, '?id=' + MIG);
  await p.click('#nv54-export'); await wait(300);
  const ex = await S(() => HAWK.lastExport);
  const rows = (ex && ex.data) || [];
  const f = (k) => (rows.find((x) => x[0] === k) || [])[1];
  ok('Export Asset Information: barcode, vendor, garansi lengkap, dokumen', f('Barcode') === 'SPA-HVAC-0001' && f('Vendor') === vendor.name && f('Warranty Provider') === 'PT Daikin Service' && f('Warranty Start') === wS && /invoice-int/.test(f('Invoice') || '') && f('PO Reference') === '', rows.slice(0, 3));

  console.log('Role lain tetap read-only');
  await as('U-FIN');
  await go(54, '?id=' + MIG);
  ok('Finance melihat data yang sama, tanpa input', (await txt('#nv54-id')).includes('SPA-HVAC-0001') && !(await has('.nv54-grid input')));

  ok('Tanpa error console / pageerror', errs.length === 0, errs.slice(0, 3));
  await b.close();
  const fail = results.filter((x) => !x.ok).length;
  console.log(`\n${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
