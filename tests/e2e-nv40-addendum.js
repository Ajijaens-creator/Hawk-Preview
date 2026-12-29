/* E2E — NV-40 Addendum 001 (Aji 2026-12-14, AD1–AD10): Tab 2 Stock Usage (10 kolom), Tab 4 Min & Max Setting (11 kolom,
   simpan + riwayat + audit), master Lead Time Produk × Supplier di NV-33 (Purchasing), NV-04 quick action Min & Max.
   Fixture opname/ledger hanya disuntik ke state DEMO di memori browser test (AD10: tanpa seed baru).
   Run: node tests/e2e-nv40-addendum.js [screenshotDir] */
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
  const row = (cls, key) => S(([c, k]) => { const r = document.querySelector(`.${c}[data-key="${k}"]`); return r ? [...r.children].map((x) => x.innerText.trim().replace(/\s+/g, ' ')) : null; }, [cls, key]);
  const setSel = async (id, v) => { await p.selectOption('#' + id, v); await wait(); };

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));

  console.log('Tab 2 — Stock Usage');
  await S(() => { HAWK.ui.local[40] = { ps: '50' }; });
  await go(40, '?tab=USE&r=1');
  ok('7 tab NV-40 (Product Register + 6 tab), tanpa penanda "menunggu baseline"', await S(() => document.querySelectorAll('.nv40-tabs .tab').length === 7 && !document.querySelector('.nv40-lock') && !document.getElementById('nv40-blocked')));
  ok('Stock Usage: 10 kolom sesuai Addendum', JSON.stringify(await heads()) === JSON.stringify(['Location', 'Item', 'Season', 'System Usage', 'Real Usage', 'Variance Qty', 'Variance %', 'Avg Daily Usage', 'Usage Status', 'Reason']), await heads());
  const shn = await row('nv40-urow', 'WH-SHN|BHP-003');
  ok('Seed: Handuk @ Shanti System Usage 20, ADU 2,5/hari (8 hari), Belum ada opname, season Low (Nov)', shn && /^20/.test(shn[3]) && /Belum ada opname/.test(shn[4]) && /^2,5/.test(shn[7]) && /8 hari/.test(shn[7]) && /Belum ada opname/.test(shn[8]) && shn[2] === 'Low', shn);
  ok('Tanpa transaksi → Belum ada data (bukan angka buatan)', /Belum ada data/.test((await row('nv40-urow', 'WH-UBD|BHP-006'))[8]));
  ok('Catatan formula & parameter (High Mei–Sep × 1,2) tampil', /High Season Mei–Jun–Jul–Agu–Sep × 1,2/.test(await S(() => document.getElementById('nv40-u-note').innerText)));
  /* fixture: 2 opname final → Real Usage & Abnormal */
  await S(() => {
    const st = HAWK.store.state;
    st.opnames = (st.opnames || []).concat([
      { id: 'OP-E2E-1', v2: true, wh: 'WH-UBD', status: 'COMPLETED', cutoff: '2026-10-31T08:00:00', date: '2026-10-31', lines: [{ item: 'BHP-008', system: 10, counted: 10 }] },
      { id: 'OP-E2E-2', v2: true, wh: 'WH-UBD', status: 'NO_ADJUSTMENT', cutoff: '2026-11-07T08:00:00', date: '2026-11-07', lines: [{ item: 'BHP-008', system: 6, counted: 4 }] },
    ]);
    st.ledger.push({ id: 'LG-E2E-1', ts: '2026-11-03T09:00:00', type: 'ISSUE', wh: 'WH-UBD', item: 'BHP-008', qty: -4, ref: 'E2E', cc: 'CC-UBD-OPS', by: 'U-WHS', note: 'E2E' });
    HAWK.render();
  });
  await wait();
  const ubd = await row('nv40-urow', 'WH-UBD|BHP-008');
  ok('Fixture: Real 6, Variance +2, 50%, Abnormal, tombol Isi alasan', ubd && /^6/.test(ubd[4]) && ubd[5] === '+2' && /^\+50%/.test(ubd[6]) && /Abnormal/.test(ubd[8]) && /Isi alasan/.test(ubd[9]), ubd);
  await setSel('nv40-u-st', 'ABNORMAL');
  ok('Filter Usage Status = Abnormal → 1 baris', (await S(() => document.querySelectorAll('.nv40-urow').length)) === 1);
  await shot('01-stock-usage-abnormal');
  await p.click('.nv40-urow[data-key="WH-UBD|BHP-008"] [data-a="ureason"]');
  await wait();
  ok('Modal alasan: daftar alasan opname', await S(() => document.querySelectorAll('#nv40-ur-code option').length === 8));
  await setSel('nv40-ur-code', 'OTHER');
  await p.click('#nv40-ur-save'); await wait();
  ok('Other tanpa catatan ditolak (modal tetap terbuka)', await S(() => document.getElementById('modal').classList.contains('on')));
  await setSel('nv40-ur-code', 'USAGE');
  await p.fill('#nv40-ur-note', 'Paket promo akhir pekan');
  await p.click('#nv40-ur-save'); await wait(300);
  const ubd2 = await row('nv40-urow', 'WH-UBD|BHP-008');
  ok('Alasan tersimpan & tampil (Usage Discrepancy + catatan + oleh Diana)', /Usage Discrepancy/.test(ubd2[9]) && /Paket promo/.test(ubd2[9]) && /Diana/.test(ubd2[9]), ubd2);
  ok('Audit usage.reason tercatat, stok tidak berubah', await S(() => HAWK.store.state.audit[0].op === 'usage.reason' && HAWK.selectors.stock(HAWK.store.state, 'WH-UBD', 'BHP-008').onHand === 6));
  await p.click('#nv40-reset'); await wait(300);
  await p.click('#nv40-export'); await wait(300);
  ok('Export Stock Usage: 12 kolom, semua baris', await S(() => HAWK.lastExport && /StockUsage/.test(HAWK.lastExport.name) && HAWK.lastExport.head.length === 12 && HAWK.lastExport.rows === document.querySelectorAll('.nv40-urow').length));
  await shot('02-stock-usage');

  console.log('Tab 4 — Min & Max Setting');
  await tab('MM');
  ok('Min & Max: 11 kolom sesuai Addendum', JSON.stringify(await heads()) === JSON.stringify(['Location', 'Item', 'Avg Daily Usage', 'Lead Time', 'Safety Stock', 'Max Coverage', 'Rec. Min', 'Rec. Max', 'Current Min', 'Current Max', 'Last Updated']), await heads());
  const m1 = await row('nv40-nrow', 'WH-SHN|BHP-003');
  ok('Handuk @ Shanti: ADU 2,86 (20 ÷ 7 hari periode data), tanda histori < 30 hari, LT 5 hari default, SS 9, Cov 40, Rec 24/64, Current 30/150 di atas rekomendasi', m1 && /^2,86/.test(m1[2]) && /7 hari/.test(m1[2]) && /Histori < 30 hari · indikatif/.test(m1[2]) && /^5 hari/.test(m1[3]) && /default/.test(m1[3]) && m1[4] === '9' && m1[5] === '40' && m1[6] === '24' && m1[7] === '64' && m1[8] === '30' && /^150/.test(m1[9]) && /Di atas rekomendasi/.test(m1[9]), m1);
  ok('Tanpa usage: "Data usage belum cukup", tanpa rekomendasi', /Data usage belum cukup/.test((await row('nv40-nrow', 'WH-PST|BHP-006'))[2]));
  await shot('03-minmax');
  await p.click('.nv40-nrow[data-key="WH-SHN|BHP-003"] [data-a="mmedit"]'); await wait();
  ok('Modal: periode data 2 Nov – 8 Nov ÷ 7 hari, tanda indikatif, prefill rekomendasi 24/64 + belum ada riwayat', await S(() => /⌈2,857 × 3⌉ = 9/.test(document.getElementById('nv40-mm').innerText) && /periode data 2 Nov 2026 – 8 Nov 2026\) ÷ 7 hari/.test(document.getElementById('nv40-mm').innerText) && !!document.getElementById('nv40-mm-short') && document.getElementById('nv40-mm-min').value === '24' && document.getElementById('nv40-mm-max').value === '64' && !!document.getElementById('nv40-mm-nohist')));
  await shot('04-minmax-modal');
  await p.fill('#nv40-mm-min', '8'); await p.click('#nv40-mm-save'); await wait();
  ok('Beda dari rekomendasi tanpa alasan → ditolak', await S(() => document.getElementById('modal').classList.contains('on') && HAWK.selectors.stock(HAWK.store.state, 'WH-SHN', 'BHP-003').min === 30));
  await p.fill('#nv40-mm-min', '20'); await p.fill('#nv40-mm-max', '10'); await p.fill('#nv40-mm-reason', 'uji'); await p.click('#nv40-mm-save'); await wait();
  ok('Min > Max ditolak', await S(() => HAWK.selectors.stock(HAWK.store.state, 'WH-SHN', 'BHP-003').min === 30));
  await p.fill('#nv40-mm-min', '24'); await p.fill('#nv40-mm-max', '64'); await p.fill('#nv40-mm-reason', ''); await p.click('#nv40-mm-save'); await wait(300);
  const m2 = await row('nv40-nrow', 'WH-SHN|BHP-003');
  ok('Simpan rekomendasi → Current 24/64, Sesuai rekomendasi, Last Updated Diana', m2[8] === '24' && /^64/.test(m2[9]) && /Sesuai rekomendasi/.test(m2[9]) && /Diana/.test(m2[10]), m2);
  ok('Riwayat & audit minmax.set (30/150 → 24/64)', await S(() => { const h = HAWK.store.state.minMaxHistory.slice(-1)[0]; return h.oldMin === 30 && h.oldMax === 150 && h.min === 24 && h.max === 64 && HAWK.store.state.audit[0].op === 'minmax.set'; }));
  await p.click('.nv40-nrow[data-key="WH-SHN|BHP-003"] [data-a="mmedit"]'); await wait();
  ok('Modal kedua menampilkan riwayat 1 baris', await S(() => document.querySelectorAll('.nv40-mmh').length === 1));
  await S(() => HAWK.ui.closeModal()); await wait();
  await go(40, '?tab=MOV&r=2');
  ok('Tab 1 memakai Min/Max baru (24/64)', await S(() => { const r = document.querySelector('.nv40-mrow[data-key="WH-SHN|BHP-003"]'); return r && [...r.children].some((c) => c.innerText.trim() === '64'); }));
  await go(40, '?tab=MM&r=3');
  await setSel('nv40-n-st', 'NO_DATA');
  ok('Filter status "Belum ada rekomendasi" bekerja', await S(() => [...document.querySelectorAll('.nv40-nrow')].every((r) => r.dataset.mmst === 'NO_DATA') && document.querySelectorAll('.nv40-nrow').length > 0));
  await p.click('#nv40-reset'); await wait(300);
  await p.click('#nv40-export'); await wait(300);
  ok('Export Min & Max: 14 kolom', await S(() => /MinMaxSetting/.test(HAWK.lastExport.name) && HAWK.lastExport.head.length === 14));

  console.log('NV-04 quick action');
  await go(4);
  ok('NV-04: Min & Max Setting aktif → NV-40 tab Min & Max', await S(() => { const q = document.querySelector('.nv4-qa[data-qa="MINMAX"]'); return q && !q.classList.contains('is-off') && q.dataset.nav === '40'; }));
  await p.click('.nv4-qa[data-qa="MINMAX"]'); await wait(300);
  ok('Klik quick action membuka tab Min & Max', await S(() => location.hash.startsWith('#/nv/40') && document.querySelector('.nv40-tabs .tab.on').dataset.v === 'MM'));

  console.log('NV-33 Lead Time Produk (Purchasing)');
  await as('U-PUR');
  await go(33);
  await p.click('[data-tab="lt"], .tab[data-v="lt"]').catch(() => S(() => { HAWK.ui.local[33].t = 'lt'; HAWK.render(); }));
  await wait();
  if (!(await S(() => !!document.getElementById('lt-card')))) { await S(() => { HAWK.ui.local[33] = HAWK.ui.local[33] || {}; HAWK.ui.local[33].t = 'lt'; HAWK.render(); }); await wait(); }
  ok('Tab Lead Time Produk: 7 baris migrasi quotation', await S(() => document.querySelectorAll('.lt-row').length === 7 && /Migrasi quotation/.test(document.getElementById('lt-card').innerText)));
  ok('Item tanpa master untuk supplier utama tercantum (pakai default)', await S(() => /Handuk Kecil Putih/.test(document.getElementById('lt-nomaster').innerText)));
  await p.click('#lt-new'); await wait();
  await setSel('lt-item', 'BHP-003'); await setSel('lt-sup', 'SUP-002');
  await p.fill('#lt-days', '0'); await p.click('#lt-save'); await wait();
  ok('Lead time 0 ditolak', await S(() => document.getElementById('modal').classList.contains('on') && HAWK.store.state.leadTimes.length === 7));
  await p.fill('#lt-days', '4'); await p.fill('#lt-note', 'Konfirmasi vendor'); await p.click('#lt-save'); await wait(300);
  ok('Tambah lead time Handuk × CV Tirta Linen 4 hari (Manual, Utama)', await S(() => { const r = document.querySelector('.lt-row[data-lt="LT-0008"]'); return r && /4 hari/.test(r.innerText) && /Manual/.test(r.innerText) && /Utama/.test(r.innerText); }));
  await shot('05-nv33-lead-time');
  await as('U-AST');
  await go(40, '?tab=MM&r=4');
  const m3 = await row('nv40-nrow', 'WH-SHN|BHP-003');
  ok('Min & Max memakai lead time master baru (4 hari) → Rec. Min ⌈2,857×4⌉+9 = 21', /^4 hari/.test(m3[3]) && !/default/.test(m3[3]) && m3[6] === '21', m3);
  ok('ASSET tidak punya akses NV-33 (lead time hanya dibaca di NV-40)', await S(() => !HAWK.canSee('ASSET', 33)));

  console.log('Role lain & responsive');
  await as('U-WHS');
  await go(40);
  /* STANDARDIZATION-001 S1: role lain memakai NV-40 yang sama, read-only (tanpa Edit Min/Max & Isi alasan) */
  ok('Warehouse: NV-40 shared read-only (tab Addendum tanpa aksi Min/Max & alasan)', await S(() => !!document.querySelector('.nv40-tabs .tab[data-v="MM"]') && !document.querySelector('[data-a="mmedit"], [data-a="ureason"]')));
  await as('U-FIN');
  await go(33);
  await S(() => { HAWK.ui.local[33] = HAWK.ui.local[33] || {}; HAWK.ui.local[33].t = 'lt'; HAWK.render(); }); await wait();
  ok('Finance: tab Lead Time Produk read-only', await S(() => !!document.getElementById('lt-card') && !document.getElementById('lt-new') && !document.querySelector('.lt-edit')));
  await as('U-AST');
  for (const [w, h, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h });
    for (const t of ['USE', 'MM']) {
      await go(40, `?tab=${t}&r=${n}${t}`);
      ok(`${n}: tab ${t} tanpa overflow horizontal halaman`, (await S(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
    }
    if (n === 'mobile') await shot('06-minmax-mobile');
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  ok('Tanpa error console/page', errs.length === 0, errs);
  const pass = results.filter((r) => r.ok).length;
  console.log(`\nNV-40 Addendum e2e: ${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
