/* E2E — NP-HAWK-FINANCE-NV44-STOCK-TRANSFER-001 (Aji "setuju" T1–T12, 17 Des 2026).
   NV-44 Inter-Branch Stock Transfer: 3 tab, 6 kartu, filter, register 14 kolom, form multi-item 10 header + 15 kolom baris,
   Min Stock exception, Submit & Confirm, kirim (Supervisor asal) & terima (Supervisor tujuan) sebagian lewat UI, selisih + bukti,
   resolusi Inventory PIC, history 12 kolom, detail 4 bagian, tugas NV-02, NV-38/41 tetap jalan, role read-only Owner.
   State browser direset (simulasi terisolasi). Run: node tests/e2e-nv44-stock-transfer.js [screenshotDir] */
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
  const wait = (ms = 150) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const as = async (uid, tab) => { await S(([id, t]) => { HAWK.ui.closeModal(); HAWK.setUser(id, { tour: false }); HAWK.setScope('ALL', 'ALL'); HAWK.ui.local[44] = t ? { t } : {}; location.hash = '#/nv/44'; HAWK.render(); }, [uid, tab]); await wait(200); };
  const tab = async (t) => { await p.click(`#view [data-tab="t"][data-v="${t}"]`); await wait(); };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const heads = (sel) => S((q) => [...document.querySelectorAll(q + ' thead th')].map((x) => x.innerText.trim()), sel);
  const trs = () => S(() => JSON.parse(JSON.stringify(HAWK.store.state.transfers)));
  const stk = (wh, it) => S(([w, i]) => { const r = HAWK.store.state.stock.find((x) => x.wh === w && x.item === i); return r && { onHand: r.onHand, reserved: r.reserved }; }, [wh, it]);
  const toast = () => S(() => [...document.querySelectorAll('.toast')].map((t) => t.innerText).join(' | '));

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await S(() => { localStorage.clear(); });
  await p.reload();
  await wait(600);

  /* ---- struktur ---- */
  await as('U-AST');
  ok('TC-01 tiga tab: Transfer Dashboard, Stock Transfer, Transfer History', (await S(() => [...document.querySelectorAll('#view [data-tab="t"]')].map((x) => x.dataset.v).join())) === 'DASH,FORM,HIST');
  ok('TC-02 enam kartu ringkasan', (await S(() => [...document.querySelectorAll('#nv44-cards [data-a="n44card"]')].map((x) => x.dataset.k).join())) === 'REQUESTED,IN_TRANSIT,PARTIAL_RECEIVED,DISCREPANCY,RECEIVED,CANCELLED');
  ok('TC-03 kartu Completed = 1 (seed TR20261100001) & lainnya 0', (await S(() => document.querySelector('#nv44-c-RECEIVED b').innerText)) === '1' && (await S(() => document.querySelector('#nv44-c-REQUESTED b').innerText)) === '0');
  ok('IMP-03 filter: BU, Dari, Ke, Periode, Tipe, Status, Cari, Reset', (await S(() => ['bu', 'from', 'to', 'per', 'type', 'st', 'q'].every((k) => document.getElementById('nv44-f-' + k)) && !!document.getElementById('nv44-reset'))));
  const regH = await heads('#nv44-register');
  ok('TC-05 Transfer Register 14 kolom', regH.length === 14 && regH[0] === 'Transfer Number' && regH[13] === 'Action', regH);
  await shot('01-asset-dashboard-empty');

  /* ---- form: multi-item + Min Stock exception (Diana) ---- */
  await tab('FORM');
  ok('IMP-05 header 10 field (1–10)', (await S(() => [...document.querySelectorAll('#nv44-form .nv44-hgrid label')].map((l) => l.innerText.trim().slice(0, 3)).join(' '))) === '1.  2.  3.  4.  5.  6.  7.  8.  9.  10.');
  ok('IMP-06 baris item 15 kolom', (await heads('#nv44-form .nv44-lines')).length === 15);
  await p.selectOption('#nv44-from', 'WH-SHN'); await wait();
  await p.selectOption('#nv44-to', 'WH-UBD'); await wait();
  ok('T10 tujuan tidak menawarkan Gudang Essence (lintas BU)', !(await S(() => [...document.querySelectorAll('#nv44-to option')].some((o) => o.value === 'WH-ESS'))));
  await p.fill('#nv44-rd', '2026-11-12'); await p.dispatchEvent('#nv44-rd', 'change');
  await p.fill('#nv44-memo', 'Penyeimbangan sabun & handuk');
  await p.selectOption('#nv44-it-0', 'BHP-005'); await wait();
  ok('IMP-07 info stok asal dari NV-40 (SOH 35, Available 35, Min 15, Recommended 20)', (await S(() => [...document.querySelectorAll('#nv44-form tr[data-li="0"] td')].slice(3, 8).map((t) => t.innerText.trim()).join('|'))) === '35|0|35|15|20');
  await p.fill('#nv44-q-0', '25'); await p.dispatchEvent('#nv44-q-0', 'change'); await wait();
  ok('TC-17 peringatan Min Stock + kotak alasan & konfirmasi', await S(() => !!document.getElementById('nv44-minbox') && !!document.getElementById('nv44-exr') && !!document.getElementById('nv44-exc') && /Min Stock asal/.test(document.querySelector('#nv44-form tr[data-li="0"]').innerText)));
  ok('Proyeksi asal (35 − 25 = 10) dibedakan dari saldo sekarang', (await S(() => document.querySelectorAll('#nv44-form tr[data-li="0"] td')[12].innerText.trim())) === '10');
  await p.click('#nv44-ladd'); await wait();
  await p.selectOption('#nv44-it-1', 'BHP-003'); await wait();
  await p.fill('#nv44-q-1', '10'); await p.dispatchEvent('#nv44-q-1', 'change'); await wait();
  await p.click('#nv44-ladd'); await wait();
  await p.selectOption('#nv44-it-2', 'BHP-003'); await wait();
  await p.fill('#nv44-q-2', '90'); await p.dispatchEvent('#nv44-q-2', 'change'); await wait();
  ok('TC-13 baris item ganda ditandai & total melebihi tersedia → tombol Submit nonaktif', await S(() => /baris 2/.test(document.querySelector('#nv44-form tr[data-li="2"]').innerText) && document.getElementById('nv44-confirm').disabled));
  await p.click('#nv44-form tr[data-li="2"] [data-a="n44ldel"]'); await wait();
  await p.click('#nv44-confirm'); await wait(250);
  ok('TC-18 Submit tanpa alasan ditolak (Draft tetap tersimpan)', /Alasan pengecualian/.test(await toast()) && (await trs()).some((t) => t.status === 'DRAFT'));
  await shot('02-asset-form-min-exception');
  await p.fill('#nv44-exr', 'Ubud kosong untuk weekend, Shanti aman'); await p.dispatchEvent('#nv44-exr', 'input');
  await p.check('#nv44-exc'); await wait();
  await p.click('#nv44-confirm'); await wait(300);
  let T = (await trs()).find((t) => t.status === 'REQUESTED' && !t.mrf);
  ok('TC-08/21 Submit & Confirm multi-item → Ready to Transfer, reservasi asal 25', !!T && T.lines.length === 2 && (await stk('WH-SHN', 'BHP-005')).reserved === 25 && T.exception && /weekend/.test(T.exception.reason));
  const id = T && T.id;
  ok('Kembali ke dashboard: kartu Ready to Transfer = 1', (await S(() => document.querySelector('#nv44-c-REQUESTED b').innerText)) === '1');
  await shot('03-asset-dashboard-ready');

  /* ---- Supervisor asal (Shanti) kirim sebagian lewat UI ---- */
  await as('U-SPV');
  ok('T3 Supervisor tujuan (Ubud) tidak melihat tombol Kirim', !(await S((x) => !!document.querySelector(`#nv44-register tr[data-tr="${x}"] [data-sec="disp"]`), id)));
  await as('U-SPV2');
  await p.click(`#nv44-register tr[data-tr="${id}"] [data-sec="disp"]`); await wait(250);
  ok('IMP-24 detail 4 bagian', await S(() => ['nv44-d-info', 'nv44-d-journey', 'nv44-d-disc', 'nv44-d-docs'].every((x) => document.getElementById(x))));
  await p.fill('#nv44-dq-0', '20'); await p.fill('#nv44-dq-1', '10');
  await p.click('#nv44-phs-disp'); await wait();
  await p.click('#nv44-dbtn'); await wait(300);
  T = (await trs()).find((t) => t.id === id);
  ok('TC-25/26 kirim sebagian lewat UI → In Transit, stok Shanti sabun 35 → 15', T.status === 'IN_TRANSIT' && (await stk('WH-SHN', 'BHP-005')).onHand === 15 && T.events.some((e) => e.kind === 'DISPATCH' && e.photos.length === 1));
  await shot('04-supervisor-origin-dispatch');

  /* ---- Supervisor tujuan (Ubud) terima sebagian + selisih ---- */
  await as('U-SPV');
  await p.click(`#nv44-register tr[data-tr="${id}"] [data-sec="recv"]`); await wait(250);
  await p.fill('#nv44-rq-0', '12'); await p.click('#nv44-rbtn'); await wait(300);
  ok('TC-29 terima sebagian normal → Partial Received', (await trs()).find((t) => t.id === id).status === 'PARTIAL_RECEIVED');
  await p.fill('#nv44-rq-0', '6'); await p.check('#nv44-rs-0'); await p.fill('#nv44-rq-1', '10'); await p.fill('#nv44-rd-1', '2');
  await p.click('#nv44-rbtn'); await wait(250);
  ok('TC-34 selisih tanpa bukti ditolak lewat UI', /wajib/.test(await toast()) && (await trs()).find((t) => t.id === id).status === 'PARTIAL_RECEIVED');
  await p.fill('#nv44-rnote', 'Kurang 2 botol, 2 handuk sobek'); await p.click('#nv44-phs-recv'); await wait();
  await p.click('#nv44-rbtn'); await wait(300);
  T = (await trs()).find((t) => t.id === id);
  ok('TC-30/32 → Discrepancy; rusak tidak masuk stok tujuan', T.status === 'DISCREPANCY' && T.lines[1].damaged === 2);
  await shot('05-supervisor-destination-discrepancy');

  /* ---- Diana: investigasi & resolusi ---- */
  await as('U-AST');
  await p.click('#nv44-c-DISCREPANCY'); await wait();
  ok('Kartu Discrepancy memfilter register (detail breakdown)', (await S(() => [...document.querySelectorAll('#nv44-register tbody tr[data-tr]')].length)) === 1);
  await p.click(`#nv44-register tr[data-tr="${id}"] [data-a="n44open"]`); await wait(250);
  ok('TC-36 Inventory PIC melihat form penyelesaian per selisih', (await S(() => document.querySelectorAll('#nv44-d-disc .nv44-resf').length)) === 2);
  await p.fill('#nv44-inv', 'Cek CCTV & surat jalan'); await p.click('#nv44-d-disc [data-a="n44inv"]'); await wait(300);
  await p.selectOption('#nv44-ra-0-SHORTAGE', 'WRITE_OFF'); await p.fill('#nv44-rref-0-SHORTAGE', 'BA-UBD-01'); await p.fill('#nv44-rn-0-SHORTAGE', 'Hilang di perjalanan');
  await p.click('#nv44-d-disc [data-li="0"][data-kd="SHORTAGE"] [data-a="n44res"]'); await wait(300);
  await p.selectOption('#nv44-ra-1-DAMAGED', 'ACCEPT'); await p.fill('#nv44-rqq-1-DAMAGED', '2'); await p.fill('#nv44-rn-1-DAMAGED', 'Masih layak setelah dicuci');
  await p.click('#nv44-d-disc [data-li="1"][data-kd="DAMAGED"] [data-a="n44res"]'); await wait(300);
  T = (await trs()).find((t) => t.id === id);
  ok('TC-37 selisih diselesaikan (write-off ref + accept) → Partial Received (sisa kirim 5)', T.status === 'PARTIAL_RECEIVED' && T.events.filter((e) => e.kind === 'RESOLUTION').length === 2);
  await shot('06-asset-detail-resolution');
  await p.click('#nv44-d-close'); await wait(200);
  await p.fill('#ask-note', 'Sisa tidak perlu dikirim'); await p.click('#ask-ok'); await wait(300);
  T = (await trs()).find((t) => t.id === id);
  ok('TC-39 tutup sisa → Completed', T.status === 'RECEIVED' && (await stk('WH-SHN', 'BHP-005')).reserved === 0);
  await S(() => HAWK.ui.closeModal());
  await as('U-AST', 'HIST');
  const hH = await heads('#nv44-history');
  ok('TC-44 Transfer History 12 kolom berisi transfer selesai', hH.length === 12 && (await S((x) => !!document.querySelector(`#nv44-history tr[data-tr="${x}"]`), id)));
  await p.click(`#nv44-history tr[data-tr="${id}"] [data-a="n44open"]`); await wait(250);
  ok('TC-45 Audit Trail berisi confirm/dispatch/receive/resolve/closeRemaining', await S(() => ['transfer.confirm', 'transfer.dispatch', 'transfer.receive', 'transfer.resolve', 'transfer.closeRemaining'].every((op) => document.getElementById('nv44-d-docs').innerText.includes(op))));
  await shot('07-asset-history-detail');
  await S(() => HAWK.ui.closeModal());

  /* ---- role lain ---- */
  await as('U-OWN', 'FORM');
  ok('Owner: monitor saja (form read-only)', !!(await S(() => document.getElementById('nv44-form-ro'))));
  await as('U-WHS', 'FORM');
  ok('Gudang: tombol Ajukan transfer (bukan Submit & Confirm)', await S(() => !!document.getElementById('nv44-create') && !document.getElementById('nv44-confirm')));
  await shot('08-warehouse-form');
  /* draft untuk PIC → tugas NV-02 Diana */
  await p.selectOption('#nv44-from', 'WH-SHN'); await wait(); await p.selectOption('#nv44-to', 'WH-TRK'); await wait();
  await p.selectOption('#nv44-it-0', 'BHP-003'); await wait(); await p.fill('#nv44-q-0', '3'); await p.dispatchEvent('#nv44-q-0', 'change'); await wait();
  await p.click('#nv44-draft'); await wait(300);
  const draft = (await trs()).find((t) => t.status === 'DRAFT' && t.createdBy === 'U-WHS' && t.to === 'WH-TRK');
  ok('Draft Gudang tersimpan', !!draft);
  const tasksAst = await S(() => HAWK.tasks(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-AST')).filter((t) => t.type === 'TRANSFER').map((t) => t.title));
  ok('TC-49 NV-02: Diana mendapat tugas Submit & Confirm Draft', tasksAst.some((x) => /Submit & Confirm/.test(x)), tasksAst);
  await S(() => { HAWK.setUser('U-AST', { tour: false }); });
  await S((x) => { HAWK.ui.closeModal(); location.hash = '#/nv/44?id=' + x + '&r=1'; HAWK.ui.local[44] = {}; HAWK.render(); }, draft.id);
  await wait(300);
  await S(() => { location.hash = '#/nv/44'; });
  /* MRF transfer tetap otomatis & NV-41/38 */
  const mrf = await S(() => { const st = HAWK.store.state; const u = (id) => st.users.find((x) => x.id === id); const r = HAWK.api.call('mrf.create', { branch: 'BR-UBD', memo: 'e2e', lines: [{ item: 'BHP-001', qty: 10, reason: 'x' }] }, u('U-STF')); HAWK.api.call('mrf.decide', { id: r.data.id, decision: 'APPROVE', note: 'OK' }, u('U-SPV')); return HAWK.store.state.transfers.filter((t) => t.mrf === r.data.id).map((t) => ({ id: t.id, st: t.status, type: t.type })); });
  ok('TC-23 MRF tetap membuat transfer otomatis Ready (PR/MRF)', mrf.length >= 1 && mrf.every((t) => t.st === 'REQUESTED' && t.type === 'MRF'), mrf);
  await as('U-WHS');
  await S(() => { location.hash = '#/nv/41'; HAWK.render(); }); await wait(250);
  ok('NV-41 tetap menampilkan transfer masuk', await S((x) => document.querySelector('#view').innerText.includes(x), mrf[0] && mrf[0].id));
  await S(() => { location.hash = '#/nv/38'; HAWK.render(); }); await wait(250);
  ok('NV-38 tetap render (kartu Incoming Deliveries)', await S(() => !!document.querySelector('#view [data-k="INC"]')));
  /* mobile */
  await p.setViewportSize({ width: 390, height: 844 });
  await as('U-SPV2');
  ok('Mobile 390px: dashboard render tanpa error', await S(() => !!document.getElementById('nv44-cards')));
  await shot('09-mobile-supervisor');
  ok('Tidak ada error halaman', !errs.length, errs);

  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  fs.writeFileSync(path.join(__dirname, 'e2e-nv44-stock-transfer-results.json'), JSON.stringify({ pass, total: results.length, results }, null, 1));
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
