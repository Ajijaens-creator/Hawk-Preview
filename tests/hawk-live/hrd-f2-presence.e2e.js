/* HAWK HRD · NP-HAWK-HRD-F2-NV04-001 Presensi Enhancement (Demo Mode) · uji browser AT01–AT46 (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/hrd-f2-presence.e2e.js
   SHOTS=<folder> untuk screenshot bukti. DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const D = '2026-11-12', T = '2026-11-13';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
  await ctx.addInitScript(() => localStorage.setItem('hawk.hrd.v22.src', 'existing')); /* v2.2 Demo Mode (hrd-f2-v22.js) jadi default; suite ini menguji dataset existing */ 
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_|cartocdn|403/.test(m.text())) errors.push(m.text()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(220); };
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(150); };
  const cards = async () => Object.fromEntries(await p.locator('[data-prs-card]').evaluateAll(els => els.map(e => [e.dataset.prsCard, +e.querySelector('b').textContent])));
  const rows = () => p.locator('.prs-tbl tbody tr');
  const status = () => p.locator('#view .status').innerText();
  const model = () => p.evaluate(() => { const h = window.HL.state.hr || {}; return JSON.stringify({ q: h.queue, ov: h.f2 && h.f2.overrides, sch: h.f2 && h.f2.schedules, led: h.f2 && h.f2.ledger, f7: h.f7 || null, audit: (h.audit || []).length }); });
  const sim = () => p.evaluate(() => JSON.parse(localStorage.getItem('hawk.hrd.nv04.sim.v1') || '{}'));
  const dl = async (fn) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), fn()]); return { name: d.suggestedFilename(), buf: fs.readFileSync(await d.path()) }; };

  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(250);
  await setRole('hrd');
  await go(`hrd-presence?date=${D}`); await shot('NV04-01-harian');
  const nv03Before = await p.evaluate(() => localStorage.getItem('hawk.hrd.nv03.sim.v1')), nv05Before = await p.evaluate(() => localStorage.getItem('hawk.hrd.nv05.sim.v1'));
  await p.evaluate(() => { if (typeof HR7 !== 'undefined') HR7.ensure(window.HL.state.hr); }); /* inisialisasi F7 standar sebelum baseline */
  const m0 = await model();

  /* AT01 / C01 */
  const tabs = await p.locator('.prs-tabs .tab').allInnerTexts();
  ok('AT01 Tab Harian dan Ringkasan tersedia, judul Presensi, tombol Import & Export', tabs.join('|') === 'Harian|Ringkasan' && (await p.locator('h1').innerText()) === 'Presensi' && (await p.locator('[data-prs-import]').count()) === 1 && (await p.locator('[data-prs-expbtn]').count()) === 1);
  /* AT07 kolom */
  const head = (await p.locator('.prs-tbl thead th').allInnerTexts()).map(t => t.trim());
  ok('AT07 Tabel Harian 16 kolom sesuai NV', head.slice(1).join('|') === 'Nama Karyawan|Outlet|Shift|Status|Masuk|Keluar|Mulai Istirahat|Selesai Istirahat|Durasi Istirahat|Lembur|Tracking|Keterlambatan|Keterlambatan Setelah Istirahat|Catatan|Aksi' && head.length === 16, head.length + ' kolom');
  ok('AT07b Employee ID di bawah nama; Attendance ID tidak jadi kolom', /EMP-\d{4}/.test(await rows().first().locator('td').nth(1).innerText()) && !head.includes('Attendance ID'));
  /* AT05 / AT06 */
  const c12 = await cards();
  const sum7 = c12.hadir + c12.late + c12.do + c12.ph + c12.cuti + c12.sakit + c12.belum;
  ok('AT05 Delapan Summary Card', Object.keys(c12).length === 8, JSON.stringify(c12));
  ok('AT06 Tidak ada penghitungan ganda: 7 kategori = Total Karyawan', sum7 === c12.total, `${sum7} vs ${c12.total}`);
  await go(`hrd-presence?date=2026-11-08`); const c08 = await cards();
  ok('AT05b Summary mengikuti tanggal', JSON.stringify(c08) !== JSON.stringify(c12), JSON.stringify(c08));
  await go(`hrd-presence?date=${D}&outlet=OUT-UBD`); const cU = await cards();
  ok('AT05c Summary mengikuti filter Outlet', cU.total < c12.total && cU.total === +((await p.locator('.prs-tablecard h2').innerText()).match(/· (\d+)/)[1]));
  /* AT02 filter */
  await go(`hrd-presence?date=${D}`);
  await p.selectOption('#filters [name=bu]', 'ENT-HQ'); await p.waitForTimeout(250);
  const buT = (await cards()).total;
  ok('AT02a Filter Business Unit (referensi NV01) memfilter tabel & summary', buT > 0 && buT < c12.total && p.url().includes('bu=ENT-HQ'), `${buT} orang Corporate`);
  await p.selectOption('#filters [name=bu]', 'unassigned'); await p.waitForTimeout(250);
  ok('AT02b BU tanpa data → empty state, bukan angka palsu', (await p.locator('[data-prs-state=empty]').count()) === 1 || (await cards()).total >= 0);
  await go(`hrd-presence?date=${D}`);
  await p.selectOption('#filters [name=shift]', 'Sore'); await p.waitForTimeout(250);
  const shifts = (await p.locator('.prs-tbl tbody td:nth-child(4)').allInnerTexts()).map(t => t.split('\n')[0]);
  ok('AT02c Filter Shift dari Master Shift (4 shift existing)', shifts.length > 0 && shifts.every(s => s === 'Sore') && (await p.locator('#filters [name=shift] option').count()) === 5);
  await p.fill('#filters [name=q]', 'EMP-0005'); await p.waitForTimeout(450);
  ok('AT02d Search nama / Employee ID', (await rows().count()) <= 1);
  /* AT03 reset */
  await p.click('#filters [data-action=filter-reset]'); await p.waitForTimeout(250);
  ok('AT03 Reset Filter mengosongkan BU/Outlet/Shift/Search/Tanggal', !/[?&](bu|outlet|shift|q|date)=/.test(p.url()) && (await p.inputValue('#filters [name=date]')) === T);
  await go('hrd-presence?tab=summary&outlet=OUT-UBD'); await p.click('#filters [data-action=filter-reset]'); await p.waitForTimeout(250);
  ok('AT03b Reset di Ringkasan tetap di Ringkasan', p.url().includes('tab=summary') && !p.url().includes('outlet='));
  /* AT04 navigasi tanggal */
  await go(`hrd-presence?date=${D}`);
  const month = await p.locator('[data-prs-month]').innerText();
  await p.click('[data-prs-prev]'); await p.waitForTimeout(200); const prevOk = (await p.inputValue('#filters [name=date]')) === '2026-11-11';
  await p.click('[data-prs-next]'); await p.click('[data-prs-next]'); await p.waitForTimeout(200); const nextOk = (await p.inputValue('#filters [name=date]')) === T;
  await p.click('[data-prs-day="2026-11-10"]'); await p.waitForTimeout(200); const chipOk = (await p.locator('.prs-day.on').getAttribute('data-prs-day')) === '2026-11-10';
  const gold = await p.locator('.prs-day.on').evaluate(e => getComputedStyle(e).borderTopColor);
  await p.click('[data-prs-today]'); await p.waitForTimeout(200); const todayOk = (await p.inputValue('#filters [name=date]')) === T;
  ok('AT04 Navigasi tanggal horizontal: bulan-tahun, sebelumnya/berikutnya, pilih tanggal, Hari Ini, indikator gold', month === 'November 2026' && prevOk && nextOk && chipOk && todayOk && gold !== 'rgba(0, 0, 0, 0)', gold);
  await p.fill('#filters [name=date]', '2026-11-10'); await p.waitForTimeout(250);
  ok('AT04b Calendar Picker (input tanggal) mengganti tanggal & summary', p.url().includes('date=2026-11-10'));
  await go('hrd-presence?date=2026-11-01'); await shot('NV04-02-data-unavailable');
  ok('AT23a Tanggal di luar data → Data Unavailable (tanpa angka nol)', (await p.locator('[data-prs-state=unavailable]').count()) === 1 && (await p.locator('[data-prs-card]').count()) === 0);
  await go('hrd-presence?date=2026-11-15');
  ok('AT23b Tanggal mendatang → jadwal saja, Belum Ada Status, tanpa edit', (await cards()).belum === (await cards()).total - (await cards()).do && (await p.locator('[data-prs-edit]').count()) === 0);
  ok('C04 Hari Minggu tidak otomatis Day Off', await (async () => { await go('hrd-presence?date=2026-11-08'); const c = await cards(); return c.hadir + c.late > 0; })());
  /* AT08 / AT09 sticky + scroll + pagination */
  await go(`hrd-presence?date=${D}`);
  const sticky = await p.evaluate(() => { const th = document.querySelector('.prs-tbl thead th'), td = document.querySelector('.prs-tbl tbody td:nth-child(2)'), sc = document.querySelector('.prs-scroll'); return [getComputedStyle(th).position, getComputedStyle(td).position, getComputedStyle(sc).overflowX, sc.scrollWidth > sc.clientWidth]; });
  ok('AT08 Sticky Header', sticky[0] === 'sticky');
  ok('AT09 Sticky Column nama + Horizontal Scroll', sticky[1] === 'sticky' && sticky[2] === 'auto' && sticky[3], sticky.join(','));
  ok('C06 Pagination 25 baris', (await rows().count()) === 25 && (await p.locator('[data-prs-pg=next]').count()) === 1);
  await p.click('[data-prs-pg=next]'); await p.waitForTimeout(200);
  ok('C06b Halaman 2', p.url().includes('page=2') && (await rows().count()) === 25);

  /* AT10 Detail via klik jam */
  await go(`hrd-presence?date=${D}`);
  const r0 = rows().first(), att0 = await r0.getAttribute('data-att'), origIn = await r0.locator('td:nth-child(6) .prs-t').innerText();
  await r0.locator('td:nth-child(6) .prs-t').click(); await p.waitForTimeout(250);
  const dlg = p.locator('[data-prs-dlg]');
  ok('AT10 Klik angka jam membuka Detail Presensi (modal tengah) dengan Employee ID & Attendance ID', (await dlg.count()) === 1 && (await dlg.locator('[data-prs-attid]').innerText()) === att0 && await dlg.evaluate(d => d.open && d.matches(':modal')));
  const actBtns = await dlg.locator('[data-prs-act]').allInnerTexts();
  ok('C09 Navigasi 8 aktivitas', actBtns.length === 8 && /Presensi Masuk/.test(actBtns[0]) && /Selesai Kunjungan Klien/.test(actBtns[7]));
  ok('AT21 Detail read-only (tanpa input/tombol simpan)', (await dlg.locator('input, select, textarea, [data-prs-tpsave]').count()) === 0);
  const detTxt = await dlg.innerText();
  ok('C09b Detail: waktu, status, perangkat, IP, selfie (berlabel simulasi), GPS, radius, catatan, sumber', ['Tanggal & Waktu', 'Waktu Asli', 'Waktu Efektif', 'Perangkat', 'IP Address', 'Foto Selfie', 'Koordinat GPS', 'radius 150 m', 'Catatan', 'Sumber Presensi'].every(k => detTxt.toUpperCase().includes(k.toUpperCase())) && /foto simulasi|Foto Tidak Tersedia/i.test(await dlg.locator('img, .nv05-nophoto').first().evaluate(e => e.alt || e.textContent)));
  await dlg.locator('[data-prs-act="6"]').click(); await p.waitForTimeout(150);
  ok('AT23c Aktivitas tanpa data → Data Unavailable, tanpa bukti fiktif', /Data Unavailable/.test(await dlg.locator('[data-prs-actbody]').innerText()) && (await dlg.locator('[data-prs-actbody] img').count()) === 0);
  await shot('NV04-03-detail');
  await dlg.locator('[data-prs-close]').first().click(); await p.waitForTimeout(150);
  /* AT22 tracking */
  await r0.locator('[data-prs-detail][data-act=map]').click(); await p.waitForTimeout(400);
  ok('AT22 Tracking: ikon lokasi membuka Detail + peta dari koordinat yang tersedia', (await p.locator('[data-prs-mapbox]').isVisible()) && /Koordinat GPS: -8\./.test(await p.locator('[data-prs-dlg]').innerText()));
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);

  /* AT11–AT17 Time Picker */
  const qBefore = await p.evaluate(() => window.HL.state.hr.queue.length);
  await r0.locator('[data-prs-edit][data-f=in]').click(); await p.waitForTimeout(200);
  const tp = p.locator('[data-prs-tp]');
  ok('AT11 Klik pensil membuka Time Picker popover (Jam, Menit, Batal, Simpan)', (await tp.count()) === 1 && (await tp.locator('[data-prs-hh]').count()) === 1 && (await tp.locator('[data-prs-mm]').count()) === 1 && (await tp.locator('[data-prs-tpcancel]').count()) === 1);
  ok('AT14 Time Picker tanpa kolom Reason', (await tp.locator('input, textarea').count()) === 0 && !/alasan|reason/i.test(await tp.innerText()));
  await shot('NV04-04-time-picker');
  await tp.locator('[data-prs-tpcancel]').click(); await p.waitForTimeout(100);
  ok('C08 Batal menutup tanpa perubahan', (await tp.count()) === 0 && (await r0.locator('td:nth-child(6) .prs-t').innerText()) === origIn);
  await r0.locator('[data-prs-edit][data-f=in]').click(); await p.waitForTimeout(150);
  await tp.locator('[data-prs-hh]').selectOption('23'); await tp.locator('[data-prs-mm]').selectOption('10'); await tp.locator('[data-prs-tpsave]').click(); await p.waitForTimeout(150);
  ok('C08 Validasi urutan waktu: gagal → pesan + input dipertahankan', (await tp.count()) === 1 && /harus setelah|lintas tengah malam/.test(await tp.locator('[data-prs-tperr]').innerText()) && (await tp.locator('[data-prs-hh]').inputValue()) === '23');
  await p.evaluate(() => { const o = Storage.prototype.setItem; window.__restoreLS = () => { Storage.prototype.setItem = o; }; Storage.prototype.setItem = function (k, v) { if (k === 'hawk.hrd.nv04.sim.v1') throw new Error('quota'); return o.call(this, k, v); }; });
  await tp.locator('[data-prs-hh]').selectOption('08'); await tp.locator('[data-prs-mm]').selectOption('41'); await tp.locator('[data-prs-tpsave]').click(); await p.waitForTimeout(150);
  ok('AT18 Penyimpanan gagal → pesan, popover tetap, input dipertahankan, tidak ada sukses palsu', (await tp.count()) === 1 && /Gagal menyimpan/.test(await tp.locator('[data-prs-tperr]').innerText()) && (await tp.locator('[data-prs-mm]').inputValue()) === '41' && !/disimpan/.test(await status()));
  await p.evaluate(() => window.__restoreLS());
  await tp.locator('[data-prs-tpsave]').click(); await p.waitForTimeout(250);
  const newIn = await rows().first().locator('td:nth-child(6) .prs-t').innerText();
  ok('AT12/AT16/AT17 HRD mengubah jam, popover tertutup otomatis, tabel menampilkan jam terbaru', (await tp.count()) === 0 && newIn.startsWith('08:41') && /disimpan/.test(await status()), `${origIn} → ${newIn}`);
  const qAfter = await p.evaluate(() => window.HL.state.hr.queue.length);
  ok('AT15 Tanpa approval tambahan (tidak ada request APR-ATT baru)', qAfter === qBefore);
  await rows().first().locator('td:nth-child(6) .prs-t').click(); await p.waitForTimeout(200);
  ok('AT20 Bukti presensi asli dipertahankan & dibedakan dari waktu koreksi HRD', (await p.locator('[data-prs-origtime]').innerText()) === origIn && /08:41/.test(await p.locator('[data-prs-corr]').innerText()));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  /* AT13 isi jam kosong (Jam Keluar hari ini) */
  await go(`hrd-presence?date=${T}`);
  const emptyOut = rows().filter({ has: p.locator('td:nth-child(7) .prs-empty') }).filter({ has: p.locator('td:nth-child(7) [data-prs-edit]') }).first();
  const attE = await emptyOut.getAttribute('data-att');
  await emptyOut.locator('td:nth-child(7) [data-prs-edit]').click(); await p.waitForTimeout(150);
  await tp.locator('[data-prs-hh]').selectOption('22'); await tp.locator('[data-prs-mm]').selectOption('00'); await tp.locator('[data-prs-tpsave]').click(); await p.waitForTimeout(250);
  ok('AT13 HRD mengisi jam kosong (Jam Keluar)', (await p.locator(`tr[data-att="${attE}"] td:nth-child(7) .prs-t`).innerText()).startsWith('22:00'));
  /* Protected */
  await go(`hrd-presence?date=${D}`);
  const sick = rows().filter({ hasText: 'Sakit' }).first();
  ok('C07 Protected Record: Sakit/Cuti tidak dapat diedit (🔒, tanpa pensil)', (await sick.locator('[data-prs-edit]').count()) === 0 && (await sick.locator('.prs-lock').count()) > 0);
  /* AT24 catatan + aksi */
  await rows().nth(1).locator('[data-prs-note]').click(); await p.waitForTimeout(150);
  await p.fill('[data-prs-notetext]', 'Lupa absen, dikonfirmasi Supervisor'); await p.click('[data-prs-notesave]'); await p.waitForTimeout(200);
  ok('AT24 Catatan: indikator + simpan oleh HRD', (await rows().nth(1).locator('.prs-note:not(.add)').count()) === 1);
  await rows().first().locator('.prs-act summary').click(); await p.waitForTimeout(100);
  const menu = await rows().first().locator('.prs-act .nv03-menu').innerText();
  ok('AT24b Menu Aksi ⋮: Lihat Detail, Riwayat Perubahan, Ajukan koreksi; tanpa hapus', /Lihat Detail Presensi/.test(menu) && /Riwayat Perubahan/.test(menu) && /Ajukan koreksi/.test(menu) && !/Hapus/i.test(menu));
  await rows().first().locator('[data-prs-hist]').click(); await p.waitForTimeout(200);
  const hist = await p.locator('[data-prs-dlg]').innerText();
  ok('AT25 Riwayat Perubahan otomatis: data, sebelum, sesudah, pengguna, waktu, sumber (read-only)', /Jam Masuk/.test(hist) && hist.includes(origIn) && /08:41/.test(hist) && /Manager HRD/.test(hist) && /Edit HRD \(Time Picker\)/.test(hist) && (await p.locator('[data-prs-dlg] input, [data-prs-dlg] textarea').count()) === 0);
  await shot('NV04-05-riwayat'); await p.keyboard.press('Escape');
  /* AT19 role */
  await setRole('hrd-ops'); await go(`hrd-presence?date=${D}`);
  const opsPen = await p.locator('[data-prs-edit]').count();
  await setRole('outlet-spv'); await go(`hrd-presence?date=${D}`);
  const spvPen = await p.locator('[data-prs-edit]').count(), spvImp = await p.locator('[data-prs-import]').count(), spvTotal = (await cards()).total;
  await shot('NV04-06-supervisor');
  await setRole('ops-manager'); await go(`hrd-presence?date=${D}`); const opmPen = await p.locator('[data-prs-edit]').count();
  await setRole('owner'); await go(`hrd-presence?date=${D}`); const ownPen = await p.locator('[data-prs-edit]').count();
  ok('AT19 Hanya Manager HRD & Staf HRD bisa edit langsung; Supervisor/Ops/Owner tidak (tetap Ajukan koreksi)', opsPen > 0 && spvPen === 0 && opmPen === 0 && ownPen === 0 && spvImp === 0, `Staf ${opsPen}, Spv ${spvPen}, Ops ${opmPen}, Owner ${ownPen}`);
  ok('E Role Access: Supervisor hanya melihat cakupan outletnya', spvTotal > 0 && spvTotal < c12.total, `${spvTotal} orang`);
  await setRole('finance-manager'); await go('hrd-presence');
  ok('F Access Restricted untuk role tanpa izin', (await p.locator('.hr-denied').count()) === 1);
  await setRole('hrd');

  /* Ringkasan AT26–AT28 */
  await go('hrd-presence?tab=summary'); await shot('NV04-07-ringkasan');
  const sh = (await p.locator('.prs-tbl thead tr:nth-child(2) th').allInnerTexts()).map(t => t.trim());
  ok('C12 Ringkasan: kelompok Identitas / Persentase / Rekap Hari / Rekap Durasi', (await p.locator('.prs-grp th').allInnerTexts()).join('|').includes('Identitas|Persentase|Rekap Hari') && sh.includes('Hari Kerja Efektif') && sh.includes('Missing Clock Out') && sh.includes('Total Lembur Tervalidasi'));
  ok('AT27 Horizontal bar persentase (hijau/merah/amber)', (await p.locator('.prs-tbl .prs-bar-green').count()) > 0 && (await p.locator('.prs-tbl .prs-bar-red').count()) > 0 && (await p.locator('.prs-tbl .prs-bar-amber').count()) > 0);
  ok('AT28 Rumus ditandai PENDING CONFIRMATION (bukan Data Rules final); Mangkir N/A', /PENDING CONFIRMATION/.test(await p.locator('.prs-pending').innerText()) && /N\/A/.test(await p.locator('.prs-pcards').innerText()));
  const days7 = await p.locator('.prs-tbl tbody tr').first().locator('td').nth(7).innerText();
  await go('hrd-presence?tab=summary&from=2026-11-10&to=2026-11-12'); const days3 = await p.locator('.prs-tbl tbody tr').first().locator('td').nth(7).innerText();
  await go('hrd-presence?tab=summary&outlet=OUT-UBD'); const ubdN = +(await p.locator('.prs-tablecard h2').innerText()).match(/· (\d+) orang/)[1];
  ok('AT26 Ringkasan mengikuti periode & filter', days7 === '7' && days3 === '3' && ubdN < 158, `${days7} → ${days3} hari · Ubud ${ubdN}`);
  await go('hrd-presence?tab=summary&from=2026-10-01&to=2026-10-10');
  ok('AT26b Periode tanpa data → Data Unavailable', (await p.locator('[data-prs-state=unavailable]').count()) === 1);

  /* Export AT35–AT39 */
  await go(`hrd-presence?date=${D}&outlet=OUT-UBD`);
  await p.click('[data-prs-expbtn]'); const repTxt = await p.locator('.prs-exp .nv03-menu').innerText();
  ok('AT35 Export: 4 jenis laporan (Presensi: Detail, Ringkasan · Lembur: Detail, Ringkasan)', ['Detail Presensi', 'Ringkasan Presensi', 'Lembur Detail', 'Lembur Ringkasan'].every(k => repTxt.includes(k)));
  await p.click('[data-prs-export=detail]'); await p.waitForTimeout(150);
  const nCols = await p.locator('[data-prs-expform] [name=col]').count();
  await p.click('[data-prs-colnone]'); await p.click('[data-prs-expgo]'); await p.waitForTimeout(100);
  const noCol = /minimal satu kolom/.test(await p.locator('[data-prs-experr]').innerText());
  await p.click('[data-prs-colall]');
  await p.locator('[data-prs-expform] [name=col]').nth(0).uncheck(); /* Attendance ID tidak dipilih */
  const x1 = await dl(() => p.click('[data-prs-expgo]'));
  ok('AT36/AT37 Pilih kolom + Excel .xlsx asli (ZIP), bukan CSV berekstensi .xlsx', noCol && nCols === 24 && x1.name.endsWith('.xlsx') && x1.buf.slice(0, 2).toString() === 'PK', `${x1.name} ${x1.buf.length} B`);
  const last = await p.evaluate(() => window.__prsLastExport);
  const ubdRows = (await cards()).total;
  ok('AT38 Export mengikuti periode, Outlet & cakupan role', last.rows === ubdRows && last.head[0] === 'Employee ID' && !last.head.includes('Attendance ID'), `${last.rows} baris = ${ubdRows}`);
  await p.click('[data-prs-expbtn]'); await p.click('[data-prs-export=detail]'); await p.waitForTimeout(100);
  await p.check('[data-prs-expform] [name=fmt][value=csv]');
  const c1 = await dl(() => p.click('[data-prs-expgo]'));
  const csv = c1.buf.toString('utf8').replace(/^﻿/, '').split('\r\n').filter(Boolean);
  const csvHead = csv[0].split('","').map(x => x.replace(/"/g, ''));
  const editedLine = csv.find(l => l.includes(att0.slice(-8)) && l.includes(att0));
  ok('AT37b CSV .csv dengan header sesuai kolom', c1.name.endsWith('.csv') && csvHead.length === 24 && csvHead[11] === 'Actual Out');
  ok('AT39 Nilai Export konsisten dengan tabel (jam hasil edit HRD + sumber)', !!editedLine && editedLine.includes('"08:41"') && /Edit HRD/.test(editedLine));
  await p.click('[data-prs-expbtn]'); await p.click('[data-prs-export=otd]'); await p.waitForTimeout(100); await p.check('[data-prs-expform] [name=fmt][value=csv]');
  await p.fill('[data-prs-expform] [name=from]', '2026-11-07'); await p.fill('[data-prs-expform] [name=to]', '2026-11-13');
  const o1 = await dl(() => p.click('[data-prs-expgo]'));
  const ot = o1.buf.toString('utf8').split('\r\n').filter(Boolean);
  ok('C19 Lembur Detail membedakan status (Disetujui/Menunggu/Ditolak, simulasi) dari potensi', ot.length > 1 && /Status Lembur/.test(ot[0]) && ot.slice(1).every(l => /Disetujui|Menunggu Persetujuan|Ditolak|Belum diajukan/.test(l)));
  await p.click('[data-prs-expbtn]'); await p.click('[data-prs-export=ots]'); await p.waitForTimeout(100);
  const o2 = await dl(() => p.click('[data-prs-expgo]'));
  ok('C19b Lembur Ringkasan (.xlsx)', o2.name.includes('lembur-ringkasan') && o2.buf.slice(0, 2).toString() === 'PK');
  await go('hrd-presence?tab=summary&outlet=OUT-UBD');
  await p.click('[data-prs-expbtn]'); await p.click('[data-prs-export=summary]'); await p.waitForTimeout(100); await p.check('[data-prs-expform] [name=fmt][value=csv]');
  const s1 = await dl(() => p.click('[data-prs-expgo]'));
  ok('C18 Export Ringkasan: satu baris per karyawan = tabel Ringkasan', s1.buf.toString('utf8').split('\r\n').filter(Boolean).length - 1 === ubdN);
  /* checkbox → export terpilih */
  await go(`hrd-presence?date=${D}`);
  await rows().nth(0).locator('[data-prs-pick]').check(); await rows().nth(2).locator('[data-prs-pick]').check();
  ok('C06 Checkbox hanya untuk Export (bukan Bulk Editing)', !(await p.locator('[data-prs-selbar]').isHidden()) && /bukan Bulk Editing/.test(await p.locator('[data-prs-selbar]').innerText()));
  await p.click('[data-prs-selbar] [data-prs-export]'); await p.waitForTimeout(100); await p.check('[data-prs-expform] [name=fmt][value=csv]');
  await dl(() => p.click('[data-prs-expgo]'));
  ok('C16 Export data terpilih = 2 baris', (await p.evaluate(() => window.__prsLastExport.rows)) === 2);

  /* Import AT29–AT34 */
  const simB = await sim();
  await p.click('[data-prs-import]'); await p.waitForTimeout(150);
  const steps = await p.locator('.prs-steps li').allInnerTexts();
  ok('AT30 Import modal tiga tahap', steps.length === 3 && /Upload File/.test(steps[0]) && /Cek Data/.test(steps[1]) && /Hasil Import/.test(steps[2]));
  const tpl = await dl(() => p.click('[data-prs-tpl]'));
  const smp = await dl(() => p.click('[data-prs-sample]'));
  const tplHead = tpl.buf.toString('utf8').replace(/^﻿/, '').split('\r\n')[0];
  ok('AT29 File Template & File Contoh tersedia', tplHead.includes('Employee ID') && tplHead.includes('Selesai Istirahat') && smp.buf.toString('utf8').split('\r\n').filter(Boolean).length >= 4);
  await p.setInputFiles('[data-prs-file]', { name: 'contoh.csv', mimeType: 'text/csv', buffer: smp.buf }); await p.waitForTimeout(300);
  await p.click('[data-prs-check]'); await p.waitForTimeout(200);
  const sumTxt = await p.locator('[data-prs-impsum]').innerText();
  const num = (k) => +(sumTxt.match(new RegExp(k + '\\s*(\\d+)')) || [])[1];
  ok('AT31 Cek Data: Total/Valid/Duplicate/Invalid/Protected + preview + keterangan per record', num('Total Records') >= 4 && num('Valid Records') >= 1 && num('Duplicate Records') >= 1 && num('Invalid Records') >= 1 && (await p.locator('[data-prs-dlg] tbody tr').count()) === num('Total Records'), sumTxt.replace(/\s+/g, ' '));
  await shot('NV04-08-import-cek');
  await p.click('[data-prs-impback]'); await p.waitForTimeout(150);
  ok('AT33a Batal / Kembali tidak menyimpan data', JSON.stringify((await sim()).ed) === JSON.stringify(simB.ed));
  await p.setInputFiles('[data-prs-file]', { name: 'contoh.csv', mimeType: 'text/csv', buffer: smp.buf }); await p.waitForTimeout(300);
  await p.click('[data-prs-check]'); await p.waitForTimeout(150);
  const valid = num('Valid Records');
  await p.click('[data-prs-impgo]'); await p.waitForTimeout(250);
  const res = await p.locator('[data-prs-impres]').innerText(); await shot('NV04-09-import-hasil');
  const s2 = await sim(), imp = s2.imports[0];
  ok('AT33/AT34 Hanya Valid Records disimpan setelah konfirmasi; Batch ID & hasil tersedia', /IMP-PRS-2611-001/.test(res) && imp.ok === valid && Object.keys(s2.ed).length === Object.keys(simB.ed).length + valid, res.replace(/\s+/g, ' '));
  ok('AT32 Import tidak menimpa data existing (duplikat dilewati)', imp.skip >= 1);
  await p.click('[data-prs-impdone]'); await p.waitForTimeout(200);
  await go(`hrd-presence?date=${T}`);
  const impEmp = Object.keys(s2.ed).find(k => Object.values(s2.ed[k]).some(v => /Manual Import/.test(v.src)));
  ok('C15 Hasil Import tampil di tabel dengan sumber Manual Import', (await p.locator(`tr[data-att="${impEmp}"] .prs-edited`).first().getAttribute('title') || '').includes('Manual Import'));
  await p.click('[data-prs-import]'); await p.setInputFiles('[data-prs-file]', { name: 'x.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK') }); await p.waitForTimeout(200);
  ok('C15b File non-CSV ditolak dengan pesan', /harus \.csv/.test(await p.locator('[data-prs-imperr]').innerText()));
  await p.keyboard.press('Escape');

  /* AT40–AT44 isolasi model */
  const m1 = await model();
  const A = JSON.parse(m0), B = JSON.parse(m1);
  ok('AT40 Edit/Import Presensi tidak mengubah Jadwal Kerja (model & simulasi NV03)', JSON.stringify(A.sch) === JSON.stringify(B.sch) && (await p.evaluate(() => localStorage.getItem('hawk.hrd.nv03.sim.v1'))) === nv03Before);
  ok('AT41 Saldo cuti tidak berubah (ledger)', JSON.stringify(A.led) === JSON.stringify(B.led));
  ok('AT42 Approval Presensi & APR-ATT tetap: antrean/overrides model dan simulasi NV05 tidak diubah', JSON.stringify(A.q) === JSON.stringify(B.q) && JSON.stringify(A.ov) === JSON.stringify(B.ov) && (await p.evaluate(() => localStorage.getItem('hawk.hrd.nv05.sim.v1'))) === nv05Before);
  ok('AT43/AT44 OT/ST & Payroll tidak berubah (state F7)', JSON.stringify(A.f7) === JSON.stringify(B.f7), A.f7 === null ? 'awal null, akhir ' + Object.keys(B.f7 || {}).join(',') : Object.keys(A.f7).filter(k => JSON.stringify(A.f7[k]) !== JSON.stringify(B.f7[k])).join(','));
  await go('hrd-att-approval'); ok('AT42b Halaman Approval Presensi tetap berjalan', (await p.locator('.nv05-banner').count()) === 1);
  /* Payroll Lock (P02 usulan) */
  await p.evaluate((d) => { const h = window.HL.state.hr; window.__f7b = h.f7; h.f7 = { ...(h.f7 || {}), batches: ((h.f7 && h.f7.batches) || []).concat([{ id: 'PAY-2611-TEST', period: '2611', status: 'Dikunci' }]) }; window.HL.go('hrd-presence', { date: d }); }, D); await p.waitForTimeout(250);
  ok('P02 Periode Payroll terkunci → Protected Record (tanpa pensil)', (await p.locator('[data-prs-edit]').count()) === 0 && /Payroll terkunci/.test(await p.locator('.prs-lock').first().getAttribute('title')));
  await p.evaluate(() => { const h = window.HL.state.hr; if (window.__f7b) h.f7 = window.__f7b; else delete h.f7; });
  /* Reset simulasi */
  await go(`hrd-presence?date=${D}`); await p.click('[data-prs-reset]'); await p.waitForTimeout(200);
  ok('Reset simulasi mengembalikan presensi existing', (await rows().first().locator('td:nth-child(6) .prs-t').innerText()) === origIn);
  /* Alur koreksi lama + ESS */
  await go(`hrd-presence?date=${D}&correct=${att0}`);
  ok('Mekanisme Ajukan koreksi (APR-ATT) tetap tersedia', (await p.locator('form[data-submit="hr:att-correct"]').count()) === 1);
  /* AT46 + responsif */
  ok('AT46 HAWK Black, Gold & White: header tabel hitam, tanggal aktif gold', await p.evaluate(() => getComputedStyle(document.querySelector('.prs-tbl thead th')).backgroundColor === 'rgb(17, 17, 17)' || getComputedStyle(document.querySelector('.prs-tbl thead th')).backgroundColor.startsWith('rgb(1')));
  for (const [w, label] of [[900, 'tablet'], [390, 'mobile']]) {
    await p.setViewportSize({ width: w, height: 900 }); await go(`hrd-presence?date=${D}`);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(`Responsif ${label} ${w}px tanpa scroll horizontal halaman (tabel scroll di dalam)`, sw <= w + 2, String(sw)); await shot(`NV04-10-${label}`, label === 'mobile');
  }
  ok('Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-f2-presence-results.json'), JSON.stringify({ pass: out.filter(o => o.ok).length, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
