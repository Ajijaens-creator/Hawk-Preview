/* E2E — NV-46 Stock Count input bug fix (NP-HAWK-FINANCE-NV46-STOCK-COUNT-001, Aji 15 Des 2026).
   Klik / ketik di Physical Stock tidak boleh membuka drawer dokumen (JSON + audit). Variance & Status diperbarui langsung.
   Data uji dibuat di state browser (localStorage di-reset), bukan seed. Run: node tests/e2e-nv46-stock-count-input.js [screenshotDir] */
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
  const drawerOpen = () => S(() => { const d = document.getElementById('drawer'); return !!d && d.classList.contains('on'); });
  const st = (i) => S((i) => { const r = document.querySelectorAll('#nv46-so-detail .nv46-crow')[i]; return r && r.querySelector('.nv46-cst').dataset.st; }, i);
  const vr = (i) => S((i) => document.querySelectorAll('#nv46-so-detail .nv46-crow')[i].children[6].innerText.trim(), i);
  const openSo = async (id) => { await S(() => { location.hash = '#/nv/46'; HAWK.render(); }); await wait(300); await S((id) => { const d = document.getElementById('nv46-so-detail'); if (d && d.dataset.opId === id) return; [...document.querySelectorAll('[data-a="openSo"]')].find((x) => x.dataset.p === id).click(); }, id); await wait(300); };

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); HAWK.setUser('U-AST', { tour: false }); HAWK.setScope('ALL', 'ALL'); });
  const id = await S(() => { const u = HAWK.store.state.users.find((x) => x.id === 'U-AST'); const r = HAWK.api.call('iac.create', { wh: 'WH-SHN', type: 'MONTHLY', date: '2026-11-30', pic: 'U-AST' }, u); HAWK.api.call('iac.start', { id: r.data.id }, u); return r.data.id; });
  const snap0 = await S((id) => JSON.stringify(HAWK.store.state.opnames.find((o) => o.id === id).lines.map((l) => l.system)) + HAWK.store.state.opnames.find((o) => o.id === id).cutoff, id);
  const led0 = await S(() => JSON.stringify(HAWK.store.state.ledger));
  await openSo(id);
  ok('Detail Stock Opname terbuka (' + id + ')', await S(() => !!document.getElementById('nv46-so-detail')));
  ok('Kontainer detail tidak lagi memakai data-id (pemicu drawer)', await S(() => !document.getElementById('nv46-so-detail').hasAttribute('data-id') && !!document.getElementById('nv46-so-detail').dataset.opId));
  const n = await S(() => document.querySelectorAll('#nv46-so-detail .nv46-crow').length);
  const sys = await S(() => [...document.querySelectorAll('#nv46-so-detail .nv46-crow')].map((r) => +r.children[4].innerText.trim()));

  console.log('Input interaction');
  await p.click('#nv46-c-0'); await wait(300);
  ok('Klik Physical Stock tidak membuka drawer', !(await drawerOpen()));
  ok('Tidak ada JSON mentah di layar', await S(() => !/"v2": true/.test(document.body.innerText)));
  await p.keyboard.type(String(sys[0])); await wait(150);
  ok('Ketik nilai: drawer tetap tertutup, nilai masuk', !(await drawerOpen()) && (await p.inputValue('#nv46-c-0')) === String(sys[0]));
  ok('IMP-05 nilai = sistem → Match (langsung)', (await st(0)) === 'MATCH', await st(0));
  ok('IMP-04 Variance 0', (await vr(0)) === '0', await vr(0));
  await p.keyboard.press('Tab'); await wait(120);
  ok('Navigasi keyboard: Tab pindah ke input berikutnya', await S(() => document.activeElement && document.activeElement.id === 'nv46-c-1'), await S(() => document.activeElement && document.activeElement.id));
  await p.keyboard.type(String(sys[1] + 2)); await wait(150);
  ok('IMP-05 nilai ≠ sistem → Discrepancy', (await st(1)) === 'DISC');
  ok('IMP-04 Variance = fisik − sistem (+2)', (await vr(1)) === '+2', await vr(1));
  await p.click('#nv46-c-2'); await p.keyboard.type('0'); await wait(150);
  ok('Nol diterima sebagai hasil hitung (bukan Not Counted)', (await st(2)) === (sys[2] === 0 ? 'MATCH' : 'DISC') && (await vr(2)) === (sys[2] === 0 ? '0' : String(-sys[2])), [await st(2), await vr(2)]);
  ok('Baris kosong tetap Not Counted', (await st(3)) === 'NC');
  await p.fill('#nv46-c-3', '1.5'); await p.dispatchEvent('#nv46-c-3', 'input'); await wait(120);
  ok('Desimal ditandai Invalid (presisi bilangan bulat — tidak ada aturan desimal per unit)', (await st(3)) === 'INV');
  await p.fill('#nv46-c-3', ''); await p.dispatchEvent('#nv46-c-3', 'input'); await wait(120);
  ok('Dikosongkan lagi → Not Counted', (await st(3)) === 'NC');
  ok('Tidak ada drawer setelah semua interaksi', !(await drawerOpen()));
  await shot('01-typing-no-drawer');

  console.log('Save Draft & Submit');
  const u = 'U-AST';
  const neg = await S(([id, n]) => HAWK.api.call('iac.saveCount', { id, counts: Array.from({ length: n }, (_, i) => (i === 0 ? -1 : null)) }, HAWK.store.state.users.find((x) => x.id === 'U-AST')), [id, n]);
  ok('Negatif ditolak engine', !neg.ok && neg.error.code === 'VALIDATION', neg.error);
  const dec = await S(([id, n]) => HAWK.api.call('iac.saveCount', { id, counts: Array.from({ length: n }, (_, i) => (i === 0 ? 1.5 : null)) }, HAWK.store.state.users.find((x) => x.id === 'U-AST')), [id, n]);
  ok('Desimal ditolak engine (bilangan bulat)', !dec.ok && dec.error.code === 'VALIDATION');
  await p.click('#nv46-save'); await wait(350);
  const saved = await S((id) => HAWK.store.state.opnames.find((o) => o.id === id).lines.map((l) => l.counted), id);
  ok('Save Draft parsial tersimpan (3 baris, sisanya kosong)', saved[0] === sys[0] && saved[1] === sys[1] + 2 && saved[2] === 0 && saved.slice(3).every((x) => x === null), saved);
  await openSo(id);
  ok('Dibuka ulang: nilai tersimpan tampil', (await p.inputValue('#nv46-c-1')) === String(sys[1] + 2) && (await st(1)) === 'DISC');
  await p.click('#nv46-submit'); await wait(300);
  ok('Submit ditolak bila masih ada item belum dihitung', await S((id) => HAWK.store.state.opnames.find((o) => o.id === id).status === 'COUNTING', id));
  for (let i = 3; i < n; i++) { await p.fill('#nv46-c-' + i, String(sys[i])); await p.dispatchEvent('#nv46-c-' + i, 'input'); }
  await p.click('#nv46-save'); await wait(300);
  await p.click('#nv46-submit'); await wait(350);
  ok('Submit for Review berhasil setelah semua terisi', await S((id) => HAWK.store.state.opnames.find((o) => o.id === id).status === 'SUBMITTED', id));
  const snap1 = await S((id) => JSON.stringify(HAWK.store.state.opnames.find((o) => o.id === id).lines.map((l) => l.system)) + HAWK.store.state.opnames.find((o) => o.id === id).cutoff, id);
  ok('Snapshot sistem & cut-off asli tidak berubah', snap0 === snap1);
  ok('Stock Ledger tidak berubah (tidak ada adjustment otomatis)', led0 === (await S(() => JSON.stringify(HAWK.store.state.ledger))));
  ok('Riwayat audit opname tetap tersedia', await S((id) => { const o = HAWK.store.state.opnames.find((x) => x.id === id); return (o.history || []).length >= 3 && HAWK.store.state.audit.some((a) => a.op === 'iac.saveCount' && a.ref === id); }, id));
  await openSo(id);
  ok('Riwayat tampil di detail', await S(() => /Riwayat|riwayat/.test(document.getElementById('nv46-so-detail').innerText)));
  await shot('02-submitted');
  ok('Drawer dokumen tetap bisa dibuka lewat aksi eksplisit (HAWK.openRecord)', await S((id) => { HAWK.openRecord(id); const d = document.getElementById('drawer'); const r = d && d.classList.contains('on'); HAWK.ui.closeDrawer && HAWK.ui.closeDrawer(); return r; }, id));
  const tabs = await S(() => [...document.querySelectorAll('.nv46-tabs .tab, .nv46 .tabs .tab')].length);
  ok('Lima tab NV-46 tetap ada', tabs === 5, tabs);
  ok('Tidak ada error JS', errs.length === 0, errs);
  const pass = results.filter((x) => x.ok).length;
  console.log(`NV-46 Stock Count input e2e: ${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
