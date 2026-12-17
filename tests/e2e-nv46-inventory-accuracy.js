/* E2E — NP-HAWK-FINANCE-NV46-001: NV-46 Inventory Accuracy Center untuk Inventory & Asset PIC (role ASSET, Diana).
   Identitas + 5 tab (Dashboard 6 kartu, Stock Opname 12 kolom + Stock Count Detail 8 kolom, Stock Discrepancy 13 kolom + 3 kartu nilai,
   Stock Adjustment 14 kolom, Opname & Adjustment History 12 kolom), alur penuh lintas user lewat UI:
   Diana buat/hitung/review → Tina (Supervisor Outlet) isi Reason → Diana putuskan & buat adjustment → Asri kembalikan → Meli setujui
   → Diana posting (stok berubah sekali, ledger ADJUST + jurnal PENDING_REVIEW) → finalize → History. SoD, filter, export, integrasi, role lain, responsive.
   Demo mulai kosong (tanpa seed opname baru); semua data dibuat lewat UI di memori browser test.
   Run: node tests/e2e-nv46-inventory-accuracy.js [screenshotDir] */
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
  const go = async (nv, qs = '') => { await S(([n, q]) => { location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(250); };
  const as = async (uid) => { await S((id) => { HAWK.ui.closeModal && HAWK.ui.closeModal(); HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(200); };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tab = async (v) => { await p.click(`.nv46-tabs .tab[data-v="${v}"]`); await wait(200); };
  const heads = (sel = '.nv46-tablecard table') => S((q) => [...document.querySelectorAll(q + ' thead th')].map((t) => t.innerText.trim()), sel);
  const setSel = async (id, v) => { await p.selectOption('#' + id, v); await wait(200); };
  const click = async (sel) => { await p.click(sel); await wait(250); };
  const modalOn = () => S(() => !!document.querySelector('#modal.on'));
  const closeModal = () => S(() => HAWK.ui.closeModal());
  const op = () => S(() => JSON.parse(JSON.stringify((HAWK.store.state.opnames || []).find((o) => o.v2 && o.wh === 'WH-SHN' && o.type === 'SPECIAL'))));
  const stockOf = (wh, item) => S(([w, i]) => (HAWK.store.state.stock.find((x) => x.wh === w && x.item === i) || {}).onHand, [wh, item]);
  const lastToast = () => S(() => { const t = [...document.querySelectorAll('.toast')].pop(); return t ? t.innerText : ''; });

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));
  ok('Demo mulai tanpa opname baru (tanpa seed fabrikasi)', await S(() => (HAWK.store.state.opnames || []).filter((o) => o.v2).length === 0 && (HAWK.store.state.adjustments || []).length === 0));
  await go(46);

  console.log('Identitas & 5 tab');
  ok('Judul Inventory Accuracy Center + NV-46', await S(() => /Inventory Accuracy Center/.test(document.querySelector('#view').innerText) && /NV-46/.test(document.querySelector('#view').innerText)));
  ok('Subtitle sesuai NP', await S(() => document.querySelector('#view').innerText.includes('Monitoring, Stock Opname, Investigation & Adjustment.')));
  ok('Sidebar memakai nama baru', await S(() => [...document.querySelectorAll('nav a, aside a, .sb a')].some((a) => /Inventory Accuracy Center/.test(a.innerText))));
  const tabsL = await S(() => [...document.querySelectorAll('.nv46-tabs .tab')].map((t) => t.innerText.trim()));
  ok('5 tab berurutan', JSON.stringify(tabsL) === JSON.stringify(['Stock Opname Dashboard', 'Stock Opname', 'Stock Discrepancy', 'Stock Adjustment', 'Opname & Adjustment History']), tabsL);
  ok('Default tab Dashboard', await S(() => document.querySelector('.nv46-tabs .tab.on').dataset.v === 'DASH'));
  const cards = await S(() => [...document.querySelectorAll('.nv46-card')].map((c) => c.querySelector('.tiny').innerText.trim() + '=' + c.querySelector('.nv46-cnum').innerText));
  ok('Dashboard: 6 kartu, semua 0 saat kosong', cards.length === 6 && cards.every((c) => /=0$/.test(c)), cards);
  ok('Dashboard: 3 filter (+ BU/Cabang)', await S(() => ['nv46-d-per', 'nv46-d-type', 'nv46-d-st'].every((i) => document.getElementById(i))));
  ok('Progress table kosong dengan pesan', await S(() => /Belum ada stock opname yang berjalan/.test(document.querySelector('#view').innerText)));
  await shot('01-dashboard-empty');

  console.log('Stock Opname — buat lewat UI');
  await tab('SO');
  ok('Tab SO: 12 kolom', JSON.stringify(await heads()) === JSON.stringify(['No. Stock Opname', 'Business Unit', 'Outlet', 'Stock Opname Date', 'Stock Cut-off', 'PIC', 'Total Item', 'Counted Item', 'Discrepancy Item', 'Progress', 'Status', 'Aksi']), await heads());
  ok('Tab SO: filter periode/jenis/status/kategori + cari', await S(() => ['nv46-so-per', 'nv46-so-type', 'nv46-so-st', 'nv46-so-cat', 'nv46-q', 'nv46-reset'].every((i) => document.getElementById(i))));
  await click('#nv46-new-so');
  ok('Form + Stock Opname terbuka', await modalOn() && await S(() => !!document.getElementById('nv46-create')));
  ok('Cut-off otomatis (tidak bisa diisi mundur)', await S(() => /Otomatis = waktu snapshot/.test(document.getElementById('nv46-create').innerHTML)));
  const buOpts = await S(() => [...document.querySelectorAll('#nv46-c-bu option')].map((o) => o.value));
  await setSel('nv46-c-bu', buOpts.find((x) => x === 'BU-SPA') || buOpts[0]);
  await setSel('nv46-c-wh', 'WH-SHN');
  await setSel('nv46-c-type', 'SPECIAL');
  const items = await S(() => [...document.querySelectorAll('.nv46-c-item')].map((x) => x.value).slice(0, 3));
  ok('Special: daftar item gudang tampil', items.length === 3, items);
  for (const it of items) { await p.check(`.nv46-c-item[value="${it}"]`); await wait(80); }
  await p.fill('#nv46-c-note', 'Opname khusus E2E');
  await click('#nv46-c-save');
  let o = await op();
  ok('Opname dibuat: PLANNED (Not Started), 3 item, PIC Diana, tanpa snapshot', o && o.status === 'PLANNED' && o.lines.length === 3 && o.pic === 'U-AST' && o.lines.every((l) => l.system === null), o && { st: o.status, n: o.lines.length, pic: o.pic });
  ok('Setelah simpan langsung ke detail', await S(() => !!document.getElementById('nv46-so-detail')));
  const sys0 = [];
  for (const it of items) sys0.push(await stockOf('WH-SHN', it));
  await shot('02-so-planned');

  await click('#nv46-new-so').catch(() => {});
  await S(() => HAWK.ui.closeModal());
  const dup = await S(([its]) => HAWK.api.call('iac.create', { wh: 'WH-SHN', type: 'SPECIAL', date: HAWK.store.state.meta.demoDate, items: [its[0]], pic: 'U-AST' }, HAWK.store.state.users.find((u) => u.id === 'U-AST')), [items]);
  ok('Item yang sama di opname aktif lain ditolak', !dup.ok, dup.error);

  console.log('Start Counting & Stock Count Detail');
  await click('#nv46-start');
  o = await op();
  ok('Start: COUNTING, snapshot = onHand saat itu, cut-off terisi', o.status === 'COUNTING' && o.cutoff && o.lines.every((l, i) => l.system === sys0[i]), { sys: o.lines.map((l) => l.system), sys0 });
  const dh = await heads('#nv46-so-detail table');
  ok('Stock Count Detail: 8 kolom', JSON.stringify(dh) === JSON.stringify(['No', 'Barcode', 'Item', 'Unit', 'System Stock', 'Physical Stock', 'Variance', 'Status']), dh);
  ok('Semua baris Not Counted', await S(() => [...document.querySelectorAll('.nv46-cst')].every((x) => x.dataset.st === 'NC')));
  const sys = o.lines.map((l) => l.system);
  await p.fill('#nv46-c-0', String(sys[0]));
  await p.dispatchEvent('#nv46-c-0', 'input');
  await p.fill('#nv46-c-1', String(sys[1] - 5));
  await p.dispatchEvent('#nv46-c-1', 'input');
  await click('#nv46-save');
  o = await op();
  ok('Save Draft: baris kosong tetap null, baris terisi tersimpan', o.lines[0].counted === sys[0] && o.lines[1].counted === sys[1] - 5 && o.lines[2].counted === null, o.lines.map((l) => l.counted));
  await click('#nv46-submit');
  ok('Submit ditolak bila ada item belum dihitung', (await op()).status === 'COUNTING');
  await p.fill('#nv46-c-2', '1.5');
  await p.dispatchEvent('#nv46-c-2', 'input');
  await wait();
  await click('#nv46-submit');
  ok('Desimal ditolak (satuan diskrit)', (await op()).status === 'COUNTING');
  await p.fill('#nv46-c-2', String(sys[2] + 2));
  await p.dispatchEvent('#nv46-c-2', 'input');
  await shot('03-count-detail');
  await click('#nv46-submit');
  o = await op();
  ok('Submit: SUBMITTED (Pending Review)', o.status === 'SUBMITTED', o.status);
  ok('Summary review tampil (Total/Counted/Matched/Discrepancy)', await S(() => /Matched Item/.test(document.getElementById('nv46-review').innerText)));
  ok('Status baris: Match, Discrepancy, Discrepancy', await S(() => [...document.querySelectorAll('.nv46-cst')].map((x) => x.dataset.st).join() === 'MATCH,DISC,DISC'));
  const stockBefore = await stockOf('WH-SHN', items[1]);
  ok('Submit tidak mengubah stok', stockBefore === sys0[1]);
  await click('#nv46-rev-btn');
  o = await op();
  ok('Review: INVESTIGATION, 2 baris selisih masuk investigasi', o.status === 'INVESTIGATION' && o.lines.filter((l) => l.disc).length === 2, o.status);
  ok('Finalize terkunci selama ada selisih terbuka', await S(() => document.getElementById('nv46-final').disabled));
  await shot('04-so-investigation');

  console.log('Dashboard setelah alur');
  await tab('DASH');
  const c2 = await S(() => Object.fromEntries([...document.querySelectorAll('.nv46-card')].map((c) => [c.dataset.k, +c.querySelector('.nv46-cnum').innerText])));
  ok('Kartu: Total 1, lainnya sesuai status', c2.TOTAL === 1 && c2.PLANNED === 0 && c2.COUNTING === 0 && c2.SUBMITTED === 0, c2);

  console.log('Stock Discrepancy');
  await click('#nv46-to-disc').catch(async () => { await tab('SO'); await S(() => {}); });
  if (!(await S(() => document.querySelector('.nv46-tabs .tab.on').dataset.v === 'DISC'))) await tab('DISC');
  const dhh = await heads();
  ok('Tab DISC: 13 kolom', JSON.stringify(dhh) === JSON.stringify(['Ref. Stock Opname', 'Outlet', 'Item', 'Unit', 'System Stock', 'Physical Stock', 'Variance Qty', 'Variance Value', 'Reason', 'Evidence', 'Action Taken', 'Status', 'Aksi']), dhh);
  ok('3 kartu nilai: Shortage, Surplus, Net', await S(() => [...document.querySelectorAll('#nv46-dcards .nv46-vcard')].map((x) => x.dataset.k).join() === 'SHORT,SURPLUS,NET'));
  ok('Filter DISC: periode/kategori/jenis/status/alasan + cari', await S(() => ['nv46-di-per', 'nv46-di-cat', 'nv46-di-type', 'nv46-di-st', 'nv46-di-rs', 'nv46-q'].every((i) => document.getElementById(i))));
  ok('2 baris selisih, status Pending Investigation', await S(() => document.querySelectorAll('.nv46-drow').length === 2));
  await setSel('nv46-di-type', 'SHORT');
  ok('Filter Shortage → 1 baris', await S(() => document.querySelectorAll('.nv46-drow').length === 1));
  await setSel('nv46-di-type', '');
  await shot('05-discrepancy');
  const k1 = o.id + '#1', k2 = o.id + '#2';
  await click(`.nv46-inv[data-p="${k1}"]`);
  ok('Investigasi: 5 seksi', await S(() => [...document.querySelectorAll('#nv46-invd h4')].length === 5));
  ok('Evidence: BLOCKED (tanpa upload nama file palsu)', await S(() => /BLOCKED/.test(document.getElementById('nv46-invd').innerText) && !document.querySelector('#nv46-invd input[type=file]')));
  await p.fill('#nv46-rq-note', 'Mohon alasan selisih kurang 5');
  await click('#nv46-rq');
  ok('Request Reason → Waiting Outlet Response', (await op()).lines[1].disc.status === 'WAITING_OUTLET');
  await shot('06-investigation');
  await closeModal();

  console.log('Supervisor Outlet (Tina, BR-SHN)');
  await as('U-SPV2'); await go(46);
  ok('Supervisor melihat panel Outlet, bukan 5 tab ASSET', await S(() => !!document.querySelector('.nv46-outlet') && !document.querySelector('.nv46-tabs')));
  ok('Permintaan Reason tampil untuk cabangnya', await S(() => document.querySelectorAll('.nv46-orow').length === 1));
  ok('Supervisor tidak punya input fisik / approve / post', await S(() => !document.querySelector('.nv46-in, #nv46-post, [data-a="fDecide"]')));
  await click('.nv46-orow [data-a="oResp"]');
  await setSel('nv46-or-rs', 'OTHER');
  await p.fill('#nv46-or-ex', 'pendek');
  await click('#nv46-or-send');
  ok('Other dengan penjelasan < 10 karakter ditolak', (await op()).lines[1].disc.responses.length === 0);
  await S(() => HAWK.ui.closeModal());
  await click('.nv46-orow [data-a="oResp"]');
  await setSel('nv46-or-rs', 'USAGE');
  await p.fill('#nv46-or-ex', 'Dipakai treatment tanpa MRF pada akhir pekan');
  await click('#nv46-or-send');
  o = await op();
  ok('Respons Outlet tersimpan → Response Received', o.lines[1].disc.status === 'RESPONSE_RECEIVED' && o.lines[1].disc.responses[0].by === 'U-SPV2', o.lines[1].disc.status);
  await shot('07-outlet');
  await as('U-SPV'); await go(46);
  ok('Supervisor cabang lain (Mila, BR-UBD) tidak melihat opname Shanti', await S(() => document.querySelectorAll('.nv46-orow, .nv46-orc').length === 0));
  const xb = await S((id) => HAWK.api.call('iac.outletResponse', { id, li: 2, reason: 'USAGE', expl: 'coba dari cabang lain' }, HAWK.store.state.users.find((u) => u.id === 'U-SPV')), o.id);
  ok('Respons dari cabang lain ditolak engine', !xb.ok);

  console.log('Diana memutuskan & membuat adjustment');
  await as('U-AST'); await go(46, '?tab=DISC&id=' + o.id + '&r=' + Date.now());
  ok('Deep link ?tab=DISC&id → chip ref', await S(() => !!document.getElementById('nv46-ref')));
  await click(`.nv46-inv[data-p="${k1}"]`);
  ok('Respons Outlet tampil di investigasi', await S(() => /Dipakai treatment/.test(document.getElementById('nv46-invd').innerText)));
  await setSel('nv46-res-a', 'ADJUST');
  await click('#nv46-res');
  ok('Keputusan tanpa catatan ditolak', (await op()).lines[1].disc.status === 'RESPONSE_RECEIVED');
  await p.fill('#nv46-res-note', 'Pemakaian tak tercatat, perlu adjustment');
  await click('#nv46-res');
  ok('ADJUST → Adjustment Required', (await op()).lines[1].disc.status === 'ADJUSTMENT_REQUIRED');
  await wait(150);
  await click('#nv46-adj-from');
  ok('Form adjustment: qty dari selisih (tidak bisa diubah)', await S(() => /−?-5|-5/.test(document.getElementById('nv46-an-line').selectedOptions[0].innerText)));
  await click('#nv46-an-save');
  ok('Tanpa alasan ditolak', await S(() => (HAWK.store.state.adjustments || []).length === 0));
  await setSel('nv46-an-rs', 'USAGE');
  await p.fill('#nv46-an-notes', 'Sesuai respons Outlet');
  await click('#nv46-an-save');
  let adj = await S(() => JSON.parse(JSON.stringify((HAWK.store.state.adjustments || [])[0] || null)));
  ok('Adjustment Draft dibuat, qty −5, Not Posted', adj && adj.status === 'DRAFT' && adj.qty === -5 && adj.posting === 'NOT_POSTED', adj);
  await S(() => HAWK.ui.closeModal());
  ok('Pindah ke tab Stock Adjustment', await S(() => document.querySelector('.nv46-tabs .tab.on').dataset.v === 'ADJ'));
  const ah = await heads();
  ok('Tab ADJ: 14 kolom', JSON.stringify(ah) === JSON.stringify(['No. Adjustment', 'Adjustment Date', 'Ref. Stock Opname', 'Outlet', 'Item', 'Unit', 'Adjustment Qty', 'Adjustment Value', 'Reason', 'Created By', 'Approved By', 'Approval Status', 'Posting Status', 'Aksi']), ah);
  ok('Filter ADJ: periode/alasan/approval/posting + cari', await S(() => ['nv46-a-per', 'nv46-a-rs', 'nv46-a-ap', 'nv46-a-ps', 'nv46-q'].every((i) => document.getElementById(i))));
  await click(`.nv46-adet[data-p="${adj.id}"]`);
  await click('#nv46-ae-submit');
  adj = await S(() => JSON.parse(JSON.stringify(HAWK.store.state.adjustments[0])));
  ok('Submit → Pending Approval', adj.status === 'PENDING_APPROVAL', adj.status);
  ok('Diana tidak punya tombol approve', await S(() => !document.querySelector('[data-a="fDecide"]')));
  const selfAp = await S((id) => HAWK.api.call('adj.decide', { id, decision: 'APPROVE', note: 'x' }, HAWK.store.state.users.find((u) => u.id === 'U-AST')), adj.id);
  ok('ASSET approve ditolak engine', !selfAp.ok);
  const prePost = await S((id) => HAWK.api.call('adj.post', { id }, HAWK.store.state.users.find((u) => u.id === 'U-AST')), adj.id);
  ok('Posting sebelum Approved ditolak', !prePost.ok);
  await shot('08-adj-pending');
  await closeModal();

  console.log('Surplus line: koreksi sumber tanpa adjustment');
  await tab('DISC');
  await click(`.nv46-inv[data-p="${k2}"]`);
  await setSel('nv46-res-a', 'CORRECTION');
  await p.fill('#nv46-res-note', 'Transfer masuk belum diterima di sistem');
  await click('#nv46-res');
  await wait(150);
  await setSel('nv46-res-a', 'CORRECTED');
  await p.fill('#nv46-res-note', 'Transfer sudah dikonfirmasi');
  await p.fill('#nv46-res-ref', 'TR-E2E');
  await click('#nv46-res');
  ok('Baris surplus: Correction confirmed (resolved, tanpa adjustment)', (await op()).lines[2].disc.status === 'CORRECTED');
  await closeModal();

  console.log('Finance: Asri kembalikan, Meli setujui');
  for (const uid of ['U-TAX', 'U-BUM']) {
    await as(uid); await go(46);
    ok(`${uid}: tidak ada tombol approve adjustment`, await S(() => !document.querySelector('[data-a="fDecide"]')));
  }
  const tax = await S((id) => HAWK.api.call('adj.decide', { id, decision: 'APPROVE', note: 'x' }, HAWK.store.state.users.find((u) => u.id === 'U-TAX')), adj.id);
  ok('Idha (Finance non-approver) ditolak engine', !tax.ok);
  await as('U-FIN'); await go(46);
  ok('Asri: kartu approval adjustment di NV-46', await S(() => !!document.getElementById('nv46-fin') && !!document.querySelector('[data-a="fDecide"]')));
  /* STANDARDIZATION-001 S2/S3: Finance memakai Center yang sama (read-only) + kartu approval + alur opname lama */
  ok('Finance: Center 5 tab shared read-only + bagian alur lama', await S(() => !!document.querySelector('.nv46-tabs') && !document.querySelector('[data-a="cNew"], [data-a="adjNew"], [data-a="adjPost"]') && !!document.getElementById('nv46-legacy')));
  await shot('09-finance');
  await click(`[data-a="fDecide"][data-v="RETURN"][data-p="${adj.id}"]`);
  ok('Return tanpa catatan ditolak', (await S(() => HAWK.store.state.adjustments[0].status)) === 'PENDING_APPROVAL');
  await p.fill(`#nv46-fn-${adj.id}`, 'Lengkapi catatan sumber pemakaian');
  await click(`[data-a="fDecide"][data-v="RETURN"][data-p="${adj.id}"]`);
  ok('Asri Return → Returned', (await S(() => HAWK.store.state.adjustments[0].status)) === 'RETURNED');
  await as('U-AST'); await go(46, '?tab=ADJ&r=' + Date.now());
  await click(`.nv46-adet[data-p="${adj.id}"]`);
  await p.fill('#nv46-ae-notes', 'Sesuai respons Outlet; pemakaian treatment akhir pekan');
  await click('#nv46-ae-submit');
  ok('Diana revisi & submit ulang', (await S(() => HAWK.store.state.adjustments[0].status)) === 'PENDING_APPROVAL');
  await closeModal();
  await as('U-GAS'); await go(46);
  await p.fill(`#nv46-fn-${adj.id}`, 'OK');
  await click(`[data-a="fDecide"][data-v="APPROVE"][data-p="${adj.id}"]`);
  adj = await S(() => JSON.parse(JSON.stringify(HAWK.store.state.adjustments[0])));
  ok('Meli Approve → Approved / Not Posted', adj.status === 'APPROVED' && adj.posting === 'NOT_POSTED' && adj.approvedBy === 'U-GAS', adj);
  ok('Approve tidak mengubah stok', (await stockOf('WH-SHN', items[1])) === stockBefore);
  const finPost = await S((id) => HAWK.api.call('adj.post', { id }, HAWK.store.state.users.find((u) => u.id === 'U-GAS')), adj.id);
  ok('Finance tidak dapat posting stok (posting oleh Inventory PIC)', !finPost.ok);

  console.log('Diana posting');
  await as('U-AST'); await go(46, '?tab=ADJ&r=' + Date.now());
  ok('Tombol Post muncul di baris Approved/Not Posted', await S((id) => /Post/.test(document.querySelector(`.nv46-adet[data-p="${id}"]`).innerText), adj.id));
  await click(`.nv46-adet[data-p="${adj.id}"]`);
  const nLedger = await S(() => HAWK.store.state.ledger.length);
  await click('#nv46-post');
  adj = await S(() => JSON.parse(JSON.stringify(HAWK.store.state.adjustments[0])));
  ok('Posted: stok berubah −5 tepat sekali', adj.posting === 'POSTED' && (await stockOf('WH-SHN', items[1])) === stockBefore - 5);
  ok('Ledger ADJUST ref = ADJ id', await S((id) => HAWK.store.state.ledger.some((l) => l.type === 'ADJUST' && l.ref === id), adj.id) && (await S(() => HAWK.store.state.ledger.length)) === nLedger + 1);
  const j = await S((id) => { const j = HAWK.store.state.journals.find((x) => x.id === id); return j && { st: j.status, bal: Math.abs(j.lines.reduce((a, l) => a + (l.debit || 0) - (l.credit || 0), 0)) < 1 }; }, adj.journalRef);
  ok('Jurnal STOCK_ADJUSTMENT PENDING_REVIEW seimbang (GL tetap Finance NV-51)', j && j.st === 'PENDING_REVIEW' && j.bal, j);
  ok('Posted / Locked tampil', await S(() => !!document.getElementById('nv46-locked') && !document.getElementById('nv46-post')));
  const dbl = await S((id) => HAWK.api.call('adj.post', { id }, HAWK.store.state.users.find((u) => u.id === 'U-AST')), adj.id);
  ok('Posting ganda ditolak; stok tetap', !dbl.ok && (await stockOf('WH-SHN', items[1])) === stockBefore - 5);
  await shot('10-adj-posted');
  await closeModal();

  console.log('Finalize & History');
  await go(46, '?tab=SO&id=' + o.id + '&r=' + Date.now());
  ok('Finalize aktif setelah semua selisih selesai', await S(() => !document.getElementById('nv46-final').disabled));
  await click('#nv46-final');
  ok('Opname COMPLETED', (await op()).status === 'COMPLETED');
  await tab('HIST');
  const hh = await heads();
  ok('Tab HIST: 12 kolom', JSON.stringify(hh) === JSON.stringify(['Reference', 'Document Type', 'Business Unit', 'Outlet', 'Document Date', 'Completed Date', 'Total Item', 'Discrepancy Item', 'Adjustment Value', 'Completed By', 'Final Status', 'Aksi']), hh);
  ok('History: SO Completed + ADJ Posted', await S(([a, b]) => !!document.querySelector(`.nv46-hrow[data-ref="${a}"]`) && !!document.querySelector(`.nv46-hrow[data-ref="${b}"]`), [o.id, adj.id]));
  ok('Filter HIST: periode/dokumen/status final + cari', await S(() => ['nv46-h-per', 'nv46-h-doc', 'nv46-h-fin', 'nv46-q'].every((i) => document.getElementById(i))));
  await setSel('nv46-h-doc', 'ADJ');
  ok('Filter dokumen ADJ → 1 baris', await S(() => document.querySelectorAll('.nv46-hrow').length === 1));
  await click('#nv46-reset');
  await shot('11-history');
  await click(`[data-a="histSo"][data-p="${o.id}"]`);
  ok('Detail riwayat SO read-only (tanpa input)', await modalOn() && await S(() => !document.querySelector('#modal .nv46-in, #modal #nv46-start, #modal #nv46-final')));
  await closeModal();

  console.log('Export');
  for (const [t, n] of [['SO', 1], ['DISC', 2], ['ADJ', 1], ['HIST', 2]]) {
    await tab(t);
    if (t === 'SO') await setSel('nv46-so-st', 'ALL');
    await click('#nv46-export');
    const e = await S(() => HAWK.lastExport && { name: HAWK.lastExport.name, rows: HAWK.lastExport.rows });
    ok(`Export ${t}: ${n} baris, nama file NV46`, e && e.rows === n && /HAWK_NV46_/.test(e.name), e);
  }

  console.log('Dashboard kartu → tujuan');
  await tab('DASH');
  await click('.nv46-card[data-k="TOTAL"]');
  ok('Kartu Total → tab SO status Semua', await S(() => document.querySelector('.nv46-tabs .tab.on').dataset.v === 'SO' && document.getElementById('nv46-so-st').value === 'ALL'));
  await tab('DASH');
  await click('.nv46-card[data-k="PADJ"]');
  ok('Kartu Pending Adjustment → tab ADJ filter belum selesai', await S(() => document.querySelector('.nv46-tabs .tab.on').dataset.v === 'ADJ' && !!document.getElementById('nv46-unf')));

  console.log('Opname tanpa selisih → No Need Adjustment');
  await tab('SO');
  await click('#nv46-new-so');
  await setSel('nv46-c-bu', buOpts.find((x) => x === 'BU-SPA') || buOpts[0]);
  await setSel('nv46-c-wh', 'WH-UBD');
  await setSel('nv46-c-type', 'SPECIAL');
  const it2 = await S(() => document.querySelector('.nv46-c-item').value);
  await p.check(`.nv46-c-item[value="${it2}"]`);
  await click('#nv46-c-save');
  await click('#nv46-start');
  const sysU = await S(() => +document.querySelector('#nv46-so-detail .nv46-crow td:nth-child(5)').innerText);
  await p.fill('#nv46-c-0', String(sysU));
  await p.dispatchEvent('#nv46-c-0', 'input');
  await click('#nv46-submit');
  await click('#nv46-rev-btn');
  ok('Semua cocok → No Need Adjustment', await S(() => HAWK.store.state.opnames.some((x) => x.v2 && x.wh === 'WH-UBD' && x.status === 'NO_ADJUSTMENT')));

  console.log('Integrasi NV-01/02/04');
  await go(2, '?r=' + Date.now());
  ok('NV-02 Diana: halaman tugas render', await S(() => /NV-02/.test(document.querySelector('#view').innerText)));
  await as('U-GAS');
  await S(() => { const s = HAWK.store.state; s.adjustments.push(Object.assign(JSON.parse(JSON.stringify(s.adjustments[0])), { id: 'ADJ-E2E-PEND', status: 'PENDING_APPROVAL', posting: 'NOT_POSTED', approvedBy: null, postedBy: null, ledgerRef: null, journalRef: null })); });
  const notMine = await S(() => HAWK.tasks(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-TAX')).some((t) => /ADJ-E2E-PEND/.test(JSON.stringify(t))));
  ok('Idha: tidak mendapat tugas approval adjustment', !notMine);
  ok('Meli: tugas approval adjustment muncul di inbox', await S(() => HAWK.tasks(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-GAS')).some((t) => /ADJ-E2E-PEND/.test(JSON.stringify(t)))));
  await S(() => { const s = HAWK.store.state; s.adjustments = s.adjustments.filter((a) => a.id !== 'ADJ-E2E-PEND'); });

  console.log('Role lain tetap alur lama');
  for (const uid of ['U-WHS', 'U-OWN']) {
    await as(uid); await go(46);
    /* STANDARDIZATION-001 S2/S3: Center shared read-only, tanpa kartu approval Finance, alur opname Gudang lama tetap */
    ok(`${uid}: NV-46 shared read-only (5 tab, tanpa kartu approval, alur lama tetap)`, await S((u) => !!document.querySelector('.nv46-tabs') && !document.getElementById('nv46-fin') && !document.querySelector('[data-a="cNew"], [data-a="adjNew"]') && (u !== 'U-WHS' || !!document.getElementById('nv46-legacy')), uid));
  }
  const legacy = await S(() => HAWK.api.call('opname.approve', { id: HAWK.store.state.opnames.find((o) => o.v2).id }, HAWK.store.state.users.find((u) => u.id === 'U-FIN')));
  ok('opname.approve lama menolak dokumen v2 (tidak ada posting ganda)', !legacy.ok);

  console.log('Responsive');
  await as('U-AST'); await go(46, '?tab=ADJ&r=' + Date.now());
  for (const [w, hh2, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: hh2 }); await wait(300);
    ok(`${n}: tanpa overflow horizontal halaman`, await S(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await S(() => document.documentElement.scrollWidth));
    ok(`${n}: tab dapat discroll horizontal`, await S(() => getComputedStyle(document.querySelector('.nv46-tabs')).overflowX === 'auto'));
    await shot('12-' + n);
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  ok('Tidak ada error JS', errs.length === 0, errs);
  const pass = results.filter((x) => x.ok).length;
  console.log(`\n${pass}/${results.length} lulus`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
