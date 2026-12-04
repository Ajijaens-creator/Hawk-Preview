/* HAWK HRD F4-NV01 Profil Karier (NP-HAWK-HRD-F4-NV01-001, Opsi A) · uji browser T01–T24.
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/hrd-f4-profil-karier.e2e.js
   SHOTS=<folder> menyimpan screenshot bukti. DATA DEMO / SIMULASI. */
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
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(200); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify(window.HL.state.hr)));
  const sum = async () => (await p.locator('[data-pk-sum] .val').allInnerTexts()).map(Number);
  const cards = () => p.locator('.pk-card');
  const card = (id) => p.locator(`.pk-card[data-pk-vac="${id}"]`);
  const status = () => p.locator('#view .status').innerText();
  const menu = async (id) => { await card(id).locator('summary').click(); await p.waitForTimeout(100); return card(id).locator('.pk-menu-list'); };
  const shot = async (n, sel) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); if (sel) await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(250);

  /* RBAC & halaman publik */
  await setRole('ops-manager'); await go('hrd-rec-profile');
  ok('T21 Operational Manager: pratinjau publik tanpa tombol Tambah, summary dan menu ⋮', (await p.locator('[data-pk-add], [data-pk-sum], .pk-menu').count()) === 0 && (await p.locator('.hr-career-hero').count()) === 1);
  await setRole('therapist'); await go('hrd-rec-profile');
  ok('T21 Therapist: tidak melihat fitur kelola', (await p.locator('[data-pk-add], .pk-menu').count()) === 0);
  const deny = await p.evaluate(() => { try { HR.update(HL.state, 'profile-create', { by: 'x', role: 'ops-manager', title: 'Uji', position: 'POS-THR', outlet: 'OUT-UBD', count: 1, resp: 'Deskripsi uji cukup panjang' }); return 'lolos'; } catch (e) { return e.message; } });
  ok('T21 Model menolak profile-create dari role non-HRD', /Akses ditolak/.test(deny), deny);

  await setRole('hrd'); await go('hrd-rec-profile'); await shot('PK-01-before-after-list', '.pk-head');
  const s0 = await sum();
  ok('C03 Summary awal dihitung dari record: Total 4 · Aktif 2 · Tidak Aktif 2', s0.join() === '4,2,2', s0.join(' / '));
  ok('Banner existing dan tombol Lihat & lamar dipertahankan', (await p.locator('.hr-career-hero').count()) === 1 && (await p.locator('.pk-card a:has-text("Lihat & lamar")').count()) === 2);
  const labels = await p.locator('#filters label').evaluateAll(l => l.map(x => x.childNodes[0].textContent.trim()));
  ok('C02 Filter Status Lowongan di kanan Outlet, sebelum Reset', labels.join('|') === 'Divisi|Posisi|Outlet / lokasi|Status Lowongan' && (await p.locator('#filters > :last-child').innerText()) === 'Reset', labels.join(' | '));
  ok('Status asli tetap tampil (Draf/Ditutup) di bawah badge Tidak Aktif', /Draf/.test(await card('VAC-2611-003').innerText()) && /Ditutup/.test(await card('VAC-2610-009').innerText()));

  /* C01 Tambah */
  await p.click('[data-pk-add]'); await p.waitForTimeout(200);
  const f = p.locator('form[data-pk-form="add"]');
  ok('T01 Klik Tambah Lowongan membuka form', await f.isVisible());
  const fields = await f.locator('label').evaluateAll(l => l.map(x => x.childNodes[0].textContent.trim()));
  ok('Form: Nama Posisi, Divisi·Posisi, Outlet, Jumlah, Deskripsi, Kualifikasi', fields.join('|') === 'Nama Posisi|Divisi · Posisi (master)|Outlet / Lokasi|Jumlah Kebutuhan|Deskripsi Pekerjaan|Kualifikasi (opsional, satu baris per poin)', fields.join(' | '));
  await shot('PK-02-form-tambah', 'form[data-pk-form]');
  await f.locator('[name=title]').fill('Senior Therapist'); await f.locator('[name=position]').selectOption('POS-THR'); await f.locator('[name=outlet]').selectOption('OUT-SHT');
  await f.locator('[name=count]').fill('2'); await f.locator('[name=resp]').fill('pendek');
  await f.locator('button:has-text("Simpan")').click(); await p.waitForTimeout(200);
  ok('T03 Input tidak valid (deskripsi < 10) ditahan validasi, tidak tersimpan', (await S()).vacancies.length === 4 && await f.isVisible());
  const bad = await p.evaluate(() => { try { HR.update(HL.state, 'profile-create', { by: 'x', role: 'hrd', title: 'Uji', position: 'POS-THR', outlet: 'OUT-UBD', count: 0, resp: 'Deskripsi uji cukup panjang' }); return 'lolos'; } catch (e) { return e.message; } });
  ok('T03 Model menolak jumlah 0 dan tidak menyimpan', /1–20/.test(bad) && (await p.evaluate(() => HL.state.hr.vacancies.length)) === 4, bad);
  await f.locator('a:has-text("Batal")').click(); await p.waitForTimeout(200);
  ok('T04 Batal menutup form tanpa menyimpan', (await p.locator('form[data-pk-form]').count()) === 0 && (await S()).vacancies.length === 4);
  await p.click('[data-pk-add]'); await p.waitForTimeout(200);
  await f.locator('[name=title]').fill('Senior Therapist'); await f.locator('[name=position]').selectOption('POS-THR'); await f.locator('[name=outlet]').selectOption('OUT-SHT');
  await f.locator('[name=count]').fill('2'); await f.locator('[name=resp]').fill('Memimpin tim therapist shift pagi sesuai SOP JAENS.'); await f.locator('[name=qual]').fill('Pengalaman therapist minimal 3 tahun\nMampu membimbing therapist junior');
  await f.locator('button:has-text("Simpan")').click(); await p.waitForTimeout(300);
  const st1 = await S(), nv = st1.vacancies.slice(-1)[0];
  ok('T02 Data valid tersimpan sebagai profil Draf tanpa Permintaan Tenaga', nv.title === 'Senior Therapist' && nv.status === 'Draf' && nv.req === null && nv.profile === true && /Pengalaman therapist/.test(nv.qual), nv.id);
  const s1 = await sum();
  ok('T02 Daftar & summary diperbarui: Total 5 · Aktif 2 · Tidak Aktif 3', s1.join() === '5,2,3' && await card(nv.id).isVisible(), s1.join(' / '));
  ok('Audit log mencatat pembuatan profil', st1.audit.some(a => a.action === 'Profil karier dibuat' && a.ref === nv.id) || JSON.stringify(st1.audit || '').includes(nv.id));
  await p.goto(BASE + 'karier.html'); await p.waitForTimeout(250);
  ok('Profil Draf tidak tampil di halaman karier publik', !(await p.locator('#view').innerText()).includes('Senior Therapist') && (await p.locator('.hr-vac').count()) === 2);
  ok('Halaman publik tanpa fitur kelola', (await p.locator('[data-pk-add], .pk-menu, [data-pk-sum]').count()) === 0);
  await go('hrd-rec-profile'); await setRole('hrd');

  /* C02 filter */
  await p.selectOption('#filters [name=vstatus]', 'aktif'); await p.waitForTimeout(250);
  const aStat = await cards().evaluateAll(c => c.map(x => x.dataset.pkStatus));
  ok('T06 Filter Aktif: hanya lowongan Dipublikasikan', aStat.length === 2 && aStat.every(x => x === 'aktif'), aStat.join());
  ok('T10 Summary tidak ikut filter (semua lowongan yang bisa diakses)', (await sum()).join() === '5,2,3');
  await shot('PK-03-filter-aktif', '#filters');
  await p.selectOption('#filters [name=vstatus]', 'nonaktif'); await p.waitForTimeout(250);
  const nStat = await cards().evaluateAll(c => c.map(x => x.dataset.pkStatus));
  ok('T07 Filter Tidak Aktif: Draf, Internal, Ditutup', nStat.length === 3 && nStat.every(x => x === 'nonaktif'), nStat.join());
  await shot('PK-04-filter-tidak-aktif', '#filters');
  await p.selectOption('#filters [name=outlet]', 'OUT-SHT'); await p.waitForTimeout(250);
  ok('T08 Kombinasi Tidak Aktif + Spa Shanti: 2 lowongan (Ditutup + profil baru)', (await cards().count()) === 2 && /vstatus=nonaktif/.test(p.url()) && /outlet=OUT-SHT/.test(p.url()));
  await p.selectOption('#filters [name=division]', 'DIV-OPS'); await p.selectOption('#filters [name=outlet]', 'LOC-HQ'); await p.waitForTimeout(250);
  ok('T19 Tanpa hasil: empty state existing dengan Reset', (await cards().count()) === 0 && await p.locator('.hr-empty').isVisible());
  await p.locator('.hr-empty [data-action="filter-reset"]').click(); await p.waitForTimeout(250);
  ok('T09 Reset mengembalikan filter ke awal', (await cards().count()) === 5 && !/vstatus|outlet|division/.test(p.url()));
  ok('T05 Filter Semua: seluruh lowongan tampil', (await p.locator('#filters [name=vstatus]').inputValue()) === '' && (await cards().count()) === 5);

  /* C04 menu */
  let m = await menu('VAC-2611-002');
  const mAct = await m.locator('[role=menuitem]').allInnerTexts();
  ok('T11/T12 Menu ⋮ lowongan Aktif: Edit + Nonaktifkan, tanpa Hapus', mAct.join('|') === 'Edit Lowongan|Nonaktifkan Lowongan', mAct.join(' | '));
  await shot('PK-05-menu-aktif', `.pk-card[data-pk-vac="VAC-2611-002"]`);
  await p.click('h1, .crumbs'); await p.waitForTimeout(100);
  ok('Menu ⋮ tertutup saat klik di luar', !(await card('VAC-2611-002').locator('details').evaluate(d => d.open)));
  m = await menu(nv.id);
  const mOff = await m.locator('[role=menuitem]').allInnerTexts();
  ok('T13 Menu ⋮ lowongan Tidak Aktif: Edit + Aktifkan, tanpa Hapus', mOff.join('|') === 'Edit Lowongan|Aktifkan Lowongan', mOff.join(' | '));
  await shot('PK-06-menu-tidak-aktif', `.pk-card[data-pk-vac="${nv.id}"]`);
  await p.keyboard.press('Escape');
  m = await menu('VAC-2610-009');
  ok('Ditutup tanpa Permintaan Tenaga: Aktifkan nonaktif dengan alasan', await m.locator('button[disabled]:has-text("Aktifkan")').count() === 1 && /Tidak ada Permintaan Tenaga/.test(await m.innerText()));
  await p.keyboard.press('Escape');

  /* T16 Nonaktifkan (dialog) */
  const appsBefore = (await S()).f4.apps.filter(a => a.vac === 'VAC-2611-002').map(a => JSON.stringify(a));
  m = await menu('VAC-2611-002'); await m.locator('[data-pk-confirm]').click(); await p.waitForTimeout(150);
  ok('Dialog konfirmasi Nonaktifkan Lowongan? dengan Batal & Konfirmasi', (await p.locator('[data-pk-dialog]').evaluate(d => d.open)) && (await p.locator('#pk-dlg-t').innerText()) === 'Nonaktifkan Lowongan?');
  await shot('PK-07-dialog-nonaktifkan');
  await p.click('[data-pk-dlg-cancel]'); await p.waitForTimeout(150);
  ok('Batal pada dialog tidak mengubah status', (await S()).vacancies.find(v => v.id === 'VAC-2611-002').status === 'Dipublikasikan');
  m = await menu('VAC-2611-002'); await m.locator('[data-pk-confirm]').click(); await p.waitForTimeout(100); await p.click('[data-pk-dlg-ok]'); await p.waitForTimeout(300);
  const st2 = await S(), v2 = st2.vacancies.find(v => v.id === 'VAC-2611-002');
  ok('T16 Nonaktifkan: Dipublikasikan → Ditutup tanpa menghapus record/deskripsi', v2.status === 'Ditutup' && !!v2.resp && st2.vacancies.length === 5);
  ok('T18 Histori kandidat lowongan tetap utuh', JSON.stringify(st2.f4.apps.filter(a => a.vac === 'VAC-2611-002').map(a => JSON.stringify(a))) === JSON.stringify(appsBefore), `${appsBefore.length} lamaran`);
  ok('T17 Summary diperbarui: Aktif 1 · Tidak Aktif 4', (await sum()).join() === '5,1,4');
  await shot('PK-08-summary-setelah-nonaktif', '[data-pk-sum]');

  /* T15 Aktifkan kembali (permintaan disetujui) */
  m = await menu('VAC-2611-002'); await m.locator('[data-pk-confirm]').click(); await p.waitForTimeout(100);
  ok('Dialog Aktifkan Lowongan?', (await p.locator('#pk-dlg-t').innerText()) === 'Aktifkan Lowongan?');
  await p.click('[data-pk-dlg-ok]'); await p.waitForTimeout(300);
  ok('T15 Aktifkan memakai publikasi existing (REQ disetujui): kembali Dipublikasikan', (await S()).vacancies.find(v => v.id === 'VAC-2611-002').status === 'Dipublikasikan' && (await sum()).join() === '5,2,3');

  /* T14 Edit + riwayat revisi */
  m = await menu(nv.id); await m.locator('[data-pk-edit]').click(); await p.waitForTimeout(250);
  const e = p.locator('form[data-pk-form="edit"]');
  ok('Edit membuka form berisi data tersimpan', (await e.locator('[name=title]').inputValue()) === 'Senior Therapist' && /3 tahun/.test(await e.locator('[name=qual]').inputValue()));
  await e.locator('[name=resp]').fill('Memimpin tim therapist shift pagi & sore sesuai SOP JAENS.'); await e.locator('[name=count]').fill('3');
  await e.locator('button:has-text("Simpan")').click(); await p.waitForTimeout(300);
  const ev = (await S()).vacancies.find(v => v.id === nv.id);
  ok('T14 Edit tersimpan + riwayat revisi (sebelum/sesudah)', /pagi & sore/.test(ev.resp) && ev.count === 3 && ev.revisions.slice(-1)[0].changes.map(c => c.field).sort().join() === 'count,resp', ev.revisions.slice(-1)[0].note);
  await go(`hrd-rec-profile?edit=VAC-2611-001`);
  ok('Lowongan dengan permintaan/lamaran: posisi, outlet, jumlah dikunci', (await p.locator('form[data-pk-form="edit"] [name=count]').isDisabled()) && (await p.locator('[data-pk-lock]').count()) === 1);
  const scrBefore = JSON.stringify((await S()).f4.apps.filter(a => a.vac === 'VAC-2611-001').map(a => a.screening));
  await p.locator('form[data-pk-form="edit"] [name=qual]').fill('Sertifikasi terapis\nRamah dan disiplin'); await p.locator('form[data-pk-form="edit"] button:has-text("Simpan")').click(); await p.waitForTimeout(300);
  const st3 = await S();
  ok('Edit kualifikasi tidak mengubah hasil AI Screening sebelumnya', JSON.stringify(st3.f4.apps.filter(a => a.vac === 'VAC-2611-001').map(a => a.screening)) === scrBefore && /Ramah/.test(st3.vacancies.find(v => v.id === 'VAC-2611-001').qual));
  const edNo = await p.evaluate(() => { try { HR.update(HL.state, 'vac-edit', { by: 'x', role: 'hrd', id: 'VAC-2611-001', count: 9, title: 'Therapist', resp: 'Melayani 4–6 treatment per shift sesuai SOP JAENS; menjaga kebersihan ruang; mencatat layanan di POS.', qual: 'Sertifikasi terapis\nRamah dan disiplin' }); return 'lolos'; } catch (e) { return e.message; } });
  ok('T20 Simpan gagal (jumlah dikunci) tidak menampilkan sukses palsu', /dikunci/.test(edNo), edNo);
  await go(`hrd-career-job?id=VAC-2611-001`);
  ok('Detail lowongan menampilkan kualifikasi PIC + kriteria screening existing', (await p.locator('[data-qual-text] li').count()) === 2 && /Sertifikasi terapis/.test(await p.locator('#view').innerText()));

  /* Aktifkan profil Draf lewat Permintaan Tenaga + approval existing */
  await go('hrd-rec-profile'); m = await menu(nv.id); await m.locator('[data-pk-activate]').click(); await p.waitForTimeout(300);
  ok('Aktifkan profil Draf membuka form Permintaan Tenaga tertaut', /hrd-rec-manage/.test(p.url()) && (await p.locator('[data-pk-req-note]').count()) === 1 && (await p.locator('form[data-submit="hr:req-create"] [name=position]').inputValue()) === 'POS-THR');
  await p.locator('form[data-submit="hr:req-create"] button').click(); await p.waitForTimeout(300);
  const st4 = await S(), rq = st4.f4.reqs.slice(-1)[0];
  ok('Permintaan dibuat, menunggu approval; profil tetap Draf', rq.vacancy === nv.id && rq.status === 'Menunggu Persetujuan' && st4.vacancies.find(v => v.id === nv.id).status === 'Draf');
  await go('hrd-rec-profile'); m = await menu(nv.id);
  ok('Menu menampilkan Aktifkan nonaktif: menunggu persetujuan', /Menunggu persetujuan/.test(await m.innerText()));
  await p.keyboard.press('Escape');
  await setRole('ops-manager'); await go('hrd-rec-manage'); await p.click(`tr:has-text("${rq.id}") .pk-menu summary`); await p.click(`tr:has-text("${rq.id}") [data-action="hr:req-approve"]`); await p.waitForTimeout(250);
  await setRole('hrd'); await go('hrd-rec-manage'); await p.click(`tr:has-text("${rq.id}") .pk-menu summary`); await p.click(`tr:has-text("${rq.id}") [data-action="hr:req-approve"]`); await p.waitForTimeout(250);
  await go('hrd-rec-profile'); m = await menu(nv.id); await m.locator('[data-pk-confirm]').click(); await p.waitForTimeout(100); await p.click('[data-pk-dlg-ok]'); await p.waitForTimeout(300);
  const v5 = (await S()).vacancies.find(v => v.id === nv.id);
  ok('Setelah approval existing, Aktifkan mempublikasikan profil (nilai dari permintaan)', v5.status === 'Dipublikasikan' && v5.req === rq.id && v5.count === rq.count && (await sum()).join() === '5,3,2');
  await p.goto(BASE + 'karier.html'); await p.waitForTimeout(250);
  ok('T23 Profil yang dipublikasikan tampil di karier.html dan bisa dilamar', (await p.locator(`a[href*="${nv.id}"]`).count()) === 1);

  /* T22 responsif */
  await go('hrd-rec-profile'); await setRole('hrd');
  for (const [w, h] of [[900, 1000], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await go('hrd-rec-profile');
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(`T22 Responsif ${w}px tanpa scroll horizontal`, sw <= w + 2, String(sw));
    if (w === 390) { await shot('PK-09-mobile'); m = await menu('VAC-2611-001'); const r = await m.boundingBox(); ok('Menu ⋮ tetap di dalam layar mobile', r && r.x >= 0 && r.x + r.width <= 392, JSON.stringify(r)); }
  }
  ok('T24 Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-profil-karier-results.json'), JSON.stringify({ pass: out.filter(o => o.ok).length, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
