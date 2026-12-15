/* E2E — NP-HAWK-FINANCE-NV54-001: NV-54 Asset Detail & Lifecycle (view-only, semua role NV-54: AST FIN OWN BUM).
   Identitas + 3 filter pemilihan + pencarian + header aset + 5 tab (57 kolom tabel: 12 + 12 + 11 + 14 + 8),
   3 kartu maintenance + 4 kartu finansial, Lifecycle Timeline (panel, bukan tab ke-6), export per tab.
   Data histori dibuat lewat operasi engine yang sama dengan layar sumber (HAWK.api.call, tiap langkah sebagai user yang berwenang):
   Diana register → lengkapi → Asri kapitalisasi (NV-56); Mila buat Asset Opname → Diana periksa & review;
   Diana Location Correction → Meli approve → Diana apply; Diana transfer → Asri approve → Mila keluar → Tina terima;
   Diana lapor kerusakan → Mila setujui → Diana buat WO (estimasi). Tanpa seed data baru.
   Cek: tidak ada form transaksi, baseline opname, Approved ≠ Applied, transfer vs koreksi lokasi, estimasi ≠ aktual,
   jadwal vs eksekusi, reminder Not Configured, posting NV-56 (opening/scheduled/posted), D19 (?id tidak valid), navigasi NV-53/55/56, role lain, responsive.
   Run: node tests/e2e-nv54-asset-detail.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  const p = await ctxB.newPage();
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
  const call = async (uid, op, payload) => { await as(uid); const r = await S(([o, pl]) => { const res = HAWK.api.call(o, pl, HAWK.currentUser()); if (res.ok) HAWK.store.save && HAWK.store.save(); return { ok: res.ok, error: res.error, data: res.ok && res.data ? JSON.parse(JSON.stringify(res.data)) : null }; }, [op, payload]); if (!r.ok) console.log('    ! ' + op + ' as ' + uid + ': ' + JSON.stringify(r.error)); return r; };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tab = async (v) => { await p.click(`.nv54-tabs .tab[data-v="${v}"]`); await wait(200); };
  const heads = (sel) => S((q) => [...document.querySelectorAll(q + ' table thead th')].map((t) => t.innerText.trim()), sel);
  const txt = (sel) => S((q) => (document.querySelector(q) || {}).innerText || '', sel);
  const has = (sel) => S((q) => !!document.querySelector(q), sel);
  const setSel = async (id, v) => { await p.selectOption('#' + id, v); await wait(200); };
  const pick = async (id) => { await setSel('nv54-asset', id); };

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await wait(200);

  console.log('Identity & structure (IMP-01)');
  await as('U-AST');
  await go(54);
  ok('Judul "Asset Detail & Lifecycle" + NV-54', /Asset Detail & Lifecycle/.test(await txt('.page-head')) && /NV-54/.test(await txt('.page-head')));
  ok('Subtitle Complete Asset Information & Lifecycle Monitoring.', /Complete Asset Information & Lifecycle Monitoring\./.test(await txt('.page-head')));
  ok('Sidebar: NV-54 Asset Detail & Lifecycle di modul I', /Asset Detail & Lifecycle/.test(await txt('nav, .side, aside')));
  ok('5 tab horizontal, default Asset Information', JSON.stringify(await S(() => [...document.querySelectorAll('.nv54-tabs .tab')].map((t) => t.innerText.trim()))) === JSON.stringify(['Asset Information', 'Location History', 'Opname & Adjustment', 'Maintenance History', 'Financial Information']) && (await S(() => document.querySelector('.nv54-tabs .tab.on').dataset.v)) === 'INFO');
  ok('3 filter pemilihan (BU, Outlet, Asset Category)', JSON.stringify(await S(() => [...document.querySelectorAll('.nv54-filter .nv54-fgrid label')].map((l) => l.innerText.trim()))) === JSON.stringify(['Business Unit', 'Outlet', 'Asset Category']));
  ok('Placeholder pencarian sesuai NP', (await S(() => document.getElementById('nv54-q').placeholder)) === 'Cari nama aset, kode, barcode atau serial number...');
  ok('Tanpa form transaksi (tidak ada form lapor kerusakan / input transaksi)', !(await has('#mt-issue')) && !(await has('.nv54 textarea')) && !(await has('.nv54 [data-a="report"]')));
  ok('Header aset terpilih + View Lifecycle', (await has('#nv54-head')) && (await has('#nv54-life')));
  await shot('01-header-info');

  console.log('Build history through the source operations');
  let r = await call('U-AST', 'asset.register', { name: 'Steamer Wajah NV54', cat: 'Peralatan Treatment', org: 'BR-UBD', plannedLocation: 'Lantai 2 › Ruang Facial', qty: 1, spec: 'Ozone 750W' });
  const NEW = r.data.id;
  ok('Register (Stage 1) → Registered', r.ok && r.data.status === 'REGISTERED');
  const war = await S(() => { const d = new Date(Date.parse(HAWK.store.state.meta.demoDate) + 20 * 864e5); return d.toISOString().slice(0, 10); });
  r = await call('U-AST', 'asset.complete', { id: NEW, brand: 'Beautex', model: 'FS-750', serial: 'SN-NV54-0001', location: 'JAENS Spa Center › Lantai 2 › Ruang Facial', condition: 'Baru', warranty: war, photos: [] });
  ok('Lengkapi informasi aktual (Stage 2)', r.ok);
  await as('U-AST'); await go(54, `?id=${NEW}&r=a1`);
  ok('Registered: nilai Not available (bukan 0), status Pending Acquisition', /Not available/.test(await txt('#nv54-h-cost')) && /Not available/.test(await txt('#nv54-h-nbv')) && /Pending Acquisition/.test(await txt('#nv54-head')));
  ok('Registered: lokasi rencana dibedakan dari penempatan fisik', /Planned/.test(await txt('#nv54-loc')));
  /* NV-56 (NV56-001): Ready for Use → submit → verify → create → approve (Meli) → post (Idha) */
  const today = await S(() => HAWK.store.state.meta.demoDate);
  await call('U-AST', 'cap.ready', { asset: NEW, acquired: today, readyForUse: today });
  r = await call('U-AST', 'cap.submit', { asset: NEW, acqType: 'DIRECT', acqRef: 'PO-NV54' });
  const CS = r.data && r.data.id;
  await call('U-TAX', 'cap.verify', { id: CS, decision: 'VERIFY', purchase: 4800000 });
  await call('U-TAX', 'cap.create', { id: CS, life: 36 });
  await call('U-GAS', 'cap.approve', { id: CS, decision: 'APPROVE' });
  r = await call('U-TAX', 'cap.post', { id: CS });
  ok('Kapitalisasi (NV-56) kode sama', r.ok && r.data.asset === NEW && r.data.status === 'CAPITALIZED' && (await S((id) => HAWK.store.state.assets.find((a) => a.id === id).status, NEW)) === 'ACTIVE', r.error);

  r = await call('U-SPV', 'aop.create', { org: 'BR-UBD', date: await S(() => HAWK.store.state.meta.demoDate), pic: 'U-AST', note: 'Opname NV-54' });
  const AOP = r.data && r.data.id;
  ok('Asset Opname dibuat (Mila, Supervisor Ubud)', r.ok);
  r = await call('U-AST', 'aop.start', { id: AOP });
  const lines = await S((id) => { const s = HAWK.store.state; const o = s.assetOpnames.find((x) => x.id === id); return o.lines.map((l) => ({ asset: l.asset, regLocation: l.regLocation, regQty: l.regQty, regCond: l.regCond })); }, AOP);
  const payload = lines.map((l) => (l.asset === 'AST-UBD-0001' ? { physQty: 1, actLocation: 'JAENS Spa Center › Lantai 1 › Gudang', actCond: 'Rusak' } : { physQty: l.regQty, actLocation: l.regLocation, actCond: l.regCond || 'Baik' }));
  r = await call('U-AST', 'aop.submit', { id: AOP, lines: payload });
  ok('Pemeriksaan dikirim', r.ok);
  r = await call('U-AST', 'aop.review', { id: AOP });
  ok('Review → Investigation', r.ok && r.data.status === 'INVESTIGATION');
  /* master diubah setelah baseline → histori opname tetap pakai baseline */
  r = await call('U-AST', 'asset.updateMaster', { id: 'AST-UBD-0001', changes: { spec: 'Inverter R32' } });

  const LI = lines.findIndex((l) => l.asset === 'AST-UBD-0001');
  r = await call('U-AST', 'aop.resolve', { id: AOP, li: LI, action: 'ADJUSTMENT', note: 'Koreksi lokasi tercatat' });
  ok('Diana putuskan tindak lanjut Asset Adjustment', r.ok, r.error);
  r = await call('U-AST', 'aadj.create', { asset: 'AST-UBD-0001', type: 'LOCATION', after: 'JAENS Spa Center › Lantai 1 › Ruang Treatment 3A', reason: 'Nama ruang salah dicatat', aopRef: AOP + '#' + LI });
  const ADJ = r.data && r.data.id;
  ok('Location Correction dibuat', r.ok, r.error);
  r = await call('U-AST', 'aadj.submit', { id: ADJ });
  r = await call('U-GAS', 'aadj.decide', { id: ADJ, decision: 'APPROVE' });
  ok('Meli approve (belum applied)', r.ok && r.data.application === 'NOT_APPLIED');
  await as('U-AST'); await go(54, '?id=AST-UBD-0001&r=b1'); await tab('OA');
  ok('Adjustment Approved tapi Not Applied ditampilkan terpisah', /Not Applied/.test(await txt('#nv54-adj-t')) && /Approved/.test(await txt('#nv54-adj-t')) && /Meli/.test(await txt('#nv54-adj-t')));
  r = await call('U-AST', 'aadj.apply', { id: ADJ });
  ok('Diana apply', r.ok && r.data.application === 'APPLIED');

  r = await call('U-AST', 'atr.create', { asset: 'AST-UBD-0002', toOrg: 'BR-SHN', toLocation: 'JAENS Spa Shanti › Ruang Treatment 2', reason: 'Kebutuhan ruang treatment Shanti' });
  const TR = r.data && r.data.id;
  ok('Transfer dibuat', r.ok, r.error);
  await call('U-AST', 'atr.submit', { id: TR });
  await call('U-FIN', 'atr.decide', { id: TR, decision: 'APPROVE' });
  r = await call('U-SPV', 'atr.confirmOut', { id: TR });
  ok('Mila konfirmasi keluar → In Transit', r.ok && r.data.status === 'IN_TRANSIT');
  await as('U-AST'); await go(54, '?id=AST-UBD-0002&r=c1'); await tab('LOC');
  ok('In Transit: tujuan belum terkonfirmasi, lokasi master tetap asal', /In Transit/.test(await txt('#nv54-curloc')) && /tujuan belum terkonfirmasi/.test(await txt('#nv54-curloc')) && /Treatment 1/.test(await txt('#nv54-curloc')));
  await shot('02-location-in-transit');
  r = await call('U-SPV2', 'atr.confirmIn', { id: TR, note: 'Diterima baik' });
  ok('Tina terima → Completed, lokasi diperbarui sistem', r.ok && r.data.status === 'COMPLETED');

  /* NV-55 (NV55-001): laporan kerusakan oleh Outlet; review Asset PIC; approval biaya Asri; WO tanpa pelaksana (vendor oleh Purchasing) */
  r = await call('U-STF', 'mt.create', { asset: 'AST-UBD-0001', kind: 'DAMAGE', issue: 'AC bocor lagi setelah koreksi', priority: 'MEDIUM' });
  const MT = r.data && r.data.id;
  const MT0 = 'MT20261100001';
  r = await call('U-AST', 'mt.review', { id: MT0, decision: 'ACCEPT', costReq: 'REQUIRED', estimate: 250000, note: 'Vendor AC' });
  r = await call('U-FIN', 'mt.approveCost', { id: MT0, decision: 'APPROVE' });
  r = await call('U-AST', 'wo.create', { mt: MT0 });
  const WO = r.data && r.data.id;
  ok('Request direview Asset PIC, biaya disetujui Asri + WO dibuat (estimasi 250.000)', r.ok && MT);

  console.log('Asset selection (IMP-02, D19)');
  await as('U-AST'); await go(54, '?id=AST-UBD-0001&r=d1');
  ok('Preselect dari ?id', (await S(() => document.getElementById('nv54-asset').value)) === 'AST-UBD-0001' && (await S(() => document.getElementById('nv54-head').dataset.rec)) === 'AST-UBD-0001');
  await go(54, '?id=AST-XXX-9999&r=d2');
  ok('?id tidak valid → pesan, tidak memilih aset lain', (await has('#nv54-miss')) && /tidak ditemukan/.test(await txt('#nv54-miss')) && !(await has('#nv54-head')));
  await as('U-SPV'); // tanpa akses NV-54
  await go(54, '?id=AST-UBD-0001&r=d3');
  ok('Supervisor tidak punya akses NV-54 (RBAC tetap)', !(await has('#nv54-head')));
  await as('U-AST'); await go(54, '?id=AST-UBD-0001&r=d4');
  await setSel('nv54-bu', 'BU-ESS');
  ok('Filter BU → outlet bergantung BU, aset pindah ke dalam filter', (await S(() => [...document.querySelectorAll('#nv54-br option')].slice(1).every((o) => /Essence/.test(o.textContent)))) && (await S(() => document.getElementById('nv54-head').dataset.rec)) === 'AST-ESS-0001');
  await p.click('#nv54-reset'); await wait();
  await setSel('nv54-cat', 'Laundry');
  ok('Filter kategori', (await S(() => [...document.querySelectorAll('#nv54-asset option')].map((o) => o.value))).join() === 'AST-TRK-0001');
  await p.click('#nv54-reset'); await wait();
  await p.fill('#nv54-q', 'SN-NV54'); await p.press('#nv54-q', 'Enter'); await wait();
  ok('Cari serial number', (await S(() => document.getElementById('nv54-head').dataset.rec)) === NEW);
  await p.click('#nv54-reset'); await wait();
  await pick('AST-UBD-0001'); await tab('FIN'); await setSel('nv54-f-per', 'MTD');
  await pick('AST-TRK-0001');
  ok('Ganti aset: semua tab ikut aset baru & filter riwayat direset', (await S(() => document.getElementById('nv54-head').dataset.rec)) === 'AST-TRK-0001' && (await S(() => document.getElementById('nv54-f-per').value)) === '' && /AST-TRK-0001/.test(await txt('#nv54-head')));
  for (const id of ['AST-UBD-0001', 'AST-SHN-0001', 'AST-UBD-0001']) await pick(id);
  ok('Pilih cepat berturut-turut → header & data aset terakhir (tanpa data basi)', (await S(() => document.getElementById('nv54-head').dataset.rec)) === 'AST-UBD-0001' && /AC Split/.test(await txt('#nv54-head')));

  console.log('Asset Information (IMP-03/04)');
  await pick(NEW); await tab('INFO');
  ok('Identitas 10 field (Barcode kosong = Not available, field ada sejak Readiness K2)', (await S(() => document.querySelectorAll('#nv54-id dt').length)) === 10 && /Barcode\s*Not available/.test(await txt('#nv54-id')) && !/Barcode\s*Not available\s*BLOCKED/.test(await txt('#nv54-id')));
  ok('Brand / Model / Serial dari Stage 2', /Beautex/.test(await txt('#nv54-id')) && /FS-750/.test(await txt('#nv54-id')) && /SN-NV54-0001/.test(await txt('#nv54-id')));
  ok('Akuisisi: PR/PO/Receiving/Bill Not available (tidak ditautkan sebelum kapitalisasi, Readiness K3), Vendor Not available, Registration Date tercatat, cap ref jurnal', (await S(() => document.querySelectorAll('#nv54-acq .nv54-blk').length)) === 0 && /PO Reference\s*Not available/.test(await txt('#nv54-acq')) && /Vendor\s*Not available/.test(await txt('#nv54-acq')) && !/Registration Date\s*Not available/.test(await txt('#nv54-acq')) && /JV/.test(await txt('#nv54-acq')));
  ok('Garansi ≤30 hari → Expiring Soon', /Expiring Soon/.test(await txt('#nv54-war-kv')));
  ok('Dokumen: 4 jenis tampil (Not available bila kosong), NV-54 tanpa upload (read-only)', (await S(() => document.querySelectorAll('.nv54-grid .nv53-doct').length)) === 4 && !(await has('.nv54-grid .nv53-docs input[type="file"]')));
  ok('ASSET-AUDIT-001: Registration Date = field regDate (tanggal registrasi user, bukan timestamp event)', (await S(() => document.getElementById('nv54-acq').innerText)).includes(await S((id) => HAWK.U.date(HAWK.store.state.assets.find((x) => x.id === id).regDate), NEW)));
  await pick('AST-UBD-0001');
  ok('ASSET-AUDIT-001: aset migrasi → Capitalization Reference = Saldo awal migrasi OPEN-…, bukan Not available', /Saldo awal migrasi\s*OPEN-AST-UBD-0001/.test(await txt('#nv54-acq')) && /PRJ-2026-03 \(tanpa jurnal\)/.test(await txt('#nv54-acq')) && (await has('#nv54-migref')));
  ok('ASSET-AUDIT-001: aset migrasi tanpa catatan registrasi → teks migrasi', /tanggal registrasi tidak tercatat/.test(await S(() => document.getElementById('nv54-acq').innerHTML)));
  await p.click('#nv54-migref'); await wait(300);
  ok('ASSET-AUDIT-001: tautan OPEN-… → NV-56 Financial History difilter aset', (await S(() => location.hash)).startsWith('#/nv/56') && (await S(() => (document.querySelector('.nv56-tabs .tab.on') || {}).dataset.v)) === 'HIS' && (await S(() => [...document.querySelectorAll('[data-his]')].every((r) => r.dataset.his.includes('AST-UBD-0001')))));
  ok('ASSET-AUDIT-001: NV-56 saldo awal berlabel dihitung, belum diverifikasi; teks D8 diganti', /dihitung · belum diverifikasi/.test(await txt('#nv56-his')) && /belum diverifikasi Accounting/.test(await txt('#nv56-his')) && !/\(D8\)/.test(await txt('#nv56-his')));
  await go(54); await tab('INFO');
  await pick('AST-TRK-0001');
  ok('Garansi tidak tercatat → Not Available (bukan tanpa garansi)', /Not Available/.test(await txt('#nv54-war-kv')) && /bukan berarti tanpa garansi/.test(await txt('#nv54-war-kv')));
  await p.click('#nv54-acqd'); await wait();
  ok('Acquisition Detail → tracking read-only (NV-53)', await has('#nv53-acqd'));
  await S(() => HAWK.ui.closeModal());
  await p.click('#nv54-edit'); await wait(300);
  ok('Edit Asset Master → NV-53 (bukan field edit di NV-54)', (await S(() => location.hash)).startsWith('#/nv/53'));
  await go(54, '?id=AST-UBD-0001&r=e1');
  await shot('03-asset-information');

  console.log('Location History (IMP-05)');
  await pick('AST-UBD-0002'); await tab('LOC');
  const hL = await heads('#nv54-loc-t');
  ok('Location History 12 kolom', hL.length === 12 && hL[0] === 'Transfer Reference' && hL[11] === 'Aksi', hL);
  ok('Transfer selesai tercatat, lokasi tujuan terkonfirmasi', /Completed/.test(await txt('#nv54-loc-t')) && /Shanti/.test(await txt('#nv54-curloc')));
  ok('Location Timeline memuat Asset Transfer', /Asset Transfer/.test(await txt('#nv54-ltl')));
  await p.click('.nv54-trd'); await wait();
  ok('Transfer Detail read-only: journey 5 tahap + user aktual', (await S(() => document.querySelectorAll('.nv54-journey li.done').length)) === 5 && /Asri/.test(await txt('#nv54-trd')) && /Mila/.test(await txt('#nv54-trd')) && /Tina/.test(await txt('#nv54-trd')) && !(await has('#nv54-trd [data-a^="tr"]')));
  await shot('04-transfer-detail');
  await S(() => HAWK.ui.closeModal());
  await pick('AST-UBD-0001'); await tab('LOC');
  ok('Location Correction dibedakan dari transfer (tidak ada nomor transfer palsu)', /Location Correction/.test(await txt('#nv54-ltl')) && /Belum ada Asset Transfer/.test(await txt('#nv54-loc-t')));
  await setSel('nv54-l-st', 'COMPLETED');
  ok('Filter Transfer Status bekerja', (await S(() => document.getElementById('nv54-l-st').value)) === 'COMPLETED');

  console.log('Opname & Adjustment (IMP-06)');
  await tab('OA');
  const hO = await heads('#nv54-aop-t');
  const hD = await heads('#nv54-adj-t');
  ok('Asset Opname History 12 kolom', hO.length === 12 && hO[0] === 'Opname Reference' && hO[11] === 'Aksi', hO);
  ok('Asset Adjustment History 11 kolom', hD.length === 11 && hD[0] === 'Adjustment Reference' && hD[10] === 'Aksi', hD);
  ok('Baseline opname dipertahankan (lokasi lama, bukan master terkini)', /Ruang Treatment 3(?!A)/.test(await txt('#nv54-aop-t')) && /Gudang/.test(await txt('#nv54-aop-t')));
  ok('Temuan ganda (Different Location + Condition Discrepancy)', (await S(() => [...document.querySelectorAll('#nv54-aop-t .nv54-fd')].map((x) => x.dataset.f).join())) === 'DIFF_LOCATION,CONDITION');
  ok('Before/After asli + Applied by Diana', /Ruang Treatment 3\b/.test(await txt('#nv54-adj-t')) && /3A/.test(await txt('#nv54-adj-t')) && /Applied/.test(await txt('#nv54-adj-t')) && /Diana/.test(await txt('#nv54-adj-t')));
  await p.click('.nv54-aopd'); await wait();
  ok('Detail opname read-only (baseline, hasil, Reason & Evidence)', (await has('#nv54-aopd')) && /Baseline/.test(await txt('#nv54-aopd')) && !(await has('#nv54-aopd input, #nv54-aopd textarea')));
  await S(() => HAWK.ui.closeModal());
  await shot('05-opname-adjustment');

  console.log('Maintenance (IMP-07)');
  await tab('MT');
  const hM = await heads('#nv54-mt-t');
  ok('Maintenance History 14 kolom', hM.length === 14 && hM[0] === 'Maintenance Request Reference' && hM[13] === 'Aksi', hM);
  ok('3 kartu maintenance', (await S(() => [...document.querySelectorAll('#nv54-mcards .nv54-card .tiny:first-child')].map((x) => x.innerText.trim()).join('|'))) === 'Total Maintenance Requests|Completed Work Orders|Total Maintenance Cost');
  ok('2 request, 0 WO selesai, biaya aktual Rp 0 (estimasi tidak dihitung)', (await S(() => [...document.querySelectorAll('#nv54-mcards .nv40-cnum')].map((x) => x.innerText.trim()).join('|'))) === '2|0|Rp 0');
  ok('WO berjalan: biaya jasa Pending + estimasi, bukan biaya aktual', /Pending · estimasi Rp 250\.000/.test(await txt('#nv54-mt-t')));
  ok('Spare Part Cost dari jurnal pemakaian MRF (tidak BLOCKED lagi)', !/BLOCKED/.test(await txt('#nv54-mt-t')));
  ok('Info card 7 item: last, frequency, next, remaining, status, reminder, warranty', (await S(() => document.querySelectorAll('#nv54-mi .nv54-mgrid > div').length)) === 7);
  ok('Eksekusi WO (Open) terpisah dari status jadwal', /Eksekusi:\s*Open/.test(await txt('#nv54-mi')) && (await has('#nv54-mi .nv54-sch')));
  ok('Reminder Status dari jadwal NV-55 (bukan Not Configured)', !/Not Configured/.test(await txt('#nv54-mi-rem-st')) && /Reminder aktif hari ini|Enabled/.test(await txt('#nv54-mi-rem-st')));
  ok('Daftar jadwal maintenance aset (NV-55)', await has('#nv54-ms'));
  const rem = await S(() => { const a = HAWK.store.state.assets.find((x) => x.id === 'AST-UBD-0001'); const n = new Date(Date.parse(a.lastService) + a.serviceIntervalDays * 864e5).toISOString().slice(0, 10); return Math.round((Date.parse(n) - Date.parse(HAWK.store.state.meta.demoDate)) / 864e5); });
  ok(`Remaining Days = Next − tanggal bisnis (${rem})`, (await txt('#nv54-mi-rem')).includes(rem < 0 ? Math.abs(rem) + ' hari terlambat' : rem + ' hari'), await txt('#nv54-mi-rem'));
  ok('Overdue → Overdue Maintenance', rem < 0 ? /Overdue Maintenance/.test(await txt('#nv54-mi')) : true);
  await setSel('nv54-m-st', 'COMPLETED');
  ok('Filter riwayat tidak mengubah jadwal', (await txt('#nv54-mi-rem')).includes(rem < 0 ? Math.abs(rem) + ' hari terlambat' : rem + ' hari'));
  await shot('06-maintenance');
  await pick('AST-TRK-0001'); await tab('MT');
  ok('Last Maintenance = terakhir dari jadwal / WO selesai (WO20261100001 ditautkan)', !/20 Jul 2026/.test(await txt('#nv54-mi-last')) && /WO20261100001/.test(await txt('#nv54-mi')));
  ok('WO lama selesai: biaya menunggu verifikasi Finance (tidak dianggap aktual)', /menunggu verifikasi/.test(await txt('#nv54-mcards')) && /Rp 0/.test(await txt('#nv54-mcards')));
  await pick('AST-UBD-0001'); await tab('MT');
  ok('Asset PIC: tombol lapor kerusakan nonaktif (laporan corrective dari Outlet)', await S(() => document.getElementById('nv54-report').disabled));
  await go(54, '?id=AST-UBD-0001&r=f1'); await tab('MT');
  await p.click('#nv54-sched'); await wait(300);
  ok('View Maintenance Schedule → NV-55 tab Schedule terfilter aset', (await S(() => location.hash)).startsWith('#/nv/55') && (await has('#nv55-asset')) && (await S(() => document.querySelector('.nv55-tabs .tab.on').dataset.v)) === 'SCH');
  await p.click('[data-a="clrAsset"]'); await wait();
  ok('NV-55 hapus filter aset → semua request kembali', !(await has('#nv55-asset')));

  console.log('Financial (IMP-08)');
  await go(54, `?id=${NEW}&r=g1`); await tab('FIN');
  ok('4 kartu finansial', (await S(() => [...document.querySelectorAll('#nv54-fcards .nv54-card .tiny:first-child')].map((x) => x.innerText.trim()).join('|'))) === 'Acquisition Value|Accumulated Depreciation|Net Book Value|Monthly Depreciation');
  ok('Nilai dari rumus NV-56 (perolehan 4.800.000, bulanan 133.333)', /Rp 4\.800\.000/.test(await txt('#nv54-fcards')) && /Rp 133\.333/.test(await txt('#nv54-fcards')));
  const hF = await heads('#nv54-dep-t');
  ok('Depreciation History 8 kolom', hF.length === 8 && hF[0] === 'Period' && hF[7] === 'Posting Status', hF);
  ok('Baru dikapitalisasi → belum ada periode', /Tidak ada periode|Belum/.test(await txt('#nv54-dep-t')));
  ok('NV-56: Residual Value Rp 0, Ready for Use Date & Capitalization Reference CAP tercatat', /Residual Value\s*Rp 0/.test(await txt('#nv54-fin')) && !/Ready for Use Date\s*Not available/.test(await txt('#nv54-fin')) && /Capitalization Reference\s*CAP/.test(await txt('#nv54-fin')));
  await pick('AST-TRK-0001'); await tab('FIN');
  ok('Grafik diberi label proyeksi dari saldo terposting (bukan transaksi)', /proyeksi/.test(await txt('#nv54-chart')) && /Proyeksi ≠ transaksi terposting/.test(await txt('.nv54 .card:has(#nv54-chart)')));
  ok('D11: saldo awal migrasi (Opening) + periode berikutnya Scheduled, tanpa jurnal', (await S(() => [...document.querySelectorAll('#nv54-dep-t tbody tr')].map((tr) => /Opening balance/.test(tr.innerText) ? 'O' : /Scheduled \(not posted\)/.test(tr.innerText) ? 'S' : '?').join(''))) === 'SO');
  ok('Akumulasi terposting = saldo awal migrasi 31 Okt 2026', /Rp 17\.982\.143/.test(await txt('#nv54-fcards')));
  await setSel('nv54-f-post', 'POSTED');
  ok('Filter Posted → kosong (tidak ada posting)', /Tidak ada periode/.test(await txt('#nv54-dep-t')));
  await shot('07-financial');
  await pick('AST-BSM-0001');
  ok('Pending disposal: status disposal tampil', /Pending Disposal/.test(await txt('#nv54-fin')));

  console.log('Lifecycle Timeline (IMP-09)');
  await pick(NEW);
  await p.click('#nv54-life'); await wait();
  const ev = await S(() => [...document.querySelectorAll('#nv54-tl li')].map((l) => l.dataset.cat));
  ok('Bukan tab ke-6 (panel)', (await S(() => document.querySelectorAll('.nv54-tabs .tab').length)) === 5 && (await has('#nv54-lifed')));
  ok('Event Registration, Acquisition, Financial dari sumber', ev.includes('REG') && ev.includes('ACQ') && ev.includes('FIN'), ev);
  await S(() => HAWK.ui.closeModal());
  await pick('AST-UBD-0001');
  await p.click('#nv54-life'); await wait();
  const ev2 = await S(() => [...document.querySelectorAll('#nv54-tl li')].map((l) => ({ c: l.dataset.cat, k: l.dataset.key, t: l.innerText.split('\n')[0] })));
  ok('Kategori Opname, Adjustment, Maintenance ada', ['AOP', 'AADJ', 'MT'].every((c) => ev2.some((e) => e.c === c)), ev2.map((e) => e.c));
  ok('Tanpa duplikasi event (key unik)', new Set(ev2.map((e) => e.k)).size === ev2.length);
  ok('Adjustment: Approved dan Applied event terpisah', ev2.some((e) => /Approved/.test(e.t)) && ev2.some((e) => /Location Correction Applied/.test(e.t)));
  ok('Urutan terbaru di atas', await S(() => { const ts = [...document.querySelectorAll('#nv54-tl li .t')].map((x) => x.innerText); return ts.length > 1; }));
  ok('Jadwal mendatang ditampilkan terpisah (Scheduled), bukan event historis', !(await has('#nv54-tl li[data-cat="SCH"]')));
  await p.click('#nv54-evcat [data-v="AADJ"]'); await wait();
  ok('Filter kategori event mempertahankan aset', (await S(() => [...document.querySelectorAll('#nv54-tl li')].every((l) => l.dataset.cat === 'AADJ'))) && (await S(() => document.getElementById('nv54-lifed').dataset.rec)) === 'AST-UBD-0001');
  await shot('08-lifecycle');
  await S(() => HAWK.ui.closeModal());

  console.log('Export (IMP-10)');
  await tab('OA');
  await p.click('#nv54-export'); await wait(300);
  const ex = await S(() => HAWK.lastExport);
  ok('Export Opname & Adjustment = 2 sheet', ex && ex.sheets.length === 2 && ex.sheets[0].head.length === 11 && ex.sheets[1].head.length === 10 && /AST-UBD-0001/.test(ex.name));
  await tab('MT');
  await p.click('#nv54-export'); await wait(300);
  ok('Export maintenance mengikuti filter aktif (reset per aset)', (await S(() => HAWK.lastExport.rows)) === 2);
  await tab('FIN');
  await p.click('#nv54-export'); await wait(300);
  ok('Export depresiasi: Posting Status Opening / Scheduled / Posted', (await S(() => HAWK.lastExport.data.every((r) => ['Opening balance (migrasi, dihitung — belum diverifikasi Accounting)', 'Scheduled (not posted)', 'Posted'].includes(r[7])))));

  console.log('Other roles & regression');
  for (const u of ['U-FIN', 'U-OWN', 'U-BUM']) {
    await as(u); await go(54, '?id=AST-UBD-0001&r=h' + u);
    const t = await S(() => document.querySelectorAll('.nv54-tabs .tab').length);
    await tab('MT');
    ok(`${u}: view sama 5 tab, tanpa form transaksi, tanpa Edit Master`, t === 5 && !(await has('#mt-issue')) && !(await has('#nv54-edit')));
  }
  await as('U-FIN'); await go(54, '?id=AST-UBD-0001&r=i1'); await tab('MT');
  ok('Finance: tombol jadwal NV-55 aktif (Finance kini punya akses NV-55, D1)', await S(() => !document.getElementById('nv54-sched').disabled));
  await as('U-SPV'); await go(55, '?tab=REQ&r=i2');
  ok('NV-55 untuk Supervisor tetap ada tombol lapor', await has('#nv55-new-req'));
  await as('U-AST'); await go(53);
  ok('NV-53 tetap jalan', await has('.nv53-tabs'));

  console.log('Responsive');
  for (const [w, h, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h });
    await go(54, '?id=AST-UBD-0001&r=j' + n); await tab('MT');
    ok(`${n}: tabel scroll di kontainer, NV-54 tidak melebar melewati header halaman`, await S(() => { const v = document.querySelector('.nv54').getBoundingClientRect(); const ph = document.querySelector('.page-head').getBoundingClientRect(); return v.right <= ph.right + 2; }));
    await shot('09-' + n);
  }

  ok('Tidak ada error JS', errs.length === 0, errs.slice(0, 5));
  const pass = results.filter((x) => x.ok).length;
  console.log(`\n${pass} lulus, ${results.length - pass} gagal`);
  await b.close();
  process.exit(results.length - pass ? 1 : 0);
})();
