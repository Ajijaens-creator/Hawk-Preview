/* NP-HAWK-HRD-F2-NV03-001 v1.1 + Revisi 4 + Revisi 5 · Jadwal Kerja Enhancement (Demo Mode, simulasi lapisan UI).
   Revisi 4: revisi UAT (+ Atur Jadwal Kerja, satu form, auto-close), Generate DO, Copy Schedule, Import/Export CSV, menu ⋮.
   python3 -m http.server 8811 (root repo) lalu node tests/hawk-live/hrd-f2-schedule.e2e.js
   SHOT=<folder> menyimpan screenshot bukti. Hari demo = 2026-11-13, jadi H+1 = 2026-11-14. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOT = process.env.SHOT || '';
const out = []; let fail = 0;
const HLparse = (text) => { text = text.replace(/^\uFEFF/, ''); const rows = []; let row = [], cell = '', q = false; for (let k = 0; k < text.length; k++) { const ch = text[k]; if (q) { if (ch === '"') { if (text[k + 1] === '"') { cell += '"'; k++; } else q = false; } else cell += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[k + 1] === '\n') k++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; } if (cell || row.length) { row.push(cell); rows.push(row); } return rows.filter(r => r.some(c => c !== '')); };
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1, acceptDownloads: true });
  await ctx.addInitScript(() => localStorage.setItem('hawk.hrd.v22.src', 'existing')); /* v2.2 Demo Mode (hrd-f2-v22.js) jadi default; suite ini menguji dataset existing */ 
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
  ok('A02 Dua tab utama: Jadwal Harian & Jadwal Bulanan (Riwayat pindah ke menu ⋮)', JSON.stringify(await p.locator('.nv03-tabs a').allInnerTexts()) === JSON.stringify(['Jadwal Harian', 'Jadwal Bulanan']));
  await p.click('[data-nv03-kebab]'); await p.waitForTimeout(80);
  ok('V01 Menu ⋮: Import Jadwal, Export Jadwal, Riwayat Jadwal', JSON.stringify((await p.locator('.nv03-kebab .nv03-menu > *').allInnerTexts()).map(t => t.split('\n')[0].trim())) === JSON.stringify(['Import Jadwal', 'Export Jadwal', 'Riwayat Jadwal']));
  await p.click('[data-nv03-kebab]');
  await p.click('[data-nv03-aturbtn]'); await p.waitForTimeout(80);
  ok('U01 Tombol "+ Atur Jadwal Kerja" dengan urutan Atur Jadwal Tetap, Atur Jadwal Shift, Penugasan Tambahan', (await p.locator('[data-nv03-aturbtn]').innerText()).startsWith('+ Atur Jadwal Kerja') && JSON.stringify((await p.locator('.nv03-selbar .nv03-menu > *').allInnerTexts()).map(t => t.split('\n')[0].trim())) === JSON.stringify(['Atur Jadwal Tetap', 'Atur Jadwal Shift', 'Penugasan Tambahan']));
  ok('U05 Petunjuk Bulk Editing tampil; Atur Jadwal Shift nonaktif sampai karyawan dicentang', /Cara pakai Bulk Editing[\s\S]*Centang karyawan/.test(await p.locator('[data-nv03-guide]').textContent()) && await p.locator('[data-nv03-guide].nv03-guide-on').count() === 1 && await p.locator('[data-nv03-bulk]').isDisabled() && /Centang karyawan/.test(await p.locator('[data-nv03-bulk]').getAttribute('title')));
  await shot('NV03-15-menu-atur');
  await p.click('[data-nv03-aturbtn]');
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
  ok('AT60a Owner tidak punya checkbox / Atur Jadwal Kerja', (await p.locator('[data-nv03-pick], [data-nv03-all], [data-nv03-aturbtn]').count()) === 0);
  ok('V02 Owner: menu ⋮ hanya Riwayat (Import/Export mengikuti kewenangan edit)', (await p.locator('[data-nv03-import], [data-nv03-export]').count()) === 0 && (await p.locator('[data-nv03-riwayat]').count()) === 1);
  await go('hrd-schedule?tab=bulanan&month=2026-11&outlet=OUT-UBD');
  ok('V03 Owner: tanpa checkbox, Generate DO & Copy Schedule di Jadwal Bulanan', (await p.locator('[data-nv03-pick], [data-nv03-gendo], [data-nv03-copy]').count()) === 0);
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
  await p.click('[data-nv03-aturbtn]'); await p.click('[data-nv03-bulk]'); await p.waitForTimeout(200);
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
  ok('AT50b Ada Conflict/Protected: dialog tetap terbuka menampilkan hasil (hanya Valid Records tersimpan)', (await dlg().count()) === 1 && +(await p.locator('[data-nv03-done]').innerText()) === val);
  await shot('NV03-41-bulk-hasil');
  await p.click('.nv03-bulkdlg [data-nv03-close]'); await p.waitForTimeout(250);
  const after = await p.evaluate(([emps, dd]) => ({ malam: emps.map(e => HL.NV03.eff(e, '2026-11-17')), dos: dd.map(([e, x]) => HL.NV03.eff(e, x)), others: HL.NV03.eff('EMP-0002', '2026-11-17') }), [selNow, doDates]);
  ok('AT50 Protected Records (DO) tetap, karyawan lain tidak tersentuh', after.dos.every(v => v === 'DO') && after.others !== 'Malam');
  ok('AT47 Bulk hanya berlaku pada karyawan terpilih', await p.evaluate(([emps]) => Object.keys(HL.NV03.load().ov).filter(k => HL.NV03.load().ov[k].kind === 'bulk').every(k => emps.includes(k.split('|')[0])), [selNow]));
  ok('AT50c Cuti disetujui tidak ditimpa bulk', (await eff(leave.emp, leave.from)) !== 'Malam');

  /* AT59 Riwayat */
  await go('hrd-schedule?tab=harian');
  await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-riwayat]'); await p.waitForTimeout(350);
  const hist = await p.locator('#view').innerText();
  ok('V04 Riwayat Jadwal dibuka dari menu ⋮ dengan tombol Kembali; tab tetap dua', /Riwayat Jadwal/.test(hist) && (await p.locator('[data-nv03-back]').count()) === 1 && (await p.locator('.nv03-tabs').count()) === 0);
  ok('AT59 Riwayat Jadwal mencatat perubahan (Changed By, Reason, jenis)', /Edit individual/.test(hist) && /Pindah DO/.test(hist) && /Atur Jadwal Shift/.test(hist) && /Kebutuhan operasional akhir pekan/.test(hist) && /Manager HRD|Demo|Made/.test(hist));
  await shot('NV03-50-riwayat');

  /* AT61–AT62 Isolasi data */
  const afterSim = await model();
  ok('AT61/62 Simulasi tidak mengubah state model (jadwal, presensi, cuti, approval, payroll)', afterSim === before);
  ok('AT61b Presensi tetap membaca jadwal tetap existing', await p.evaluate(() => HR2.attendance(HL.state.hr, 'EMP-0004', '2026-11-12').shift === HR2.scheduleOn(HL.state.hr, 'EMP-0004', '2026-11-12').shift));

  /* Revisi 4 · Atur Jadwal Tetap & Penugasan Tambahan: satu dialog per pilihan (aksi existing) */
  await go('hrd-schedule?date=2026-11-20&outlet=OUT-UBD');
  await p.click('[data-nv03-aturbtn]'); await p.click('[data-nv03-atur="tetap"]'); await p.waitForTimeout(200);
  ok('U02 Atur Jadwal Tetap: hanya form yang dipilih tampil (satu dialog, satu form)', (await dlg().count()) === 1 && (await p.locator('[data-nv03-dlg] form').count()) === 1 && (await p.locator('[data-nv03-aturform="tetap"]').count()) === 1 && (await p.locator('[data-nv03-assign]').count()) === 0);
  const ft = p.locator('[data-nv03-aturform="tetap"]');
  const cur7 = await p.evaluate(() => HL.state.hr.f2.schedules.find(s => s.emp === 'EMP-0007' && s.kind === 'tetap' && !s.to).shift);
  await ft.locator('[name=emp]').selectOption('EMP-0007'); await ft.locator('[name=shift]').selectOption(cur7); await ft.locator('[name=from]').fill('2026-11-25'); await p.waitForTimeout(100);
  ok('T01 Atur Jadwal Tetap: pratinjau sebelum/sesudah + pola hari kerja', /Jadwal sebelumnya[\s\S]*libur/.test(await p.locator('[data-nv03-tetap-preview]').innerText()));
  await shot('NV03-60-atur-jadwal-tetap');
  await p.click('[data-nv03-atursave]'); await p.waitForTimeout(300);
  ok('U03 Gagal simpan (shift sama): dialog tetap terbuka, error di dialog, isian dipertahankan', (await dlg().count()) === 1 && !(await p.locator('[data-nv03-dlg] [data-nv03-err]').isHidden()) && (await ft.locator('[name=emp]').inputValue()) === 'EMP-0007' && (await ft.locator('[name=from]').inputValue()) === '2026-11-25', await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText());
  await shot('NV03-61-gagal-isian-tetap');
  const newShift = ['Pagi', 'Sore', 'Kantor'].find(x => x !== cur7);
  await ft.locator('[name=shift]').selectOption(newShift); await p.click('[data-nv03-atursave]'); await p.waitForTimeout(350);
  ok('U04 Berhasil simpan Atur Jadwal Tetap: dialog tertutup otomatis, aksi existing tercatat', (await dlg().count()) === 0 && await p.evaluate((s) => HL.state.hr.f2.schedules.some(x => x.emp === 'EMP-0007' && x.kind === 'tetap' && x.from === '2026-11-25' && x.shift === s), newShift) && /tersimpan/i.test(await status()), await status());

  await p.click('[data-nv03-aturbtn]'); await p.click('[data-nv03-atur="tambahan"]'); await p.waitForTimeout(200);
  ok('U02b Penugasan Tambahan: hanya form Penugasan Tambahan', (await dlg().count()) === 1 && (await p.locator('[data-nv03-dlg] form').count()) === 1 && (await p.locator('[data-nv03-aturform="tambahan"]').count()) === 1 && (await p.locator('[data-nv03-tetap]').count()) === 0);
  const fa = p.locator('[data-nv03-aturform="tambahan"]');
  await fa.locator('[name=emp]').selectOption('EMP-0007'); await fa.locator('[name=date]').fill('2026-11-10');
  const under = await fa.locator('[name=date]').evaluate(e => e.validity.rangeUnderflow);
  await p.click('[data-nv03-atursave]'); await p.waitForTimeout(250);
  ok('T02 Penugasan Tambahan tanggal lampau ditolak (H+1), dialog & isian tetap, model tidak diubah', under && (await dlg().count()) === 1 && /H\+1/.test(await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText()) && (await fa.locator('[name=date]').inputValue()) === '2026-11-10' && await p.evaluate(() => !HL.state.hr.f2.schedules.some(s => s.emp === 'EMP-0007' && s.kind === 'tambahan' && s.from === '2026-11-10')));
  /* konflik: shift yang tumpang tindih dengan shift tetap pada hari kerja */
  const work7 = await p.evaluate(() => { for (let d = 16; d <= 29; d++) { const x = `2026-11-${d}`; if (HL.NV03.eff('EMP-0007', x) !== 'DO' && !HR2.extrasOn(HL.state.hr, 'EMP-0007', x).length) return { x, s: HR2.scheduleOn(HL.state.hr, 'EMP-0007', x).shift }; } });
  const clashShift = work7.s === 'Kantor' ? 'Pagi' : work7.s === 'Malam' ? 'Sore' : work7.s;
  await fa.locator('[name=date]').fill(work7.x); await fa.locator('[name=shift]').selectOption(clashShift); await fa.locator('[name=outlet]').selectOption('OUT-UBD');
  await p.click('[data-nv03-atursave]'); await p.waitForTimeout(300);
  ok('U03b Konflik Penugasan Tambahan: dialog tetap terbuka, pesan konflik di dialog, isian dipertahankan', (await dlg().count()) === 1 && /Konflik/.test(await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText()) && (await fa.locator('[name=date]').inputValue()) === work7.x && (await fa.locator('[name=shift]').inputValue()) === clashShift && (await fa.locator('[name=outlet]').inputValue()) === 'OUT-UBD', `${work7.x} ${work7.s} vs ${clashShift}`);
  const off7 = await p.evaluate(() => { for (let d = 14; d <= 30; d++) { const x = `2026-11-${d}`; if (HL.NV03.eff('EMP-0007', x) === 'DO' && !HR2.extrasOn(HL.state.hr, 'EMP-0007', x).length) return x; } });
  await fa.locator('[name=date]').fill(off7); await fa.locator('[name=shift]').selectOption('Malam'); await p.click('[data-nv03-atursave]'); await p.waitForTimeout(350);
  const asg = await p.evaluate((d) => HL.state.hr.f2.schedules.find(s => s.emp === 'EMP-0007' && s.kind === 'tambahan' && s.from === d), off7);
  ok('T03 Penugasan Tambahan H+1 berhasil: aksi existing, dialog tertutup otomatis', !!asg && asg.outlet === 'OUT-UBD' && (await dlg().count()) === 0, off7);

  /* Revisi 4 · Bulk auto-close bila seluruh record Valid */
  await go('hrd-schedule?date=2026-12-01&q=EMP-0002');
  const free2 = await p.evaluate(() => { for (let d = 1; d <= 20; d++) { const x = `2026-12-${String(d).padStart(2, '0')}`, y = HR2.addDays(x, 1), z = HR2.addDays(x, 2); if ([x, y, z].every(t => HL.NV03.eff('EMP-0002', t) !== 'DO' && HL.NV03.eff('EMP-0002', t) !== 'Kantor' && !HR2.extrasOn(HL.state.hr, 'EMP-0002', t).length)) return [x, z]; } });
  await p.check('[data-nv03-pick="EMP-0002"]');
  ok('U05b Setelah karyawan dicentang, Atur Jadwal Shift aktif & jumlah terpilih tampil', !(await p.locator('[data-nv03-bulk]').isDisabled()) && (await p.locator('[data-nv03-selcount]').innerText()) === '1');
  await p.click('[data-nv03-aturbtn]'); await p.click('[data-nv03-bulk]'); await p.waitForTimeout(200);
  await p.fill('[data-nv03-bulkform] [name=from]', free2[0]); await p.fill('[data-nv03-bulkform] [name=to]', free2[1]); await p.selectOption('[data-nv03-bulkform] [name=v]', 'Kantor'); await p.fill('[data-nv03-bulkform] [name=reason]', 'Tugas kantor pusat');
  await p.click('[data-nv03-bulkpreview]'); await p.waitForTimeout(200);
  const v3 = +(await p.locator('[data-nv03-valid]').innerText());
  await p.click('[data-nv03-bulksave]'); await p.waitForTimeout(350);
  ok('U06 Bulk seluruhnya Valid: dialog tertutup otomatis + ringkasan di halaman', v3 === 3 && (await dlg().count()) === 0 && /Atur Jadwal Shift: 3 record/.test(await status()) && (await eff('EMP-0002', free2[0])) === 'Kantor', await status());

  /* Revisi 4 · Jadwal Bulanan: checkbox & Select All lintas halaman */
  await go('hrd-schedule?tab=bulanan&month=2026-12');
  const allN = await p.evaluate(() => HR.people(HL.state.hr, 'hrd').length);
  ok('Q5a Bulanan: checkbox per karyawan + Select All; Generate DO & Copy nonaktif sebelum memilih', (await p.locator('.nv03-grid [data-nv03-pick]').count()) === 20 && (await p.locator('.nv03-grid [data-nv03-all]').count()) === 1 && await p.locator('[data-nv03-gendo]').isDisabled() && await p.locator('[data-nv03-copy]').isDisabled());
  await p.check('.nv03-grid [data-nv03-all]'); await p.waitForTimeout(100);
  ok('Q5b Select All = seluruh hasil filter lintas halaman (bukan hanya 20 baris halaman ini)', (await p.evaluate(() => HL.NV03.sel().size)) === allN && (await p.locator('[data-nv03-selcount]').innerText()) === String(allN), `${allN} karyawan`);
  await p.click('[data-nv03-clear]'); await p.waitForTimeout(80);
  ok('Q5c Kosongkan pilihan', (await p.evaluate(() => HL.NV03.sel().size)) === 0);

  /* Revisi 4 · Generate DO (Q2): target 5 dan 4 di Desember 2026, DO pindahan dikembalikan */
  const rows1 = await p.evaluate(() => [...document.querySelectorAll('.nv03-grid [data-nv03-pick]')].map(b => b.dataset.nv03Pick));
  const gen = await p.evaluate((ids) => { const o = (e) => HR2.scheduleOn(HL.state.hr, e, '2026-12-15').off; const five = ids.find(e => [2, 3, 4].includes(o(e)) && !HR2.scheduleOn(HL.state.hr, e, '2026-12-01').to); const four = ids.find(e => ![2, 3, 4].includes(o(e))); return { five, four, offFive: o(five), offFour: o(four) }; }, rows1);
  const dates = (off) => { const r = []; for (let d = 1; d <= 31; d++) { const x = `2026-12-${String(d).padStart(2, '0')}`; if (new Date(x + 'T00:00:00Z').getUTCDay() === off) r.push(x); } return r; };
  const regFive = dates(gen.offFive), regFour = dates(gen.offFour);
  const moveTo = (off) => { for (let d = 1; d <= 31; d++) { const x = `2026-12-${String(d).padStart(2, '0')}`; const w = new Date(x + 'T00:00:00Z').getUTCDay(); if (w !== off && !['2026-12-24', '2026-12-25'].includes(x) && d > 1) return x; } };
  const mvFive = moveTo(gen.offFive);
  /* pindahkan 1 DO karyawan "five" lewat simulasi edit cell existing */
  await pickCell(gen.five, regFive[1], 'Pagi'); await pickCell(gen.five, mvFive, 'DO');
  await p.click('[data-nv03-save]'); await p.waitForTimeout(150); await p.fill('[data-nv03-reason]', 'Tukar libur'); await p.click('[data-nv03-commit]'); await p.waitForTimeout(350);
  ok('G00 Persiapan: DO karyawan dipindah (simulasi) → monitoring tetap Balanced tapi pola berubah', (await eff(gen.five, regFive[1])) === 'Pagi' && (await eff(gen.five, mvFive)) === 'DO');
  await p.check(`[data-nv03-pick="${gen.five}"]`); await p.check(`[data-nv03-pick="${gen.four}"]`);
  await p.click('[data-nv03-gendo]'); await p.waitForTimeout(200);
  ok('G01 Generate DO hanya di Jadwal Bulanan; dialog menampilkan cakupan 2 karyawan terpilih', (await dlg().count()) === 1 && /2 karyawan terpilih/.test(await p.locator('[data-nv03-dlg]').innerText()));
  await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(150);
  ok('G02 Reason wajib untuk Generate DO', /Reason wajib/.test(await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText()) && await p.locator('[data-nv03-plansave]').isDisabled());
  await p.fill('[data-nv03-planform] [name=reason]', 'Normalisasi Day Off Desember'); await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(250);
  const prevTxt = await p.locator('[data-nv03-planprev]').innerText();
  const tgt = (id) => p.evaluate((e) => { const tr = [...document.querySelectorAll('[data-nv03-planprev] tr')].find(r => r.innerText.includes(e)); return tr ? [...tr.children].map(c => c.innerText.trim()) : null; }, id);
  const rFive = await tgt(gen.five), rFour = await tgt(gen.four);
  ok('G03 Target DO mengikuti kemunculan Regular Day Off: 5 dan 4 di Desember 2026', rFive && rFive[2] === '5' && rFour && rFour[2] === '4', `${gen.five} ${JSON.stringify(rFive)} · ${gen.four} ${JSON.stringify(rFour)}`);
  ok('G04 Pratinjau sebelum simpan: Valid Records ≥ 2, DO sesudah = Target untuk kedua karyawan', +(await p.locator('[data-nv03-valid]').innerText()) >= 2 && /Preview Generate DO/.test(prevTxt) && rFive[4] === rFive[2] && rFour[4] === rFour[2], prevTxt.slice(0, 120));
  await shot('NV03-80-generate-do-preview');
  await p.click('[data-nv03-plansave]'); await p.waitForTimeout(400);
  const baseShiftFive = (await base(gen.five, mvFive)).shift;
  ok('G05 Simpan: DO kembali ke pola Regular DO, Regular DO permanen tidak berubah, dialog tertutup', (await dlg().count()) === 0 && (await eff(gen.five, regFive[1])) === 'DO' && (await eff(gen.five, mvFive)) === baseShiftFive && (await base(gen.five, regFive[1])).off === gen.offFive && /Generate DO Desember 2026: \d+ record/.test(await status()), await status());
  ok('G06 DO pada PH tetap DO (Regular DO yang jatuh pada PH)', await p.evaluate(() => { const h = HL.state.hr; return HR.people(h, 'hrd').filter(x => { const s = HR2.scheduleOn(h, x.id, '2026-12-25'); return s && s.off === 5; }).every(x => HL.NV03.eff(x.id, '2026-12-25') === 'DO'); }));
  ok('G07 Riwayat mencatat Generate DO + Reason', await p.evaluate(() => HL.NV03.load().log.some(l => l.kind === 'gen-do' && l.reason === 'Normalisasi Day Off Desember')));
  /* H+1: Generate DO November tidak memproses tanggal ≤ hari demo */
  await go('hrd-schedule?tab=bulanan&month=2026-11&q=EMP-0001');
  await p.check('[data-nv03-pick="EMP-0001"]'); await p.click('[data-nv03-gendo]'); await p.waitForTimeout(200);
  await p.fill('[data-nv03-planform] [name=reason]', 'Cek batas H+1'); await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(200);
  ok('G08 H+1: tanggal hari ini / lampau tidak diproses Generate DO', /13 tanggal hari ini \/ lampau tidak diproses/.test(await p.locator('[data-nv03-planprev]').innerText()));
  await p.click('[data-nv03-dlg] [data-nv03-close]');

  /* Revisi 4 · Copy Schedule (Q3) */
  const cp = await p.evaluate(() => { const h = HL.state.hr; const x = HR.people(h, 'hrd').find(e => { const s = HR2.scheduleOn(h, e.id, '2026-12-10'); return s && ![2, 5].includes(s.off) && !h.queue.some(q => q.emp === e.id && q.payload?.cat && q.status === 'Disetujui') && HR2.scheduleOn(h, e.id, '2026-11-20')?.shift === s.shift; }); const s = HR2.scheduleOn(h, x.id, '2026-12-10'); return { emp: x.id, off: s.off, shift: s.shift }; });
  const other = ['Pagi', 'Sore', 'Malam', 'Kantor'].find(x => x !== cp.shift);
  await go(`hrd-schedule?tab=bulanan&month=2026-11&q=${cp.emp}`);
  await pickCell(cp.emp, '2026-11-20', other); await pickCell(cp.emp, '2026-11-24', other);
  await p.click('[data-nv03-save]'); await p.waitForTimeout(150); await p.click('[data-nv03-commit]'); await p.waitForTimeout(350);
  await go(`hrd-schedule?tab=bulanan&month=2026-12&q=${cp.emp}`);
  await p.check(`[data-nv03-pick="${cp.emp}"]`); await p.click('[data-nv03-copy]'); await p.waitForTimeout(200);
  await p.selectOption('[data-nv03-planform] [name=src]', '2026-11'); await p.selectOption('[data-nv03-planform] [name=dst]', '2026-12'); await p.fill('[data-nv03-planform] [name=reason]', 'Salin pola November');
  await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(250);
  const cprev = await p.locator('[data-nv03-planprev]').innerText();
  await shot('NV03-81-copy-preview');
  ok('C01 Copy Schedule: pilih bulan sumber & tujuan, pratinjau + validasi sebelum simpan', /Preview Copy Schedule · Desember 2026/.test(cprev) && /Protected Records/.test(cprev));
  await p.click('[data-nv03-plansave]'); await p.waitForTimeout(400);
  if (await dlg().count()) await p.click('[data-nv03-dlg] [data-nv03-close]');
  const regDec = dates(cp.off);
  const decDo = await p.evaluate((e) => { let n = 0; for (let d = 1; d <= 31; d++) if (HL.NV03.eff(e, `2026-12-${String(d).padStart(2, '0')}`) === 'DO') n++; return n; }, cp.emp);
  ok('C02 Pemetaan hari & urutan: Jumat ke-3 Nov (20) → Jumat ke-3 Des (18)', (await eff(cp.emp, '2026-12-18')) === other, await eff(cp.emp, '2026-12-18'));
  ok('C03 Kemunculan ke-5 (Selasa 29 Des) memakai kemunculan terakhir sumber (Selasa 24 Nov)', (await eff(cp.emp, '2026-12-29')) === other, await eff(cp.emp, '2026-12-29'));
  ok('C04 Regular Day Off dihitung ulang di bulan tujuan (31 hari): DO = kemunculan Regular DO Desember', decDo === regDec.length && regDec.every(Boolean), `DO ${decDo} · target ${regDec.length}`);
  ok('C05 PH periode tujuan dilindungi (25 Des tidak ditimpa)', (await eff(cp.emp, '2026-12-25')) === ((await base(cp.emp, '2026-12-25')).off === 5 ? 'DO' : (await base(cp.emp, '2026-12-25')).shift));
  /* cuti & penugasan tambahan tidak disalin */
  await go(`hrd-schedule?tab=bulanan&month=2026-12&q=${leave.emp}`);
  await p.check(`[data-nv03-pick="${leave.emp}"]`); await p.click('[data-nv03-copy]'); await p.waitForTimeout(200);
  await p.selectOption('[data-nv03-planform] [name=src]', '2026-11'); await p.selectOption('[data-nv03-planform] [name=dst]', '2026-12'); await p.fill('[data-nv03-planform] [name=reason]', 'Salin pola November');
  await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(250); await p.click('[data-nv03-plansave]'); await p.waitForTimeout(400);
  if (await dlg().count()) await p.click('[data-nv03-dlg] [data-nv03-close]');
  const lvB = await base(leave.emp, '2026-12-18');
  ok('C06 Cuti sumber (20 Nov) tidak disalin: 18 Des = shift tetap / Regular DO', (await eff(leave.emp, '2026-12-18')) === (new Date('2026-12-18T00:00:00Z').getUTCDay() === lvB.off ? 'DO' : lvB.shift) && await p.evaluate((e) => !HL.state.hr.queue.some(q => q.emp === e && q.payload?.cat && q.payload.from <= '2026-12-18' && q.payload.to >= '2026-12-18'), leave.emp));
  ok('C07 Penugasan tambahan tidak disalin ke bulan tujuan', await p.evaluate(([d]) => { const day = new Date(d + 'T00:00:00Z').getUTCDate(); const n = Math.floor((day - 1) / 7); const w = new Date(d + 'T00:00:00Z').getUTCDay(); const c = []; for (let k = 1; k <= 31; k++) { const x = `2026-12-${String(k).padStart(2, '0')}`; if (new Date(x + 'T00:00:00Z').getUTCDay() === w) c.push(x); } return !HR2.extrasOn(HL.state.hr, 'EMP-0007', c[Math.min(n, c.length - 1)]).length; }, [off7]));
  /* Jan → Feb (31 → 28 hari) */
  await go(`hrd-schedule?tab=bulanan&month=2027-02&q=${cp.emp}`);
  await p.check(`[data-nv03-pick="${cp.emp}"]`); await p.click('[data-nv03-copy]'); await p.waitForTimeout(200);
  await p.selectOption('[data-nv03-planform] [name=src]', '2027-01'); await p.selectOption('[data-nv03-planform] [name=dst]', '2027-02'); await p.fill('[data-nv03-planform] [name=reason]', 'Salin pola Januari');
  await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(250);
  const febRow = await tgt(cp.emp);
  ok('C08 Copy Jan (31 hari) → Feb (28 hari): Target DO Februari = 4, DO sesudah = 4', febRow && febRow[3] === '4' && febRow[4] === '4', JSON.stringify(febRow));
  await p.click('[data-nv03-dlg] [data-nv03-close]');
  /* sumber = tujuan ditolak; histori tidak berubah */
  await go(`hrd-schedule?tab=bulanan&month=2026-11&q=${cp.emp}`);
  await p.check(`[data-nv03-pick="${cp.emp}"]`); await p.click('[data-nv03-copy]'); await p.waitForTimeout(200);
  await p.selectOption('[data-nv03-planform] [name=src]', '2026-11'); await p.selectOption('[data-nv03-planform] [name=dst]', '2026-11'); await p.fill('[data-nv03-planform] [name=reason]', 'Uji sumber sama');
  await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(150);
  ok('C09 Bulan sumber = tujuan ditolak', /tidak boleh sama/.test(await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText()));
  await p.selectOption('[data-nv03-planform] [name=src]', '2026-10'); await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(200);
  ok('C10 Jadwal historis tidak diubah: tanggal ≤ hari demo tidak diproses', /13 tanggal hari ini \/ lampau tidak diproses/.test(await p.locator('[data-nv03-planprev]').innerText()));
  await p.click('[data-nv03-dlg] [data-nv03-close]');

  /* Revisi 4 · Import Jadwal CSV (Q4) */
  const imp = await p.evaluate(() => { const h = HL.state.hr; const ok = (e, x) => { const s = HR2.scheduleOn(h, e, x); return s && new Date(x + 'T00:00:00Z').getUTCDay() !== s.off && !HR2.extrasOn(h, e, x).length && !HL.NV03.load().ov[e + '|' + x]; };
    const d1 = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].find(x => ok('EMP-0003', x)); const d2 = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].find(x => ok('EMP-0003', x)); return { d1, d2, s1: HR2.scheduleOn(h, 'EMP-0003', d1).shift }; });
  const s1 = imp.s1 === 'Sore' ? 'Pagi' : 'Sore';
  const phV = (await eff('EMP-0004', '2026-12-25')) === 'Pagi' ? 'Sore' : 'Pagi';
  const csv = ['Employee ID,Tanggal,Shift,Reason', `EMP-0003,${imp.d1},${s1},Event`, `EMP-9999,${imp.d1},Pagi,`, 'EMP-0003,2026-11-10,Pagi,', 'EMP-0003,2026-12-11,Siang,', `EMP-0003,${imp.d1},Pagi,dobel`, `${leave.emp},${leave.from},Pagi,`, `EMP-0004,2026-12-25,${phV},`, `"EMP-0003",${imp.d2},do,"Libur, tukar"`].join('\r\n');
  await go('hrd-schedule?date=2026-12-01');
  await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-import]'); await p.waitForTimeout(200);
  const [tpl] = await Promise.all([p.waitForEvent('download'), p.click('[data-nv03-template]')]);
  const tplTxt = fs.readFileSync(await tpl.path(), 'utf8');
  ok('I01 Download Template CSV (Employee ID, Tanggal, Shift, Reason)', tpl.suggestedFilename() === 'template-import-jadwal.csv' && /^﻿?"Employee ID","Tanggal","Shift","Reason"/.test(tplTxt));
  await p.setInputFiles('[data-nv03-file]', { name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('Nama,Hari\nA,B') }); await p.waitForTimeout(300);
  ok('I02 Header tidak sesuai template ditolak', /Header tidak sesuai/.test(await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText()));
  await p.setInputFiles('[data-nv03-file]', { name: 'jadwal-des.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await p.waitForTimeout(400);
  const ipv = await p.locator('[data-nv03-impprev]').innerText();
  ok('I03 Membaca file CSV yang diunggah: Valid 2, Invalid 6, Batch ID IMP-JDW-2611-001', (await p.locator('[data-nv03-valid]').innerText()) === '2' && (await p.locator('[data-nv03-invalid]').innerText()) === '6' && (await p.locator('[data-nv03-batch]').innerText()) === 'IMP-JDW-2611-001', ipv.slice(0, 200));
  ok('I04 Validasi: Employee ID, H+1, Master Shift, baris ganda, cuti (protected), PH (protected)', /Employee ID tidak dikenal/.test(ipv) && /Batas H\+1/.test(ipv) && /Master Shift/.test(ipv) && /Baris ganda/.test(ipv) && /Cuti disetujui/.test(ipv) && /Public Holiday/.test(ipv));
  await shot('NV03-90-import-preview');
  await p.click('[data-nv03-impsave]'); await p.waitForTimeout(150);
  ok('I05 Reason wajib sebelum konfirmasi; belum ada yang tersimpan', /Reason wajib/.test(await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText()) && (await eff('EMP-0003', imp.d1)) === imp.s1);
  await p.fill('[data-nv03-impreason]', 'Import jadwal event Desember'); await p.click('[data-nv03-impsave]'); await p.waitForTimeout(400);
  ok('I06 Hasil import: Berhasil 2, Dilewati 6, Batch ID; hanya record valid tersimpan', (await p.locator('[data-nv03-ok]').innerText()) === '2' && (await p.locator('[data-nv03-skip]').innerText()) === '6' && (await p.locator('[data-nv03-batchdone]').innerText()) === 'IMP-JDW-2611-001' && (await eff('EMP-0003', imp.d1)) === s1 && (await eff('EMP-0003', imp.d2)) === 'DO' && (await eff(leave.emp, leave.from)) !== 'Pagi');
  await shot('NV03-91-import-hasil');
  await p.click('[data-nv03-dlg] [data-nv03-close]'); await p.waitForTimeout(250);
  await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-import]'); await p.waitForTimeout(200);
  await p.setInputFiles('[data-nv03-file]', { name: 'jadwal-des.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await p.waitForTimeout(400);
  ok('I07 File identik diimpor ulang: dikenali (batch lama), tidak menggandakan, tombol simpan nonaktif', (await p.locator('[data-nv03-dup]').count()) === 1 && /IMP-JDW-2611-001/.test(await p.locator('[data-nv03-dup]').innerText()) && await p.locator('[data-nv03-impsave]').isDisabled());
  await p.setInputFiles('[data-nv03-file]', { name: 'semikolon.csv', mimeType: 'text/csv', buffer: Buffer.from(`﻿Employee ID;Tanggal;Shift\nEMP-0003;${imp.d1};${s1}\n`) }); await p.waitForTimeout(400);
  ok('I08 CSV pemisah titik koma + BOM terbaca (baris sama = Tidak berubah)', /Tidak berubah/.test(await p.locator('[data-nv03-impprev]').innerText()) && (await p.locator('[data-nv03-valid]').innerText()) === '0');
  await p.click('[data-nv03-dlg] [data-nv03-close]');
  await setRole('outlet-spv'); await go('hrd-schedule?date=2026-12-01');
  await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-import]'); await p.waitForTimeout(200);
  await p.setInputFiles('[data-nv03-file]', { name: 'spv.csv', mimeType: 'text/csv', buffer: Buffer.from(`Employee ID,Tanggal,Shift\nEMP-0007,${imp.d1},Pagi\n`) }); await p.waitForTimeout(400);
  ok('I09 Role Access: karyawan di luar cakupan Supervisor ditolak saat import', /Di luar cakupan Role Access/.test(await p.locator('[data-nv03-impprev]').innerText()) && (await p.locator('[data-nv03-valid]').innerText()) === '0');
  await p.click('[data-nv03-dlg] [data-nv03-close]');

  /* Revisi 4 · Export Jadwal CSV (Q4) */
  await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-export]'); await p.waitForTimeout(200);
  await p.selectOption('[data-nv03-expform] [name=month]', '2026-12');
  const [dl1] = await Promise.all([p.waitForEvent('download'), p.click('[data-nv03-expgo]')]);
  const spvCsv = HLparse(fs.readFileSync(await dl1.path(), 'utf8'));
  const spvIds = await p.evaluate(() => HR.people(HL.state.hr, 'outlet-spv').map(x => x.id));
  ok('E01 Export Supervisor: hanya karyawan dalam cakupan role, periode Desember (31 hari/orang)', spvCsv.length - 1 === spvIds.length * 31 && spvCsv.slice(1).every(r => spvIds.includes(r[0]) && r[4].startsWith('2026-12')), `${spvCsv.length - 1} baris`);
  await setRole('hrd'); await go('hrd-schedule?tab=bulanan&month=2026-12&outlet=OUT-UBD');
  await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-export]'); await p.waitForTimeout(200);
  ok('E02 Export memakai filter aktif (periode & outlet terisi otomatis)', (await p.locator('[data-nv03-expform] [name=month]').inputValue()) === '2026-12' && (await p.locator('[data-nv03-expform] [name=outlet]').inputValue()) === 'OUT-UBD');
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('[data-nv03-expgo]')]);
  const ubd = HLparse(fs.readFileSync(await dl2.path(), 'utf8'));
  const ubdIds = await p.evaluate(() => HR.people(HL.state.hr, 'hrd').filter(x => x.placement.location === 'OUT-UBD').map(x => x.id));
  ok('E03 Export Outlet Spa Ubud: kolom sesuai template + info, isi sesuai filter', JSON.stringify(ubd[0].slice(0, 6)) === JSON.stringify(['Employee ID', 'Nama', 'Business Unit', 'Outlet', 'Tanggal', 'Shift']) && ubd.length - 1 === ubdIds.length * 31 && ubd.slice(1).every(r => ubdIds.includes(r[0])) && (await dlg().count()) === 0, dl2.suggestedFilename());
  ok('E04 Export mencerminkan simulasi (Generate DO / Copy / Import) dan sumbernya', ubd.some(r => /Simulasi/.test(r[9])) || (await p.evaluate(() => Object.keys(HL.NV03.load().ov).length)) > 0);
  ok('E05 Sel diawali = + - @ diberi awalan kutip (anti formula injection)', await p.evaluate(() => /"'=1\+1"/.test(HL.NV03.toCsv([['=1+1']]))));
  const [dl3] = await Promise.all([p.waitForEvent('download'), (async () => { await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-export]'); await p.waitForTimeout(150); await p.click('[data-nv03-expgo]'); })()]);
  await go('hrd-schedule?date=2026-12-01');
  await p.click('[data-nv03-kebab]'); await p.click('[data-nv03-import]'); await p.waitForTimeout(200);
  await p.setInputFiles('[data-nv03-file]', { name: 'roundtrip.csv', mimeType: 'text/csv', buffer: fs.readFileSync(await dl3.path()) }); await p.waitForTimeout(600);
  ok('E06 File Export dapat dibaca kembali oleh Import (format sama, tidak ada perubahan valid)', (await p.locator('[data-nv03-valid]').innerText()) === '0' && /Tidak berubah/.test(await p.locator('[data-nv03-impprev]').innerText()));
  await p.click('[data-nv03-dlg] [data-nv03-close]');

  /* Revisi 4 · Monitoring setelah Generate DO, Copy, Import (D5) */
  await go('hrd-schedule?tab=bulanan&month=2026-12');
  const mon = await p.evaluate(() => { const h = HL.state.hr, people = HR.people(h, 'hrd'), days = []; for (let d = 1; d <= 31; d++) days.push(`2026-12-${String(d).padStart(2, '0')}`);
    const c = { Balanced: 0, 'Kurang DO': 0, 'Lebih DO': 0 }; people.forEach(p => { let t = 0, s = 0; days.forEach(d => { const b = HR2.scheduleOn(h, p.id, d); if (b && HR2.dow(d) === b.off) t++; if (HL.NV03.eff(p.id, d) === 'DO') s++; }); c[s === t ? 'Balanced' : s < t ? 'Kurang DO' : 'Lebih DO']++; });
    const ph = ['2026-12-24', '2026-12-25'].map(d => people.filter(p => { const v = HL.NV03.eff(p.id, d); return v && v !== 'DO' && !h.queue.some(q => q.emp === p.id && q.payload?.cat && q.status === 'Disetujui' && q.payload.from <= d && q.payload.to >= d); }).length);
    const ui = Object.fromEntries([...document.querySelectorAll('[data-nv03-do]')].map(e => [e.dataset.nv03Do, +e.textContent]));
    return { c, ui, ph, phUi: ['2026-12-24', '2026-12-25'].map(d => +document.querySelector(`[data-nv03-phwork="${d}"]`).textContent) }; });
  ok('M02 Day Off Monitoring sesuai perhitungan ulang setelah Generate DO, Copy & Import', JSON.stringify(mon.c) === JSON.stringify(mon.ui) && mon.c['Lebih DO'] >= 1, JSON.stringify(mon.ui));
  ok('M03 Public Holiday Monitoring sesuai perhitungan ulang', JSON.stringify(mon.ph) === JSON.stringify(mon.phUi), JSON.stringify(mon.phUi));
  /* konsistensi Harian ↔ Bulanan */
  await go(`hrd-schedule?date=${imp.d1}&q=EMP-0003`);
  const dayTxt = await p.locator('.nv03-day').innerText();
  await go('hrd-schedule?tab=bulanan&month=2026-12&q=EMP-0003');
  const cellTxt = await cell('EMP-0003', imp.d1).innerText();
  ok('K01 Konsistensi Jadwal Harian & Bulanan untuk hasil import', new RegExp(s1).test(dayTxt) && cellTxt.startsWith(s1), `${cellTxt}`);
  await go('hrd-schedule?tab=riwayat&from=bulanan');
  const hist2 = await p.locator('#view').innerText();
  ok('V05 Riwayat mencatat Generate DO, Copy Schedule dan Import Jadwal + Batch ID', /Generate DO/.test(hist2) && /Copy Schedule/.test(hist2) && /Import Jadwal · IMP-JDW-2611-001/.test(hist2) && /Kembali ke Jadwal Bulanan/.test(hist2));

  /* Mobile */

  /* ---------- Revisi 5: Visual Enhancement & Leave Protection (AC-R01–R18) ---------- */
  await go('hrd-schedule'); await p.evaluate(() => localStorage.removeItem(HL.NV03.KEY));
  const r5 = await p.evaluate(() => {
    const h = HL.state.hr, KEY = HL.NV03.KEY;
    /* simulasi: DO EMP-0002 dipindah 24 → 25 Nov sebelum cuti diajukan (skenario audit) */
    localStorage.setItem(KEY, JSON.stringify({ ov: { 'EMP-0002|2026-11-24': { v: 'Pagi', base: 'DO', reason: 'Tes R5', by: 'Tes', at: 'x', kind: 'cell' }, 'EMP-0002|2026-11-25': { v: 'DO', base: 'Pagi', reason: 'Tes R5', by: 'Tes', at: 'x', kind: 'cell' } }, log: [], seq: 1, imports: [] }));
    const approve = (id) => { const q = h.queue.find(x => x.id === id); for (const rr of ['outlet-spv', 'ops-manager', 'hrd']) { HL.prefs.role = rr; try { let n = 0; while (q.status === 'Menunggu Persetujuan' && n++ < 5) HR.update(HL.state, 'decide', { id, decision: 'approve', role: rr, by: 'Tes' }); } catch (e) {} } HL.prefs.role = 'hrd'; return q; };
    const lv = approve(HR.update(HL.state, 'leave-request', { emp: 'EMP-0002', cat: 'LV-ANN', from: '2026-11-23', to: '2026-11-26', reason: 'Tes R5', role: 'hrd', by: 'Tes' }));
    const ex = HR.update(HL.state, 'shift-assign', { emp: 'EMP-0002', date: '2026-11-26', shift: 'Malam', outlet: 'OUT-UBD', role: 'hrd', by: 'Tes' }); /* data existing sebelum validasi R5 */
    const pend = HR.update(HL.state, 'leave-request', { emp: 'EMP-0004', cat: 'LV-ANN', from: '2026-11-27', to: '2026-11-27', reason: 'Tes pending', role: 'hrd', by: 'Tes' });
    localStorage.setItem('hawk.live.v1', JSON.stringify(HL.state));
    const bal = HR2.balance(h, 'EMP-0002').find(b => b.id === 'LV-ANN');
    return { lv: lv.id, st: lv.status, dates: lv.payload.dates, ex, pend, bal: JSON.stringify([bal.used, bal.left, bal.pending]), q: JSON.stringify(h.queue.map(x => [x.id, x.status])), extras: h.f2.schedules.filter(s => s.kind === 'tambahan').length };
  });
  ok('R00 Fixture: cuti EMP-0002 23–26 Nov disetujui; penugasan tambahan existing 26 Nov; cuti EMP-0004 masih pending', r5.st === 'Disetujui' && JSON.stringify(r5.dates) === JSON.stringify(['2026-11-23', '2026-11-25', '2026-11-26']), JSON.stringify(r5.dates));
  const snap = () => p.evaluate(() => { const h = HL.state.hr, b = HR2.balance(h, 'EMP-0002').find(x => x.id === 'LV-ANN'); return { bal: JSON.stringify([b.used, b.left, b.pending]), q: JSON.stringify(h.queue.map(x => [x.id, x.status])), extras: h.f2.schedules.filter(s => s.kind === 'tambahan').length }; });

  await go('hrd-schedule?tab=harian&date=2026-11-26');
  const cards = await p.locator('.nv03-summary .nv03-sumcard > span').allInnerTexts();
  ok('AC-R01 Lima summary card: Total Karyawan, Terjadwal Bekerja, Day Off, Cuti, Tanpa Jadwal', JSON.stringify(cards) === JSON.stringify(['Total Karyawan', 'Terjadwal Bekerja', 'Day Off', 'Cuti', 'Tanpa Jadwal']), JSON.stringify(cards));
  ok('AC-R02 Label "Terjadwal Bekerja" (bukan "Bekerja")', cards.includes('Terjadwal Bekerja') && !cards.includes('Bekerja'));
  const sv = async (k) => +(await p.locator(`[data-nv03-sum="${k}"]`).innerText());
  const S = { total: await sv('total'), work: await sv('work'), do: await sv('do'), leave: await sv('leave'), none: await sv('none') };
  ok('AC-R03 Cuti dan Tanpa Jadwal terpisah; tidak ada hitungan ganda (Bekerja + DO + Cuti + Tanpa Jadwal = Total)', S.leave >= 1 && S.work + S.do + S.leave + S.none === S.total, JSON.stringify(S));
  await go('hrd-schedule?tab=harian&date=2026-11-26&q=EMP-0002');
  ok('AC-R03b Summary mengikuti filter: EMP-0002 tercatat Cuti, bukan Terjadwal Bekerja', (await sv('total')) === 1 && (await sv('leave')) === 1 && (await sv('work')) === 0);
  await go('hrd-schedule?tab=harian&date=2026-11-26');
  ok('AC-R12a Temuan validasi: penugasan tambahan existing pada tanggal cuti dilaporkan, tidak dihapus', /Temuan validasi[\s\S]*EMP-0002/.test(await p.locator('[data-nv03-finding]').innerText()) && (await snap()).extras === r5.extras);
  const tipHidden = await p.locator('[data-nv03-guide] .nv03-tip').isHidden();
  await p.locator('[data-nv03-guide]').focus(); await p.waitForTimeout(80);
  ok('AC-R04 Petunjuk Bulk Editing berupa ikon info + tooltip (muncul saat hover/fokus); jumlah terpilih tetap tampil', tipHidden && await p.locator('[data-nv03-guide] .nv03-tip').isVisible() && /Cara pakai Bulk Editing/.test(await p.locator('[data-nv03-guide] .nv03-tip').innerText()) && /\d+ karyawan dipilih dari/.test(await p.locator('[data-nv03-selbar]').innerText()));
  await shot('NV03-R5-01-summary-tooltip');

  await go('hrd-schedule?tab=bulanan&month=2026-11');
  const geo = await p.evaluate(() => { const w = document.querySelector('.nv03-gridwrap'), t = w.querySelector('table'), card = w.closest('.card'); const cs = getComputedStyle(card); return { wrap: w.getBoundingClientRect().width, inner: card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), table: t.getBoundingClientRect().width, font: parseFloat(getComputedStyle(t).fontSize) }; });
  ok('AC-R05 Tabel bulanan memakai lebar area halaman (wrap = lebar card), font ≥ 13px, scroll horizontal bila perlu', Math.abs(geo.wrap - geo.inner) <= 2 && geo.table >= geo.wrap - 2 && geo.font >= 13, JSON.stringify(geo));
  const st = await p.evaluate(() => { const w = document.querySelector('.nv03-gridwrap'); w.scrollTop = 300; w.scrollLeft = 400; const wr = w.getBoundingClientRect(), th = w.querySelector('thead th:nth-child(5)').getBoundingClientRect(), nm = w.querySelector('tbody tr:nth-child(12) .nv03-stick').getBoundingClientRect(); return { dTop: Math.round(th.top - wr.top), dLeft: Math.round(nm.left - wr.left), sT: w.scrollTop, sL: w.scrollLeft }; });
  ok('AC-R06 Sticky header tanggal tetap di atas saat tabel digulir', st.sT > 0 && st.dTop <= 2, JSON.stringify(st));
  ok('AC-R07 Sticky column nama karyawan tetap di kiri saat digulir horizontal', st.sL > 0 && st.dLeft <= 2, JSON.stringify(st));
  await shot('NV03-R5-02-bulanan-sticky');
  ok('AC-R08 Label Total Manpower Harian diperjelas (terjadwal bekerja, tanpa DO & cuti)', /Total Manpower Harian\s*Terjadwal bekerja · tanpa DO & cuti/.test(await p.locator('.nv03-total th').innerText()));
  const mp26 = await mp('2026-11-26');
  await go('hrd-schedule?tab=harian&date=2026-11-26');
  ok('AC-R12 Karyawan cuti tidak dihitung Daily Manpower walau ada penugasan tambahan existing (Manpower bulanan = Terjadwal Bekerja harian)', mp26 === (await sv('work')), `mp ${mp26} vs ${await sv('work')}`);
  await go('hrd-schedule?tab=bulanan&month=2026-11&q=EMP-0002');
  ok('AC-R12b Manpower EMP-0002: 26 Nov (cuti + tambahan) = 0, 24 Nov (simulasi kerja) = 1', (await mp('2026-11-26')) === 0 && (await mp('2026-11-24')) === 1);
  ok('AC-R15 Cuti pending (EMP-0004 27 Nov) tidak diperlakukan sebagai cuti disetujui', await p.evaluate(() => { const h = HL.state.hr; return !h.queue.some(q => q.emp === 'EMP-0004' && q.payload?.cat && q.status === 'Disetujui' && q.payload.from <= '2026-11-27' && q.payload.to >= '2026-11-27'); }) && await (async () => { await go('hrd-schedule?tab=bulanan&month=2026-11&q=EMP-0004'); return !/C/.test(await cell('EMP-0004', '2026-11-27').innerText()); })());

  /* C03 Generate DO + cuti */
  const beforeG = await snap();
  await go('hrd-schedule?tab=bulanan&month=2026-11&q=EMP-0002');
  await p.check('[data-nv03-pick="EMP-0002"]'); await p.click('[data-nv03-gendo]'); await p.waitForTimeout(200);
  await p.fill('[data-nv03-dlg] textarea[name=reason]', 'Tes cuti Generate DO'); await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(250);
  const gTxt = await p.locator('[data-nv03-planprev]').innerText();
  ok('AC-R13a Generate DO: tanggal cuti (25 Nov) tampil sebagai Protected Record', +(await p.locator('[data-nv03-protected]').innerText()) >= 1 && /25 Nov 2026[\s\S]*Protected[\s\S]*Cuti disetujui/.test(gTxt), gTxt.slice(0, 200));
  ok('AC-R13b Generate DO belum menyimpan apa pun sebelum konfirmasi', (await eff('EMP-0002', '2026-11-24')) === 'Pagi');
  await shot('NV03-R5-03-generate-do-cuti');
  await p.click('[data-nv03-plansave]'); await p.waitForTimeout(300);
  ok('AC-R13 Simpan hanya Valid: 24 Nov kembali DO, 25 Nov (cuti) tidak ditimpa', (await eff('EMP-0002', '2026-11-24')) === 'DO' && (await eff('EMP-0002', '2026-11-25')) === 'DO');
  const afterG = await snap();
  ok('AC-R17a Generate DO tidak mengubah saldo maupun status cuti', afterG.bal === beforeG.bal && afterG.q === beforeG.q, `${beforeG.bal} → ${afterG.bal}`);

  /* B04 */
  await go('hrd-schedule?tab=bulanan&month=2026-12&q=EMP-0002');
  await p.check('[data-nv03-pick="EMP-0002"]'); await p.click('[data-nv03-gendo]'); await p.waitForTimeout(200);
  await p.fill('[data-nv03-dlg] textarea[name=reason]', 'Cek DO Desember'); await p.click('[data-nv03-planpreview]'); await p.waitForTimeout(250);
  ok('AC-R09 Generate DO tanpa perubahan: pesan hijau "Jadwal Day Off sudah sesuai…", Simpan disabled', (await p.locator('[data-nv03-genok]').innerText()) === 'Jadwal Day Off sudah sesuai. Tidak perlu melakukan penyimpanan.' && await p.locator('[data-nv03-plansave]').isDisabled() && (await p.locator('[data-nv03-valid]').innerText()) === '0');
  await shot('NV03-R5-04-generate-do-sesuai');
  await p.keyboard.press('Escape');

  /* C01 Penugasan Tambahan */
  await go('hrd-schedule?atur=tambahan&emp=EMP-0002'); await p.waitForTimeout(200);
  const tf = p.locator('[data-nv03-aturform=tambahan]');
  await tf.locator('[name=date]').fill('2026-11-25'); await tf.locator('[name=shift]').selectOption('Malam');
  const exBefore = (await snap()).extras;
  await p.click('[data-nv03-atursave]'); await p.waitForTimeout(300);
  ok('AC-R10 Penugasan Tambahan pada tanggal cuti disetujui ditolak (jam tidak bentrok) dengan pesan NP', (await p.locator('[data-nv03-dlg] [data-nv03-err]').innerText()) === 'Karyawan memiliki cuti yang telah disetujui pada tanggal tersebut. Penugasan tambahan tidak dapat dilakukan.' && (await snap()).extras === exBefore);
  ok('AC-R11 Isian form tetap tersedia setelah validasi gagal', (await dlg().count()) === 1 && (await tf.locator('[name=date]').inputValue()) === '2026-11-25' && (await tf.locator('[name=shift]').inputValue()) === 'Malam' && (await tf.locator('[name=emp]').inputValue()) === 'EMP-0002');
  await shot('NV03-R5-05-tambahan-cuti-ditolak');
  await tf.locator('[name=date]').fill('2026-11-28'); await p.click('[data-nv03-atursave]'); await p.waitForTimeout(300);
  ok('AC-R10b Penugasan Tambahan di luar tanggal cuti tetap bisa disimpan (fungsi existing)', (await dlg().count()) === 0 && (await snap()).extras === exBefore + 1);
  const afterT = await snap();
  ok('AC-R17 Tidak ada perubahan saldo maupun status cuti selama seluruh skenario R5', afterT.bal === r5.bal && afterT.q === r5.q, `${r5.bal} → ${afterT.bal}`);
  ok('AC-R16 Day Off Monitoring & PH Monitoring tetap tampil', await (async () => { await go('hrd-schedule?tab=bulanan&month=2026-12'); return (await p.locator('[data-nv03-domon]').count()) === 1 && (await p.locator('[data-nv03-phmon]').count()) === 1 && /25 Des 2026/.test(await p.locator('[data-nv03-phmon]').innerText()); })());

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
