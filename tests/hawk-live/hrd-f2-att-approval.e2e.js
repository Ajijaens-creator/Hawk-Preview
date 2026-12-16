/* NP-HAWK-HRD-F2-NV05-001 · Approval Presensi Demo Mode (lapisan UI, Opsi B).
   python3 -m http.server 8811 (root repo) lalu node tests/hawk-live/hrd-f2-att-approval.e2e.js
   SHOT=<folder> menyimpan screenshot bukti. */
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
  await ctx.addInitScript(() => localStorage.setItem('hawk.hrd.v22.src', 'existing')); /* Approval Presensi ikut pemilih dataset bersama (NP-HAWK-HRD-F2-NV04-NV05-001, default Demo Mode v2.2); suite ini menguji dataset existing */
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const go = async (h) => { await p.goto(BASE + 'hrd.html#' + h); await p.reload(); await p.waitForTimeout(600); };
  const shot = async (n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(250); };
  const rows = () => p.locator('#view tbody tr');
  const model = () => p.evaluate(() => JSON.stringify({ q: HL.state.hr?.queue || null, f2: HL.state.hr?.f2?.overrides || null }));

  await p.goto(BASE + 'hrd.html#hrd-att-approval'); await p.evaluate(() => localStorage.clear()); await setRole('hrd'); await go('hrd-att-approval');
  const before = await model();

  /* A. Main page */
  ok('A01 Judul & breadcrumb Kehadiran / Approval Presensi', /Approval Presensi/.test(await p.locator('#view h1').innerText()) && /Kehadiran \/ Approval Presensi/.test(await p.locator('#view').innerText()));
  ok('A02 Penanda DATA DEMO / SIMULASI', (await p.locator('.nv05-banner').innerText()).includes('DATA DEMO / SIMULASI'));
  ok('A03 Filter periode (tanggal mulai & akhir) dan Business Unit', (await p.locator('#filters [name=from]').count()) === 1 && (await p.locator('#filters [name=to]').count()) === 1 && (await p.locator('#filters [name=bu] option').first().innerText()) === 'Business Unit');
  ok('A04 Tidak ada filter Outlet / Department / Position', (await p.locator('#filters [name=outlet], #filters [name=dept], #filters [name=position]').count()) === 0);
  ok('A05 Tiga tab status', JSON.stringify((await p.locator('.nv05-tabs a').allInnerTexts()).map(t => t.replace(/\s*\d+$/, '').trim())) === JSON.stringify(['Menunggu Persetujuan', 'Disetujui', 'Ditolak']));
  ok('A06 Kategori 5 pilihan, default Semua', JSON.stringify(await p.locator('[data-nv05-cat] option').allInnerTexts()) === JSON.stringify(['Semua', 'Presensi', 'Istirahat', 'Lembur', 'Kunjungan Klien']) && (await p.locator('[data-nv05-cat]').inputValue()) === '');
  ok('A07 Kolom tabel sesuai NV', JSON.stringify((await p.locator('#view thead th').allInnerTexts()).slice(1)) === JSON.stringify(['No.', 'Nama', 'Tipe', 'Waktu', 'Lokasi', 'Perangkat & IP', 'Keterangan', 'Aksi']));
  const types = await p.evaluate(() => [...new Set(HL.NV05.build().map(e => e.type))].sort());
  ok('A08 Delapan tipe aktivitas tersedia di data simulasi', types.length === 8, types.join(' | '));
  ok('A09 Pagination 10 baris + info rentang', (await rows().count()) === 10 && /Menampilkan 1–10 dari \d+ data/.test(await p.locator('.nv05-pager').innerText()));
  await shot('NV05-10-main-menunggu');
  await p.locator('.nv05-pager a[aria-label="Halaman berikutnya"]').click(); await p.waitForTimeout(300);
  ok('A10 Halaman berikutnya', /page=2/.test(p.url()) && /Menampilkan 11–20/.test(await p.locator('.nv05-pager').innerText()));
  await p.selectOption('[data-nv05-cat]', 'Lembur'); await p.waitForTimeout(400);
  const tLembur = await p.locator('#view tbody tr td:nth-child(4)').allInnerTexts();
  ok('A11 Kategori Lembur hanya Mulai/Selesai Lembur, page reset', tLembur.length > 0 && tLembur.every(t => /Lembur/.test(t)) && !/page=2/.test(p.url()));
  await p.selectOption('#filters [name=bu]', 'ENT-HQ'); await p.waitForTimeout(400);
  const buTxt = await p.locator('#view tbody').innerText().catch(() => '');
  ok('A12 Filter Business Unit Office / HQ', (await rows().count()) === 0 || (await p.locator('#view tbody .nv05-sub').allInnerTexts()).filter(t => /·/.test(t) && /EMP-/.test(t)).every(t => t.startsWith('Office / HQ')), buTxt.slice(0, 60));
  await go('hrd-att-approval?tab=ok&from=2026-11-12&to=2026-11-12');
  const dates = await p.locator('.nv05-time').allInnerTexts();
  ok('A13 Filter periode 12 Nov + tab Disetujui', dates.length > 0 && dates.every(t => /12 Nov 2026/.test(t)) && (await p.locator('.nv05-tabs a.on').innerText()).startsWith('Disetujui'));
  await shot('NV05-11-main-disetujui');
  await go('hrd-att-approval'); await p.fill('#nv05-q', 'Wayan Sari'); await p.press('#nv05-q', 'Enter'); await p.waitForTimeout(400);
  const names = await p.locator('#view tbody tr td:nth-child(3) b').allInnerTexts();
  ok('A14 Search Cari karyawan...', (await p.locator('#nv05-q').getAttribute('placeholder')) === 'Cari karyawan...' && names.length > 0 && names.every(n => n === 'Wayan Sari'));
  await p.fill('#nv05-q', 'zzzz tidak ada'); await p.press('#nv05-q', 'Enter'); await p.waitForTimeout(400);
  ok('A15 Empty state Tidak Ada Data', /Tidak Ada Data/.test(await p.locator('.nv05-empty').innerText()) && /Tidak terdapat data presensi sesuai filter yang dipilih/.test(await p.locator('.nv05-empty').innerText()));

  /* B. Detail Presensi modal */
  await go('hrd-att-approval?q=Wayan%20Sari');
  await p.evaluate(() => window.scrollTo(0, 300)); const y0 = await p.evaluate(() => window.scrollY); const url0 = p.url();
  const tableBox0 = await p.locator('#view table').boundingBox();
  await p.locator('.nv05-time').first().click(); await p.waitForTimeout(300);
  const dlg = p.locator('dialog[data-nv05-dlg]');
  ok('B01 Klik Waktu membuka centered modal (dialog modal)', await dlg.evaluate(d => d.open && d.matches(':modal')));
  const box = await dlg.boundingBox(); const vw = 1440, vh = 1000;
  ok('B02 Modal di tengah layar', Math.abs(box.x + box.width / 2 - vw / 2) < 4 && Math.abs(box.y + box.height / 2 - vh / 2) < 40, JSON.stringify(box));
  ok('B03 Backdrop overlay gelap', await dlg.evaluate(d => getComputedStyle(d, '::backdrop').backgroundColor !== 'rgba(0, 0, 0, 0)'));
  ok('B04 Tabel tidak bergeser, URL tidak berubah', JSON.stringify(await p.locator('#view table').boundingBox()) === JSON.stringify(tableBox0) && p.url() === url0);
  const dt = await dlg.innerText();
  ok('B05 Isi modal: header, karyawan, waktu asli & efektif + WITA (pop-up bersama), perangkat & IP, lokasi, foto, catatan, Tutup', ['Detail Presensi', 'Wayan Sari', 'TANGGAL & WAKTU', 'WAKTU ASLI', 'WAKTU EFEKTIF', 'WITA', 'PERANGKAT & IP ADDRESS', 'LOKASI PRESENSI', 'FOTO PRESENSI', 'CATATAN', 'Tutup'].every(s => dt.toUpperCase().includes(s.toUpperCase())), dt.slice(0, 80));
  ok('B06 Modal read-only (tanpa input/form ubah data)', (await dlg.locator('input, textarea, select, form').count()) === 0);
  ok('B07 Radius dari HR2.RADIUS, Di Luar Radius merah', /Radius: 150 m/.test(dt) && (await dlg.locator('.dot.red').count()) === 1 && /Di Luar Radius/.test(dt) && await p.evaluate(() => HR2.RADIUS === 150));
  await shot('NV05-12-detail-luar-radius');
  await dlg.locator('.nv05-dh [data-nv05-close]').click(); await p.waitForTimeout(200);
  ok('B08 Tombol X menutup, filter & scroll tetap', (await p.locator('dialog[data-nv05-dlg]').count()) === 0 && p.url() === url0 && Math.abs((await p.evaluate(() => window.scrollY)) - y0) < 2);
  /* dalam radius */
  await go('hrd-att-approval?tab=ok&cat=Presensi&from=2026-11-12&to=2026-11-12');
  await p.locator('.nv05-time').first().click(); await p.waitForTimeout(300);
  const din = await p.locator('dialog[data-nv05-dlg]').innerText();
  ok('B09 Dalam Radius: indikator hijau, jarak <= radius', (await p.locator('dialog .dot.green').count()) === 1 && /Dalam Radius/.test(din) && +(await p.locator('[data-nv05-dist]').innerText()).replace(/\D/g, '') <= 150);
  const pos = await p.evaluate(() => { const d = document.querySelector('dialog .dot'), l = document.querySelector('dialog .lim'); return [parseFloat(d.style.left), parseFloat(l.style.left)]; });
  ok('B10 Indikator proporsional di area dalam radius', pos[0] < pos[1], pos.join(' vs '));
  await shot('NV05-13-detail-dalam-radius');
  await p.locator('dialog .nv05-df [data-nv05-close]').click(); await p.waitForTimeout(200);
  ok('B11 Tombol Tutup menutup modal', (await p.locator('dialog[data-nv05-dlg]').count()) === 0);
  /* GPS tidak tersedia */
  await go('hrd-att-approval?from=2026-11-13&to=2026-11-13');
  const naRow = p.locator('#view tbody tr', { hasText: 'GPS tidak tersedia' }).first();
  await naRow.locator('.nv05-time').click(); await p.waitForTimeout(300);
  const dna = await p.locator('dialog[data-nv05-dlg]').innerText();
  ok('B12 GPS tidak tersedia: Data Tidak Tersedia, jarak —, tanpa indikator, tombol peta nonaktif', /Data Tidak Tersedia/.test(dna) && /Jarak: —/.test(dna) && (await p.locator('dialog .dot').count()) === 0 && (await p.locator('dialog [data-nv05-map]').isDisabled()) && (await p.locator('dialog [data-nv05-gmaps]').getAttribute('aria-disabled')) === 'true');
  await shot('NV05-14-detail-gps-tidak-tersedia');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  /* inkonsisten: kunjungan berstatus di luar radius tetapi jarak 0 m */
  await go('hrd-att-approval?cat=Kunjungan%20Klien');
  const vrow = p.locator('#view tbody tr').first();
  if (await vrow.count()) { await vrow.locator('.nv05-time').click(); await p.waitForTimeout(300); }
  ok('B13 Jarak vs validasi tidak konsisten: peringatan, tanpa indikator menyesatkan', (await p.locator('dialog .nv05-warn').count()) === 1 && (await p.locator('dialog .dot').count()) === 0);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  /* Google Maps memakai koordinat aktual */
  await go('hrd-att-approval?q=Wayan%20Sari'); await p.locator('.nv05-time').first().click(); await p.waitForTimeout(300);
  const href = await p.locator('dialog [data-nv05-gmaps]').getAttribute('href');
  const ev = await p.evaluate(() => HL.NV05.build().find(e => e.name === 'Wayan Sari' && e.status === 'Menunggu Persetujuan'));
  ok('B14 Buka Google Maps = koordinat presensi aktual (bukan titik kerja)', href === `https://www.google.com/maps?q=${ev.lat.toFixed(6)},${ev.lng.toFixed(6)}` && ev.lat !== ev.siteLat);
  const alt = await p.locator('dialog img.nv05-photo').getAttribute('alt');
  const src = await p.locator('dialog img.nv05-photo').getAttribute('src');
  await p.locator('dialog [data-nv05-map]').click(); await p.waitForTimeout(1200);
  ok('B15 Lihat Map memakai Leaflet existing', (await p.locator('dialog .leaflet-container').count()) === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok('B16 Foto simulasi berlabel (bukan foto asli)', /Foto simulasi/.test(alt) && /bukan foto asli/.test(alt) && decodeURIComponent(src).includes('FOTO SIMULASI · DATA DEMO'));

  /* D. Approval + RBAC */
  await go('hrd-att-approval');
  /* Presensi/istirahat/kunjungan tetap APR-ATT (tahap Supervisor): Manager HRD hanya untuk bawahan langsungnya */
  await go('hrd-att-approval?cat=Presensi');
  const att = await p.evaluate(() => { const hr = HR.ensure(HL.state), all = HL.NV05.build(); const ids = [...document.querySelectorAll('[data-nv05-pick]:not(:disabled)')].map(x => x.dataset.nv05Pick); const pend = all.filter(e => e.policy === 'APR-ATT' && e.status === 'Menunggu Persetujuan'); const mine = pend.filter(e => HR2.canDecide(hr, 'hrd', { status: e.status, emp: e.emp, stage: 0, stages: e.stages.map(label => ({ label })) })); return { onlyDirect: ids.every(id => { const e = all.find(x => x.id === id); return e.policy === 'APR-ATT' && HR.supervisorOf(hr, e.emp) === hr.roleEmp.hrd; }), pend: pend.length, mine: mine.length, chain: JSON.stringify(pend[0].stages) }; });
  ok('D01 Presensi tetap APR-ATT (Supervisor): Manager HRD tidak memutuskan di luar bawahan langsung', att.onlyDirect && att.mine < att.pend && att.chain === JSON.stringify(['Supervisor Outlet / atasan langsung']), JSON.stringify(att));
  /* Lembur: kebijakan demo APR-OT (simulasi) · tahap Manager HRD · lintas BU (arahan Owner 3 Des 2026) */
  const ot = await p.evaluate(() => { const hr = HR.ensure(HL.state), all = HL.NV05.build(), L = all.filter(e => e.cat === 'Lembur'), P = L.filter(e => e.status === 'Menunggu Persetujuan'); const cd = (r, e) => HR2.canDecide(hr, r, { status: e.status, emp: e.emp, stage: 0, stages: e.stages.map(label => ({ label })) }); return { pol: L.every(e => e.policy === 'APR-OT (simulasi)' && JSON.stringify(e.stages) === '["Manager HRD"]'), hrd: P.length > 0 && P.every(e => cd('hrd', e)), om: P.some(e => cd('ops-manager', e)), spv: P.some(e => cd('outlet-spv', e)), staf: P.some(e => cd('hrd-ops', e)), bus: [...new Set(P.map(e => e.buId))].length, n: P.length }; });
  ok('D01b Lembur memakai kebijakan demo APR-OT (simulasi), tahap Manager HRD', ot.pol);
  ok('D01c Manager HRD dapat memutuskan seluruh lembur menunggu, lintas Business Unit', ot.hrd && ot.bus >= 1, `${ot.n} data · ${ot.bus} BU`);
  ok('D01d Operational Manager & Supervisor tidak lagi memutuskan lembur', !ot.om && !ot.spv);
  ok('D01e Staf HRD belum termasuk (menunggu modul Role Access terpisah)', !ot.staf);
  /* alur lembur sebagai Manager HRD, tanpa pindah role (permintaan Owner 3 Des 2026) */
  await go('hrd-att-approval?cat=Lembur');
  ok('D01f Manager HRD: semua checkbox lembur di halaman aktif, tanpa petunjuk pindah role', (await p.locator('#role').inputValue()) === 'hrd' && (await p.locator('[data-nv05-rolehint]').count()) === 0 && (await p.locator('[data-nv05-pick]:not(:disabled)').count()) === (await p.locator('[data-nv05-pick]').count()) && (await p.locator('[data-nv05-pick]').count()) > 0);
  await shot('NV05-30-lembur-manager-hrd');
  const pend0 = +(await p.locator('.nv05-count').innerText());
  const lp = p.locator('[data-nv05-pick]:not(:disabled)');
  const lid = [await lp.nth(0).getAttribute('data-nv05-pick'), await lp.nth(1).getAttribute('data-nv05-pick')];
  ok('L01 Tombol Proses Approval tersembunyi sebelum ada centang', !(await p.locator('[data-nv05-process]').isVisible()));
  await lp.nth(0).check();
  ok('L02 Centang satu data lembur → counter 1 + tombol Proses Approval tampil', (await p.locator('[data-nv05-selcount]').innerText()) === '1' && await p.locator('[data-nv05-process]').isVisible() && (await p.locator('[data-nv05-process]').innerText()) === 'Proses Approval');
  await lp.nth(1).check();
  ok('L03 Centang beberapa data lembur → counter 2', (await p.locator('[data-nv05-selcount]').innerText()) === '2');
  await p.locator('[data-nv05-all]').check();
  const nAll = await lp.count();
  ok('L04 Centang semua yang memenuhi syarat', (await p.locator('[data-nv05-selcount]').innerText()) === String(nAll), String(nAll));
  await p.locator('[data-nv05-all]').uncheck(); await lp.nth(0).check(); await lp.nth(1).check();
  await p.click('[data-nv05-process]'); await p.waitForTimeout(250);
  const lcf = await p.locator('dialog.nv05-confirm').innerText();
  const lnames = await p.evaluate((ids) => ids.map(id => HL.NV05.build().find(e => e.id === id)).map(e => e.name + '|' + e.type), lid);
  ok('L05 Pop-up memuat nama & data lembur terpilih, kebijakan APR-OT, Catatan / Alasan, Setujui/Tolak/Batal', lnames.every(x => lcf.includes(x.split('|')[0]) && lcf.includes(x.split('|')[1])) && /APR-OT \(simulasi\)/.test(lcf) && (await p.locator('dialog.nv05-confirm [data-nv05-reason]').count()) === 1 && /Catatan \/ alasan/i.test(lcf));
  await shot('NV05-31-lembur-konfirmasi-hrd');
  await p.fill('[data-nv05-reason]', 'Lembur sesuai permintaan outlet'); await p.click('dialog.nv05-confirm [data-nv05-decide="approve"]'); await p.waitForTimeout(400);
  ok('L06 Setelah Setujui: jumlah Menunggu berkurang 2', +(await p.locator('.nv05-count').innerText()) === pend0 - 2, `${pend0} → ${await p.locator('.nv05-count').innerText()}`);
  await go('hrd-att-approval?cat=Lembur&tab=ok');
  ok('L07 Data lembur pindah ke tab Disetujui, tercatat oleh Manager HRD', /Disetujui oleh Manager HRD \(demo\)/.test(await p.locator('#view tbody').innerText()) && (await p.evaluate((id) => HL.NV05.build().find(e => e.id === id).status, lid[0])) === 'Disetujui');
  await go('hrd-att-approval?cat=Lembur'); const rid = await p.locator('[data-nv05-pick]:not(:disabled)').first().getAttribute('data-nv05-pick');
  await p.locator('[data-nv05-pick]:not(:disabled)').first().check(); await p.click('[data-nv05-process]'); await p.waitForTimeout(200);
  await p.fill('[data-nv05-reason]', 'Tidak ada permintaan lembur'); await p.click('dialog.nv05-confirm [data-nv05-decide="reject"]'); await p.waitForTimeout(400);
  await go('hrd-att-approval?cat=Lembur&tab=rej');
  ok('L08 Data lembur ditolak pindah ke tab Ditolak, tercatat oleh Manager HRD', (await p.evaluate((id) => HL.NV05.build().find(e => e.id === id).status, rid)) === 'Ditolak' && /Ditolak oleh Manager HRD/.test(await p.locator('#view').innerText()));
  /* Operational Manager membuka lembur: checkbox nonaktif + tombol ke Manager HRD saja */
  await setRole('ops-manager'); await go('hrd-att-approval?cat=Lembur');
  ok('L09 Operational Manager: checkbox lembur nonaktif, petunjuk hanya menawarkan Manager HRD', (await p.locator('[data-nv05-pick]:not(:disabled)').count()) === 0 && /APR-OT/.test(await p.locator('[data-nv05-rolehint]').innerText()) && JSON.stringify(await p.locator('[data-nv05-role]').evaluateAll(b => b.map(x => x.dataset.nv05Role))) === '["hrd"]');
  await p.click('[data-nv05-role="hrd"]'); await p.waitForTimeout(500);
  ok('L10 Tombol "Coba sebagai Manager HRD" memakai pemilih role existing', (await p.locator('#role').inputValue()) === 'hrd' && (await p.locator('[data-nv05-pick]:not(:disabled)').count()) > 0);
  await p.evaluate(() => localStorage.removeItem(HL.NV05.KEY));
  await setRole('ops-manager'); await go('hrd-att-approval?cat=Presensi');
  const enabled = await p.locator('[data-nv05-pick]:not(:disabled)').count();
  ok('D02 Operational Manager: checkbox aktif untuk data yang memenuhi syarat', enabled > 0, String(enabled));
  await p.locator('[data-nv05-pick]:not(:disabled)').nth(0).check(); await p.locator('[data-nv05-pick]:not(:disabled)').nth(1).check();
  ok('D03 Counter data dipilih', (await p.locator('[data-nv05-selcount]').innerText()) === '2' && await p.locator('[data-nv05-selbar]').isVisible());
  await p.locator('[data-nv05-all]').check();
  ok('D04 Select all di halaman', (await p.locator('[data-nv05-selcount]').innerText()) === String(enabled));
  await p.locator('[data-nv05-all]').uncheck();
  ok('D05 Unselect all', !(await p.locator('[data-nv05-selbar]').isVisible()));
  const picks = p.locator('[data-nv05-pick]:not(:disabled)');
  const id1 = await picks.nth(0).getAttribute('data-nv05-pick'), id2 = await picks.nth(1).getAttribute('data-nv05-pick');
  await picks.nth(0).check(); await picks.nth(1).check();
  await p.click('[data-nv05-process]'); await p.waitForTimeout(250);
  const cf = p.locator('dialog.nv05-confirm');
  ok('D06 Pop-up Konfirmasi Approval (centered, jumlah, nama, tipe, waktu, Batal/Tolak/Setujui)', await cf.evaluate(d => d.open && d.matches(':modal')) && /Konfirmasi Approval/.test(await cf.innerText()) && /2 data dipilih/.test(await cf.innerText()) && JSON.stringify(await cf.locator('.nv05-df button').allInnerTexts()) === JSON.stringify(['Batal', 'Tolak', 'Setujui']));
  await shot('NV05-15-konfirmasi-approval');
  await cf.locator('.nv05-df [data-nv05-close]').click(); await p.waitForTimeout(200);
  ok('D07 Batal: tidak ada perubahan', await p.evaluate(() => localStorage.getItem(HL.NV05.KEY)) === null);
  await p.click('[data-nv05-process]'); await p.waitForTimeout(200);
  await p.click('dialog.nv05-confirm [data-nv05-decide="reject"]'); await p.waitForTimeout(200);
  ok('D08 Tolak tanpa alasan ditolak (aturan existing min. 5 karakter), status tidak berubah', /minimal 5 karakter/.test(await p.locator('[data-nv05-err]').innerText()) && await p.evaluate(() => localStorage.getItem(HL.NV05.KEY)) === null);
  await p.click('dialog.nv05-confirm [data-nv05-decide="approve"]'); await p.waitForTimeout(400);
  const dec = await p.evaluate(() => JSON.parse(localStorage.getItem(HL.NV05.KEY)));
  ok('D09 Setujui: tersimpan di simpanan simulasi, selection reset', dec[id1]?.status === 'Disetujui' && dec[id2]?.status === 'Disetujui' && !(await p.locator('[data-nv05-selbar]').isVisible()));
  ok('D10 Data pindah dari tab Menunggu', (await p.locator(`[data-nv05-pick="${id1}"]`).count()) === 0 && /disetujui \(simulasi\)/.test(await p.locator('#view .status').innerText()));
  await go('hrd-att-approval?tab=ok&q=' + encodeURIComponent((await p.evaluate((id) => HL.NV05.build().find(e => e.id === id).name, id1))));
  ok('D11 Data muncul di tab Disetujui dengan histori keputusan', /Disetujui oleh Operational Manager \(demo\)/.test(await p.locator('#view tbody').innerText()));
  await go('hrd-att-approval?cat=Presensi'); const id3 = await p.locator('[data-nv05-one]').first().getAttribute('data-nv05-one');
  await p.locator('[data-nv05-one]').first().click(); await p.waitForTimeout(200);
  await p.fill('[data-nv05-reason]', 'Lokasi tidak sesuai jadwal'); await p.click('dialog.nv05-confirm [data-nv05-decide="reject"]'); await p.waitForTimeout(400);
  ok('D12 Tolak individual dengan alasan → tab Ditolak', (await p.evaluate((id) => JSON.parse(localStorage.getItem(HL.NV05.KEY))[id], id3))?.status === 'Ditolak');
  ok('D13 Final decision protection: data final tidak bisa dipilih lagi', await p.evaluate((id) => { const e = HL.NV05.build().find(x => x.id === id); return e.status === 'Ditolak'; }, id3) && (await p.locator(`[data-nv05-pick="${id3}"]`).count()) === 0);
  /* failed state: role berubah setelah pop-up terbuka */
  await p.locator('[data-nv05-one]').first().click(); await p.waitForTimeout(200);
  const id4 = await p.evaluate(() => document.querySelector('[data-nv05-one]').dataset.nv05One);
  await p.evaluate(() => { HL.prefs.role = 'hrd'; });
  await p.click('dialog.nv05-confirm [data-nv05-decide="approve"]'); await p.waitForTimeout(300);
  ok('D14 Gagal (bukan wewenang): error, tanpa notifikasi berhasil, status tetap', /Gagal/.test(await p.locator('[data-nv05-err]').innerText()) && !(await p.evaluate((id) => JSON.parse(localStorage.getItem(HL.NV05.KEY))[id], id4)));
  await p.keyboard.press('Escape'); await p.evaluate(() => { HL.prefs.role = 'ops-manager'; });

  /* E. Data & security */
  ok('E01 Model existing (queue & overrides presensi) tidak berubah oleh simulasi', (await model()) === before);
  await setRole('outlet-spv'); await go('hrd-att-approval');
  const bus = await p.evaluate(() => [...new Set(HL.NV05.build().map(e => e.emp))].every(id => HR.inScope(HR.ensure(HL.state), 'outlet-spv', id)));
  ok('E02 Supervisor Ubud hanya melihat karyawan dalam cakupannya', bus);
  await setRole('therapist'); await go('hrd-att-approval');
  ok('E03 ESS tetap ditolak (RBAC existing)', /Akses ditolak/.test(await p.locator('#view').innerText()));
  await setRole('hrd');
  /* export */
  await go('hrd-att-approval?from=2026-11-12&to=2026-11-13&cat=Lembur');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-nv05-export]')]);
  const fp = await dl.path(); const buf = fs.readFileSync(fp);
  ok('E04 Export Excel: nama file & format xlsx', dl.suggestedFilename() === 'attendance-approval-2026-11-12-2026-11-13.xlsx' && buf.slice(0, 2).toString() === 'PK');
  const xml = require('zlib') && buf.toString('latin1');
  ok('E05 Export berisi kolom GajiHub + Business Unit + JAENS Mobile', /Nama Karyawan/.test(xml) && /Business Unit/.test(xml) && /JAENS Mobile/.test(xml) && /Lampiran Keterlambatan/.test(xml) && !/Zona Waktu ESS/.test(xml));
  /* existing queue */
  await go('hrd-att-approval?view=queue');
  ok('F01 Antrean koreksi APR-ATT existing tetap tersedia', /Koreksi presensi/.test(await p.locator('#view').innerText()) && (await p.locator('#view a[href*="hrd-att-approval?id="]').count()) >= 1);
  await p.locator('#view a[href*="hrd-att-approval?id="]').first().click(); await p.waitForTimeout(500);
  ok('F02 Detail Request ID (tahapan & PIC) existing tetap terbuka', /Tahapan/.test(await p.locator('#view').innerText()));
  await go('hrd-att-approval?view=queue'); await p.selectOption('#filters [name=status]', 'all'); await p.waitForTimeout(400);
  ok('F03 Filter status antrean tetap di tampilan antrean', /view=queue/.test(p.url()) && /status=all/.test(p.url()));
  /* mobile */
  await p.setViewportSize({ width: 390, height: 844 }); await go('hrd-att-approval');
  ok('G01 Mobile 390 px: tanpa scroll horizontal halaman', (await p.evaluate(() => document.documentElement.scrollWidth)) <= 392);
  await p.locator('.nv05-time').first().click(); await p.waitForTimeout(300);
  ok('G02 Mobile: modal satu kolom & muat di layar', (await p.locator('dialog[data-nv05-dlg]').boundingBox()).width <= 390);
  await shot('NV05-16-mobile-detail');
  ok('Tidak ada error JS', errors.length === 0, errors.join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-f2-att-approval-results.json'), JSON.stringify({ pass: out.length - fail, fail, results: out }, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
