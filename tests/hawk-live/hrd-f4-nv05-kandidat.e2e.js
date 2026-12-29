/* HAWK HRD F4-NV05 Manajemen Kandidat · uji browser (Playwright) · NP-HAWK-HRD-F4-NV05-001 AC01–AC20
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/hrd-f4-nv05-kandidat.e2e.js
   (atau BASE=file:///…/hawk-live/) · SHOTS=dir untuk screenshot */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(200); };
  const text = () => p.locator('#view').innerText();
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify(HL.state.hr)));
  const sum = async (k) => Number((await p.locator(`[data-nv05-sum="${k}"] .val`).innerText()).replace(/\./g, ''));
  const rowsN = () => p.locator('.nv05-tbl tbody tr').count();
  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(200);
  await setRole('hrd');
  await go('hrd-rec-candidates'); await shot('NV05-10-manajemen-kandidat');
  const t0 = await text();
  ok('AC01 Judul Manajemen Kandidat + deskripsi', /Manajemen Kandidat/.test(await p.locator('h1').innerText()) && /Kelola rekap lamaran dan data kandidat mulai dari diundang interview hingga bergabung/.test(t0));
  ok('AC01 Route & submenu Kandidat tetap', (await p.locator('nav a[href="#hrd-rec-candidates"]').first().innerText()).includes('Kandidat'));
  const keys = await p.locator('[data-nv05-sum]').evaluateAll(es => es.map(e => e.dataset.nv05Sum));
  ok('AC02 Lima summary berurutan', keys.join() === 'masuk,diundang,diinterview,diterima,bergabung', keys.join());
  ok('AC03 Tidak ada summary Screening Selesai / Shortlist / Lolos Screening', !/Screening selesai|Lolos Screening/i.test(await p.locator('.nv05-summary').innerText()) && !/Shortlist/.test(await p.locator('.nv05-summary').innerText()));
  ok('T02 Tooltip info di setiap summary', (await p.locator('.nv05-sum .nv05-tip[title]').count()) === 5);
  const m0 = await sum('masuk'), s0 = await S();
  ok('T02 Lamaran Masuk = rekap + lamaran sistem', m0 === s0.f4.intakes.reduce((t, r) => t + r.count, 0) + s0.f4.apps.filter(a => !a.manual).length, String(m0));
  ok('AC10 Tabel utama hanya kandidat yang sudah diundang (APP-0003 + contoh NV08 APP-0007)', (await rowsN()) === 2 && /APP-2611-0003/.test(await p.locator('.nv05-tbl').innerText()));
  const heads = await p.locator('.nv05-tbl thead th').allInnerTexts();
  ok('T06 Judul Daftar Kandidat + 9 kolom, tanpa kolom Screening', /Daftar Kandidat/.test(t0) && heads.join('|') === 'No.|Application ID|Nama Kandidat|Lowongan|Outlet/Lokasi|Platform|Status Kandidat|Tanggal Interview|Aksi', heads.join('|'));
  ok('AC11 Pelamar belum diundang tetap tersimpan & bisa dibuka', /5 pelamar belum diundang/.test(t0));
  await p.click('[data-nv05-belum] a'); await p.waitForTimeout(200);
  ok('AC11 Status "Belum Diundang" menampilkan pelamar (screening/shortlist)', (await rowsN()) === 5 && (await p.locator('.nv05-tbl').innerText()).includes('Belum Diundang'));
  await p.click('tr:has-text("APP-2611-0002") .pk-menu summary'); await p.waitForTimeout(80);
  await p.click('tr:has-text("APP-2611-0002") .pk-menu-list a:has-text("Lihat Detail Kandidat")'); await p.waitForTimeout(200); /* NV05-005: screening lewat Lihat Detail Kandidat */
  ok('AC15 AI Screening tetap jalan dari detail', (await p.locator('button[data-action="hr:screen-run"]').count()) >= 1);
  await p.click('button[data-action="hr:screen-run"]:not([data-fail])'); await p.waitForTimeout(200);
  ok('AC15 Hasil AI Screening tersimpan', (await S()).f4.apps.find(a => a.id === 'APP-2611-0002').screening.status === 'Selesai');

  /* T03 rekap */
  await go('hrd-rec-candidates');
  ok('AC04/AC09 Tombol Rekap Lamaran Masuk & Tambah Kandidat (Gold)', (await p.locator('[data-nv05-open="rekap"]').count()) === 1 && (await p.locator('[data-nv05-open="cand"]').count()) === 1);
  await p.click('[data-nv05-open="rekap"]'); await p.waitForTimeout(200);
  ok('T03 Panel kanan terbuka', await p.locator('[data-nv05-drawer="rekap"]').isVisible());
  const d = p.locator('[data-nv05-drawer="rekap"] form');
  await d.locator('[name=period]').fill('2026-12');
  await d.locator('[name=vac_0]').selectOption('VAC-2611-001'); await d.locator('[name=ch_0]').selectOption('IG'); await d.locator('[name=n_0]').fill('350');
  ok('T03 Outlet mengikuti lowongan', (await d.locator('[data-nv05-row]').first().locator('[data-nv05-loc]').innerText()) === 'Jaens Spa Center');
  await d.locator('[data-nv05-addrow]').click(); await d.locator('[data-nv05-addrow]').click();
  const r = d.locator('[data-nv05-row]');
  await r.nth(1).locator('select[name^=vac_]').selectOption('VAC-2611-002'); await r.nth(1).locator('select[name^=ch_]').selectOption('FB'); await r.nth(1).locator('input[name^=n_]').fill('250');
  await r.nth(2).locator('select[name^=vac_]').selectOption('VAC-2611-001'); await r.nth(2).locator('select[name^=ch_]').selectOption('GL'); await r.nth(2).locator('input[name^=n_]').fill('150');
  ok('AC06 Total dihitung otomatis', (await d.locator('[data-nv05-total]').innerText()) === '750');
  ok('T03 Sumber Lamaran tanpa Website Karier & tanpa input Lolos Screening', !(await d.locator('[name=ch_0] option').allInnerTexts()).some(x => /Website/i.test(x)) && !/Lolos Screening/i.test(await d.innerText()));
  await shot('NV05-20-rekap-panel', false);
  await d.locator('button.btn:has-text("Simpan Rekap")').click(); await p.waitForTimeout(250);
  const s1 = await S();
  ok('AC05 Rekap multi lowongan & sumber tersimpan', s1.f4.intakes.filter(x => x.period === '2026-12').length === 3);
  ok('AC07 Summary Lamaran Masuk diperbarui', (await sum('masuk')) === m0 + 750 && !(await p.locator('[data-nv05-drawer]').count()));
  await go('hrd-rec-candidates?panel=rekap');
  const d2 = p.locator('[data-nv05-drawer="rekap"] form');
  await d2.locator('[name=period]').fill('2026-12'); await d2.locator('[name=vac_0]').selectOption('VAC-2611-001'); await d2.locator('[name=ch_0]').selectOption('IG'); await d2.locator('[name=n_0]').fill('300');
  await d2.locator('button.btn:has-text("Simpan Rekap")').click(); await p.waitForTimeout(250);
  const s2 = await S();
  ok('AC08 Simpan ulang = koreksi, tidak hitung ganda (riwayat disimpan)', s2.f4.intakes.length === s1.f4.intakes.length && (await sum('masuk')) === m0 + 700 && s2.f4.intakes.find(x => x.period === '2026-12' && x.channel === 'IG').revisions.length === 1);

  /* T04 tambah kandidat */
  await p.click('[data-nv05-open="cand"]'); await p.waitForTimeout(200);
  const c = p.locator('[data-nv05-drawer="cand"] form');
  await c.locator('[name=name]').fill('Kadek Wira Adnyana'); await c.locator('[name=email]').fill('wira@example.invalid'); await c.locator('[name=phone]').fill('0812-2000-0001');
  await c.locator('[name=vac]').selectOption('VAC-2611-002'); await c.locator('[name=ch]').selectOption('JS'); await c.locator('[name=date]').fill('2026-11-20'); await c.locator('[name=time]').fill('10:00');
  await shot('NV05-30-tambah-kandidat', false);
  await c.locator('button.btn:has-text("Simpan Kandidat")').click(); await p.waitForTimeout(250);
  const s3 = await S(), man = s3.f4.apps.find(a => a.manual && a.id !== 'APP-2611-0007');
  ok('AC09 Tambah Kandidat → Diundang dengan jadwal interview existing (Event ID)', man && man.stage === 'Interview' && /^GCAL-EVT-/.test(man.interview.eventId));
  ok('AC08 Kandidat manual tidak menambah Lamaran Masuk, menambah Diundang', (await sum('masuk')) === m0 + 700 && (await sum('diundang')) === 3);
  ok('T06 Baris baru: platform JobStreet, status Diundang, tanggal interview WITA', /Kadek Wira Adnyana[\s\S]*JobStreet[\s\S]*Diundang[\s\S]*20 Nov 2026, 10\.00 WITA/.test(await p.locator(`tr:has-text("${man.id}")`).innerText()));
  await go('hrd-rec-candidates?panel=cand');
  const c2 = p.locator('[data-nv05-drawer="cand"] form');
  await c2.locator('[name=name]').fill('Kadek Wira Adnyana'); await c2.locator('[name=email]').fill('wira@example.invalid'); await c2.locator('[name=vac]').selectOption('VAC-2611-002'); await c2.locator('[name=ch]').selectOption('JS'); await c2.locator('[name=date]').fill('2026-11-21'); await c2.locator('[name=time]').fill('10:00');
  await c2.locator('button.btn:has-text("Simpan Kandidat")').click(); await p.waitForTimeout(250);
  ok('T04 Kandidat yang sudah tercatat tidak dibuat ulang', (await S()).f4.apps.filter(a => a.manual).length === 2 && /sudah tercatat/.test(await p.locator('#status, .status').first().innerText().catch(() => '')) );

  /* T07 menu aksi */
  await go('hrd-rec-candidates');
  await p.click(`tr:has-text("${man.id}") .pk-menu summary`); await p.waitForTimeout(80);
  const menu = await p.locator(`tr:has-text("${man.id}") .pk-menu-list`).innerText();
  ok('T07 Menu ⋯ Diundang (NV05-005 6 pilihan), tanpa hapus', ['Lihat Detail Kandidat', 'Lihat CV', 'Edit Kandidat', 'Reschedule Interview', 'Update Status Kandidat', 'Lihat Riwayat Kandidat'].every(x => menu.includes(x)) && !/hapus/i.test(menu));
  await shot('NV05-40-menu-aksi', false);
  await p.click(`tr:has-text("${man.id}") [data-nv05-act="status"]`); await p.waitForTimeout(200); await p.check('[data-nv055-opt="Tidak Hadir"] input'); await p.click('[data-nv055-status] button.btn:has-text("Simpan")'); await p.waitForTimeout(250);
  ok('T06 Tidak Hadir: tetap di tabel sebagai histori', /Tidak Hadir/.test(await p.locator(`tr:has-text("${man.id}")`).innerText()) && (await sum('diundang')) === 3);
  await p.click(`tr:has-text("${man.id}") .pk-menu summary`); await p.click(`tr:has-text("${man.id}") [data-nv05-act="edit"]`); await p.waitForTimeout(200);
  await p.locator('[data-nv05-panel="edit"] [name=name]').fill('Kadek Wira Adnyana Putra'); await p.locator('[data-nv05-panel="edit"] button.btn:has-text("Simpan")').click(); await p.waitForTimeout(250);
  ok('T07 Edit Data Kandidat tersimpan', /Kadek Wira Adnyana Putra/.test(await p.locator(`tr:has-text("${man.id}")`).innerText()));
  await p.click(`tr:has-text("${man.id}") .pk-menu summary`); await p.click(`tr:has-text("${man.id}") [data-nv05-act="hist"]`); await p.waitForTimeout(200);
  ok('T07 Riwayat Rekrutmen memuat input manual, tidak hadir, edit', /Input manual/.test(await p.locator('[data-nv05-panel="hist"]').innerText()) && /Tidak hadir/i.test(await p.locator('[data-nv05-panel="hist"]').innerText()) && /Edit data kandidat/.test(await p.locator('[data-nv05-panel="hist"]').innerText()));
  await go('hrd-rec-candidates?app=APP-2611-0003&view=cv');
  ok('T07 Lihat CV (HRD)', /cv\.pdf/.test(await p.locator('[data-nv05-panel="cv"]').innerText()));

  /* T05 search & filter, AC12 */
  await go('hrd-rec-candidates'); await p.fill('#nv05-q', 'kirana'); await p.click('.nv04-search button'); await p.waitForTimeout(200);
  ok('AC12 Search nama', (await rowsN()) === 1 && /APP-2611-0003/.test(await p.locator('.nv05-tbl').innerText()));
  const sSearch = await sum('diundang');
  ok('T02 Summary tidak terpengaruh search', sSearch === 3);
  await go('hrd-rec-candidates?q=receptionist'); ok('AC12 Search posisi', (await rowsN()) === 2);
  await go(`hrd-rec-candidates?q=${man.id}`); ok('AC12 Search Application ID', (await rowsN()) === 1);
  await go('hrd-rec-candidates'); await p.selectOption('#filters [name=outlet]', 'OUT-BSM'); await p.waitForTimeout(200);
  ok('AC12 Filter Outlet + summary ikut filter', (await rowsN()) === 2 && (await sum('diundang')) === 2);
  await p.selectOption('#filters [name=status]', 'Diundang'); await p.waitForTimeout(200);
  ok('AC12 Filter Status Kandidat', (await rowsN()) === 1 && /APP-2611-0007/.test(await p.locator('.nv05-tbl').innerText()));
  await p.click('#filters [data-action="filter-reset"]'); await p.waitForTimeout(200);
  ok('AC12 Reset', (await rowsN()) === 3 && !(await p.evaluate(() => location.hash)).includes('outlet'));
  await p.selectOption('#filters [name=period]', '2026-12'); await p.waitForTimeout(200);
  ok('T05 Filter Periode: summary Lamaran Masuk = rekap Desember', (await sum('masuk')) === 700);
  ok('T05 Filter tidak mengubah data sumber', (await S()).f4.apps.length === s3.f4.apps.length);

  /* T08 pagination */
  await go('hrd-rec-candidates?status=belum&per=10');
  ok('AC14 Pagination: info, baris per halaman, navigasi, halaman aktif', /Menampilkan 1–5 dari 5 data/.test(await p.locator('.nv04-pager').innerText()) && (await p.locator('[data-nv05-per]').count()) === 1 && (await p.locator('.nv04-pages [aria-current="page"]').innerText()) === '1');
  await p.selectOption('[data-nv05-per]', '25'); await p.waitForTimeout(200);
  ok('AC14 Ganti baris per halaman', (await p.evaluate(() => location.hash)).includes('per=25'));

  /* AC13 role */
  await setRole('outlet-spv'); await go('hrd-rec-candidates');
  ok('AC13 Supervisor: tanpa tombol rekap/tambah', (await p.locator('[data-nv05-open]').count()) === 0);
  await go('hrd-rec-candidates?status=belum');
  if (await rowsN()) { await p.locator('.nv05-tbl .pk-menu summary').first().click(); const mt = await p.locator('.nv05-tbl .pk-menu-list').first().innerText(); ok('AC13 Supervisor: Edit & CV nonaktif', /Khusus HRD/.test(mt) && /khusus HRD/i.test(mt)); } else ok('AC13 Supervisor: cakupan terbatas', true);
  await go('hrd-rec-candidates?panel=rekap');
  ok('AC13 Supervisor tidak bisa membuka panel rekap', (await p.locator('[data-nv05-drawer]').count()) === 0);
  await setRole('finance-manager'); await go('hrd-rec-candidates');
  ok('AC13 Finance → akses ditolak', (await p.locator('.hr-denied').count()) === 1);
  await setRole('hrd');

  /* AC18/AC19 */
  const side = await p.locator('nav').allInnerTexts();
  ok('AC18 Tidak ada submenu/tab baru', !/Rekap Lamaran/.test(side.join(' ')) && (await p.locator('#view .tabs').count()) === 0);
  await go('hrd-rec-candidates');
  const th = await p.locator('.nv05-tbl thead th').first().evaluate(e => getComputedStyle(e).backgroundColor);
  ok('AC19 Header tabel hitam (standar HAWK)', /rgb\((1[0-9]|[0-9]|2[0-9]), (1[0-9]|[0-9]|2[0-9]), (1[0-9]|[0-9]|2[0-9])\)/.test(th), th);
  await p.setViewportSize({ width: 390, height: 844 });
  for (const rr of ['hrd-rec-candidates', 'hrd-rec-candidates?panel=rekap']) { await go(rr); const w = await p.evaluate(() => document.documentElement.scrollWidth); ok(`Mobile 390 px: ${rr}`, w <= 392, String(w)); }
  await shot('NV05-50-mobile', false);
  ok('Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-nv05-kandidat-results.json'), JSON.stringify(out, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
