/* E2E — Readiness Addendum 001 · K6 Kebijakan (Aji "setuju semua" 2026-12-14):
   S1 SLA config Owner → due date NV-02 (kosong = No Due Date), S2 transfer non-outlet dalam BU (konfirmasi Asset PIC),
   S3 lintas BU tetap BLOCKED, S4 transfer sebagian → kode aset baru (nilai proporsional, label DEMO),
   S5 Quick Action Stock Transfer terbuka penuh untuk ASSET (Aji 15 Des: ajukan/kirim/terima), S6 flow.review tanpa ASSET.
   Fixture qty 4 dibuat di state browser uji (localStorage di-reset), bukan di seed.
   Run: node tests/e2e-readiness-k6.js [screenshotDir] */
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

  console.log('S5 (direvisi Aji 15 Des) — Quick Action Stock Transfer (NV-04)');
  await go(4);
  const tq = await S(() => { const q = document.querySelector('.nv4-qa[data-qa="TRANSFER"]'); return q && { off: q.classList.contains('is-off'), t: q.querySelector('.nv4-qn').innerText }; });
  ok('ASSET: Stock Transfer terbuka (Aji 15 Des) → NV-44, catatan ajukan, kirim & terima', tq && !tq.off && /Ajukan, kirim & terima/.test(tq.t), tq);
  await shot('k6-01-nv04-transfer-open');

  console.log('S6 — flow.review');
  ok('ASSET tidak punya kontrak flow.review (UI & engine)', await S(() => !HAWK.api.can('flow.review', HAWK.store.state.users.find((u) => u.id === 'U-AST'))));
  const fr = await S(() => (HAWK.store.state.flowIssues || [])[0] && HAWK.store.state.flowIssues[0].id);
  ok('Engine menolak flow.review oleh ASSET', (await api('flow.review', { id: fr }, 'U-AST')).code === 'FORBIDDEN');

  console.log('S2/S3 — transfer non-outlet dalam BU');
  await go(53, '?tab=ATR&r=k6a');
  await p.click('#nv53-new-tr'); await wait();
  await setSel('nv53-tn-asset', 'AST-UBD-0002');
  const dests = await S(() => [...document.querySelectorAll('#nv53-tn-to option')].map((o) => [o.value, o.innerText]).filter((x) => x[0]));
  ok('Tujuan berisi outlet + lokasi non-outlet JAENS Spa, berlabel (non-outlet)', dests.some((d) => d[0] === 'DV-SPA-OPS' && /non-outlet/.test(d[1])) && dests.some((d) => /^BR-/.test(d[0])) && dests.every((d) => !/ESS|OFC/.test(d[0])), dests);
  ok('Lintas BU tetap BLOCKED (label di form)', /lintas BU/.test(await modalTxt()) && /BLOCKED/.test(await modalTxt()));
  ok('Aset qty 1: tidak ada isian transfer sebagian', await S(() => !document.getElementById('nv53-tn-qty')));
  await setSel('nv53-tn-to', 'DV-SPA-OPS');
  await p.fill('#nv53-tn-loc', 'Gudang Operasional Spa');
  await p.fill('#nv53-tn-why', 'Simpan sebagai cadangan');
  await shot('k6-02-nv53-transfer-nonoutlet-form');
  await p.click('#nv53-tn-save'); await wait(400);
  const t1 = await S(() => HAWK.store.state.assetTransfers[0]);
  ok('Draft transfer outlet → non-outlet tersimpan', t1 && t1.asset === 'AST-UBD-0002' && t1.toOrg === 'DV-SPA-OPS' && t1.status === 'DRAFT', t1 && t1.status);
  await closeM();
  const r1 = [await api('atr.submit', { id: t1.id }, 'U-AST'), await api('atr.decide', { id: t1.id, decision: 'APPROVE' }, 'U-GAS'), await api('atr.confirmOut', { id: t1.id }, 'U-SPV')];
  ok('Submit → approve Finance (Meli) → keluar oleh Supervisor Ubud (asal outlet)', r1.every((r) => r.ok), r1.map((r) => r.code));
  await go(53, `?tab=ATR&id=${t1.id}&r=k6b`);
  await S((id) => { const b = [...document.querySelectorAll('.nv53-topen')].find((x) => x.dataset.p === id); if (b) b.click(); }, t1.id); await wait();
  ok('Detail: menunggu terima Asset PIC (non-outlet) + tombol Konfirmasi diterima untuk Diana', /Asset PIC/.test(await modalTxt()) && await S(() => !!document.getElementById('nv53-tr-in')));
  await shot('k6-03-nv53-transfer-nonoutlet-confirm');
  await p.click('#nv53-tr-in'); await wait(400);
  ok('Asset PIC konfirmasi → COMPLETED, lokasi master pindah ke non-outlet', await S((id) => { const t = HAWK.store.state.assetTransfers.find((x) => x.id === id); const a = HAWK.store.state.assets.find((x) => x.id === 'AST-UBD-0002'); return t.status === 'COMPLETED' && a.org === 'DV-SPA-OPS'; }, t1.id));
  ok('Supervisor tidak dapat konfirmasi sisi non-outlet (engine)', await (async () => { const t = await api('atr.create', { asset: 'AST-UBD-0002', toOrg: 'BR-UBD', toLocation: 'Ruang Treatment 1', reason: 'Kembali ke outlet' }, 'U-AST'); await api('atr.submit', { id: t.data.id }, 'U-AST'); await api('atr.decide', { id: t.data.id, decision: 'APPROVE' }, 'U-GAS'); return (await api('atr.confirmOut', { id: t.data.id }, 'U-SPV')).code === 'FORBIDDEN' && (await api('atr.confirmOut', { id: t.data.id }, 'U-AST')).ok; })());
  ok('S3: lintas BU (Essence → Spa) BLOCKED di engine', (await api('atr.create', { asset: 'AST-ESS-0001', toOrg: 'BR-UBD', toLocation: 'Gudang Ubud', reason: 'Pindah outlet' }, 'U-AST')).code === 'BLOCKED');

  console.log('S4 — transfer sebagian');
  await S(() => { Object.assign(HAWK.store.state.assets.find((a) => a.id === 'AST-SHN-0001'), { qty: 4, unit: 'unit' }); });
  await go(53, '?tab=ATR&r=k6c');
  await p.click('#nv53-new-tr'); await wait();
  await setSel('nv53-tn-asset', 'AST-SHN-0001');
  ok('Aset qty 4: isian qty + label kebijakan DEMO (belum dikonfirmasi Accounting)', await S(() => !!document.getElementById('nv53-tn-qty') && /kebijakan DEMO — belum dikonfirmasi Accounting/.test(document.getElementById('nv53-tn-qhint').innerText)));
  await setSel('nv53-tn-to', 'BR-UBD');
  await p.fill('#nv53-tn-qty', '1');
  await p.fill('#nv53-tn-loc', 'Ruang Treatment 2');
  await p.fill('#nv53-tn-why', 'Bagi satu unit ke Ubud');
  await shot('k6-04-nv53-transfer-partial-form');
  await p.click('#nv53-tn-save'); await wait(400);
  const t2 = await S(() => HAWK.store.state.assetTransfers[0]);
  ok('Draft transfer sebagian qty 1/4', t2 && t2.asset === 'AST-SHN-0001' && t2.qty === 1 && t2.partial === true, t2 && [t2.asset, t2.qty]);
  await closeM();
  await api('atr.submit', { id: t2.id }, 'U-AST');
  await api('atr.decide', { id: t2.id, decision: 'APPROVE' }, 'U-GAS');
  await api('atr.confirmOut', { id: t2.id }, 'U-SPV2');
  const ci = await api('atr.confirmIn', { id: t2.id }, 'U-SPV');
  const split = await S((id) => { const st = HAWK.store.state; const t = st.assetTransfers.find((x) => x.id === id); const n = st.assets.find((a) => a.id === t.newAsset); const o = st.assets.find((a) => a.id === 'AST-SHN-0001'); return n && { nid: n.id, nq: n.qty, norg: n.org, nc: n.cost, oq: o.qty, oc: o.cost }; }, t2.id);
  ok('Diterima → kode aset baru di Ubud (qty 1), asal sisa 3, nilai proporsional (total tetap 6.200.000)', ci.ok && split && split.nq === 1 && split.norg === 'BR-UBD' && split.oq === 3 && split.nc + split.oc === 6200000 && split.nc === 1550000, split);
  await go(53, `?tab=ATR&r=k6d`);
  await S((id) => { const b = [...document.querySelectorAll('.nv53-topen')].find((x) => x.dataset.p === id); if (b) b.click(); }, t2.id); await wait();
  ok('Detail transfer: badge "transfer sebagian" + kode baru + label DEMO', await S((nid) => !!document.getElementById('nv53-tr-part') && document.getElementById('nv53-tr-newa').innerText === nid && /DEMO/.test(document.getElementById('nv53-trd').innerText), split && split.nid));
  await shot('k6-05-nv53-transfer-partial-split');
  await closeM();

  console.log('S1 — SLA config (Owner) → due date NV-02');
  await go(2, '?r=k6e');
  const hint0 = await S(() => document.getElementById('nv2-date-hint').innerText);
  ok('ASSET: SLA belum diisi → semua No Due Date; tidak ada tombol konfigurasi', /SLA belum diisi Owner/.test(hint0) && await S(() => !document.getElementById('nv2-sla') && [...document.querySelectorAll('.nv2-due')].every((d) => d.dataset.d === 'NONE')), hint0);
  await as('U-OWN');
  await go(2, '?r=k6f');
  ok('Owner: tombol Konfigurasi SLA di NV-02', await S(() => !!document.getElementById('nv2-sla')));
  await p.click('#nv2-sla'); await wait();
  ok('Tabel SLA: semua jenis pekerjaan kosong (tanpa angka default)', await S(() => { const r = [...document.querySelectorAll('.nv2-slar')]; return r.length === HAWK.selectors.SLA_JOBS.length && r.every((x) => x.querySelector('input').value === ''); }));
  await p.fill('#nv2-sla-OPNAME', '24');
  await p.fill('#nv2-sla-MT_APPROVAL', '24');
  await p.fill('#nv2-sla-WO_CREATE', '24');
  await shot('k6-06-nv02-sla-config');
  await p.click('#nv2-sla-save'); await wait(400);
  ok('SLA tersimpan + audit SLA', await S(() => HAWK.selectors.slaHours(HAWK.store.state, 'OPNAME') === 24 && HAWK.store.state.audit[0].op === 'sla.set'));
  await p.click('#nv2-sla'); await wait();
  ok('Nilai invalid (0) ditolak engine', await (async () => { await p.fill('#nv2-sla-DISC', '0'); await p.click('#nv2-sla-save'); await wait(300); return S(() => HAWK.selectors.slaHours(HAWK.store.state, 'DISC') === null); })());
  await closeM();
  await as('U-AST');
  await go(2, '?r=k6g');
  const dueRows = await S(() => [...document.querySelectorAll('#nv2-list tbody tr')].map((r) => r.innerText));
  ok('ASSET: hint menyebut SLA terisi (3 jenis)', /3 jenis pekerjaan/.test(await S(() => document.getElementById('nv2-date-hint').innerText)));
  ok('ASSET: tugas dengan SLA punya due date (Overdue/Due Today/On Track); lainnya No Due Date', dueRows.some((t) => /Overdue|Due Today|On Track/.test(t)) && dueRows.some((t) => /No Due Date/.test(t)), dueRows.length);
  await shot('k6-07-nv02-due-from-sla');

  ok('Tanpa error halaman', errs.length === 0, errs.slice(0, 3));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\nReadiness K6 e2e: ${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
