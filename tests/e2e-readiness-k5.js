/* E2E — Readiness Addendum 001 · K5 Accounting (kebijakan DEMO — belum dikonfirmasi Accounting), Aji "setuju semua" 2026-12-14:
   F1 verifikasi saldo awal migrasi (Meli, tanpa jurnal), F2 reversal jurnal NV-56 (diajukan Accounting, disetujui Asri),
   F3 subsequent capitalization (alur kapitalisasi), F4 financial adjustment umur/residu (prospektif, tanpa jurnal; impairment/revaluasi BLOCKED),
   F5 PRJ-2026-03 ↔ aset perlu rekonsiliasi, F6 label DEMO. Data uji dibuat lewat engine di state browser (localStorage di-reset), seed tidak diubah.
   Run: node tests/e2e-readiness-k5.js [screenshotDir] */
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
  const setSel = async (id, v) => { await p.selectOption('#' + id, v); await wait(); };
  const modalTxt = () => S(() => (document.querySelector('.modal') || {}).innerText || '');
  const closeM = () => S(() => HAWK.ui.closeModal && HAWK.ui.closeModal());
  const api = (op, pl, uid) => S(([o, x, u]) => { const r = HAWK.api.call(o, x, HAWK.store.state.users.find((y) => y.id === u)); return r.ok ? { ok: true, data: r.data } : { ok: false, code: r.error.code, msg: r.error.message }; }, [op, pl, uid]);

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));
  const tabTo = async (v) => { await p.click(`.nv56-tabs .tab[data-v="${v}"]`); await wait(); };


  console.log('F1 — verifikasi saldo awal (Meli)');
  await as('U-GAS');
  await go(56, '?tab=ACT&r=k5a');
  ok('Tab Kontrol Accounting: label kebijakan DEMO + 4 bagian (saldo awal, reversal, adjustment, proyek)', await S(() => /belum dikonfirmasi Accounting/.test(document.getElementById('nv56-act-note').innerText) && ['nv56-ov', 'nv56-rev', 'nv56-adj', 'nv56-far', 'nv56-prj'].every((i) => document.getElementById(i))));
  const mig = await S(() => HAWK.store.state.assets.filter((a) => a.fin && a.fin.model === 'MIGRATION').length);
  ok('Semua aset migrasi tampil, status "Dihitung — belum diverifikasi", nilai sumber Not available (bukan 0)', await S((n) => { const r = [...document.querySelectorAll('#nv56-ov tr[data-ov]')]; return r.length === n && r.every((x) => x.querySelector('.nv56-ovst').dataset.st === 'CALC' && /Not available/.test(x.innerText)); }, mig));
  await shot('k5-01-nv56-accounting-control');
  const sys = await S(() => { const a = HAWK.store.state.assets.find((x) => x.id === 'AST-SHN-0002'); return { cost: a.cost, acc: a.fin.openingAcc }; });
  await p.click('#nv56-ov-AST-SHN-0002'); await wait();
  await p.fill('#nv56-f-scost', String(sys.cost));
  await p.fill('#nv56-f-sacc', String(sys.acc + 250000));
  await p.fill('#nv56-f-sref', 'FA-REG-OKT-2026');
  await p.click('#nv56-go'); await wait(300);
  ok('Selisih tanpa catatan ditolak (tidak tersimpan)', await S(() => !HAWK.store.state.assets.find((x) => x.id === 'AST-SHN-0002').fin.openingCheck));
  await p.fill('#nv56-f-note', 'Selisih pembulatan register lama');
  await shot('k5-02-nv56-opening-verify-form');
  await p.click('#nv56-go'); await wait(350);
  ok('Tersimpan: Verified — ada selisih, selisih NBV ditampilkan, nilai aset tidak berubah', await S((x) => { const a = HAWK.store.state.assets.find((y) => y.id === 'AST-SHN-0002'); const r = document.querySelector('#nv56-ov tr[data-ov="AST-SHN-0002"]'); return a.fin.openingCheck.status === 'VERIFIED_VARIANCE' && a.fin.openingCheck.varNbv === 250000 && a.cost === x.cost && a.fin.openingAcc === x.acc && r.querySelector('.nv56-ovst').dataset.st === 'VERIFIED_VARIANCE'; }, sys));
  await tabTo('HIS');
  ok('Financial History: saldo awal SHN-0002 berstatus diverifikasi; filter jenis tanpa (BLOCKED)', await S(() => /diverifikasi Accounting/.test((document.querySelector('tr[data-his="OPEN-AST-SHN-0002"]') || {}).innerText || '') && ![...document.querySelectorAll('#nv56-h-type option')].some((o) => /BLOCKED/.test(o.innerText))));

  console.log('F2 — reversal depresiasi (Idha ajukan → Asri setujui)');
  const dep = await S(() => { const st = HAWK.store.state, u = (i) => st.users.find((x) => x.id === i), c = (o, x, i) => HAWK.api.call(o, x, u(i)); const g = c('dep.generate', { entity: 'BU-SPA', period: '2026-11' }, 'U-TAX').data; c('dep.review', { id: g.id, decision: 'REVIEW' }, 'U-GAS'); c('dep.approve', { id: g.id, decision: 'APPROVE' }, 'U-GAS'); const d = c('dep.post', { id: g.id }, 'U-TAX').data; return { id: g.id, jv: d.journal }; });
  await as('U-TAX');
  await go(56, '?tab=ACT&r=k5b');
  ok('Jurnal depresiasi tampil dengan tombol Ajukan reversal', await S((jv) => !!document.getElementById('nv56-rv-' + jv), dep.jv));
  await p.click('#nv56-rv-' + dep.jv); await wait();
  await p.fill('#nv56-f-note', 'Posting periode salah, perlu dibalik');
  await shot('k5-03-nv56-reversal-form');
  await p.click('#nv56-go'); await wait(350);
  const far = await S(() => HAWK.store.state.afcRequests[0]);
  ok('Permintaan reversal PENDING_APPROVAL; tidak ada tombol Putuskan untuk pengaju', far && far.type === 'REVERSAL' && far.status === 'PENDING_APPROVAL' && await S((id) => !document.getElementById('nv56-fd-' + id), far.id));
  await as('U-FIN');
  await go(56, '?tab=ACT&r=k5c');
  await p.click('#nv56-fd-' + far.id); await wait();
  await shot('k5-04-nv56-reversal-decide');
  await p.click('#nv56-go'); await wait(350);
  const rv = await S(([fid, jv, bid]) => { const st = HAWK.store.state; const r = st.afcRequests.find((x) => x.id === fid); const j = st.journals.find((x) => x.id === jv); const jr = st.journals.find((x) => x.id === r.reversalJournal); return { st: r.status, rev: !!(j.reversed && jr && jr.kind === 'REVERSAL' && jr.lines.every((l, i) => l.dr === j.lines[i].cr)), batch: st.depBatches.find((b) => b.id === bid).status }; }, [far.id, dep.jv, dep.id]);
  ok('Asri setuju → jurnal balik Dr/Cr ditukar, batch REVERSED', rv.st === 'APPROVED' && rv.rev && rv.batch === 'REVERSED', rv);
  await tabTo('HIS');
  ok('Financial History: baris Authorized Reversal + depresiasi berstatus Reversed', await S((fid) => !!document.querySelector(`tr[data-his="${fid}"][data-type="REVERSAL"]`) && [...document.querySelectorAll('tr[data-type="DEPRECIATION"]')].some((r) => /Reversed/.test(r.innerText)), far.id));

  console.log('F4 — financial adjustment');
  await as('U-TAX');
  await go(56, '?tab=ACT&r=k5d');
  await p.click('#nv56-adj-new'); await wait();
  ok('Form adjustment: impairment / revaluasi BLOCKED (opsi nonaktif)', await S(() => [...document.querySelectorAll('#nv56-f-akind option')].filter((o) => o.disabled).length === 2));
  await p.selectOption('#nv56-f-aasset', 'AST-SHN-0002'); await wait();
  await p.fill('#nv56-f-alife', '24');
  await p.fill('#nv56-f-note', 'Estimasi teknis baru dari vendor');
  await p.click('#nv56-go'); await wait(350);
  const adj = await S(() => HAWK.store.state.afcRequests[0]);
  ok('Adjustment diajukan (sisa umur → 24 bln)', adj.type === 'ADJUSTMENT' && adj.after.remLife === 24 && adj.status === 'PENDING_APPROVAL', adj && adj.status);
  await as('U-FIN');
  await go(56, '?tab=ACT&r=k5e');
  await p.click('#nv56-fd-' + adj.id); await wait();
  await p.click('#nv56-go'); await wait(350);
  ok('Disetujui → prospektif, tanpa jurnal baru', await S((id) => { const st = HAWK.store.state; const r = st.afcRequests.find((x) => x.id === id); const a = st.assets.find((x) => x.id === 'AST-SHN-0002'); return r.status === 'APPROVED' && a.fin.prospect && a.fin.prospect.months === 24 && !st.journals.some((j) => j.source === id); }, adj.id));
  ok('F5: PRJ-2026-03 tertaut AST-UBD-0001 — "Perlu rekonsiliasi Accounting"', await S(() => /Perlu rekonsiliasi Accounting/.test((document.querySelector('#nv56-prj tr[data-prj="PRJ-2026-03"]') || {}).innerText || '') && /AST-UBD-0001/.test(document.querySelector('#nv56-prj tr[data-prj="PRJ-2026-03"]').innerText)));
  await shot('k5-05-nv56-accounting-after');

  console.log('F3 — subsequent capitalization');
  await as('U-AST');
  await go(56, '?tab=CAP&r=k5f');
  await p.click('#nv56-sub-new'); await wait();
  await p.selectOption('#nv56-f-sasset', 'AST-UBD-0002');
  await p.fill('#nv56-f-sref', 'PO-UJI-SUB-01');
  await p.fill('#nv56-f-snotes', 'Penggantian motor utama bed');
  await shot('k5-06-nv56-subsequent-form');
  await p.click('#nv56-go'); await wait(350);
  const cs = await S(() => HAWK.store.state.capitalizations[0]);
  ok('Subsequent diajukan Asset PIC → PENDING_VERIFICATION', cs && cs.acqType === 'SUBSEQUENT' && cs.asset === 'AST-UBD-0002' && cs.status === 'PENDING_VERIFICATION', cs && cs.status);
  ok('Asset PIC: tab Kontrol Accounting tanpa tombol aksi', await (async () => { await tabTo('ACT'); return S(() => !document.querySelector('#nv56-act [data-a="ovNew"], #nv56-act [data-a="revNew"], #nv56-act [data-a="farDec"], #nv56-adj-new')); })());
  await S((id) => { const st = HAWK.store.state; HAWK.api.call('cap.verify', { id, decision: 'VERIFY', purchase: 2400000 }, st.users.find((u) => u.id === 'U-TAX')); }, cs.id);
  await as('U-TAX');
  await go(56, `?tab=CAP&id=${cs.id}&r=k5g`);
  await p.click('#nv56-create-' + cs.id); await wait();
  ok('Buat dokumen subsequent: isian sisa umur + label DEMO', await S(() => !!document.querySelector('#nv56-createform[data-sub="1"]') && /Sisa umur manfaat/.test(document.getElementById('nv56-createform').innerText) && /kebijakan DEMO/.test(document.getElementById('nv56-createform').innerText)));
  await p.fill('#nv56-f-life', '48');
  await p.click('#nv56-go'); await wait(350);
  ok('Dokumen subsequent → PENDING_APPROVAL (lanjut approval SPV)', await S((id) => HAWK.store.state.capitalizations.find((c) => c.id === id).status === 'PENDING_APPROVAL', cs.id));

  console.log('Akses');
  await as('U-SPV');
  await go(56, '?r=k5h');
  ok('Outlet hanya tab Asset Disposal', await S(() => [...document.querySelectorAll('.nv56-tabs .tab')].map((t) => t.dataset.v).join() === 'DSP'));

  ok('Tanpa error halaman', errs.length === 0, errs.slice(0, 3));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\nReadiness K5 e2e: ${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
