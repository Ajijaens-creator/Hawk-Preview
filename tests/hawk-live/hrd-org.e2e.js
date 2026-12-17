/* JAENS ERP HRD F1-NV02 Struktur Organisasi · Master Organisasi P1 (NP-HAWK-HRD-F1-NV02-001) · uji browser (Playwright, klik nyata).
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/hrd-org.e2e.js */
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
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(200); };
  const text = () => p.locator('#view').innerText();
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };

  await p.goto(BASE + 'hrd.html#hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(250);
  await setRole('hrd');

  /* AC01: satu submenu, tab dalam halaman */
  await go('hrd-org');
  const subs = await p.locator('nav a[href="#hrd-org"]').count();
  ok('AC01: satu submenu Struktur Organisasi di sidebar', subs === 1, String(subs));
  const tabs = await p.locator('.org-tabs .tab').allInnerTexts();
  ok('AC01: tab Hierarki Organisasi, Organization Chart, Master Organisasi', tabs.length === 3 && /Hierarki/.test(tabs[0]) && /Organization Chart/.test(tabs[1]) && /Master Organisasi/.test(tabs[2]), tabs.join(' | '));
  ok('Hierarki existing tetap (drill-down & roster link)', /Jaens Spa/.test(await text()) && /Corporate/.test(await text()) && await p.locator('a[href="#hrd-org?node=ENT-SPA"]').count() > 0);
  await shot('ORG-P1-01-hierarki');
  await p.click('a[href="#hrd-org?node=ENT-SPA"]'); await p.waitForTimeout(150);
  const spa = await text();
  ok('D1: outlet tampil Jaens Spa Center/Shanti/Triloka/Bisma', ['Jaens Spa Center', 'Jaens Spa Shanti', 'Jaens Spa Triloka', 'Jaens Spa Bisma'].every(n => spa.includes(n)));
  ok('N5: teks struktur memakai Spa Supervisor', /Spa Supervisor/.test(spa) && !/Supervisor Outlet/.test(spa));
  await p.click('a[href="#hrd-org?node=OUT-UBD"]'); await p.waitForTimeout(150);
  ok('Drill-down outlet: dipimpin Mila (Spa Supervisor), 25 Therapist + 5 Receptionist', /Dipimpin Mila \(Spa Supervisor\)/.test(await text()) && /Therapist\s+staff\s+25/.test(await text()) && /Receptionist\s+staff\s+5/.test(await text()));

  /* Master Organisasi */
  await p.click('.org-tabs a:has-text("Master Organisasi")'); await p.waitForTimeout(200);
  let t = await text();
  ok('AC02: enam Business Unit di Master', ['Jaens Spa', 'Corporate', 'Care Estate', 'Jaens Academy', 'J Fresh', 'Jaens Production'].every(n => t.includes(n)));
  ok('Summary Total/Active/Inactive tampil', /Total Business Unit\s*6/.test(t) && /Active\s*6/.test(t) && /Inactive\s*0/.test(t));
  ok('BU tanpa data penempatan = Data Unavailable', (await p.locator('.org-table tr:has-text("Care Estate") .status-chip:has-text("Data Unavailable")').count()) === 1);
  ok('Kolom BU sesuai NV03', (await p.locator('.org-table thead th').allInnerTexts()).join('|') === 'Kode|Nama Business Unit|Jumlah Outlet|Jumlah Karyawan|Status|Aksi');
  /* P2 (NP-HAWK-HRD-F1-NV02-002): kedua kategori kini aktif */
  ok('Organization Assignment & Reporting Line aktif (P2)', (await p.locator('.org-cats .tab.disabled').count()) === 0 && (await p.locator('.org-cats a:has-text("Organization Assignment")').count()) === 1 && (await p.locator('.org-cats a:has-text("Reporting Line")').count()) === 1);
  await shot('ORG-P1-02-master-bu');

  /* Position: Spa Supervisor + master baru */
  await go('hrd-org?tab=master&cat=pos&q=supervisor'); t = await text();
  ok('AC43: Master Position menampilkan Spa Supervisor', /Spa Supervisor/.test(t) && !/Supervisor Outlet/.test(t));
  await go('hrd-org?tab=master&cat=pos&page=3'); t = await text(); await go('hrd-org?tab=master&cat=pos&page=2'); t += await text();
  ok('D5/D6: Director, Attendant, Security Vacant', ['Director', 'Attendant', 'Security'].every(n => t.includes(n)) && /Vacant/.test(t));
  await go('hrd-org?tab=master&cat=outlet'); t = await text();
  ok('Outlet: Jaens Spa Center 30 karyawan (placement aktual)', /SPV|UBD/.test(t) && (await p.locator('.org-table tr:has-text("Jaens Spa Center") td').nth(3).innerText()).trim() === '30');

  /* tambah + duplikat */
  await go('hrd-org?tab=master&cat=dept');
  await p.click('a.org-add'); await p.waitForTimeout(150);
  await p.fill('#org-form input[name="name"]', 'Legal & Compliance'); await p.click('#org-form button.btn:has-text("Simpan")'); await p.waitForTimeout(250);
  t = await text();
  ok('Tambah Department → detail, status Active', /Legal & Compliance/.test(t) && /Active/.test(t) && /hrd-org/.test(p.url()) && /act=view/.test(p.url()));
  await go('hrd-org?tab=master&cat=dept&act=new');
  await p.fill('#org-form input[name="name"]', ' legal & COMPLIANCE '); await p.click('#org-form button.btn:has-text("Simpan")'); await p.waitForTimeout(200);
  ok('AC12: duplikat ditolak dengan alasan', /Duplikat ditolak/.test(await p.locator('.status').innerText()));

  /* Impact Validation pop-up */
  await go('hrd-org?tab=master&cat=outlet&act=edit&id=OUT-SHT');
  await p.fill('#org-form input[name="desc"]', 'Outlet Shanti (uji impact)');
  await p.click('#org-form button.btn:has-text("Simpan")'); await p.waitForTimeout(200);
  const dlgOpen = await p.locator('dialog[data-org-dlg="org-form"]').evaluate(d => d.open);
  const dlgText = dlgOpen ? await p.locator('dialog[data-org-dlg="org-form"]').innerText() : '';
  ok('AC24: Impact Validation pop-up sebelum simpan', dlgOpen && /Jumlah karyawan terkait\s*30/.test(dlgText) && /Referensi aktif\s*36/.test(dlgText) && /Jumlah Assignment terkait\s*5/.test(dlgText)); /* P2: 30 karyawan + 1 leads + 5 Organization Assignment (2 penempatan, 3 slot) */
  await shot('ORG-P1-03-impact');
  await p.click('dialog[data-org-dlg="org-form"] [data-org-cancel]'); await p.waitForTimeout(100);
  ok('Batal menutup pop-up tanpa menyimpan', !(await p.locator('dialog[data-org-dlg="org-form"]').evaluate(d => d.open)) && /act=edit/.test(p.url()));
  await p.click('#org-form button.btn:has-text("Simpan")'); await p.waitForTimeout(150);
  await p.click('dialog[data-org-dlg="org-form"] [data-org-confirm]'); await p.waitForTimeout(250);
  ok('Konfirmasi menyimpan versi baru', /Outlet Shanti \(uji impact\)/.test(await text()) && /act=view/.test(p.url()));
  await go('hrd-org?tab=master&cat=outlet&act=hist&id=OUT-SHT'); t = await text();
  ok('AC26: Lihat Histori read-only (sebelum/sesudah, Changed By)', /Edit/.test(t) && /Data sebelum/.test(t) && /Changed By/.test(t) && (await p.locator('#view form').count()) === 0);

  /* blocked action */
  await go('hrd-org?tab=master&cat=outlet&act=status&id=OUT-UBD'); t = await text();
  ok('AC23: Nonaktifkan outlet berreferensi ditolak + alasan', /ditolak/.test(t) && /referensi aktif/.test(t) && (await p.locator('.org-blocked button').count()) === 0);
  await go('hrd-org?tab=master&cat=pos&act=delete&id=POS-DIR'); t = await text();
  ok('AC22/P13: hapus master existing ditolak', /Hapus ditolak/.test(t) && /P13/.test(t));
  await shot('ORG-P1-04-blocked');

  /* aksi menu ⋮ */
  await go('hrd-org?tab=master&cat=dept');
  await p.locator('.org-table tr:has-text("Legal & Compliance") .org-menu summary').click(); await p.waitForTimeout(80);
  const items = await p.locator('.org-table tr:has-text("Legal & Compliance") .org-menu-list a').allInnerTexts();
  ok('Menu Aksi: Lihat Detail, Edit, Lihat Histori, Nonaktifkan, Hapus', items.join('|') === 'Lihat Detail|Edit|Lihat Histori|Nonaktifkan|Hapus', items.join('|'));
  await p.locator('.org-table tr:has-text("Legal & Compliance") .org-menu-list a:has-text("Hapus")').click(); await p.waitForTimeout(150);
  await p.click('.hr-confirm button.btn'); await p.waitForTimeout(200);
  ok('Master baru belum dipakai dapat dihapus', !/Legal & Compliance/.test(await p.locator('.org-table').innerText()));

  /* role access */
  await setRole('hrd-ops'); await go('hrd-org?tab=master&cat=bu');
  await p.locator('.org-table tr:has-text("Corporate") .org-menu summary').click();
  const ro = await p.locator('.org-table tr:has-text("Corporate") .org-menu-list a').allInnerTexts();
  ok('D8: Staf HRD melihat Master tanpa Tambah/Edit', (await p.locator('a.org-add').count()) === 0 && ro.join('|') === 'Lihat Detail|Lihat Histori', ro.join('|'));
  await go('hrd-org?tab=master&cat=bu&act=new');
  ok('AC33 (UI): Staf HRD membuka form langsung → Akses ditolak', /Akses ditolak/.test(await text()));
  await setRole('owner'); await go('hrd-org?tab=master&cat=bu');
  ok('D8: Owner dapat menambah master', (await p.locator('a.org-add').count()) === 1);
  await setRole('outlet-spv');
  const rl = await p.locator('#role option[value="outlet-spv"]').innerText();
  ok('AC45: role picker "Spa Supervisor — Center"', /Spa Supervisor — Center$/.test(rl.trim()) && !/Supervisor Spa Ubud/.test(rl), rl);
  await go('hrd-org');
  ok('Spa Supervisor tanpa izin org tetap ditolak (Role Access existing)', /Akses ditolak/.test(await text()));

  /* SSoT: Dashboard & Presensi BU labels */
  await setRole('hrd'); await go('hrd-roster');
  const dash = await text();
  ok('T1-d: Dashboard BU memakai label master (Corporate, J Fresh)', /Corporate/.test(dash) && /J Fresh/.test(dash) && !/Corporate \/ Office|J Fresh Laundry/.test(dash));
  await shot('ORG-P1-05-dashboard');
  ok('Tanpa error JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
