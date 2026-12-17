/* JAENS ERP HRD F1-NV02 P2 · Organization Assignment & Reporting Line (NP-HAWK-HRD-F1-NV02-002) · uji browser (Playwright, klik nyata).
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/hrd-org-p2.e2e.js */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const setRole = async (r) => { await p.evaluate((r) => { const s = document.getElementById('role'); s.value = r; s.dispatchEvent(new Event('change', { bubbles: true })); }, r); await p.waitForTimeout(150); };
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(250); };
  const text = () => p.locator('#view').innerText();
  const status = () => p.locator('.status').innerText().catch(() => '');
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };

  await p.goto(BASE + 'hrd.html#hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(250);
  await setRole('hrd');

  /* kategori aktif, Chart tetap P4 */
  await go('hrd-org?tab=master');
  ok('Kategori Organization Assignment & Reporting Line aktif; Org Chart tetap P4', (await p.locator('.org-cats .tab.disabled').count()) === 0 && /P4/.test(await p.locator('.org-tabs .tab.disabled').innerText()));
  ok('Tidak ada submenu sidebar baru', (await p.locator('nav a[href="#hrd-org"]').count()) === 1);

  /* Organization Assignment */
  await p.click('.org-cats a:has-text("Organization Assignment")'); await p.waitForTimeout(200);
  let t = await text();
  ok('P2-AC01: summary Valid Active 23 · Legacy 1 · Need Review 1 · Slot 13', /Valid Active\s*23/.test(t) && /Legacy Placement\s*1/.test(t) && /Need Review\s*1/.test(t) && /Structural Slot\s*13/.test(t));
  ok('Filter BU, Outlet, Department, Position, Jenis, Klasifikasi, Status tersedia', (await p.locator('#filters select').count()) === 7 && (await p.locator('#filters [name=q]').count()) === 1);
  ok('Tabel Assignment paginasi 10 baris', (await p.locator('.org-table tbody tr').count()) === 10 && /halaman 1 dari 4/.test(t));
  await shot('ORG-P2-01-assignment');
  await p.selectOption('#filters [name=kind]', 'structural'); await p.waitForTimeout(250);
  await p.selectOption('#filters [name=pos]', 'POS-SPV'); await p.waitForTimeout(250);
  t = await text();
  ok('P2-AC03: empat slot Spa Supervisor dengan pemegang Mila/Tina/Dewik/Wahyudi', ['Spa Supervisor — Center', 'Spa Supervisor — Shanti', 'Spa Supervisor — Triloka', 'Spa Supervisor — Bisma'].every(l => t.includes(l)) && ['Mila', 'Tina', 'Dewik', 'Wahyudi'].every(n => t.includes(n)));
  await p.selectOption('#filters [name=pos]', ''); await p.waitForTimeout(150);
  await p.selectOption('#filters [name=cls]', 'vacant'); await p.waitForTimeout(250);
  t = await text();
  ok('P2-AC02: slot Vacant Director, Attendant ×4, Security ×4', (await p.locator('.org-table tbody tr').count()) === 9 && /Director/.test(t) && (await p.locator('.org-table .status-chip:has-text("Vacant")').count()) === 9);
  await shot('ORG-P2-02-slot-vacant');

  /* tambah Assignment & duplikat */
  await go('hrd-org?tab=master&cat=asg&act=new&kind=placement');
  await p.selectOption('#org-asg-form [name=bu]', 'ENT-SPA'); await p.selectOption('#org-asg-form [name=loc]', 'OUT-UBD'); await p.selectOption('#org-asg-form [name=dept]', 'DIV-OPS'); await p.selectOption('#org-asg-form [name=pos]', 'POS-THR');
  await p.click('#org-asg-form button.btn:has-text("Simpan")'); await p.waitForTimeout(250);
  ok('Duplikat kombinasi aktif ditolak dengan alasan', /Duplikat ditolak/.test(await status()));
  await p.selectOption('#org-asg-form [name=bu]', 'ENT-SPA'); await p.selectOption('#org-asg-form [name=loc]', 'OUT-UBD'); await p.selectOption('#org-asg-form [name=dept]', 'DIV-OPS'); await p.selectOption('#org-asg-form [name=pos]', 'POS-OPS');
  await p.click('#org-asg-form button.btn:has-text("Simpan")'); await p.waitForTimeout(300);
  ok('Assignment baru tersimpan → detail Valid Active', /act=view/.test(p.url()) && /Valid Active/.test(await text()) && /Staf Operations/.test(await text()));
  await p.click('a:has-text("Lihat Histori")'); await p.waitForTimeout(200);
  ok('Histori Assignment read-only (Tambah, Changed By)', /Tambah/.test(await text()) && /read-only/.test(await text()));

  /* Impact Validation & Blocked Action */
  await go('hrd-org?tab=master&cat=asg&act=edit&id=ASG-018');
  ok('Edit Assignment dipakai: kombinasi terkunci', (await p.locator('#org-asg-form select[name=pos][disabled]').count()) === 1);
  await p.fill('#org-asg-form [name=note]', 'Uji impact P2');
  await p.click('#org-asg-form button.btn:has-text("Simpan")'); await p.waitForTimeout(200);
  const dlg = p.locator('dialog[data-org-dlg="org-asg-form"]');
  ok('P2-AC13: Impact Validation pop-up sebelum simpan', await dlg.evaluate(d => d.open) && /Karyawan \/ pemegang terkait\s*\d+/.test(await dlg.innerText()));
  await p.click('dialog[data-org-dlg="org-asg-form"] [data-org-confirm]'); await p.waitForTimeout(300);
  ok('Konfirmasi menyimpan versi baru', /Uji impact P2/.test(await text()));
  await go('hrd-org?tab=master&cat=asg&act=status&id=ASG-018');
  ok('P2-AC13: Nonaktifkan Assignment dipakai ditolak + alasan (P05)', /Nonaktifkan ditolak/.test(await text()) && /P05/.test(await text()));
  await go('hrd-org?tab=master&cat=asg&act=delete&id=SLT-DIR');
  ok('P2-AC13: hapus slot existing ditolak (P13)', /Hapus ditolak/.test(await text()));

  /* Reporting Line */
  await go('hrd-org?tab=master&cat=line');
  t = await text();
  ok('Reporting Line: summary Direct OK 156 · Vacant 1 · Need Review 1', /Direct OK\s*156/.test(t) && /Vacant\s*1/.test(t) && /Need Review\s*1/.test(t));
  ok('Konfigurasi default memakai Director (Vacant) untuk Operational Manager', /Slot Director/.test(t));
  await shot('ORG-P2-03-reporting-config');
  await p.click('a:has-text("Hasil per karyawan")'); await p.waitForTimeout(200);
  await p.selectOption('#filters [name=rs]', 'Vacant'); await p.waitForTimeout(250);
  t = await text();
  ok('P2-AC10: Operational Manager → Director belum memiliki pemegang (Vacant)', /Eni Restini/.test(t) && /Director belum memiliki pemegang/.test(t));
  await p.selectOption('#filters [name=rs]', 'Need Review'); await p.waitForTimeout(250);
  ok('P2-AC20: Production Lead self reporting tampil Need Review', /Production Lead/.test(await text()) && /Self reporting/.test(await text()));
  await shot('ORG-P2-04-reporting-emp');

  /* Manual Override: self ditolak, impact, simpan */
  await go('hrd-org?tab=master&cat=line&act=new&kind=override');
  await p.selectOption('#org-line-form [name=emp]', 'EMP-0001'); await p.selectOption('#org-line-form [name=toT]', 'emp'); await p.selectOption('#org-line-form [name=toEmp]', 'EMP-0001');
  await p.click('#org-line-form button.btn:has-text("Simpan")'); await p.waitForTimeout(250);
  ok('P2-AC09: Self Reporting ditolak di form', /Self Reporting ditolak/.test(await status()));
  const fillOv = async () => { await p.selectOption('#org-line-form [name=emp]', 'EMP-0001'); await p.selectOption('#org-line-form [name=toT]', 'emp'); await p.selectOption('#org-line-form [name=toEmp]', 'EMP-0154'); };
  await fillOv();
  await p.click('#org-line-form button.btn:has-text("Simpan")'); await p.waitForTimeout(250);
  ok('P2-AC07: Impact Validation wajib dikonfirmasi (1 karyawan)', /Impact Validation wajib dikonfirmasi: 1 karyawan/.test(await status()));
  await fillOv(); await p.check('#org-line-form [name=confirm]');
  await p.click('#org-line-form button.btn:has-text("Simpan")'); await p.waitForTimeout(300);
  t = await text();
  ok('P2-AC07: Override tersimpan → detail, karyawan terkait Putu Ari → Tina', /act=view/.test(p.url()) && /Manual Individual Override/.test(t) && /Tina/.test(t));
  await setRole('therapist'); await setRole('hrd');
  await go('hrd-approval');
  ok('P2-AC27: halaman Approval tetap terbuka untuk Manager HRD setelah Override', !/Akses ditolak/.test(await text()));

  /* Role Access */
  await setRole('hrd-ops'); await go('hrd-org?tab=master&cat=asg');
  ok('P2-AC12: Staf HRD melihat Assignment tanpa Tambah', (await p.locator('.org-add').count()) === 0 && /Role Anda hanya dapat melihat/.test(await text()));
  await go('hrd-org?tab=master&cat=line&act=new');
  ok('P2-AC12: Staf HRD membuka form Reporting Line → Akses ditolak', /Akses ditolak/.test(await text()));
  await setRole('owner'); await go('hrd-org?tab=master&cat=line');
  ok('D8: Owner dapat mengelola Reporting Line', (await p.locator('.org-add').count()) === 1);

  /* T1-c di form F2 */
  await setRole('hrd'); await go('hrd-roster?emp=EMP-0003');
  const f = p.locator('form[data-submit="hr:placement-change"]');
  if (await f.count()) {
    await f.locator('[name=location]').selectOption('LOC-HQ'); await f.locator('button').click(); await p.waitForTimeout(250);
    ok('P2-AC04: Ubah penempatan ke kombinasi tidak aktif ditolak dengan alasan', /belum menjadi Organization Assignment aktif/.test(await status()));
  } else ok('P2-AC04: form Ubah penempatan ditemukan', false);
  await go('hrd-employee-new');
  await p.fill('form[data-submit="hr:employee-add"] [name=name]', 'Uji Supervisor Baru');
  await p.selectOption('form[data-submit="hr:employee-add"] [name=position]', 'POS-SPV'); await p.selectOption('form[data-submit="hr:employee-add"] [name=location]', 'LOC-HQ');
  await p.click('form[data-submit="hr:employee-add"] button.btn'); await p.waitForTimeout(250);
  ok('P2-AC17: Tambah karyawan ke Legacy Placement ditolak', /Legacy Placement/.test(await status()));

  /* N6: role picker tetap satu label */
  const opts = await p.locator('#role option').allInnerTexts();
  ok('P2-AC22: role picker tetap satu Spa Supervisor — Center (slot label bukan role)', opts.filter(o => /Spa Supervisor/.test(o)).length === 1 && opts.some(o => /Spa Supervisor — Center/.test(o)));
  ok('Tanpa error JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
