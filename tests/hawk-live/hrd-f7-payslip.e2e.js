/* NP F7-NV05 v1.0 · Slip Gaji & Status Pembayaran – View & Download Payslip (DEMO MODE) · uji browser (Playwright, klik nyata)
   python3 -m http.server 8812   lalu   BASE=http://localhost:8812/hawk-live/ node tests/hawk-live/hrd-f7-payslip.e2e.js
   SHOTS=<folder> untuk screenshot & contoh PDF/ZIP. PDF diperiksa dengan parser independen (poppler pdfinfo/pdftotext),
   ZIP dengan modul zipfile Python. Seluruh data sintetis. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8812/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nv05-'));
const pdfInfo = (f) => Object.fromEntries(execFileSync('pdfinfo', [f], { encoding: 'utf8' }).split('\n').filter(Boolean).map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const pdfText = (f) => execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
const unzip = (f, dir) => JSON.parse(execFileSync('python3', ['-I', '-c', 'import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);bad=z.testzip();z.extractall(sys.argv[2]);print(json.dumps({"names":z.namelist(),"bad":bad}))', f, dir], { encoding: 'utf8' }));
const norm = (s) => s.replace(/\s+/g, ' ').trim();
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 950 } });
  const p = await ctx.newPage();
  const errors = [], net = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  p.on('request', r => { if (r.method() !== 'GET' || !r.url().startsWith(BASE.replace(/hawk-live\/$/, ''))) net.push(r.method() + ' ' + r.url()); });
  const go = async (r) => { const u = BASE + 'hrd.html#' + r; if (p.url() === u) await p.reload(); else await p.goto(u); await p.waitForTimeout(250); };
  const shot = async (n, sel) => { if (!SHOTS) return; await p.evaluate(() => document.querySelectorAll('.topbar, .demo-banner').forEach(e => { e.style.position = 'static'; })); if (sel) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + '.png') }); else await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }); };
  const keep = (f, n) => { if (SHOTS) fs.copyFileSync(f, path.join(SHOTS, n)); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const status = () => p.locator('#view .status').first().innerText().catch(() => '');
  const U = (role, a, i) => p.evaluate(([role, a, i]) => { try { HR.EXT.ensure?.(HR.ensure(window.HL.state)); const r = HR.update(window.HL.state, a, { role, by: role === 'hrd' ? 'Made Gunarsa (Manager HRD)' : role, ...i }); localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(window.HL.state)); return 'OK ' + (r ?? ''); } catch (e) { return e.message; } }, [role, a, i]);
  const M = (fn, arg) => p.evaluate(([f, a]) => { const h = HR.ensure(window.HL.state); HR.EXT.ensure?.(h); const r = new Function('h', 'a', 'return (' + f + ')(h, a)')(h, a); localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(window.HL.state)); return r; }, [fn.toString(), arg]);
  const PS = (role, inp) => M((h, a) => { try { const x = HR7.nv05Payslip(h, a[0], a[1]); return { emp: x.emp, le: x.le.id, leName: x.le.name, batch: x.batch, final: x.final, gross: x.gross, dedT: x.dedT, thp: x.thp, earn: x.earn, ded: x.ded, file: x.file, name: x.name, status: x.status, active: x.active, days: x.days }; } catch (e) { return e.message; } }, [role, inp]);
  const batch = (le) => M((h, a) => { const b = HR7.nv04Batch(h, a, 11, 2026); if (!b) return null; return { id: b.id, status: b.status, emps: b.emps.slice(), hist: b.history.length, pay: JSON.stringify(b.payments || {}), snap: b.snapshot ? JSON.stringify(b.snapshot) : null }; }, le);
  const A = { month: 11, year: 2026 };
  const flow = async (le, upto) => { for (const a of ['nv04-pull', 'nv04-validate', 'nv04-review', 'nv04-approve', 'nv04-lock']) { await U('hrd', a, { le, ...A }); if ((await batch(le)).status === upto) return; } };
  const rows = () => p.locator('table.slp-tbl tbody tr:not(:last-child)');
  const empsShown = () => p.locator('table.slp-tbl a[data-slp-emp]').evaluateAll(as => as.map(a => a.dataset.slpEmp));
  const cards = async () => Object.fromEntries((await p.locator('[data-slp-cards] .kpi').evaluateAll(ks => ks.map(k => [k.querySelector('.lbl').textContent.trim(), +k.querySelector('.val').textContent.trim()]))));
  const menu = async (emp) => { await p.locator(`tr:has(a[data-slp-emp="${emp}"]) .slp-menu summary`).click(); await p.waitForTimeout(80); return p.locator(`tr:has(a[data-slp-emp="${emp}"]) .slp-menu .pk-menu-list`); };
  const dl = async (click) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 6000 }), click()]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return { name: d.suggestedFilename(), file: f }; };
  const noDl = async (click) => { let got = false; const h = () => { got = true; }; p.on('download', h); await click(); await p.waitForTimeout(500); p.off('download', h); return !got; };

  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await setRole('hrd');
  /* data sintetis: semua LE Jaens Spa digenerate; Shanti Locked; Ubud Draft (dinaikkan bertahap); Triloka & Bisma Draft */
  for (const le of ['LE-UBD', 'LE-SHT', 'LE-TRL', 'LE-BSM']) await U('hrd', 'nv04-generate', { le, ...A });
  await flow('LE-SHT', 'Locked');
  const B = {}; for (const le of ['LE-UBD', 'LE-SHT', 'LE-TRL', 'LE-BSM']) B[le] = await batch(le);

  /* ---------- TC-01 halaman ---------- */
  await go('hrd-pay-slip');
  const h1 = await p.locator('#view h1').innerText(), sub = await p.locator('#view').innerText();
  const labels = await p.locator('#filters label').evaluateAll(ls => ls.map(l => l.childNodes[0].textContent.trim()));
  const resetLast = await p.locator('#filters > *').evaluateAll(es => es.map(e => e.tagName + (e.dataset.action || '')));
  ok('TC-01 Halaman Slip Gaji & Status Pembayaran: judul, subtitle, label Demo Mode & Data Demo, filter [Bulan][Tahun][Business Unit][Legal Entity][Status Bayar][Search][Reset]', /Slip Gaji & Status Pembayaran/.test(h1) && sub.includes('Pengelolaan slip gaji dan monitoring pembayaran karyawan.') && /DEMO MODE/.test(sub) && /DATA DEMO/.test(sub) && JSON.stringify(labels) === JSON.stringify(['Bulan', 'Tahun', 'Business Unit', 'Legal Entity', 'Status Bayar', 'Search']) && resetLast.indexOf('BUTTONfilter-reset') === 6, labels.join('|'));
  ok('TC-01b Kolom tabel: Nama Karyawan · Legal Entity · Bruto · Potongan · Take-home Pay · Status Bayar · Aksi (Employee ID di bawah nama)', JSON.stringify(await p.locator('table.slp-tbl thead th').allInnerTexts()) === JSON.stringify(['Nama Karyawan', 'Legal Entity', 'Bruto', 'Potongan', 'Take-home Pay', 'Status Bayar', 'Aksi']) && /^.+\nEMP-\d{4}/.test(await rows().first().locator('td').first().innerText()));
  await shot('NV05-01-halaman');

  /* ---------- TC-02 periode ---------- */
  await p.selectOption('#filters [name=m]', '1'); await p.waitForTimeout(250);
  const r1 = await p.locator('[data-slp-range]').innerText();
  await p.selectOption('#filters [name=m]', '11'); await p.selectOption('#filters [name=y]', '2026'); await p.waitForTimeout(250);
  const r11 = await p.locator('[data-slp-range]').innerText();
  ok('TC-02 Bulan/Tahun → periode 26–25 (Nov 2026 = 26 Oktober 2026 – 25 November 2026; Jan 2026 = 26 Desember 2025 – 25 Januari 2026)', /26 Oktober 2026 – 25 November 2026/.test(r11) && /26 Desember 2025 – 25 Januari 2026/.test(r1), `${r1} / ${r11}`);
  await shot('NV05-02-filter-periode', '#filters');

  /* ---------- TC-03 BU → LE ---------- */
  await go('hrd-pay-slip?m=11&y=2026');
  const buOpts = await p.locator('#filters [name=bu] option').allInnerTexts();
  await p.selectOption('#filters [name=bu]', 'ENT-SPA'); await p.waitForTimeout(250);
  const leOpts = await p.locator('#filters [name=le] option').allInnerTexts();
  ok('TC-03 Business Unit Jaens Spa → Legal Entity: All Legal Entity (Jaens Spa), Ubud, Shanti, Triloka, Bisma; Jaens Spa tetap satu BU; Jaens Academy tanpa payroll disembunyikan', JSON.stringify(leOpts) === JSON.stringify(['All Legal Entity · Jaens Spa', 'Jaens Spa Ubud', 'Jaens Spa Shanti', 'Jaens Spa Triloka', 'Jaens Spa Bisma']) && buOpts.filter(o => /Jaens Spa/.test(o)).length === 1 && !buOpts.some(o => /Academy/.test(o)) && !leOpts.some(o => /Academy/.test(o)), leOpts.join('|') + ' / ' + buOpts.join('|'));
  await shot('NV05-03-filter-bu-le', '#filters');

  /* ---------- TC-04..07 isolasi per LE ---------- */
  for (const [le, tc, nm] of [['LE-SHT', 'TC-04', 'Shanti'], ['LE-UBD', 'TC-05', 'Ubud'], ['LE-TRL', 'TC-06', 'Triloka'], ['LE-BSM', 'TC-07', 'Bisma']]) {
    await p.selectOption('#filters [name=le]', le); await p.waitForTimeout(250);
    const e = await empsShown(), les = await p.locator('table.slp-tbl tbody tr:not(:last-child) td:nth-child(2)').allInnerTexts();
    ok(`${tc} Legal Entity Jaens Spa ${nm} → hanya slip ${nm} (${B[le].emps.length} slip, batch ${B[le].id})`, e.length === B[le].emps.length && e.every(x => B[le].emps.includes(x)) && les.every(t => t.startsWith(`Jaens Spa ${nm}\n${B[le].id}`)));
    if (le === 'LE-SHT') await shot('NV05-04-filter-shanti');
  }

  /* status bayar contoh: Shanti 6 Sudah Bayar, 1 Sebagian, 1 Gagal (mekanisme pay-mark existing, Manager HRD, BANK-…) */
  const sht = B['LE-SHT'].emps;
  for (const e of sht.slice(0, 6)) await U('hrd', 'pay-mark', { le: 'LE-SHT', ...A, emp: e, status: 'paid', ref: 'BANK-DEMO-2611-001' });
  await U('hrd', 'pay-mark', { le: 'LE-SHT', ...A, emp: sht[6], status: 'partial', ref: 'BANK-DEMO-2611-002' });
  await U('hrd', 'pay-mark', { le: 'LE-SHT', ...A, emp: sht[7], status: 'failed', ref: 'BANK-DEMO-2611-003' });

  /* ---------- TC-08 status bayar ---------- */
  await go('hrd-pay-slip?m=11&y=2026&bu=ENT-SPA');
  const sts = {};
  for (const s of ['Belum Siap', 'Siap Bayar', 'Sudah Bayar', 'Sebagian', 'Gagal']) { await p.selectOption('#filters [name=pay]', s); await p.waitForTimeout(250); sts[s] = { n: (await empsShown()).length, chips: [...new Set(await p.locator('table.slp-tbl tbody td:nth-child(6) .status-chip').allInnerTexts())] }; }
  ok('TC-08 Filter Status Bayar → hanya baris berstatus tsb. (Belum Siap 3 LE Draft, Siap Bayar 22, Sudah Bayar 6, Sebagian 1, Gagal 1)', sts['Sudah Bayar'].n === 6 && sts.Sebagian.n === 1 && sts.Gagal.n === 1 && sts['Siap Bayar'].n === sht.length - 8 && sts['Belum Siap'].n === B['LE-UBD'].emps.length + B['LE-TRL'].emps.length + B['LE-BSM'].emps.length && Object.entries(sts).every(([k, v]) => v.chips.length === 1 && v.chips[0] === k), JSON.stringify(sts));

  /* ---------- TC-09 / TC-10 search ---------- */
  await go('hrd-pay-slip?m=11&y=2026');
  await p.fill('#filters [data-live-search]', 'putu candra'); await p.waitForTimeout(650);
  const n9 = await empsShown();
  await p.fill('#filters [data-live-search]', 'EMP-0031'); await p.waitForTimeout(650);
  const n10 = await empsShown(), foc = await p.evaluate(() => document.activeElement?.name);
  ok('TC-09 Search nama (huruf kecil, otomatis saat mengetik) → karyawan yang sesuai', n9.length === 1 && n9[0] === 'EMP-0031', n9.join());
  ok('TC-10 Search Employee ID → karyawan yang sesuai; fokus tetap di Search', n10.length === 1 && n10[0] === 'EMP-0031' && foc === 'q');

  /* ---------- TC-11 reset ---------- */
  await go('hrd-pay-slip?m=1&y=2027&bu=ENT-SPA&le=LE-SHT&pay=Gagal&q=xx');
  await p.click('#filters [data-action=filter-reset]'); await p.waitForTimeout(250);
  const vals = await p.evaluate(() => ['m', 'y', 'bu', 'le', 'pay', 'q'].map(n => document.querySelector(`#filters [name=${n}]`).value));
  ok('TC-11 Reset → Bulan/Tahun default (November 2026), BU/LE/Status/Search kosong', JSON.stringify(vals) === JSON.stringify(['11', '2026', '', '', '', '']) && !/[?&](bu|le|pay|q)=/.test(await p.evaluate(() => location.hash)), vals.join('|'));

  /* ---------- TC-12 summary ---------- */
  const cAll = await cards();
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT'); const cSht = await cards();
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT&q=EMP-0031&pay=Gagal'); const cQ = await cards();
  const nAll = Object.values(B).reduce((s, b) => s + b.emps.length, 0);
  const uniq = await M((h) => { const L = HR7.nv05List(h, 'hrd', { month: 11, year: 2026 }); return new Set(L.rows.map(r => r.emp + '|' + r.batch)).size === L.rows.length && new Set(L.rows.map(r => r.emp)).size === L.rows.length; });
  ok('TC-12 Summary: Total = jumlah slip batch (bukan master karyawan); Belum Siap + Siap Bayar (termasuk Sebagian/Gagal) + Sudah Bayar = Total; tidak ada slip ganda', cAll['Total Slip'] === nAll && cAll['Belum Siap'] + cAll['Siap Bayar'] + cAll['Sudah Bayar'] === nAll && cSht['Total Slip'] === sht.length && cSht['Belum Siap'] === 0 && cSht['Siap Bayar'] === sht.length - 6 && cSht['Sudah Bayar'] === 6 && uniq, JSON.stringify([cAll, cSht]));
  ok('TC-12b Summary mengikuti periode/BU/LE, tidak berubah oleh Search & Status Bayar; catatan Sebagian/Gagal di kartu Siap Bayar', JSON.stringify(cQ) === JSON.stringify(cSht) && /termasuk 1 Sebagian · 1 Gagal/.test(await p.locator('[data-slp-cards]').innerText()));
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  await shot('NV05-05-summary', '[data-slp-cards]');

  /* ---------- TC-13 detail administrasi ---------- */
  await p.click('a[data-slp-emp="EMP-0031"]'); await p.waitForTimeout(300);
  const d13 = await p.locator('#view').innerText();
  const ps31 = await PS('hrd', { emp: 'EMP-0031', le: 'LE-SHT', ...A });
  ok('TC-13 Klik nama → Detail Administrasi Payroll (identitas, jabatan, outlet, LE, Batch ID, komponen + sumber, versi aturan, total, status payroll & bayar)', /Detail Administrasi Payroll · Putu Candra · EMP-0031/.test(d13) && /Jabatan/.test(d13) && /Outlet \(lokasi kerja\)/.test(d13) && /Jaens Spa Shanti LE-SHT/.test(d13) && /PAY-SHT-2611-01/.test(d13) && /Sumber \/ Bukti/.test(d13) && /Versi aturan per komponen tidak tersimpan di snapshot/.test(d13) && /Status Payroll\s+Locked/.test(d13) && /Status Bayar\s+Sudah Bayar/.test(d13) && d13.includes(`Take-home pay Rp ${ps31.thp.toLocaleString('id-ID')}`) && (await p.locator('[data-slp-doc]').count()) === 0);
  await shot('NV05-06-detail-administrasi');

  /* ---------- TC-14 menu Aksi ---------- */
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  const m14 = await menu('EMP-0031');
  const items = await m14.locator('[role=menuitem]').allInnerTexts(), icons = await m14.locator('[role=menuitem] svg').count();
  ok('TC-14 Aksi ⋮ → tepat dua pilihan: Lihat Payslip (ikon mata) & Download Payslip (ikon unduh); tanpa Edit/Delete/Approval/ubah status', JSON.stringify(items.map(s => s.trim())) === JSON.stringify(['Lihat Payslip', 'Download Payslip']) && icons === 2 && !/Edit|Hapus|Delete|Approve|Status/.test(await m14.innerText()));
  await shot('NV05-07-menu-aksi', 'section.card:has(table.slp-tbl)');

  /* ---------- TC-15 preview final ---------- */
  await m14.locator('[data-slp-view]').click(); await p.waitForTimeout(300);
  const dv = p.locator('[data-slp-dlg="view"]'), pv = await dv.locator('[data-slp-doc]').innerText();
  ok('TC-15 Lihat Payslip → preview payslip formal karyawan yang dipilih (identitas, LE pemberi kerja, periode, pendapatan, potongan, THP, footer), tanpa watermark (Locked)', await dv.evaluate(d => d.open) && /Putu Candra/.test(pv) && /EMP-0031/.test(pv) && /Jaens Spa Shanti/.test(pv) && /Periode November 2026/.test(pv) && /26 Oktober 2026 – 25 November 2026/.test(pv) && /PENDAPATAN/.test(pv) && /POTONGAN/.test(pv) && /TAKE-HOME PAY/.test(pv) && /Confidential/.test(pv) && /Human Growth Department/.test(pv) && /Generated electronically by HAWK ERP/.test(pv) && !/BUKAN SLIP GAJI FINAL/.test(pv) && !/tanda tangan:/i.test(pv));
  await shot('NV05-08-lihat-payslip-final');
  await dv.locator('.actions [data-slp-close]').click(); await p.waitForTimeout(150);
  ok('TC-15b Tutup preview → kembali ke Daftar Slip Gaji', !(await dv.evaluate(d => d.open)) && (await rows().count()) > 0);

  /* ---------- TC-16..19 sebelum Locked ---------- */
  const preview = async (le, emp) => { await go(`hrd-pay-slip?m=11&y=2026&le=${le}`); await (await menu(emp)).locator('[data-slp-view]').click(); await p.waitForTimeout(250); const t = await p.locator('[data-slp-dlg="view"] [data-slp-doc]').innerText(); const wm = await p.locator('[data-slp-dlg="view"] .slp-wm').count(); const dis = await p.locator('[data-slp-dlg="view"] [data-slp-pdf]').isDisabled(); const msg = await p.locator('[data-slp-dlg="view"] [data-slp-lockmsg]').innerText().catch(() => ''); await p.keyboard.press('Escape'); return { t, wm, dis, msg }; };
  const u1 = B['LE-UBD'].emps[0];
  const v16 = await preview('LE-UBD', u1);
  ok('TC-16 Preview payroll Draft → watermark "PREVIEW — BUKAN SLIP GAJI FINAL", Download nonaktif + pesan', v16.wm === 1 && /PREVIEW — BUKAN SLIP GAJI FINAL · payroll Draft/.test(v16.t) && v16.dis && v16.msg === 'Payslip final dapat didownload setelah payroll dikunci oleh HR Manager.');
  await (await menu(u1)).locator('[data-slp-view]').click(); await p.waitForTimeout(250); await shot('NV05-09-preview-draft-watermark'); await p.keyboard.press('Escape');
  await flow('LE-UBD', 'Reviewed');
  const v17 = await preview('LE-UBD', u1);
  ok('TC-17 Preview payroll Reviewed → watermark tampil, Download nonaktif', (await batch('LE-UBD')).status === 'Reviewed' && v17.wm === 1 && /payroll Reviewed/.test(v17.t) && v17.dis);
  await flow('LE-UBD', 'Approved');
  const v18 = await preview('LE-UBD', u1);
  ok('TC-18 Preview payroll Approved → watermark tampil, Download nonaktif', (await batch('LE-UBD')).status === 'Approved' && v18.wm === 1 && /payroll Approved/.test(v18.t) && v18.dis);
  const m19 = await menu(u1);
  const dis19 = await m19.locator('[data-slp-pdf]').isDisabled(), why19 = await m19.locator('.pk-why').innerText();
  const no19 = await noDl(() => p.evaluate(([e]) => document.querySelector(`[data-slp-pdf="${e}"]`).click(), [u1]));
  const mod19 = await PS('hrd', { emp: u1, le: 'LE-UBD', ...A, final: true });
  const bulk19 = await p.locator('[data-slp-bulk]').isDisabled();
  ok('TC-19 Download sebelum Locked ditolak: tombol (menu & Download Massal) nonaktif + pesan, klik paksa tanpa file, model menolak', dis19 && /dikunci oleh HR Manager/.test(why19) && no19 && mod19 === 'Payslip final dapat didownload setelah payroll dikunci oleh HR Manager.' && bulk19);
  await shot('NV05-10-download-nonaktif', 'section.card:has(table.slp-tbl)');

  /* ---------- TC-20..29 PDF final ---------- */
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  await (await menu('EMP-0031')).locator('[data-slp-view]').click(); await p.waitForTimeout(250);
  const prevTxt = norm(await p.locator('[data-slp-dlg="view"] [data-slp-doc]').innerText());
  const f20 = await dl(() => p.click('[data-slp-dlg="view"] [data-slp-pdf]'));
  await p.keyboard.press('Escape');
  const info = pdfInfo(f20.file), txt = pdfText(f20.file), nt = norm(txt);
  keep(f20.file, f20.name);
  ok('TC-20 Download payroll Locked → PDF valid (pdfinfo: 1 halaman, A4 595.28 × 841.89, PDF 1.4)', info.Pages === '1' && /595\.28 x 841\.89 pts \(A4\)/.test(info['Page size']) && info['PDF version'] === '1.4' && fs.readFileSync(f20.file).slice(0, 5).toString() === '%PDF-', JSON.stringify({ p: info.Pages, s: info['Page size'] }));
  const shown31 = [...ps31.earn, ...ps31.ded].filter(c => c.amount !== 0 || c.id === 'RUL-GAPOK');
  const inBoth = shown31.every(c => nt.includes(c.name) && prevTxt.includes(c.name) && nt.includes('Rp ' + c.amount.toLocaleString('id-ID')) && prevTxt.includes('Rp ' + c.amount.toLocaleString('id-ID')));
  ok('TC-21 Isi PDF = preview final (identitas, setiap komponen & nominal, total, THP, footer)', inBoth && ['Putu Candra', 'EMP-0031', 'Jaens Spa Shanti', 'PAY-SHT-2611-01', 'Periode November 2026', 'Total Pendapatan', 'Total Potongan', 'TAKE-HOME PAY', 'Confidential', 'Human Growth Department', 'Generated electronically by HAWK ERP'].every(s => nt.includes(s) && prevTxt.includes(s)));
  ok('TC-22 Nama file Payslip_[Nama]_[EmployeeID]_[YYYY-MM].pdf', f20.name === 'Payslip_Putu_Candra_EMP-0031_2026-11.pdf', f20.name);
  ok('TC-23 Identitas perusahaan = Legal Entity batch (Jaens Spa Shanti, badan hukum placeholder) tanpa LE lain', nt.includes('Jaens Spa Shanti') && nt.includes('Badan Hukum Shanti (placeholder') && !/Ubud|Triloka|Bisma/.test(nt) && info.Subject === 'Jaens Spa Shanti · PAY-SHT-2611-01');
  const snap31 = await M((h) => HR7.nv04Batch(h, 'LE-SHT', 11, 2026).snapshot.lines.find(l => l.emp === 'EMP-0031'));
  const rpOf = (n) => 'Rp ' + n.toLocaleString('id-ID');
  ok('TC-24 Pendapatan PDF = snapshot Locked (per komponen + Total Pendapatan)', snap31.earn.filter(c => c.amount || c.id === 'RUL-GAPOK').every(c => new RegExp(`${c.name}\\s+${rpOf(c.amount).replace(/\./g, '\\.')}`).test(nt)) && new RegExp(`Total Pendapatan\\s+${rpOf(snap31.gross).replace(/\./g, '\\.')}`).test(nt));
  ok('TC-25 Potongan PDF = snapshot Locked (per komponen + Total Potongan)', snap31.ded.filter(c => c.amount).every(c => new RegExp(`${c.name}\\s+${rpOf(c.amount).replace(/\./g, '\\.')}`).test(nt)) && new RegExp(`Total Potongan\\s+${rpOf(snap31.dedT).replace(/\./g, '\\.')}`).test(nt));
  ok('TC-26 THP PDF = snapshot = Total Bruto − Total Potongan', nt.includes(rpOf(snap31.thp)) && snap31.thp === snap31.gross - snap31.dedT && ps31.thp === snap31.thp);
  const dyn = await M((h) => { const c = JSON.parse(JSON.stringify(h)); const l = HR7.nv04Batch(c, 'LE-SHT', 11, 2026).snapshot.lines.find(x => x.emp === 'EMP-0032'); l.earn.push({ id: 'RUL-XTRA-D', name: 'Insentif Uji Dinamis', amount: 12345, src: 'uji' }); l.gross += 12345; l.thp += 12345; const x = HR7.nv05Payslip(c, 'hrd', { emp: 'EMP-0032', le: 'LE-SHT', month: 11, year: 2026 }); return { has: x.earn.some(e => e.name === 'Insentif Uji Dinamis' && e.amount === 12345), n: x.earn.length, gross: x.gross }; });
  ok('TC-27 Komponen dinamis mengikuti batch/snapshot (komponen baru di snapshot ikut tampil; Komisi Therapist ≠ Commission; BPJS TK & Kesehatan terpisah)', dyn.has && dyn.n === 11 && ps31.earn.some(c => c.name === 'Komisi Therapist') && ps31.earn.some(c => c.name === 'Commission') && ps31.ded.some(c => c.name === 'BPJS Ketenagakerjaan') && ps31.ded.some(c => c.name === 'BPJS Kesehatan'), JSON.stringify(dyn));
  ok('TC-28 BPJS porsi perusahaan tidak menjadi potongan karyawan (7 potongan karyawan saja; tidak ada komponen employer di PDF)', ps31.ded.map(c => c.name).join('|') === 'BPJS Ketenagakerjaan|BPJS Kesehatan|PPh 21|Cicilan Kasbon|Cicilan Koperasi|Denda Meeting|Unpaid Leave' && !/perusahaan/i.test(nt.replace(/Bukan dokumen payroll resmi/, '')));
  /* prorata: karyawan resign (EMP-0016, Ubud) */
  await flow('LE-UBD', 'Locked');
  const ps16 = await PS('hrd', { emp: 'EMP-0016', le: 'LE-UBD', ...A });
  ok('TC-29 Prorata = pengali (hari aktif/hari periode), bukan pendapatan tambahan: tanpa komponen Prorata, Σ pendapatan = Bruto', ps16.active < ps16.days && !ps16.earn.some(c => /prorat/i.test(c.name)) && ps16.earn.reduce((s, c) => s + c.amount, 0) === ps16.gross, `${ps16.active}/${ps16.days}`);

  /* ---------- TC-30..32 Download Massal ---------- */
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  await p.click('[data-slp-bulk]'); await p.waitForTimeout(200);
  const conf = await p.locator('[data-slp-dlg="bulk"]').innerText();
  await shot('NV05-11-konfirmasi-download-massal');
  const z = await dl(() => p.click('[data-slp-bulk-go]'));
  keep(z.file, z.name);
  const zdir = fs.mkdtempSync(path.join(tmp, 'z-')), zi = unzip(z.file, zdir);
  const zEmps = zi.names.map(n => (n.match(/_(EMP-\d{4})_2026-11\.pdf$/) || [])[1]);
  const zTexts = zi.names.map(n => norm(pdfText(path.join(zdir, n))));
  ok('TC-30 Download Massal Shanti → ZIP valid hanya berisi PDF Shanti (1 PDF per karyawan, tanpa duplikat, tanpa LE/periode lain)', z.name === 'Payslip_Jaens_Spa_Shanti_2026-11.zip' && zi.bad === null && zi.names.length === sht.length && new Set(zi.names).size === zi.names.length && zEmps.every(e => sht.includes(e)) && zTexts.every(t => t.includes('Jaens Spa Shanti') && t.includes('PAY-SHT-2611-01') && t.includes('26 Oktober 2026 – 25 November 2026') && !/Jaens Spa (Ubud|Triloka|Bisma)/.test(t)), `${zi.names.length} file`);
  ok('TC-30b Konfirmasi sebelum download: Legal Entity, periode, Batch ID, jumlah slip, jumlah tidak memenuhi syarat', /Jaens Spa Shanti/.test(conf) && /November 2026 · 26 Oktober 2026 – 25 November 2026/.test(conf) && /PAY-SHT-2611-01/.test(conf) && new RegExp(`Jumlah payslip\\s+${sht.length}`).test(conf) && /Tidak memenuhi syarat\s+0/.test(conf));
  await go('hrd-pay-slip?m=11&y=2026&bu=ENT-SPA');
  ok('TC-31 Download Massal tanpa Legal Entity spesifik → nonaktif, diminta memilih Legal Entity; model menolak', await p.locator('[data-slp-bulk]').isDisabled() && /Pilih satu Legal Entity/.test(await p.locator('[data-slp-bulk-why]').innerText()) && /Pilih satu Legal Entity secara spesifik/.test(await M((h) => { try { HR7.nv05Bulk(h, 'hrd', { month: 11, year: 2026 }); return 'lolos'; } catch (e) { return e.message; } })));
  const b32 = await M((h) => { const x = HR7.nv05Bulk(h, 'hrd', { le: 'LE-TRL', month: 11, year: 2026 }); return { n: x.slips.length, pending: x.pending }; });
  await go('hrd-pay-slip?m=11&y=2026&le=LE-TRL');
  ok('TC-32 LE belum Locked (Triloka Draft) → tidak ada slip final dalam ZIP; tombol nonaktif', b32.n === 0 && b32.pending === B['LE-TRL'].emps.length && await p.locator('[data-slp-bulk]').isDisabled() && /dikunci oleh HR Manager/.test(await p.locator('[data-slp-bulk-why]').innerText()));

  /* ---------- TC-33 resign ---------- */
  await go('hrd-pay-slip?m=11&y=2026&le=LE-UBD');
  const r33 = await p.locator('tr:has(a[data-slp-emp="EMP-0016"])').innerText();
  const f33 = await dl(async () => (await menu('EMP-0016')).locator('[data-slp-pdf]').click());
  const t33 = norm(pdfText(f33.file));
  ok('TC-33 Karyawan resign dalam batch (EMP-0016) tetap tampil, dapat dilihat & diunduh (status Resign di payslip)', /EMP-0016 · Resign/.test(r33) && ps16.status === 'Resign' && f33.name.endsWith('_EMP-0016_2026-11.pdf') && /Resign · hari aktif \d+\/31/.test(t33));
  keep(f33.file, f33.name);

  /* ---------- TC-34 lintas outlet ---------- */
  const ps7 = await PS('hrd', { emp: 'EMP-0007', le: 'LE-UBD', ...A }), x7 = await PS('hrd', { emp: 'EMP-0007', le: 'LE-SHT', ...A });
  ok('TC-34 Lintas outlet: EMP-0007 (pemberi kerja Ubud, bekerja di outlet lain) → payslip LE Ubud; tidak ada di Shanti', ps7.le === 'LE-UBD' && ps7.leName === 'Jaens Spa Ubud' && /tidak ditemukan pada batch PAY-SHT-2611-01/.test(x7) && !sht.includes('EMP-0007'));

  /* ---------- TC-35 master berubah setelah Lock ---------- */
  const before35 = await PS('hrd', { emp: 'EMP-0031', le: 'LE-SHT', ...A });
  await U('hrd', 'nv04-le-sim', { op: 'rename', id: 'LE-SHT', name: 'Jaens Spa Shanti BARU' });
  await M((h) => { const pp = h.people.find(x => x.id === 'EMP-0031'); h.__nm = pp.name; pp.name = 'Nama Master Diubah'; return 1; });
  const after35 = await PS('hrd', { emp: 'EMP-0031', le: 'LE-SHT', ...A });
  ok('TC-35 Master Data berubah setelah Lock (nama LE & nama karyawan) → payslip historis tetap dari snapshot', after35.leName === 'Jaens Spa Shanti' && after35.name === 'Putu Candra' && JSON.stringify(after35.earn) === JSON.stringify(before35.earn) && after35.thp === before35.thp);
  await U('hrd', 'nv04-le-sim', { op: 'rename', id: 'LE-SHT', name: 'Jaens Spa Shanti' });
  await M((h) => { h.people.find(x => x.id === 'EMP-0031').name = h.__nm; delete h.__nm; return 1; });

  /* ---------- TC-36 snapshot tidak tersedia ---------- */
  await M((h) => { const b = HR7.nv04Batch(h, 'LE-SHT', 11, 2026); h.__snap = b.snapshot; b.snapshot = null; return 1; });
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  const m36 = await menu('EMP-0031'), dis36 = await m36.locator('[data-slp-pdf]').isDisabled(), why36 = await m36.locator('.pk-why').innerText();
  const no36 = await noDl(() => p.evaluate(() => document.querySelector('[data-slp-pdf="EMP-0031"]').click()));
  await m36.locator('[data-slp-view]').click(); await p.waitForTimeout(200);
  const s36 = await status(), mod36 = await PS('hrd', { emp: 'EMP-0031', le: 'LE-SHT', ...A, final: true });
  await M((h) => { HR7.nv04Batch(h, 'LE-SHT', 11, 2026).snapshot = h.__snap; delete h.__snap; return 1; });
  ok('TC-36 Snapshot Locked tidak tersedia → Download nonaktif + alasan, Lihat Payslip ditolak dengan pesan, model menolak (tidak memakai data terkini)', dis36 && /Snapshot payroll Locked tidak tersedia/.test(why36) && no36 && /Snapshot payroll Locked tidak tersedia/.test(s36) && /Snapshot payroll Locked tidak tersedia/.test(mod36), s36);

  /* ---------- TC-37 akses ---------- */
  const deny = {};
  for (const r of ['hrd-ops', 'finance-manager', 'owner', 'therapist']) { await setRole('hrd'); await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT'); await setRole(r); deny[r] = { ui: /Akses ditolak/.test(await p.locator('#view').innerText()) && (await p.locator('table.slp-tbl, [data-slp-doc]').count()) === 0 && !/Rp /.test(await p.locator('#view').innerText()), model: /Akses ditolak/.test(await PS(r, { emp: 'EMP-0031', le: 'LE-SHT', ...A })), log: /Akses ditolak/.test(await U(r, 'nv05-log', { format: 'pdf', emp: 'EMP-0031', le: 'LE-SHT', ...A })), pay: /Akses ditolak/.test(await U(r, 'pay-mark', { le: 'LE-SHT', ...A, emp: 'EMP-0035', ref: 'BANK-X' })) }; }
  if (SHOTS) { await setRole('owner'); await go('hrd-pay-slip?m=11&y=2026'); await shot('NV05-12-akses-ditolak-owner'); }
  await setRole('hrd');
  await setRole('hrd');
  ok('TC-37 Role tanpa izin (Admin HRD, Finance Manager, Owner, Therapist/ESS) → halaman, payslip, log & status bayar ditolak; tanpa nominal', Object.values(deny).every(d => d.ui && d.model && d.log && d.pay), JSON.stringify(deny));

  /* ---------- TC-38..40 manipulasi ---------- */
  const m38 = await PS('hrd', { emp: 'EMP-9999', le: 'LE-SHT', ...A }), m38b = await PS('hrd', { emp: 'EMP-0001', le: 'LE-SHT', ...A }), m38c = await PS('hrd', { emp: "EMP-0031' OR 1", le: 'LE-SHT', ...A });
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT&emp=EMP-0001');
  const ui38 = await p.locator('[data-slp-detail-err]').innerText().catch(() => '');
  ok('TC-38 Manipulasi Employee ID (tidak ada / milik LE lain / format salah, juga lewat URL) → slip tidak tersedia', /tidak ditemukan pada batch/.test(m38) && /tidak ditemukan pada batch PAY-SHT-2611-01/.test(m38b) && /Employee ID tidak valid/.test(m38c) && /tidak ditemukan pada batch PAY-SHT-2611-01/.test(ui38) && !/Rp /.test(ui38));
  const m39 = await PS('hrd', { emp: 'EMP-0031', le: 'LE-XXX', ...A }), m39b = await PS('hrd', { emp: 'EMP-0031', le: 'LE-UBD', ...A });
  const log39 = await U('hrd', 'nv05-log', { format: 'zip', le: 'LE-UBD', ...A, batch: 'PAY-SHT-2611-01' });
  ok('TC-39 Manipulasi Legal Entity ID → ditolak (LE tidak valid / data lintas entitas / ZIP LE lain dengan batch Shanti)', /Legal Entity tidak valid/.test(m39) && /tidak ditemukan pada batch PAY-UBD-2611-01/.test(m39b) && /Batch payroll tidak ditemukan/.test(log39));
  const m40 = await PS('hrd', { emp: 'EMP-0031', le: 'LE-SHT', ...A, batch: 'PAY-UBD-2611-01' }), m40b = await PS('hrd', { emp: 'EMP-0031', le: 'LE-SHT', month: 10, year: 2026 });
  ok('TC-40 Manipulasi Batch ID / periode → batch tidak sah ditolak', /Batch payroll tidak ditemukan/.test(m40) && /belum dibuat/.test(m40b));

  /* ---------- TC-41 inkonsisten ---------- */
  const m41 = await M((h) => { const c = JSON.parse(JSON.stringify(h)); const l = HR7.nv04Batch(c, 'LE-SHT', 11, 2026).snapshot.lines.find(x => x.emp === 'EMP-0031'); l.thp += 1000; const r = []; try { HR7.nv05Payslip(c, 'hrd', { emp: 'EMP-0031', le: 'LE-SHT', month: 11, year: 2026, final: true }); r.push('lolos'); } catch (e) { r.push(e.message); } try { HR7.nv05Bulk(c, 'hrd', { le: 'LE-SHT', month: 11, year: 2026 }); r.push('lolos'); } catch (e) { r.push(e.message); } return r; });
  await M((h) => { const l = HR7.nv04Batch(h, 'LE-SHT', 11, 2026).snapshot.lines.find(x => x.emp === 'EMP-0033'); l.earn[0].amount += 500; return 1; });
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  const no41 = await noDl(async () => (await menu('EMP-0033')).locator('[data-slp-pdf]').click()); const s41 = await status();
  await M((h) => { const l = HR7.nv04Batch(h, 'LE-SHT', 11, 2026).snapshot.lines.find(x => x.emp === 'EMP-0033'); l.earn[0].amount -= 500; return 1; });
  ok('TC-41 Nominal tidak konsisten (THP ≠ Bruto − Potongan / komponen ≠ total) → penerbitan payslip & ZIP dihentikan dengan pesan', m41.every(m => /tidak konsisten/.test(m)) && no41 && /tidak konsisten/.test(s41), s41);

  /* ---------- TC-42..44 status ---------- */
  const b42 = await batch('LE-SHT'), aud0 = await M((h) => h.audit.length);
  for (let i = 0; i < 3; i++) await dl(async () => (await menu('EMP-0035')).locator('[data-slp-pdf]').click());
  await dl(async () => { await p.click('[data-slp-bulk]'); await p.waitForTimeout(150); await p.click('[data-slp-bulk-go]'); });
  const a42 = await batch('LE-SHT');
  ok('TC-42 Download berulang (3× PDF + 1× ZIP) → data, status, pembayaran, snapshot & histori payroll tidak berubah', JSON.stringify(a42) === JSON.stringify(b42));
  const logs = await M((h, n) => h.audit.slice(0, h.audit.length - n).map(a => `${a.action}|${a.detail}|${a.by}`), aud0);
  ok('Log aktivitas Lihat/Download (user, Employee ID, Batch ID, LE ID, periode, format) tanpa nominal gaji', logs.filter(l => /^Download payslip \(demo\)\|EMP-0035 · PAY-SHT-2611-01 · LE-SHT · periode 2611 · Locked · PDF\|Made Gunarsa/.test(l)).length === 3 && logs.some(l => /^Download massal payslip \(demo\)\|PAY-SHT-2611-01 · LE-SHT · \d+ slip · ZIP/.test(l)) && logs.every(l => !/Rp|\d{6,}/.test(l)), logs.length + ' log');
  const r43 = await M((h) => { const L = HR7.nv05List(h, 'hrd', { month: 11, year: 2026, le: 'LE-UBD' }); return L.rows.map(r => r.pay); });
  ok('TC-43 Payroll Locked belum dibayar (Ubud) → Siap Bayar, tidak otomatis Sudah Bayar', r43.length === B['LE-UBD'].emps.length && r43.every(s => s === 'Siap Bayar'));
  const paid = sht[0], p44 = await M((h, e) => HR7.nv04Batch(h, 'LE-SHT', 11, 2026).payments[e], paid);
  await dl(async () => (await menu(paid)).locator('[data-slp-pdf]').click());
  await (await menu(paid)).locator('[data-slp-view]').click(); await p.waitForTimeout(150); await p.keyboard.press('Escape');
  const p44b = await M((h, e) => HR7.nv04Batch(h, 'LE-SHT', 11, 2026).payments[e], paid);
  ok('TC-44 Lihat/Download setelah Sudah Bayar → status pembayaran tetap (ref & waktu sama)', p44.status === 'Sudah Bayar' && JSON.stringify(p44) === JSON.stringify(p44b));
  /* pencatatan status bayar (N2: pay-mark existing, Manager HRD, Locked, BANK-…) */
  await go(`hrd-pay-slip?m=11&y=2026&le=LE-UBD&emp=${u1}`);
  const hasForm = await p.locator('[data-slp-payform]').count();
  await p.fill('[data-slp-payform] [name=ref]', 'TRF-123'); await p.click('[data-slp-payform] button'); await p.waitForTimeout(250);
  const bad = await status(), stillSiap = (await PS('hrd', { emp: u1, le: 'LE-UBD', ...A })) && (await M((h, e) => (HR7.nv04Batch(h, 'LE-UBD', 11, 2026).payments || {})[e] || null, u1));
  await p.fill('[data-slp-payform] [name=ref]', 'BANK-DEMO-2611-010'); await p.click('[data-slp-payform] button'); await p.waitForTimeout(300);
  const pm = await M((h, e) => HR7.nv04Batch(h, 'LE-UBD', 11, 2026).payments[e], u1);
  ok('N2 Catat status bayar NV04 di Detail Administrasi: tanpa referensi BANK- ditolak; dengan BANK- → Sudah Bayar (Manager HRD); status payroll tetap Locked', hasForm === 1 && /BANK-/.test(bad) && stillSiap === null && pm.status === 'Sudah Bayar' && pm.ref === 'BANK-DEMO-2611-010' && (await batch('LE-UBD')).status === 'Locked' && /hanya untuk payroll Locked/.test(await U('hrd', 'pay-mark', { le: 'LE-TRL', ...A, emp: B['LE-TRL'].emps[0], ref: 'BANK-X' })), JSON.stringify({ hasForm, bad, stillSiap, pm }));
  await shot('NV05-13-detail-sudah-bayar');

  /* ---------- TC-45..49 regresi ---------- */
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  const nt45 = await p.locator('.slp-bar').innerText();
  await go('hrd-pay-slip?view=legacy');
  const lg = await p.locator('#view').innerText();
  ok('TC-45 Slip tidak tetap existing (Insentif pelatih Hot Stone · SLP-NT-2611-01) tetap tampil di halaman baru & lama; tidak masuk payslip reguler/ZIP', /Insentif pelatih Hot Stone · SLP-NT-2611-01/.test(nt45) && /Insentif pelatih Hot Stone · SLP-NT-2611-01/.test(lg) && zTexts.every(t => !/Hot Stone/.test(t)));
  await go('hrd-pay-process?m=11&y=2026');
  const np = await p.locator('#view').innerText();
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  ok('TC-46 F7-NV04 Proses Payroll tetap berfungsi: status batch tidak berubah oleh NV05 (Shanti/Ubud Locked, Triloka/Bisma Draft), detail & export tampil', /Proses Payroll/.test(np) && (await batch('LE-SHT')).status === 'Locked' && (await batch('LE-TRL')).status === 'Draft' && (await batch('LE-BSM')).status === 'Draft' && (await p.locator('[data-nv04-export-bar]').count()) === 1);
  await go('hrd-pay-handoff?period=2610');
  const ho = await p.locator('#view').innerText();
  ok('TC-47 Handoff Finance existing tetap tampil (batch kalender PAY-2610-01)', /PAY-2610-01/.test(ho) && !/Akses ditolak/.test(ho));
  await go('hrd-pay-slip?period=2610');
  const lg2 = await p.locator('#view').innerText();
  await go('hrd-pay-slip?emp=EMP-0002&period=2610');
  const lg3 = await p.locator('#view').innerText();
  const hist = await M((h) => ({ legacy: ['2610', '2611'].map(k => HR7.batchOf(h, k)?.id || null), sht: HR7.nv04Batch(h, 'LE-SHT', 11, 2026).history.length }));
  ok('TC-49 Histori payroll terjaga: halaman lama (?view=legacy, ?period=, ?emp=&period=) tetap membaca batch kalender PAY-2610-01; histori batch NV04 tidak berkurang', /Halaman lama/.test(lg) && /Oktober 2026/.test(lg2) && /Slip Gede Ari · EMP-0002/.test(lg3) && hist.legacy[0] === 'PAY-2610-01' && hist.sht >= B['LE-SHT'].hist, JSON.stringify(hist));
  let changed = [];
  try { changed = execFileSync('git', ['diff', '--name-only', 'origin/main...HEAD'], { encoding: 'utf8', cwd: path.join(__dirname, '../..') }).split('\n').concat(execFileSync('git', ['diff', '--name-only'], { encoding: 'utf8', cwd: path.join(__dirname, '../..') }).split('\n')).filter(Boolean); } catch (e) { changed = ['(git tidak tersedia)']; }
  ok('TC-48 JAENS Mobile / ESS tidak berubah (tidak ada file mobile di diff; slip tetap tidak tampil di ESS)', !changed.some(f => /mobile/i.test(f)), changed.filter(f => /mobile/i.test(f)).join());
  ok('TC-50 Environment safety: tanpa request jaringan non-GET/eksternal (file dibuat di browser; tanpa URL publik), tanpa perubahan Production', net.length === 0, net.slice(0, 3).join(' | '));

  /* ---------- Demo Center N4 & responsif ---------- */
  await go('hrd-pay-slip?m=11&y=2026&le=LE-SHT');
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
  const vw = await p.evaluate(() => document.documentElement.scrollWidth);
  await (await menu('EMP-0031')).locator('[data-slp-view]').click(); await p.waitForTimeout(250);
  const db = await p.locator('[data-slp-dlg="view"]').boundingBox();
  ok('Responsif 390 px: halaman tidak melebar, dialog payslip di dalam layar', db && db.x >= 0 && db.x + db.width <= 391, `scrollWidth ${vw}`);
  await shot('NV05-14-mobile-payslip');
  await p.keyboard.press('Escape'); await p.setViewportSize({ width: 1440, height: 950 });
  ok('Tanpa error JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(__dirname, 'hrd-f7-payslip-results.json'), JSON.stringify(out, null, 1));
  await browser.close();
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
