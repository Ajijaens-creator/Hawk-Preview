/* HAWK Operational · NP-HAWK-OP-DASHBOARD-017 v1.0 · Waste & Accuracy: Diagram 05 STOCK ACCURACY TREND YTD &
   Diagram 06 WASTE TREND YTD BY OUTLET (multi-series line per outlet, pemilih metrik lokal, Latest Month Summary, insight).
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-waste-accuracy-trend.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ (salinan main) untuk regresi Diagram 01–04, scorecard, tabel & dashboard lain.
   Target Accuracy resmi belum ada → A.stockAccuracyTarget diganti di browser uji saja. Fixture Nov–Des 2026 hanya di localStorage
   browser uji. DATA DEMO. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 1e-9) => typeof a === 'number' && Math.abs(a - b) <= e;
const MINUS = '\u2212';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-waste'); await p.waitForTimeout(300); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; }, [f, t, o]); await go(); };
  const trend = () => ev(() => { const m = OPX.analytics.model('waste'); const pick = c => c && c.trend ? { id: c.id, title: c.title, mode: c.trend.mode, unit: c.trend.unit, months: c.trend.months.map(x => x.key), label: c.trend.period.label, target: c.trend.target, conflict: c.trend.conflict, hasData: c.trend.hasData, insight: c.trend.insightText,
    outlets: c.trend.outlets.map(o => ({ id: o.id, label: o.label, color: o.color, values: o.values, first: o.first, latest: o.latest, change: o.change, changeSign: o.changeSign, gaps: o.gaps || null, overall: o.overall || null, bhp: o.bhp || null, retail: o.retail || null, pct: o.pct || null, value: o.value || null, latestGap: o.latestGap === undefined ? null : o.latestGap })) } : null;
    return { n: m.charts.length, ids: m.charts.map(c => c.id), acc: pick(m.charts[4]), waste: pick(m.charts[5]), t0: m.tables[0].rows, t1: m.tables[1].rows }; });
  const card = id => p.$(`#opx-root .an-chart-card[data-chart-id="${id}"]`);
  const html = id => ev(i => (document.querySelector(`#opx-root .an-chart-card[data-chart-id="${i}"]`) || {}).outerHTML || '', id);
  const mode = async (key, m) => { await ev(([k, m]) => document.querySelector(`#opx-root [data-act="waste-trend-mode"][data-trend="${k}"][data-mode="${m}"]`).click(), [key, m]); await p.waitForTimeout(80); };
  const summary = id => ev(i => [...document.querySelectorAll(`#opx-root .an-chart-card[data-chart-id="${i}"] .an-trend-item`)].map(x => ({ o: x.dataset.outlet, v: x.querySelector('strong').textContent.trim(), c: x.querySelector('.an-trend-change').textContent.replace(/\s+/g, ' ').trim(), cls: x.querySelector('.an-trend-change').className.replace('an-trend-change', '').trim(), gap: (x.querySelector('.an-trend-gap') || {}).textContent || '' })), id);
  const shot = async (name, sel) => { if (!SHOTS) return; const el = sel ? await p.$(sel) : null; if (el) await el.screenshot({ path: path.join(SHOTS, name) }); else await p.screenshot({ path: path.join(SHOTS, name), fullPage: true }); };

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setP('2026-01-01', '2026-10-31', 'all');
  await shot('01-dashboard-jan-oct-all.png');

  /* ===== Layout ===== */
  let t = await trend();
  ok('LAY-01 Enam diagram: Diagram 05 & 06 ditambahkan setelah Diagram 04', t.n === 6 && same(t.ids.slice(4), ['accuracy-trend', 'waste-outlet-trend']));
  const heads = await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card')].map(c => [c.querySelector('.an-widget-index').textContent, c.querySelector('h3').textContent]));
  ok('LAY-02 Nomor & judul diagram', same(heads[4], ['DIAGRAM 05', 'STOCK ACCURACY TREND YTD']) && same(heads[5], ['DIAGRAM 06', 'WASTE TREND YTD BY OUTLET']), JSON.stringify(heads.slice(4)));
  const pos = await ev(() => { const r = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().toJSON() : null; }; return { d5: r('#opx-root [data-chart-id="accuracy-trend"]'), d6: r('#opx-root [data-chart-id="waste-outlet-trend"]'), d3: r('#opx-root .an-chart-card:nth-child(3)'), d4: r('#opx-root .an-chart-card:nth-child(4)'), tbl: r('#opx-root .an-detail-table') }; });
  ok('LAY-03 Desktop: Diagram 05 kiri & 06 kanan berdampingan pada baris ketiga', pos.d5 && pos.d6 && Math.abs(pos.d5.top - pos.d6.top) < 2 && pos.d5.left < pos.d6.left && pos.d5.top > pos.d3.top && Math.abs(pos.d5.width - pos.d3.width) < 2);
  ok('LAY-04 Tabel pendukung tetap di bawah keenam diagram', pos.tbl && pos.tbl.top > pos.d5.bottom);
  ok('ACC-01 Default Diagram 05 = Overall', t.acc.mode === 'overall' && await ev(() => document.querySelector('#opx-root [data-trend="acc"][aria-pressed="true"]').dataset.mode) === 'overall');
  ok('WST-01 Default Diagram 06 = Waste Percentage (%)', t.waste.mode === 'pct' && await ev(() => document.querySelector('#opx-root [data-trend="waste"][aria-pressed="true"]').textContent) === 'Waste Percentage (%)');
  ok('Pemilih metrik: Overall/BHP/Retail dan Waste Percentage (%)/Waste Value (Rp)', same(await ev(() => [...document.querySelectorAll('#opx-root [data-act="waste-trend-mode"]')].map(b => b.textContent)), ['Overall', 'BHP', 'Retail', 'Waste Percentage (%)', 'Waste Value (Rp)']));
  ok('ACC-05/WST-04 All Outlet: 4 garis outlet, tanpa garis All Outlet', t.acc.outlets.length === 4 && t.waste.outlets.length === 4 && same(t.acc.outlets.map(o => o.id), ['CTR', 'SHT', 'TRL', 'BSM']) && (await p.$$('#opx-root [data-chart-id="accuracy-trend"] .an-trend-series')).length === 4);
  ok('Warna outlet = pemetaan existing (Ubud Center hijau tua, Shanti emas, Triloka merah, Bisma hijau muda)', same(t.acc.outlets.map(o => o.color), ['#075322', '#e4a250', '#b84442', '#b3c567']) && same(t.waste.outlets.map(o => o.color), ['#075322', '#e4a250', '#b84442', '#b3c567']));
  ok('FLT-02 Jan–Okt: 10 posisi bulan, label YTD', t.acc.months.length === 10 && t.waste.months.length === 10 && /^YTD · Januari–Oktober 2026$/.test(t.acc.label), t.acc.label);
  ok('Marker bulan per outlet = 10 (1 outlet + 1 bulan = 1 titik)', (await p.$$('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-point')).length === 40);

  /* ===== Rekonsiliasi dengan tabel NP-016 ===== */
  const recW = t.t0.every(r => { const o = t.waste.outlets.find(x => x.id === r.outletId), j = t.waste.months.indexOf(r.month); return o && j >= 0 && o.pct[j] === r.totalPct && o.value[j] === r.total; });
  ok('Rekonsiliasi: Waste % & nilai per outlet-bulan = Tracking Waste Table (% Total, Total Waste)', recW && t.t0.length === 40);
  const recA = t.t1.every(r => { const o = t.acc.outlets.find(x => x.id === r.outletId), j = t.acc.months.indexOf(r.month); return o && o.bhp[j] === r.accBhp && o.retail[j] === r.accRetail; });
  ok('Rekonsiliasi: Accuracy BHP/Retail = Accuracy Stock Opname Table', recA && t.t1.length === 40);
  ok('Overall Jan–Okt = BHP (demo tidak punya baris Retail; rumus gabungan)', t.acc.outlets.every(o => same(o.overall, o.bhp)) && t.acc.outlets.every(o => o.retail.every(v => v === null)));
  ok('FLT-13 Nilai bulanan, bukan kumulatif (Okt ≠ Σ Jan–Okt)', t.waste.outlets.every(o => o.value[9] < o.value.reduce((a, b) => a + b, 0)));

  /* ===== Mode ===== */
  const before = { d6: await html('waste-outlet-trend'), d14: await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card')].slice(0, 4).map(c => c.outerHTML)), f: await ev(() => [OPX.ui.analyticsFrom, OPX.ui.analyticsTo, OPX.state.outletId]) };
  await mode('acc', 'bhp'); t = await trend();
  ok('ACC-02 BHP: Accuracy BHP ditampilkan', t.acc.mode === 'bhp' && t.acc.outlets.every(o => same(o.values, o.bhp)));
  await shot('04-d05-bhp.png', '#opx-root [data-chart-id="accuracy-trend"]');
  await mode('acc', 'retail'); t = await trend();
  const retailHtml = await html('accuracy-trend');
  ok('ACC-03 Retail: data Retail tidak ada → empty state, bukan 0%', t.acc.mode === 'retail' && !t.acc.hasData && retailHtml.includes('No verified data available for the selected period.') && !retailHtml.includes('0,00%'));
  await shot('05-d05-retail.png', '#opx-root [data-chart-id="accuracy-trend"]');
  ok('ACC-16 Ganti mode akurasi: Diagram 06, Diagram 01–04 & filter global tidak berubah', (await html('waste-outlet-trend')) === before.d6 && same(await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card')].slice(0, 4).map(c => c.outerHTML)), before.d14) && same(await ev(() => [OPX.ui.analyticsFrom, OPX.ui.analyticsTo, OPX.state.outletId]), before.f));
  await mode('acc', 'overall'); t = await trend();
  ok('ACC-04 Kembali ke Overall', t.acc.mode === 'overall' && t.acc.outlets.every(o => same(o.values, o.overall)));
  ok('Fokus tetap pada tombol mode setelah ganti', await ev(() => document.activeElement && document.activeElement.dataset.mode) === 'overall');
  const d5 = await html('accuracy-trend');
  await mode('waste', 'value'); t = await trend();
  ok('WST-02 Waste Value: nilai gabungan BHP + Retail (Rp)', t.waste.mode === 'value' && t.waste.unit === 'idr' && t.waste.outlets.every(o => same(o.values, o.value)));
  const yAxis = await ev(() => [...document.querySelectorAll('#opx-root [data-chart-id="waste-outlet-trend"] .an-axis-label')].map(x => x.textContent));
  ok('WST-02 Sumbu Y Rupiah ringkas', yAxis.some(x => / rb$| jt$/.test(x)), yAxis.slice(0, 5).join('|'));
  const tipV = await ev(() => document.querySelector('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-point title').textContent);
  ok('WST-16 Tooltip nominal: Rupiah penuh', /Outlet: Ubud Center\nPeriod: Januari 2026\nActual Total Waste Value: Rp\s?\d{3}\.\d{3}$/.test(tipV), JSON.stringify(tipV));
  await shot('08-d06-value.png', '#opx-root [data-chart-id="waste-outlet-trend"]');
  ok('WST-15 Ganti mode waste: Diagram 05 tidak berubah', (await html('accuracy-trend')) === d5);
  ok('WST-18 Tidak ada penurunan nilai: insight tidak mengklaim reduksi', /Tidak ada outlet yang waste-nya turun/.test(t.waste.insight) && !/Penurunan terbesar/.test(t.waste.insight), t.waste.insight);
  ok('Insight nominal mengingatkan Waste % sebagai indikator efisiensi', /gunakan Waste %/.test(t.waste.insight));
  await mode('waste', 'pct'); t = await trend();
  ok('WST-03 Kembali ke Waste Percentage', t.waste.mode === 'pct' && t.waste.outlets.every(o => same(o.values, o.pct)));
  const tipP = await ev(() => document.querySelector('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-point title').textContent);
  ok('Tooltip persentase: Outlet, bulan & tahun, Waste % 2 desimal', /^Outlet: Ubud Center\nPeriod: Januari 2026\nActual Waste Percentage: \d+,\d{2}%$/.test(tipP), JSON.stringify(tipP));
  const tipA = await ev(() => document.querySelector('#opx-root [data-chart-id="accuracy-trend"] .an-trend-point title').textContent);
  ok('Tooltip akurasi: outlet, bulan, mode, actual, GAP N/A (target tidak ada)', /^Outlet: Ubud Center\nPeriod: Januari 2026\nMetric: Overall Accuracy\nActual Accuracy: \d+,\d{2}%\nGAP: N\/A$/.test(tipA), JSON.stringify(tipA));
  ok('ACC-09 Target tidak ada: tanpa garis target, nilai aktual tetap tampil', !(await html('accuracy-trend')).includes('an-trend-target"') && (await p.$$('#opx-root [data-chart-id="accuracy-trend"] .an-trend-point')).length === 40 && /Official Target belum tersedia/.test(t.acc.insight));
  ok('ACC-17 Nilai sama (Okt 75% semua outlet): insight menyebut semua outlet', /tertinggi pada Oktober 2026: Ubud Center, Shanti, Triloka, Bisma \(75,00%\)/.test(t.acc.insight), t.acc.insight);
  const sumA = await summary('accuracy-trend');
  ok('Latest Month Summary akurasi: 4 outlet, nilai Okt, perubahan pp vs Januari 2026', sumA.length === 4 && sumA.every(s => s.v === '75,00%' && /pp$/.test(s.c)) && (await html('accuracy-trend')).includes('vs Januari 2026'));
  ok('Indikator perubahan akurasi: naik hijau ▲, turun merah ▼', sumA.every(s => (s.c.startsWith('▲') && s.cls === 'good') || (s.c.startsWith('▼') && s.cls === 'bad') || (s.c.startsWith('•') && s.cls === 'neutral')), JSON.stringify(sumA));
  const sumW = await summary('waste-outlet-trend');
  ok('Indikator waste %: turun = hijau ▼ (lebih rendah lebih baik)', sumW.every(s => s.c.startsWith('▼') && s.cls === 'good' && new RegExp('^▼ ' + MINUS + '0,\\d{2} pp$').test(s.c)), JSON.stringify(sumW));
  ok('Label data titik terakhir per outlet (4)', (await p.$$('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-label')).length === 4);
  await shot('02-d05-overall.png', '#opx-root [data-chart-id="accuracy-trend"]'); await shot('07-d06-pct.png', '#opx-root [data-chart-id="waste-outlet-trend"]');
  await shot('03-six-diagrams.png', '#opx-root .an-charts');

  /* ===== Detail & insight ===== */
  await ev(() => document.querySelector('#opx-root [data-chart-id="waste-outlet-trend"] .an-chart-head [data-act="analytics-detail"]').click()); await p.waitForTimeout(150);
  const det = await ev(() => { const m = document.querySelector('#modal-root, .modal'); const tb = document.querySelector('[data-trend-detail]'); return { rows: tb ? tb.querySelectorAll('tbody tr').length : 0, head: tb ? [...tb.querySelectorAll('thead th')].map(x => x.textContent) : [], sum: !!document.querySelector('[data-trend-summary]') }; });
  ok('Detail Diagram 06: tabel bulan × outlet + ringkasan', det.rows === 10 && same(det.head, ['Month', 'Ubud Center', 'Shanti', 'Triloka', 'Bisma']) && det.sum, JSON.stringify(det));
  await ev(() => OPX.closeModal && OPX.closeModal());
  await ev(() => document.querySelector('#opx-root [data-chart-id="accuracy-trend"] .an-chart-head [data-act="analytics-detail"]').click()); await p.waitForTimeout(150);
  ok('Detail Diagram 05: kolom Official Target & GAP', same(await ev(() => [...document.querySelectorAll('[data-trend-detail] thead th')].map(x => x.textContent)), ['Month', 'Ubud Center', 'Shanti', 'Triloka', 'Bisma', 'Official Target']) && await ev(() => [...document.querySelectorAll('[data-trend-summary] thead th')].some(x => x.textContent === 'GAP vs Official Target')));
  await ev(() => OPX.closeModal && OPX.closeModal());
  await ev(() => document.querySelector('#opx-root [data-chart-id="accuracy-trend"] [data-act="analytics-insight"]').click()); await p.waitForTimeout(150);
  ok('Baca insight: modal memakai insight data diagram', await ev(() => (document.body.innerText || '').includes('tertinggi pada Oktober 2026')));
  await ev(() => OPX.closeModal && OPX.closeModal());

  /* ===== Periode ===== */
  await setP('2026-01-01', '2026-06-30'); t = await trend();
  ok('FLT-01 Jan–Jun: 6 posisi bulan', t.acc.months.length === 6 && t.waste.months.length === 6 && t.acc.label === 'YTD · Januari–Juni 2026');
  await shot('09-jan-jun.png', '#opx-root .an-charts');
  await setP('2026-01-01', '2026-12-31'); t = await trend();
  ok('FLT-03 Jan–Des: 12 posisi bulan', t.acc.months.length === 12 && t.waste.months.length === 12);
  ok('FLT-10 Nov–Des tanpa data: titik null, latest & perubahan N/A (bukan 0)', t.waste.outlets.every(o => o.values[10] === null && o.values[11] === null && o.latest === null && o.change === null) && (await summary('waste-outlet-trend')).every(s => s.v === 'N/A' && s.c === 'N/A' && s.cls === 'na'));
  ok('ACC-13/WST-14 Bulan kosong tidak digambar (10 titik/outlet)', (await p.$$('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-point')).length === 40);
  ok('Insight: perubahan tidak dihitung bila bulan terakhir kosong', /belum bisa dihitung/.test(t.waste.insight) && /Belum ada data Waste % pada Desember 2026/.test(t.waste.insight), t.waste.insight);
  await setP('2026-03-01', '2026-08-31'); t = await trend();
  ok('FLT-04 Mar–Agu: periode terpilih saja, label "Selected period" (bukan YTD)', same(t.acc.months, ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']) && t.acc.label === 'Selected period · Maret–Agustus 2026');
  ok('Mar–Agu: perbandingan terhadap Maret (bulan pertama terpilih)', (await html('waste-outlet-trend')).includes('vs Maret 2026'));
  await setP('2026-10-01', '2026-10-31'); t = await trend();
  ok('FLT-07 Satu bulan: 1 titik/outlet, perubahan 0, tanpa error', t.acc.months.length === 1 && t.waste.outlets.every(o => o.change === 0 && o.changeSign === 0) && (await p.$$('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-point')).length === 4 && /hanya satu bulan/.test(t.waste.insight) && !/Penurunan terbesar|Kenaikan terbesar/.test(t.waste.insight + t.acc.insight));
  ok('Satu bulan: indikator netral', (await summary('waste-outlet-trend')).every(s => s.cls === 'neutral'));
  await setP('2026-01-15', '2026-10-20'); t = await trend();
  ok('FLT-08 Bulan parsial: hanya catatan dalam rentang (sama dengan tabel NP-016), ditandai Parsial', t.waste.months.length === 10 && t.t0.every(r => { const o = t.waste.outlets.find(x => x.id === r.outletId), j = t.waste.months.indexOf(r.month); return o.pct[j] === r.totalPct; }) && (await html('waste-outlet-trend')).includes('Parsial'));
  await setP('2025-12-01', '2026-02-28'); t = await trend();
  ok('FLT-14 Lintas tahun: urutan Des 2025 → Jan 2026 → Feb 2026', same(t.acc.months, ['2025-12', '2026-01', '2026-02']) && t.acc.label === 'Selected period · Desember 2025–Februari 2026' && t.acc.outlets.every(o => o.values[0] === null));
  ok('FLT-09 Bulan pertama kosong: perubahan N/A', t.waste.outlets.every(o => o.change === null));
  await setP('2026-12-25', '2026-12-31'); t = await trend();
  const emp = [await html('accuracy-trend'), await html('waste-outlet-trend')];
  ok('FLT-11 Tanpa data terverifikasi: empty state kedua diagram', !t.acc.hasData && !t.waste.hasData && emp.every(h => h.includes('No verified data available for the selected period.') && !h.includes('an-trend-point')));
  await shot('13-empty.png', '#opx-root .an-charts');

  /* ===== Outlet & RBAC ===== */
  await setP('2026-01-01', '2026-10-31', 'SHT'); t = await trend();
  ok('ACC-06/WST-05 Outlet tunggal: hanya garis Shanti', t.acc.outlets.length === 1 && t.acc.outlets[0].id === 'SHT' && t.waste.outlets.length === 1 && (await p.$$('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-series')).length === 1);
  await shot('11-single-outlet.png', '#opx-root .an-charts');
  await setP('2026-01-01', '2026-10-31', 'all');
  await as('spv-CTR'); await setP('2026-01-01', '2026-10-31'); t = await trend();
  ok('FLT-12 Supervisor Ubud Center: hanya outlet yang diizinkan', t.acc && t.acc.outlets.length === 1 && t.acc.outlets[0].id === 'CTR' && t.waste.outlets.length === 1);
  await as('mgr-eni'); await setP('2026-01-01', '2026-10-31', 'all');

  /* ===== Fixture Nov–Des 2026 (localStorage browser uji) ===== */
  const pre = await ev(() => OPX.analytics.records('waste', true, { from: '2026-11-01', to: '2026-12-31' }).length + OPX.analytics.records('revenue', true, { from: '2026-11-01', to: '2026-12-31' }).length);
  ok('Prasyarat: data demo Nov–Des kosong', pre === 0, String(pre));
  await ev(() => { const st = OPX.analytics.ensure(); let n = 0; const add = (group, outlet, date, values) => { st.records.push({ id: 'FIX-017-' + (++n), group, outlet, date, status: 'verified', authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: date + 'T10:00:00+08:00', evidence: 'Fixture NP-017', values }); };
    const rev = (o, d, c, a) => add('revenue', o, d, { invoiceRef: 'FX17-' + o + '-' + n, category: c, amount: a, roomType: c === 'Retail' ? 'Retail' : 'Single Room' });
    const w = (o, d, c, q, u) => add('waste', o, d, { kind: 'Waste', category: c, item: 'Fixture ' + c, quantity: q, unitCost: u, systemQty: 0, countedQty: 0, unit: 'pcs', reason: 'Fixture' });
    const so = (o, d, c, rows, match) => { for (let i = 0; i < rows; i++) add('waste', o, d, { kind: 'Stock opname', category: c, item: 'Fixture SO ' + c, quantity: 0, unitCost: 0, systemQty: 10, countedQty: i < match ? 10 : 9, unit: 'pcs', reason: 'Fixture' }); };
    /* Waste. CTR Nov 0,80% (880 rb ÷ 110 jt); Des contoh NP: BHP 1,5 jt + Retail 200 rb = 1,7 jt ÷ 110 jt = 1,5454…% */
    rev('CTR', '2026-11-05', 'Service', 100000000); rev('CTR', '2026-11-05', 'Retail', 10000000); w('CTR', '2026-11-06', 'BHP', 8, 100000); w('CTR', '2026-11-06', 'Retail', 1, 80000);
    rev('CTR', '2026-12-05', 'Service', 100000000); rev('CTR', '2026-12-05', 'Retail', 10000000); w('CTR', '2026-12-06', 'BHP', 1, 1500000); w('CTR', '2026-12-06', 'Retail', 4, 50000);
    /* SHT Nov 1,20% (1,32 jt ÷ 110 jt); Des 0,30% (330 rb ÷ 110 jt) → −0,90 pp; nilai −Rp990.000 */
    rev('SHT', '2026-11-05', 'Service', 100000000); rev('SHT', '2026-11-05', 'Retail', 10000000); w('SHT', '2026-11-06', 'BHP', 12, 100000); w('SHT', '2026-11-06', 'Retail', 1, 120000);
    rev('SHT', '2026-12-05', 'Service', 100000000); rev('SHT', '2026-12-05', 'Retail', 10000000); w('SHT', '2026-12-06', 'BHP', 3, 100000); w('SHT', '2026-12-06', 'Retail', 1, 30000);
    /* TRL Des: revenue 0 → Waste % N/A, nilai 50 rb tetap tampil */
    rev('TRL', '2026-12-05', 'Service', 0); rev('TRL', '2026-12-05', 'Retail', 0); w('TRL', '2026-12-06', 'BHP', 1, 50000);
    /* BSM Nov: waste nol terverifikasi + revenue → 0,00%; Des tanpa catatan */
    rev('BSM', '2026-11-05', 'Service', 50000000); rev('BSM', '2026-11-05', 'Retail', 5000000); w('BSM', '2026-11-06', 'BHP', 0, 45000); w('BSM', '2026-11-06', 'Retail', 0, 75000);
    /* Stock opname. CTR Nov BHP 94/100; Des BHP 99/100 + Retail 45/50 → Overall 144/150 = 96% (bukan rata-rata 94,5%) */
    so('CTR', '2026-11-20', 'BHP', 100, 94); so('CTR', '2026-12-20', 'BHP', 100, 99); so('CTR', '2026-12-20', 'Retail', 50, 45);
    so('SHT', '2026-11-20', 'BHP', 100, 98); so('SHT', '2026-12-20', 'BHP', 100, 95);
    so('TRL', '2026-12-20', 'BHP', 100, 90);
    so('BSM', '2026-11-20', 'BHP', 100, 96); so('BSM', '2026-12-20', 'BHP', 100, 96);
    OPX.save && OPX.save(); OPX.analytics.save && OPX.analytics.save(); });
  await setP('2026-11-01', '2026-12-31'); t = await trend();
  const W = id => t.waste.outlets.find(o => o.id === id), Ac = id => t.acc.outlets.find(o => o.id === id);
  ok('Fixture: periode Nov–Des, label Selected period', same(t.waste.months, ['2026-11', '2026-12']) && t.waste.label === 'Selected period · November–Desember 2026', t.waste.label);
  ok('WST-06 Total Waste Rp1,5 jt + Rp0,2 jt = Rp1,7 jt', W('CTR').value[1] === 1700000);
  ok('WST-07 Waste % = 1,7 jt ÷ 110 jt ≈ 1,55% (presisi penuh)', near(W('CTR').pct[1], 1700000 / 110000000 * 100) && W('CTR').pct[1].toFixed(2) === '1.55');
  ok('WST-10 Waste naik: perubahan positif, indikator merah ▲', near(W('CTR').change, 1700000 / 110000000 * 100 - 0.8, 1e-9) && W('CTR').changeSign === 1);
  ok('WST-08 Perubahan −0,90 pp (Shanti 1,20% → 0,30%)', near(W('SHT').change, -0.9, 1e-9));
  ok('WST-11 Penyebut nol: Waste % N/A, tanpa Infinity/NaN', W('TRL').pct[1] === null && W('TRL').value[1] === 50000);
  ok('WST-13 Waste nol terverifikasi tampil 0,00% (berbeda dari N/A)', W('BSM').pct[0] === 0 && W('BSM').pct[1] === null && W('BSM').change === null);
  const sW = await summary('waste-outlet-trend');
  ok('Ringkasan waste %: Ubud Center ▲ merah, Shanti ▼ hijau −0,90 pp, Triloka N/A, Bisma N/A', sW[0].cls === 'bad' && sW[0].c.startsWith('▲') && sW[1].c === '▼ ' + MINUS + '0,90 pp' && sW[1].cls === 'good' && sW[2].v === 'N/A' && sW[2].c === 'N/A' && sW[3].c === 'N/A', JSON.stringify(sW));
  await mode('waste', 'value'); t = await trend();
  const sV = await summary('waste-outlet-trend');
  ok('WST-09 Perubahan nominal dalam Rupiah (Shanti −Rp990.000)', near(t.waste.outlets[1].change, -990000) && /^▼ −Rp\s?990\.000$/.test(sV[1].c), JSON.stringify(sV[1]));
  ok('Nominal: penyebut nol tetap menampilkan nilai waste Triloka', t.waste.outlets[2].latest === 50000 && /^Rp\s?50\.000$/.test(sV[2].v));
  ok('WST-17 Insight nominal: penurunan terbesar Shanti; naik Ubud Center', /Penurunan terbesar dibanding November 2026: Shanti/.test(t.waste.insight) && /Naik: Ubud Center/.test(t.waste.insight), t.waste.insight);
  await mode('waste', 'pct'); t = await trend();
  ok('Insight waste %: tertinggi Ubud Center, terendah Shanti (Des)', /tertinggi pada Desember 2026: Ubud Center \(1,55%\); terendah Shanti \(0,30%\)/.test(t.waste.insight), t.waste.insight);
  ok('ACC-15 Overall = rumus pada gabungan BHP + Retail (144/150 = 96%), bukan rata-rata', Ac('CTR').overall[1] === 96 && Ac('CTR').bhp[1] === 99 && Ac('CTR').retail[1] === 90);
  await mode('acc', 'bhp'); t = await trend();
  ok('ACC-11 Perubahan akurasi BHP Ubud Center 94% → 99% = +5 pp', Ac('CTR').change === 5 && Ac('CTR').changeSign === 1);
  ok('ACC-12 Akurasi turun (Shanti 98 → 95): −3 pp, indikator turun', Ac('SHT').change === -3 && (await summary('accuracy-trend'))[1].c === '▼ ' + MINUS + '3,00 pp');
  ok('ACC-14 Bulan pembanding kosong (Triloka Nov): perubahan N/A', Ac('TRL').change === null && (await summary('accuracy-trend'))[2].c === 'N/A');
  ok('Akurasi tidak berubah (Bisma 96 → 96): netral', Ac('BSM').change === 0 && (await summary('accuracy-trend'))[3].cls === 'neutral');
  ok('Retail: hanya Ubud Center Des punya data', (await (async () => { await mode('acc', 'retail'); const x = await trend(); return x.acc.hasData && x.acc.outlets[0].values[1] === 90 && x.acc.outlets.slice(1).every(o => o.values.every(v => v === null)); })()));
  await mode('acc', 'bhp');
  /* Target resmi (uji saja): Nov 97, Des 98 → garis mengikuti bulan; GAP = aktual − target */
  await ev(() => { OPX.analytics.__keepTarget = OPX.analytics.stockAccuracyTarget; OPX.analytics.stockAccuracyTarget = (o, m) => m === '2026-12' ? 98 : m === '2026-11' ? 97 : null; });
  await go(); t = await trend();
  ok('ACC-07/08 Target resmi per bulan (Nov 97, Des 98), garis putus-putus', same(t.acc.target, [97, 98]) && (await html('accuracy-trend')).includes('class="an-trend-target"') && (await html('accuracy-trend')).includes('Official Target: 98%'));
  ok('ACC-10 Aktual 99%, target 98% → GAP +1 pp', Ac('CTR').gaps[1] === 1 && (await summary('accuracy-trend'))[0].gap === 'GAP vs target: +1,00 pp');
  ok('GAP ≠ perubahan akurasi (CTR: GAP +1 pp, perubahan +5 pp)', Ac('CTR').gaps[1] !== Ac('CTR').change);
  const tipT = await ev(() => [...document.querySelectorAll('#opx-root [data-chart-id="accuracy-trend"] .an-trend-point')].find(x => x.dataset.outlet === 'Ubud Center' && x.dataset.month === '2026-12').querySelector('title').textContent);
  ok('Tooltip dengan target: Official Target & GAP', tipT === 'Outlet: Ubud Center\nPeriod: Desember 2026\nMetric: BHP Accuracy\nActual Accuracy: 99,00%\nOfficial Target: 98,00%\nGAP: +1,00 pp', JSON.stringify(tipT));
  ok('Insight target: memenuhi Ubud Center; di bawah Shanti, Triloka, Bisma', /Terhadap Official Target Desember 2026: memenuhi Ubud Center; di bawah target Shanti, Triloka, Bisma/.test(t.acc.insight), t.acc.insight);
  await shot('06-d05-target.png', '#opx-root [data-chart-id="accuracy-trend"]');
  await ev(() => { OPX.analytics.stockAccuracyTarget = (o, m) => m === '2026-12' ? (o === 'TRL' ? 95 : 98) : null; });
  await go(); t = await trend();
  ok('Target berbeda antar outlet: tanpa garis bersama bulan itu, ditandai, GAP per outlet tetap', t.acc.target[1] === null && same(t.acc.conflict, ['2026-12']) && (await html('accuracy-trend')).includes('Target berbeda antar outlet') && Ac('TRL').gaps[1] === -5);
  await ev(() => { OPX.analytics.stockAccuracyTarget = OPX.analytics.__keepTarget; });
  await go(); t = await trend();
  ok('Target dikembalikan: N/A', same(t.acc.target, [null, null]));
  await setP('2026-11-01', '2026-12-31', 'SHT'); t = await trend();
  ok('ACC-18 Tidak ada kenaikan: insight tidak mengklaim perbaikan', /Tidak ada outlet yang akurasinya naik/.test(t.acc.insight) && !/Kenaikan terbesar/.test(t.acc.insight), t.acc.insight);
  await setP('2026-01-01', '2026-10-31', 'all');

  /* ===== FLT-05/06/15: perubahan filter cepat ===== */
  await ev(() => { const H = OPX; H.ui.wasteTrendAcc = 'bhp'; H.ui.wasteTrendWaste = 'value'; H.ui.analyticsFrom = '2026-03-01'; H.ui.analyticsTo = '2026-05-31'; H.render(); H.ui.analyticsFrom = '2026-01-01'; H.ui.analyticsTo = '2026-06-30'; H.render(); H.state.outletId = 'TRL'; H.render(); H.state.outletId = 'all'; H.ui.analyticsTo = '2026-04-30'; H.render(); });
  t = await trend();
  const dom = await ev(() => [...document.querySelectorAll('#opx-root [data-chart-id="waste-outlet-trend"] .an-trend-point')].length);
  ok('FLT-05/06/15 Perubahan filter cepat: tampilan sesuai state terakhir (Jan–Apr, 4 outlet)', t.waste.months.length === 4 && t.waste.outlets.length === 4 && dom === 16 && t.acc.mode === 'bhp' && t.waste.mode === 'value');
  await ev(() => { OPX.ui.wasteTrendAcc = 'overall'; OPX.ui.wasteTrendWaste = 'pct'; });

  /* ===== Responsif ===== */
  for (const [wd, name] of [[1024, '14-tablet.png'], [390, '14-mobile.png']]) {
    await p.setViewportSize({ width: wd, height: 900 }); await setP('2026-01-01', '2026-10-31', 'all');
    const r = await ev(() => { const a = document.querySelector('#opx-root [data-chart-id="accuracy-trend"]').getBoundingClientRect(), b = document.querySelector('#opx-root [data-chart-id="waste-outlet-trend"]').getBoundingClientRect(); return { stacked: b.top >= a.bottom - 1, over: document.documentElement.scrollWidth > window.innerWidth + 1 }; });
    ok(`Responsif ${wd}px: tanpa overflow horizontal halaman${wd <= 760 ? ', diagram ditumpuk' : ''}`, !r.over && (wd > 760 || r.stacked), JSON.stringify(r));
    if (SHOTS) { await (await card('accuracy-trend')).screenshot({ path: path.join(SHOTS, name.replace('.png', '-d05.png')) }); await (await card('waste-outlet-trend')).screenshot({ path: path.join(SHOTS, name.replace('.png', '-d06.png')) }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  await setP('2026-01-01', '2026-10-31', 'all');
  if (SHOTS) { const secs = await p.$$('#opx-root .an-detail-table'); if (secs[0]) await secs[0].screenshot({ path: path.join(SHOTS, '15-tracking-waste-table.png') }); if (secs[1]) await secs[1].screenshot({ path: path.join(SHOTS, '16-accuracy-table.png') }); }

  /* ===== Regresi vs main ===== */
  if (MAIN) {
    const snapshot = async url => {
      const q = await browser.newPage({ viewport: { width: 1440, height: 950 } }); await q.goto(url + 'portal.html#op-dashboard'); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(400);
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR', 'hosp-jro-okta']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; for (const [f, t] of [['2026-10-01', '2026-10-31'], ['2026-01-01', '2026-10-31']]) { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t;
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); if (d.id === 'grooming') { m.table = null; m.cards = null; /* NP-022: scorecard D13 diuji di op-shift-scorecards */ m.charts = m.charts.filter(c => c.id !== 'grooming-contribution' && !c.dualDonut && c.id !== 'grooming-outlet' && !c.outletExec && c.id !== 'grooming-trend' && !c.shiftTrend) /* NP-020/021 */; /* NP-019 */ } /* NP-018: tabel D13 diuji di op-shift-checklist-summary */ if (d.id === 'waste') m.charts = m.charts.slice(0, 4); o[acc + '/' + f + '/' + d.id] = m; }); } } return JSON.stringify(o); });
      await q.evaluate(() => { OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } }); OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-01-01'; OPX.ui.analyticsTo = '2026-10-31'; });
      await q.goto(url + 'portal.html#op-analytics-waste'); await q.waitForTimeout(400);
      const dom = await q.evaluate(() => ({ kpi: (document.querySelector('#opx-root .an-kpis') || {}).innerText || '', charts: [...document.querySelectorAll('#opx-root .an-chart-card')].slice(0, 4).map(c => c.outerHTML), tables: [...document.querySelectorAll('#opx-root .an-detail-table')].map(c => c.outerHTML), foot: (document.querySelector('#opx-root .an-report-footer') || {}).outerHTML || '' }));
      await q.close(); return { models: JSON.parse(r), dom }; };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b.models).filter(k => !same(a.models[k], b.models[k]));
    ok('Regresi vs main: scorecard, Diagram 01–04, tabel NP-016 & seluruh dashboard lain identik (3 akun, 2 periode)', diff.length === 0, diff.join(','));
    ok('Regresi vs main: tampilan scorecard, Diagram 01–04, kedua tabel & footer identik', same(a.dom.kpi, b.dom.kpi) && same(a.dom.charts, b.dom.charts) && same(a.dom.tables, b.dom.tables) && same(a.dom.foot, b.dom.foot));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  ok('Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-waste-accuracy-trend-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
