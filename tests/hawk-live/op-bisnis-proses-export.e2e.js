/* HAWK Operational · NP-HAWK-OP-BISNIS-PROSES-003 Export Excel & PDF Dashboard Bisnis Proses (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-bisnis-proses-export.e2e.js
   Opsional: OUT=<folder> menyimpan file hasil Export (6 kombinasi) + PDF; SHOTS=<folder> menyimpan screenshot bukti.
   Keputusan D1–D8 disetujui Aji 11 Des 2026 15:45 WITA. Dataset rekonsiliasi BP-OP-001..003 hanya di localStorage browser test
   (catatan process lain dikeluarkan dari storage test), bukan data operasional dan tidak ada di kode aplikasi. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const OUT = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'bpx-'));
const SHOTS = process.env.SHOTS;
fs.mkdirSync(OUT, { recursive: true }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const validate = files => JSON.parse(execFileSync('python3', ['-I', path.join(__dirname, 'op-bisnis-proses-export-validate.py'), ...files]).toString());
const OWNERS = ['Receptionist', 'Reservasi', 'Spa Therapist', 'Spa Attendant', 'SPV'];
const SCOPES = { dashboard: ['Dashboard Summary', 'Document Contribution', 'Process Owner'], documents: ['Daftar Dokumen'], both: ['Dashboard Summary', 'Document Contribution', 'Process Owner', 'Daftar Dokumen'] };
const COLS = ['No.', 'Document ID', 'Judul Bisnis Proses', 'Divisi', 'Tanggal Pengesahan', 'Tahun Pembuatan', 'Versi', 'Pemilik Proses', 'Status Dokumen', 'Status Verifikasi'];
const vals = (sheet, r) => sheet.rows[r - 1].map(c => c.v);
const findRow = (sheet, first) => sheet.rows.findIndex(r => r[0] && r[0].v === first) + 1;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(String(e)));
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => { OPX.actions['account-select']({ dataset: { id: i } }); }, id);
  const openDash = async () => { await ev(() => { OPX.closeModal(); OPX.ui.analyticsTab = 'dashboard'; }); await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-process'); await p.waitForTimeout(350); };
  const shot = async (name, sel) => { if (!SHOTS) return; if (sel) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, name) }); else await p.screenshot({ path: path.join(SHOTS, name) }); };
  const choose = async (format, scope) => { await p.check(`input[name="bpx-format"][value="${format}"]`); await p.check(`input[name="bpx-scope"][value="${scope}"]`); };
  const exportXlsx = async (scope, tag) => {
    await p.click('.an-export-btn'); await choose('xlsx', scope);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.click('#bpx-run')]);
    const file = path.join(OUT, `${tag}-${dl.suggestedFilename()}`); await dl.saveAs(file);
    await p.waitForSelector('.bpx-status.is-success'); await ev(() => OPX.closeModal()); return { file, name: dl.suggestedFilename() };
  };
  /* PDF: tombol membuka dialog cetak (window.print distub agar terhitung); file PDF untuk validasi dibuat dari tampilan cetak yang sama */
  const exportPdf = async (scope, tag) => {
    await ev(() => { window.__prints = 0; window.print = () => { window.__prints++; window.__printTitle = document.title; window.__printHtml = document.getElementById('bp-print')?.innerHTML || ''; }; });
    await p.click('.an-export-btn'); await choose('pdf', scope); await p.click('#bpx-run');
    await p.waitForSelector('.bpx-status.is-success');
    const info = await ev(() => ({ prints: window.__prints, title: window.__printTitle, status: document.getElementById('bpx-status').innerText }));
    await ev(s => { OPX.closeModal(); const d = OPX.bpExport.build(); OPX.bpExport.renderPrint(d, s); document.body.classList.add('bp-printing'); }, scope);
    await p.emulateMedia({ media: 'print' });
    const file = path.join(OUT, `${tag}-${info.title}.pdf`);
    await p.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
    await p.emulateMedia({ media: 'screen' }); await ev(() => document.body.classList.remove('bp-printing'));
    const text = execFileSync('pdftotext', ['-layout', file, '-']).toString();
    const pages = Number((/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [file]).toString()) || [])[1] || 0);
    return { file, info, text, pages };
  };

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await ev(() => { OPX.state.outletId = 'all'; }); await openDash();

  /* ── A. UI ── */
  const ui = await ev(() => { const bar = document.querySelector('.an-toolbar > div'); const btns = [...bar.querySelectorAll('button')].map(x => x.textContent.trim()); const r = [...bar.querySelectorAll('button')].map(x => x.getBoundingClientRect()); return { btns, sameRow: r.every(x => Math.abs(x.top - r[0].top) < 2), order: r.map(x => Math.round(x.left)) }; });
  ok('UI-01 tombol Export tampil untuk Manager', ui.btns[0] === 'Export', ui.btns.join(' | '));
  ok('UI-02 urutan [Export] [Standar] [+ Input data tim], satu baris', ui.btns[1] === 'Standar' && /Input data tim/i.test(ui.btns[2]) && ui.sameRow && ui.order[0] < ui.order[1] && ui.order[1] < ui.order[2], ui.order.join(','));
  await shot('AFTER-01-dashboard-export-button.png'); await shot('AFTER-01b-toolbar.png', '.an-toolbar');
  const others = await ev(() => { const A = OPX.analytics, res = []; for (const d of A.definitions) { if (d.id === 'process') continue; OPX.ui.analyticsId = d.id; OPX.render(); if (document.querySelector('.an-export-btn')) res.push(d.id); } OPX.ui.analyticsId = 'process'; OPX.render(); return res; });
  ok('UI-02b tidak ada tombol Export di dashboard Operational lain', others.length === 0, others.join(','));
  await p.click('.an-export-btn');
  const modal = await ev(() => ({ title: document.getElementById('modal-title')?.textContent, info: document.querySelector('.bpx-info')?.innerText || '', fmt: document.querySelector('input[name="bpx-format"]:checked')?.value, scope: document.querySelector('input[name="bpx-scope"]:checked')?.value, file: document.getElementById('bpx-filename')?.textContent, run: document.getElementById('bpx-run')?.innerText.trim(), scopes: [...document.querySelectorAll('input[name="bpx-scope"]')].map(x => x.parentElement.innerText.trim()), formats: [...document.querySelectorAll('input[name="bpx-format"]')].map(x => x.parentElement.innerText.trim()), batal: !!document.querySelector('.modal-foot [data-act="close-modal"]'), x: !!document.querySelector('.modal-head [data-act="close-modal"]') }));
  ok('UI-03 modal "Export Bisnis Proses" terbuka', modal.title === 'Export Bisnis Proses');
  ok('UI-03b info periode, lingkup, Divisi Operasional, hanya terverifikasi', /Oktober 2026/.test(modal.info) && /Semua outlet/.test(modal.info) && /Divisi Operasional/.test(modal.info) && /Hanya data terverifikasi/.test(modal.info), modal.info.replace(/\n/g, ' / '));
  ok('UI-04 default Excel + Dashboard & Daftar Dokumen', modal.fmt === 'xlsx' && modal.scope === 'both' && modal.run === 'Export Excel', `${modal.fmt}/${modal.scope}/${modal.run}`);
  ok('UI-04b opsi: 2 format, 3 cakupan; tanpa CSV/JSON', modal.formats.join('|') === 'Excel (.xlsx)|PDF (.pdf)' && modal.scopes.join('|') === 'Dashboard|Daftar Dokumen Bisnis Proses|Dashboard & Daftar Dokumen');
  ok('UI-04c nama file otomatis bulan penuh', modal.file === 'Bisnis_Proses_Oktober_2026.xlsx', modal.file);
  await shot('AFTER-02-modal-export-default-excel.png', '.modal');
  await p.check('input[name="bpx-format"][value="pdf"]');
  const pdfSel = await ev(() => ({ file: document.getElementById('bpx-filename').textContent, run: document.getElementById('bpx-run').innerText.trim(), hint: !document.getElementById('bpx-pdf-hint').hidden }));
  ok('UI-05 pilih PDF → nama file & tombol berubah', pdfSel.file === 'Bisnis_Proses_Oktober_2026.pdf' && pdfSel.run === 'Export PDF' && pdfSel.hint, JSON.stringify(pdfSel));
  await shot('AFTER-03-modal-format-pdf.png', '.modal');
  await p.check('input[name="bpx-scope"][value="documents"]');
  ok('UI-06 cakupan dapat diganti (satu pilihan)', await ev(() => document.querySelectorAll('input[name="bpx-scope"]:checked').length === 1 && document.querySelector('input[name="bpx-scope"]:checked').value === 'documents'));
  await shot('AFTER-04-modal-cakupan.png', '.modal');
  await p.click('.modal-foot [data-act="close-modal"]');
  ok('UI-07 Batal menutup modal tanpa Export', await ev(() => !document.querySelector('.modal')));
  await p.click('.an-export-btn'); await p.click('.modal-head [data-act="close-modal"]');
  ok('UI-08 ikon tutup menutup modal', await ev(() => !document.querySelector('.modal')));

  /* ── B. Seed demo (24 dokumen, > 1 halaman tabel) ── */
  const base = await ev(() => { const m = OPX.analytics.model('process'); return { cards: m.cards.map(c => [c.key, c.value]), rows: m.table.rows.length, d01: m.charts[0], d02: m.charts[1].contribution }; });
  const seed = await exportXlsx('both', 'seed');
  const [sv] = validate([seed.file]);
  ok('DATA-10 semua dokumen eligible diekspor, bukan hanya halaman tabel (24 > 8)', sv.data['Daftar Dokumen'].rows.filter(r => typeof r[0].v === 'number').length === 24 && base.rows === 24);
  ok('DATA-13 dokumen lama: Pemilik Proses "(data lama)" (D4), Divisi Operasional (D6)', sv.data['Daftar Dokumen'].rows.filter(r => typeof r[0].v === 'number').every(r => /\(data lama\)$/.test(r[7].v) && r[3].v === 'Operasional'));
  ok('DATA-14 Processed: Tanggal Pengesahan "—" (D5); Approved: tanggal Excel', sv.data['Daftar Dokumen'].rows.filter(r => typeof r[0].v === 'number').every(r => r[8].v === 'Processed' ? r[4].v === '—' : /^\d{4}-\d{2}-\d{2}$/.test(r[4].v) && r[4].fmt === 'dd/mm/yyyy'));
  ok('REG-00 dashboard tidak berubah oleh Export', JSON.stringify(base) === JSON.stringify(await ev(() => { const m = OPX.analytics.model('process'); return { cards: m.cards.map(c => [c.key, c.value]), rows: m.table.rows.length, d01: m.charts[0], d02: m.charts[1].contribution }; })));

  /* ── C. Akses (D1) ── */
  const access = await ev(() => Object.fromEntries(OPX.accounts.map(a => { OPX.actions['account-select']({ dataset: { id: a.id } }); const A = OPX.analytics; let thrown = false; try { OPX.bpExport.build(); } catch (e) { thrown = e.message === 'forbidden'; } return [a.id, { view: A.canViewDashboard('process'), exp: OPX.bpExport.canExport(), thrown }]; })));
  const accVals = Object.values(access);
  ok('SEC-01 Export = izin lihat dashboard (D1), tidak ada role baru', accVals.every(a => a.view === a.exp), Object.entries(access).filter(([, a]) => a.exp).length + ' akun boleh Export');
  ok('SEC-02 akun tanpa izin: build() ditolak (bukan hanya tombol disembunyikan)', accVals.every(a => a.exp || a.thrown));
  await as('reception-CTR'); await ev(() => { OPX.ui.analyticsId = 'process'; OPX.render(); });
  ok('SEC-03 staf tidak melihat tombol Export', await ev(() => !document.querySelector('.an-export-btn')));
  await ev(() => OPX.actions['bp-export-open']()); ok('SEC-04 aksi langsung bp-export-open ditolak untuk staf', await ev(() => !document.querySelector('.modal')));
  await ev(() => { OPX.actions['bp-export-run'](); }); await p.waitForTimeout(150);
  await as('mgr-eni'); await openDash();

  /* ── D. Dataset rekonsiliasi terisolasi (09.4) + kasus verifikasi ── */
  const fx = await ev(() => {
    const A = OPX.analytics, act = id => OPX.actions['account-select']({ dataset: { id } }), st = A.ensure();
    st.records = st.records.filter(r => r.group !== 'process');
    const add = (ref, owners, state, date = '2026-10-20', version = '1.0', title) => { act('spv-CTR'); return A.addRecord({ group: 'process', outlet: '', division: 'operasional', date, values: { documentRef: ref, title: title || 'Fixture ' + ref, createdYear: 2025, version, processOwners: owners, state, note: '' }, evidence: 'Fixture test ' + ref, status: 'submitted' }); };
    const verify = recs => { act('spv-SHT'); recs.forEach(r => A.reviewRecord(r.id, 'verified')); };
    const v1 = add('BP-OP-001', ['receptionist', 'reservasi', 'spv'], 'Processed', '2026-10-05', 'v1.0', 'Manajemen Reservasi');
    const v2 = add('BP-OP-001', ['receptionist', 'reservasi', 'spv', 'spv'], 'Approved', '2026-10-12', 'v1.1', 'Manajemen Reservasi');
    const d2 = add('BP-OP-002', ['spa-therapist'], 'Approved', '2026-10-15', 'v2.0', '=HYPERLINK("http://x","Penanganan Tamu")');
    const d3 = add('BP-OP-003', ['spa-attendant', 'spv'], 'Processed', '2026-10-18', '1.0', 'Persiapan Ruang Treatment dan Linen untuk Tamu VIP dengan Kebutuhan Khusus serta Pengecekan Akhir');
    verify([v1, v2, d2, d3]);
    add('BP-UNV-001', ['receptionist'], 'Approved', '2026-10-21');           /* DATA-03 Approved belum terverifikasi */
    add('BP-UNV-002', ['spv'], 'Processed', '2026-10-22');                    /* DATA-04 Processed belum terverifikasi */
    const out = add('BP-OUT-001', ['spv'], 'Approved', '2026-09-20'); verify([out]); /* DATA-06 di luar periode */
    act('mgr-eni'); OPX.state.outletId = 'all'; OPX.save();
    return st.records.filter(r => r.group === 'process').map(r => [r.values.documentRef, r.status, r.date]);
  });
  ok('FX-00 fixture: 4 terverifikasi (3 dokumen unik, 1 revisi), 2 menunggu verifikasi, 1 di luar periode', fx.length === 7 && fx.filter(r => r[1] === 'verified').length === 5, JSON.stringify(fx));
  await openDash();
  const dom = await ev(() => Object.fromEntries(['bp-total', 'approved', 'processed'].map(k => [k, document.querySelector(`.an-kpi[data-widget="${k}"] .an-kpi-main strong`)?.textContent.trim()])));
  const d = await ev(() => OPX.bpExport.build());
  ok('REC-01 dashboard: Total BP 2 · Approved 66,7% · Processed 1', dom['bp-total'] === '2' && /^66,7/.test(dom.approved) && dom.processed === '1', JSON.stringify(dom));
  ok('REC-02 dataset export: 3 dokumen unik terverifikasi, kartu sama', d.verified === 3 && d.kpis[0].value === 2 && Math.abs(d.kpis[1].value - 66.67) < 0.01 && d.kpis[2].value === 1, JSON.stringify(d.kpis.map(k => k.value)));
  ok('REC-03 kontribusi 4/2/6, Pemilik Proses 1/1/1/0/1 · 0/0/0/1/1', d.d02.approvedTotal === 4 && d.d02.processedTotal === 2 && d.d02.total === 6 && d.d02.approved.join() === '1,1,1,0,1' && d.d02.processed.join() === '0,0,0,1,1');
  ok('DATA-01..07 hanya terverifikasi, dalam periode', d.docs.map(x => x.id).sort().join() === 'BP-OP-001,BP-OP-002,BP-OP-003');
  ok('DATA-08/09 owner lengkap dalam satu sel, duplikat SPV tidak berulang', d.docs.find(x => x.id === 'BP-OP-001').owners === 'Receptionist, Reservasi, SPV');
  ok('DATA-12 versi: v1.1 menggantikan v1.0 (aturan latest existing)', d.docs.find(x => x.id === 'BP-OP-001').version === 'v1.1' && d.docs.filter(x => x.id === 'BP-OP-001').length === 1);

  /* ── E. 6 kombinasi format × cakupan ── */
  const files = {};
  for (const s of ['dashboard', 'documents', 'both']) files['xlsx-' + s] = await exportXlsx(s, 'EX-' + s);
  const X = Object.fromEntries(validate(Object.values(files).map(f => f.file)).map((v, i) => [Object.keys(files)[i], v]));
  [['EX-01', 'dashboard'], ['EX-02', 'documents'], ['EX-03', 'both']].forEach(([t, s]) => {
    const v = X['xlsx-' + s];
    ok(`${t} Excel ${s}: sheet ${SCOPES[s].join(', ')}`, v.zip_ok && JSON.stringify(v.sheets) === JSON.stringify(SCOPES[s]) && files['xlsx-' + s].name === 'Bisnis_Proses_Oktober_2026.xlsx', v.sheets.join(','));
  });
  const W = X['xlsx-both'], S1 = W.data['Dashboard Summary'], S2 = W.data['Document Contribution'], S3 = W.data['Process Owner'], S4 = W.data['Daftar Dokumen'];
  const r1 = n => vals(S1, findRow(S1, n));
  ok('XL-01 Summary: Total BP 2, Approved Rate 0,6667 (0.0%), Processed 1, Terverifikasi 3', r1('Total Bisnis Proses')[1] === 2 && Math.abs(r1('Approved Rate')[1] - 0.6667) < 1e-4 && S1.rows[findRow(S1, 'Approved Rate') - 1][1].fmt === '0.0%' && r1('Processed')[1] === 1 && r1('Total Dokumen Terverifikasi')[1] === 3);
  ok('XL-02 Summary: standar belum ditetapkan (tidak dikarang), metadata periode/lingkup/sumber', r1('Total Bisnis Proses')[2] === 'Belum ditetapkan' && /Oktober 2026/.test(r1('Periode laporan')[1]) && /Semua outlet/.test(r1('Lingkup data')[1]) && r1('Sumber')[1] === 'Input Data Tim — Terverifikasi' && r1('Divisi')[1] === 'Operasional');
  ok('XL-03 tanpa Total Tata Kelola', !JSON.stringify(W.data).includes('Total Tata Kelola"') && !/Tata Kelola[^ ]/.test(S1.rows.map(r => r[0].v).join('|')));
  const h2 = findRow(S2, 'Kategori (Judul Bisnis Proses)'), cat2 = S2.rows.slice(h2, h2 + d.d01.categories.length).map(r => [r[0].v, r[1].v, Math.round(r[2].v * 1000) / 1000]);
  ok('XL-04 Document Contribution = Diagram 01 (kategori, jumlah, %)', JSON.stringify(cat2.map(r => r[0])) === JSON.stringify(d.d01.categories) && cat2.every((r, i) => r[1] === d.d01.values[i]) && vals(S2, findRow(S2, 'Total Dokumen'))[1] === 3, JSON.stringify(cat2));
  const h3 = findRow(S3, 'Pemilik Proses'), own = S3.rows.slice(h3, h3 + 5).map(r => r.map(c => c.v).slice(0, 4));
  ok('XL-05 Process Owner tabel 5 bagian + total 4/2/6', JSON.stringify(own) === JSON.stringify([['Receptionist', 1, 0, 1], ['Reservasi', 1, 0, 1], ['Spa Therapist', 1, 0, 1], ['Spa Attendant', 0, 1, 1], ['SPV', 1, 1, 2]]) && JSON.stringify(vals(S3, findRow(S3, 'Total Kontribusi')).slice(0, 4)) === JSON.stringify(['Total Kontribusi', 4, 2, 6]), JSON.stringify(own));
  ok('XL-06 keterangan multi-select tercantum', S3.rows.some(r => r[0] && r[0].v === 'Satu dokumen dapat memberikan kontribusi kepada beberapa Pemilik Proses.'));
  ok('XL-07 chart: donut (Sheet 02) + bar (Sheet 03), warna Approved hijau #065B2B / Processed oranye #DFA24D', JSON.stringify(W.chart_types) === '["doughnut","bar"]' && W.chart_colors[1].includes('065B2B') && W.chart_colors[1].includes('DFA24D'), JSON.stringify(W.chart_types));
  const h4 = findRow(S4, 'No.'), docRows = S4.rows.slice(h4).filter(r => typeof r[0].v === 'number');
  ok('XL-08 Daftar Dokumen: 10 kolom sesuai NP', JSON.stringify(vals(S4, h4)) === JSON.stringify(COLS));
  ok('XL-09 3 baris dokumen (tidak dipecah per Pemilik Proses)', docRows.length === 3);
  const row1 = docRows.find(r => r[1].v === 'BP-OP-001');
  ok('XL-10 BP-OP-001: Receptionist, Reservasi, SPV · Approved · Terverifikasi · v1.1 · 12/10/2026', row1 && row1[7].v === 'Receptionist, Reservasi, SPV' && row1[8].v === 'Approved' && row1[9].v === 'Terverifikasi' && row1[6].v === 'v1.1' && row1[4].v === '2026-10-12' && row1[5].v === 2025, JSON.stringify(row1 && row1.map(c => c.v)));
  const inj = docRows.find(r => r[1].v === 'BP-OP-002');
  ok('XL-11 formula injection: judul "=HYPERLINK(…)" tetap teks utuh (quotePrefix), bukan formula', inj && inj[2].v === '=HYPERLINK("http://x","Penanganan Tamu")' && inj[2].qp, JSON.stringify(inj && inj[2]));
  ok('XL-12 teks panjang wrap, autofilter header, freeze header, lebar kolom', S4.filter === `A${h4}:J${h4 + 3}` && S4.freeze === `A${h4 + 1}` && docRows.every(r => r[2].wrap && r[7].wrap) && Number(S4.widths.C) >= 30, `${S4.filter} ${S4.freeze}`);
  ok('XL-13 Processed BP-OP-003: Tanggal Pengesahan "—"', docRows.find(r => r[1].v === 'BP-OP-003')[4].v === '—');
  /* LibreOffice membuka workbook (tanpa repair) dan merender chart → PDF bukti */
  let lo = false; try { execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', OUT, files['xlsx-both'].file], { timeout: 90000, stdio: 'pipe' }); lo = fs.existsSync(files['xlsx-both'].file.replace(/\.xlsx$/, '.pdf')); } catch (e) { lo = false; }
  ok('XL-14 workbook terbuka di LibreOffice (konversi sukses)', lo);

  const P = {};
  for (const s of ['dashboard', 'documents', 'both']) P[s] = await exportPdf(s, 'PDF-' + s);
  ok('PDF-00 tombol Export PDF membuka dialog cetak sekali, nama file disarankan', ['dashboard', 'documents', 'both'].every(s => P[s].info.prints === 1 && P[s].info.title === 'Bisnis_Proses_Oktober_2026' && /Laporan berhasil dibuat/.test(P[s].info.status)));
  const has = (t, ...xs) => xs.every(x => t.includes(x));
  ok('PDF-01 Dashboard: header, KPI, Diagram 01 & 02, tanpa daftar dokumen', has(P.dashboard.text, 'JAENS SPA', 'OPERATIONAL DEPARTMENT', 'BUSINESS PROCESS REPORT', 'Total Bisnis Proses', 'Approved Rate', 'Processed', 'Document Contribution', 'by Process Owner', 'Satu dokumen dapat memberikan kontribusi', 'Input Data Tim — Terverifikasi') && !P.dashboard.text.includes('DAFTAR DOKUMEN BISNIS PROSES'));
  ok('PDF-02 Daftar Dokumen saja: 3 blok dokumen, tanpa KPI', has(P.documents.text, 'DAFTAR DOKUMEN BISNIS PROSES', 'BP-OP-001', 'BP-OP-002', 'BP-OP-003', 'Receptionist, Reservasi, SPV', 'Terverifikasi') && !P.documents.text.includes('Total Bisnis Proses') && (P.documents.text.match(/Status Verifikasi/gi) || []).length === 3);
  ok('PDF-03 Dashboard lalu Daftar Dokumen', P.both.text.indexOf('Total Bisnis Proses') < P.both.text.indexOf('DAFTAR DOKUMEN BISNIS PROSES') && P.both.pages >= 2, P.both.pages + ' halaman');
  ok('PDF-04 footer HAWK ERP — Operational SPA + nomor halaman', has(P.both.text, 'HAWK ERP — Operational SPA', 'Halaman 1 dari ' + P.both.pages));
  ok('PDF-05 tanpa Total Tata Kelola', !P.both.text.includes('Tata Kelola'));
  ok('PDF-06 nilai PDF = dashboard (2 · 66,7% · 1 · kontribusi 4/2/6)', /Total Bisnis Proses\s+Approved Rate\s+Processed/.test(P.dashboard.text) && /\b2\s+66,7%\s+1\b/.test(P.dashboard.text) && /Total Kontribusi\s+4\s+2\s+6/.test(P.dashboard.text));
  ok('PDF-07 judul berisi teks "=HYPERLINK" ditampilkan sebagai teks (escape)', P.documents.text.includes('=HYPERLINK("http://x","Penanganan Tamu")'));
  if (SHOTS) { for (const s of ['dashboard', 'documents']) execFileSync('pdftoppm', ['-png', '-r', '70', '-f', '1', '-l', '1', P[s].file, path.join(SHOTS, 'AFTER-PDF-' + s)]); }

  /* ── F. Banyak dokumen → paginasi PDF ── */
  const many = await ev(() => { const A = OPX.analytics, act = id => OPX.actions['account-select']({ dataset: { id } }), st = A.ensure(); const recs = []; for (let i = 1; i <= 40; i++) { act('spv-CTR'); recs.push(A.addRecord({ group: 'process', outlet: '', division: 'operasional', date: '2026-10-' + String(1 + i % 28).padStart(2, '0'), values: { documentRef: 'BP-PG-' + String(i).padStart(3, '0'), title: 'Dokumen paginasi ' + i + ' dengan judul yang cukup panjang untuk menguji pembungkusan teks pada laporan PDF', createdYear: 2026, version: '1.0', processOwners: ['receptionist', 'reservasi', 'spa-therapist', 'spa-attendant', 'spv'], state: i % 3 ? 'Approved' : 'Processed', note: '' }, evidence: 'Fixture', status: 'submitted' })); } act('spv-SHT'); recs.forEach(r => A.reviewRecord(r.id, 'verified')); act('mgr-eni'); return OPX.bpExport.build().docs.length; });
  await openDash();
  const PG = await exportPdf('documents', 'PDF-paginasi');
  const blocks = (PG.text.match(/Status Verifikasi/gi) || []).length;
  ok('PDF-08 43 dokumen → semua blok tercetak lintas halaman, judul bagian berulang', many === 43 && blocks === 43 && PG.pages >= 3 && (PG.text.match(/DAFTAR DOKUMEN BISNIS PROSES/g) || []).length >= PG.pages, `${blocks} blok · ${PG.pages} halaman`);
  ok('PDF-09 tanpa batas jumlah dokumen: BP-PG-040 ada', PG.text.includes('BP-PG-040'));
  if (SHOTS) execFileSync('pdftoppm', ['-png', '-r', '70', '-f', '2', '-l', '2', PG.file, path.join(SHOTS, 'AFTER-PDF-continuation')]);
  await ev(() => { const st = OPX.analytics.ensure(); st.records = st.records.filter(r => !/^BP-PG-/.test(r.values?.documentRef || '')); OPX.save(); });

  /* ── G. Filter ── */
  await ev(() => { OPX.actions['analytics-period']({ dataset: { from: '2026-01-01', to: '2026-10-31' } }); });
  const ytd = await ev(() => ({ f: OPX.bpExport.fileName('xlsx'), p: OPX.bpExport.fileName('pdf'), n: OPX.bpExport.build().docs.length }));
  ok('FLT-01 quick period Jan–Okt: nama file rentang', ytd.f === 'Bisnis_Proses_2026-01-01_2026-10-31.xlsx' && ytd.p === 'Bisnis_Proses_2026-01-01_2026-10-31.pdf', ytd.f);
  ok('FLT-02 Jan–Okt menyertakan dokumen September yang terverifikasi', ytd.n === 4, String(ytd.n));
  await ev(() => { OPX.ui.analyticsFrom = '2026-09-01'; OPX.ui.analyticsTo = '2026-09-30'; OPX.render(); });
  ok('FLT-03 bulan penuh lain → Bisnis_Proses_September_2026', await ev(() => OPX.bpExport.fileName('xlsx')) === 'Bisnis_Proses_September_2026.xlsx');
  await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.render(); });
  await p.fill('input[name="from"]', '2026-01-01').catch(() => {});
  ok('FLT-04 nilai input belum diterapkan tidak dipakai', await ev(() => OPX.bpExport.fileName('xlsx') === 'Bisnis_Proses_Oktober_2026.xlsx' && OPX.bpExport.build().docs.length === 3));
  await ev(() => { OPX.ui.analyticsFrom = '2026-10-13'; OPX.ui.analyticsTo = '2026-10-16'; OPX.render(); });
  ok('FLT-05 batas tanggal: 13–16 Okt hanya BP-OP-002 (15 Okt)', await ev(() => OPX.bpExport.build().docs.map(x => x.id).join() === 'BP-OP-002'));
  await ev(() => { OPX.ui.analyticsFrom = '2026-08-01'; OPX.ui.analyticsTo = '2026-08-31'; OPX.render(); });
  await p.click('.an-export-btn'); await p.click('#bpx-run'); await p.waitForSelector('.bpx-status.is-empty');
  ok('STATE-04 periode tanpa data → empty state, tanpa file', /Tidak terdapat data terverifikasi pada periode yang dipilih\./.test(await p.innerText('#bpx-status')));
  await shot('AFTER-13-empty-state.png', '.modal');
  await p.click('.modal-foot [data-act="close-modal"]');
  await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.render(); });
  /* lingkup: Head therapist hanya dokumen Spa Therapist; outlet filter tetap menampilkan dokumen divisi */
  await as('head-therapist-CTR');
  const ht = await ev(() => ({ docs: OPX.bpExport.build().docs.map(x => x.id), scope: OPX.bpExport.scopeLabel() }));
  ok('DATA-07 lingkup Head Therapist: hanya BP-OP-002', ht.docs.join() === 'BP-OP-002' && /Outlet Ubud/.test(ht.scope), JSON.stringify(ht));
  await as('mgr-eni'); await ev(() => { OPX.state.outletId = 'SHT'; OPX.render(); });
  ok('FLT-06 lingkup outlet Seminyak: dokumen divisi tetap ikut (aturan existing)', await ev(() => OPX.bpExport.build().docs.length === 3 && /Outlet/.test(OPX.bpExport.scopeLabel())));
  await ev(() => { OPX.state.outletId = 'all'; OPX.render(); }); await openDash();

  /* ── H. State: loading, duplikat, error, retry ── */
  const st = await ev(async () => {
    let n = 0; const orig = HLX.download; HLX.download = (...a) => { n++; };
    OPX.actions['bp-export-open']();
    OPX.actions['bp-export-run'](); const loading = { text: document.getElementById('bpx-status').innerText, disabled: document.getElementById('bpx-run').disabled };
    OPX.actions['bp-export-run'](); OPX.actions['bp-export-run']();
    await new Promise(r => setTimeout(r, 300));
    const after = { n, text: document.getElementById('bpx-status').innerText, disabled: document.getElementById('bpx-run').disabled };
    HLX.download = orig; return { loading, after };
  });
  ok('STATE-01 loading "Sedang menyiapkan laporan..." + tombol nonaktif', /Sedang menyiapkan laporan\.\.\./.test(st.loading.text) && st.loading.disabled);
  ok('STATE-02 klik berulang → satu file saja', st.after.n === 1, 'download ' + st.after.n + 'x');
  ok('STATE-03 sukses "Laporan berhasil dibuat." setelah file dibuat', /Laporan berhasil dibuat\./.test(st.after.text) && !st.after.disabled);
  await ev(() => { OPX.closeModal(); OPX.actions['bp-export-open'](); document.getElementById('bpx-run').disabled = false; OPX.actions['bp-export-run'](); });
  await shot('AFTER-12-loading-state.png', '.modal');
  await p.waitForSelector('.bpx-status.is-success'); await shot('AFTER-14-success-state.png', '.modal');
  await ev(() => OPX.closeModal());
  const er = await ev(async () => {
    let n = 0; const dl = HLX.download, wr = HLX.xlsxReport; HLX.download = () => { n++; }; HLX.xlsxReport = () => { throw new Error('simulasi gagal'); };
    OPX.actions['bp-export-open'](); OPX.actions['bp-export-run'](); await new Promise(r => setTimeout(r, 200));
    const e1 = { text: document.getElementById('bpx-status').innerText, n, disabled: document.getElementById('bpx-run').disabled };
    HLX.xlsxReport = wr; OPX.actions['bp-export-run'](); await new Promise(r => setTimeout(r, 200));
    const e2 = { text: document.getElementById('bpx-status').innerText, n }; HLX.download = dl; return { e1, e2 };
  });
  ok('STATE-05/06 gagal generate → pesan error, tanpa file/sukses palsu', /Export gagal diproses\. Silakan coba kembali\./.test(er.e1.text) && er.e1.n === 0 && !/berhasil/.test(er.e1.text));
  ok('STATE-07 coba lagi setelah gagal → berhasil', !er.e1.disabled && /Laporan berhasil dibuat\./.test(er.e2.text) && er.e2.n === 1);
  await ev(async () => { const wr = HLX.xlsxReport; HLX.xlsxReport = () => { throw new Error('x'); }; OPX.closeModal(); OPX.actions['bp-export-open'](); OPX.actions['bp-export-run'](); await new Promise(r => setTimeout(r, 150)); HLX.xlsxReport = wr; });
  await shot('AFTER-15-error-state.png', '.modal'); await ev(() => OPX.closeModal());

  /* ── I. Responsive ── */
  const resp = {};
  for (const w of [1280, 1024, 768, 390]) {
    await p.setViewportSize({ width: w, height: 900 }); await openDash();
    const t = await ev(() => { const bs = [...document.querySelectorAll('.an-toolbar > div button')].map(b => b.getBoundingClientRect()); return { visible: bs.length === 3 && bs.every(r => r.width > 0 && r.right <= innerWidth + 1), overlap: bs.some((r, i) => i && r.left < bs[i - 1].right - 1 && Math.abs(r.top - bs[i - 1].top) < 4), scroll: document.documentElement.scrollWidth > innerWidth + 1 }; });
    await p.click('.an-export-btn');
    const m = await ev(() => { const r = document.querySelector('.modal').getBoundingClientRect(); return { fits: r.left >= -1 && r.right <= innerWidth + 1 }; });
    resp[w] = { ...t, ...m };
    if (w === 390 || w === 768) { await shot(`AFTER-16-responsive-${w}-modal.png`); }
    await ev(() => OPX.closeModal());
    if (w === 390) await shot('AFTER-16-responsive-390-toolbar.png', '.an-toolbar');
  }
  ok('UI-09 responsive 1280/1024/768/390: tombol terlihat, tidak tumpang tindih, modal muat', Object.values(resp).every(r => r.visible && !r.overlap && r.fits), JSON.stringify(resp));
  await p.setViewportSize({ width: 1440, height: 1000 });

  /* ── J. Regresi ringan ── */
  await openDash();
  ok('REG-01 Standar & Input data tim tetap berfungsi', await ev(() => { document.querySelector('[data-act="analytics-standard"]').click(); const a = /Standar/.test(document.getElementById('modal-title')?.textContent || ''); OPX.closeModal(); document.querySelector('.an-toolbar [data-act="analytics-entry"]').click(); const b2 = !!document.querySelector('.modal'); OPX.closeModal(); return a && b2; }));
  ok('REG-02 tab Data & verifikasi tetap ada', await ev(() => !!document.querySelector('[data-act="analytics-tab"][data-id="entry"]')));
  ok('REG-03 CSV demo existing tetap ada', await ev(() => !!document.querySelector('[data-act="analytics-export"]')));
  ok('REG-04 tidak ada error JavaScript halaman', errors.length === 0, errors.join(' | '));
  ok('REG-05 Export tidak menulis catatan operasional', await ev(() => { const st = OPX.analytics.ensure(), before = JSON.stringify(st.records); OPX.bpExport.build(); OPX.bpExport.workbook(OPX.bpExport.build(), 'both'); return JSON.stringify(st.records) === before; }));

  fs.writeFileSync(path.join(__dirname, 'op-bisnis-proses-export-results.json'), JSON.stringify({ date: new Date().toISOString(), base: BASE, results: out }, null, 1));
  console.log(`\nFile hasil: ${OUT}\n${out.length - fail} lulus, ${fail} gagal`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
