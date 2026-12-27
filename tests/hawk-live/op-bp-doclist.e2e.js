/* HAWK Operational · NP-HAWK-OP-DASHBOARD-013 v1.0 · LIST OF BUSINESS PROCESS & GOVERNANCE + Download Excel (Playwright + openpyxl)
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-bp-doclist.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ (salinan main) untuk membandingkan scorecard/diagram/dashboard lain dengan main.
   Aji 17 Des 2026 18:59 WITA: susun sesuai NP, sumber data dilengkapi belakangan. Fixture hanya di localStorage browser uji.
   Microsoft Excel tidak tersedia di lingkungan uji; file divalidasi openpyxl dan (bila ada) LibreOffice. DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS, XOUT = process.env.XLSX_OUT;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-doclist-'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HEAD = ['Nama Dokumen', 'Tanggal Pengajuan', 'Tanggal Pengesahan', 'Divisi', 'Kategori', 'Status'];
const VALIDATE = path.join(__dirname, 'op-bp-doclist-validate.py');
const validate = files => JSON.parse(execFileSync('python3', ['-I', VALIDATE, ...files], { encoding: 'utf8' }));
let soffice = null; try { soffice = execFileSync('sh', ['-c', 'command -v soffice || true'], { encoding: 'utf8' }).trim() || null; } catch (e) { soffice = null; }

/* fixture: dokumen divisi (tanpa outlet) & outlet, riwayat Processed→Approved, versi, kategori Tata Kelola, nama kembar, teks mirip rumus */
const FIX = [
  ['BP-T-001', '', '2026-10-02', 'Proses Permintaan Reservasi', '1.0', 'Processed', ['receptionist', 'spv']],
  ['BP-T-001', '', '2026-10-15', 'Proses Permintaan Reservasi', '1.0', 'Approved', ['receptionist', 'spv']],
  ['BP-T-002', '', '2026-10-20', 'Pelaksanaan Treatment', '1.0', 'Processed', ['spa-therapist']],
  ['TK-T-001', '', '2026-10-10', 'Manajemen Reservasi', '1.0', 'Approved', ['reservasi'], { category: 'Tata Kelola' }],
  ['BP-T-004', 'CTR', '2026-10-12', 'Persiapan Linen', '1.0', 'Approved', ['spa-attendant']],
  ['BP-T-005', 'SHT', '2026-10-13', 'Persiapan Linen', '1.0', 'Approved', ['spa-attendant']],
  ['BP-T-006', '', '2026-10-14', '=HYPERLINK("http://contoh.invalid","klik")', '1.0', 'Approved', ['spv']],
  ['BP-T-007', '', '2026-10-05', 'Persiapan Treatment', '1.0', 'Approved', ['spa-therapist']],
  ['BP-T-007', '', '2026-10-12', 'Persiapan Treatment', '2.0', 'Processed', ['spa-therapist']],
  ['BP-T-007', '', '2026-10-25', 'Persiapan Treatment', '2.0', 'Approved', ['spa-therapist']],
  ['BP-T-008', '', '2026-09-20', 'Pengelolaan Treatment Room', '1.0', 'Processed', ['spa-attendant']],
  ['BP-T-008', '', '2026-10-03', 'Pengelolaan Treatment Room', '1.0', 'Approved', ['spa-attendant']],
];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true }); if (XOUT) fs.mkdirSync(XOUT, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-process'); await p.waitForTimeout(300); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; }, [f, t, o]); await go(); };
  const shot = async (name, sel) => { if (!SHOTS) return; if (sel) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, name) }); else await p.screenshot({ path: path.join(SHOTS, name), fullPage: false }); };
  const model = () => ev(() => { const t = OPX.analytics.model('process').table; return { cols: t.columns.map(c => c.label), rows: t.rows, variant: t.variant, title: t.title }; });
  const hook = () => ev(() => { window.__dl = []; window.__csv = []; window.__toast = []; if (!window.__keep) window.__keep = { dl: HLX.download, toast: OPX.toast, hd: OPX.download };
    HLX.download = (n, b, m) => { window.__dl.push({ n, m, b: Array.from(b) }); }; OPX.download = (n, t) => { window.__csv.push({ n, t }); }; OPX.toast = msg => { window.__toast.push(msg); }; });
  const unhook = () => ev(() => { if (window.__keep) { HLX.download = window.__keep.dl; OPX.toast = window.__keep.toast; OPX.download = window.__keep.hd; window.__keep = null; } });
  let fileNo = 0;
  const download = async tag => { await hook(); await p.click('#opx-root [data-act="bp-doc-xlsx"]'); await p.waitForFunction(() => !OPX.ui.bpDocXlsxBusy, null, { timeout: 5000 }); await p.waitForTimeout(60);
    const r = await ev(() => ({ dl: window.__dl, toast: window.__toast.slice() })); await unhook();
    const files = r.dl.map(d => { const f = path.join(TMP, `${++fileNo}-${d.n}`); fs.writeFileSync(f, Buffer.from(d.b)); if (XOUT && tag) fs.copyFileSync(f, path.join(XOUT, (tag === true ? '' : tag + '__') + d.n)); return f; });
    return { names: r.dl.map(d => d.n), mimes: r.dl.map(d => d.m), toast: r.toast, files, v: files.length ? validate(files)[0] : null }; };
  const csv = async () => { await hook(); await p.click('#opx-root .an-doclist [data-act="analytics-export"]'); const r = await ev(() => ({ c: window.__csv.slice(), toast: window.__toast.slice() })); await unhook();
    const t = r.c[0]?.t || ''; const parse = line => { const o = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; };
    return { name: r.c[0]?.n, bom: t.charCodeAt(0) === 0xfeff, rows: t.replace(/^\uFEFF/, '').split('\r\n').map(parse) }; };

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setP('2026-10-01', '2026-10-31', 'all');

  /* ── baseline (data demo bawaan) ── */
  const ui = await ev(() => { const s = document.querySelector('#opx-root .an-doclist'); if (!s) return null; const ths = [...s.querySelectorAll('thead th')]; const ex = s.querySelector('.an-table-exports'); const btns = ex ? [...ex.querySelectorAll('button')] : []; const head = s.querySelector('.an-chart-head').getBoundingClientRect();
    return { idx: s.querySelector('.an-widget-index')?.textContent, h3: s.querySelector('h3')?.textContent, heads: ths.map(t => t.textContent.trim()), btns: btns.map(b => b.textContent.trim()), btnRight: btns.length ? Math.round(head.right - btns[btns.length - 1].getBoundingClientRect().right) : null, csvLeft: btns.length > 1 && btns[0].getBoundingClientRect().right <= btns[1].getBoundingClientRect().left, count: s.querySelector('.an-doc-count')?.textContent, foot: !!s.querySelector('[data-act="analytics-source"]'), pager: s.querySelectorAll('[data-act="analytics-table-page"]').length, detail: s.querySelectorAll('tbody [data-act="analytics-detail"]').length, nav: document.querySelector('#opx-root h1, .an-report-heading h1, .an-report-heading h2')?.textContent || '', bg: getComputedStyle(s.querySelector('thead th')).backgroundColor, color: getComputedStyle(s.querySelector('thead th')).color }; });
  ok('T01 Dashboard Bisnis Proses terbuka, tabel pendukung tampil', !!ui, ui ? ui.idx : 'tidak ada .an-doclist');
  ok('T02 Judul LIST OF BUSINESS PROCESS & GOVERNANCE, label DATA PENDUKUNG tetap', ui && /LIST OF BUSINESS PROCESS & GOVERNANCE/i.test(ui.h3) && /DATA PENDUKUNG/.test(ui.idx), ui && ui.h3);
  ok('T03 Tepat 6 kolom data + 1 kolom aksi', ui && same(ui.heads.slice(0, 6).map(h => h.toLowerCase()), HEAD.map(h => h.toLowerCase())) && ui.heads.length === 7, ui && ui.heads.join(' | '));
  ok('T04 Tanggal Pengajuan sebelum Tanggal Pengesahan', ui && ui.heads.findIndex(h => /pengajuan/i.test(h)) < ui.heads.findIndex(h => /pengesahan/i.test(h)));
  ok('T05 Aksi Detail tetap di kanan tiap baris', ui && ui.detail === 8);
  ok('T06 Kolom lama tidak tampil di header (Document ID, Outlet, Tahun, Versi, Pemilik)', ui && !ui.heads.some(h => /document id|^outlet$|^tahun$|^versi$|^pemilik$/i.test(h)));
  ok('T37a Header hijau tua, teks putih (gaya existing)', ui && /rgb\(\s*\d+,\s*(7\d|8\d|9\d),\s*\d+\)/.test(ui.bg) && /255, 255, 255/.test(ui.color), ui && ui.bg + ' / ' + ui.color);
  ok('T26 Tombol [CSV demo] [Download Excel], Download Excel paling kanan', ui && ui.btns.length === 2 && /CSV/.test(ui.btns[0]) && /Download Excel/.test(ui.btns[1]) && ui.csvLeft && ui.btnRight <= 2, ui && ui.btns.join(' | ') + ' · jarak kanan ' + ui.btnRight);
  ok('T24 Lihat sumber & riwayat + pagination tetap', ui && ui.foot && ui.pager === 2);
  const base = await model();
  ok('T22a Penghitung = dokumen unik (24 Document ID demo)', ui && /^24 dokumen unik/.test(ui.count) && new Set(base.rows.map(r => r.document)).size === base.rows.length && base.rows.length === 24, ui && ui.count);
  ok('T11a Dokumen demo per outlet memiliki Document ID resmi berbeda → tetap terpisah (tidak didedupe berdasarkan nama)', base.rows.filter(r => r.name === 'Penerimaan pelanggan').map(r => r.document).length === 4);
  ok('T07a Tanggal Pengesahan Approved = tanggal catatan Approved (DD MMM YYYY)', base.rows.filter(r => r.state === 'Approved').every(r => /^\d{2} [A-Z][a-z]{2} \d{4}$/.test(r.approved)), base.rows[0].approved);
  ok('T08a Processed → Tanggal Pengesahan "—"; Processed tetap tampil (T25)', base.rows.filter(r => r.state === 'Processed').length === 2 && base.rows.filter(r => r.state === 'Processed').every(r => r.approved === '—' && /\d{4}$/.test(r.submitted)));
  ok('T09a Tanpa catatan pengajuan → Tanggal Pengajuan "—" (tidak memakai tanggal lain)', base.rows.filter(r => r.state === 'Approved').every(r => r.submitted === '—'));
  ok('T14a Divisi data lama = nilai lama + "(data lama)"; Kategori dataset = Bisnis Proses', base.rows.every(r => /\(data lama\)$/.test(r.division) && r.category === 'Bisnis Proses'));
  await shot('01-list-bp-governance.png', '#opx-root .an-doclist');

  /* ── regresi: scorecard, diagram & dashboard lain identik dengan main ── */
  const snap = async url => { const q = await browser.newPage({ viewport: { width: 1440, height: 950 } }); await q.goto(url + 'portal.html#op-dashboard'); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(500);
    const r = await q.evaluate(() => { const A = OPX.analytics, o = {}; for (const acc of ['mgr-eni', 'spv-CTR', 'head-reception-CTR', 'hosp-jro-okta']) { OPX.actions['account-select']({ dataset: { id: acc } }); for (const ot of acc === 'mgr-eni' ? ['all', 'CTR'] : ['x']) { if (ot !== 'x') OPX.state.outletId = ot; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31';
      for (const d of A.definitions) { const m = A.model(d.id); if (!m) continue; const j = JSON.parse(JSON.stringify(m)); if (d.id === 'process') delete j.table; if (d.id === 'grooming') { delete j.table; delete j.cards; /* NP-022 */ j.charts = j.charts.filter(c => c.id !== 'grooming-contribution' && !c.dualDonut && c.id !== 'grooming-outlet' && !c.outletExec && c.id !== 'grooming-trend' && !c.shiftTrend) /* NP-020/021 */; } /* NP-019 */ /* NP-018: tabel D13 diuji di op-shift-checklist-summary */ if (d.id === 'waste') { delete j.tables; j.charts = j.charts.filter(c => !c.trend); } /* NP-017: Diagram 05/06 Waste baru, diuji di op-waste-accuracy-trend */  /* NP-016: tabel pendukung Waste diubah sengaja (op-waste-accuracy) */ o[acc + '/' + ot + '/' + d.id] = JSON.stringify(j); } } } return o; }); await q.close(); return r; };
  if (MAIN) {
    const [a, b] = [await snap(MAIN), await snap(BASE)];
    const keys = Object.keys(a), diff = keys.filter(k => a[k] !== b[k]);
    ok('T55–T59/T63 Scorecard (Total BP, Approved rate, Processed), Diagram 01–02 & seluruh dashboard lain identik dengan main (4 akun, 2 lingkup)', diff.length === 0 && keys.length === Object.keys(b).length && keys.length > 40, diff.length ? diff.slice(0, 5).join(',') : keys.length + ' model');
    const bt = await (async () => { const q = await browser.newPage(); await q.goto(MAIN + 'portal.html#op-dashboard'); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(400); const r = await q.evaluate(() => { OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } }); OPX.state.outletId = 'all'; return OPX.analytics.model('process').table.rows.map(r => ({ document: r.document, title: r.title, state: r.state, version: r.version })); }); await q.close(); return r; })();
    ok('T15a Dokumen, status & versi yang ditampilkan sama dengan tabel main (hanya tampilan kolom berubah)', same(bt, base.rows.map(r => ({ document: r.document, title: r.name, state: r.state, version: r.version }))));
  } else console.log('– T55–T59/T63 perbandingan dengan main TIDAK dijalankan (env MAIN tidak diset); nilai scorecard tetap diuji di T55b dan di op-bisnis-proses-diagram02');
  const cards = await ev(() => OPX.analytics.model('process').cards.map(c => [c.label, c.value]));
  ok('T55b Nilai scorecard tetap (Total BP 22 · Approved rate 91,67 · Processed 2)', same(cards, [['Total Bisnis Proses', 22], ['Approved rate', 91.67], ['Processed', 2]]), JSON.stringify(cards));

  /* ── CSV & Excel data demo bawaan ── */
  const c0 = await csv();
  ok('T45 CSV existing tetap berfungsi (BOM UTF-8, nama file lama)', c0.bom && c0.name === 'HAWK-process-demo-all.csv', c0.name);
  ok('T46 Header CSV = 6 kolom NP berurutan, tanpa Detail', same(c0.rows[0], HEAD), c0.rows[0].join(' | '));
  const x0 = await download('baseline');
  const v0 = x0.v;
  ok('T27 Download Excel menghasilkan file .xlsx asli (ZIP OOXML, MIME xlsx)', x0.files.length === 1 && v0.zip_ok && /spreadsheetml/.test(x0.mimes[0]), x0.names[0]);
  ok('T29 Nama sheet "List of Documents" (1 sheet)', same(v0.sheets, ['List of Documents']));
  ok('T30 Baris 1 JAENS SPA (tebal, hijau tua) & baris 2 BUSINESS PROCESS & GOVERNANCE REPORT', v0.meta[0] === 'JAENS SPA' && v0.meta_style.a1_bold && /075322$/.test(v0.meta_style.a1_color) && v0.meta[1] === 'BUSINESS PROCESS & GOVERNANCE REPORT' && v0.meta_style.a2_bold);
  ok('T31 Baris 3 Periode Pelaporan = periode aktif', /^Periode Pelaporan: October 2026 \(01 Oct 2026 – 31 Oct 2026\)$/.test(v0.meta[2]), v0.meta[2]);
  ok('T32 Baris 4 Total Dokumen = jumlah dokumen unik diekspor; baris 5 kosong', new RegExp('^Total Dokumen: ' + v0.rows.length + ' ').test(v0.meta[3]) && v0.rows.length === 24 && v0.meta[4] === null, v0.meta[3]);
  ok('T33 Header baris 6 = 6 kolom A–F, tanpa Detail', same(v0.header, HEAD) && v0.max_col === 6);
  ok('T36 Freeze Panes A7', v0.freeze === 'A7');
  ok('T37 Header hijau tua, teks putih tebal, terbungkus; lebar kolom 42/22/22/18/22/16', /075322$/.test(v0.header_style.fill) && /FFFFFF$/.test(v0.header_style.font) && v0.header_style.bold && v0.header_style.wrap && same(Object.values(v0.widths), [42, 22, 22, 18, 22, 16]), JSON.stringify(v0.widths));
  ok('T37b Baris belang putih/abu muda, border tipis, tanggal & status rata tengah', v0.rows[0].fill[0] === null && /F6F8F5$/.test(v0.rows[1].fill[0]) && v0.rows[0].border && v0.rows[0].align[1] === 'center' && v0.rows[0].align[2] === 'center' && v0.rows[0].align[5] === 'center');
  ok('T37c Approved hijau, Processed amber', v0.rows.filter(r => r.values[5] === 'Approved').every(r => /1F6A35$/.test(r.color[5])) && v0.rows.filter(r => r.values[5] === 'Processed').every(r => /9A6A06$/.test(r.color[5])));
  ok('T34 Tanggal tersedia disimpan sebagai tanggal Excel (dd mmm yyyy)', v0.rows.filter(r => r.values[5] === 'Approved').every(r => r.is_date[2] && r.fmt[2] === 'dd mmm yyyy'));
  ok('T35 Tanggal tidak tersedia = "—" (bukan tanggal default)', v0.rows.filter(r => r.values[5] === 'Processed').every(r => r.values[2] === '—' && !r.is_date[2]) && v0.rows.filter(r => r.values[5] === 'Approved').every(r => r.values[1] === '—'));
  ok('T52 Tanpa rumus, makro, tautan eksternal, kolom/baris/sheet tersembunyi', !v0.has_formula && !v0.has_macro && !v0.has_external && !v0.hidden_markup && !v0.hidden_cols.length && !v0.hidden_rows.length);
  ok('T47a CSV = Excel: dokumen & urutan sama', same(c0.rows.slice(1).map(r => [r[0], r[4], r[5]]), v0.rows.map(r => [r.values[0], r.values[4], r.values[5]])));
  ok('T42-file Nama file Business_Process_Governance_October_2026.xlsx', x0.names[0] === 'Business_Process_Governance_October_2026.xlsx');
  if (soffice) { let ok2 = false, info = ''; try { execFileSync(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', TMP, x0.files[0]], { timeout: 120000, stdio: 'pipe' }); ok2 = fs.existsSync(x0.files[0].replace(/\.xlsx$/, '.pdf')); } catch (e) { info = String(e.message).slice(0, 120); }
    ok('T28 Workbook dibuka LibreOffice Calc tanpa error (MS Excel tidak tersedia)', ok2, info); }
  else ok('T28 LibreOffice tersedia untuk uji buka file', false, 'soffice tidak ada');

  /* ── fixture NP ── */
  await ev(fx => { const A = OPX.analytics, st = A.ensure(); let n = 0;
    fx.forEach(([ref, outlet, date, title, version, state, owners, extra]) => { n++; st.records.push({ id: 'FIX-013-' + n, group: 'process', outlet, date, status: 'verified', authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: date + 'T09:0' + (n % 10) + ':00+08:00', evidence: 'Fixture NP-013', values: { documentRef: ref, title, createdYear: 2026, version, processOwners: owners, state, note: '', ...(outlet ? {} : { division: 'operasional' }), ...(extra || {}) } }); });
    for (let i = 1; i <= 14; i++) st.records.push({ id: 'FIX-013-PG-' + i, group: 'process', outlet: '', date: '2026-10-' + String(1 + i).padStart(2, '0'), status: 'verified', authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: '2026-10-01T10:00:00+08:00', evidence: 'Fixture', values: { documentRef: 'BP-PG-' + String(i).padStart(3, '0'), title: 'Dokumen paginasi ' + i, createdYear: 2026, version: '1.0', processOwners: ['spv'], state: i % 4 ? 'Approved' : 'Processed', note: '', division: 'operasional' } });
    OPX.save(); }, FIX);
  await setP('2026-10-01', '2026-10-31', 'all');
  const m1 = await model(), row = ref => m1.rows.filter(r => r.document === ref);
  const r1 = row('BP-T-001')[0], r2 = row('BP-T-002')[0], tk = row('TK-T-001')[0], r7 = row('BP-T-007'), r8 = row('BP-T-008')[0];
  ok('T07 Approved dengan riwayat: Pengajuan 02 Oct 2026, Pengesahan 15 Oct 2026', r1 && r1.submitted === '02 Oct 2026' && r1.approved === '15 Oct 2026', r1 && r1.submitted + ' / ' + r1.approved);
  ok('T08 Processed tanpa pengesahan: Pengajuan 20 Oct 2026, Pengesahan —', r2 && r2.submitted === '20 Oct 2026' && r2.approved === '—');
  ok('T09/T10 Approved tanpa catatan pengajuan → Pengajuan —, status tetap Approved', tk && tk.submitted === '—' && tk.state === 'Approved' && tk.approved === '10 Oct 2026');
  ok('T11 Dokumen berlaku untuk semua outlet (divisi) = 1 baris', row('BP-T-001').length === 1 && row('BP-T-007').length === 1);
  ok('T12 Dua dokumen berbeda dengan nama sama tetap 2 baris', m1.rows.filter(r => r.name === 'Persiapan Linen').length === 2);
  ok('T13 Kategori resmi Tata Kelola tampil; BP & Tata Kelola tetap identitas terpisah', tk && tk.category === 'Tata Kelola' && r1.category === 'Bisnis Proses' && tk.document !== r1.document);
  ok('T14 Divisi dari master Pemilik Proses (di luar contoh NP)', tk && tk.division === 'Reservasi' && row('BP-T-004')[0].division === 'Spa Attendant');
  ok('T15 Versi: baris = versi terakhir (2.0), tanggal mengikuti versi itu (12 Oct / 25 Oct)', r7.length === 1 && r7[0].version === '2.0' && r7[0].submitted === '12 Oct 2026' && r7[0].approved === '25 Oct 2026', r7[0] && r7[0].submitted + ' / ' + r7[0].approved);
  ok('T16 Beberapa Pemilik Proses = 1 baris, digabung dalam 1 sel', r1.division === 'Receptionist, SPV');
  ok('T18 Pengajuan beda periode (20 Sep) tetap terbaca; aturan periode existing tidak berubah', r8 && r8.submitted === '20 Sep 2026' && r8.approved === '03 Oct 2026');
  const total1 = m1.rows.length;
  ok('T22 Penghitung = jumlah dokumen unik', total1 === new Set(m1.rows.map(r => r.document)).size && total1 === 24 + 8 + 14, String(total1));
  /* pagination: semua halaman → tanpa duplikat */
  const pages = await ev(() => { const s = () => [...document.querySelectorAll('#opx-root .an-doclist tbody tr')].map(tr => tr.querySelector('[data-act="analytics-detail"]')?.dataset.rowKey).filter(Boolean).map(k => JSON.parse(k).document); const all = [], n = Math.ceil(OPX.analytics.model('process').table.rows.length / 8); for (let i = 0; i < n; i++) { OPX.ui.analyticsTablePages = { 'process:table0': i }; OPX.render(); const r = s(); if (!r.length) break; all.push(...r); } OPX.ui.analyticsTablePages = {}; OPX.render(); return all; });
  ok('T21 Pagination: seluruh halaman tanpa duplikat', pages.length === total1 && new Set(pages).size === total1, pages.length + ' baris');
  await ev(() => { OPX.ui.analyticsQuery = 'Persiapan Linen'; OPX.render(); });
  const s1 = await ev(() => ({ n: document.querySelectorAll('#opx-root .an-doclist tbody [data-act="analytics-detail"]').length, c: document.querySelector('#opx-root .an-doc-count').textContent }));
  await ev(() => { OPX.ui.analyticsQuery = 'tk-t-001'; OPX.render(); });
  const s2 = await ev(() => document.querySelectorAll('#opx-root .an-doclist tbody [data-act="analytics-detail"]').length);
  await ev(() => { OPX.ui.analyticsQuery = 'tidak-ada-dokumen-xyz'; OPX.render(); });
  const s3 = await ev(() => document.querySelector('#opx-root .an-doclist tbody .empty')?.textContent || '');
  ok('T19 Cari nama dokumen & Document ID tersembunyi', s1.n === 2 && /^2 dokumen unik/.test(s1.c) && s2 === 1, s1.c);
  ok('T20 Pencarian tanpa hasil → empty state', /Tidak ada data/.test(s3));
  const xs = await download();
  ok('T38/F7 Ekspor tidak dipotong pencarian/halaman (perilaku CSV existing)', xs.v && xs.v.rows.length === total1, xs.v && xs.v.rows.length + ' baris');
  await ev(() => { OPX.ui.analyticsQuery = ''; OPX.render(); });
  /* Detail */
  await p.click('#opx-root .an-doclist tbody tr:nth-child(1) [data-act="analytics-detail"]'); await p.waitForTimeout(150);
  const first = m1.rows[0];
  const det = await ev(() => { const dl = [...document.querySelectorAll('.ai-record-fields div')].map(d => [d.querySelector('dt').textContent, d.querySelector('dd').textContent]); const src = !!document.querySelector('.modal [data-act="analytics-source"], dialog [data-act="analytics-source"]'); return { dl, src }; });
  const dd = Object.fromEntries(det.dl);
  ok('T23 Detail membuka dokumen yang benar (Document ID, Outlet, Versi, Tahun, Pemilik tetap terlihat)', dd['Document ID'] === first.document && dd['Nama Dokumen'] === first.name && 'Outlet' in dd && 'Versi' in dd && 'Tahun' in dd && 'Pemilik' in dd, dd['Document ID']);
  ok('T24b Detail tetap punya Lihat sumber', det.src);
  await shot('05-detail.png');
  await ev(() => OPX.closeModal());
  await shot('02-table-fixture.png', '#opx-root .an-doclist');
  /* Excel penuh dengan fixture */
  const x1 = await download('fixture');
  const v1 = x1.v, xr = ref => v1.rows.find(r => r.values[0] === m1.rows.find(m => m.document === ref).name);
  ok('T39/T40 Excel memuat Approved & Processed, dokumen divisi sekali', v1.rows.length === total1 && v1.rows.some(r => r.values[5] === 'Processed') && v1.rows.filter(r => r.values[0] === 'Proses Permintaan Reservasi').length === 1);
  ok('T34b Tanggal sebagai nilai tanggal Excel tanpa pergeseran zona waktu', xr('BP-T-001').is_date[1] && xr('BP-T-001').values[1] === '2026-10-02' && xr('BP-T-001').values[2] === '2026-10-15');
  ok('T35b Processed: Pengesahan "—"', xr('BP-T-002').values[2] === '—');
  const fx = v1.rows.find(r => /^=HYPERLINK/.test(r.values[0]));
  ok('T53 Teks mirip rumus diekspor sebagai teks (bukan rumus) di Excel', fx && fx.types[0] === 's' && fx.quote[0] && !v1.has_formula);
  const c1 = await csv();
  ok('T53b CSV: teks mirip rumus diawali apostrof', c1.rows.some(r => r[0] === '\'=HYPERLINK("http://contoh.invalid","klik")'));
  ok('T47/T48 CSV dan Excel memuat dokumen yang sama, tanpa duplikasi outlet', c1.rows.length - 1 === v1.rows.length && same(c1.rows.slice(1).map(r => r[5]), v1.rows.map(r => r.values[5])) && same(c1.rows.slice(1).map(r => r[3]), v1.rows.map(r => r.values[3])));
  ok('T49 Nama dokumen di CSV terbaca (UTF-8 BOM, "—" utuh)', c1.bom && c1.rows.some(r => r[1] === '—'));
  /* outlet filter */
  await setP('2026-10-01', '2026-10-31', 'CTR');
  const mc = await model();
  ok('T17 Filter outlet CTR: dokumen SHT tidak ikut, dokumen divisi tetap 1 baris', !mc.rows.some(r => r.outlet === 'Shanti') && mc.rows.filter(r => r.document === 'BP-T-001').length === 1 && mc.rows.some(r => r.document === 'BP-T-004'));
  const xc = await download('ctr');
  ok('T17b Excel ikut filter outlet (Outlet di baris 4)', xc.v.rows.length === mc.rows.length && /Outlet: Jaens Spa Ubud Center|Outlet: .*Ubud/.test(xc.v.meta[3]), xc.v.meta[3]);
  /* periode */
  await setP('2026-01-01', '2026-12-31', 'all');
  const xy = await download('year');
  ok('T41a Satu tahun → Business_Process_Governance_2026.xlsx', xy.names[0] === 'Business_Process_Governance_2026.xlsx');
  await setP('2026-10-05', '2026-10-20', 'all');
  const xg = await download('range');
  ok('T41 Rentang kustom → nama file memuat tanggal awal & akhir; periode di baris 3', xg.names[0] === 'Business_Process_Governance_2026-10-05_to_2026-10-20.xlsx' && /05 Oct 2026 – 20 Oct 2026/.test(xg.v.meta[2]), xg.names[0]);
  await setP('2026-03-01', '2026-03-31', 'all');
  const xe = await download();
  ok('T42 Data kosong → file tidak dibuat, pesan "Tidak ada dokumen untuk diunduh."', xe.files.length === 0 && xe.toast.includes('Tidak ada dokumen untuk diunduh.'), xe.toast.join(' | '));
  await setP('2026-10-01', '2026-10-31', 'all');
  /* error & klik ganda */
  await ev(() => { window.__keepX = HLX.xlsxReport; HLX.xlsxReport = () => { throw new Error('simulasi'); }; });
  const xr2 = await download();
  const btnBack = await ev(() => { HLX.xlsxReport = window.__keepX; const b = document.querySelector('#opx-root [data-act="bp-doc-xlsx"]'); return b && !b.disabled && /Download Excel/.test(b.textContent); });
  ok('T43 Gagal → "Gagal menyiapkan file Excel.", tombol kembali normal', xr2.files.length === 0 && xr2.toast.includes('Gagal menyiapkan file Excel.') && btnBack, xr2.toast.join(' | '));
  await hook();
  const busy = await ev(() => { OPX.actions['bp-doc-xlsx'](); const b = document.querySelector('#opx-root [data-act="bp-doc-xlsx"]'); const st = { dis: b.disabled, txt: b.textContent.trim() }; OPX.actions['bp-doc-xlsx'](); OPX.actions['bp-doc-xlsx'](); return st; });
  await p.waitForFunction(() => !OPX.ui.bpDocXlsxBusy, null, { timeout: 5000 }); await p.waitForTimeout(60);
  const nDl = await ev(() => window.__dl.length); await unhook();
  ok('T44 Status Preparing Excel... (tombol nonaktif) & klik ganda = 1 unduhan', busy.dis && /Preparing Excel\.\.\./.test(busy.txt) && nDl === 1, busy.txt + ' · ' + nDl);
  if (SHOTS) { await ev(() => { OPX.ui.bpDocXlsxBusy = true; OPX.render(); }); await shot('03-processing.png', '#opx-root .an-doclist .an-chart-head'); await ev(() => { OPX.ui.bpDocXlsxBusy = false; OPX.render(); }); }

  /* ── akses ── */
  const acc = await ev(() => { const A = OPX.analytics, o = {}; for (const a of OPX.accounts) { OPX.actions['account-select']({ dataset: { id: a.id } }); OPX.state.outletId = a.outlet || 'all'; const view = A.canViewDashboard('process'); let b = null; if (view) { const r = OPX.bpDocExcel.build(); b = r.error || r.count; } o[a.id] = { view, can: OPX.bpDocExcel.canExport(), b, rows: view ? A.model('process').table.rows.length : 0 }; } OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } }); OPX.state.outletId = 'all'; return o; });
  const vals = Object.values(acc);
  ok('T51 Izin Download Excel = izin lihat dashboard (sama dengan CSV), tanpa role baru', vals.every(a => a.view === a.can) && vals.some(a => !a.view), vals.filter(a => a.can).length + ' akun boleh ekspor');
  ok('T50 Lingkup akun: jumlah dokumen Excel = baris tabel akun itu', vals.filter(a => a.view).every(a => a.b === a.rows || (a.rows === 0 && a.b === 'empty')));
  const head = acc['head-therapist-CTR'];
  ok('T50b Head hanya dokumen bagiannya (lebih sedikit dari Manager)', head && head.view ? head.rows < acc['mgr-eni'].rows : true, head ? head.rows + ' vs ' + acc['mgr-eni'].rows : 'n/a');
  const noView = Object.entries(acc).find(([, a]) => !a.view);
  if (noView) { await as(noView[0]); const r = await ev(() => { let res = null; const keep = OPX.toast; OPX.toast = m => { res = m; }; OPX.actions['bp-doc-xlsx'](); OPX.toast = keep; return res; }); ok('T54 Akun tanpa akses: aksi ditolak, tidak ada file', r === 'Ekspor di luar lingkup akun ini.', noView[0]); await as('mgr-eni'); }

  /* ── responsif ── */
  await setP('2026-10-01', '2026-10-31', 'all');
  for (const [w, h, n] of [[820, 1100, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h }); await go();
    const r = await ev(() => { const s = document.querySelector('#opx-root .an-doclist'), wrap = s.querySelector('.table-wrap'); const ex = s.querySelector('.an-table-exports').getBoundingClientRect(); return { over: document.documentElement.scrollWidth > innerWidth + 1, scroll: wrap.scrollWidth >= wrap.clientWidth, btnIn: ex.right <= innerWidth + 1 && ex.left >= 0, cols: s.querySelectorAll('thead th').length }; });
    ok(`T64 ${n} ${w}px: tanpa overflow halaman, tabel scroll di dalam kontainer, tombol terjangkau, 7 kolom`, !r.over && r.scroll && r.btnIn && r.cols === 7, JSON.stringify(r));
    await p.evaluate(() => document.querySelector('#opx-root .an-doclist').scrollIntoView()); await shot(`04-${n}.png`);
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-bp-doclist-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
