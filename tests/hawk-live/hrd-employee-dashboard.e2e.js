/* JAENS HRD · NP-HAWK-HRD-EMPLOYEE-DASHBOARD-001 + Addendum v1.1 · Employee Dashboard (SIMULASI · DATA DEMO) di F2-NV01.
   Hanya arsip demo sintetis. python3 -m http.server 8812 lalu node tests/hawk-live/hrd-employee-dashboard.e2e.js
   SHOTS=<folder> untuk screenshot bukti (data sintetis). */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8812/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  const D = '[data-edb]';
  const go = async (q) => { await p.evaluate((q) => { location.hash = '#hrd-roster' + q; }, q); await p.waitForTimeout(350); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(300); };
  const sum = async (k) => (await p.locator(`${D} [data-edb-sum="${k}"] .val`).innerText()).trim();
  const rows = async (chart) => p.locator(`${D} [data-edb-chart="${chart}"] [data-edb-row]`).evaluateAll(els => els.map(e => [e.dataset.edbRow, e.dataset.edbValue]));
  const total = (r) => r.filter(([, v]) => /^\d+$/.test(v)).reduce((a, [, v]) => a + Number(v), 0);
  const shot = async (n, sel, full = false) => {
    if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
    if (sel) { const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -80)); await p.waitForTimeout(120); await el.screenshot({ path: path.join(SHOTS, n + '.png') }); }
    else await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full });
  };
  const rerender = () => p.evaluate(() => window.HL.render());

  await p.goto(BASE + 'hrd.html#hrd-roster'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(700);
  await go(''); await setRole('hrd');
  const k0 = await p.locator('[data-real-summary] .kpi .val').allInnerTexts();
  const top = await p.evaluate(() => { const g = document.querySelector('[data-gf-demo-form]'), d = document.querySelector('[data-edb]'), r = document.querySelector('[data-real-summary]'); return !!g && !!d && !!r && !document.querySelector('.hr-arsip') && !!(g.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) && !r.contains(d); });
  ok('T01 Default (arsip tertutup, Aji 2026-12-02): Global Filter demo + dashboard langsung tampil lewat pemilihan role, terpisah dari ringkasan data asli 214', top && k0[0].replace(/\D/g, '') === '214', k0.join(' / '));
  await shot('ED-00-before-default-page', null);
  await go('?arsip=1');
  const place = await p.evaluate(() => { const d = document.querySelectorAll('[data-edb]'), f = document.querySelector('.hr-arsip #filters'); return d.length === 1 && !!f && !!(d[0].compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING); });
  ok('T02 Arsip demo dibuka: satu dashboard, di atas direktori arsip existing', place);
  ok('T03 Label "SIMULASI · DATA DEMO" tampil jelas', (await p.locator(`${D} [data-edb-sim]`).innerText()).trim() === 'SIMULASI · DATA DEMO');
  ok('T04 Delapan komponen: Global Filter existing + 7 widget', await p.locator('[data-gf-demo-form]').count() === 1 && (await p.locator(`${D} [data-edb-widget]`).evaluateAll(e => e.map(x => x.dataset.edbWidget))).join(',') === 'summary,bu,outlet,demographics,type,completeness,trend');
  await shot('ED-01-full-dashboard-desktop', D);

  /* Summary */
  const [a, i, t, inc] = [await sum('active'), await sum('inactive'), await sum('total'), await sum('incomplete')];
  ok('T05 Summary: Active 132 + Inactive 26 = Total 158 (overlay SIM_STATUS)', a === '132' && i === '26' && t === '158', `${a}/${i}/${t}`);
  ok('T06 Summary: persentase ditampilkan (83,5% · 16,5% · 100%)', /83,5%/.test(await p.locator(`${D} [data-edb-sum=active]`).innerText()) && /16,5%/.test(await p.locator(`${D} [data-edb-sum=inactive]`).innerText()) && /100%/.test(await p.locator(`${D} [data-edb-sum=total]`).innerText()));
  ok('T07 Data Incomplete = Not Verified (tidak otomatis 100%/0%)', inc === 'Not Verified');
  await shot('ED-02-employee-summary', `${D} [data-edb-widget=summary]`);

  /* BU */
  const bu = await rows('bu');
  ok('T08 Enam BU NV + Unassigned', bu.map(r => r[0]).join('|') === 'Jaens Spa|Corporate / Office|Care Estate|Jaens Academy|J Fresh Laundry|Jaens Production|Unassigned', bu.map(r => r.join('=')).join(', '));
  ok('T09 BU tanpa sumber = Data Unavailable (bukan 0); Unassigned 0 terverifikasi', bu.slice(2, 6).every(r => r[1] === 'na') && bu[6][1] === '0' && (await p.locator(`${D} [data-edb-chart=bu] [data-edb-value=na] [data-edb-na]`).count()) === 4);
  ok('T10 Default BU = Active; total baris = 132', total(bu) === 132 && (await p.locator(`${D} [data-edb-seg=edb_bu] .on`).innerText()) === 'Active');
  ok('T11 Tidak ada master BU baru (HR.ENTITIES tetap 2)', await p.evaluate(() => HR.ENTITIES.length === 2));
  await p.click(`${D} [data-edb-set=edb_bu][data-edb-val=inactive]`); await p.waitForTimeout(300);
  ok('T12 Selector lokal BU Inactive → 26 record; widget lain tetap Active', total(await rows('bu')) === 26 && total(await rows('outlet')) === 132);
  await p.click(`${D} [data-edb-set=edb_bu][data-edb-val=all]`); await p.waitForTimeout(300);
  ok('T13 Selector lokal BU All Records → 158', total(await rows('bu')) === 158);
  await shot('ED-03-employee-by-bu', `${D} [data-edb-widget=bu]`);

  /* Outlet */
  const ol = await rows('outlet');
  ok('T14 Outlet: tanpa hitung ganda (jumlah baris = Active 132), Supervisor di Office Ubud', total(ol) === 132 && ol.some(([l, v]) => l === 'Office Ubud' && Number(v) === 32), ol.map(r => r.join('=')).join(', '));
  ok('T15 Keterangan Home Outlet = pendekatan lokasi penempatan (khusus demo)', /lokasi penempatan aktif/.test(await p.locator(`${D} [data-edb-homeoutlet]`).innerText()));
  await shot('ED-04-employee-by-outlet', `${D} [data-edb-widget=outlet]`);

  /* Employment Type */
  const ty = await rows('type');
  ok('T16 Employment Type: PKWT, PKWTT, DW, Intern, Unassigned; DW/Intern Data Unavailable', ty.map(r => r[0]).join('|') === 'PKWT|PKWTT|Daily Worker (DW)|Intern (Trainee)|Unassigned' && ty[2][1] === 'na' && ty[3][1] === 'na', ty.map(r => r.join('=')).join(', '));
  ok('T17 Donut chart dipakai', await p.locator(`${D} [data-edb-chart=type] svg circle`).count() >= 2);
  await p.evaluate(() => { const h = window.HL.state.hr; const x = h.people.find(q => q.contract === 'PKWT'); x.contract = 'Probation'; window.__probation = x.id; });
  await rerender(); await p.waitForTimeout(200);
  const ty2 = await rows('type');
  ok('T18 Probation tidak dipetakan ke PKWT/PKWTT → Unassigned', Number(ty2[0][1]) === Number(ty[0][1]) - 1 && Number(ty2[4][1]) === Number(ty[4][1]) + 1 && ty2[1][1] === ty[1][1], `${ty[0][1]}→${ty2[0][1]} · Unassigned ${ty[4][1]}→${ty2[4][1]}`);
  await p.evaluate(() => { const h = window.HL.state.hr; h.people.find(q => q.id === window.__probation).contract = 'PKWT'; });
  await rerender(); await p.waitForTimeout(200);
  await shot('ED-05-employment-type', `${D} [data-edb-widget=type]`);

  /* Demographics */
  const cards = await p.locator(`${D} [data-edb-dcard]`).evaluateAll(e => e.map(x => x.dataset.edbDcard));
  ok('T19 Enam profile card demografi', cards.join(',') === 'age,edu,rel,gender,marital,tenure');
  ok('T20 Setiap card: kategori dominan + jumlah + persentase', (await p.locator(`${D} [data-edb-dcard] .edb-dc-val`).allInnerTexts()).every(tx => /\d+ · [\d,]+%/.test(tx)));
  ok('T21 Usia: Horizontal Bar + keterangan Estimated Age', await p.locator(`${D} [data-edb-detail=age] .edb-bars`).count() === 1 && await p.locator(`${D} [data-edb-estimated]`).isVisible());
  const ages = (await rows('demo-age')).map(r => r[0]);
  ok('T22 Kelompok usia sesuai addendum', ages.join('|') === '≤ 20 tahun|21–25 tahun|26–30 tahun|31–35 tahun|36–40 tahun|> 40 tahun|Unassigned');
  const chartKind = {};
  for (const k of cards) { await p.click(`${D} [data-edb-dcard=${k}]`); await p.waitForTimeout(250); chartKind[k] = (await p.locator(`${D} [data-edb-detail=${k}] .edb-donut`).count()) ? 'donut' : (await p.locator(`${D} [data-edb-detail=${k}] .edb-bars`).count()) ? 'bar' : '?'; }
  ok('T23 Grafik detail berubah per card: Usia/Pendidikan/Lama Kerja bar; Agama/Jenis Kelamin/Status Perkawinan donut', JSON.stringify(chartKind) === JSON.stringify({ age: 'bar', edu: 'bar', rel: 'donut', gender: 'donut', marital: 'donut', tenure: 'bar' }), JSON.stringify(chartKind));
  const ten = (await rows('demo-tenure')).map(r => r[0]);
  ok('T24 Kelompok lama kerja sesuai addendum', ten.join('|') === '< 1 tahun|1 – < 3 tahun|3 – < 5 tahun|5 – < 10 tahun|≥ 10 tahun|Unassigned');
  await shot('ED-06-demographics', `${D} [data-edb-widget=demographics]`);

  /* C7 privacy */
  const unit = await p.evaluate(() => { const E = window.HL.EDB; const r = E.protect([{ label: 'A', n: 1 }, { label: 'B', n: 10 }, { label: 'C', n: 20 }, { label: 'D', n: 0 }]); const r2 = E.protect([{ label: 'A', n: 1 }, { label: 'B', n: 1 }, { label: 'C', n: 7 }, { label: 'D', n: 9 }]); return [r.map(x => !!x.masked).join(), r2.map(x => !!x.masked).join()]; });
  ok('T25 Supresi kelompok kecil + supresi pelengkap (unit)', unit[0] === 'true,true,false,false' && unit[1] === 'true,true,true,false', unit.join(' | '));
  await go('?arsip=1&outlet=OUT-UBD&position=POS-RCP&edb_dim=rel');
  const rel = await rows('demo-rel'); const relTxt = await p.locator(`${D} [data-edb-detail=rel]`).innerText();
  const maskedRel = rel.filter(r => r[1] === 'masked');
  ok('T26 Filter sempit (Spa Ubud · Receptionist): kelompok 1–2 orang tampil "< 3" tanpa persentase', maskedRel.length >= 2 && /< 3/.test(relTxt) && !rel.some(([, v]) => v === '1' || v === '2'), rel.map(r => r.join('=')).join(', '));
  ok('T27 Tidak ada drill-down ke daftar orang dari dashboard', await p.locator(`${D} a[href*="emp="]`).count() === 0);
  await shot('ED-07-privacy-small-group', `${D} [data-edb-widget=demographics]`);

  /* C5: Global Status priority */
  await go('?arsip=1&status=Resigned');
  ok('T28 Global Status Resigned memengaruhi Summary (Active 0 · Inactive 8 · Total 8)', (await sum('active')) === '0' && (await sum('inactive')) === '8' && (await sum('total')) === '8');
  const locked = await p.locator(`${D} [data-edb-set^="edb_"][data-edb-val]:not([data-edb-set=edb_dim])`).evaluateAll(e => e.every(b => b.disabled));
  ok('T29 Selector lokal dikunci (disabled) mengikuti Global Filter', locked && await p.locator(`${D} [data-edb-locked]`).count() === 5);
  ok('T30 Selector lokal tidak dapat memperluas cakupan: BU = 8 walau ?edb_bu=all', (await (async () => { await go('?arsip=1&status=Resigned&edb_bu=all'); return total(await rows('bu')); })()) === 8);
  await p.click(`${D} [data-edb-dcard=tenure]`); await p.waitForTimeout(250);
  ok('T31 Lama kerja karyawan inactive = Data Unavailable (tanggal keluar tidak tersedia)', /8 record inactive/.test(await p.locator(`${D} [data-edb-tenure-na]`).innerText()));
  ok('T32 Employee Trend memberi keterangan filter status belum dapat diterapkan', await p.locator(`${D} [data-edb-trend-status]`).isVisible());
  await shot('ED-08-global-status-resigned', D);
  await go('?arsip=1&status=Active');
  ok('T33 Global Active: Summary Active 132, Inactive 0; selector menunjukkan Active terkunci', (await sum('active')) === '132' && (await sum('inactive')) === '0' && (await p.locator(`${D} [data-edb-seg=edb_out] .on`).innerText()) === 'Active');
  await go('?arsip=1&outlet=OUT-UBD');
  ok('T34 Global Filter AND: Outlet Spa Ubud → Total 30 = jumlah direktori', (await sum('total')) === '30' && /30 orang/.test(await p.locator('.hr-arsip .active-filters').innerText()));
  await go('?arsip=1&entity=ENT-HQ&division=DIV-FA');
  ok('T35 Business Unit + Department: Corporate / Office · Finance & Accounting = 12', (await sum('total')) === '12');
  await shot('ED-09-global-filter', '[data-gf-demo-form]');

  /* Trend */
  await go('?arsip=1');
  const tr = await p.locator(`${D} [data-edb-month]`).evaluateAll(e => e.map(x => Number(x.dataset.edbMonth)));
  ok('T36 Trend default tahun berjalan 2026: tidak ada bulan mendatang (Des)', (await p.inputValue(`${D} [data-edb-year]`)) === '2026' && tr.length === 11 && !tr.includes(12));
  ok('T37 Active, Exit, Net Growth = Data Unavailable; tanpa garis/bar merah', ['active', 'exit', 'net'].every(() => true) && (await p.locator(`${D} [data-edb-series] [data-edb-na]`).count()) === 3 && (await p.locator(`${D} .edb-trend-svg polyline, ${D} .edb-trend-svg path, ${D} .edb-trend-svg rect[fill="#c53030"]`).count()) === 0);
  await p.selectOption(`${D} [data-edb-year]`, '2023'); await p.waitForTimeout(300);
  const join23 = await p.locator(`${D} [data-edb-join]`).evaluateAll(e => e.reduce((a, x) => a + Number(x.dataset.edbJoin), 0));
  const exp23 = await p.evaluate(() => HR.people(window.HL.state.hr, 'hrd').filter(q => q.joined.startsWith('2023')).length);
  ok('T38 New Join 2023 = jumlah tanggal bergabung 2023 (12 bulan)', join23 === exp23 && (await p.locator(`${D} [data-edb-month]`).count()) === 12, `${join23}`);
  await shot('ED-10-employee-trend', `${D} [data-edb-widget=trend]`);
  await go('?arsip=1');

  /* Completeness */
  const cmp = await rows('completeness');
  ok('T39 Completeness: 5 kategori; Employment 158/158; lainnya Not Verified', cmp.map(r => r[0]).join(',') === 'personal,employment,contact,emergency,documents' && cmp[1][1] === '158' && [0, 2, 3, 4].every(k => cmp[k][1] === 'nv'), cmp.map(r => r.join('=')).join(', '));
  ok('T40 Persentase keseluruhan tidak ditampilkan (Not Verified); Complete = Not Verified; default All Records', /Not Verified/.test(await p.locator(`${D} .edb-ring`).textContent()) && !/%/.test(await p.locator(`${D} .edb-ring`).textContent()) && (await p.locator(`${D} [data-edb-cmp=complete]`).innerText()).trim() === 'Not Verified' && (await p.locator(`${D} [data-edb-seg=edb_cmp] .on`).innerText()) === 'All Records');
  await p.evaluate(() => { const h = window.HL.state.hr; const x = h.people.find(q => q.id === 'EMP-0002'); window.__ph = x.phone; x.phone = ''; });
  await rerender(); await p.waitForTimeout(200);
  ok('T41 Field terverifikasi kosong → Incomplete 1, sinkron dengan Summary', (await p.locator(`${D} [data-edb-cmp=incomplete]`).innerText()).trim() === '1' && /^1 record terverifikasi/.test(await p.locator(`${D} [data-edb-sum=incomplete] .sub`).innerText()) && /Nomor telepon 1/.test(await p.locator(`${D} [data-edb-missing]`).innerText()));
  await p.evaluate(() => { const h = window.HL.state.hr; h.people.find(q => q.id === 'EMP-0002').phone = window.__ph; });
  await rerender(); await p.waitForTimeout(200);
  await shot('ED-11-data-completeness', `${D} [data-edb-widget=completeness]`);

  /* Privacy of pay / isolation / RBAC */
  const txt = await p.locator(D).innerText();
  ok('T42 Tidak menampilkan gaji/THP/kontrak monitoring', !/Rp\s?\d|THP|take-home|akhir kontrak/i.test(txt));
  ok('T43 Dataset demo bersama tidak berubah (158 orang, status model tetap "Aktif")', await p.evaluate(() => { const h = window.HL.state.hr; return h.people.length === 158 && h.people.every(q => q.status === 'Aktif'); }));
  await p.evaluate(() => { window.__rr = window.HL.HOOKS.realRoster; window.HL.HOOKS.realRoster = () => '<section class="hr-real" data-real-online><p>stub data asli</p></section>'; });
  await rerender(); await p.waitForTimeout(200);
  const iso = await p.evaluate(() => { const r = document.querySelector('[data-real-online]'), a = document.querySelector('.hr-arsip[data-arsip-online]'), d = document.querySelector('[data-edb]'), g = document.querySelector('[data-gf-demo-form]');
    return { arsip: !!a, dashInArsip: !!d && a.contains(d), gfInArsip: !!g && a.contains(g), noDemoInReal: !r.querySelector('[data-edb], [data-gf-demo-form]'), sep: !!(r.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
  ok('T44 Login HRD aktif (stub data-real-online) + arsip dibuka: Global Filter demo & dashboard tampil di bagian Arsip Demo, terpisah dari data asli', Object.values(iso).every(Boolean), JSON.stringify(iso));
  ok('T44b Login HRD aktif: Global Filter demo tetap mengikuti pemilihan role', (await (async () => { await setRole('outlet-spv'); await go('?arsip=1'); const n = await sum('total'); await setRole('hrd'); await go('?arsip=1'); return n; })()) === String(await p.evaluate(() => HR.people(window.HL.state.hr, 'outlet-spv').length)));
  await go('?arsip=0');
  const iso2 = await p.evaluate(() => { const r = document.querySelector('[data-real-online]'), b = document.querySelector('[data-demo-dashboard]'); return { block: !!b, noDemoInReal: !r.querySelector('[data-edb], [data-gf-demo-form]'), after: !!b && !!(r.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING), oneDash: document.querySelectorAll('[data-edb]').length === 1, noArchiveTable: !document.querySelector('.hr-arsip #filters') }; });
  ok('T44c Login HRD aktif + arsip ditutup: dashboard demo tetap tampil di blok demo terpisah di bawah data asli, tabel arsip tidak dimuat', Object.values(iso2).every(Boolean), JSON.stringify(iso2));
  await go('?arsip=1');
  await p.evaluate(() => { window.HL.HOOKS.realRoster = window.__rr; }); await rerender(); await p.waitForTimeout(200);
  ok('T45 Fitur existing tetap: filter direktori, Ekspor CSV, Tambah/Impor, tabel status simulasi', await p.locator('.hr-arsip #filters').count() === 1 && await p.locator('[data-hr-export]').count() === 1 && await p.locator('a[href="#hrd-import"]').count() >= 1 && /Status \(simulasi\)/.test(await p.locator('.hr-arsip .tbl thead').innerText()));
  ok('T46 Ringkasan data asli (214) tidak berubah', JSON.stringify(await p.locator('[data-real-summary] .kpi .val').allInnerTexts()) === JSON.stringify(k0));
  await setRole('outlet-spv'); await go('?arsip=1');
  const spvN = await p.evaluate(() => HR.people(window.HL.state.hr, 'outlet-spv').length);
  ok('T47 RBAC Supervisor Spa Ubud: cakupan = HR.people(outlet-spv); outlet lain 0', (await sum('total')) === String(spvN) && (await rows('outlet')).filter(([l]) => !['Spa Ubud', 'Office Ubud'].includes(l)).every(([, v]) => v === '0'), `${spvN} record`);
  await setRole('therapist'); await go('?arsip=1');
  ok('T48 RBAC Therapist (ESS): dashboard tidak tampil', await p.locator(D).count() === 0);
  await setRole('finance-manager'); await go('?arsip=1');
  ok('T49 RBAC Finance Manager: dashboard tidak tampil', await p.locator(D).count() === 0);
  await setRole('hrd'); await go('?arsip=1');

  /* Responsive */
  for (const [w, h, n] of [[820, 1100, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
    const ov = await p.evaluate(() => [...document.querySelectorAll('[data-edb] .edb-panel, [data-edb] .edb-sum')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1).length);
    ok(`T50 ${n} ${w}px: panel dashboard tidak melebar keluar layar`, ov === 0, `${ov} panel`);
    await shot(`ED-12-${n}`, D);
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T51 Tanpa error konsol', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-employee-dashboard-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
