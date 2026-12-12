/* E2E — NP-HAWK-FINANCE-NV02-001: NV-02 My Tasks & Approval Inbox untuk Inventory & Asset PIC (role ASSET, Diana).
   Tab Semua/Tugas Saya/Approval + rekonsiliasi NV-01, Kategori→Jenis, 9 filter + search + reset, 13 kolom tanpa Nilai,
   prioritas & due date, urutan default, pagination, Buka/Review ke dokumen tepat (NV-55 ?id), restore state,
   MT area fasilitas di NV-55, role lain tidak berubah, error state, responsive.
   Run: node tests/e2e-nv02-asset-inbox.js [screenshotDir] */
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
  const wait = (ms = 200) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const go = async (nv, qs = '') => { await S(([n, q]) => { location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(250); };
  const as = async (uid) => { await S((id) => { HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(200); };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tabCount = (v) => S((v) => { const t = document.querySelector(`#nv2-list .tab[data-v="${v}"] .c`); return t ? +t.innerText.replace(/\D/g, '') : null; }, v);
  const curTab = () => S(() => (document.querySelector('#nv2-list .tab.on') || {}).dataset?.v);
  const refs = () => S(() => [...document.querySelectorAll('#nv2-list tr.nv2-row')].map((r) => r.dataset.ref));
  const prios = () => S(() => [...document.querySelectorAll('#nv2-list tr.nv2-row .nv2-prio')].map((x) => x.dataset.p));
  const setSel = async (id, v) => { await p.selectOption('#' + id, v); await wait(200); };
  const setInp = async (id, v) => { await p.fill('#' + id, v); await p.dispatchEvent('#' + id, 'change'); await wait(200); };
  const opts = (id) => S((id) => [...document.querySelectorAll('#' + id + ' option')].map((o) => o.value), id);
  const exec = (op, pl, uid) => S(([op, pl, uid]) => { const s = HAWK.store.state; try { return HAWK.store.exec(op, pl, s.users.find((u) => u.id === uid)); } catch (e) { return { err: e.message }; } }, [op, pl, uid]);

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(800);
  await S(() => { HAWK.store.reset && HAWK.store.reset(); HAWK.setScope('ALL', 'ALL'); });
  await as('U-AST');

  console.log('NV-02 · seed (Diana)');
  await go(2);
  ok('Tampilan khusus ASSET aktif (.nv2)', await p.$('.nv2'));
  const heads = await S(() => [...document.querySelectorAll('#nv2-list table thead th')].map((t) => t.innerText.trim()));
  const want = ['No', 'Request Date', 'Kategori', 'Jenis Pekerjaan', 'Referensi', 'BU', 'Outlet', 'Permintaan / Tugas', 'Requested By', 'Due Date', 'Priority', 'Status', 'Aksi'];
  ok('13 kolom sesuai urutan IMP-04', JSON.stringify(heads) === JSON.stringify(want), heads);
  ok('Kolom Nilai tidak ada untuk ASSET', !heads.includes('Nilai'));
  ok('Tab Semua / Tugas Saya / Approval', JSON.stringify(await S(() => [...document.querySelectorAll('#nv2-list .tab')].map((t) => t.dataset.v))) === '["ALL","TASK","APPR"]');
  /* NV-56 (NV56-001 D22): Pending Disposal lama menjadi dokumen DSP migrasi → 1 tugas Asset PIC; tanggal pengusulan tidak tercatat (—, tidak direkayasa) */
  ok('Seed: Semua 2 · Tugas 1 (disposal migrasi NV-56) · Approval 1', (await tabCount('ALL')) === 2 && (await tabCount('TASK')) === 1 && (await tabCount('APPR')) === 1);
  const legRow = await S(() => { const tr = [...document.querySelectorAll('#nv2-list tr.nv2-row')].find((x) => /^DSP/.test(x.dataset.ref || '')); return tr ? [...tr.children].map((td) => td.innerText.replace(/\s+/g, ' ').trim()) : null; });
  ok('NV-56: tugas Verifikasi Fisik Disposal, Request Date — (tidak tercatat)', legRow && legRow[3] === 'Verifikasi Fisik Disposal' && legRow[1] === '—', legRow);
  ok('Tidak ada tab History', !(await S(() => [...document.querySelectorAll('#nv2-list .tab')].some((t) => /histor/i.test(t.innerText)))));
  ok('Approval memakai tombol Review', (await S(() => document.querySelector('#nv2-list tr.nv2-row .nv2-open').innerText)) === 'Review');
  ok('Tidak ada approve/reject inline', !(await p.$('#nv2-list [data-a="approveMrf"], #nv2-list [data-a="rejectMrf"], #nv2-list [data-a="approvePo"], #nv2-list [data-a="mtOk"]')));
  ok('9 input filter + search + reset', (await S(() => document.querySelectorAll('#nv2-filter .nv2-fgrid .field').length)) === 9 && (await p.$('#nv2-q')) && (await p.$('#nv2-reset')));
  ok('Default All Dates', (await S(() => document.querySelector('#nv2-from').value + document.querySelector('#nv2-to').value)) === '' && /All Dates/.test(await S(() => document.querySelector('#nv2-date-hint').innerText)));
  ok('Link histori ke NV-03', (await S(() => document.querySelector('#nv2-history').dataset.nav)) === '3');
  await shot('01-nv02-seed');

  console.log('NV-01 ⇄ NV-02 rekonsiliasi');
  await go(1);
  const c1 = await S(() => ({ t: +document.querySelector('.nv1-card.c-task .nv1-num').innerText, a: +document.querySelector('.nv1-card.c-appr .nv1-num').innerText }));
  await p.click('.nv1-card.c-appr'); await wait(300);
  ok('Kartu Menunggu Persetujuan → tab Approval', (await curTab()) === 'APPR');
  ok('Angka Approval = kartu NV-01', (await tabCount('APPR')) === c1.a, c1);
  await go(1); await p.click('.nv1-card.c-task'); await wait(300);
  ok('Kartu Tugas Saya → tab Tugas Saya', (await curTab()) === 'TASK');
  ok('Angka Tugas Saya = kartu NV-01', (await tabCount('TASK')) === c1.t, c1);

  console.log('Data tugas (dibuat lewat operasi yang ada)');
  /* dokumen disposal migrasi dibatalkan agar hitungan tugas maintenance di bawah tetap sama seperti sebelum NV-56 */
  const legId = await S(() => (HAWK.store.state.disposals.find((d) => d.legacy) || {}).id);
  ok('Dokumen disposal migrasi dapat dibatalkan Asset PIC (aset kembali Active)', !(await exec('dsp.cancel', { id: legId, reason: 'Uji NV-02: fokus tugas maintenance' }, 'U-AST')).err);
  const m1 = await exec('mt.create', { asset: 'AST-SHN-0002', issue: 'Heater sauna mati total', priority: 'LOW', kind: 'DAMAGE' }, 'U-SPV2');
  const m2 = await exec('mt.create', { area: 'Ruang Treatment 2 — wastafel', branch: 'BR-TRK', issue: 'Wastafel mampet', priority: 'MEDIUM', kind: 'FACILITY' }, 'U-SPV3');
  /* NV-55 (NV55-001 D5): Asset PIC hanya membuat request rutin dari jadwal */
  let msE = await S(() => (HAWK.store.state.mschedules.find((x) => x.asset === 'AST-ESS-0001' && x.status === 'ACTIVE') || {}).id);
  if (!msE) msE = (await exec('ms.create', { asset: 'AST-ESS-0001', activity: 'Servis nozzle', freq: 3, unit: 'MONTHS', method: 'FIXED', anchor: '2026-11-08' }, 'U-AST')).id;
  const m3 = await exec('mt.create', { asset: 'AST-ESS-0001', issue: 'Nozzle bocor', priority: 'HIGH', kind: 'ROUTINE', schedule: msE }, 'U-AST');
  const m4 = await exec('mt.create', { asset: 'AST-TRK-0001', issue: 'Pintu mesin cuci macet', priority: 'HIGH', kind: 'DAMAGE' }, 'U-SPV3');
  /* NV-55 (D6/D8/D4): review Asset PIC → approval biaya Accounting → WO → vendor oleh Purchasing → mulai */
  await exec('mt.review', { id: m1.id, decision: 'ACCEPT', costReq: 'NO_COST', note: 'Teknisi internal, tanpa suku cadang' }, 'U-AST');
  await exec('mt.review', { id: m3.id, decision: 'ACCEPT', costReq: 'REQUIRED', estimate: 300000, note: 'Ganti nozzle' }, 'U-AST');
  await exec('mt.approveCost', { id: m3.id, decision: 'APPROVE' }, 'U-FIN');
  const w = await exec('wo.create', { mt: m3.id }, 'U-AST');
  await exec('wo.assign', { id: w.id, vendor: 'INTERNAL', name: 'Teknisi internal' }, 'U-PUR');
  await exec('wo.start', { id: w.id }, 'U-AST');
  const part = await exec('wo.requestPart', { id: w.id, item: await S(() => HAWK.store.state.items.find((i) => i.cat === 'Suku Cadang').id), qty: 1 }, 'U-AST');
  await S((id) => { const m = HAWK.store.state.mrfs.find((x) => x.id === id); m.status = 'REVISION'; HAWK.store.save(); }, part.mrf.id);
  ok('Setup tugas berhasil', m1.id && m2.id && m3.id && m4.id && w.id && part.mrf, [m1, m2, m3, m4, w].map((x) => x.id || x.err));
  await go(2, '?r=t1');
  const all = await tabCount('ALL'), ap = await tabCount('APPR'), tk = await tabCount('TASK');
  ok('Semua = Approval + Tugas Saya', all === ap + tk, { all, ap, tk });
  ok('Approval = MT SUBMITTED (seed + m2 + m4 = 3)', ap === 3, ap);
  ok('Tugas Saya = MT approved + WO + MRF revisi = 3', tk === 3, tk);
  const r0 = await refs();
  ok('Tanpa duplikat referensi', new Set(r0).size === r0.length, r0);
  ok('Pagination info tampil', /Menampilkan 1–6 dari 6/.test(await S(() => document.querySelector('#nv2-count').innerText)));
  await shot('02-nv02-semua');
  const rowOf = (ref) => S((ref) => { const tr = document.querySelector(`#nv2-list tr[data-ref="${ref}"]`); return tr ? [...tr.children].map((td) => td.innerText.replace(/\s+/g, ' ').trim()) : null; }, ref);
  const rWo = await rowOf(w.id);
  ok('WO menunggu suku cadang: Kategori Aset · Input Hasil Maintenance', rWo && rWo[2] === 'Aset' && rWo[3] === 'Input Hasil Maintenance', rWo);
  ok('WO: Requested By = pelapor MT asal (Diana)', rWo && rWo[8] === 'Diana', rWo);
  ok('WO: prioritas ikut MT (HIGH → High)', rWo && rWo[10] === 'High', rWo);
  ok('WO: BU Essence, Outlet —', rWo && /Essence/.test(rWo[5]) && rWo[6] === '—', rWo);
  const rMrf = await rowOf(part.mrf.id);
  ok('MRF revisi: Kategori Produk · Revisi MRF', rMrf && rMrf[2] === 'Produk' && rMrf[3] === 'Revisi MRF', rMrf);
  ok('MRF tanpa prioritas → "—" (tidak dianggap Normal)', rMrf && rMrf[10] === '—', rMrf);
  const rLow = await rowOf(m1.id);
  ok('MT LOW (No Cost) → Normal · Buat Work Order', rLow && rLow[10] === 'Normal' && rLow[3] === 'Buat Work Order', rLow);
  ok('Semua tugas No Due Date (tanpa deadline otomatis)', await S(() => [...document.querySelectorAll('#nv2-list tr.nv2-row .nv2-due')].every((x) => x.dataset.d === 'NONE')));
  ok('Request Date terisi untuk semua baris', await S(() => [...document.querySelectorAll('#nv2-list tr.nv2-row')].every((tr) => tr.children[1].innerText.trim() !== '—')));

  console.log('Urutan default');
  const pr = await prios();
  const rk = (x) => (x === 'URGENT' ? 0 : x === 'HIGH' ? 3 : x === 'NORMAL' ? 4 : 5);
  ok('High › Normal › tanpa prioritas', pr.every((x, i) => i === 0 || rk(pr[i - 1]) <= rk(x)), pr);
  const seq = await S(() => [...document.querySelectorAll('#nv2-list tr.nv2-row')].map((tr) => [tr.querySelector('.nv2-prio').dataset.p, tr.dataset.date]));
  ok('Dalam level sama Request Date terlama dulu', seq.every((x, i) => i === 0 || seq[i - 1][0] !== x[0] || seq[i - 1][1] <= x[1]), seq);
  console.log('Filter');
  await p.click('#nv2-list .tab[data-v="APPR"]'); await wait(200);
  ok('Status (tab Approval) = Pending Review + Pending Cost Assessment', JSON.stringify(await opts('nv2-st')) === '["","SUBMITTED","ASSESSMENT"]', await opts('nv2-st'));
  await p.click('#nv2-list .tab[data-v="TASK"]'); await wait(200);
  ok('Status (tab Tugas Saya) sesuai (+ status NV-46 Inventory Accuracy + REGISTERED NV-56)', JSON.stringify(await opts('nv2-st')) === '["","APPROVED","NO_APPROVAL","ASSIGNED","IN_PROGRESS","PENDING_VERIFICATION","READY","COST_RETURNED","OPEN","WAITING_PARTS","REVISION","PLANNED","COUNTING","SUBMITTED","INVESTIGATION","ADJUSTMENT","RETURNED","RECEIVED","REGISTERED"]', await opts('nv2-st'));
  await setSel('nv2-st', 'WAITING_PARTS');
  ok('Filter Status WAITING_PARTS → WO saja', JSON.stringify(await refs()) === JSON.stringify([w.id]), await refs());
  await p.click('#nv2-list .tab[data-v="APPR"]'); await wait(200);
  ok('Pindah tab: status tidak kompatibel dibersihkan', (await S(() => document.querySelector('#nv2-st').value)) === '');
  await p.click('#nv2-list .tab[data-v="ALL"]'); await wait(200);
  await p.click('#nv2-reset'); await wait(200);
  ok('Jenis tanpa Kategori: 21 jenis (8 NV-55/MRF + 4 NV-46 + 4 NV-53 + 5 NV-56)', (await opts('nv2-job')).length === 22, await opts('nv2-job'));
  await setSel('nv2-cat', 'PRODUK');
  ok('Kategori Produk → Revisi MRF + jenis NV-46', JSON.stringify(await opts('nv2-job')) === '["","MRF_REVISION","OPNAME","DISC","ADJ_POST","ADJ_REV"]', await opts('nv2-job'));
  ok('Filter Kategori Produk → 1 baris', (await refs()).length === 1);
  await setSel('nv2-cat', 'ASET');
  ok('Kategori Aset → 7 jenis NV-55 + 4 jenis NV-53 + 5 jenis NV-56', JSON.stringify(await opts('nv2-job')) === '["","MT_APPROVAL","WO_CREATE","WO_START","WO_RESULT","WO_VERIFY","WO_COMPLETE","WO_COSTINFO","AOPNAME","AOP_REVIEW","AADJ_APPLY","ASSET_REV","CAP_READY","CAP_SUBMIT","CAP_REV","DSP_VERIFY","DSP_CONFIRM"]', await opts('nv2-job'));
  await setSel('nv2-job', 'WO_CREATE');
  ok('Jenis Buat Work Order → MT siap dibuatkan WO', JSON.stringify(await refs()) === JSON.stringify([m1.id]));
  await setSel('nv2-cat', 'PRODUK');
  ok('Ganti Kategori mereset Jenis', (await S(() => document.querySelector('#nv2-job').value)) === '');
  await p.click('#nv2-reset'); await wait(200);
  await setSel('nv2-bu', 'BU-ESS');
  ok('Filter BU Essence → WO + MRF Essence', (await refs()).every((r) => [w.id, part.mrf.id].includes(r)) && (await refs()).length >= 1, await refs());
  ok('Outlet mengikuti BU', (await opts('nv2-br')).every((o) => !o || o !== 'BR-TRK'));
  await setSel('nv2-bu', '');
  await setSel('nv2-br', 'BR-TRK');
  ok('Filter Outlet Triloka → 2 MT', JSON.stringify((await refs()).sort()) === JSON.stringify([m2.id, m4.id].sort()), await refs());
  await setSel('nv2-br', '');
  await setSel('nv2-pr', 'HIGH');
  ok('Priority High → hanya High', (await prios()).every((x) => x === 'HIGH') && (await prios()).length === 3, await prios());
  await setSel('nv2-pr', 'URGENT');
  ok('Priority Urgent → kosong + pesan filter', (await refs()).length === 0 && /Reset filter/.test(await S(() => document.querySelector('#nv2-list td.empty').innerText)));
  await setSel('nv2-pr', '');
  await setSel('nv2-due', 'OVERDUE');
  ok('Due Date Overdue → 0', (await refs()).length === 0);
  await setSel('nv2-due', 'NONE');
  ok('Due Date No Due Date → semua', (await refs()).length === 6);
  await setSel('nv2-due', '');
  await setInp('nv2-from', '2026-11-07');
  ok('Start Date menyaring Request Date', !(await refs()).includes('MT20261100001') && (await refs()).length === 5, await refs());
  await setInp('nv2-to', '2026-11-01');
  ok('Start > End → pesan validasi', await p.$('#nv2-date-err'));
  await setInp('nv2-to', ''); await setInp('nv2-from', '');
  await setInp('nv2-q', 'wastafel');
  ok('Search uraian', JSON.stringify(await refs()) === JSON.stringify([m2.id]));
  await setInp('nv2-q', 'Dewik');
  ok('Search Requested By', JSON.stringify((await refs()).sort()) === JSON.stringify([m2.id, m4.id].sort()), await refs());
  await setInp('nv2-q', m4.id);
  ok('Search referensi', JSON.stringify(await refs()) === JSON.stringify([m4.id]), await refs());
  await p.click('#nv2-reset'); await wait(200);
  ok('Reset mengembalikan semua', (await refs()).length === 6 && (await S(() => document.querySelector('#nv2-q').value)) === '');

  console.log('Navigasi & restore');
  await p.click('#nv2-list .tab[data-v="APPR"]'); await wait(200);
  await setSel('nv2-br', 'BR-TRK');
  await setInp('nv2-q', 'wastafel');
  await p.click(`#nv2-list tr[data-ref="${m2.id}"] .nv2-open`); await wait(350);
  ok('Review → NV-55 tab Request dengan ?id', /#\/nv\/55\?.*id=MT/.test(await S(() => location.hash)) && (await S(() => document.querySelector('.nv55-tabs .tab.on').dataset.v)) === 'REQ');
  ok('MT area fasilitas tampil & tersorot di NV-55', await p.$(`#view tr.nv55-hl[data-mt="${m2.id}"]`));
  ok('Kolom Aset menampilkan area fasilitas', /Area fasilitas/.test(await S((id) => document.querySelector(`#view tr[data-mt="${id}"]`).innerText, m2.id)));
  await shot('03-nv55-review-facility');
  await p.click('#nv55-back'); await wait(300);
  ok('Kembali: tab Approval dipulihkan', (await curTab()) === 'APPR');
  ok('Kembali: filter Outlet & search dipulihkan', (await S(() => document.querySelector('#nv2-br').value + '|' + document.querySelector('#nv2-q').value)) === 'BR-TRK|wastafel');
  await p.click('#nv2-reset'); await wait(200);
  await p.click('#nv2-list .tab[data-v="TASK"]'); await wait(200);
  await p.click(`#nv2-list tr[data-ref="${w.id}"] .nv2-open`); await wait(350);
  ok('Buka WO → tab Work Order + baris WO tersorot', (await S(() => document.querySelector('.nv55-tabs .tab.on').dataset.v)) === 'WO' && await p.$(`#view tr.nv55-hl[data-wo="${w.id}"]`));
  await shot('04-nv55-wo');
  await go(2);
  await p.click(`#nv2-list tr[data-ref="${part.mrf.id}"] .nv2-open`); await wait(350);
  ok('Buka MRF revisi → NV-27 dengan id', /#\/nv\/27\?id=PR/.test(await S(() => location.hash)) && (await S((id) => document.querySelector('#view').innerText.includes(id), part.mrf.id)));
  await go(55, '?id=MT20999999999');
  ok('NV-55 id tidak dikenal → pesan, bukan halaman kosong', await p.$('#nv55-miss'));
  await go(2);

  console.log('Pagination');
  for (let i = 0; i < 8; i++) await exec('mt.create', { asset: 'AST-SHN-0002', issue: 'Cek rutin ' + i, priority: 'MEDIUM' }, 'U-SPV2');
  await go(2, '?r=t2');
  ok('14 tugas → 10 per halaman', (await refs()).length === 10 && /1 \/ 2/.test(await S(() => document.querySelector('#nv2-page').innerText)));
  await p.click('#nv2-pager [data-a="pg"][data-v="2"]'); await wait(200);
  ok('Halaman 2 berisi 4, nomor lanjut 11', (await refs()).length === 4 && (await S(() => document.querySelector('#nv2-list tr.nv2-row td').innerText)) === '11');
  await setSel('nv2-ps', '25');
  ok('25 baris → satu halaman', (await refs()).length === 14);
  await setSel('nv2-ps', '10');
  await shot('05-nv02-pagination');

  console.log('NV-01 Pending Maintenance ikut MT area = NV-55');
  await go(1, '');
  const pm = await S(() => +document.querySelector('.nv1-card.c-mt .nv1-num').innerText);
  await p.click('.nv1-card.c-mt'); await wait(300);
  const n55 = await S(() => { const m = /dari (\d+)/.exec((document.getElementById('nv55-count') || {}).innerText || ''); return m ? +m[1] : 0; }); // NV-55 berhalaman: total dari info pagination
  ok('Kartu Pending Maintenance = baris NV-55 (termasuk area)', pm === n55, { pm, n55 });

  console.log('Role lain tidak berubah');
  await as('U-SPV');
  await go(2);
  const sh = await S(() => [...document.querySelectorAll('#view table thead th')].filter((t) => !t.closest('.dv')).map((t) => t.innerText.trim()));
  ok('Supervisor: tampilan lama (kolom Nilai, tanpa .nv2)', sh.includes('Nilai') && !(await p.$('.nv2')), sh);
  await as('U-FIN'); await go(2);
  ok('Finance: tampilan lama', !(await p.$('.nv2')));
  await as('U-AST');

  console.log('Error state & responsive');
  await S(() => { window.__r = HAWK.nv02Asset.rows; HAWK.vh.__t = HAWK.vh.tasksScoped; HAWK.vh.tasksScoped = () => { throw new Error('simulasi'); }; });
  await go(2);
  ok('Error state tampil (bukan 0)', await p.$('#nv2-error'));
  await S(() => { HAWK.vh.tasksScoped = HAWK.vh.__t; });
  await S(() => { HAWK.setScope('BU-OFC', 'ALL'); }); await go(2, '?r=t3');
  ok('Scope tanpa tugas → empty state', /Inbox kosong|Tidak ada/.test(await S(() => (document.querySelector('#nv2-list td.empty') || {}).innerText || '')), await S(() => [document.querySelector('#view').innerText.slice(0, 300), location.hash]));
  await S(() => HAWK.setScope('ALL', 'ALL'));
  for (const [wd, ht, nm] of [[390, 844, 'mobile'], [820, 1180, 'tablet']]) {
    await p.setViewportSize({ width: wd, height: ht });
    await go(2);
    ok(`${nm}: tanpa overflow horizontal halaman`, !(await S(() => document.documentElement.scrollWidth > innerWidth + 1)));
    await shot('06-nv02-' + nm);
  }
  ok('Tanpa error JS', errs.length === 0, errs);
  await b.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
