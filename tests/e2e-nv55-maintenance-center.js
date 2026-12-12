/* E2E — NP-HAWK-FINANCE-NV55-001: NV-55 Asset Maintenance Center.
   5 tab (Dashboard, Request, Work Order, Schedule, History), 79 kolom tabel (16 + 26 + 16 + 21), 30 filter (6 per tab), export per tab.
   Alur utama lewat UI (klik tombol + isi form modal, tiap langkah sebagai user yang berwenang):
   Indah (Staff) lapor kerusakan → Diana (Asset PIC) review Cost Required → Asri (Finance) approve biaya → Diana buat WO →
   Etya (Purchasing) assign vendor → Diana mulai, input hasil, verifikasi → Mila (Supervisor) konfirmasi fungsi →
   Diana selesaikan WO → Asri verifikasi biaya aktual (jurnal dibuat saat ini, bukan saat selesai).
   Juga: jadwal (buat, reminder default, request dari jadwal), tugas NV-02, reminder NV-03, NV-54 tab maintenance, NV-53 link,
   role tanpa aksi (Owner, BU Manager), RBAC (Supervisor tidak review, Asset PIC tidak assign vendor), responsive.
   Run: node tests/e2e-nv55-maintenance-center.js [screenshotDir] */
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
  const tab = async (v) => { await p.click(`.nv55-tabs .tab[data-v="${v}"]`); await wait(200); };
  const heads = () => S(() => [...document.querySelectorAll('.nv55-body table thead th')].map((t) => t.innerText.trim()));
  const txt = (sel) => S((q) => (document.querySelector(q) || {}).innerText || '', sel);
  const has = (sel) => S((q) => !!document.querySelector(q), sel);
  const fill = async (id, v) => { await p.fill('#' + id, String(v)); };
  const pick = async (id, v) => { await p.selectOption('#' + id, v); };
  const submit = async () => { await p.click('#nv55-go'); await wait(250); };
  const st = () => S(() => JSON.parse(JSON.stringify({ m: HAWK.store.state.maintenance, w: HAWK.store.state.workOrders, j: HAWK.store.state.journals.length })));

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await wait(200);

  console.log('Identity & structure (D1)');
  await as('U-AST');
  await go(55);
  ok('Judul "Asset Maintenance Center" + NV-55', /Asset Maintenance Center/.test(await txt('.page-head')) && /NV-55/.test(await txt('.page-head')));
  ok('Subtitle Preventive & Corrective Maintenance Management.', /Preventive & Corrective Maintenance Management\./.test(await txt('.page-head')));
  ok('5 tab, default Maintenance Dashboard', JSON.stringify(await S(() => [...document.querySelectorAll('.nv55-tabs .tab')].map((t) => t.innerText.trim()))) === JSON.stringify(['Maintenance Dashboard', 'Maintenance Request', 'Work Order', 'Maintenance Schedule', 'Maintenance History']) && (await S(() => document.querySelector('.nv55-tabs .tab.on').dataset.v)) === 'DASH');
  ok('D1: role NV-55 = AST SPV STF BUM OWN FIN PUR', await S(() => ['ASSET', 'SUPERVISOR', 'STAFF', 'BU_MANAGER', 'OWNER', 'FINANCE', 'PURCHASING'].every((r) => HAWK.canSee(r, 55)) && !HAWK.canSee('WAREHOUSE', 55)));
  ok('D17: 7 kartu dashboard + grafik biaya + daftar jatuh tempo', (await S(() => document.querySelectorAll('#nv55-cards > *').length)) === 7 && (await has('#nv55-chart')) && (await has('#nv55-due')));
  await shot('01-dashboard');
  const COLS = { REQ: 16, WO: 26, SCH: 16, HIS: 21 };
  const fcount = () => S(() => document.querySelectorAll('.nv55-filter .field select, .nv55-filter .field input').length);
  let total = 0, filters = await fcount();
  ok('Dashboard: 6 filter', filters === 6, filters);
  for (const [k, n] of Object.entries(COLS)) {
    await tab(k);
    const h = await heads();
    total += h.length;
    ok(`Tab ${k}: ${n} kolom`, h.length === n, h.length);
    const fc = await fcount();
    filters += fc;
    ok(`Tab ${k}: 6 filter`, fc === 6, fc);
    ok(`Tab ${k}: tombol export`, await has('#nv55-export'));
  }
  ok('Total 79 kolom tabel', total === 79, total);
  ok('D18: 30 filter total', filters === 30, filters);

  console.log('Migrasi data lama (D21) & jadwal (D13/D16)');
  ok('Jadwal dimigrasi dari aset (tanpa seed baru)', await S(() => HAWK.store.state.mschedules.length > 0 && HAWK.store.state.mschedules.every((x) => x.migrated)));
  ok('S.nextService = jadwal aktif paling awal', await S(() => { const s = HAWK.store.state; return s.assets.filter((a) => a.status === 'ACTIVE').every((a) => { const ms = HAWK.selectors.msOf(s, a.id).filter((x) => x.status === 'ACTIVE').map((x) => x.next).sort()[0] || null; return HAWK.selectors.nextService(a, s) === ms; }); }));
  await tab('SCH');
  ok('Tab Schedule: baris jadwal tampil', (await S(() => document.querySelectorAll('.nv55-body table tbody tr').length)) > 0);
  await shot('04-schedule');

  console.log('RBAC (D4/D5/D6)');
  ok('Asset PIC tidak membuat laporan kerusakan (tombol lapor tidak ada)', !(await has('#nv55-new-req')));
  await tab('REQ');
  ok('Asset PIC punya tombol request rutin dari jadwal', await has('#nv55-new-sched-req'));
  ok('Supervisor tidak dapat mt.review; Asset PIC tidak dapat wo.assign (kontrak)', await S(() => !HAWK.api.can('mt.review', { role: 'SUPERVISOR' }) && !HAWK.api.can('wo.assign', { role: 'ASSET' }) && HAWK.api.can('wo.assign', { role: 'PURCHASING' })));

  console.log('Alur utama lewat UI');
  const before = await st();
  await as('U-STF');
  await go(55, '?tab=REQ&r=a1');
  ok('Staff: tombol lapor kerusakan', await has('#nv55-new-req'));
  await p.click('#nv55-new-req'); await wait(200);
  await pick('nv55-f-asset', 'AST-UBD-0001');
  await pick('nv55-f-kind', 'DAMAGE');
  await pick('nv55-f-prio', 'HIGH');
  await fill('nv55-f-issue', 'AC ruang treatment 3 bocor dan kurang dingin');
  await fill('nv55-f-reason', 'Air menetes ke kasur tamu');
  await shot('02-request-form');
  await submit();
  let s1 = await st();
  const mt = s1.m.find((m) => !before.m.some((x) => x.id === m.id));
  ok('Request dibuat → Pending Review (SUBMITTED)', mt && mt.status === 'SUBMITTED' && mt.reporter === 'U-STF' && mt.priority === 'HIGH');

  await as('U-AST');
  await go(2, '?r=t1');
  ok('NV-02: request baru muncul sebagai Review Maintenance Request', /Review Maintenance Request/.test(await txt('#view')));
  await go(55, `?tab=REQ&id=${mt.id}&r=a2`);
  ok('Tombol Review di baris request', await has(`#nv55-rev-${mt.id}`));
  await p.click(`#nv55-rev-${mt.id}`); await wait(200);
  await pick('nv55-f-dec', 'ACCEPT');
  await pick('nv55-f-cr', 'REQUIRED');
  await fill('nv55-f-est', 450000);
  await fill('nv55-f-note', 'Perlu vendor AC: kapasitor + freon');
  await submit();
  s1 = await st();
  ok('Review Cost Required → Pending Approval', s1.m.find((m) => m.id === mt.id).status === 'PENDING_APPROVAL');
  ok('WO belum bisa dibuat (tombol tidak ada)', !(await has(`#nv55-wonew-${mt.id}`)));

  await as('U-TAX');
  await go(55, `?tab=REQ&id=${mt.id}&r=a3`);
  ok('Idha (Tax) tidak mendapat tombol approval biaya', !(await has(`#nv55-cost-${mt.id}`)));
  await as('U-FIN');
  await go(55, `?tab=REQ&id=${mt.id}&r=a4`);
  await p.click(`#nv55-cost-${mt.id}`); await wait(200);
  await pick('nv55-f-dec', 'APPROVE');
  await fill('nv55-f-note', 'Sesuai estimasi');
  await submit();
  ok('Asri approve biaya → APPROVED', (await st()).m.find((m) => m.id === mt.id).status === 'APPROVED');

  await as('U-AST');
  await go(55, `?tab=REQ&id=${mt.id}&r=a5`);
  await p.click(`#nv55-wonew-${mt.id}`); await wait(200);
  await shot('03-wo-form');
  await submit();
  s1 = await st();
  const wo = s1.w.find((w) => w.mt === mt.id);
  ok('WO dibuat → Open, tanpa pelaksana', wo && wo.status === 'OPEN' && !wo.assignee);
  ok('Asset PIC tidak melihat tombol Assign', !(await has(`#nv55-assign-${wo.id}`)));

  await as('U-PUR');
  await go(2, '?r=t2');
  await go(55, `?tab=WO&id=${wo.id}&r=a6`);
  ok('Purchasing: tombol Assign', await has(`#nv55-assign-${wo.id}`));
  await p.click(`#nv55-assign-${wo.id}`); await wait(200);
  await pick('nv55-f-vendor', 'SUP-004');
  await submit();
  ok('Purchasing assign vendor → ASSIGNED (CV Teknik Dingin Bali)', (await st()).w.find((w) => w.id === wo.id).status === 'ASSIGNED' && /Teknik Dingin/.test((await st()).w.find((w) => w.id === wo.id).assignee));

  await as('U-AST');
  await go(55, `?tab=WO&id=${wo.id}&r=a7`);
  await p.click(`#nv55-start-${wo.id}`); await wait(250);
  ok('Mulai → IN_PROGRESS', (await st()).w.find((w) => w.id === wo.id).status === 'IN_PROGRESS');
  await go(55, `?tab=WO&id=${wo.id}&r=a8`);
  await p.click(`#nv55-result-${wo.id}`); await wait(200);
  await fill('nv55-f-work', 'Kapasitor diganti, freon diisi');
  await fill('nv55-f-result', 'AC dingin normal');
  await fill('nv55-f-rcost', 350000);
  await submit();
  ok('Input hasil → Pending Verification', (await st()).w.find((w) => w.id === wo.id).status === 'PENDING_VERIFICATION');
  await go(55, `?tab=WO&id=${wo.id}&r=a9`);
  await p.click(`#nv55-verify-${wo.id}`); await wait(200);
  await pick('nv55-f-dec', 'OK');
  await submit();
  ok('Verifikasi hasil → Pending Outlet Confirmation', (await st()).w.find((w) => w.id === wo.id).status === 'PENDING_CONFIRMATION');

  await as('U-SPV2');
  await go(55, `?tab=WO&id=${wo.id}&r=b0`);
  ok('Supervisor outlet lain tidak dapat konfirmasi', !(await has(`#nv55-confirm-${wo.id}`)));
  await as('U-SPV');
  await go(2, '?r=t3');
  await go(55, `?tab=WO&id=${wo.id}&r=b1`);
  await p.click(`#nv55-confirm-${wo.id}`); await wait(200);
  await pick('nv55-f-dec', 'FULL');
  await submit();
  ok('Mila konfirmasi Fully Functional → Ready to Complete', (await st()).w.find((w) => w.id === wo.id).status === 'READY');

  await as('U-AST');
  const cond0 = await S(() => HAWK.store.state.assets.find((a) => a.id === 'AST-UBD-0001').condition);
  const j0 = (await st()).j;
  await go(55, `?tab=WO&id=${wo.id}&r=b2`);
  await p.click(`#nv55-done-${wo.id}`); await wait(200);
  await submit();
  s1 = await st();
  ok('Selesaikan → COMPLETED, biaya Pending', s1.w.find((w) => w.id === wo.id).status === 'COMPLETED' && s1.w.find((w) => w.id === wo.id).costStatus === 'PENDING');
  ok('D11/D12: kondisi master tidak ditulis & belum ada jurnal', (await S(() => HAWK.store.state.assets.find((a) => a.id === 'AST-UBD-0001').condition)) === cond0 && s1.j === j0);

  await as('U-FIN');
  await go(55, `?tab=WO&id=${wo.id}&r=b3`);
  await p.click(`#nv55-vcost-${wo.id}`); await wait(200);
  await pick('nv55-f-dec', 'VERIFY');
  await fill('nv55-f-svc', 350000);
  await fill('nv55-f-ref', 'INV-TDB-1108');
  await submit();
  s1 = await st();
  ok('Verifikasi biaya → VERIFIED + 1 jurnal MAINTENANCE_EXPENSE', s1.w.find((w) => w.id === wo.id).costStatus === 'VERIFIED' && s1.j === j0 + 1 && (await S((id) => HAWK.store.state.journals.some((j) => j.source === id && j.kind === 'MAINTENANCE_EXPENSE' && j.status === 'PENDING_REVIEW'), wo.id)));
  await go(55, `?tab=HIS&r=b4`);
  ok('History: WO selesai tampil', /Completed/.test(await txt('.nv55-body')) && (await txt('.nv55-body')).includes(wo.id));
  await shot('05-history');

  console.log('Jadwal & reminder (D13–D15)');
  await as('U-AST');
  await go(55, '?tab=SCH&r=c1');
  await p.click('#nv55-new-ms'); await wait(200);
  await pick('nv55-f-asset', 'AST-UBD-0002');
  await fill('nv55-f-act', 'Cek motor & pelumasan');
  await fill('nv55-f-freq', 3);
  await pick('nv55-f-unit', 'MONTHS');
  await submit();
  const ms = await S(() => JSON.parse(JSON.stringify(HAWK.store.state.mschedules.find((x) => x.activity === 'Cek motor & pelumasan') || null)));
  ok('Jadwal baru dibuat dengan reminder default (H-30 OFF)', ms && ms.status === 'ACTIVE' && ms.reminders.H7 && ms.reminders.H1 && ms.reminders.DUE && ms.reminders.OVERDUE && !ms.reminders.H30);
  ok('Jadwal jatuh tempo hari ini → reminder Due Today', await S((id) => { const x = HAWK.store.state.mschedules.find((y) => y.id === id); const r = HAWK.selectors.msReminder(HAWK.store.state, x); return r && r.ev === 'DUE'; }, ms.id));
  await go(3, '?r=c2');
  ok('NV-03: reminder maintenance tampil sebagai notifikasi', /Maintenance Due Today|Overdue Maintenance|Upcoming Maintenance/.test(await txt('#view')));
  ok('NV-03: tombol Buka Jadwal', /Buka Jadwal/.test(await txt('#view')));
  await go(55, `?ms=${ms.id}&r=c3`);
  ok('?ms= membuka tab Schedule', (await S(() => document.querySelector('.nv55-tabs .tab.on').dataset.v)) === 'SCH');
  ok('Tombol Buat request dari jadwal', await has(`#nv55-msreq-${ms.id}`));
  await p.click(`#nv55-msreq-${ms.id}`); await wait(200);
  await submit();
  const rq = await S((id) => JSON.parse(JSON.stringify(HAWK.store.state.maintenance.find((m) => m.schedule === id) || null)), ms.id);
  ok('Request preventive dari jadwal (origin SCHEDULE)', rq && rq.origin === 'SCHEDULE' && rq.kind === 'ROUTINE');
  ok('Request ganda untuk jadwal yang sama ditolak', !(await S((id) => HAWK.api.call('mt.create', { asset: 'AST-UBD-0002', kind: 'ROUTINE', issue: 'Servis rutin motor', schedule: id }, HAWK.currentUser()).ok, ms.id)));

  console.log('Integrasi NV-53 / NV-54 (D20)');
  await go(54, '?id=AST-UBD-0002&r=d1');
  await p.click('.nv54-tabs .tab[data-v="MT"]'); await wait(200);
  ok('NV-54: Reminder Status dari jadwal (bukan Not Configured)', !/Not Configured/.test(await txt('#nv54-mi-rem-st')));
  ok('NV-54: daftar jadwal aset', await has('#nv54-ms'));
  ok('NV-54: tombol lapor kerusakan nonaktif untuk Asset PIC', await S(() => document.getElementById('nv54-report').disabled));
  ok('NV-54: View Maintenance Schedule → NV-55 tab Schedule', (await S(() => JSON.parse(document.getElementById('nv54-sched').dataset.q).tab)) === 'SCH');
  await go(54, '?id=AST-UBD-0001&r=d2');
  await p.click('.nv54-tabs .tab[data-v="MT"]'); await wait(200);
  ok('NV-54: biaya aktual WO terverifikasi tampil', /350\.000/.test(await txt('#nv54-mt-t')));
  await go(53, '?r=d3');
  ok('NV-53: link Next Maintenance → NV-55 tab Schedule', await S(() => [...document.querySelectorAll('[data-nav="55"]')].some((b) => JSON.parse(b.dataset.q).tab === 'SCH')));

  console.log('Role monitoring');
  for (const u of ['U-OWN', 'U-BUM']) {
    await as(u);
    await go(55, '?tab=REQ&r=e' + u);
    ok(`${u}: dapat melihat, tanpa tombol aksi transaksi`, (await S(() => !!document.querySelector('.nv55'))) && !(await S(() => document.querySelector('[id^="nv55-rev-"],[id^="nv55-wonew-"],[id^="nv55-cost-"],#nv55-new-req,#nv55-new-sched-req'))));
  }
  await as('U-OWN'); await go(55, '?tab=WO&r=e2');
  await shot('06-owner-wo');

  console.log('Export');
  await as('U-AST');
  await go(55, '?tab=REQ&r=f1');
  const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await p.click('#nv55-export'); await wait(400);
  const d = await dl;
  const le = await S(() => HAWK.lastExport && { name: HAWK.lastExport.name || HAWK.lastExport.filename, n: (HAWK.lastExport.sheets || []).length });
  ok('Export tab Request menghasilkan file', !!d || !!le, le);

  console.log('Responsive');
  for (const [w, h, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h });
    await go(55, '?tab=WO&r=g' + n);
    ok(`${n}: NV-55 tidak melebar melewati header halaman`, await S(() => { const v = document.querySelector('.nv55').getBoundingClientRect(); const ph = document.querySelector('.page-head').getBoundingClientRect(); return v.right <= ph.right + 2; }));
    await shot('07-' + n);
  }

  ok('Tidak ada error JS', errs.length === 0, errs.slice(0, 5));
  const pass = results.filter((x) => x.ok).length;
  console.log(`\n${pass} lulus, ${results.length - pass} gagal`);
  await b.close();
  process.exit(results.length - pass ? 1 : 0);
})();
