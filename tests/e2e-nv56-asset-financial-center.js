/* E2E — NP-HAWK-FINANCE-NV56-001: NV-56 Asset Financial Center (Capitalization, Depreciation & Disposal Management).
   4 tab (Asset Capitalization, Asset Depreciation, Asset Disposal, Financial History), 94 kolom (23 + 25 + 29 + 17), 24 filter (6 per tab), export per tab.
   Alur utama lewat UI (klik tombol + isi form modal, tiap langkah sebagai user yang berwenang, D1/D2):
   Kapitalisasi: Diana (Asset PIC) konfirmasi Ready for Use → ajukan → Idha (Accounting) verifikasi nilai → buat dokumen →
   Meli (SPV Accounting) approve → Idha posting (jurnal POSTED dibuat saat posting).
   Depresiasi: Idha generate batch BU-SPA 2026-11 → Meli review & approve → Idha posting.
   Disposal: Diana ajukan Sale → verifikasi fisik → Idha review finansial → Asri (Finance Manager) approve →
   Dewik (Supervisor Teuku Umar) eksekusi fisik → Diana konfirmasi → Idha posting (laba/rugi pelepasan).
   Juga: SoD, Owner view-only, Supervisor hanya tab Disposal, BU Manager tanpa akses, tugas NV-02, notifikasi NV-03,
   NV-54 tab finansial, NV-04/NV-53 deep link, export, responsive.
   Run: node tests/e2e-nv56-asset-financial-center.js [screenshotDir] */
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
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tab = async (v) => { await p.click(`.nv56-tabs .tab[data-v="${v}"]`); await wait(200); };
  const heads = () => S(() => [...document.querySelectorAll('.nv56-body table thead th')].map((t) => t.innerText.trim()));
  const txt = (sel) => S((q) => (document.querySelector(q) || {}).innerText || '', sel);
  const has = (sel) => S((q) => !!document.querySelector(q), sel);
  const fill = async (id, v) => { await p.fill('#' + id, String(v)); };
  const sel = async (id, v) => { await p.selectOption('#' + id, v); await wait(150); };
  const click = async (q) => { await p.click(q); await wait(250); };
  const submit = async () => { await p.click('#nv56-go'); await wait(300); };
  const toast = () => S(() => { const t = [...document.querySelectorAll('.toast')].pop(); return t ? t.innerText : ''; });
  const st = () => S(() => JSON.parse(JSON.stringify({ a: HAWK.store.state.assets, c: HAWK.store.state.capitalizations, b: HAWK.store.state.depBatches, d: HAWK.store.state.disposals, j: HAWK.store.state.journals })));
  const api = (uid, op, pl) => S(([u, o, x]) => HAWK.api.call(o, x, HAWK.store.state.users.find((y) => y.id === u)), [uid, op, pl]);
  const bal = (j) => j && Math.abs(j.lines.reduce((x, l) => x + l.dr - l.cr, 0)) < 1;

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await wait(200);

  console.log('Identity, roles & structure (D1)');
  await as('U-AST');
  await go(56);
  ok('Judul "Asset Financial Center" + NV-56', /Asset Financial Center/.test(await txt('.page-head')) && /NV-56/.test(await txt('.page-head')));
  ok('Subtitle Capitalization, Depreciation & Disposal Management.', /Capitalization, Depreciation & Disposal Management\./.test(await txt('.page-head')));
  ok('5 tab (+ Kontrol Accounting DEMO, Readiness K5), default Asset Capitalization', JSON.stringify(await S(() => [...document.querySelectorAll('.nv56-tabs .tab')].map((t) => t.innerText.trim()))) === JSON.stringify(['Asset Capitalization', 'Asset Depreciation', 'Asset Disposal', 'Financial History', 'Kontrol Accounting (DEMO)']) && (await S(() => document.querySelector('.nv56').dataset.cur)) === 'CAP');
  ok('D1: role NV-56 = FIN AST OWN SPV; BU Manager tanpa akses', await S(() => ['FINANCE', 'ASSET', 'OWNER', 'SUPERVISOR'].every((r) => HAWK.canSee(r, 56)) && !HAWK.canSee('BU_MANAGER', 56) && !HAWK.canSee('STAFF', 56)));
  ok('D21: kontrak lama asset.capitalize / asset.dispose dihapus', await S(() => !HAWK.CONTRACTS.some((c) => ['asset.capitalize', 'asset.dispose'].includes(c.op))));
  const cols = {};
  for (const t of ['CAP', 'DEP', 'DSP', 'HIS']) {
    await as('U-TAX'); await go(56, '?tab=' + t + '&r=c' + t);
    cols[t] = { hs: await heads(), h: (await heads()).length, f: await S(() => document.querySelectorAll('.nv56-fgrid select').length), nan: await S(() => /NaN|undefined/.test(document.querySelector('#view').innerText)) };
  }
  ok('Kolom tabel 23 / 25 / 29 / 17', cols.CAP.h === 23 && cols.DEP.h === 25 && cols.DSP.h === 29 && cols.HIS.h === 17, cols);
  ok('6 filter per tab', Object.values(cols).every((c) => c.f === 6), cols);
  ok('Tanpa NaN / undefined di semua tab', Object.values(cols).every((c) => !c.nan));
  ok('D22: Pending Disposal lama → dokumen DSP migrasi (pengusul tidak tercatat)', await S(() => { const d = HAWK.store.state.disposals.find((x) => x.asset === 'AST-BSM-0001'); return d && d.legacy && d.requestedBy === null; }));
  ok('D7: aset existing = saldo awal migrasi per 31 Okt 2026', await S(() => HAWK.store.state.assets.filter((a) => a.fin).every((a) => a.fin.model === 'MIGRATION' && a.fin.cutoff === '2026-10-31')));

  console.log('Capitalization via UI');
  let r = await api('U-AST', 'asset.register', { name: 'Kursi Facial Elektrik', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Lantai 2 › Ruang Facial', qty: 1 });
  const RID = r.data.id;
  await api('U-AST', 'asset.complete', { id: RID, location: 'JAENS Spa Center › Lantai 2 › Ruang Facial', condition: 'Baru', brand: 'Takara', model: 'FC-2', serial: 'FC2-0091', photos: [] });
  await as('U-AST'); await go(56, '?tab=CAP&id=' + RID);
  ok('Aset Registered tampil & disorot (deep link ?id=)', await S((id) => { const tr = document.querySelector(`#nv56-cap tr[data-asset="${id}"]`); return !!tr && tr.classList.contains('nv56-hl'); }, RID));
  await shot('01-capitalization-asset');
  await click('#nv56-ready-' + RID);
  await fill('nv56-f-acq', '2026-10-01'); await fill('nv56-f-rfu', '2026-12-01');
  await submit();
  ok('D5: Ready for Use di masa depan ditolak', /masa depan/.test(await toast()));
  await fill('nv56-f-rfu', '2026-10-05'); await submit();
  ok('Ready for Use dikonfirmasi Asset PIC', await S((id) => !!HAWK.store.state.assets.find((a) => a.id === id).ready, RID));
  await click('#nv56-submit-' + RID);
  await sel('nv56-f-acqt', 'DIRECT'); await fill('nv56-f-acqref', 'PO20261000009'); await click('#nv56-phs-cap');
  await submit();
  let s = await st();
  const CS = (s.c.find((c) => c.asset === RID) || {}).id;
  ok('Ajukan kapitalisasi → dokumen CS Pending Verification, aset tetap Registered, tanpa jurnal', CS && s.c.find((c) => c.id === CS).status === 'PENDING_VERIFICATION' && s.a.find((a) => a.id === RID).status === 'REGISTERED' && !s.j.some((j) => j.source === RID));
  ok('Asset PIC tidak punya aksi verifikasi nilai', !(await has('#nv56-verify-' + CS)));
  await as('U-TAX'); await go(56, '?tab=CAP&id=' + CS + '&r=v');
  await click('#nv56-verify-' + CS);
  await fill('nv56-f-pv', '5000000'); await fill('nv56-f-disc', '200000'); await fill('nv56-f-tax', '150000'); await fill('nv56-f-add', '100000'); await fill('nv56-f-addnote', 'Instalasi oleh vendor');
  await shot('02-cap-verify-modal');
  await submit();
  s = await st();
  ok('D6: verifikasi nilai total = 5.000.000 − 200.000 + 150.000 + 100.000 = 5.050.000', s.c.find((c) => c.id === CS).value.total === 5050000 && s.c.find((c) => c.id === CS).status === 'PENDING_REVIEW');
  await click('#nv56-create-' + CS);
  await fill('nv56-f-life', '48'); await fill('nv56-f-res', '250000');
  await submit();
  s = await st();
  const CAP = s.c.find((c) => c.id === CS).ref;
  ok('Create → ref CAP, Pending Approval, depStart 2026-11 (bulan setelah Ready for Use)', /^CAP/.test(CAP) && s.c.find((c) => c.id === CS).status === 'PENDING_APPROVAL' && s.c.find((c) => c.id === CS).depStart === '2026-11');
  ok('D2: pembuat (Idha) tidak punya tombol approve', !(await has('#nv56-approve-' + CS)));
  await as('U-FIN'); await go(56, '?tab=CAP&id=' + CS + '&r=f');
  ok('D1: Finance Manager (Asri) tidak menyetujui kapitalisasi', !(await has('#nv56-approve-' + CS)));
  await as('U-GAS'); await go(56, '?tab=CAP&id=' + CS + '&r=g');
  ok('NV-02: tugas approval kapitalisasi untuk Meli', await S((id) => HAWK.tasks(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-GAS')).some((t) => t.nv === 56 && t.ref === id && t.kind === 'approval'), CS));
  await click('#nv56-approve-' + CS); await submit();
  ok('Meli (SPV Accounting) approve → Approved', (await st()).c.find((c) => c.id === CS).status === 'APPROVED');
  ok('D2: approver tidak punya tombol posting', !(await has('#nv56-post-' + CS)));
  await as('U-TAX'); await go(56, '?tab=CAP&id=' + CS + '&r=p');
  await click('#nv56-post-' + CS); await submit();
  s = await st();
  const capJ = s.j.find((j) => j.id === s.c.find((c) => c.id === CS).journal);
  ok('D13: posting → Capitalized, aset Active, jurnal POSTED Dr 1510 / Cr 1590 seimbang', s.c.find((c) => c.id === CS).status === 'CAPITALIZED' && s.a.find((a) => a.id === RID).status === 'ACTIVE' && capJ && capJ.status === 'POSTED' && bal(capJ) && /^1510/.test(capJ.lines[0].acc) && /^1590/.test(capJ.lines[1].acc));
  ok('Tidak ada jurnal kapitalisasi PENDING_REVIEW yang bisa di-bulk-post di NV-51', !s.j.some((j) => j.source === RID && j.status === 'PENDING_REVIEW'));
  await shot('03-cap-posted');

  console.log('Depreciation batch via UI');
  await go(56, '?tab=DEP&r=d1');
  await click('#nv56-gen');
  await sel('nv56-g-ent', 'BU-SPA'); await p.fill('#nv56-g-per', '2026-11'); await p.dispatchEvent('#nv56-g-per', 'change'); await wait(200);
  ok('Preview batch: baris eligible + aset dikecualikan + preview jurnal', /AST-UBD-0001/.test(await txt('#nv56-preview')) && /Fully Depreciated/.test(await txt('#nv56-preview')) && /6220/.test(await txt('#nv56-preview')));
  await shot('04-dep-generate-modal');
  await submit();
  s = await st();
  const DEP = (s.b[0] || {}).id;
  const bl = (id) => s.b[0].lines.find((l) => l.asset === id);
  ok('Batch DEP Generated: aset baru 100.000 / bln ((5.050.000 − 250.000) / 48), SHN-0001 & BSM-0001 dikecualikan', DEP && s.b[0].status === 'GENERATED' && bl(RID).amount === 100000 && !bl('AST-SHN-0001') && !bl('AST-BSM-0001'));
  ok('D2: generator tidak punya tombol review', !(await has('#nv56-dreview-' + DEP)));
  await as('U-GAS'); await go(56, '?tab=DEP&id=' + DEP + '&r=d2');
  await click('#nv56-dreview-' + DEP); await submit();
  await click('#nv56-dapprove-' + DEP); await submit();
  ok('Meli review & approve batch', (await st()).b[0].status === 'APPROVED');
  await as('U-TAX'); await go(56, '?tab=DEP&id=' + DEP + '&r=d3');
  await click('#nv56-dpost-' + DEP); await submit();
  s = await st();
  const depJ = s.j.find((j) => j.id === s.b[0].journal);
  ok('D12/D13: posting batch → jurnal POSTED Dr 6220 / Cr 1519 seimbang = total batch', s.b[0].status === 'POSTED' && depJ.status === 'POSTED' && bal(depJ) && depJ.lines.every((l) => /^6220|^1519/.test(l.acc)) && depJ.lines.reduce((x, l) => x + l.dr, 0) === s.b[0].total);
  ok('D11: kartu Posted Accumulated & tabel baris POSTED', /Posted/.test(await txt('#nv56-dep')) && (await S(() => document.querySelectorAll('#nv56-dep tbody tr').length)) >= 5);
  await shot('05-dep-posted');
  await click('#nv56-gen'); await sel('nv56-g-ent', 'BU-SPA'); await p.fill('#nv56-g-per', '2026-11'); await p.dispatchEvent('#nv56-g-per', 'change'); await wait(200); await submit();
  ok('D4: aset + periode unik — generate ulang ditolak', /eligible/.test(await toast()));
  await S(() => HAWK.ui.closeModal());

  console.log('Disposal via UI');
  await as('U-AST'); await go(56, '?tab=DSP&r=x1');
  await click('#nv56-new-dsp');
  await sel('nv56-f-asset', 'AST-TRK-0001'); await sel('nv56-f-type', 'SALE'); await fill('nv56-f-reason', 'Mesin sudah tidak efisien'); await click('#nv56-phs-dsp');
  await submit();
  s = await st();
  const DSP = (s.d.find((d) => d.asset === 'AST-TRK-0001') || {}).id;
  ok('Ajukan disposal → DSP Pending Verification, aset Pending Disposal', DSP && s.a.find((a) => a.id === 'AST-TRK-0001').status === 'PENDING_DISPOSAL');
  await click('#nv56-xverify-' + DSP);
  await sel('nv56-f-cond', 'Menurun'); await fill('nv56-f-note', 'Motor lemah, dicek fisik di outlet'); await click('#nv56-phs-ver');
  await submit();
  ok('Verifikasi fisik → Pending Financial Review', (await st()).d.find((d) => d.id === DSP).status === 'PENDING_REVIEW');
  await as('U-TAX'); await go(56, '?tab=DSP&id=' + DSP + '&r=x2');
  await click('#nv56-xreview-' + DSP);
  await fill('nv56-f-eproc', '9000000'); await fill('nv56-f-ecost', '250000');
  await submit();
  s = await st();
  ok('Review finansial: NBV dari akumulasi terposting (saldo awal + Nov)', s.d.find((d) => d.id === DSP).status === 'PENDING_APPROVAL' && s.d.find((d) => d.id === DSP).review.nbv === 28500000 - 18321429);
  await as('U-GAS'); await go(56, '?tab=DSP&id=' + DSP + '&r=x3');
  ok('D1: SPV Accounting tidak menyetujui disposal', !(await has('#nv56-xapprove-' + DSP)));
  await as('U-FIN'); await go(56, '?tab=DSP&id=' + DSP + '&r=x4');
  await click('#nv56-xapprove-' + DSP); await submit();
  ok('Asri (Finance Manager) approve → Approved, fisik belum dieksekusi', await S((id) => { const d = HAWK.store.state.disposals.find((x) => x.id === id); return d.status === 'APPROVED' && d.physical === 'NOT_EXECUTED'; }, DSP));
  await as('U-SPV'); await go(56, '?tab=DSP&r=x5');
  ok('Supervisor: hanya tab Asset Disposal', JSON.stringify(await S(() => [...document.querySelectorAll('.nv56-tabs .tab')].map((t) => t.dataset.v))) === '["DSP"]' && (await has('#nv56-outlet-note')));
  ok('Supervisor outlet lain (Mila) tidak melihat aksi eksekusi aset Teuku Umar', !(await has('#nv56-xexec-' + DSP)));
  await as('U-SPV3'); await go(56, '?tab=DSP&r=x6');
  ok('NV-02: tugas eksekusi fisik untuk Dewik', await S((id) => HAWK.tasks(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-SPV3')).some((t) => t.nv === 56 && t.ref === id && t.kind === 'dspexec'), DSP));
  ok('Supervisor: nilai finansial dibatasi (Restricted)', /Restricted/.test(await txt('#nv56-disp')));
  await click('#nv56-xexec-' + DSP);
  await fill('nv56-f-edate', '2026-11-08'); await fill('nv56-f-method', 'Dijual ke pihak ketiga'); await click('#nv56-phs-exe');
  await shot('06-dsp-exec-outlet');
  await submit();
  ok('Dewik eksekusi fisik + bukti → Pending Confirmation', await S((id) => HAWK.store.state.disposals.find((x) => x.id === id).physical === 'PENDING_CONFIRMATION', DSP));
  await as('U-AST'); await go(56, '?tab=DSP&id=' + DSP + '&r=x7');
  await click('#nv56-xconfirm-' + DSP); await fill('nv56-f-note', 'Barang sudah keluar dari outlet'); await submit();
  ok('D17: konfirmasi Asset PIC → tanggal efektif = tanggal eksekusi', await S((id) => HAWK.store.state.disposals.find((x) => x.id === id).effectiveDate === '2026-11-08', DSP));
  await as('U-FIN'); await go(56, '?tab=DSP&id=' + DSP + '&r=x8');
  ok('D2: approver (Asri) tidak punya tombol posting disposal', !(await has('#nv56-xpost-' + DSP)));
  await as('U-TAX'); await go(56, '?tab=DSP&id=' + DSP + '&r=x9');
  await click('#nv56-xpost-' + DSP); await fill('nv56-f-proc', '9100000'); await fill('nv56-f-dcost', '250000'); await submit();
  s = await st();
  const dj = s.j.find((j) => j.id === s.d.find((d) => d.id === DSP).journal);
  const L = (acc) => dj.lines.filter((l) => l.acc.startsWith(acc)).reduce((x, l) => x + l.dr - l.cr, 0);
  ok('D16: disposal diposting → jurnal POSTED seimbang (1519, 1130, 1510, 2130, rugi 7210 1.328.571), aset Disposed', s.d.find((d) => d.id === DSP).status === 'COMPLETED' && dj.status === 'POSTED' && bal(dj) && L('1519') === 18321429 && L('1130') === 9100000 && L('1510') === -28500000 && L('2130') === -250000 && L('7210') === 1328571 && s.a.find((a) => a.id === 'AST-TRK-0001').status === 'DISPOSED');
  await shot('07-dsp-completed');

  console.log('History, notifications, NV-54, deep links');
  await go(56, '?tab=HIS&r=h1');
  ok('Financial History memuat kapitalisasi, depresiasi & disposal', await S(([a, b2, c]) => { const t = document.querySelector('#nv56-his').innerText; return t.includes(a) && t.includes(b2) && t.includes(c); }, [RID, 'AST-UBD-0001', 'AST-TRK-0001']));
  await shot('08-history');
  await as('U-AST');
  const notes = await S(() => HAWK.assetNotifications(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-AST')).filter((n) => /Disposal|Kapitalisasi|dikapitalisasi|eksekusi/i.test(n.title)).map((n) => n.title));
  ok('NV-03: notifikasi Asset PIC dari aksi NV-56 (approval FM, eksekusi outlet, posting)', notes.includes('Disposal disetujui Finance Manager') && notes.includes('Outlet mencatat eksekusi fisik disposal') && notes.includes('Aset dikapitalisasi (Active)'), notes);
  ok('NV-02 Asset PIC: tugas Verifikasi Fisik Disposal (dokumen migrasi)', await S(() => HAWK.tasks(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-AST')).some((t) => t.nv === 56 && t.kind === 'dspverify')));
  await go(54, '?id=AST-UBD-0001&tab=FIN&r=n1');
  await S(() => { const t = document.querySelector('.nv54-tabs .tab[data-v="FIN"]'); t && t.click(); }); await wait(250);
  ok('NV-54: akumulasi terposting (653.333 + 163.333) & baris Posted dengan jurnal', /Rp 816\.666/.test(await txt('#nv54-fcards')) && /Posted/.test(await txt('#nv54-dep-t')) && /JV|JRN|GL/.test(await txt('#nv54-dep-t')));
  await go(56, '?sec=disp&id=AST-BSM-0001&r=n2');
  ok('NV-04/NV-54 deep link ?sec=disp → tab Disposal disorot', (await S(() => document.getElementById('nv56-disp').classList.contains('nv56-hl'))));

  console.log('Owner view-only, export');
  await as('U-OWN'); await go(56, '?tab=CAP&r=o1');
  ok('Owner: view only (catatan + tanpa tombol aksi)', (await has('#nv56-ro')) && !(await S(() => document.querySelector('#view [data-a^="cap"][id^="nv56-"], #nv56-gen, #nv56-new-dsp'))));
  await shot('09-owner');
  await as('U-TAX');
  for (const t of ['CAP', 'DEP', 'DSP', 'HIS']) {
    await go(56, '?tab=' + t + '&r=e' + t);
    await p.click('#nv56-export'); await wait(300);
    const le = await S(() => HAWK.lastExport && { head: HAWK.lastExport.head, rows: HAWK.lastExport.rows, name: HAWK.lastExport.name });
    const miss = le ? cols[t].hs.filter((h) => h !== 'Aksi' && !le.head.map((x) => String(x).replace(' (bulan)', '')).includes(h)) : ['-'];
    ok(`Export ${t}: semua kolom tabel ada di file, ada baris`, le && !miss.length && le.rows > 0 && /NV56/.test(le.name), { miss, rows: le && le.rows });
  }

  console.log('Responsive');
  for (const [w, h, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h });
    await go(56, '?tab=DSP&r=g' + n);
    ok(`${n}: NV-56 tidak melebar melewati header halaman`, await S(() => { const v = document.querySelector('.nv56').getBoundingClientRect(); const ph = document.querySelector('.page-head').getBoundingClientRect(); return v.right <= ph.right + 2; }));
    await shot('10-' + n);
  }

  ok('Tidak ada error JS', errs.length === 0, errs.slice(0, 5));
  const pass = results.filter((x) => x.ok).length;
  console.log(`\n${pass} lulus, ${results.length - pass} gagal`);
  await b.close();
  process.exit(results.length - pass ? 1 : 0);
})();
