/* NP-HAWK-HRD-F4-NV04-004 v1.1 · Manajemen Rekrutmen Enhancement (usulan P01–P11).
   BASE=file:///…/hawk-live/ node tests/hawk-live/hrd-f4-nv04-004-manajemen-rekrutmen.e2e.js  (SHOT=dir untuk screenshot) */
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
  const sum = async (k) => (await p.locator(`[data-nv04-sum="${k}"] .val`).innerText()).trim();
  const row = (id) => p.locator(`.nv044-tbl tbody tr:has-text("${id}")`);
  const cell = async (id, n) => (await row(id).locator(`td:nth-child(${n})`).innerText()).trim();
  const menu = async (id) => { await row(id).locator('.pk-menu summary').click(); await p.waitForTimeout(120); return row(id).locator('.pk-menu-list'); };
  const filter = async (name, v) => { await p.selectOption(`#filters [name=${name}]`, v); await p.waitForTimeout(350); };

  await p.goto(BASE + 'hrd.html#hrd-rec-manage'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await setRole('hrd'); await go('hrd-rec-manage');

  /* T01 identitas halaman */
  const navA = p.locator('#nav a[href="#hrd-rec-manage"]');
  ok('T01 Sidebar "Manajemen Rekrutmen" aktif; Lowongan Pekerjaan tetap tersembunyi', /Manajemen Rekrutmen/.test(await navA.innerText()) && (await p.locator('#nav a[href="#hrd-rec-jobs"]').count()) === 0);
  ok('T01 Judul & deskripsi NP', /^Manajemen Rekrutmen/.test(await p.locator('#view h1').innerText()) && /Kelola permintaan, pemenuhan kebutuhan tenaga kerja dan publikasi rekrutmen dalam satu halaman\./.test(await p.locator('body').innerText()));
  ok('T08 Tab Lowongan Pekerjaan tidak tampil di halaman', (await p.locator('.nv04-top .tabs').count()) === 0 && !(await p.locator('#view a[href*="tab=vac"]').count()));
  ok('T08 Tombol + Permintaan Tenaga tetap ada', (await p.locator('[data-nv04-add]').count()) === 1);
  await shot('NV04-004-01-after-manajemen-rekrutmen');

  /* T02 Summary */
  const s0 = await S();
  const ok0 = s0.f4.reqs.filter(r => r.status === 'Disetujui');
  const tot0 = ok0.reduce((t, r) => t + r.count, 0);
  ok('T02 4 summary: Total, Terpenuhi, Belum Terpenuhi, Persentase', JSON.stringify(await p.locator('.nv044-summary .lbl').allInnerTexts()) === JSON.stringify(['Total Kebutuhan', 'Terpenuhi', 'Belum Terpenuhi', 'Persentase Pemenuhan']));
  ok('T02 Total = Σ kebutuhan permintaan Disetujui; Terpenuhi 0 (belum ada Bergabung); %', +(await sum('total')) === tot0 && await sum('filled') === '0' && +(await sum('open')) === tot0 && await sum('pct') === '0%', `${await sum('total')}/${await sum('filled')}/${await sum('open')}/${await sum('pct')}`);
  ok('T02 Catatan DATA DEMO + rumus dinyatakan', /DATA DEMO/.test(await p.locator('.nv04-note').innerText()) && /Bergabung/.test(await p.locator('.nv04-note').innerText()));
  await filter('bu', 'ENT-HQ'); await filter('platform', 'IG');
  ok('T02 Total 0 → Persentase N/A (bukan 0% / NaN)', await sum('total') === '0' && await sum('pct') === 'N/A');
  await p.click('[data-action="filter-reset"]'); await p.waitForTimeout(350);

  /* T03/T04/T05 tabel */
  ok('T03 Kolom tabel sesuai NP', JSON.stringify(await p.locator('.nv044-tbl th').allInnerTexts()) === JSON.stringify(['No.', 'ID Permintaan', 'Posisi', 'Outlet/Lokasi', 'Platform Publikasi', 'Kebutuhan', 'Terpenuhi', 'Gap', '% Pemenuhan', 'Prioritas', 'Status', 'Aksi']));
  ok('T03 Header tabel hitam', await p.locator('.nv044-tbl thead th').first().evaluate(e => getComputedStyle(e).backgroundColor) === 'rgb(17, 17, 17)' || /rgb\((0|1\d|2\d), (0|1\d|2\d), (0|1\d|2\d)\)/.test(await p.locator('.nv044-tbl thead th').first().evaluate(e => getComputedStyle(e).backgroundColor)));
  ok('T04 Gap = Kebutuhan − Terpenuhi, ditandai merah bila > 0', await cell('REQ-HR-2611-001', 8) === '3' && (await row('REQ-HR-2611-001').locator('.nv044-gap').count()) === 1 && await row('REQ-HR-2611-001').locator('.nv044-gap').evaluate(e => { const c = getComputedStyle(e).color.match(/\d+/g).map(Number); return c[0] > 150 && c[1] < 100; }));
  ok('T05 Progress bar % Pemenuhan (role progressbar, 0%)', (await row('REQ-HR-2611-001').locator('[role=progressbar][aria-valuenow="0"]').count()) === 1);
  ok('P03 Prioritas belum ada di data → "—"', (await p.locator('.nv044-tbl tbody td:nth-child(10)').allInnerTexts()).every(t => t.trim() === '—'));

  /* T06 platform */
  const b1 = await row('REQ-HR-2611-001').locator('[data-nv044-pf]').evaluateAll(es => es.map(e => e.dataset.nv044Pf));
  ok('T06 Badge platform VAC-001: IG, FB, JobStreet, Indeed', JSON.stringify(b1) === '["IG","FB","JS","IN"]' && /IG.*FB.*JobStreet.*Indeed/s.test(await cell('REQ-HR-2611-001', 5)));
  ok('T06 Lainnya menampilkan Nama Platform (tooltip)', (await row('REQ-HR-2611-002').locator('[data-nv044-pf="OTH"]').getAttribute('title')) === 'Lainnya: Komunitas Spa Bali' && (await row('REQ-HR-2611-002').locator('[data-nv044-pf="GL"]').count()) === 1);
  ok('P10 Lowongan Draf tanpa platform → "Belum Dipublikasikan"', /Belum Dipublikasikan/.test(await cell('REQ-HR-2611-003', 5)));
  await filter('platform', 'IG');
  ok('T09 Filter Platform Instagram', (await p.locator('.nv044-tbl tbody tr').count()) === 1 && (await row('REQ-HR-2611-001').count()) === 1 && +(await sum('total')) === 3);
  await filter('platform', 'OTH');
  ok('T09 Filter Platform Lainnya', (await p.locator('.nv044-tbl tbody tr').count()) === 1 && (await row('REQ-HR-2611-002').count()) === 1);
  await filter('platform', 'none');
  ok('T09 Filter Belum Dipublikasikan', (await p.locator('.nv044-tbl tbody tr').count()) === 1 && (await row('REQ-HR-2611-003').count()) === 1);
  await shot('NV04-004-02-filter-platform');
  await p.click('[data-action="filter-reset"]'); await p.waitForTimeout(350);
  ok('T09 Reset mengembalikan semua filter', (await p.inputValue('#filters [name=platform]')) === '' && (await p.locator('.nv044-tbl tbody tr').count()) === s0.f4.reqs.length);
  await p.fill('#nv04-q', 'receptionist'); await p.press('#nv04-q', 'Enter'); await p.waitForTimeout(350);
  ok('T09 Search tidak mengubah summary', (await p.locator('.nv044-tbl tbody tr').count()) === 1 && +(await sum('total')) === tot0);
  await p.click('[data-action="filter-reset"]'); await p.waitForTimeout(350);

  /* T07 menu ⋯ */
  let m = await menu('REQ-HR-2611-001');
  const acts = await m.locator('[data-nv044-act]').evaluateAll(es => es.map(e => e.dataset.nv044Act));
  ok('T07 Menu ⋯: aksi NP berurutan (+ Detail Lowongan NV04-005)', JSON.stringify(acts) === '["detail","edit","vacancy","platform","hist","cancel"]', acts.join(','));
  ok('P08 Edit nonaktif untuk Disetujui + alasan', (await m.locator('[data-nv044-act=edit][disabled]').count()) === 1 && /edit hanya selama Menunggu Persetujuan/.test(await m.innerText()));
  ok('T07 Tanpa Hapus; aksi existing tetap (Lihat kandidat)', !/Hapus/.test(await m.innerText()) && /Lihat kandidat/.test(await m.innerText()));
  await shot('NV04-004-03-menu-aksi', false);
  await m.locator('[data-nv044-act=detail]').click(); await p.waitForTimeout(350);
  const det = p.locator('[data-nv044-panel="detail"]');
  ok('T07 Lihat Detail: drawer berisi kebutuhan, terpenuhi, gap, platform, lowongan', (await det.count()) === 1 && /Persentase Pemenuhan/.test(await det.innerText()) && /VAC-2611-001/.test(await det.innerText()) && /Unit Bisnis/.test(await det.innerText()));
  await shot('NV04-004-04-detail', false);
  await det.locator('a[aria-label="Tutup"]').click(); await p.waitForTimeout(300);
  ok('Drawer tertutup, tetap di Manajemen Rekrutmen', (await p.locator('[data-nv044-panel]').count()) === 0 && /#hrd-rec-manage/.test(p.url()));

  /* Kelola Platform (P04, P06) */
  m = await menu('REQ-HR-2611-001'); await m.locator('[data-nv044-act=platform]').click(); await p.waitForTimeout(250);
  const pd = p.locator('dialog[data-nv044-pfdlg]');
  ok('T06 Kelola Platform: pop-up 6 pilihan, terisi sesuai data', await pd.evaluate(d => d.open) && (await pd.locator('[data-nv044-pfc]').count()) === 6 && JSON.stringify(await pd.locator('[data-nv044-pfc]:checked').evaluateAll(es => es.map(e => e.dataset.nv044Pfc))) === '["IG","FB","JS","IN"]');
  await pd.locator('[data-nv044-pfc="IN"]').uncheck(); await pd.locator('[data-nv044-pfc="OTH"]').check();
  ok('P06 Pilih Lainnya → field Nama Platform muncul & wajib', !(await pd.locator('[data-nv044-other]').evaluate(e => e.hidden)) && await pd.locator('[name=other]').evaluate(e => e.required));
  await shot('NV04-004-05-kelola-platform', false);
  await pd.locator('[name=other]').fill('Bali Job Fair'); await pd.locator('button.btn:not(.ghost)').click(); await p.waitForTimeout(450);
  let s1 = await S(), v1 = s1.vacancies.find(v => v.id === 'VAC-2611-001');
  ok('T06 Platform tersimpan ke lowongan (satu sumber) + Nama Platform', JSON.stringify(v1.platforms) === '["IG","FB","JS","OTH"]' && v1.platformOther === 'Bali Job Fair' && (await row('REQ-HR-2611-001').locator('[data-nv044-pf="OTH"]').count()) === 1);
  ok('T06 channels/sumber lamaran tidak berubah', JSON.stringify(v1.channels) === JSON.stringify(s0.vacancies.find(v => v.id === 'VAC-2611-001').channels));

  /* Riwayat */
  m = await menu('REQ-HR-2611-001'); await m.locator('[data-nv044-act=hist]').click(); await p.waitForTimeout(350);
  const hist = p.locator('[data-nv044-panel="hist"]');
  ok('T07 Riwayat Permintaan: approval + perubahan platform; waktu pengajuan lama tidak dikarang', /Approval/.test(await hist.innerText()) && /Platform publikasi/.test(await hist.innerText()) && (await hist.locator('[data-nv044-nocreate]').count()) === 1);
  await shot('NV04-004-06-riwayat', false);
  await hist.locator('a[aria-label="Tutup"]').click(); await p.waitForTimeout(300);

  /* Edit (P08) */
  await p.click('[data-nv04-add]'); await p.waitForTimeout(200);
  const dlg = p.locator('dialog[data-nv04-dlg]');
  await dlg.locator('[name=position]').selectOption('POS-RCP'); await dlg.locator('[name=outlet]').selectOption('OUT-UBD'); await dlg.locator('[name=count]').fill('2');
  await dlg.locator('form button.btn').click(); await p.waitForTimeout(400);
  const nr = (await S()).f4.reqs.slice(-1)[0];
  await go('hrd-rec-manage');
  ok('Permintaan baru Menunggu Persetujuan, tidak masuk summary', /Menunggu Persetujuan/.test(await row(nr.id).innerText()) && +(await sum('total')) === tot0);
  m = await menu(nr.id);
  ok('P08 Edit aktif selama Menunggu Persetujuan; Kelola Platform nonaktif (belum ada lowongan)', (await m.locator('a[data-nv044-act=edit]').count()) === 1 && (await m.locator('[data-nv044-act=platform][disabled]').count()) === 1);
  await m.locator('[data-nv044-act=edit]').click(); await p.waitForTimeout(350);
  const ef = p.locator('[data-nv044-panel="edit"] form[data-submit="hr:req-edit"]');
  await ef.locator('[name=count]').fill('4'); await ef.locator('[name=skills]').fill('English, Japanese');
  await shot('NV04-004-07-edit', false);
  await ef.locator('button.btn').click(); await p.waitForTimeout(450);
  const nr2 = (await S()).f4.reqs.find(r => r.id === nr.id);
  ok('P08 Edit tersimpan (kebutuhan 4) + histori, status tetap Menunggu', nr2.count === 4 && nr2.status === 'Menunggu Persetujuan' && /Edit:/.test(JSON.stringify(nr2.history)) && await cell(nr.id, 6) === '4');

  /* Batalkan (P09) */
  m = await menu(nr.id); await m.locator('[data-nv044-act=cancel]').click(); await p.waitForTimeout(250);
  const cd = p.locator('dialog[data-nv044-canceldlg]');
  ok('P09 Batalkan: konfirmasi dengan alasan wajib', await cd.evaluate(d => d.open) && await cd.locator('[name=reason]').evaluate(e => e.required) && new RegExp(nr.id).test(await cd.innerText()));
  await shot('NV04-004-08-batalkan', false);
  await cd.locator('[name=reason]').fill('Duplikat pengajuan'); await cd.locator('button.nv044-btn-danger').click(); await p.waitForTimeout(450);
  ok('P09 Status Dibatalkan, data tetap tampil', /Dibatalkan/.test(await row(nr.id).innerText()) && (await S()).f4.reqs.find(r => r.id === nr.id).cancel.reason === 'Duplikat pengajuan');
  await setRole('hrd'); await go('hrd-rec-manage');
  m = await menu('REQ-HR-2611-003'); await m.locator('[data-nv044-act=cancel]').click(); await p.waitForTimeout(250);
  await cd.locator('[name=reason]').fill('Budget ditahan'); await cd.locator('button.nv044-btn-danger').click(); await p.waitForTimeout(450);
  ok('P09 Permintaan Disetujui yang Dibatalkan tidak dihitung di Summary', +(await sum('total')) === tot0 - 1 && /Dibatalkan/.test(await row('REQ-HR-2611-003').innerText()));
  await shot('NV04-004-09-dibatalkan');

  /* P01 Terpenuhi = Bergabung (simulasi data penempatan) */
  await p.evaluate(() => { const hr = HR.ensure(HL.state); hr.f4.apps.find(a => a.id === 'APP-2611-0001').stage = 'Penempatan Aktif'; HL.save ? HL.save() : localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(HL.state)); });
  await go('hrd-rec-manage?x=1'); await go('hrd-rec-manage');
  ok('P01 Kandidat Bergabung → Terpenuhi 1, Gap 2, 33%', await cell('REQ-HR-2611-001', 7) === '1' && await cell('REQ-HR-2611-001', 8) === '2' && /33%/.test(await cell('REQ-HR-2611-001', 9)) && await sum('filled') === '1', `${await cell('REQ-HR-2611-001', 7)}/${await sum('filled')}`);

  /* RBAC */
  await setRole('outlet-spv'); await go('hrd-rec-manage');
  m = await menu('REQ-HR-2611-001');
  ok('RBAC Supervisor: Kelola Platform & Batalkan nonaktif (khusus HRD)', (await m.locator('[data-nv044-act=platform][disabled]').count()) === 1 && (await m.locator('[data-nv044-act=cancel][disabled]').count()) === 1 && (await p.locator('dialog[data-nv044-pfdlg]').count()) === 0);
  await setRole('therapist'); await go('hrd-rec-manage');
  ok('RBAC ESS tetap ditolak', /Akses ditolak/.test(await p.locator('#view').innerText()));
  await setRole('hrd');

  /* Route lama tetap */
  await go('hrd-rec-manage?tab=vac');
  ok('T08 Route ?tab=vac tetap berfungsi (hide, bukan hapus)', /Lowongan Pekerjaan/.test(await p.locator('#view h1').innerText()) && (await p.locator('#view tbody tr').count()) >= 4);
  await go('hrd-rec-jobs');
  ok('Route #hrd-rec-jobs tetap aktif', (await p.locator('#view tbody tr').count()) >= 4);

  /* Responsive */
  for (const [w, h, n] of [[820, 1100, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h }); await go('hrd-rec-manage'); await p.waitForTimeout(300);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(`Responsive ${n} ${w}px tanpa scroll horizontal halaman`, sw <= w + 2, String(sw));
    await shot(`NV04-004-10-${n}`);
  }
  ok('Tanpa JS error', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-nv04-004-manajemen-rekrutmen-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  await browser.close(); process.exit(fail ? 1 : 0);
})();
