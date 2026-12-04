/* NP-HAWK-HRD-F2-NV03-001 v1.1 · Jadwal Kerja Enhancement (Demo Mode, simulasi lapisan UI).
   python3 -m http.server 8811 (root repo) lalu node tests/hawk-live/hrd-f2-schedule.e2e.js
   SHOT=<folder> menyimpan screenshot bukti. Hari demo = 2026-11-13, jadi H+1 = 2026-11-14. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOT = process.env.SHOT || '';
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const go = async (h) => { await p.goto(BASE + 'hrd.html#' + h); await p.waitForTimeout(450); };
  const shot = async (n, full = false) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(250); };
  const status = () => p.locator('#view .status').innerText();
  const eff = (emp, d) => p.evaluate(([e, x]) => HL.NV03.eff(e, x), [emp, d]);
  const base = (emp, d) => p.evaluate(([e, x]) => { const s = HR2.scheduleOn(HL.state.hr, e, x); return s ? { shift: s.shift, off: s.off, id: s.id } : null; }, [emp, d]);
  const model = () => p.evaluate(() => JSON.stringify({ f2: HL.state.hr.f2, queue: HL.state.hr.queue, audit: HL.state.hr.audit.length, people: HL.state.hr.people.length }));
  const cell = (emp, d) => p.locator(`[data-nv03-cell="${emp}|${d}"]`);
  const mp = async (d) => +(await p.locator(`[data-nv03-mp="${d}"]`).innerText());
  const doCount = async (s) => +(await p.locator(`[data-nv03-do="${s}"]`).innerText());
  const dlg = () => p.locator('[data-nv03-dlg]');
  const pickCell = async (emp, d, v) => { await cell(emp, d).click(); await p.waitForTimeout(150); await p.locator(`[data-nv03-dlg] .nv03-pick:has(input[value="${v}"])`).click(); await p.waitForTimeout(80); await p.click('[data-nv03-apply]'); await p.waitForTimeout(250); };

  await p.goto(BASE + 'hrd.html#hrd-schedule'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await setRole('hrd');

  /* fixture: cuti existing APV-2611-002 (EMP-0041, 20 Nov) disetujui lewat workflow approval existing */
  const leave = await p.evaluate(() => {
    const q = HL.state.hr.queue.find(x => x.id === 'APV-2611-002');
    for (const r of ['outlet-spv', 'ops-manager', 'hrd']) { HL.prefs.role = r; try { while (q.status === 'Menunggu Persetujuan') HR.update(HL.state, 'decide', { id: q.id, decision: 'approve', role: r, by: 'Test' }); } catch (e) { /* coba role berikutnya */ } }
    HL.prefs.role = 'hrd'; localStorage.setItem('hawk.live.v1', JSON.stringify(HL.state));
    return { status: q.status, emp: q.emp, from: q.payload.from };
  });
  await setRole('hrd');

  /* A. Halaman & pemisahan data */
  await go('hrd-schedule');
  ok('A01 Judul F2-NV03 Jadwal Kerja + penanda SIMULASI', (await p.locator('.nv-tag').innerText()) === 'F2-NV03' && /SIMULASI/.test(await p.locator('.nv03-banner').innerText()));
  ok('A02 Tab Jadwal Harian, Jadwal Bulanan, Riwayat Jadwal', JSON.stringify(await p.locator('.nv03-tabs a').allInnerTexts()) === JSON.stringify(['Jadwal Harian', 'Jadwal Bulanan', 'Riwayat Jadwal']));
  ok('A03 Default tanggal = H+1 (2026-11-14)', (await p.locator('#filters [name=date]').inputValue()) === '2026-11-14');
  ok('A04 Filter Business Unit memakai referensi NV01 (6 BU + Unassigned)', JSON.stringify((await p.locator('#filters [name=bu] option').allInnerTexts()).slice(1)) === JSON.stringify(['Jaens Spa', 'Corporate / Office', 'Care Estate · Data Unavailable', 'Jaens Academy · Data Unavailable', 'J Fresh Laundry · Data Unavailable', 'Jaens Production · Data Unavailable', 'Unassigned']));
  ok('A05 Tidak ada tombol Edit per baris tabel utama', (await p.locator('#view .nv03-day tbody button:has-text("Edit")').count()) === 0);
  ok('A06 Fixture cuti disetujui via approval existing', leave.status === 'Disetujui', JSON.stringify(leave));
  await shot('NV03-10-harian');
  const before = await model();

  /* AT39–AT41 Individual Editing */
  await go('hrd-schedule?date=2026-11-20&outlet=OUT-UBD');
  await p.click('[data-nv03-detail="EMP-0001"]'); await p.waitForTimeout(200);
  const det = await dlg().innerText();
  ok('AT39 Klik nama membuka modal Detail Jadwal', (await p.locator('.nv03-detail').count()) === 1 && ['Employee ID', 'Business Unit', 'Position', 'Jenis Jadwal', 'Regular Day Off', 'Tanggal efektif', 'Penugasan tambahan', 'Perubahan jadwal berikutnya', 'Referensi PH dan cuti', 'Riwayat perubahan'].every(t => det.includes(t)));
  ok('AT39b Business Unit karyawan Spa = Jaens Spa (referensi NV01)', /Business Unit\s*Jaens Spa/.test(det));
  await shot('NV03-11-detail');
  ok('AT40a Tombol Ubah Jadwal tersedia untuk Manager HRD', (await p.locator('[data-nv03-edit]').count()) === 1 && !(await p.locator('[data-nv03-edit]').isDisabled()));
  await p.click('[data-nv03-edit]'); await p.waitForTimeout(150);
  ok('AT41a Form edit: Nama/Tanggal/Jadwal Saat Ini read-only, Shift dari Master Shift existing', (await p.locator('.nv03-edit input[readonly]').count()) >= 5 && JSON.stringify(await p.locator('[data-nv03-newv] option').evaluateAll(o => o.map(x => x.value))) === JSON.stringify(['Pagi', 'Sore', 'Malam', 'Kantor', 'DO']));
  await p.selectOption('[data-nv03-newv]', 'Pagi'); await p.waitForTimeout(80);
  ok('AT43a Jam masuk/pulang otomatis mengikuti Master Shift', (await p.locator('[data-nv03-in]').inputValue()) === '09:00' && (await p.locator('[data-nv03-out]').inputValue()) === '17:00');
  await shot('NV03-12-ubah-jadwal');
  await p.click('[data-nv03-editsave]'); await p.waitForTimeout(300);
  ok('AT41 Edit individual tersimpan langsung (D8)', /disimpan/.test(await status()) && (await eff('EMP-0001', '2026-11-20')) === 'Pagi', await status());
  ok('AT57 Edit satu hari tidak mengubah jadwal tetap', JSON.stringify(await base('EMP-0001', '2026-11-20')) === JSON.stringify(await base('EMP-0001', '2026-11-19')) && (await base('EMP-0001', '2026-11-20')).shift === 'Sore');
  ok('AT41b Baris tabel menampilkan jadwal baru + penanda simulasi', /Pagi[\s\S]*Diubah · simulasi/.test(await p.locator('#view .nv03-day tr:has-text("EMP-0001")').innerText()));

  /* H+1 di Individual Editing */
  await go('hrd-schedule?date=2026-11-13&outlet=OUT-UBD');
  await p.click('[data-nv03-detail="EMP-0001"]'); await p.waitForTimeout(150);
  ok('H01 Hari ini read-only: Ubah Jadwal nonaktif', await p.locator('[data-nv03-edit]').isDisabled() && (await p.locator('[data-nv03-locked]').count()) === 1);
  await p.click('[data-nv03-dlg] .nv05-df [data-nv03-close]');

  /* AT40 / AT60 Role Access */
  await setRole('owner'); await go('hrd-schedule?date=2026-11-20&outlet=OUT-UBD');
  await p.click('[data-nv03-detail="EMP-0001"]'); await p.waitForTimeout(150);
  ok('AT40 Owner (lihat saja): tidak ada tombol Ubah Jadwal', (await p.locator('[data-nv03-edit]').count()) === 0);
  await p.click('[data-nv03-dlg] .nv05-df [data-nv03-close]');
  ok('AT60a Owner tidak punya checkbox / Atur Jadwal Kerja', (await p.locator('[data-nv03-pick], [data-nv03-all], .nv03-atur').count()) === 0);
  await go('hrd-schedule?tab=bulanan&month=2026-11&outlet=OUT-UBD');
  ok('AT60b Owner: cell bulanan tidak dapat diklik (tanpa bypass)', (await p.locator('[data-nv03-cell]').count()) === 0 && (await p.locator('.nv03-grid tbody tr').count()) > 0);
  const bypass = await p.evaluate(() => { try { localStorage.getItem('x'); } catch (e) { /* */ } return document.querySelectorAll('[data-nv03-savebar]').length; });
  ok('AT60c Owner tanpa tombol Simpan Jadwal', bypass === 0);
  await setRole('outlet-spv'); await go('hrd-schedule?tab=bulanan&month=2026-11');
  const spv = await p.evaluate(() => HR.people(HL.state.hr, 'outlet-spv').map(x => x.id));
  const spvRows = (await p.locator('.nv03-pager').count()) ? spv.length : await p.locator('.nv03-grid tbody tr').count();
  ok('AT60d Supervisor Spa Ubud: hanya tim dalam cakupan role existing yang tampil & dapat diedit', spvRows === spv.length && (await p.locator('[data-nv03-cell]').count()) > 0 && (await cell('EMP-0007', '2026-11-20').count()) === 0 && !spv.includes('EMP-0007'), `${spv.length} karyawan dalam cakupan`);
  await setRole('hrd');

  /* AT42–AT46 Direct Cell Editing */
  await go('hrd-schedule?tab=bulanan&month=2026-11&outlet=OUT-UBD');
  ok('A07 Kalender bulanan 1–30 Nov, sticky kolom karyawan + header, Total Manpower Harian', (await p.locator('.nv03-grid thead th').count()) === 33 && (await p.locator('.nv03-grid .nv03-stick').count()) > 2 && (await p.locator('.nv03-total').count()) === 1);
  ok('H02 Cell hari ini & lampau tidak dapat diklik', (await cell('EMP-0002', '2026-11-13').count()) === 0 && (await cell('EMP-0002', '2026-11-05').count()) === 0 && (await cell('EMP-0002', '2026-11-14').count()) === 1);
  const orig = await eff('EMP-0002', '2026-11-18'), mp0 = await mp('2026-11-18');
  await cell('EMP-0002', '2026-11-18').click(); await p.waitForTimeout(150);
  ok('AT42 Klik cell membuka pilihan Master Shift existing + DO', (await p.locator('.nv03-celldlg').count()) === 1 && JSON.stringify(await p.locator('.nv03-celldlg .nv03-pick input').evaluateAll(o => o.map(x => x.value))) === JSON.stringify(['Pagi', 'Sore', 'Malam', 'Kantor', 'DO']));
  await shot('NV03-20-pilih-shift');
  await p.locator('.nv03-celldlg .nv03-pick:has(input[value="Sore"])').click(); await p.waitForTimeout(80);
  ok('AT43 Jam kerja mengikuti shift baru', (await p.locator('[data-nv03-in]').inputValue()) === '13:00' && (await p.locator('[data-nv03-out]').inputValue()) === '21:00');
  await p.click('[data-nv03-apply]'); await p.waitForTimeout(250);
  const c1 = cell('EMP-0002', '2026-11-18').locator('.nv03-cell');
  ok('AT43b Cell menampilkan shift baru dengan warna Master Shift', (await c1.innerText()).startsWith('Sore') && /nv03-s-sore/.test(await c1.getAttribute('class')), `${orig} → Sore`);
  ok('AT44 Cell punya indikator belum disimpan + bar Batal/Simpan', /nv03-draft/.test(await c1.getAttribute('class')) && (await p.locator('[data-nv03-savebar]').count()) === 1 && (await p.locator('[data-nv03-draftcount]').innerText()) === '1');
  ok('AT44b Belum tersimpan ke simulasi (tidak permanen saat dipilih)', await p.evaluate(() => !HL.NV03.load().ov['EMP-0002|2026-11-18']));
  await shot('NV03-21-belum-disimpan');
  await p.click('[data-nv03-cancel]'); await p.waitForTimeout(250);
  ok('AT46 Batal Perubahan mengembalikan jadwal sebelumnya', (await eff('EMP-0002', '2026-11-18')) === orig && (await p.locator('[data-nv03-savebar]').count()) === 0 && (await mp('2026-11-18')) === mp0);

  /* AT45 Simpan + konfirmasi perpindahan periode */
  await pickCell('EMP-0002', '2026-11-18', 'Kantor');
  await p.selectOption('#filters [name=month]', '2026-12'); await p.waitForTimeout(250);
  ok('AT45a Ganti periode dengan perubahan belum disimpan → konfirmasi', (await p.locator('.nv03-guard').count()) === 1 && (await p.locator('#filters [name=month]').inputValue()) === '2026-11');
  await p.click('.nv03-guard [data-nv03-close]'); await p.waitForTimeout(150);
  await p.locator('.sidebar a[href="#hrd-presence"]').first().click().catch(() => {}); await p.waitForTimeout(250);
  ok('AT45b Pindah halaman dengan perubahan belum disimpan → konfirmasi, perubahan tidak hilang', (await p.locator('.nv03-guard').count()) === 1 && p.url().includes('hrd-schedule'));
  await p.click('.nv03-guard [data-nv03-close]'); await p.waitForTimeout(150);
  await p.click('[data-nv03-save]'); await p.waitForTimeout(200);
  ok('AT45c Simpan Jadwal menampilkan pratinjau validasi', /Valid/.test(await p.locator('.nv03-savedlg').innerText()));
  await p.click('[data-nv03-commit]'); await p.waitForTimeout(300);
  ok('AT45 Simpan Jadwal tersimpan sesuai validasi', (await eff('EMP-0002', '2026-11-18')) === 'Kantor' && /disimpan/.test(await status()) && (await p.locator('[data-nv03-savebar]').count()) === 0);
  ok('AT58 Jadwal Harian dan Bulanan konsisten', await (async () => { await go('hrd-schedule?date=2026-11-18&outlet=OUT-UBD'); return /Kantor/.test(await p.locator('#view .nv03-day tr:has-text("EMP-0002")').innerText()); })());

  /* AT51–AT53 Pindah Day Off (8 Des DO → shift, 10 Des shift → DO pola NP; data demo memakai Regular DO karyawan) */
  await go('hrd-schedule?tab=bulanan&month=2026-12&outlet=OUT-UBD');
  const days = await p.evaluate(() => { const out = []; for (let d = 1; d <= 31; d++) { const x = `2026-12-${String(d).padStart(2, '0')}`; out.push([x, HL.NV03.eff('EMP-0001', x)]); } return out; });
  const dOff = days.find(([x, v]) => v === 'DO' && x >= '2026-12-05' && x <= '2026-12-20')[0];
  const dWork = days.find(([x, v]) => v !== 'DO' && x > dOff && !['2026-12-24', '2026-12-25'].includes(x))[0];
  const rdo0 = await base('EMP-0001', dOff);
  const mpA = await mp(dOff), mpB = await mp(dWork), bal0 = await doCount('Balanced'), kur0 = await doCount('Kurang DO');
  await pickCell('EMP-0001', dOff, 'Pagi');
  ok('AT52a Day Off Monitoring menyesuaikan (DO berkurang → Kurang DO)', (await doCount('Kurang DO')) === kur0 + 1 && (await doCount('Balanced')) === bal0 - 1);
  await pickCell('EMP-0001', dWork, 'DO');
  ok('AT52 DO dipindah: Day Off Monitoring kembali Balanced', (await doCount('Balanced')) === bal0 && (await doCount('Kurang DO')) === kur0);
  ok('AT53 Total Manpower Harian menyesuaikan kedua tanggal', (await mp(dOff)) === mpA + 1 && (await mp(dWork)) === mpB - 1, `${dOff}: ${mpA}→${await mp(dOff)} · ${dWork}: ${mpB}→${await mp(dWork)}`);
  await shot('NV03-30-pindah-do', true);
  await p.click('[data-nv03-save]'); await p.waitForTimeout(200);
  ok('AT51a Pratinjau kedua tanggal + Reason wajib untuk pindah DO', (await p.locator('.nv03-savedlg tbody tr').count()) === 2 && /wajib/.test(await p.locator('.nv03-savedlg').innerText()));
  await shot('NV03-31-simpan-pindah-do');
  await p.click('[data-nv03-commit]'); await p.waitForTimeout(150);
  ok('AT51b Tanpa Reason ditolak', !(await p.locator('.nv03-savedlg [data-nv03-err]').isHidden()));
  await p.fill('[data-nv03-reason]', 'Kebutuhan operasional akhir pekan'); await p.click('[data-nv03-commit]'); await p.waitForTimeout(300);
  ok('AT51 Pindah DO tersimpan, Regular DO permanen tidak berubah', (await eff('EMP-0001', dOff)) === 'Pagi' && (await eff('EMP-0001', dWork)) === 'DO' && JSON.stringify(await base('EMP-0001', dOff)) === JSON.stringify(rdo0));

  /* AT54–AT55 Public Holiday */
  const ph0 = +(await p.locator('[data-nv03-phwork="2026-12-25"]').innerText());
  const was25 = await eff('EMP-0003', '2026-12-25');
  await pickCell('EMP-0003', '2026-12-25', was25 === 'DO' ? 'Pagi' : 'DO');
  const ph1 = +(await p.locator('[data-nv03-phwork="2026-12-25"]').innerText());
  ok('AT54 Public Holiday Monitoring menyesuaikan perubahan', ph1 === ph0 + (was25 === 'DO' ? 1 : -1), `${ph0} → ${ph1}`);
  ok('AT55 Referensi PH tidak hilang setelah edit shift', (await cell('EMP-0003', '2026-12-25').locator('.nv03-ph').count()) === 1);
  ok('AT54b PH per agama = Data Unavailable', /Data Unavailable/.test(await p.locator('[data-nv03-phmon]').innerText()));
  await p.click('[data-nv03-cancel]'); await p.waitForTimeout(200);

  /* AT56 Cuti disetujui terlindungi */
  await go(`hrd-schedule?tab=bulanan&month=2026-11&q=${leave.emp}`);
  await cell(leave.emp, leave.from).click(); await p.waitForTimeout(150);
  await p.locator('.nv03-celldlg .nv03-pick:has(input[value="DO"])').click(); await p.waitForTimeout(80);
  await p.click('[data-nv03-apply]'); await p.waitForTimeout(150);
  ok('AT56 Cuti disetujui tidak dapat diubah / dihapus lewat jadwal', !(await p.locator('.nv03-celldlg [data-nv03-err]').isHidden()) && /Cuti disetujui/.test(await p.locator('.nv03-celldlg').innerText()));
  await p.click('.nv03-celldlg .nv05-df [data-nv03-close]');
  ok('AT56b Status cuti di model tetap Disetujui', await p.evaluate(() => HL.state.hr.queue.find(q => q.id === 'APV-2611-002').status === 'Disetujui'));

  /* AT47–AT50 Bulk Editing */
  await go('hrd-schedule?date=2026-11-20&outlet=OUT-UBD');
  const all = await p.evaluate(() => HR.people(HL.state.hr, 'hrd').filter(x => x.placement.location === 'OUT-UBD').length);
  await p.check('[data-nv03-all]'); await p.waitForTimeout(150);
  ok('AT47a Select All memilih seluruh hasil filter (bukan hanya halaman)', +(await p.locator('[data-nv03-selcount]').innerText()) === all && all > (await p.locator('[data-nv03-pick]').count()), `${all} dipilih`);
  await p.selectOption('#filters [name=outlet]', 'OUT-SHT'); await p.waitForTimeout(300);
  ok('AT47b Pilihan dikosongkan saat filter berubah', (await p.locator('[data-nv03-selcount]').innerText()) === '0');
  await go('hrd-schedule?date=2026-11-20&outlet=OUT-UBD');
  await go('hrd-schedule?date=2026-11-20&outlet=OUT-SHT');
  const picks = ['EMP-0007', leave.emp];
  for (let pg = 1; pg <= 3; pg++) {
    for (const e of picks) { const b = p.locator(`[data-nv03-pick="${e}"]`); if (await b.count()) await b.check(); }
    if ((await p.evaluate(() => HL.NV03.sel().size)) === picks.length) break;
    await go(`hrd-schedule?tab=harian&date=2026-11-20&outlet=OUT-SHT&page=${pg + 1}`);
  }
  const selNow = await p.evaluate(() => [...HL.NV03.sel()]);
  await p.click('.nv03-atur > summary'); await p.click('[data-nv03-bulk]'); await p.waitForTimeout(200);
  ok('AT47c Atur Jadwal Shift menampilkan jumlah karyawan terpilih', (await p.locator('[data-nv03-bulkn]').innerText()).startsWith(`${selNow.length} karyawan`), selNow.join(','));
  await p.fill('[data-nv03-bulkform] [name=from]', '2026-11-13'); await p.fill('[data-nv03-bulkform] [name=reason]', 'Penyesuaian jadwal event'); await p.click('[data-nv03-bulkpreview]'); await p.waitForTimeout(150);
  ok('H03 Bulk: Mulai Tanggal hari ini ditolak (H+1)', /H\+1/.test(await p.locator('.nv03-bulkdlg [data-nv03-err]').innerText()) && await p.locator('[data-nv03-bulksave]').isDisabled());
  await p.fill('[data-nv03-bulkform] [name=from]', '2026-11-16'); await p.fill('[data-nv03-bulkform] [name=to]', '2026-11-22'); await p.fill('[data-nv03-bulkform] [name=reason]', '');
  await p.click('[data-nv03-bulkpreview]'); await p.waitForTimeout(150);
  ok('D9 Bulk: Reason wajib', /Reason wajib/.test(await p.locator('.nv03-bulkdlg [data-nv03-err]').innerText()));
  await p.fill('[data-nv03-bulkform] [name=reason]', 'Penyesuaian jadwal event'); await p.selectOption('[data-nv03-bulkform] [name=v]', 'Malam');
  ok('AT48 Rentang tanggal & jam kerja otomatis', (await p.locator('[data-nv03-jam]').inputValue()) === '17:00–22:00');
  await p.click('[data-nv03-bulkpreview]'); await p.waitForTimeout(250);
  const n = async (k) => +(await p.locator(`[data-nv03-${k}]`).innerText());
  const tot = await n('total'), val = await n('valid'), con = await n('conflict'), pro = await n('protected');
  ok('AT49 Preview: total, Valid, Conflict, Protected + jadwal sebelum/sesudah', tot === selNow.length * 7 && val > 0 && pro > 0 && /Jadwal sebelumnya/.test(await p.locator('[data-nv03-bulkprev]').innerText()), `total ${tot} · valid ${val} · conflict ${con} · protected ${pro}`);
  const protTxt = await p.locator('[data-nv03-bulkprev]').innerText();
  ok('AT50a Protected: Regular DO dan cuti disetujui tidak ditimpa', /Regular Day Off/.test(protTxt) && (!picks.includes(leave.emp) || /Cuti disetujui/.test(protTxt)));
  await shot('NV03-40-bulk-preview');
  const doDates = await p.evaluate((emps) => { const o = []; emps.forEach(e => { for (let d = 16; d <= 22; d++) { const x = `2026-11-${d}`; if (HL.NV03.eff(e, x) === 'DO') o.push([e, x]); } }); return o; }, selNow);
  await p.click('[data-nv03-bulksave]'); await p.waitForTimeout(300);
  ok('AT50b Hasil penyimpanan: hanya Valid Records', +(await p.locator('[data-nv03-done]').innerText()) === val);
  await shot('NV03-41-bulk-hasil');
  await p.click('.nv03-bulkdlg [data-nv03-close]'); await p.waitForTimeout(250);
  const after = await p.evaluate(([emps, dd]) => ({ malam: emps.map(e => HL.NV03.eff(e, '2026-11-17')), dos: dd.map(([e, x]) => HL.NV03.eff(e, x)), others: HL.NV03.eff('EMP-0002', '2026-11-17') }), [selNow, doDates]);
  ok('AT50 Protected Records (DO) tetap, karyawan lain tidak tersentuh', after.dos.every(v => v === 'DO') && after.others !== 'Malam');
  ok('AT47 Bulk hanya berlaku pada karyawan terpilih', await p.evaluate(([emps]) => Object.keys(HL.NV03.load().ov).filter(k => HL.NV03.load().ov[k].kind === 'bulk').every(k => emps.includes(k.split('|')[0])), [selNow]));
  ok('AT50c Cuti disetujui tidak ditimpa bulk', (await eff(leave.emp, leave.from)) !== 'Malam');

  /* AT59 Riwayat */
  await go('hrd-schedule?tab=riwayat');
  const hist = await p.locator('#view').innerText();
  ok('AT59 Riwayat Jadwal mencatat perubahan (Changed By, Reason, jenis)', /Edit individual/.test(hist) && /Pindah DO/.test(hist) && /Atur Jadwal Shift/.test(hist) && /Kebutuhan operasional akhir pekan/.test(hist) && /Manager HRD|Demo|Made/.test(hist));
  await shot('NV03-50-riwayat');

  /* AT61–AT62 Isolasi data */
  const afterSim = await model();
  ok('AT61/62 Simulasi tidak mengubah state model (jadwal, presensi, cuti, approval, payroll)', afterSim === before);
  ok('AT61b Presensi tetap membaca jadwal tetap existing', await p.evaluate(() => HR2.attendance(HL.state.hr, 'EMP-0004', '2026-11-12').shift === HR2.scheduleOn(HL.state.hr, 'EMP-0004', '2026-11-12').shift));

  /* Atur Jadwal Tetap & Penugasan Tambahan (aksi existing) */
  await go('hrd-schedule?atur=tetap&emp=EMP-0007');
  ok('T01 Atur Jadwal Tetap: pratinjau sebelum/sesudah + pola hari kerja', /Jadwal sebelumnya[\s\S]*libur/.test(await p.locator('[data-nv03-tetap-preview]').innerText()));
  await shot('NV03-60-atur-jadwal-tetap');
  const fa = p.locator('form[data-nv03-assign]');
  await fa.locator('[name=emp]').selectOption('EMP-0007'); await fa.locator('[name=date]').fill('2026-11-10');
  const under = await fa.locator('[name=date]').evaluate(e => e.validity.rangeUnderflow);
  await fa.locator('[name=date]').evaluate(e => e.removeAttribute('min')); await fa.locator('button').click(); await p.waitForTimeout(250);
  ok('T02 Penugasan Tambahan tanggal lampau ditolak di halaman ini (H+1, model tidak diubah)', under && /H\+1/.test(await status()) && await p.evaluate(() => !HL.state.hr.f2.schedules.some(s => s.emp === 'EMP-0007' && s.kind === 'tambahan' && s.from === '2026-11-10')), await status());
  await go('hrd-schedule?atur=tambahan');
  await fa.locator('[name=emp]').selectOption('EMP-0007'); await fa.locator('[name=date]').fill('2026-11-21'); await fa.locator('[name=shift]').selectOption('Malam'); await fa.locator('[name=outlet]').selectOption('OUT-UBD'); await fa.locator('button').click(); await p.waitForTimeout(250);
  const asg = await p.evaluate(() => HL.state.hr.f2.schedules.find(s => s.emp === 'EMP-0007' && s.kind === 'tambahan' && s.from === '2026-11-21'));
  ok('T03 Penugasan Tambahan H+1 tetap memakai aksi existing (cek konflik, outlet tujuan, histori)', !!asg || /Konflik/.test(await status()), await status());

  /* Mobile */
  await p.setViewportSize({ width: 390, height: 844 });
  await go('hrd-schedule?tab=bulanan&month=2026-12&outlet=OUT-UBD');
  ok('M01 Mobile: grid bulanan scroll horizontal tanpa scroll halaman', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.querySelector('.nv03-gridwrap').scrollWidth > document.querySelector('.nv03-gridwrap').clientWidth));
  await shot('NV03-70-mobile');
  await p.setViewportSize({ width: 1440, height: 1000 });

  ok('AT63 Tidak ada error JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'hrd-f2-schedule-results.json'), JSON.stringify(out, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
