/* NP-HAWK-HRD-F7-002 · F7-NV02 Master Komponen & Aturan Payroll (DEMO MODE) · uji browser (Playwright).
   python3 -m http.server 8812   lalu   BASE=http://localhost:8812/hawk-live/ node tests/hawk-live/hrd-f7-components.e2e.js
   SHOTS=<folder> untuk screenshot bukti. */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8812/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const EXPECT = [
  ['Gaji Pokok', 'Pendapatan'], ['Tunjangan Jabatan', 'Pendapatan'], ['Tunjangan Transport', 'Pendapatan'], ['Tunjangan Makan', 'Pendapatan'], ['Komisi Therapist', 'Pendapatan'],
  ['Incentive', 'Pendapatan'], ['Commission', 'Pendapatan'], ['Bonus Kerja', 'Pendapatan'], ['Lembur', 'Pendapatan'], ['THR', 'Pendapatan'],
  ['BPJS Ketenagakerjaan', 'Potongan'], ['BPJS Kesehatan', 'Potongan'], ['PPh 21', 'Potongan'], ['Cicilan Kasbon', 'Potongan'], ['Cicilan Koperasi', 'Potongan'],
  ['Denda Meeting', 'Potongan'], ['Unpaid Leave', 'Potongan'], ['Prorata', 'Pengali']];
