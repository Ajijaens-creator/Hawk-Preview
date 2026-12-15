/* E2E — NV-53 Edit Asset Master: Warranty Expiry date picker (NP-HAWK-FINANCE-NV53-DATE-PICKER-001, Aji 15 Des 2026).
   Root cause: kontainer form memakai data-id → shell.js menjalankan preventDefault + openRecord untuk klik di dalamnya,
   sehingga kalender input type=date tidak terbuka. Data uji di state browser (localStorage di-reset).
   Run: node tests/e2e-nv53-warranty-date.js [screenshotDir] */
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
  const ok = (name, cond, info) => { results.push({ name, ok: !!cond }); console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || info === undefined ? '' : ' — ' + JSON.stringify(info))); };
  const wait = (ms = 220) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const shot = async (name) => { if (!shotDir) return; const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' }); await p.screenshot({ path: path.join(shotDir, name + '.png') }); await h.evaluate((e) => e.remove()); };
  const A = 'AST-UBD-0001';
  const drawerOn = () => S(() => document.getElementById('drawer').classList.contains('on'));
  const openEdit = async () => { await S(() => { location.hash = '#/nv/53'; HAWK.render(); }); await wait(300); await S((A) => [...document.querySelectorAll('[data-a="edit"]')].find((x) => x.dataset.p === A).click(), A); await wait(300); };
  const asset = () => S((A) => { const a = HAWK.store.state.assets.find((x) => x.id === A); return { warranty: a.warranty || '', warrantyStart: a.warrantyStart || '', acq: a.cost, loc: a.location, org: a.org, hist: (a.history || []).length }; }, A);

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); HAWK.setUser('U-AST', { tour: false }); HAWK.setScope('ALL', 'ALL'); });
  await S(() => { window.__dp = {}; document.addEventListener('click', (e) => { if (e.target.id) window.__dp[e.target.id] = e.defaultPrevented; }); });
  const a0 = await asset();
  await openEdit();
  ok('Form Edit Asset Master terbuka', await S(() => !!document.getElementById('nv53-edit')));
  ok('Kontainer form tidak memakai data-id (pemicu drawer)', await S(() => !document.getElementById('nv53-edit').hasAttribute('data-id')));
  const w = await S(() => { const i = document.getElementById('nv53-e-war'); return { type: i.type, dis: i.disabled, ro: i.readOnly }; });
  ok('Warranty Expiry: type=date, tidak disabled, tidak readonly', w.type === 'date' && !w.dis && !w.ro, w);
  await p.click('#nv53-e-war'); await wait(200);
  ok('Klik Warranty Expiry tidak di-preventDefault (kalender native bisa terbuka)', (await S(() => window.__dp['nv53-e-war'])) === false, await S(() => window.__dp));
  ok('Klik Warranty Expiry tidak membuka drawer dokumen', !(await drawerOn()));
  ok('Input Warranty Expiry mendapat fokus', await S(() => document.activeElement && document.activeElement.id === 'nv53-e-war'));
  ok('showPicker() tersedia & tidak diblokir', await S(() => { try { document.getElementById('nv53-e-war').showPicker(); return true; } catch (e) { return /user gesture/i.test(e.message) ? 'gesture' : e.message; } }).then((r) => r === true || r === 'gesture'));
  await p.click('#nv53-e-wstart'); await wait(150);
  ok('Klik Warranty Start juga normal', (await S(() => window.__dp['nv53-e-wstart'])) === false && !(await drawerOn()));
  await p.click('#nv53-e-name'); await wait(100);
  ok('Klik field teks lain tidak membuka drawer', !(await drawerOn()));
  await shot('01-edit-form-no-drawer');

  console.log('Pilih, simpan, edit, hapus');
  await p.fill('#nv53-e-war', '2020-01-15'); await wait(100);
  ok('Tanggal lampau dapat diisi', (await p.inputValue('#nv53-e-war')) === '2020-01-15');
  await p.fill('#nv53-e-wstart', ''); 
  await p.click('#nv53-e-save'); await wait(350);
  ok('Simpan lewat asset.updateMaster: tanggal lampau tersimpan', (await asset()).warranty === '2020-01-15', await asset());
  await openEdit();
  ok('Dibuka ulang: nilai tersimpan tampil', (await p.inputValue('#nv53-e-war')) === '2020-01-15');
  await p.fill('#nv53-e-war', '2028-06-30'); await p.click('#nv53-e-save'); await wait(350);
  ok('Tanggal mendatang: edit tersimpan', (await asset()).warranty === '2028-06-30');
  await S((A) => { location.hash = '#/nv/54?id=' + A; HAWK.render(); }, A); await wait(400);
  const exp = await S(() => HAWK.U.date('2028-06-30'));
  const nv54 = await S(() => document.getElementById('view').innerText);
  ok('NV-54 Warranty Expiry Date menampilkan tanggal tersimpan (format standar)', nv54.includes(exp) && /Warranty Expiry Date/.test(nv54), exp);
  await shot('02-nv54-warranty');
  await openEdit();
  await p.fill('#nv53-e-war', ''); await p.click('#nv53-e-save'); await wait(350);
  ok('Warranty Expiry opsional: dapat dikosongkan', (await asset()).warranty === '');
  await S((A) => { location.hash = '#/nv/54?id=' + A; HAWK.render(); }, A); await wait(400);
  ok('NV-54 setelah dikosongkan: Warranty Expiry Date tidak tersedia (bukan tanggal palsu)', !(await S(() => document.getElementById('view').innerText)).includes(exp));
  const a1 = await asset();
  ok('Nilai perolehan, lokasi, outlet tidak berubah', a1.acq === a0.acq && a1.loc === a0.loc && a1.org === a0.org, [a0, a1]);
  ok('Riwayat audit bertambah (3 perubahan tercatat)', a1.hist === a0.hist + 3, [a0.hist, a1.hist]);
  ok('Validasi lama tetap: Warranty Start > Expiry ditolak', await S((A) => HAWK.api.call('asset.updateMaster', { id: A, changes: { warrantyStart: '2027-01-01', warranty: '2026-01-01' } }, HAWK.store.state.users.find((u) => u.id === 'U-AST')).error.code === 'VALIDATION', A));
  ok('Drawer dokumen tetap bisa dibuka lewat aksi eksplisit', await S((A) => { HAWK.openRecord(A); const r = document.getElementById('drawer').classList.contains('on'); HAWK.ui.closeDrawer(); return r; }, A));
  ok('Tidak ada error JS', errs.length === 0, errs);
  const pass = results.filter((x) => x.ok).length;
  console.log(`NV-53 Warranty date e2e: ${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
