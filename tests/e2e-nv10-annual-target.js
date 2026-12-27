/* End-to-end UI test NP-HAWK-FINANCE-ANNUAL-TARGET-010 — NV-10 Annual Target Planning: Spa & Essence.
   Unified compact template, dynamic FY dropdown, Net Profit actual/achievement/remaining/margin, data availability,
   edge cases (BL-20..BL-30), approval workflow preserved, RBAC, responsive.
   Usage: node tests/e2e-nv10-annual-target.js [screenshotDir] */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctxB.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()));
  const results = [];
  const ok = (name, cond, info) => {
    results.push({ name, ok: !!cond, info: cond ? '' : info || '' });
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !info ? '' : ' — ' + info));
  };
  const wait = (ms = 150) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const go = async (nv) => { await S((n) => { location.hash = '#/nv/' + n; HAWK.render(); }, nv); await wait(250); };
  const as = async (uid) => { await S((id) => { HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(200); };
  const rerender = async () => { await S(() => HAWK.render()); await wait(200); };
  const shot = async (name, sel = '#view') => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed{visibility:hidden!important}' });
    await (await p.$(sel)).screenshot({ path: path.join(shotDir, name + '.png') });
    await h.evaluate((e) => e.remove());
  };
  const fy = async (y) => { await p.selectOption('#tg-fy', String(y)); await wait(250); };
  /* rows of a BU card as { label: [revenueText, netProfitText] } */
  const card = (bu) => S((bu) => {
    const c = document.querySelector(`.tg-card[data-bu="${bu}"]`);
    if (!c) return null;
    const rows = {};
    c.querySelectorAll('.tg-tbl tbody tr').forEach((tr) => {
      const k = tr.querySelector('th').innerText.trim();
      const tds = [...tr.querySelectorAll('td')];
      rows[k] = tds.map((td) => (td.querySelector('input') ? td.querySelector('input').value : td.innerText.replace(/\s+/g, ' ').trim()));
      rows[k + '#bars'] = tds.map((td) => { const b = td.querySelector('.bar'); return b ? (b.classList.contains('neutral') ? 'neutral' : (b.querySelector('i') || {}).style.width) : null; });
    });
    return { title: c.querySelector('h3').innerText, status: c.querySelector('.card-head .r').innerText.trim(), rows, margin: c.querySelector('.tg-margin').innerText.replace(/\s+/g, ' ').trim(), budget: c.querySelector('.kv dd').innerText.trim(), heads: [...c.querySelectorAll('.tg-tbl thead th')].map((x) => x.innerText.trim()) };
  }, bu);
  const summary = () => S(() => ['tg-s-rev', 'tg-s-np', 'tg-s-mg'].map((c) => [...document.querySelectorAll(`.${c} .tg-sum b`)].map((x) => x.innerText.replace(/\s+/g, ' ').trim())));
  const row = (c, label) => c.rows[Object.keys(c.rows).find((k) => k.startsWith(label) && !k.endsWith('#bars'))];
  const bars = (c) => c.rows['Progress#bars'];

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await S(() => localStorage.clear());
  await p.reload();
  await wait(400);
  await as('U-GAS'); // Meli — General Accounting Supervisor (FINANCE)
  await go(10);

  /* ---------- TC-01, dropdown ---------- */
  const t1 = await p.innerText('#view');
  ok('TC-01: NV-10 tampil tanpa error, judul & batasan scope tetap', /Annual Target Planning: Spa & Essence/.test(await p.innerText('body')) && /di luar/.test(t1) && /Rp125 M/.test(t1));
  const opts = await p.$$eval('#tg-fy option', (o) => o.map((x) => x.textContent));
  ok('Dropdown FY menggantikan tombol tab (tidak ada [data-tab="fy"])', !!(await p.$('select#tg-fy')) && !(await p.$('[data-tab="fy"]')));
  ok('Dropdown: FY2026 (Berjalan), FY2027 (Perencanaan); FY2025 tidak tampil karena tidak ada data', opts.join('|') === 'FY2026 (Berjalan)|FY2027 (Perencanaan)', opts.join('|'));
  ok('Default = tahun berjalan (FY2026)', (await p.inputValue('#tg-fy')) === '2026');
  await shot('01-fy2026');

  /* ---------- TC-02 FY2026 ---------- */
  let spa = await card('BU-SPA'), ess = await card('BU-ESS');
  ok('TC-02: semua kartu FY2026', /FY2026/.test(spa.title) && /FY2026/.test(ess.title) && /FY2026/.test(await p.innerText('#tg-summary h3')));
  ok('TC-36/38: Spa & Essence pakai kolom yang sama: Keterangan | Revenue (Rp) | Net Profit (Rp)', spa.heads.join('|') === 'Keterangan|Revenue (Rp)|Net Profit (Rp)' && ess.heads.join('|') === spa.heads.join('|'));
  const base = (c) => Object.keys(c.rows).filter((k) => !/^— Revenue (Service|Retail)/.test(k)).join('|'); // BUDGET7P-001 T3: rincian Service/Retail hanya untuk Spa
  ok('TC-37: label baris identik Spa vs Essence (di luar rincian Service/Retail Spa)', base(spa) === base(ess) && !!row(spa, '— Revenue Service') && !row(ess, '— Revenue Service'), base(spa));
  ok('Approval Status di atas kartu: Disetujui', /Disetujui/.test(spa.status) && /Disetujui/.test(ess.status));
  ok('Spa Annual Target Rp 18,00 M / Rp 3,60 M', row(spa, 'Annual Target').join('|') === 'Rp 18,00 M|Rp 3,60 M', row(spa, 'Annual Target').join('|'));
  ok('TC-15: Target Growth vs FY2025 = — (target FY2025 tidak ada)', row(spa, 'Target Growth vs FY2025').join('|') === '—|—');
  ok('TC-16/17/39: Spa Realisasi YTD (Jan–Okt) Rp 14,76 M · 82% | Rp 2,80 M · 77,78%', row(spa, 'Realisasi YTD (Jan–Okt)').join('|') === 'Rp 14,76 M · 82%|Rp 2,80 M · 77,78%', row(spa, 'Realisasi YTD').join('|'));
  ok('TC-18/19: Spa Remaining Rp 3,24 M · 18% | Rp 800,0 jt · 22,22%', row(spa, 'Remaining Target').join('|') === 'Rp 3,24 M · 18%|Rp 800,0 jt · 22,22%', row(spa, 'Remaining Target').join('|'));
  ok('TC-40: progress Revenue & Net Profit berdampingan (82% · 77,78%)', bars(spa)[0] === '82%' && Math.abs(parseFloat(bars(spa)[1]) - 77.78) < 0.01, bars(spa).join());
  ok('TC-27/28/29: Spa margin Target 20% · Actual 18,97% (-1,03 pp)', /Target: 20%/.test(spa.margin) && /Actual: 18,97%/.test(spa.margin) && /\(-1,03 pp\)/.test(spa.margin), spa.margin);
  ok('Essence FY2026: 77% · 70%, remaining Rp 1,38 M · 23% | Rp 270,0 jt · 30%, margin 15% / 13,64% (-1,36 pp)', row(ess, 'Realisasi YTD').join('|') === 'Rp 4,62 M · 77%|Rp 630,0 jt · 70%' && row(ess, 'Remaining Target').join('|') === 'Rp 1,38 M · 23%|Rp 270,0 jt · 30%' && /15%/.test(ess.margin) && /13,64%/.test(ess.margin) && /-1,36 pp/.test(ess.margin), row(ess, 'Realisasi YTD').join('|') + ' / ' + ess.margin);
  ok('TC-41: Budget terkait sesuai BU & FY (BGT-2026-SPA / BGT-2026-ESS)', spa.budget === 'BGT-2026-SPA' && ess.budget === 'BGT-2026-ESS', spa.budget + ' ' + ess.budget);
  let sm = await summary();
  ok('TC-31/32: Summary FY2026 Revenue Rp 24,00 M / Rp 19,38 M · 80,75%; NP Rp 4,50 M / Rp 3,43 M · 76,22%', sm[0].join('|') === 'Rp 24,00 M|Rp 19,38 M · 80,75%' && sm[1].join('|') === 'Rp 4,50 M|Rp 3,43 M · 76,22%', JSON.stringify(sm));
  ok('TC-33: Summary margin = total NP ÷ total revenue: 18,75% / 17,70% (-1,05 pp)', sm[2][0] === '18,75%' && sm[2][1] === '17,70% (-1,05 pp)', JSON.stringify(sm[2]));
  ok('TC-47: Summary hanya Target & Actual (tanpa progress/remaining/growth)', !(await p.$('#tg-summary .bar')) && !/Remaining|Growth/.test(await p.innerText('#tg-summary')));
  await p.click('.tg-card[data-bu="BU-SPA"] .kv [data-nav="15"]');
  await wait(300);
  ok('Budget Reference Link tetap membuka NV-15 dengan b=BGT-2026-SPA (perilaku existing)', /#\/nv\/15\?b=BGT-2026-SPA/.test(await S(() => location.hash)) && (await p.inputValue('#rb-filter [data-ch="rbFy"]')) === '2026' && (await p.inputValue('#rb-filter [data-ch="selB"]')) === 'BGT-2026-SPA', await S(() => location.hash));
  await go(10);
  ok('Pilihan FY dipertahankan setelah kembali ke halaman (state halaman)', (await p.inputValue('#tg-fy')) === '2026');

  /* ---------- TC-03 / TC-07 FY2027 ---------- */
  await fy(2027);
  spa = await card('BU-SPA'); ess = await card('BU-ESS');
  ok('TC-03: semua kartu & summary berpindah ke FY2027', /FY2027/.test(spa.title) && /FY2027/.test(ess.title) && /FY2027/.test(await p.innerText('#tg-summary h3')));
  ok('TC-42: status FY2027 tetap Draft', /Draft/.test(spa.status) && /Draft/.test(ess.status));
  ok('TC-14: Growth Spa vs FY2026 13,9% | 19,4%; Essence 20% | 27,8%', row(spa, 'Target Growth vs FY2026').join('|') === '13,9%|19,4%' && row(ess, 'Target Growth vs FY2026').join('|') === '20%|27,8%', row(spa, 'Target Growth').join('|') + ' / ' + row(ess, 'Target Growth').join('|'));
  ok('TC-07/08/09: tahun perencanaan tetap menampilkan baris Realisasi & Remaining dengan —', row(spa, 'Realisasi YTD').join('|') === '—|—' && row(spa, 'Remaining Target').join('|') === '—|—');
  ok('TC-10: progress netral (bukan 0%)', bars(spa).join() === 'neutral,neutral' && bars(ess).join() === 'neutral,neutral');
  ok('Margin FY2027: Target 20,98% · Actual — (tanpa gap fiktif)', /Target: 20,98%/.test(spa.margin) && /Actual: —/.test(spa.margin) && !/pp/.test(spa.margin) && /15,97%/.test(ess.margin), spa.margin);
  sm = await summary();
  ok('TC-35: Summary FY2027 Target Rp 27,70 M / Rp 5,45 M / 19,68%, Actual —', sm[0].join('|') === 'Rp 27,70 M|—' && sm[1].join('|') === 'Rp 5,45 M|—' && sm[2].join('|') === '19,68%|—', JSON.stringify(sm));
  ok('Budget FY2027: BGT-2027-SPA / BGT-2027-ESS', spa.budget === 'BGT-2027-SPA' && ess.budget === 'BGT-2027-ESS');
  await shot('02-fy2027');

  /* ---------- TC-11 actual zero vs missing ---------- */
  await S(() => { const a = HAWK.store.state.targetActuals; a.push({ fy: 2027, bu: 'BU-SPA', period: 'Jan', revenue: 0, netProfit: 0, source: 'TEST' }); HAWK.render(); });
  await wait(250);
  spa = await card('BU-SPA'); ess = await card('BU-ESS');
  ok('TC-11: actual = 0 tampil Rp 0 · 0% dan bar 0% (bukan netral)', /^Rp 0\b.*· 0%$/.test(row(spa, 'Realisasi YTD')[0]) && bars(spa)[0] === '0%' && row(spa, 'Remaining Target')[0] === 'Rp 20,50 M · 100%', row(spa, 'Realisasi YTD').join('|') + ' ' + bars(spa).join());
  ok('TC-25: actual revenue 0 → Actual Margin — (tanpa NaN/Infinity)', /Actual: —/.test(spa.margin) && !/NaN|Infinity/.test(await p.innerText('#view')), spa.margin);
  { const t34 = await p.innerText('#tg-summary');
    ok('TC-34 (BL-30, Aji 2026-12-09): Essence tanpa data → summary Actual tetap tampil dari BU yang ada (Rp 0 Spa) + catatan belum lengkap, Essence tidak dianggap 0', /^Rp 0\b/.test((await summary())[0][1]) && /belum lengkap/.test(t34) && /Essence[^,]*\(belum ada data\)/.test(t34), (await summary())[0][1] + ' | ' + t34.split('\n').pop()); }

  /* ---------- TC-20..24 exceeded, loss ---------- */
  await S(() => { const a = HAWK.store.state.targetActuals.find((x) => x.fy === 2027 && x.bu === 'BU-SPA'); Object.assign(a, { revenue: 24600000000, netProfit: -500000000 }); HAWK.render(); });
  await wait(250);
  spa = await card('BU-SPA');
  ok('TC-21/22: achievement 120% tetap tampil, bar maksimum 100%', /· 120%$/.test(row(spa, 'Realisasi YTD')[0]) && bars(spa)[0] === '100%', row(spa, 'Realisasi YTD')[0] + ' ' + bars(spa)[0]);
  ok('TC-20: target tercapai → Remaining Rp 0 · 0%', /^Rp 0\b.*· 0%$/.test(row(spa, 'Remaining Target')[0]), row(spa, 'Remaining Target')[0]);
  ok('TC-23: net loss tetap tampil negatif', /^-Rp 500,0 jt/.test(row(spa, 'Realisasi YTD')[1]), row(spa, 'Realisasi YTD')[1]);
  ok('TC-24: bar net loss tidak negatif (0%) dan berwarna merah', bars(spa)[1] === '0%' && (await S(() => document.querySelectorAll('.tg-card[data-bu="BU-SPA"] .tg-prog .bar')[1].classList.contains('bad'))));
  ok('BL-09 saat net loss: Remaining = Target − Actual = Rp 4,80 M · 111,63%', row(spa, 'Remaining Target')[1] === 'Rp 4,80 M · 111,63%', row(spa, 'Remaining Target')[1]);

  /* ---------- TC-26 non-positive target (BL-25 policy TO VERIFY → '—') ---------- */
  await S(() => { const t = HAWK.store.state.targets.find((x) => x.id === 'TGT-2027-ESS'); t._p = t.profit; t.profit = 0; HAWK.store.state.targetActuals.push({ fy: 2027, bu: 'BU-ESS', period: 'Jan', revenue: 500000000, netProfit: 10000000, source: 'TEST' }); HAWK.render(); });
  await wait(250);
  ess = await card('BU-ESS');
  ok('TC-26 (BL-25, Aji 2026-12-09): target Net Profit 0 → nominal tetap tampil (Realisasi Rp 10,0 jt, Remaining Rp 0), persen — karena bagi 0, tanpa NaN', /^Rp 10,0 jt · —$/.test(row(ess, 'Realisasi YTD')[1]) && /^Rp 0 · —$/.test(row(ess, 'Remaining Target')[1]) && bars(ess)[1] === 'neutral' && !/NaN|Infinity/.test(await p.innerText('#view')), row(ess, 'Realisasi YTD').join('|') + ' ' + row(ess, 'Remaining Target').join('|'));
  await S(() => { HAWK.store.state.targets.find((x) => x.id === 'TGT-2027-ESS').profit = -100000000; HAWK.store.state.targetActuals.find((x) => x.source === 'TEST' && x.bu === 'BU-ESS').netProfit = -50000000; HAWK.render(); });
  await wait(250);
  ess = await card('BU-ESS');
  ok('TC-26b (BL-25): target Net Profit negatif tetap ditampilkan & dihitung: Achievement 50%, Remaining Rp 0', /^-Rp 50,0 jt · 50%$/.test(row(ess, 'Realisasi YTD')[1]) && /^Rp 0 · /.test(row(ess, 'Remaining Target')[1]) && !/NaN|Infinity/.test(await p.innerText('#view')), row(ess, 'Realisasi YTD').join('|') + ' ' + row(ess, 'Remaining Target').join('|'));
  await S(() => { HAWK.store.state.targets.find((x) => x.id === 'TGT-2027-ESS').profit = 0; HAWK.store.state.targetActuals.find((x) => x.source === 'TEST' && x.bu === 'BU-ESS').netProfit = 10000000; HAWK.render(); });
  await wait(250);
  ok('TC-30: periode Spa & Essence sama (Jan) → summary Actual terisi; total margin dari total', (await summary())[0][1] !== '—');
  await S(() => { HAWK.store.state.targetActuals.find((x) => x.fy === 2027 && x.bu === 'BU-ESS').period = 'Jan–Feb'; HAWK.render(); });
  await wait(250);
  { const t30 = await p.innerText('#tg-summary');
    ok('TC-30 (BL-30, Aji 2026-12-09): periode berbeda antar BU → summary Actual tetap tampil + catatan periode per BU', (await summary())[0][1] !== '—' && /periode berbeda/.test(t30) && /\(Jan\)/.test(t30) && /\(Jan–Feb\)/.test(t30), t30.split('\n').pop()); }
  await S(() => { const s = HAWK.store.state; const t = s.targets.find((x) => x.id === 'TGT-2027-ESS'); t.profit = t._p; delete t._p; s.targetActuals = s.targetActuals.filter((a) => a.source !== 'TEST'); HAWK.render(); });
  await wait(250);
  ok('Data uji dibersihkan: FY2027 kembali tanpa actual', (await summary())[0][1] === '—' && bars(await card('BU-SPA')).join() === 'neutral,neutral');

  /* ---------- TC-05/06 FY transition ---------- */
  const today0 = await S(() => HAWK.U.DEMO_TODAY);
  await S(() => { HAWK.U.DEMO_TODAY = '2027-01-15'; }); await rerender();
  const opts27 = await p.$$eval('#tg-fy option', (o) => o.map((x) => x.textContent));
  ok('TC-05: tahun sistem 2027 → FY2026 (Histori), FY2027 (Berjalan), FY2028 (Perencanaan)', opts27.join('|') === 'FY2026 (Histori)|FY2027 (Berjalan)|FY2028 (Perencanaan)', opts27.join('|'));
  ok('TC-42: pergantian tahun tidak mengubah status (FY2027 tetap Draft)', /Draft/.test((await card('BU-SPA')).status));
  await fy(2026);
  spa = await card('BU-SPA');
  ok('TC-04/44: FY2026 histori tetap utuh (target, realisasi, Disetujui)', /Disetujui/.test(spa.status) && row(spa, 'Realisasi YTD (Jan–Okt)')[0] === 'Rp 14,76 M · 82%' && row(spa, 'Annual Target').join('|') === 'Rp 18,00 M|Rp 3,60 M');
  await fy(2028);
  spa = await card('BU-SPA');
  ok('TC-06: FY2028 tersedia tanpa hardcode, template sama, semua baris "—", progress netral', /FY2028/.test(spa.title) && /Belum ada target/.test(spa.status) && row(spa, 'Annual Target').join('|') === '—|—' && bars(spa).join() === 'neutral,neutral' && Object.keys(spa.rows).length === 10 && (await summary()).every((c) => c.every((x) => x === '—')));
  await shot('03-transition-fy2028');
  await S(() => { HAWK.U.DEMO_TODAY = '2028-03-01'; }); await rerender();
  const opts28 = await p.$$eval('#tg-fy option', (o) => o.map((x) => x.textContent));
  ok('TC-06: tahun sistem 2028 → FY2026/27 Histori, FY2028 Berjalan, FY2029 Perencanaan', opts28.join('|') === 'FY2026 (Histori)|FY2027 (Histori)|FY2028 (Berjalan)|FY2029 (Perencanaan)', opts28.join('|'));
  await S((d) => { HAWK.U.DEMO_TODAY = d; delete HAWK.ui.local[10].fy; }, today0); await rerender();
  ok('Kembali ke tanggal demo: default FY2026 (Berjalan)', (await p.inputValue('#tg-fy')) === '2026');

  /* ---------- TC-43 workflow preserved ---------- */
  await as('U-OWN');
  await go(10);
  await fy(2027);
  ok('Owner: target Draft tetap bisa diedit (input) di baris Annual Target', !!(await p.$('#tg-r-TGT-2027-SPA')) && !!(await p.$('#tg-p-TGT-2027-SPA')));
  await p.fill('#tg-r-TGT-2027-SPA', '21000000000');
  await p.click('[data-a="save"][data-p="TGT-2027-SPA"]');
  await wait(250);
  ok('Simpan target (target.save) tetap berfungsi', (await S(() => HAWK.store.state.targets.find((t) => t.id === 'TGT-2027-SPA').revenue)) === 21000000000);
  ok('Growth ikut target baru: 16,7% vs FY2026', row(await card('BU-SPA'), 'Target Growth')[0] === '16,7%', row(await card('BU-SPA'), 'Target Growth')[0]);
  await p.fill('#tg-p-TGT-2027-SPA', '30000000000');
  await p.click('[data-a="save"][data-p="TGT-2027-SPA"]');
  await wait(250);
  ok('Validasi existing tetap: profit ≥ revenue ditolak', (await S(() => HAWK.store.state.targets.find((t) => t.id === 'TGT-2027-SPA').profit)) === 4300000000);
  await go(10);
  await p.click('[data-a="submit"][data-p="TGT-2027-SPA"]');
  await wait(250);
  ok('Ajukan ke Owner → Diajukan', (await S(() => HAWK.store.state.targets.find((t) => t.id === 'TGT-2027-SPA').status)) === 'SUBMITTED');
  await p.click('[data-a="ok"][data-p="TGT-2027-SPA"]');
  await wait(250);
  ok('TC-43: Owner menyetujui → Disetujui & input terkunci (perubahan hanya lewat revisi)', (await S(() => HAWK.store.state.targets.find((t) => t.id === 'TGT-2027-SPA').status)) === 'APPROVED' && !(await p.$('#tg-r-TGT-2027-SPA')));
  await S(() => localStorage.clear()); await p.reload(); await wait(400);

  /* ---------- old demo state without targetActuals ---------- */
  await S(() => { delete HAWK.store.state.targetActuals; HAWK.setUser('U-GAS', { tour: false }); location.hash = '#/nv/10'; HAWK.render(); });
  await wait(300);
  ok('State demo lama (tanpa field targetActuals) tetap menampilkan realisasi dari seed', row(await card('BU-SPA'), 'Realisasi YTD')[1] === 'Rp 2,80 M · 77,78%');
  await S(() => localStorage.clear()); await p.reload(); await wait(400);

  /* ---------- TC-49 RBAC ---------- */
  for (const uid of ['U-FIN', 'U-OWN', 'U-GAS']) {
    await as(uid); await go(10);
    ok(`TC-49: ${uid} dapat membuka NV-10`, !!(await p.$('#tg-fy')));
  }
  await as('U-PUR'); await go(10);
  ok('TC-49: Purchasing tetap "Akses dibatasi" (RBAC tidak berubah)', /Akses dibatasi/.test(await p.innerText('#view')) && !(await p.$('#tg-fy')));
  await as('U-GAS'); await go(10);
  ok('FINANCE tidak mendapat tombol edit/approve (target.save hanya Owner/BU Manager)', !(await p.$('.tg-card input')) && !(await p.$('[data-a="save"]')));
  ok('Kontrak Developer NV-10 tetap ada', /Kontrak Developer — NV-10/.test(await p.innerText('body')));

  /* ---------- TC-45/46 layout ---------- */
  const side = await S(() => { const a = document.querySelector('.tg-card[data-bu="BU-SPA"]').getBoundingClientRect(), b = document.querySelector('.tg-card[data-bu="BU-ESS"]').getBoundingClientRect(); return Math.abs(a.top - b.top) < 4 && a.right <= b.left; });
  ok('TC-45: desktop — kartu Spa & Essence berdampingan', side);
  for (const [label, w, h] of [['iPad', 820, 1180], ['mobile', 390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await go(10);
    const fit = await S(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('.tg-card, .tg-tbl, #tg-fy, #tg-summary')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= vw + 1; }) && document.documentElement.scrollWidth <= vw + 1; });
    ok(`TC-46: ${label} ${w}px — semua kartu & tabel muat tanpa scroll horizontal`, fit);
    const cut = await S(() => [...document.querySelectorAll('.tg-tbl td, .tg-tbl th')].some((e) => e.scrollWidth > e.clientWidth + 1));
    ok(`TC-46: ${label} — teks nilai tidak terpotong`, !cut);
    if (label === 'mobile') await shot('04-mobile');
  }
  ok('Tidak ada error JavaScript / console selama tes', errs.length === 0, errs.join(' | '));
  await b.close();
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass} lulus, ${results.length - pass} gagal`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
