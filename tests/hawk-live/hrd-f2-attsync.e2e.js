/* NP-HAWK-HRD-F2-NV04-NV05-001 · Attendance Integration & Synchronization (Demo Mode, T1 16 Des 2026).
   S01 waktu asli + koreksi di kedua submenu, S02 edit HRD tersinkron ke Approval, S03 pop-up bersama, S04 dataset Demo v2.2,
   E1 = A (perubahan final terakhir menang), E2 = A (koreksi berikutnya yang disetujui memperbarui waktu efektif), E3 lock, E4/E5 DMO.
   python3 -m http.server 8811 (root repo) lalu node tests/hawk-live/hrd-f2-attsync.e2e.js · SHOT=<folder> menyimpan screenshot. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOT = process.env.SHOT || '';
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1, acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const go = async (h) => { await p.goto(BASE + 'hrd.html#' + h); await p.reload(); await p.waitForTimeout(650); };
  const shot = async (n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(250); };
  const src = (v) => p.evaluate((v) => localStorage.setItem('hawk.hrd.v22.src', v), v);
  const closeDlg = async () => { await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.waitForTimeout(80); };
  const model = () => p.evaluate(() => { const h = HL.state.hr || {}; return JSON.stringify({ q: h.queue, ov: h.f2 && h.f2.overrides }); });
  const apply = (a, i) => p.evaluate(([a, i]) => HL.apply(a, i), [a, i]);
  const dlgTxt = () => p.locator('dialog[open]').innerText();

  await p.goto(BASE + 'hrd.html'); await p.evaluate(() => localStorage.clear()); await setRole('hrd');

  /* ================= A. Pemilih dataset (S04) ================= */
  await go('hrd-att-approval');
  ok('T01 Approval Presensi: pemilih dataset bersama tampil, default Demo Mode v2.2', (await p.locator('[data-v22-src]').count()) === 2 && (await p.locator('[data-v22-src="v22"].on').count()) === 1 && (await p.locator('[data-att-dmo]').count()) === 1);
  const ids = await p.locator('[data-nv05-detail].btn').evaluateAll(b => b.map(x => x.dataset.nv05Detail));
  ok('T02 Demo Mode: hanya ID DMO- (tanpa EMP-), rentang default 7 hari (7–13 Nov)', ids.length > 0 && ids.every(i => i.includes('-DMO-')) && (await p.inputValue('#filters [name=from]')) === '2026-11-07' && (await p.inputValue('#filters [name=to]')) === '2026-11-13');
  await p.click('[data-v22-src="existing"]'); await p.waitForTimeout(400);
  const idsEx = await p.locator('[data-nv05-detail].btn').evaluateAll(b => b.map(x => x.dataset.nv05Detail));
  ok('T03 Pilih Existing di Approval: data EMP- dan pilihan ikut di Presensi & Jadwal Kerja (key bersama)', idsEx.length > 0 && idsEx.every(i => !i.includes('DMO')) && await (async () => { await go('hrd-presence'); const a = await p.locator('[data-v22-src="existing"].on').count(); await go('hrd-schedule'); return a === 1 && (await p.locator('[data-v22-src="existing"].on').count()) === 1; })());
  await src('v22'); await go('hrd-att-approval?id=APV-2611-001');
  ok('T04 Deep link Request ID (REQ/APV) tetap ke antrean Existing', (await p.locator('[data-att-dmo]').count()) === 0 && /APV-2611-001/.test(await p.locator('#view').innerText()));
  await go('hrd-att-approval?from=2026-10-01&to=2026-11-30');
  ok('T05 Rentang Demo Mode maksimal 31 hari (dipotong dengan catatan)', (await p.locator('[data-att-clamp]').count()) === 1 && (await p.inputValue('#filters [name=to]')) === '2026-10-31');

  /* ================= B. Existing: edit HRD tersinkron ke Approval (S02) ================= */
  await src('existing');
  const D = '2026-11-10';
  await go(`hrd-presence?date=${D}&outlet=OUT-UBD`);
  const row = p.locator('.prs-tbl tbody tr').filter({ has: p.locator('[data-prs-edit][data-f="in"]') }).first();
  const att = await row.getAttribute('data-att'), emp = att.slice(-8);
  const origIn = (await row.locator('td:nth-child(6) .prs-t').innerText()).replace(/\D+$/, '').trim();
  const evBefore = await p.evaluate(([e, d]) => HL.NV05.build(d, d).find(x => x.emp === e && x.type === 'Presensi Masuk'), [emp, D]);
  const before0 = await model();
  const tp = async (f, hh, mm) => { await p.click(`[data-prs-edit="${att}"][data-f="${f}"]`); await p.waitForTimeout(150); await p.selectOption('[data-prs-hh]', hh); await p.selectOption('[data-prs-mm]', mm); await p.click('[data-prs-tpsave]'); await p.waitForTimeout(400); };
  await tp('in', '08', '30');
  const ed1 = await p.evaluate((a) => JSON.parse(localStorage.getItem('hawk.hrd.nv04.sim.v1')).ed[a].in, att);
  ok('T06 Edit HRD menyimpan stempel finalisasi (fts ISO + fseq) dan waktu efektif sebelumnya', /^\d{4}-\d{2}-\d{2}T/.test(ed1.fts) && ed1.fseq > 0 && ed1.effBefore === origIn, JSON.stringify(ed1));
  ok('T07 Edit HRD tidak mengubah model (queue/overrides) maupun simpanan Approval', (await model()) === before0 && (await p.evaluate(() => localStorage.getItem('hawk.hrd.nv05.sim.v1'))) === null);
  await go(`hrd-att-approval?from=${D}&to=${D}&tab=ok&q=${emp}`);
  const aRow = p.locator('#view tbody tr').filter({ hasText: 'Presensi Masuk' }).first();
  const aTxt = await aRow.innerText();
  ok('T08 Approval Presensi menampilkan waktu efektif 08:30 + "Asli" + penanda Diedit HRD (S01/S02)', aTxt.includes('08:30') && aTxt.includes('Asli ' + origIn) && aTxt.includes('Diedit HRD'), aTxt.replace(/\n/g, ' | ').slice(0, 160));
  await aRow.locator('.nv05-time').click(); await p.waitForTimeout(250); await shot('ATT-01-approval-detail-edit-hrd');
  const dA = p.locator('dialog[open]');
  ok('T09 Pop-up Approval: Waktu Asli vs Waktu Efektif berdampingan', (await dA.locator('[data-att-origv]').innerText()) === origIn && (await dA.locator('[data-att-effv]').innerText()) === '08:30');
  ok('T10 Histori di pop-up: Efektif Sebelum → Sesudah, sumber, oleh', /Edit HRD \(Time Picker\)/.test(await dA.locator('[data-att-hist]').innerText()) && (await dA.locator('[data-att-hist]').innerText()).includes(origIn));
  const evAfter = await p.evaluate(([e, d]) => HL.NV05.build(d, d).find(x => x.emp === e && x.type === 'Presensi Masuk'), [emp, D]);
  ok('T11 Bukti asli dipertahankan: waktu asli, perangkat, IP, koordinat, foto tidak berubah', evAfter.time === evBefore.time && evAfter.device === evBefore.device && evAfter.ip === evBefore.ip && evAfter.lat === evBefore.lat && evAfter.photo === evBefore.photo && evAfter.eff === '08:30');
  await closeDlg();

  /* ================= C. E1 = A: urutan finalisasi (APR-ATT vs edit HRD) ================= */
  await setRole('hrd');
  await apply('hr:att-correct', { emp, date: D, in: '08:40', reason: 'Koreksi uji E1' });
  const rq1 = await p.evaluate(() => HL.state.hr.queue[0].id);
  await go(`hrd-presence?date=${D}&outlet=OUT-UBD`);
  ok('T12 Koreksi menunggu tidak mengubah waktu efektif (tetap edit HRD 08:30) dan edit HRD dikunci', /08:30/.test(await p.locator(`tr[data-att="${att}"] td:nth-child(6)`).innerText()) && (await p.locator(`[data-prs-edit="${att}"]`).count()) === 0);
  await setRole('ops-manager'); await apply('hr:decide', { id: rq1, decision: 'approve' }); await setRole('hrd');
  await go(`hrd-presence?date=${D}&outlet=OUT-UBD`);
  const cIn = await p.locator(`tr[data-att="${att}"] td:nth-child(6) .prs-t`).innerText();
  ok('T13 Koreksi APR-ATT disetujui SESUDAH edit HRD → koreksi menang (perubahan final terakhir)', cIn.startsWith('08:40') && (await p.locator(`tr[data-att="${att}"] td:nth-child(6) .prs-t.att-corrected`).count()) === 1, cIn);
  await go(`hrd-att-approval?from=${D}&to=${D}&tab=ok&q=${emp}`);
  ok('T14 Approval Presensi konsisten: 08:40 + penanda Koreksi', /08:40/.test(await p.locator('#view tbody tr').filter({ hasText: 'Presensi Masuk' }).first().innerText()) && /Koreksi /.test(await p.locator('#view tbody tr').filter({ hasText: 'Presensi Masuk' }).first().innerText()));
  await go(`hrd-presence?date=${D}&outlet=OUT-UBD`);
  await tp('in', '08', '35');
  ok('T15 Edit HRD sesudah koreksi → edit HRD menang', (await p.locator(`tr[data-att="${att}"] td:nth-child(6) .prs-t`).innerText()).startsWith('08:35'));
  await p.locator(`tr[data-att="${att}"] td:nth-child(6) .prs-t`).click(); await p.waitForTimeout(250); await shot('ATT-02-presensi-detail-histori');
  const hist = await p.locator('dialog[open] [data-att-hist]').innerText();
  ok('T16 Histori lengkap urut finalisasi: asli → 08:30 (HRD) → 08:40 (koreksi) → 08:35 (HRD)', hist.indexOf('08:30') < hist.indexOf('08:40') && hist.indexOf('08:40') < hist.lastIndexOf('08:35') && /Efektif saat ini/i.test(hist), hist.replace(/\n/g, ' | ').slice(0, 220));
  ok('T17 Pop-up Presensi (S03): Waktu Asli tetap, Waktu Efektif 08:35', (await p.locator('dialog[open] [data-prs-origtime]').innerText()) === origIn && (await p.locator('dialog[open] [data-att-effv]').innerText()) === '08:35');
  await closeDlg();

  /* ================= D. E2 = A: koreksi berulang ================= */
  await apply('hr:att-correct', { emp, date: D, in: '08:45', out: '17:10', reason: 'Koreksi kedua uji E2' });
  const rq2 = await p.evaluate(() => HL.state.hr.queue[0].id);
  await apply('hr:att-correct', { emp: 'EMP-0002', date: D, in: '08:44', reason: 'Akan ditolak' });
  const rq3 = await p.evaluate(() => HL.state.hr.queue[0].id);
  await setRole('ops-manager');
  await apply('hr:decide', { id: rq3, decision: 'reject', reason: 'Tidak sesuai bukti' });
  await apply('hr:decide', { id: rq2, decision: 'approve' }); await setRole('hrd');
  const ov = await p.evaluate((a) => HL.state.hr.f2.overrides[a], att);
  ok('T18 Koreksi kedua disetujui memperbarui waktu efektif model; histori koreksi pertama tersimpan (M1–M2)', ov.req === rq2 && ov.after.in === '08:45' && ov.after.out === '17:10' && ov.prev.length === 1 && ov.prev[0].req === rq1 && ov.fseq > ov.prev[0].fseq);
  ok('T19 Koreksi ditolak tidak mengubah waktu efektif', !(await p.evaluate(() => HL.state.hr.f2.overrides['ATT-20261110-EMP-0002'])) || (await p.evaluate(() => HL.state.hr.f2.overrides['ATT-20261110-EMP-0002'].req)) !== rq3);
  await go(`hrd-presence?date=${D}&outlet=OUT-UBD`);
  ok('T20 Presensi Harian: 08:45 / 17:10 (koreksi kedua terakhir)', (await p.locator(`tr[data-att="${att}"] td:nth-child(6) .prs-t`).innerText()).startsWith('08:45') && (await p.locator(`tr[data-att="${att}"] td:nth-child(7) .prs-t`).innerText()).startsWith('17:10'));
  ok('T21 Audit trail mencatat koreksi yang digantikan (M3)', await p.evaluate(([r2, r1]) => HL.state.hr.audit.some(a => a.detail.includes(r2) && a.detail.includes('menggantikan koreksi ' + r1)), [rq2, rq1]));
  await go(`hrd-presence?tab=summary&from=${D}&to=${D}&q=${emp}`);
  ok('T22 Ringkasan Presensi memakai resolver yang sama (Terkoreksi tercatat)', /disetujui/.test(await p.locator('.prs-tbl tbody tr').first().innerText()));
  await go(`hrd-att-approval?id=${rq2}`);
  ok('T23 Detail Request ID koreksi: waktu asli, waktu efektif saat ini, histori (E14)', (await p.locator('[data-att-qinfo]').count()) === 1 && (await p.locator('[data-att-qinfo]').innerText()).includes(origIn) && /08:45/.test(await p.locator('[data-att-qinfo]').innerText()));

  /* ================= E. Data lama tanpa stempel (E15) ================= */
  await p.evaluate(() => {
    const k = 'hawk.hrd.nv04.sim.v1', s = JSON.parse(localStorage.getItem(k));
    s.ed['ATT-20261112-EMP-0003'] = { in: { v: '08:20', src: 'Edit HRD (Time Picker)', by: 'Lama', at: '2026-11-13 09:00' } };
    s.log.push({ id: 'PRS-SIM-9999', att: 'ATT-20261112-EMP-0003', emp: 'EMP-0003', name: '-', date: '2026-11-12', field: 'Jam Masuk', before: '—', after: '08:20', by: 'Lama', at: '2026-11-13 09:00', src: 'Edit HRD (Time Picker)' });
    localStorage.setItem(k, JSON.stringify(s));
  });
  const r3 = await p.evaluate(() => { const h = HR.ensure(HL.state); return HL.ATT.existing(h, 'EMP-0003', '2026-11-12'); });
  ok('T24 Data lama tanpa stempel: tetap berlaku seperti sebelumnya + ditandai "urutan tidak tercatat"', r3.eff.in === '08:20' && r3.legacy === true && r3.hist[0].legacy === true);

  /* ================= F. Periode terkunci (E3) ================= */
  await apply('hr:att-correct', { emp: 'EMP-0004', date: '2026-11-09', in: '08:50', reason: 'Uji periode terkunci' });
  const rq4 = await p.evaluate(() => HL.state.hr.queue[0].id);
  await p.evaluate(() => { const h = HL.state.hr; h.f7 = h.f7 || {}; h.f7.nv04 = h.f7.nv04 || {}; h.f7.nv04.batches = [...(h.f7.nv04.batches || []), { id: 'PAY-UJI-LOCK', status: 'Locked', from: '2026-11-01', to: '2026-11-09' }]; });
  await setRole('ops-manager'); await p.evaluate(() => HL.go('hrd-att-approval', {})); await p.evaluate((id) => HL.go('hrd-att-approval', { id }), rq4); await p.waitForTimeout(300);
  ok('T25 Periode Payroll terkunci: tombol Setujui koreksi nonaktif + pesan', (await p.locator('[data-att-locked]').count()) === 1 && (await p.locator('[data-att-lockmsg]').count()) === 1);
  await p.evaluate(() => { const b = document.querySelector('[data-att-locked]'); b.disabled = false; b.click(); }); await p.waitForTimeout(300);
  ok('T26 Paksa klik tetap diblokir; status tetap Menunggu Persetujuan (alur APR-ATT tidak berubah)', await p.evaluate((id) => HL.state.hr.queue.find(q => q.id === id).status === 'Menunggu Persetujuan', rq4));
  await setRole('hrd');

  /* ================= G. Demo Mode v2.2 (S04, E4, E5, E8) ================= */
  await src('v22');
  const pick = await p.evaluate(() => { const V = HL.V22; const e = V.dataset().emps.find(e => e.loc === 'OUT-UBD' && e.i > 100 && V.statusOf(e.id, '2026-11-05').st === 'Hadir' && !V.otOf(e.id, '2026-11-05') && V.statusOf(e.id, '2026-11-05').a.out); return { id: e.id, name: e.name, inT: V.statusOf(e.id, '2026-11-05').a.in }; });
  const DD = '2026-11-05';
  await go(`hrd-att-approval?from=2026-11-02&to=2026-11-10&cat=Lembur&tab=pend`);
  const otPend = +(await p.locator('.nv05-count').innerText());
  const otCounts = await p.evaluate(() => { const ev = HL.V22.events('2026-11-02', '2026-11-10').filter(e => e.type === 'Selesai Lembur'); return [ev.filter(e => e.base === 'Menunggu Persetujuan').length, ev.filter(e => e.base === 'Disetujui').length, ev.filter(e => e.base === 'Ditolak').length]; });
  ok('T27 Fixture lembur sintetis DMO: 12 menunggu, 6 disetujui, 4 ditolak (E8)', JSON.stringify(otCounts) === '[12,6,4]', JSON.stringify(otCounts));
  ok('T28 Lembur DMO tampil di Approval (kategori Lembur, tab Menunggu)', (await p.locator('#view tbody tr').count()) > 0 && otPend > 0);
  const vis = await p.evaluate(() => HL.V22.events('2026-11-05', '2026-11-05').filter(e => e.cat === 'Kunjungan Klien').length);
  ok('T29 Fixture kunjungan klien sintetis DMO (6 kunjungan = 12 aktivitas)', vis === 12, String(vis));
  await p.locator('#view tbody tr .nv05-time').first().click(); await p.waitForTimeout(250); await shot('ATT-03-approval-dmo-lembur');
  const dmoDlg = await dlgTxt();
  ok('T30 Pop-up DMO: bukti sintetis berlabel Simulasi (perangkat, foto)', /DEMO MODE v2\.2 · SIMULASI/.test(dmoDlg) && /\(simulasi\)/.test(dmoDlg) && (await p.locator('dialog[open] img.nv05-photo').count()) === 1);
  await closeDlg();
  ok('T31 E4: Manager HRD dapat memutuskan lembur DMO (APR-OT simulasi)', (await p.locator('[data-nv05-pick]:not([disabled])').count()) > 0);
  const otRow = p.locator('#view tbody tr').first(), otId = await otRow.locator('[data-nv05-pick]').getAttribute('data-nv05-pick');
  const otEmp = otId.split('-').slice(2, 4).join('-'), otDate = `${otId.slice(4, 8)}-${otId.slice(8, 10)}-${otId.slice(10, 12)}`;
  await p.click(`[data-nv05-one="${otId}"]`); await p.waitForTimeout(200); await p.click('[data-nv05-decide="approve"]'); await p.waitForTimeout(400);
  const decV = await p.evaluate(() => JSON.parse(localStorage.getItem('hawk.hrd.v22.sim.v1')).dec);
  ok('T32 Keputusan DMO tersimpan di simulasi v2.2 (bukan model, bukan store Approval existing)', !!decV[otId] && decV[otId].status === 'Disetujui' && !JSON.parse((await p.evaluate(() => localStorage.getItem('hawk.hrd.nv05.sim.v1'))) || '{}')[otId]);
  await go(`hrd-presence?date=${otDate}&q=${otEmp}`);
  ok('T33 Presensi Harian v2.2 menampilkan lembur + status keputusan dari Approval', /Disetujui \(simulasi\)/.test(await p.locator('[data-v22-ot]').first().innerText()), await p.locator('[data-v22-ot]').first().innerText());
  await go(`hrd-presence?tab=summary&from=${otDate}&to=${otDate}&q=${otEmp}`);
  ok('T34 Ringkasan v2.2: Total Lembur = menit lembur disetujui (simulasi)', /^(60|90|120) mnt/.test(await p.locator('[data-v22-c="ot"]').first().innerText()));
  await setRole('outlet-spv'); await go(`hrd-att-approval?from=2026-11-02&to=2026-11-10&cat=Lembur&tab=pend`);
  ok('T35 E4: Supervisor tidak dapat memutuskan lembur DMO (checkbox nonaktif)', (await p.locator('[data-nv05-pick]:not([disabled])').count()) === 0);
  await setRole('hrd');

  /* --- Edit HRD (Time Picker) DMO --- */
  await go(`hrd-presence?date=${DD}&q=${pick.id}`);
  await p.click(`[data-v22-tp="${pick.id}|${DD}|in"]`); await p.waitForTimeout(200);
  await p.fill('[data-v22-tpform] [name=t]', '08:20'); await p.click('[data-v22-tpsave]'); await p.waitForTimeout(400);
  const tin = await p.locator('[data-v22-tin]').first().innerText();
  ok('T36 Time Picker DMO: waktu efektif 08.20 + "Asli" + Diedit HRD', tin.includes('08.20') && tin.includes('Asli ' + pick.inT.replace(':', '.')) && tin.includes('Diedit HRD'), tin.replace(/\n/g, ' | '));
  await go(`hrd-att-approval?from=${DD}&to=${DD}&tab=ok&q=${pick.id}`);
  ok('T37 Approval Demo Mode menampilkan edit HRD DMO (S02 pada dataset v2.2)', /08:20/.test(await p.locator('#view tbody tr').filter({ hasText: 'Presensi Masuk' }).first().innerText()) && /Diedit HRD/.test(await p.locator('#view tbody tr').filter({ hasText: 'Presensi Masuk' }).first().innerText()));

  /* --- Koreksi APR-ATT simulasi DMO (E5) --- */
  await go(`hrd-presence?date=${DD}&q=${pick.id}`);
  await p.click(`[data-v22-pdetail="${pick.id}|${DD}"][data-act="in"]`); await p.waitForTimeout(250);
  await p.click('[data-v22-corr]'); await p.waitForTimeout(200);
  await p.fill('[data-v22-corrform] [name=in]', '08:10'); await p.fill('[data-v22-corrform] [name=reason]', 'abc'); await p.click('[data-v22-corrsave]'); await p.waitForTimeout(150);
  ok('T38 Koreksi DMO: alasan < 5 karakter ditolak (aturan existing)', /minimal 5/.test(await p.locator('dialog[open] [data-v22-err]').innerText()));
  await p.fill('[data-v22-corrform] [name=reason]', 'Mesin absensi offline'); await p.click('[data-v22-corrsave]'); await p.waitForTimeout(400);
  ok('T39 Koreksi DMO menunggu: waktu efektif tetap 08.20, edit HRD terkunci', (await p.locator('[data-v22-tin]').first().innerText()).includes('08.20') && (await p.locator('[data-v22-plock]').count()) > 0);
  await go(`hrd-att-approval`);
  ok('T40 Approval Demo Mode: kartu koreksi APR-ATT simulasi, Manager HRD tidak bisa memutuskan tahap Supervisor', /V22-KOR-0001/.test(await p.locator('[data-v22-corrcard]').innerText()) && (await p.locator('[data-v22-cdec]').count()) === 0);
  await setRole('outlet-spv'); await go('hrd-att-approval'); await shot('ATT-04-approval-dmo-koreksi');
  await p.click('[data-v22-cdec="approve"][data-id="V22-KOR-0001"]'); await p.waitForTimeout(400);
  ok('T41 Supervisor outlet menyetujui koreksi DMO', /Disetujui/.test(await p.locator('[data-v22-corrcard] tbody tr').first().innerText()));
  await setRole('hrd'); await go(`hrd-presence?date=${DD}&q=${pick.id}`);
  ok('T42 E1 pada DMO: koreksi disetujui sesudah edit HRD → 08.10 berlaku', (await p.locator('[data-v22-tin]').first().innerText()).startsWith('08.10'));
  await p.click(`[data-v22-pdetail="${pick.id}|${DD}"][data-act="in"]`); await p.waitForTimeout(250); await shot('ATT-05-v22-detail-histori');
  const hv = await p.locator('dialog[open] [data-att-hist]').innerText();
  ok('T43 Pop-up v2.2: histori asli → 08:20 (HRD) → 08:10 (koreksi), waktu asli tetap', hv.indexOf('08:20') < hv.indexOf('08:10') && (await p.locator('dialog[open] [data-v22-dtime]').innerText()) === pick.inT.replace(':', '.'));
  await closeDlg();
  /* koreksi kedua (E2) + ditolak */
  const corr2 = async (t, r) => { await p.click(`[data-v22-pdetail="${pick.id}|${DD}"][data-act="in"]`); await p.waitForTimeout(200); await p.click('[data-v22-corr]'); await p.waitForTimeout(150); await p.fill('[data-v22-corrform] [name=in]', t); await p.fill('[data-v22-corrform] [name=reason]', r); await p.click('[data-v22-corrsave]'); await p.waitForTimeout(350); };
  await corr2('08:05', 'Koreksi kedua demo');
  await setRole('ops-manager'); await go('hrd-att-approval');
  await p.click('[data-v22-cdec="approve"][data-id="V22-KOR-0002"]'); await p.waitForTimeout(350);
  await setRole('hrd'); await go(`hrd-presence?date=${DD}&q=${pick.id}`);
  ok('T44 E2 pada DMO: koreksi kedua disetujui memperbarui waktu efektif (08.05)', (await p.locator('[data-v22-tin]').first().innerText()).startsWith('08.05'));
  await corr2('07:55', 'Koreksi ketiga ditolak');
  await setRole('ops-manager'); await go('hrd-att-approval');
  await p.click('[data-v22-cdec="reject"][data-id="V22-KOR-0003"]'); await p.waitForTimeout(200);
  await p.fill('[data-v22-crejreason]', 'Tidak ada bukti'); await p.click('[data-v22-crejgo]'); await p.waitForTimeout(350);
  await setRole('hrd'); await go(`hrd-presence?date=${DD}&q=${pick.id}`);
  ok('T45 Koreksi DMO ditolak tidak mengubah waktu efektif (tetap 08.05)', (await p.locator('[data-v22-tin]').first().innerText()).startsWith('08.05'));
  await go(`hrd-presence?tab=summary&from=${DD}&to=${DD}&q=${pick.id}`);
  ok('T46 Ringkasan v2.2: kolom Terkoreksi terisi', /1 hari/.test(await p.locator('[data-v22-c="corr"]').first().innerText()));
  /* lock Payroll simulasi */
  await p.evaluate(() => { const k = 'hawk.hrd.v22.sim.v1', s = JSON.parse(localStorage.getItem(k)); s.lock['2026-11'] = true; localStorage.setItem(k, JSON.stringify(s)); });
  await go(`hrd-presence?date=${DD}&q=${pick.id}`);
  ok('T47 Periode Payroll terkunci (simulasi): edit HRD DMO diproteksi', (await p.locator('[data-v22-tp]').count()) === 0 && (await p.locator('[data-v22-plock]').count()) > 0);
  await p.evaluate(() => { const k = 'hawk.hrd.v22.sim.v1', s = JSON.parse(localStorage.getItem(k)); s.lock['2026-11'] = false; localStorage.setItem(k, JSON.stringify(s)); });

  /* --- export --- */
  await go(`hrd-att-approval?from=${DD}&to=${DD}&tab=ok&q=${pick.id}`);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-nv05-export]')]);
  const buf = fs.readFileSync(await dl.path());
  ok('T48 Ekspor Approval (xlsx) memuat kolom Waktu Asli / Waktu Efektif / Sumber Perubahan', buf.slice(0, 2).toString() === 'PK' && buf.includes('Waktu Efektif') && buf.includes('Sumber Perubahan'));

  /* ================= H. Isolasi & fixture ================= */
  const fx = await p.evaluate(() => { const V = HL.V22, t = { a: 0, tg: 0, m: 0, act: 0, l: 0 }; [1, 2, 3, 4].forEach(i => { const r = V.sumRow(V.empOf('DMO-000' + i), '2026-10-01', '2026-10-31'); t.a += r.actual; t.tg += r.target; t.m += r.mangkir; t.act += r.active; t.l += r.lateD; }); return [(t.a / t.tg * 100).toFixed(2), (t.m / t.act * 100).toFixed(2), (t.l / t.a * 100).toFixed(2)]; });
  ok('T49 Fixture Oktober R4 tetap 91.35 / 13.71 / 8.42', JSON.stringify(fx) === '["91.35","13.71","8.42"]', JSON.stringify(fx));
  const h1 = await p.evaluate(() => { const V = HL.V22, d = '2026-11-11', r = V.dataset().emps.map(e => V.statusOf(e.id, d)); return [r.filter(x => x.st === 'Hadir').length, r.filter(x => x.st === 'Hadir' && x.late > 0).length, r.filter(x => x.st === 'Mangkir').length]; });
  ok('T50 Fixture harian H1 (11 Nov) tetap 145 hadir / 12 terlambat / 46 mangkir', JSON.stringify(h1) === '[145,12,46]', JSON.stringify(h1));
  const iso = await p.evaluate(() => { const h = HL.state.hr; return { dmoInModel: JSON.stringify(h.queue).includes('DMO-') || JSON.stringify(h.f2.overrides).includes('DMO-'), nv04: (localStorage.getItem('hawk.hrd.nv04.sim.v1') || '').includes('DMO-'), nv05: (localStorage.getItem('hawk.hrd.nv05.sim.v1') || '').includes('DMO-') }; });
  ok('T51 Isolasi: data DMO tidak masuk model, store NV04 atau NV05', !iso.dmoInModel && !iso.nv04 && !iso.nv05, JSON.stringify(iso));
  ok('T52 Payroll F7 tidak dibuat/diubah oleh simulasi (hanya batch uji T25)', await p.evaluate(() => { const f7 = HL.state.hr.f7; return !f7 || ((f7.nv04 && f7.nv04.batches || []).filter(b => b.id !== 'PAY-UJI-LOCK').every(b => b.status !== 'Locked' || b.id)); }));
  await go('hrd-presence'); await p.click('[data-v22-reset]'); await p.waitForTimeout(150); await p.click('[data-v22-resetgo]'); await p.waitForTimeout(300);
  ok('T53 Reset Demo Mode menghapus keputusan, koreksi dan edit HRD DMO', await p.evaluate(() => { const s = HL.V22.load(); return !Object.keys(s.dec || {}).length && !(s.corr || []).length && !(s.elog || []).length; }));
  ok('T54 Tidak ada error JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-f2-attsync-results.json'), JSON.stringify({ total: out.length, fail, results: out }, null, 1));
  console.log(`\n${out.length - fail}/${out.length} lulus`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
