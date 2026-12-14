/* E2E — NV-40 Product Register (NP-HAWK-FINANCE-NV40-PRODUCT-REGISTER-001, Aji 2026-12-14): Tab 1 Product Register
   membaca Product Master yang ada (s.items), 9 kolom, filter & search, Product Details (view only), form Register / Edit
   = PREVIEW VISUAL (simpan BLOCKED: belum ada item.create / item.update), NV-04 Quick Action Register Produk → tab ini.
   Run: node tests/e2e-nv40-product-register.js [screenshotDir] */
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
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || info === undefined ? '' : ' — ' + JSON.stringify(info)));
  };
  const wait = (ms = 220) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const go = async (nv, qs = '') => { await S(([n, q]) => { location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(260); };
  const as = async (uid) => { await S((id) => { HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(150); };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tab = async (v) => { await p.click(`.nv40-tabs .tab[data-v="${v}"]`); await wait(); };
  const heads = () => S(() => [...document.querySelectorAll('#nv40-body table thead th')].map((t) => t.innerText.trim()));
  const ids = () => S(() => [...document.querySelectorAll('.nv40-prow')].map((r) => r.dataset.item));
  const closeM = () => S(() => HAWK.ui.closeModal && HAWK.ui.closeModal());

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));
  const snap = await S(() => JSON.stringify(HAWK.store.state.items));
  const nItems = await S(() => HAWK.store.state.items.length);

  console.log('Tab order & default');
  await S(() => { HAWK.ui.local[40] = { ps: '50' }; });
  await go(40, '?r=1');
  const tabs = await S(() => [...document.querySelectorAll('.nv40-tabs .tab')].map((t) => t.innerText.trim()));
  ok('7 tab NV-40 berurutan, Product Register pertama', JSON.stringify(tabs) === JSON.stringify(['Product Register', 'Stock Movement & Availability', 'Stock Usage', 'Stock Ledger', 'Min & Max Setting', 'Item Details', 'Stock Order Tracking']), tabs);
  ok('Landing default tetap Stock Movement (deep link lama tidak berubah)', await S(() => document.querySelector('.nv40-tabs .tab.on, .nv40-tabs .tab[aria-selected="true"]').dataset.v === 'MOV'));

  console.log('Tab 1 — Product Register');
  await tab('REG');
  const h = await heads();
  ok('9 kolom sesuai NP', JSON.stringify(h) === JSON.stringify(['Item Code', 'Barcode', 'Item Name', 'Item Category', 'Inventory Unit', 'Purchase Unit', 'Conversion Qty', 'Status', 'Aksi']), h);
  ok('Semua item Product Master tampil (satu master, tanpa duplikat)', (await ids()).length === nItems, await ids());
  const cards = await S(() => [...document.querySelectorAll('#nv40-pcards .nv40-pcard')].map((c) => [c.dataset.k, c.querySelector('b').innerText.trim(), !!c.querySelector('.nv40-pblk')]));
  ok('Kartu Registered = jumlah item; Active / Inactive "—" + BLOCKED (field status belum ada)', JSON.stringify(cards) === JSON.stringify([['ALL', String(nItems), false], ['ACTIVE', '—', true], ['INACTIVE', '—', true]]), cards);
  const r0 = await S(() => { const r = document.querySelector('.nv40-prow'); return [...r.children].map((x) => x.innerText.trim()); });
  const it0 = await S(() => { const i = HAWK.store.state.items.slice().sort((a, b) => a.id.localeCompare(b.id))[0]; return [i.id, i.barcode || '', i.name, i.cat || '', i.unit || '']; });
  ok('Baris pertama = data Product Master (kode, barcode, nama, kategori, unit)', JSON.stringify(r0.slice(0, 5)) === JSON.stringify(it0), [r0, it0]);
  ok('Purchase Unit / Conversion / Status = Not available (tidak dikarang)', r0[5] === 'Not available' && r0[6] === 'Not available' && r0[7] === 'Not available', r0);
  ok('Filter Status nonaktif + BLOCKED', await S(() => document.getElementById('nv40-p-st').disabled && !!document.querySelector('#nv40-p-st').closest('.field').querySelector('.nv40-pblk')));
  ok('Catatan sumber data tampil', await S(() => /Product Master yang sudah ada/.test(document.getElementById('nv40-p-note').innerText)));
  await shot('03-product-register');

  console.log('Search & filter');
  const cat = await S(() => HAWK.store.state.items[0].cat);
  await p.selectOption('#nv40-p-cat', cat); await wait();
  const expCat = await S((c) => HAWK.store.state.items.filter((i) => i.cat === c).length, cat);
  ok('Filter kategori bekerja', (await ids()).length === expCat && expCat > 0, [await ids(), expCat]);
  await p.selectOption('#nv40-p-cat', ''); await wait();
  const it1 = await S(() => HAWK.store.state.items[1]);
  await p.fill('#nv40-q', it1.name.slice(0, 6)); await p.press('#nv40-q', 'Enter'); await S(() => document.getElementById('nv40-q').dispatchEvent(new Event('change', { bubbles: true }))); await wait(400);
  const afterQ = await ids();
  ok('Search nama menyaring baris', afterQ.includes(it1.id) && afterQ.length < nItems, afterQ);
  await go(40, '?tab=REG&r=2'); await tab('REG');
  ok('Reset filter mengembalikan semua item', (await ids()).length === nItems);

  console.log('Product Details');
  await p.click(`.nv40-prow[data-item="${it0[0]}"] .nv40-pdet`); await wait();
  const dt = await S(() => { const d = document.getElementById('nv40-pdetail'); return d && [...d.querySelectorAll('dt')].map((x) => x.innerText.trim()); });
  ok('Modal Product Details terbuka dengan 10 field form + field master lain', dt && ['Item Code', 'Barcode', 'Item Name', 'Item Category', 'Inventory Unit', 'Purchase Unit', 'Conversion Qty', 'Specification', 'Product Photo', 'Status'].every((k) => dt.includes(k)), dt);
  ok('Detail: Spec / Photo / Status = Not available', await S(() => [...document.querySelectorAll('#nv40-pdetail dd .nv40-pna')].length === 5));
  await shot('04-product-details');
  await p.click('#nv40-p-toitem'); await wait(300);
  ok('Lihat Item Details → tab Item Details item yang sama', await S((id) => document.querySelector('.nv40-tabs .tab[data-v="ITEM"]').classList.contains('on') || HAWK.ui.local[40].tab === 'ITEM', it0[0]));
  await tab('REG');

  console.log('Register / Edit = preview visual');
  await p.click('#nv40-p-new'); await wait();
  ok('Form Register terbuka (mode NEW) dengan alert preview', await S(() => document.getElementById('nv40-pform').dataset.mode === 'NEW' && !!document.getElementById('nv40-pform-preview')));
  const fids = ['code', 'bar', 'name', 'cat', 'unit', 'punit', 'conv', 'status', 'spec', 'photo'];
  ok('10 field form sesuai NP', await S((f) => f.every((k) => !!document.getElementById('nv40-pf-' + k)), fids));
  ok('Tombol simpan nonaktif (BLOCKED item.create)', await S(() => document.getElementById('nv40-pf-save').disabled && /item\.create/.test(document.getElementById('nv40-pf-save').title)));
  ok('Upload foto nonaktif', await S(() => document.getElementById('nv40-pf-photo').disabled));
  await p.fill('#nv40-pf-code', 'BHP-TEST'); await p.fill('#nv40-pf-name', 'Uji Preview');
  await p.click('#nv40-pf-save', { force: true }).catch(() => {}); await wait();
  ok('Isi form + klik simpan tidak menambah item', (await S(() => HAWK.store.state.items.length)) === nItems);
  await shot('05-register-form-preview');
  await closeM(); await wait();
  await p.click(`.nv40-prow[data-item="${it0[0]}"] .nv40-pedit`); await wait();
  ok('Form Edit (mode EDIT) terisi dari Product Master, kode terkunci', await S((i) => document.getElementById('nv40-pform').dataset.mode === 'EDIT' && document.getElementById('nv40-pf-code').value === i[0] && document.getElementById('nv40-pf-code').disabled && document.getElementById('nv40-pf-name').value === i[2], it0));
  ok('Simpan Perubahan nonaktif', await S(() => document.getElementById('nv40-pf-save').disabled));
  await closeM(); await wait();
  ok('Product Master tidak berubah sama sekali', (await S(() => JSON.stringify(HAWK.store.state.items))) === snap);

  console.log('Export');
  await S(() => { HAWK.lastExport = null; });
  await p.click('#nv40-export'); await wait(300);
  const ex = await S(() => HAWK.lastExport && { name: HAWK.lastExport.name, rows: HAWK.lastExport.rows, head: HAWK.lastExport.head });
  ok('Export Excel Product Register (8 kolom data)', ex && /ProductRegister/.test(ex.name) && ex.rows === nItems && ex.head.length === 8, ex);

  console.log('NV-04 Register Produk');
  await go(4);
  ok('Quick Action Register Produk aktif (bukan BLOCKED)', await S(() => { const q = document.querySelector('.nv4-qa[data-qa="REG_PRD"]'); return q && !q.classList.contains('is-off') && q.dataset.nav === '40'; }));
  await p.click('.nv4-qa[data-qa="REG_PRD"]'); await wait(400);
  ok('Klik → NV-40 tab Product Register, form Register terbuka', await S(() => /#\/nv\/40/.test(location.hash) && HAWK.ui.local[40].tab === 'REG' && !!document.getElementById('nv40-pform') && document.getElementById('nv40-pform').dataset.mode === 'NEW'));
  await closeM(); await wait();

  console.log('Other tabs intact');
  for (const v of ['MOV', 'USE', 'LED', 'MM', 'ITEM', 'ORD']) { await tab(v); ok('Tab ' + v + ' render tanpa error', await S(() => !!document.getElementById('nv40-body'))); }

  console.log('Role lain');
  await as('U-FIN'); await go(40);
  ok('Role non-ASSET: NV-40 tanpa tab Product Register (view ASSET-only)', await S(() => !document.querySelector('.nv40-tabs .tab[data-v="REG"]')));

  console.log('Mobile');
  await as('U-AST'); await p.setViewportSize({ width: 390, height: 844 });
  await go(40, '?tab=REG&r=3');
  ok('Mobile: tabel Product Register tampil', (await ids()).length === nItems);
  await shot('06-product-register-mobile');

  ok('Tanpa error console / page', errs.length === 0, errs);
  await b.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
