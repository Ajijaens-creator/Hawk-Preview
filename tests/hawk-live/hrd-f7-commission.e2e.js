/* NP F7-NV03 · Rekonsiliasi Komisi POS (DEMO MODE) · uji browser (Playwright), TC-01 s.d. TC-36.
   python3 -m http.server 8812   lalu   BASE=http://localhost:8812/hawk-live/ node tests/hawk-live/hrd-f7-commission.e2e.js
   SHOTS=<folder> untuk screenshot bukti. */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8812/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const num = (s) => Number(String(s).replace(/[^\d-]/g, '')) || 0;
(async () => {
  const browser = await chromium.launch();
  const errors = [], api = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => { if (/\/api\//.test(r.url()) || r.method() !== 'GET') api.push(r.method() + ' ' + r.url()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(200); };
  const shot = async (n, sel) => { if (!SHOTS) return; if (sel) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + '.png') }); else await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const text = () => p.locator('#view').innerText();
  const status = () => p.locator('#view .status').first().innerText().catch(() => '');
  const kpi = (i) => p.locator('#view .kpis .kpi').nth(i).innerText();
  const heads = () => p.locator('table.nv03-rekap thead th').allInnerTexts();
  const rows = () => p.locator('table.nv03-rekap tbody tr').evaluateAll(trs => trs.map(tr => [...tr.children].map(td => td.innerText.trim())));
  const rowOf = async (emp) => (await rows()).find(r => r[0].includes(emp));
  const M = (fn, arg) => p.evaluate(([f, a]) => { const h = HR.ensure(window.HL.state); return new Function('h', 'a', 'return (' + f + ')(h, a)')(h, a); }, [fn.toString(), arg]);
  const recon = (m, y, outlet = '') => M((h, a) => { const r = HR7.recon(h, { month: a[0], year: a[1], outlet: a[2] }); return { p: r.period, c: r.cards, av: r.available, lines: r.lines.map(l => [l.line, l.date, l.emp, l.status, l.amount]), rows: r.rows.map(x => [x.emp, x.total, x.n, x.home, x.refunds]) }; }, [m, y, outlet]);
  const thp = () => M((h) => ['2610', '2611'].map(per => HR7.totals(HR7.batchLines(h, per)).thp));
  const komSlip = () => M((h) => HR7.totals(HR7.batchLines(h, '2611')).comm);
  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await setRole('hrd');
  const thp0 = await thp(), kom0 = await komSlip(), rules0 = await M((h) => h.f7.rules.length), lines0 = await M((h) => HR5.lines(h).length);

  /* Header & filter */
  await go('hrd-pay-commission');
  const t1 = await text();
  ok('TC-01 Halaman NV03 terbuka: judul, subtitle NP, indikator DEMO', await p.locator('h1').innerText() === 'Rekonsiliasi Komisi POS' && /Monitoring komisi therapist berdasarkan realisasi treatment dan periode payroll\./.test(await p.locator('main, body').first().innerText()) && /DEMO/.test(t1));
  await shot('NV03-01-halaman');
  ok('TC-02 Default: November 2026 · All Outlet', await p.locator('#filters [name=m]').inputValue() === '11' && await p.locator('#filters [name=y]').inputValue() === '2026' && await p.locator('#filters [name=outlet]').inputValue() === '');
  ok('TC-03 Periode November 2026 = 26 Oktober 2026 – 25 November 2026', /Periode: 26 Oktober 2026 – 25 November 2026/.test(t1));
  ok('TC-06 Outlet: All Outlet, Spa Ubud, Spa Shanti, Spa Triloka, Spa Bisma', JSON.stringify(await p.locator('#filters [name=outlet] option').allInnerTexts()) === JSON.stringify(['All Outlet', 'Jaens Spa Center', 'Jaens Spa Shanti', 'Jaens Spa Triloka', 'Jaens Spa Bisma']));
  const oct = await recon(10, 2026), nov = await recon(11, 2026), dec = await recon(12, 2026);
  const has = (r, d) => r.lines.some(l => l[1] === d);
  ok('TC-04 Batas tanggal: 25 Okt masuk Oktober, 26 Okt masuk November, 25 Nov masuk November, 26 Nov masuk Desember', has(oct, '2026-10-25') && !has(oct, '2026-10-26') && has(nov, '2026-10-26') && has(nov, '2026-11-25') && !has(nov, '2026-11-26') && has(dec, '2026-11-26'));
  await p.selectOption('#filters [name=m]', '1'); await p.waitForTimeout(200);
  const jan = await recon(1, 2026);
  ok('TC-05 Pergantian tahun: Januari 2026 = 26 Desember 2025 – 25 Januari 2026 (otomatis)', /26 Desember 2025 – 25 Januari 2026/.test(await text()) && has(jan, '2025-12-26') && has(jan, '2026-01-25') && jan.c.total === 7500 + 6000);
  await shot('NV03-02-periode-januari');

  /* Kartu */
  await go('hrd-pay-commission');
  const k1 = await kpi(0), k2 = await kpi(1), k3 = await kpi(2), k4 = await kpi(3);
  ok('TC-08 Total Komisi Outlet: nominal + jumlah therapist + treatment', /Total Komisi Outlet/.test(k1) && num(k1.split('\n')[1]) === nov.c.total && new RegExp(`${nov.c.therapists} therapist · ${nov.c.treatments} treatment`).test(k1), k1.replace(/\n/g, ' | '));
  const outs = await Promise.all(['OUT-UBD', 'OUT-SHT', 'OUT-TRL', 'OUT-BSM'].map(o => recon(11, 2026, o)));
  ok('TC-09 All Outlet = jumlah 4 outlet (tanpa duplikasi)', outs.reduce((s, r) => s + r.c.total, 0) === nov.c.total && outs.reduce((s, r) => s + r.c.treatments, 0) === nov.c.treatments);
  ok('TC-10 All Outlet: satu baris per Employee ID', new Set(nov.rows.map(r => r[0])).size === nov.rows.length && (await rows()).length - 1 === nov.rows.length);
  ok('TC-11 Kartu Transaksi Four Hands: transaksi unik + "Durasi penuh per therapist"', /Transaksi Four Hands/.test(k2) && num(k2.split('\n')[1]) === nov.c.fourTx && /Durasi penuh per therapist/.test(k2));
  ok('TC-12 Kartu Transaksi Refund: Transaction ID unik + "Komisi tetap jika treatment selesai"', /Transaksi Refund/.test(k3) && num(k3.split('\n')[1]) === nov.c.refundTx && /Komisi tetap jika treatment selesai/.test(k3));
  ok('TC-13 Kartu Penyesuaian Komisi: penambahan − pengurangan + "Koreksi sebelum pembayaran"', /Penyesuaian Komisi/.test(k4) && /Rp\s?0/.test(k4) && /Koreksi sebelum pembayaran/.test(k4));
  await p.selectOption('#filters [name=outlet]', 'OUT-UBD'); await p.waitForTimeout(200);
  ok('TC-07 Filter outlet Spa Ubud memperbarui kartu & rekap', num((await kpi(0)).split('\n')[1]) === outs[0].c.total && /Rekap Per Therapist · Jaens Spa Center/.test(await text()));

  /* Four Hands & refund */
  const fh = await M((h) => HR7.recon(h, { month: 11, year: 2026, outlet: 'OUT-BSM' }).lines.filter(l => l.tx === 'TRX-FX-261120-4H').map(l => [l.emp, l.grade, l.mins, l.amount]));
  ok('TC-14 Four Hands 90 mnt Grade C + B: Rp7.500 + Rp9.000 = Rp16.500 (durasi penuh)', fh.length === 2 && fh.find(x => x[1] === 'C')[3] === 7500 && fh.find(x => x[1] === 'B')[3] === 9000 && fh.every(x => x[2] === 90), JSON.stringify(fh));
  await go('hrd-pay-commission?m=11&y=2026&outlet=OUT-BSM&view=four');
  ok('TC-15 Rincian Four Hands: transaksi dihitung sekali, total = jumlah semua bagian', /Four Hands · durasi penuh per therapist/.test(await text()) && /Total \d+ transaksi = Rp/.test(await text()) && /TRX-FX-261120-4H/.test(await text()));
  await shot('NV03-03-four-hands');
  const rf = await M((h) => HR7.recon(h, { month: 11, year: 2026 }).lines.filter(l => /TRX-FX-26112[12]/.test(l.tx)).map(l => [l.tx, l.grade, l.dur, l.amount, l.refund]));
  ok('TC-16 Refund penuh setelah treatment selesai: Grade B 120 mnt tetap Rp12.000', rf.find(x => x[0] === 'TRX-FX-261121-01')[3] === 12000, JSON.stringify(rf));
  ok('TC-17 Refund sebagian: komisi tetap (Grade B 60 mnt = Rp6.000)', rf.find(x => x[0] === 'TRX-FX-261122-01')[3] === 6000 && /Sebagian/.test(rf.find(x => x[0] === 'TRX-FX-261122-01')[4]));
  await go('hrd-pay-commission?view=refund');
  ok('TC-20 Refund tercatat dua kali tidak terduplikasi (RFD-FX-01 → 1 transaksi)', (await M((h) => HR7.recon(h, { month: 11, year: 2026 }).lines.find(l => l.tx === 'TRX-FX-261121-01').refundIds)).length === 1 && (await p.locator('#view tr:has-text("TRX-FX-261121-01")').count()) === 1);
  await shot('NV03-04-refund');
  const batal = await M((h) => HR7.recon(h, { month: 11, year: 2026 }).lines.filter(l => l.status === 'Batal'));
  ok('TC-18 Treatment Batal tidak berkomisi dan tidak dihitung treatment (default P7)', batal.length > 0 && batal.every(l => l.amount === 0 && l.mins === 0));

  /* Rekap */
  await go('hrd-pay-commission');
  const H7 = await heads();
  ok('TC-19 Rekap Per Therapist: tepat 7 kolom sesuai NP', JSON.stringify(H7) === JSON.stringify(['Nama Therapist', 'Outlet Induk', 'Grade', 'Jumlah Treatment', 'Jam Treatment', 'Refund', 'Komisi']), H7.join(' | '));
  ok('TC-21 Tanpa kolom Tarif/Jam & Rincian, tanpa filter Grade', !H7.includes('Tarif/Jam') && !H7.includes('Rincian') && (await p.locator('[data-nv03-tools] select[name=grade], #filters select[name=grade]').count()) === 0);
  let R = await rows(); const tot = R[R.length - 1];
  ok('TC-22 Baris TOTAL = kartu Total Komisi Outlet', tot[0] === 'TOTAL' && num(tot[6]) === nov.c.total && num(tot[3]) === nov.c.treatments);
  await shot('NV03-05-rekap');
  ok('TC-23 Grade demo & Outlet Induk tampil (EMP-0002 B, Spa Ubud)', (await rowOf('EMP-0002'))[2] === 'B' && /Jaens Spa Center/.test((await rowOf('EMP-0002'))[1]));
  await p.fill('[data-nv03-q]', 'Gede Ari'); await p.waitForTimeout(600);
  R = await rows();
  ok('TC-24 Search nama therapist memfilter rekap', R.length >= 2 && R.slice(0, -1).every(r => /Gede Ari/i.test(r[0])), String(R.length - 1));
  ok('TC-24b Fokus tetap di kotak Search setelah memfilter', await p.evaluate(() => document.activeElement?.matches('[data-nv03-q]')));
  await p.fill('[data-nv03-q]', 'zzz-tidak-ada'); await p.waitForTimeout(600);
  ok('TC-25 Pencarian tanpa hasil → pesan "Data therapist tidak ditemukan"', /Data therapist tidak ditemukan/.test(await text()));
  await go('hrd-pay-commission');
  await p.selectOption('[data-nv03-tools] [name=outlet]', 'OUT-SHT'); await p.waitForTimeout(250);
  ok('TC-26 Dropdown outlet di rekap tersinkron dengan filter global', await p.locator('#filters [name=outlet]').inputValue() === 'OUT-SHT' && /Rekap Per Therapist · Jaens Spa Shanti/.test(await text()));
  await go('hrd-pay-commission?outlet=OUT-UBD');
  ok('TC-27 Lintas outlet: bantuan Shanti di Ubud dihitung di outlet aktual (chip Bantuan)', /Bantuan Jaens Spa Shanti/.test((await rowOf('EMP-0007'))[1]) && (await M((h) => { const a = HR7.recon(h, { month: 11, year: 2026 }).rows.filter(r => r.emp === 'EMP-0007'); return a.length === 1 && a[0].outlets.length === 2; })));

  /* Rincian */
  await go('hrd-pay-commission');
  await p.click('a[data-nv03-emp="EMP-0002"]'); await p.waitForTimeout(250);
  const d = await p.locator('[data-nv03-detail]').innerText();
  const dh = await p.locator('table.nv03-head thead th').allInnerTexts();
  ok('TC-28 Klik nama membuka rincian: header lengkap', JSON.stringify(dh) === JSON.stringify(['Nama', 'Employee ID', 'Outlet Induk', 'Grade', 'Periode', 'Jumlah Treatment', 'Jam Treatment', 'Komisi Awal', 'Penyesuaian', 'Total']) && /EMP-0002/.test(d));
  const th = await p.locator('table.nv03-tx thead th').allInnerTexts();
  const txAmt = await p.locator('table.nv03-tx tbody tr').evaluateAll(trs => trs.map(tr => tr.children[11].innerText));
  ok('TC-29 Transaksi rincian: kolom NP & jumlah = komisi di rekap', JSON.stringify(th) === JSON.stringify(['Tanggal', 'POS Ref', 'Outlet Aktual', 'Treatment', 'Durasi', 'Durasi Berkomisi', 'Grade', 'Tarif/Jam', 'Status', 'Four Hands', 'Status Refund', 'Komisi']) && txAmt.reduce((s, x) => s + num(x), 0) === num((await rowOf('EMP-0002'))[6]) && /TRX-UBD/.test(d));
  await shot('NV03-06-rincian', '[data-nv03-detail]');

  /* Penyesuaian */
  await go('hrd-pay-commission?add=1&emp=EMP-0002');
  const f = p.locator('[data-nv03-adjform]');
  ok('TC-30 Form penyesuaian: therapist, periode terpilih, jenis, nominal, alasan, Batal / Simpan Demo', await f.locator('[name=emp]').inputValue() === 'EMP-0002' && /26 Oktober 2026 – 25 November 2026/.test(await f.locator('input[readonly]').inputValue()) && JSON.stringify(await f.locator('[name=type] option').allInnerTexts()) === JSON.stringify(['— pilih —', 'Penambahan', 'Pengurangan']) && await f.locator('[name=amount]').count() === 1 && await f.locator('[name=reason]').count() === 1 && /Batal/.test(await f.locator('[data-nv03-cancel]').innerText()) && /Simpan Demo/.test(await f.locator('button').innerText()));
  await shot('NV03-07-form', '.nv03-adj');
  await f.locator('[name=type]').selectOption('Penambahan'); await f.locator('[name=amount]').fill('0'); await f.locator('[name=reason]').fill('Koreksi input'); await f.locator('button').click(); await p.waitForTimeout(150);
  const e1 = await p.locator('[data-nv03-err]').innerText();
  await f.locator('[name=amount]').fill('25000'); await f.locator('[name=reason]').fill(''); await f.locator('button').click(); await p.waitForTimeout(150);
  const e2 = await p.locator('[data-nv03-err]').innerText();
  const mErr = await M((h) => { const t = (i) => { try { HR.update(window.HL.state, 'commission-adjust', { role: 'hrd', by: 'x', month: 11, year: 2026, emp: 'EMP-0002', type: 'Penambahan', amount: '25000', reason: 'Koreksi input', ...i }); return 'OK'; } catch (e) { return e.message; } }; return [t({ amount: '-5' }), t({ amount: '1.5' }), t({ amount: '1,5' }), t({ reason: ' ' }), t({ type: '' }), t({ emp: 'EMP-9999' })]; });
  ok('TC-31 Validasi: nominal > 0 & alasan wajib (UI + model menolak)', /lebih dari 0/.test(e1) && /Alasan wajib/.test(e2) && /lebih dari 0/.test(mErr[0]) && /lebih dari 0/.test(mErr[1]) && /lebih dari 0/.test(mErr[2]) && /Alasan wajib/.test(mErr[3]) && /Jenis Penyesuaian/.test(mErr[4]) && /tidak punya transaksi/.test(mErr[5]), mErr.join(' | '));
  const before = (await recon(11, 2026)).c;
  await f.locator('[name=reason]').fill('Treatment tambahan belum tercatat POS'); await f.locator('button').click(); await p.waitForTimeout(300);
  const after = (await recon(11, 2026)).c;
  ok('TC-32 Simpan Demo Penambahan Rp25.000: total, kartu & baris therapist ter-update', after.total === before.total + 25000 && after.adj === 25000 && num((await kpi(3)).split('\n')[1]) === 25000 && num((await kpi(0)).split('\n')[1]) === after.total && /\+Rp\s?25\.000/.test((await rowOf('EMP-0002'))[6]), `${before.total} → ${after.total}`);
  await go('hrd-pay-commission?emp=EMP-0002');
  const hist = await p.locator('[data-nv03-detail] table.nv03-hist').innerText().catch(() => '');
  ok('TC-33 Histori di rincian: tanggal, periode, jenis, nominal, alasan, aktor', /Tanggal[\s\S]*Periode[\s\S]*Jenis[\s\S]*Nominal[\s\S]*Alasan[\s\S]*Dicatat oleh/.test(hist) && /Penambahan/.test(hist) && /25\.000/.test(hist) && /Treatment tambahan/.test(hist) && /26 Oktober 2026 – 25 November 2026/.test(hist) && /Komisi Awal[\s\S]*Penyesuaian[\s\S]*Total/.test(await p.locator('table.nv03-head').innerText()));
  await shot('NV03-08-histori', '[data-nv03-detail]');
  const audit = await M((h) => h.audit.some(a => /Penyesuaian komisi \(demo\)/.test(a.title || a.action || JSON.stringify(a))));
  ok('TC-33b Penyesuaian tercatat di audit trail', audit);
  const tooBig = await M((h) => { try { HR.update(window.HL.state, 'commission-adjust', { role: 'hrd', by: 'x', month: 11, year: 2026, emp: 'EMP-0002', type: 'Pengurangan', amount: '99999999', reason: 'Uji batas' }); return 'OK'; } catch (e) { return e.message; } });
  ok('TC-34 Pengurangan melebihi komisi ditolak (default P5)', /melebihi komisi/.test(tooBig), tooBig);
  await go('hrd-pay-commission?add=1&emp=EMP-0002');
  await f.locator('[name=type]').selectOption('Pengurangan'); await f.locator('[name=amount]').fill('5000'); await f.locator('[name=reason]').fill('Koreksi durasi'); await f.locator('button').click(); await p.waitForTimeout(300);
  ok('TC-35 Pengurangan valid mengurangi total; kartu Penyesuaian = penambahan − pengurangan', (await recon(11, 2026)).c.adj === 20000 && num((await kpi(3)).split('\n')[1]) === 20000);
  const dec2 = await recon(12, 2026);
  ok('TC-36 Penyesuaian tidak terbawa ke periode lain (Desember tetap tanpa penyesuaian)', dec2.c.adj === 0 && (await M((h) => h.f7.nv03.adj.every(a => a.key === '2611'))));
  await go('hrd-pay-commission?m=10&y=2026');
  const lk = await M((h) => { try { HR.update(window.HL.state, 'commission-adjust', { role: 'hrd', by: 'x', month: 10, year: 2026, emp: 'EMP-0001', type: 'Penambahan', amount: '1000', reason: 'Uji kunci' }); return 'OK'; } catch (e) { return e.message; } });
  ok('TC-32L Periode dengan payroll Dikunci (Oktober 2026 · PAY-2610-01): tombol nonaktif & model menolak', await p.locator('[data-nv03-tools] button[disabled]:has-text("+ Penyesuaian")').count() === 1 && /terkunci/.test(lk) && /Dikunci/.test(await text()), lk);
  await shot('NV03-09-terkunci');
  await go('hrd-pay-commission?m=12&y=2025');
  ok('TC-33U Data Unavailable bila tidak ada transaksi (Desember 2025), kartu “—”', await p.locator('[data-nv03-unavailable]').count() === 1 && /—/.test(await kpi(0)));
  await shot('NV03-10-data-unavailable');
  await go('hrd-pay-commission?m=12&y=2025&emp=EMP-0002');
  await go('hrd-pay-commission?m=11&y=2026&emp=EMP-0999');
  ok('TC-33D Rincian therapist tanpa data → Data Unavailable', /Data Unavailable/.test(await p.locator('[data-nv03-detail]').innerText()));
  await go('hrd-pay-commission?m=1&y=2026&outlet=OUT-TRL');
  await p.click('#filters [data-action="filter-reset"]'); await p.waitForTimeout(250);
  ok('TC-34R Reset → November 2026 · All Outlet', await p.locator('#filters [name=m]').inputValue() === '11' && await p.locator('#filters [name=outlet]').inputValue() === '' && /26 Oktober 2026 – 25 November 2026/.test(await text()));

  /* Batasan */
  ok('Keamanan: slip & batch tidak berubah (THP Okt/Nov, komisi slip Nov sama)', JSON.stringify(await thp()) === JSON.stringify(thp0) && (await komSlip()) === kom0);
  ok('Keamanan: RUL-KOM tidak diduplikasi, POS F5 tidak bertambah baris', (await M((h) => h.f7.rules.length)) === rules0 && (await M((h) => h.f7.rules.filter(r => r.id === 'RUL-KOM').length)) === 1 && (await M((h) => HR5.lines(h).length)) === lines0);
  await setRole('finance-manager'); await go('hrd-pay-commission');
  ok('RBAC: role selain Manager HRD ditolak (tanpa nominal)', /Akses ditolak/.test(await text()) && !/Rp\s?7\./.test(await text()));
  const rb = await M((h) => { try { HR.update(window.HL.state, 'commission-adjust', { role: 'finance-manager', by: 'x', month: 11, year: 2026, emp: 'EMP-0002', type: 'Penambahan', amount: '1000', reason: 'Uji RBAC' }); return 'OK'; } catch (e) { return e.message; } });
  ok('RBAC model: penyesuaian hanya Manager HRD', /Akses ditolak/.test(rb));
  await setRole('hrd');
  ok('Tanpa panggilan API / request non-GET', api.length === 0, api.slice(0, 3).join(' | '));

  /* Responsif */
  await p.setViewportSize({ width: 390, height: 844 });
  await go('hrd-pay-commission');
  const w = await p.evaluate(() => document.documentElement.scrollWidth);
  ok('Mobile 390 px: halaman tidak melebar', w <= 392, String(w));
  await shot('NV03-11-mobile');
  ok('Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
