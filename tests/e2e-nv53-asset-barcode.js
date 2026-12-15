/* E2E — NP-HAWK-FINANCE-NV53-ASSET-IDENTIFICATION-001: Asset Barcode, Location Validation & Transfer Notice.
   Kode BU & kategori diisi manual (Kode Barcode), barcode otomatis KODEBU-KODEKAT-NNNN, generate individual & massal,
   cetak label 50×30 mm Code 128 (individual & massal, didekode ulang dengan ZXing bila tersedia), scan lookup (read-only),
   scan di Asset Opname (Match / Discrepancy / Duplicate / Not Found), notice transfer (Pending Approval → In Transit →
   Pending Confirmation → Completed), NV-54 / NV-04 / NV-02 / NV-03 (AOV) integrasi, RBAC. Seed tidak diubah (state browser direset).
   Run: node tests/e2e-nv53-asset-barcode.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
let zxingPath = null;
try { zxingPath = require.resolve('@zxing/library/umd/index.min.js'); } catch (e) { /* decoder opsional */ }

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
  const has = (sel) => S((q) => !!document.querySelector(q), sel);
  const modal = () => S(() => { const m = document.querySelector('.modal, #modal, [role="dialog"]'); return m ? m.innerText : ''; });
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const reg = async () => { await go(53, `?tab=REG&r=${Date.now()}`); };
  const st = () => S(() => JSON.parse(JSON.stringify(HAWK.store.state)));
  const bcOf = (id) => S((x) => (HAWK.store.state.assets.find((a) => a.id === x) || {}).barcode || null, id);

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); HAWK.printImpl = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await wait(200);

  console.log('Asset Register: kolom & indikator barcode (IMP-05, IMP-24)');
  await as('U-AST');
  await reg();
  const heads = await S(() => [...document.querySelectorAll('.nv53-tablecard table thead th')].map((t) => t.innerText.trim()));
  ok('Kolom Barcode setelah Asset Code; kolom lama tetap', heads[0] === 'Asset Code' && heads[1] === 'Barcode' && heads.includes('Acquisition Status') && heads.length === 19, heads);
  ok('Indikator: With 0 / Without 7; semua baris Not Generated', /Assets With Barcode\s*0/.test(await txt('#nv53-bc-with')) && /Assets Without Barcode\s*7/.test(await txt('#nv53-bc-without')) && (await S(() => document.querySelectorAll('.nv53-bcng').length)) === 7);
  ok('Tombol Scan / Generate Missing / Bulk Print / Kode Barcode tersedia untuk Asset PIC', (await has('#nv53-scan')) && (await has('#nv53-bc-genall')) && (await has('#nv53-bc-printall')) && (await has('#nv53-bc-codes')));
  ok('Status NOT GENERATED punya alasan (kode kategori belum diisi)', /Kode kategori "HVAC" belum diisi/.test(await S(() => document.querySelector('tr[data-asset="AST-UBD-0001"] .nv53-bcng').title)));
  await shot('01-register-before');

  console.log('Kode Barcode manual (BU default master, kategori manual)');
  await p.click('#nv53-bc-codes'); await wait(200);
  ok('Modal Kode Barcode: BU SPA / ESS / OFC dari master, 6 kategori belum diisi', /JAENS Spa\s*SPA\s*SPA/.test(await txt('#nv53-bcc-bu')) && (await S(() => document.querySelectorAll('#nv53-bcc-cat tbody tr').length)) === 6 && (await S(() => document.querySelectorAll('#nv53-bcc-cat [data-st="NONE"]').length)) === 6);
  const setCode = async (kind, key, code) => { const i = await S(([k, ky]) => [...document.querySelectorAll(`#nv53-bcc tr[data-kind="${k}"]`)].findIndex((r) => r.dataset.key === ky), [kind, key]); await p.fill(`#nv53-bcc-${kind}-${i}`, code); await p.click(`#nv53-bcc tr[data-kind="${kind}"][data-key="${key}"] button[data-a="bcSet"]`); await wait(250); };
  await setCode('CAT', 'HVAC', 'hvac');
  ok('Simpan kode kategori (huruf kecil → kapital), riwayat perubahan tercatat', /HVAC\s*HVAC/.test(await txt('#nv53-bcc-cat')) && (await st()).barcodeCodeHist[0].after === 'HVAC');
  await setCode('CAT', 'Peralatan Treatment', 'TRT');
  await setCode('CAT', 'Utilitas', 'TRT');
  ok('Kode dobel antar kategori ditolak', !(await st()).barcodeCodes.cat.Utilitas);
  for (const [k, c] of [['Utilitas', 'UTL'], ['Laundry', 'LDY'], ['Produksi', 'PRD']]) await setCode('CAT', k, c);
  await setCode('BU', 'BU-SPA', 'JS');
  ok('Kode BU diganti manual (SPA → JS) lewat UI', (await st()).barcodeCodes.bu['BU-SPA'] === 'JS');
  await shot('02-kode-barcode');
  await S(() => HAWK.ui.closeModal());

  console.log('Generate barcode (IMP-01/02/04)');
  await reg();
  const codesBefore = (await st()).assets.map((a) => a.id).join();
  await p.click('tr[data-asset="AST-UBD-0001"] button[data-a="bcGen"]'); await wait(250);
  ok('Generate individual → JS-HVAC-0001 tampil di tabel (Asset Code tetap)', (await bcOf('AST-UBD-0001')) === 'JS-HVAC-0001' && /JS-HVAC-0001/.test(await txt('tr[data-asset="AST-UBD-0001"]')));
  await p.click('#nv53-bc-genall'); await wait(200);
  ok('Konfirmasi bulk: 5 eligible, 1 dilewati (Furnitur tanpa kode)', (await txt('#nv53-genall-n')) === '5' && /Kode kategori "Furnitur" belum diisi/.test(await txt('#nv53-genall')));
  await shot('03-bulk-confirm');
  await p.click('#nv53-genall-ok'); await wait(300);
  const bcs = (await st()).assets.map((a) => a.barcode).filter(Boolean).sort();
  ok('Bulk: 6 barcode unik, format KODEBU-KODEKAT-NNNN, tanpa kode outlet / ruang', bcs.length === 6 && new Set(bcs).size === 6 && bcs.every((x) => /^(JS|ESS|OFC)-[A-Z0-9]{2,6}-\d{4,}$/.test(x)) && !bcs.some((x) => /UBD|SHN|TRK|BSM/.test(x)), bcs);
  ok('Urutan per BU×kategori: JS-TRT-0001/0002, ESS-PRD-0001, JS-HVAC-0001 tidak tertimpa', bcs.includes('JS-TRT-0001') && bcs.includes('JS-TRT-0002') && bcs.includes('ESS-PRD-0001') && (await bcOf('AST-UBD-0001')) === 'JS-HVAC-0001');
  ok('Asset Code tidak berubah', (await st()).assets.map((a) => a.id).join() === codesBefore);
  await p.click('#nv53-bc-genall'); await wait(200);
  ok('Generate ulang: 0 eligible, tombol nonaktif (tidak ada duplikat)', (await txt('#nv53-genall-n')) === '0' && (await S(() => document.getElementById('nv53-genall-ok').disabled)));
  await S(() => HAWK.ui.closeModal());
  const r = await call('U-AST', 'asset.register', { name: 'AC Split 1 PK Lobby', cat: 'HVAC', org: 'BR-SHN', plannedLocation: 'Lobby', qty: 1 });
  ok('Registrasi baru → barcode otomatis JS-HVAC-0002 (read-only), Asset Code AST-SHN-0003', r.ok && r.data.barcode === 'JS-HVAC-0002' && r.data.id === 'AST-SHN-0003');
  await reg();
  ok('Indikator: With 7 / Without 1 (Furnitur)', /Assets With Barcode\s*7/.test(await txt('#nv53-bc-with')) && /Assets Without Barcode\s*1/.test(await txt('#nv53-bc-without')));
  await p.click('#nv53-bc-without'); await wait(200);
  ok('Filter Without Barcode → hanya AST-BSM-0001', JSON.stringify(await S(() => [...document.querySelectorAll('tr.nv53-rrow')].map((x) => x.dataset.asset))) === '["AST-BSM-0001"]');
  await p.click('#nv53-bc-without'); await wait(200);
  await p.click('tr[data-asset="AST-UBD-0001"] button[data-a="edit"]'); await wait(200);
  ok('Edit master: barcode read-only (tanpa input), tampil JS-HVAC-0001', !(await has('input#nv53-e-bar')) && /JS-HVAC-0001/.test(await txt('#nv53-e-bar')));
  await S(() => HAWK.ui.closeModal());
  await shot('04-register-after');

  console.log('Cetak label (IMP-06, TC-11/12/13)');
  await p.click('tr[data-asset="AST-UBD-0001"] button[data-a="bcPrint"]'); await wait(200);
  const lbl = await txt('#nv53-lbls');
  ok('Label individual: JAENS ENTERPRISES, Barcode ID, nama aset, Asset Code; tanpa outlet / ruang', (await S(() => document.querySelectorAll('#nv53-lbls .nv53-lbl').length)) === 1 && /JAENS ENTERPRISES/.test(lbl) && /JS-HVAC-0001/.test(lbl) && /AC Split 1,5 PK/.test(lbl) && /AST-UBD-0001/.test(lbl) && !/Ubud|Ruang Treatment|Lantai/.test(lbl.replace('AC Split 1,5 PK — Ruang Treatment 3', '')));
  ok('Ukuran label 50 × 30 mm (≈189 × 113 px)', await S(() => { const r = document.querySelector('#nv53-lbls .nv53-lbl').getBoundingClientRect(); return Math.abs(r.width - 189) < 3 && Math.abs(r.height - 113) < 3; }));
  await shot('05-print-single');
  await p.click('#nv53-bc-doprint'); await wait(200);
  ok('Cetak → dialog print dipanggil, HAWK.lastPrint Code 128 50x30mm, identitas tidak berubah', (await S(() => window.__printed)) === 1 && JSON.stringify(await S(() => HAWK.lastPrint.codes)) === '["JS-HVAC-0001"]' && (await S(() => HAWK.lastPrint.symbology)) === 'CODE128-B' && (await bcOf('AST-UBD-0001')) === 'JS-HVAC-0001');
  await S(() => HAWK.ui.closeModal());
  await p.click('#nv53-bc-printall'); await wait(200);
  ok('Bulk print: 7 label (semua baris filter yang punya barcode)', (await S(() => document.querySelectorAll('#nv53-lbls .nv53-lbl').length)) === 7);
  await shot('06-print-bulk');
  await p.click('#nv53-bc-doprint'); await wait(200);
  ok('Bulk print: 7 kode dikirim ke print, reprint tidak membuat barcode baru', (await S(() => HAWK.lastPrint.codes.length)) === 7 && (await st()).assets.filter((a) => a.barcode).length === 7);
  await S(() => HAWK.ui.closeModal());
  const CODES = ['JS-HVAC-0001', 'ESS-PRD-0001', 'JS-TRT-0002', 'ABC-XY-10000'];
  if (zxingPath) {
    await p.addScriptTag({ path: zxingPath });
    const dec = await S(async (codes) => {
      const out = [];
      for (const c of codes) {
        const svg = HAWK.code128.svg(c, { module: 3, height: 90, quiet: 12 });
        const img = new Image();
        await new Promise((r) => { img.onload = r; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
        const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0);
        const src = new ZXing.HTMLCanvasElementLuminanceSource(cv);
        const rd = new ZXing.MultiFormatReader(); const hints = new Map(); hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.CODE_128]); rd.setHints(hints); out.push(rd.decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(src))).getText());
      }
      return out;
    }, CODES);
    ok('Label terbaca mesin: ZXing (decoder independen) mendekode Code 128 = Barcode ID', JSON.stringify(dec) === JSON.stringify(CODES), dec);
  } else console.log('  · ZXing tidak tersedia di NODE_PATH — dekode mesin NOT VERIFIED di run ini');

  console.log('Scan lookup (IMP-07/08/09/10) — read-only');
  const before = JSON.stringify((await st()).assets) + (await st()).audit.length;
  await p.fill('#nv53-scan', 'js-hvac-0001'); await p.press('#nv53-scan', 'Enter'); await wait(250);
  const kv = await txt('#nv53-sc-kv');
  ok('Scan → 10 field aset dari Asset Master (kode, barcode, nama, kategori, BU, outlet, ruang, kondisi, status, transfer)', ['Asset Code', 'Barcode ID', 'Asset Name', 'Asset Category', 'Current Business Unit', 'Current Outlet', 'Current Room / Location', 'Asset Condition', 'Asset Status', 'Current Transfer Status'].every((x) => kv.includes(x)) && /AST-UBD-0001/.test(kv) && /JAENS Spa Center \(Ubud\)/.test(kv));
  ok('Tanpa lokasi inspeksi dipilih → belum ada notice (lokasi tidak diasumsikan)', !(await has('#nv53-sc-notice')) && (await has('#nv53-sc-hint')));
  await p.selectOption('#nv53-sc-org', 'BR-SHN'); await wait(250);
  ok('Inspeksi di Shanti → LOCATION DISCREPANCY + lokasi terdaftar & aktual', (await S(() => document.getElementById('nv53-sc-notice').dataset.res)) === 'DISCREPANCY' && /LOCATION DISCREPANCY/.test(await txt('#nv53-sc-notice')) && /Registered Location[\s\S]*Ubud/.test(await txt('#nv53-sc-notice')) && /Actual Inspection Location[\s\S]*Shanti/.test(await txt('#nv53-sc-notice')));
  ok('Aksi lanjut: View Asset Detail / Location History / Check Asset Transfer', /View Asset Detail/.test(await txt('#nv53-sc-notice')) && /View Location History/.test(await txt('#nv53-sc-notice')) && /Check Asset Transfer/.test(await txt('#nv53-sc-notice')));
  await shot('07-scan-discrepancy');
  await p.selectOption('#nv53-sc-org', 'BR-UBD'); await wait(250);
  ok('Inspeksi di Ubud → LOCATION MATCH', (await S(() => document.getElementById('nv53-sc-notice').dataset.res)) === 'MATCH' && /LOCATION MATCH/.test(await txt('#nv53-sc-notice')));
  await p.fill('#nv53-sc-room', 'Gudang AC'); await p.press('#nv53-sc-room', 'Enter'); await wait(250);
  ok('Ruang berbeda (outlet sama) → catatan ruang berbeda', await has('.nv53-sc-room'));
  await S(() => HAWK.ui.closeModal());
  await p.fill('#nv53-scan', 'JS-NOPE-0001'); await p.press('#nv53-scan', 'Enter'); await wait(200);
  ok('Barcode tak dikenal → ASSET NOT FOUND', (await S(() => document.getElementById('nv53-sc-notice').dataset.res)) === 'NOT_FOUND');
  await S(() => HAWK.ui.closeModal());
  ok('Scan lookup tidak mengubah master / audit (tanpa transaksi)', JSON.stringify((await st()).assets) + (await st()).audit.length === before);

  console.log('Scan di Asset Opname (IMP-14, TC-27)');
  const oc = await call('U-AST', 'aop.create', { org: 'BR-SHN', pic: 'U-AST' });
  await call('U-AST', 'aop.start', { id: oc.data.id });
  const OID = oc.data.id;
  await as('U-AST');
  await go(53, `?tab=AOP&id=${OID}&r=${Date.now()}`);
  ok('Detail opname In Progress: bar scan tersedia, catatan BLOCKED lama hilang', (await has('#nv53-aop-scan')) && !/Barcode Discrepancy\s*BLOCKED/.test(await txt('#nv53-aop-detail')));
  const shn2 = await bcOf('AST-SHN-0002');
  const scan = async (c) => { await p.fill('#nv53-aop-scan', c); await p.press('#nv53-aop-scan', 'Enter'); await wait(250); };
  await scan(shn2);
  ok('Scan aset outlet ini → LOCATION MATCH; Physical Qty tetap kosong', (await S(() => document.getElementById('nv53-sc-notice').dataset.res)) === 'MATCH' && (await S((o) => HAWK.store.state.assetOpnames.find((x) => x.id === o).lines.find((l) => l.asset === 'AST-SHN-0002').physQty, OID)) === null);
  await scan(shn2);
  ok('Scan ganda → DUPLICATE SCAN, log tetap 1', (await S(() => document.getElementById('nv53-sc-notice').dataset.res)) === 'DUPLICATE' && (await S(() => document.querySelectorAll('#nv53-aop-scans tr.nv53-scrow').length)) === 1);
  await scan('JS-HVAC-0001');
  ok('Aset terdaftar di Ubud ditemukan di Shanti → LOCATION DISCREPANCY, temuan Open', (await S(() => document.getElementById('nv53-sc-notice').dataset.res)) === 'DISCREPANCY' && /Open — perlu investigasi/.test(await txt('#nv53-aop-scans')));
  await scan('JS-NOPE-0002');
  ok('Barcode tak dikenal di opname → ASSET NOT FOUND', (await S(() => document.getElementById('nv53-sc-notice').dataset.res)) === 'NOT_FOUND');
  await shot('08-opname-scan');
  ok('Lokasi terdaftar tidak berubah, tanpa transfer / adjustment otomatis', (await st()).assets.find((a) => a.id === 'AST-UBD-0001').org === 'BR-UBD' && !((await st()).assetTransfers || []).length && !((await st()).assetAdjustments || []).length);
  const tasks = await S((o) => HAWK.tasks(HAWK.store.state, HAWK.currentUser()).filter((t) => t.ref === o && t.kind === 'aopinv').map((t) => t.title), OID);
  ok('NV-02: satu tugas "Investigasi 1 Location Discrepancy" (tidak dobel)', tasks.length === 1 && /Investigasi 1 Location Discrepancy/.test(tasks[0]), tasks);
  const aov = await S(() => { const c = { s: HAWK.store.state, inScope: () => true, role: 'ASSET', user: HAWK.currentUser(), scope: { bu: 'ALL', br: 'ALL' }, L: {}, q: {} }; const x = HAWK.nv03Asset.insights(c).find((i) => i.key === 'AOV'); return x ? x.count : 0; });
  ok('NV-03 / NV-01 AI Insight: temuan scan masuk kategori AOV yang sudah ada (count 1)', aov === 1, aov);
  await p.click('#nv53-aop-scans button[data-a="scanRes"]'); await wait(200);
  await p.fill('#nv53-scr-reason', 'AC dipinjam sementara untuk event outlet');
  await p.click('#nv53-scr-ok'); await wait(250);
  ok('Reason & Evidence → Resolved; tugas hilang (lokasi tetap)', /Resolved/.test(await txt('#nv53-aop-scans')) && !(await S((o) => HAWK.tasks(HAWK.store.state, HAWK.currentUser()).some((t) => t.ref === o && t.kind === 'aopinv'), OID)) && (await st()).assets.find((a) => a.id === 'AST-UBD-0001').org === 'BR-UBD');

  console.log('Asset Transfer notice (IMP-11/12/13, TC-19..24)');
  const t = (await call('U-AST', 'atr.create', { asset: 'AST-UBD-0001', toOrg: 'BR-SHN', toLocation: 'JAENS Spa Shanti › Lobby', reason: 'Relokasi ke Shanti' })).data;
  await call('U-AST', 'atr.submit', { id: t.id });
  const lookup = async (code, org) => { await as('U-AST'); await go(53, `?tab=ATR&r=${Date.now()}`); await p.fill('#nv53-scan-t', code); await p.press('#nv53-scan-t', 'Enter'); await wait(200); await p.selectOption('#nv53-sc-org', org); await wait(250); return S(() => document.getElementById('nv53-sc-notice').dataset.res); };
  ok('Pending approval → PENDING TRANSFER APPROVAL (scan dari tab Transfer)', (await lookup('JS-HVAC-0001', 'BR-UBD')) === 'PENDING_APPROVAL' && new RegExp(t.id).test(await txt('#nv53-sc-notice')));
  await call('U-FIN', 'atr.decide', { id: t.id, decision: 'APPROVE' });
  ok('Approved → APPROVED TRANSFER', (await lookup('JS-HVAC-0001', 'BR-UBD')) === 'APPROVED');
  await call('U-SPV', 'atr.confirmOut', { id: t.id });
  ok('Transfer out, di asal → IN TRANSIT (origin, destination, out date, receiving status)', (await lookup('JS-HVAC-0001', 'BR-UBD')) === 'IN_TRANSIT' && /Origin[\s\S]*Ubud[\s\S]*Destination[\s\S]*Shanti/.test(await txt('#nv53-sc-notice')) && /Menunggu konfirmasi penerimaan/.test(await txt('#nv53-sc-notice')));
  ok('Di tujuan → PENDING TRANSFER CONFIRMATION (scan tidak mengonfirmasi)', (await lookup('JS-HVAC-0001', 'BR-SHN')) === 'PENDING_CONFIRMATION' && (await st()).assetTransfers.find((x) => x.id === t.id).status === 'IN_TRANSIT');
  await shot('09-transfer-pending-confirmation');
  ok('Outlet lain → TRANSFER EXCEPTION (bukan discrepancy biasa)', (await lookup('JS-HVAC-0001', 'BR-TRK')) === 'EXCEPTION');
  await S(() => HAWK.ui.closeModal());
  await as('U-AST');
  await go(54, `?id=AST-UBD-0001&r=${Date.now()}`);
  ok('NV-54: Barcode + View/Print, Transfer Status In Transit + ref', /JS-HVAC-0001/.test(await txt('#nv54-id')) && (await has('#nv54-bc-print')) && /In Transit/.test(await txt('#nv54-loc')) && (await txt('#nv54-tr-ref')) === t.id);
  await call('U-SPV2', 'atr.confirmIn', { id: t.id });
  ok('Lokasi terdaftar baru hanya setelah konfirmasi terima; barcode tetap', (await st()).assets.find((a) => a.id === 'AST-UBD-0001').org === 'BR-SHN' && (await bcOf('AST-UBD-0001')) === 'JS-HVAC-0001');
  ok('Transfer Completed: scan di lokasi baru → MATCH, di lokasi lama → DISCREPANCY', (await lookup('JS-HVAC-0001', 'BR-SHN')) === 'MATCH' && (await lookup('JS-HVAC-0001', 'BR-UBD')) === 'DISCREPANCY');
  await S(() => HAWK.ui.closeModal());
  await as('U-AST');
  await go(54, `?id=AST-UBD-0001&tab=LOC&r=${Date.now()}`);
  ok('NV-54 ?tab=LOC: Location History memuat transfer selesai', (await S(() => document.querySelector('.nv54-tabs .tab.on').dataset.v)) === 'LOC' && new RegExp(t.id).test(await txt('#view')));
  await shot('10-nv54-location-history');

  console.log('Pencarian & lintas modul (IMP-21/22)');
  await as('U-AST');
  await go(4);
  await p.fill('#nv4-q', 'JS-HVAC-0001'); await p.press('#nv4-q', 'Enter'); await wait(250);
  ok('NV-04: cari barcode → aset AST-UBD-0001 + lokasi terkini (Shanti)', /AST-UBD-0001/.test(await txt('#view')) && /Shanti/.test(await txt('#view')));
  await go(56, `?r=${Date.now()}`);
  ok('NV-56 dapat dibuka tanpa error setelah integrasi barcode', (await txt('#view')).length > 100);

  console.log('RBAC (TC-37)');
  await as('U-FIN');
  await reg();
  ok('Finance (NV-53 tampilan approval): tanpa Generate / Kode Barcode', !(await has('#nv53-bc-genall')) && !(await has('#nv53-bc-codes')) && !(await has('button[data-a="bcGen"]')));
  await go(54, `?id=AST-UBD-0001&r=${Date.now()}`);
  ok('Finance di NV-54: barcode tampil read-only + View/Print', /JS-HVAC-0001/.test(await txt('#nv54-id')) && (await has('#nv54-bc-print')) && !(await has('.nv54-grid input')));
  ok('Finance tidak dapat generate / set kode (engine)', (await call('U-FIN', 'asset.genBarcode', { id: 'AST-BSM-0001' })).error.code === 'FORBIDDEN' && (await call('U-FIN', 'bc.setCode', { kind: 'CAT', key: 'Furnitur', code: 'FUR' })).error.code === 'FORBIDDEN');

  ok('Tanpa error console / pageerror', errs.length === 0, errs.slice(0, 3));
  await b.close();
  const fail = results.filter((x) => !x.ok).length;
  console.log(`\nNV-53 Asset Barcode e2e: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