(async () => {
  const browser = await chromium.launch();
  const errors = [], api = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => { if (/\/api\//.test(r.url()) || !['GET'].includes(r.method())) api.push(r.method() + ' ' + r.url()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(200); };
  const shot = async (n, sel) => { if (!SHOTS) return; if (sel) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + '.png') }); else await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const rows = () => p.locator('table.pay-nv02 tbody tr').evaluateAll(trs => trs.map(tr => [...tr.children].map(td => td.innerText.trim())));
  const sum = () => p.locator('[data-nv02-sum]').innerText();
  const S = () => p.evaluate(() => JSON.parse(localStorage.getItem('hawk-integrated-demo-v1') || '{}').hr);
  const thp = () => p.evaluate(() => { const h = HR.ensure(window.HL.state); return ['2610', '2611'].map(per => HR7.totals(HR7.batchLines(h, per)).thp); });
  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await setRole('hrd');
  const thp0 = await thp();

  /* Daftar awal */
  await go('hrd-pay-rules');
  ok('FT-01 Halaman F7-NV02 terbuka', await p.locator('h1').innerText() === 'Komponen & Aturan Payroll' && await p.locator('table.pay-nv02').count() === 1);
  await shot('NV02-01-halaman');
  let R = await rows();
  ok('FT-02 Terdapat 18 komponen awal, urutan sesuai NV', R.length === 18 && EXPECT.every(([n, k], i) => R[i][1].split('\n')[0] === n && R[i][2] === k), R.map(r => r[1].split('\n')[0]).join(', '));
  ok('FT-03 Pendapatan 10', R.filter(r => r[2] === 'Pendapatan').length === 10);
  ok('FT-04 Potongan 7', R.filter(r => r[2] === 'Potongan').length === 7);
  ok('FT-05 Pengali 1', R.filter(r => r[2] === 'Pengali').length === 1);
  ok('Kolom tabel: existing dipertahankan + Status paling kanan', JSON.stringify(await p.locator('table.pay-nv02 thead th').allInnerTexts()) === JSON.stringify(['Rule ID', 'Komponen', 'Jenis', 'Rumus (Versi Terakhir)', 'Versi', 'COA', 'Status']));
  const nm = R.map(r => r[1].split('\n')[0]);
  ok('FT-06 Tunjangan Transport dan Makan terpisah; nominal permanen tidak tampil', nm.includes('Tunjangan Transport') && nm.includes('Tunjangan Makan') && !nm.some(n => /transport & makan/i.test(n)) && !/Rp700\.000/.test(R.find(r => r[1].startsWith('Tunjangan Transport'))[3]));
  ok('FT-07 BPJS Ketenagakerjaan dan Kesehatan terpisah', nm.includes('BPJS Ketenagakerjaan') && nm.includes('BPJS Kesehatan') && !nm.some(n => /karyawan & perusahaan/i.test(n)));
  ok('FT-08 Komisi Therapist (nama baru) dengan Rule ID tetap RUL-KOM', R.some(r => r[0] === 'RUL-KOM' && r[1].startsWith('Komisi Therapist')));
  ok('FT-09 Commission terpisah dari Komisi Therapist', R.filter(r => /^Commission|^Komisi Therapist/.test(r[1])).length === 2 && R.find(r => r[1].startsWith('Commission'))[0] !== 'RUL-KOM');
  ok('FT-10 Unpaid Leave (nama baru) dengan Rule ID tetap RUL-UNP', R.some(r => r[0] === 'RUL-UNP' && r[1].startsWith('Unpaid Leave')));
  ok('FT-11 Reimburse via Payroll tidak tampil di daftar', !R.some(r => /reimburse/i.test(r[1]) || r[0] === 'RUL-RMB'));
  const flex = R.filter(r => r[3].split('\n')[0].startsWith('Nominal Fleksibel'));
  const ruleBased = R.filter(r => !r[3].startsWith('Nominal Fleksibel')).map(r => r[1].split('\n')[0]);
  ok('FT-12 Empat komponen berbasis aturan: Gaji Pokok, Tunjangan Jabatan, THR, Unpaid Leave', JSON.stringify(ruleBased) === JSON.stringify(['Gaji Pokok', 'Tunjangan Jabatan', 'THR', 'Unpaid Leave']), ruleBased.join(', '));
  ok('FT-13 Nominal Fleksibel tampil pada 14 komponen', flex.length === 14);
  ok('FT-14 Prorata tetap bertipe Pengali', R.some(r => r[1] === 'Prorata' && r[2] === 'Pengali' && /tetap pengali/.test(r[3])));
  ok('Tunjangan Jabatan ditandai TO VERIFY (rumus tidak dikarang)', /TO VERIFY/.test(R.find(r => r[1].startsWith('Tunjangan Jabatan'))[3]));
  ok('Gaji Pokok & Unpaid Leave menampilkan rumus existing', /Sesuai kontrak/.test(R[0][3]) && /ROUND\(Gaji pokok ÷ hari kerja terjadwal periode × hari unpaid disetujui, 0\)/.test(R[16][3]));
  ok('Rumus existing tidak dihapus (ditampilkan sebagai keterangan pada Lembur, PPh 21)', /gaji pokok ÷ 173/.test(R.find(r => r[1] === 'Lembur')[3]) && /Rumus existing/.test(R.find(r => r[1].startsWith('PPh 21'))[3]));
  ok('Ringkasan bawah tabel: 18 · 10 · 7 · 1 · 4 · 14 · Active 18', /Total 18 komponen · Pendapatan 10 · Potongan 7 · Pengali 1 · Berbasis aturan 4 · Nominal Fleksibel 14 · Active 18 · Inactive 0/.test(await sum()), await sum());
  ok('FT-27 COA baru tidak dikarang (TO VERIFY Finance); COA existing tetap', R.filter(r => /-D$/.test(r[0])).every(r => /TO VERIFY Finance/.test(r[5])) && R[0][5] === '6101 Beban Gaji');
  ok('Tidak ada tombol Delete/Hapus', await p.locator('table.pay-nv02 button:has-text("Hapus"), table.pay-nv02 button:has-text("Delete")').count() === 0);
  await shot('NV02-02-18-komponen', 'table.pay-nv02');
  await shot('NV02-03-rumus-nominal-fleksibel', 'table.pay-nv02 tbody tr:nth-child(9)');

  /* THR */
  await go('hrd-pay-rules?id=RUL-THR');
  const thrRows = await p.locator('.pay-thr tbody tr').evaluateAll(trs => trs.map(tr => [...tr.children].map(td => td.innerText.trim())));
  const want = [['1 bulan', 'Rp 300.000'], ['6 bulan', 'Rp 1.800.000'], ['11 bulan', 'Rp 3.300.000'], ['12 bulan', 'Rp 3.600.000'], ['24 bulan', 'Rp 3.600.000']];
  ok('THR demo (Gaji Pokok Rp3.600.000): 1/6/11/12/24 bulan = 300rb/1,8jt/3,3jt/3,6jt/3,6jt', want.every(([m, v], i) => thrRows[i] && thrRows[i][0] === m && thrRows[i][1].replace(/\s/g, ' ') === v), JSON.stringify(thrRows.map(r => r[1])));
  ok('THR: label usulan simulasi + rumus existing pada riwayat versi tidak berubah', /USULAN SIMULASI/.test(await p.locator('.pay-thr').innerText()) && await p.evaluate(() => HR7.ruleAt(HR.ensure(window.HL.state).f7, 'RUL-THR', '2611').formula.includes('gaji pokok + tunjangan tetap')));
  ok('THR model: dasar gaji pokok saja, < 1 bulan = 0', await p.evaluate(() => HR7.thrDemo(3600000, 0) === 0 && HR7.thrDemo(3600000, 6) === 1800000));
  await shot('NV02-04-aturan-thr', '.pay-thr');
  await go('hrd-pay-rules?id=RUL-RMB');
  ok('Reimburse tetap ada (detail, versi, status) walau disembunyikan', /Disembunyikan dari daftar/.test(await p.locator('#view').innerText()) && await p.evaluate(() => !!HR.ensure(window.HL.state).f7.rules.find(r => r.id === 'RUL-RMB')));

  /* Tambah komponen */
  await go('hrd-pay-rules');
  await p.click('[data-nv02-add]'); await p.waitForTimeout(200);
  ok('FT-15 Klik + Tambah Komponen membuka form', await p.locator('[data-nv02-form]').count() === 1);
  ok('Form: Rule ID auto (RUL-USR-01, readonly), Versi v1, Rumus default Nominal Fleksibel, jenis Pendapatan/Potongan', await p.inputValue('[data-nv02-form] [name=rid]') === 'RUL-USR-01' && await p.inputValue('[data-nv02-form] [name=ver]') === 'v1' && await p.inputValue('[data-nv02-form] [name=formula]') === 'Nominal Fleksibel' && JSON.stringify(await p.locator('[data-nv02-form] [name=kind] option').allInnerTexts()) === '["Pendapatan","Potongan"]');
  await shot('NV02-05-form-tambah', '.pay-nv02-form');
  ok('FT-17 Field wajib kosong: Simpan tidak dapat digunakan', await p.locator('[data-nv02-save]').isDisabled());
  await p.fill('[data-nv02-form] [name=name]', 'ab');
  ok('Validasi: nama < 3 karakter', /Minimal 3 karakter/.test(await p.locator('[data-nv02-err=name]').innerText()) && await p.locator('[data-nv02-save]').isDisabled());
  await shot('NV02-06-validasi-field', '.pay-nv02-form');
  await p.fill('[data-nv02-form] [name=name]', 'tunjangan  makan'); await p.fill('[data-nv02-form] [name=from]', '2026-12-01');
  ok('FT-18 Nama duplikat (beda huruf/spasi) ditolak', /sudah ada/.test(await p.locator('[data-nv02-err=name]').innerText()) && await p.locator('[data-nv02-save]').isDisabled());
  await shot('NV02-07-validasi-duplikat', '.pay-nv02-form');
  ok('Duplikat juga ditolak oleh model (bypass UI)', await p.evaluate(() => { try { window.HL.apply('hr:component-add', { name: 'Reimburse via payroll', kind: 'Pendapatan', from: '2026-12-01' }); } catch (e) { return false; } return /sudah ada/.test(document.querySelector('#view .status').textContent); }));
  await go('hrd-pay-rules?add=1');
  await p.fill('[data-nv02-form] [name=name]', 'Uang Kerajinan'); await p.fill('[data-nv02-form] [name=from]', '2026-12-01');
  await p.click('[data-nv02-cancel]'); await p.waitForTimeout(200);
  ok('FT-19 Batal: form tertutup, data tidak berubah', await p.locator('[data-nv02-form]').count() === 0 && (await rows()).length === 18 && !((await S())?.f7?.nv02?.added || []).length);
  await go('hrd-pay-rules?add=1');
  await p.fill('[data-nv02-form] [name=name]', 'Uang Kerajinan'); await p.selectOption('[data-nv02-form] [name=kind]', 'Pendapatan');
  await p.fill('[data-nv02-form] [name=formula]', '<img src=x onerror=alert(1)> Nominal Fleksibel'); await p.fill('[data-nv02-form] [name=from]', '2026-12-01');
  ok('Simpan aktif setelah data wajib lengkap', !(await p.locator('[data-nv02-save]').isDisabled()));
  await p.click('[data-nv02-save]'); await p.waitForTimeout(300);
  R = await rows();
  const nr = R.find(r => r[0].startsWith('RUL-USR-01'));
  ok('FT-16 Komponen baru tampil di tabel (v1, COA placeholder, Active)', !!nr && nr[1] === 'Uang Kerajinan' && /v1/.test(nr[4]) && /TO VERIFY Finance/.test(nr[5]) && /Active/.test(nr[6]));
  ok('Rumus/Ketentuan disimpan sebagai teks, tidak dieksekusi', await p.locator('table.pay-nv02 img').count() === 0 && /<img src=x/.test(nr[3]));
  ok('FT-25 Total komponen diperbarui (19 · Pendapatan 11)', /Total 19 komponen · Pendapatan 11 · Potongan 7 · Pengali 1 · Berbasis aturan 4 · Nominal Fleksibel 14 · Rumus lain \(demo\) 1/.test(await sum()), await sum());
  await shot('NV02-11-hasil-tambah', 'table.pay-nv02');
  await go('hrd-pay-rules?add=1');
  ok('Rule ID berikutnya RUL-USR-02', await p.inputValue('[data-nv02-form] [name=rid]') === 'RUL-USR-02');
  await p.fill('[data-nv02-form] [name=name]', 'Tunjangan Kehadiran'); await p.selectOption('[data-nv02-form] [name=kind]', 'Potongan'); await p.selectOption('[data-nv02-form] [name=status]', 'Inactive'); await p.fill('[data-nv02-form] [name=from]', '2027-01-01');
  await p.click('[data-nv02-save]'); await p.waitForTimeout(300);
  R = await rows();
  ok('FT-26 Rule ID unik (tidak ada duplikat)', new Set(R.map(r => r[0].split(/\s/)[0])).size === R.length, String(R.length));

  /* Status */
  const tTrp = '[data-nv02-toggle][data-id="RUL-TRP-D"]';
  await p.click(tTrp); await p.waitForTimeout(150);
  ok('FT-20 Ubah status Active: dialog konfirmasi tampil', await p.locator('[data-nv02-dialog]').evaluate(d => d.open) && await p.locator('#nv02-dlg-t').innerText() === 'Nonaktifkan Komponen?' && /menonaktifkan komponen Tunjangan Transport\?/.test(await p.locator('[data-nv02-dlg-body]').innerText()) && /Histori payroll sebelumnya tetap tersimpan/.test(await p.locator('[data-nv02-dlg-note]').innerText()));
  await shot('NV02-10-konfirmasi-status');
  await p.click('[data-nv02-dlg-cancel]'); await p.waitForTimeout(150);
  ok('FT-23 Batalkan: status tidak berubah', /Active/.test(await p.locator(tTrp).innerText()) && !(await p.locator('[data-nv02-dialog]').evaluate(d => d.open)));
  await p.click(tTrp); await p.waitForTimeout(150); await p.click('[data-nv02-dlg-ok]'); await p.waitForTimeout(300);
  ok('FT-21 Konfirmasi: status demo menjadi Inactive', /Inactive/.test(await p.locator(tTrp).innerText()) && await p.locator(tTrp).getAttribute('aria-checked') === 'false');
  ok('FT-24 Komponen Inactive tetap tampil di tabel', (await rows()).some(r => r[1] === 'Tunjangan Transport' && /Inactive/.test(r[6])));
  await shot('NV02-09-status-inactive', 'table.pay-nv02 tbody tr:nth-child(3)');
  await shot('NV02-08-status-active', 'table.pay-nv02 tbody tr:nth-child(4)');
  ok('Ringkasan status diperbarui (Active 18, Inactive 2)', /Active 18 · Inactive 2/.test(await sum()), await sum());
  await p.click(tTrp); await p.waitForTimeout(150);
  ok('Dialog aktifkan kembali memakai pesan yang sesuai', await p.locator('#nv02-dlg-t').innerText() === 'Aktifkan Komponen?' && await p.locator('[data-nv02-dlg-ok]').innerText() === 'Aktifkan');
  await p.click('[data-nv02-dlg-ok]'); await p.waitForTimeout(300);
  ok('FT-22 Aktifkan kembali: status Active', /Active/.test(await p.locator(tTrp).innerText()));
  ok('Komponen wajib dikunci dari penonaktifan (Gaji Pokok, BPJS TK, BPJS Kes, PPh 21)', (await p.locator('[data-nv02-toggle]:disabled').evaluateAll(b => b.map(x => x.dataset.id))).join() === 'RUL-GAPOK,RUL-BPJSTK-D,RUL-BPJSKS-D,RUL-PPH');
  ok('Kunci juga ditegakkan model', await p.evaluate(() => { window.HL.apply('hr:component-status', { id: 'RUL-GAPOK', status: 'Inactive' }); return /komponen wajib/.test(document.querySelector('#view .status').textContent); }));
  await p.click('[data-nv02-toggle][data-id="RUL-LBR"]'); await p.waitForTimeout(150); await p.click('[data-nv02-dlg-ok]'); await p.waitForTimeout(300);
  const st = await S();
  ok('Audit log mencatat perubahan demo', (st.audit || []).some(a => /Status komponen payroll \(demo\)/.test(JSON.stringify(a))) && (st.audit || []).some(a => /Tambah komponen payroll \(demo\)/.test(JSON.stringify(a))));

  /* Keamanan payroll existing */
  ok('Payroll existing tidak berubah: THP batch Oktober & November sama setelah tambah komponen dan Inactive', JSON.stringify(await thp()) === JSON.stringify(thp0), JSON.stringify(thp0));
  ok('Aturan existing utuh: 11 Rule ID, versi tetap v1, nama asli tersimpan', await p.evaluate(() => { const f = HR.ensure(window.HL.state).f7; return f.rules.length === 11 && f.rules.every(r => r.versions.length === 1) && f.rules.find(r => r.id === 'RUL-KOM').name === 'Komisi layanan therapist'; }));
  ok('Snapshot Oktober (dikunci) tetap', await p.evaluate(() => HR7.batchOf(HR.ensure(window.HL.state), '2610').status === 'Dikunci' && HR7.batchOf(HR.ensure(window.HL.state), '2610').snapshot.versions['RUL-KOM'] === 1));
  ok('Tidak ada request ke API / non-GET selama interaksi demo', api.length === 0, api.slice(0, 3).join(' | '));

  /* RBAC */
  for (const r of ['finance-manager', 'owner', 'hrd-ops', 'therapist']) {
    await setRole(r); await go('hrd-pay-rules');
    ok(`RBAC ${r}: NV02 tetap ditolak (tanpa tabel/tombol)`, await p.locator('.hr-denied').count() === 1 && await p.locator('[data-nv02-add], table.pay-nv02').count() === 0);
  }
  await setRole('hrd');
  ok('RBAC model: role non-Manager HRD tidak bisa menambah komponen', await p.evaluate(() => { try { HR.update(window.HL.state, 'component-add', { role: 'finance-manager', by: 'x', name: 'Uji RBAC', kind: 'Pendapatan', from: '2026-12-01' }); return false; } catch (e) { return /Akses ditolak/.test(e.message); } }));

  /* Responsif */
  await p.setViewportSize({ width: 390, height: 844 });
  await go('hrd-pay-rules');
  const w = await p.evaluate(() => document.documentElement.scrollWidth);
  ok('Mobile 390 px: halaman tidak melebar (tabel bergulir di dalam wadah)', w <= 392, String(w));
  await shot('NV02-12-mobile');
  await go('hrd-pay-rules?add=1');
  ok('Mobile: form tambah dapat dipakai', await p.locator('[data-nv02-form] [name=name]').isVisible() && await p.evaluate(() => document.documentElement.scrollWidth) <= 392);
  ok('Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
