/* NP-HAWK-HRD-F4-NV04-005 · Manajemen Rekrutmen × Profil Karier (menu Detail Lowongan, detail internal, Tambah Lowongan dari permintaan).
   BASE=file:///…/hawk-live/ node tests/hawk-live/hrd-f4-nv04-005-integrasi.e2e.js  (SHOT=dir untuk screenshot) */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOT = process.env.SHOT || '';
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (h) => { await p.evaluate((x) => { location.hash = '#' + x; }, h); await p.waitForTimeout(350); };
  const shot = async (n, full = true) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(250); };
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify(HR.ensure(HL.state))));
  const row = (id) => p.locator(`.nv044-tbl tbody tr:has-text("${id}")`);
  const menu = async (id) => { await row(id).locator('.pk-menu summary').click(); await p.waitForTimeout(120); return row(id).locator('.pk-menu-list'); };
  const det = () => p.locator('[data-nv045-detail]');
  const info = async (k) => (await p.locator(`[data-nv045-info] dt:text-is("${k}") + dd`).innerText()).trim();

  await p.goto(BASE + 'hrd.html#hrd-rec-manage'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await setRole('hrd'); await go('hrd-rec-manage');
  const s0 = await S();
  const sumBefore = await p.locator('.nv044-summary').innerText(), headBefore = await p.locator('.nv044-tbl thead').innerText();

  /* T01 menu */
  let m = await menu('REQ-HR-2611-001');
  const acts = await m.locator('[data-nv044-act]').evaluateAll(es => es.map(e => e.dataset.nv044Act));
  ok('TS01/AC01 Detail Lowongan ada di menu Aksi, setelah Edit Permintaan', JSON.stringify(acts) === '["detail","edit","vacancy","platform","hist","cancel"]', acts.join(','));
  const labels = await m.locator('[data-nv044-act]').allInnerTexts();
  ok('AC02 Ikon: eye, pencil, briefcase, megaphone, history, circle-x', ['👁', '✎', '💼', '📣', '🕘', '⊘'].every((ic, i) => labels[i].includes(ic)), labels.join(' | '));
  ok('Tidak ada menu "Kelola Lowongan" terpisah', !/Kelola Lowongan/.test(await m.innerText()));
  await shot('NV04-005-01-menu-detail-lowongan', false);

  /* T02.1 skenario A */
  await m.locator('[data-nv044-act=vacancy]').click(); await p.waitForTimeout(400);
  ok('TS02/AC03/AC04 Therapist → Profil Karier, langsung VAC-2611-001', /#hrd-rec-profile\?view=VAC-2611-001/.test(p.url()) && (await det().getAttribute('data-nv045-detail')) === 'VAC-2611-001' && /^Profil Karier/.test(await p.locator('#view h1').innerText()));
  ok('T03-A Informasi Lowongan lengkap', await info('ID Lowongan') === 'VAC-2611-001' && await info('ID Permintaan') === 'REQ-HR-2611-001' && await info('Jumlah Kebutuhan') === '3 Orang' && /Operations/.test(await info('Divisi')) && /Shift/.test(await info('Jadwal Kerja')) && /Aktif/.test(await info('Status Lowongan')) && (await info('Unit Bisnis')).length > 1, `${await info('Outlet/Lokasi')} · ${await info('Unit Bisnis')}`);
  ok('TS05/AC05 Deskripsi & Kualifikasi tampil terpisah', /treatment/.test(await p.locator('[data-nv045-desc]').innerText()) && (await p.locator('[data-nv045-qual]').count()) === 1 && /C\. Kualifikasi/.test(await det().innerText()));
  ok('AC11 Platform dari sumber yang sama dengan Manajemen Rekrutmen', JSON.stringify(await det().locator('[data-nv044-pf]').evaluateAll(es => es.map(e => e.dataset.nv044Pf))) === '["IG","FB","JS","IN"]');
  ok('T03-E Tombol Kembali ke Manajemen Rekrutmen', (await p.locator('[data-nv045-back]').count()) === 1);
  await shot('NV04-005-02-detail-lowongan');
  /* Edit (T03-D) */
  await p.click('[data-nv045-edit]'); await p.waitForTimeout(350);
  const ef = p.locator('form[data-pk-form="edit"]');
  ok('AC07 Edit Lowongan memakai form existing (data sama, posisi/outlet/jumlah dikunci)', (await ef.count()) === 1 && (await ef.locator('[name=id]').inputValue()) === 'VAC-2611-001' && (await ef.locator('[name=count]').isDisabled()) && (await p.locator('[data-nv045-back]').count()) === 1);
  await ef.locator('[name=resp]').fill('Melayani 4–6 treatment per shift sesuai SOP JAENS dan menjaga kebersihan ruang.');
  await ef.locator('[name=qual]').fill('Sertifikat terapis\nPengalaman 1 tahun');
  await ef.locator('button.btn:not(.ghost)').click(); await p.waitForTimeout(450);
  const v1 = (await S()).vacancies.find(v => v.id === 'VAC-2611-001');
  ok('TS06/TS07 Deskripsi & kualifikasi tersimpan di lowongan yang sama, kembali ke detail', /kebersihan ruang/.test(v1.resp) && /Pengalaman 1 tahun/.test(v1.qual) && (await det().getAttribute('data-nv045-detail')) === 'VAC-2611-001' && (await p.locator('[data-nv045-qual] li').count()) === 2 && (await S()).vacancies.length === s0.vacancies.length);
  await shot('NV04-005-03-deskripsi-kualifikasi');
  await p.click('[data-nv045-back]'); await p.waitForTimeout(400);
  ok('TS16/AC13 Kembali ke Manajemen Rekrutmen tanpa mengubah data', /#hrd-rec-manage$/.test(p.url()) && (await p.locator('.nv044-tbl tbody tr').count()) === s0.f4.reqs.length);

  for (const [req, vacId, n] of [['REQ-HR-2611-002', 'VAC-2611-002', 'TS03 Receptionist'], ['REQ-HR-2611-003', 'VAC-2611-003', 'TS04/TS17 Content Creator (Draf/Tidak Aktif) tetap terlihat internal']]) {
    m = await menu(req); await m.locator('[data-nv044-act=vacancy]').click(); await p.waitForTimeout(400);
    ok(`${n} → ${vacId}`, (await det().getAttribute('data-nv045-detail')) === vacId && await info('ID Permintaan') === req);
    await go('hrd-rec-manage');
  }

  /* T05 sinkronisasi platform */
  m = await menu('REQ-HR-2611-002'); await m.locator('[data-nv044-act=platform]').click(); await p.waitForTimeout(250);
  const pd = p.locator('dialog[data-nv044-pfdlg]');
  await pd.locator('[data-nv044-pfc="JS"]').check(); await pd.locator('button.btn:not(.ghost)').click(); await p.waitForTimeout(450);
  await go('hrd-rec-profile?view=VAC-2611-002&from=manage');
  ok('TS14/AC11 Ubah platform di Manajemen Rekrutmen → ikut di Profil Karier', JSON.stringify(await det().locator('[data-nv044-pf]').evaluateAll(es => es.map(e => e.dataset.nv044Pf))) === '["JS","GL","OTH"]');
  ok('AC12 Enam pilihan platform tetap', (await p.evaluate(() => Object.keys(HR4.PLATFORMS).length)) === 6);
  await shot('NV04-005-04-sinkron-platform');

  /* T02.2 skenario B */
  await go('hrd-rec-manage');
  await p.click('[data-nv04-add]'); await p.waitForTimeout(200);
  const dlg = p.locator('dialog[data-nv04-dlg]');
  await dlg.locator('[name=position]').selectOption('POS-RCP'); await dlg.locator('[name=outlet]').selectOption('OUT-UBD'); await dlg.locator('[name=count]').fill('2');
  await dlg.locator('form button.btn').click(); await p.waitForTimeout(400);
  const nr = (await S()).f4.reqs.slice(-1)[0].id;
  await go('hrd-rec-manage');
  m = await menu(nr);
  ok('TS18 Permintaan belum disetujui: Detail Lowongan nonaktif + alasan', (await m.locator('[data-nv044-act=vacancy][disabled]').count()) === 1 && /lowongan dibuat setelah Disetujui/.test(await m.innerText()));
  await go(`hrd-rec-profile?add=1&req=${nr}&from=manage`);
  ok('TS18b Akses langsung form untuk permintaan belum disetujui ditolak', (await p.locator('form[data-pk-form="add-req"]').count()) === 0 && /belum bisa dibuat/.test(await p.locator('#view').innerText()));
  await setRole('ops-manager'); await p.evaluate((i) => HL.apply('hr:req-approve', { id: i }), nr);
  await setRole('hrd'); await p.evaluate((i) => HL.apply('hr:req-approve', { id: i }), nr);
  await go('hrd-rec-manage');
  m = await menu(nr); await m.locator('[data-nv044-act=vacancy]').click(); await p.waitForTimeout(400);
  const af = p.locator('form[data-pk-form="add-req"]');
  ok('TS08/AC08 Disetujui tanpa lowongan → form Tambah Lowongan existing di Profil Karier', /#hrd-rec-profile\?add=1&req=/.test(p.url()) && (await af.count()) === 1);
  ok('TS09/AC09 Data permintaan otomatis & read-only', (await af.locator('[data-nv045-ro=req]').inputValue()) === nr && (await af.locator('[name=position]').inputValue()) === 'POS-RCP' && (await af.locator('[name=outlet]').inputValue()) === 'OUT-UBD' && (await af.locator('[name=count]').inputValue()) === '2' && (await af.locator('[name=position]').isDisabled()) && (await af.locator('[name=count]').isDisabled()) && (await af.locator('[data-nv045-ro=bu]').inputValue()).length > 1);
  await shot('NV04-005-05-form-tambah-otomatis');
  const nv0 = (await S()).vacancies.length;
  await af.locator('[data-pk-cancel]').click(); await p.waitForTimeout(350);
  ok('TS13 Batal → kembali ke Manajemen Rekrutmen, tidak ada lowongan baru', /#hrd-rec-manage$/.test(p.url()) && (await S()).vacancies.length === nv0 && !(await S()).f4.reqs.find(r => r.id === nr).vacancy);
  await go(`hrd-rec-profile?add=1&req=${nr}&from=manage`);
  await af.locator('[name=resp]').fill('Melayani tamu di front desk Spa Ubud.'); await af.locator('[name=qual]').fill('Bahasa Inggris aktif');
  await af.locator('[data-nv045-save]').dblclick(); await p.waitForTimeout(600);
  const s2 = await S(), r2 = s2.f4.reqs.find(r => r.id === nr), nv1 = s2.vacancies.find(v => v.id === r2.vacancy);
  ok('TS10/AC06 Lowongan tersimpan & terhubung dua arah', nv1 && nv1.req === nr && nv1.status === 'Draf', nv1 && nv1.id);
  ok('TS12/AC10 Klik Simpan berulang tidak membuat lowongan ganda', s2.vacancies.length === nv0 + 1 && s2.vacancies.filter(v => v.req === nr).length === 1);
  ok('Setelah simpan langsung tampil Detail Lowongan baru', (await det().getAttribute('data-nv045-detail')) === nv1.id && (await p.locator('[data-nv045-back]').count()) === 1);
  await go('hrd-rec-manage'); m = await menu(nr); await m.locator('[data-nv044-act=vacancy]').click(); await p.waitForTimeout(400);
  ok('TS11 Buka lagi Detail Lowongan → lowongan yang telah dibuat', (await det().getAttribute('data-nv045-detail')) === nv1.id);
  await go(`hrd-rec-profile?add=1&req=${nr}&from=manage`);
  ok('Tautan tambah untuk permintaan yang sudah punya lowongan membuka detail, bukan form baru', (await det().getAttribute('data-nv045-detail')) === nv1.id && (await p.locator('form[data-pk-form="add-req"]').count()) === 0);
  ok('Tidak dipublikasikan otomatis', !(await p.evaluate((v) => HR4.publicVacancies(HR.ensure(HL.state)).some(x => x.id === v), nv1.id)));

  /* TS25 relasi tidak valid */
  await p.evaluate(() => { HR.ensure(HL.state).f4.reqs.find(r => r.id === 'REQ-HR-2611-003').vacancy = 'VAC-9999-999'; });
  await go('hrd-rec-manage'); m = await menu('REQ-HR-2611-003');
  ok('TS25 Relasi tidak valid: Detail Lowongan nonaktif, tidak membuka/membuat lowongan', (await m.locator('[data-nv044-act=vacancy][disabled]').count()) === 1 && /tidak valid/.test(await m.innerText()));
  await p.evaluate(() => { HR.ensure(HL.state).f4.reqs.find(r => r.id === 'REQ-HR-2611-003').vacancy = 'VAC-2611-003'; });

  /* Out of scope tetap */
  await go('hrd-rec-manage');
  ok('TS23/AC17 Header tabel & label summary tidak berubah', (await p.locator('.nv044-tbl thead').innerText()) === headBefore && JSON.stringify(await p.locator('.nv044-summary .lbl').allInnerTexts()) === JSON.stringify(['Total Kebutuhan', 'Terpenuhi', 'Belum Terpenuhi', 'Persentase Pemenuhan']), sumBefore.replace(/\s+/g, ' ').slice(0, 60));
  ok('TS22/AC14 Lowongan historis tetap tersimpan', (await S()).vacancies.some(v => v.id === 'VAC-2610-009' && v.status === 'Ditutup' && !v.req));
  await go('hrd-rec-profile?view=VAC-2610-009');
  ok('P05 Historis tanpa permintaan: ID Permintaan "—", tanpa tombol Kembali bila dibuka langsung', /tidak tertaut/.test(await info('ID Permintaan')) && (await p.locator('[data-nv045-back]').count()) === 0);
  await go('hrd-rec-profile');
  ok('Profil Karier tanpa parameter: tampilan utama tetap (tanpa panel/kembali)', (await p.locator('[data-nv045-detail], [data-nv045-back]').count()) === 0 && (await p.locator('[data-pk-vac]').count()) === (await S()).vacancies.length);

  /* RBAC */
  for (const role of ['ops-manager', 'outlet-spv']) {
    await setRole(role); await go('hrd-rec-manage'); m = await menu('REQ-HR-2611-001');
    ok(`TS19/AC19 ${role}: Detail Lowongan nonaktif (Khusus HRD)`, (await m.locator('[data-nv044-act=vacancy][disabled]').count()) === 1 && /Khusus HRD/.test(await m.innerText()));
  }
  await go('hrd-rec-profile?view=VAC-2611-001&from=manage');
  ok('TS19b Non-HRD membuka URL detail → pratinjau publik, tanpa data internal', (await det().count()) === 0 && !/REQ-HR-2611/.test(await p.locator('#view').innerText()));
  await setRole('hrd');

  /* Kandidat tidak berubah */
  await go('hrd-rec-candidates');
  ok('TS24/AC18 Manajemen Kandidat tetap terbuka', /Manajemen Kandidat/.test(await p.locator('#view h1').innerText()));

  /* Publik */
  await p.goto(BASE + 'karier.html#job=VAC-2611-001'); await p.waitForTimeout(500);
  const pub = await p.locator('body').innerText();
  ok('TS20/AC15 Karier publik: tanpa ID Permintaan, platform internal, approval', !/REQ-HR/.test(pub) && !/JobStreet|Indeed|Glints|Komunitas Spa Bali/.test(pub) && !/Approval|Persetujuan/.test(pub));
  ok('TS21/AC16 Lihat & Lamar tetap berfungsi', /Lamar sekarang/.test(pub));
  await p.click('text=Lamar sekarang'); await p.waitForTimeout(400);
  ok('Form lamaran publik tetap terbuka', (await p.locator('form[data-submit="hr:app-submit"]').count()) === 1);
  await p.goto(BASE + 'karier.html'); await p.waitForTimeout(400);
  ok('Landing publik tidak menampilkan lowongan Draf baru', !(await p.locator('body').innerText()).includes(nv1.id));

  /* Mobile */
  await p.goto(BASE + 'hrd.html#hrd-rec-profile?view=VAC-2611-001&from=manage'); await p.waitForTimeout(500); await setRole('hrd');
  await go('hrd-rec-profile?view=VAC-2611-001&from=manage');
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  ok('Mobile 390px tanpa scroll horizontal', sw <= 392, String(sw));
  await shot('NV04-005-06-mobile-detail');
  ok('Tanpa JS error', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-nv04-005-integrasi-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  await browser.close(); process.exit(fail ? 1 : 0);
})();
