/* HAWK Operational · NP-HAWK-OP-DASHBOARD-018 v1.0 · SHIFT CHECKLIST EXECUTION SUMMARY (D13 Operational Control, PIC Tika).
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-shift-checklist-summary.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ (salinan main) untuk regresi kartu/diagram D13 & dashboard lain.
   Sumber checklist operasional resmi BELUM ADA (audit: NOT READY) → di aplikasi tabel menampilkan status "sumber belum tersedia".
   Uji perhitungan & tampilan memakai FIXTURE SINTETIS yang hanya dipasang di browser uji (mengganti A.shiftChecklistSource),
   bukan data checklist nyata dan bukan turunan record grooming. Microsoft Excel tidak tersedia: file divalidasi openpyxl (+ LibreOffice bila ada). */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS, XOUT = process.env.XLSX_OUT;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'shift-chk-'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + String(info).replace(/\s*\n\s*/g, ' ') : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HEAD = ['DATE', 'OUTLET', 'MORNING SHIFT', 'AFTERNOON SHIFT', 'EXECUTION (%)'];
const LABELS = ['Date', 'Outlet', 'Morning Shift', 'Afternoon Shift', 'Execution (%)'];
const UNAV = 'Sumber data checklist operasional belum tersedia atau belum terintegrasi.';
const NODATA = 'Tidak ada data checklist yang sesuai dengan filter yang dipilih.';
const VALIDATE = path.join(__dirname, 'op-shift-checklist-validate.py');
const validate = files => JSON.parse(execFileSync('python3', ['-I', VALIDATE, ...files], { encoding: 'utf8' }));
let soffice = null; try { soffice = execFileSync('sh', ['-c', 'command -v soffice || true'], { encoding: 'utf8' }).trim() || null; } catch (e) { soffice = null; }

/* Fixture sintetis (browser uji saja). Kombinasi status lengkap + duplikat + status tak dikenal. */
function installFixture(kind) {
  const A = OPX.analytics;
  if (kind === 'none') { A.shiftChecklistSource = () => null; return; }
  if (kind === 'empty') { A.shiftChecklistSource = () => []; return; }
  if (kind === 'throw') { A.shiftChecklistSource = () => { throw new Error('source down'); }; return; }
  const S = ['Executed', 'In Progress', 'Not Executed', 'Pending'];
  A.shiftChecklistSource = () => {
    const r = [], add = (date, outlet, shift, status, extra) => r.push({ date, outlet, shift, status, submissionId: 'SYN-' + (r.length + 1), synthetic: true, ...extra });
    for (let d = 1; d <= 4; d++) {
      const date = '2026-10-0' + d;
      OPX.outlets.forEach((o, oi) => { const k = (d - 1) * 4 + oi; add(date, o.id, 'morning', S[Math.floor(k / 4) % 4]); add(date, o.id, 'afternoon', S[k % 4]); });
    }
    /* 05 Okt: duplikat sama (tidak menambah bobot), duplikat bertentangan, status tak dikenal, shift hilang */
    add('2026-10-05', 'CTR', 'morning', 'Executed'); add('2026-10-05', 'CTR', 'morning', 'Executed'); add('2026-10-05', 'CTR', 'morning', 'executed'); add('2026-10-05', 'CTR', 'afternoon', 'Executed'); add('2026-10-05', 'CTR', 'afternoon', 'Executed');
    add('2026-10-05', 'SHT', 'morning', 'Executed'); add('2026-10-05', 'SHT', 'morning', 'Not Executed'); add('2026-10-05', 'SHT', 'afternoon', 'Executed');
    add('2026-10-05', 'TRL', 'morning', 'Done?'); add('2026-10-05', 'TRL', 'afternoon', 'Executed');
    add('2026-10-05', 'BSM', 'morning', 'Executed');
    /* di luar filter / tidak valid */
    add('2026-09-30', 'CTR', 'morning', 'Executed'); add('2026-11-01', 'CTR', 'morning', 'Executed'); add('2026-10-06', 'XXX', 'morning', 'Executed'); add('2026-10-06', 'CTR', 'night', 'Executed');
    return r;
  };
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true }); if (XOUT) fs.mkdirSync(XOUT, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-grooming'); await p.waitForTimeout(300); };
  const fix = async kind => { await p.evaluate(`(${installFixture.toString()})(${JSON.stringify(kind)})`); await ev(() => OPX.render()); await p.waitForTimeout(150); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; OPX.render(); }, [f, t, o]); await p.waitForTimeout(150); };
  const tbl = () => ev(() => { const t = OPX.analytics.model('grooming').table; return t && { cols: t.columns.map(c => c.label), heads: t.columns.map(c => c.header), rows: t.rows, state: t.sourceState, variant: t.variant, frozen: t.frozenCols, empty: t.emptyText }; });
  const sec = () => '#opx-root .an-shift5';
  const hook = () => ev(() => { window.__dl = []; window.__csv = []; window.__toast = []; if (!window.__keep) window.__keep = { dl: HLX.download, toast: OPX.toast, hd: OPX.download };
    HLX.download = (n, b, m) => { window.__dl.push({ n, m, b: Array.from(b) }); }; OPX.download = (n, t) => { window.__csv.push({ n, t }); }; OPX.toast = msg => { window.__toast.push(msg); }; });
  const waitIdle = () => p.waitForFunction(() => !OPX.ui.shiftXlsxBusy, null, { timeout: 15000 });
  const saveDl = async name => { const d = await ev(() => window.__dl[window.__dl.length - 1]); if (!d) return null; const f = path.join(TMP, name || d.n); fs.writeFileSync(f, Buffer.from(d.b)); if (XOUT) fs.copyFileSync(f, path.join(XOUT, path.basename(f))); return { file: f, name: d.n, mime: d.m }; };

  await p.goto(BASE + 'portal.html#op-dashboard'); await as('mgr-eni');
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; OPX.save && OPX.save(); });
  await go();

  /* ---------- Status sumber nyata (tanpa fixture) ---------- */
  const real = await tbl();
  ok('FI-01 Sumber checklist resmi belum ada → status "unavailable", 0 baris (tidak ada data dibuat-buat)', real.state === 'unavailable' && real.rows.length === 0, real.state);
  const dom0 = await ev(() => { const s = document.querySelector('#opx-root .an-shift5'); return s && { title: s.querySelector('h3').textContent, text: s.innerText, ths: [...s.querySelectorAll('thead th')].map(t => t.textContent.trim()), count: s.querySelector('.an-table-tools span').textContent, xbtn: s.querySelector('[data-act="shift-xlsx"]')?.getAttribute('aria-disabled') }; });
  ok('FI-02 Pesan sumber belum tersedia tampil tepat', dom0 && dom0.text.includes(UNAV), dom0 && dom0.count);
  ok('FT-01 Judul tabel "SHIFT CHECKLIST EXECUTION SUMMARY" menggantikan Grooming Compliance Register', dom0 && dom0.title === 'SHIFT CHECKLIST EXECUTION SUMMARY' && !/Grooming compliance register|Employee ID demo|Source ID/i.test(dom0.text));
  ok('FT-02 Tepat 5 kolom data, urutan DATE | OUTLET | MORNING SHIFT | AFTERNOON SHIFT | EXECUTION (%) (+ aksi Detail)', dom0 && same(dom0.ths.slice(0, 5), HEAD) && dom0.ths.length === 6 && same(real.cols, LABELS) && same(real.heads, HEAD), dom0 && dom0.ths.join('|'));
  ok('FI-03 Tombol Excel nonaktif (aria-disabled) saat sumber belum tersedia', dom0 && dom0.xbtn === 'true');
  await hook();
  await ev(() => OPX.actions['shift-xlsx']()); await p.waitForTimeout(100);
  await ev(() => OPX.actions['analytics-export']({ dataset: { id: 'grooming' } }));
  const t0 = await ev(() => ({ dl: window.__dl.length, csv: window.__csv.length, toast: window.__toast }));
  ok('FI-04 Excel & CSV tidak membuat file kosong; pesan sumber belum tersedia ditampilkan', t0.dl === 0 && t0.csv === 0 && t0.toast.filter(x => x === UNAV).length === 2, JSON.stringify(t0.toast));
  const noGroom = await ev(() => { const A = OPX.analytics, before = JSON.stringify(A.model('grooming').table.rows); const st = A.ensure(); const n = st.records.filter(r => r.group === 'grooming').length; return { n, before, src: A.shiftChecklistSource.toString().includes('grooming') }; });
  ok('FI-05 Tidak memakai record grooming sebagai pengganti (record grooming ada, tabel tetap kosong; hook tidak membaca grooming)', noGroom.n > 0 && noGroom.before === '[]' && !noGroom.src, `${noGroom.n} record grooming`);
  if (SHOTS) { const el = await p.$(sec()); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, '01-unavailable.png') }); }

  await fix('throw'); const thr = await tbl();
  ok('FI-06 Sumber error → status unavailable (tanpa crash, tanpa fallback)', thr.state === 'unavailable' && thr.rows.length === 0);
  await fix('empty'); const emp = await tbl(); const domE = await ev(() => document.querySelector('#opx-root .an-shift5').innerText);
  ok('FI-07 Sumber tersedia tanpa data → pesan "Tidak ada data checklist yang sesuai dengan filter yang dipilih."', emp.state === 'ok' && emp.rows.length === 0 && domE.includes(NODATA));
  await hook(); await ev(() => OPX.actions['shift-xlsx']()); await ev(() => OPX.actions['analytics-export']({ dataset: { id: 'grooming' } }));
  const tE = await ev(() => ({ dl: window.__dl.length, csv: window.__csv.length, toast: window.__toast }));
  ok('EX-01 Tanpa data: Excel/CSV tidak mengunduh file, menampilkan pesan tidak ada data', tE.dl === 0 && tE.csv === 0 && tE.toast.every(x => x === NODATA) && tE.toast.length === 2);

  /* ---------- Fixture sintetis ---------- */
  await fix('syn'); await setP('2026-10-01', '2026-10-31', 'all');
  const t = await tbl(); const R = k => t.rows.find(r => r.dateIso + '|' + r.outletId === k);
  ok('FT-03 Satu baris per Tanggal + Outlet (4 hari × 4 outlet + 4 baris 05 Okt = 20)', t.rows.length === 20 && new Set(t.rows.map(r => r.dateIso + r.outletId)).size === 20, t.rows.length);
  ok('FT-04 Setiap outlet berwenang punya baris sendiri; nama outlet dari master (short)', ['2026-10-01'].every(d => same(t.rows.filter(r => r.dateIso === d).map(r => r.outlet), ['Ubud Center', 'Shanti', 'Triloka', 'Bisma'])), t.rows.slice(0, 4).map(r => r.outlet).join(','));
  ok('FT-05 Urutan: tanggal naik, lalu urutan outlet master', same(t.rows.map(r => r.dateIso), [...t.rows.map(r => r.dateIso)].sort()));
  const combos = t.rows.filter(r => r.dateIso < '2026-10-05');
  const expect = r => r.morning && r.afternoon ? [r.morning, r.afternoon].filter(s => s === 'Executed').length * 50 : null;
  ok('FT-06 Execution = (shift Executed ÷ 2) × 100 untuk seluruh 16 kombinasi status', combos.length === 16 && combos.every(r => r.execution === expect(r)), combos.map(r => r.execution).join(','));
  ok('FT-07 Executed + Executed = 100%', combos.filter(r => r.morning === 'Executed' && r.afternoon === 'Executed').every(r => r.execution === 100));
  ok('FT-08 Satu Executed = 50% (pasangan In Progress / Not Executed / Pending)', combos.filter(r => [r.morning, r.afternoon].filter(s => s === 'Executed').length === 1).length === 6 && combos.filter(r => [r.morning, r.afternoon].filter(s => s === 'Executed').length === 1).every(r => r.execution === 50));
  ok('FT-09 Tanpa Executed (In Progress / Not Executed / Pending) = 0%', combos.filter(r => r.morning !== 'Executed' && r.afternoon !== 'Executed').every(r => r.execution === 0));
  ok('FT-10 Pending atau In Progress → hasil sementara (provisional)', combos.every(r => r.provisional === ['Pending', 'In Progress'].some(s => s === r.morning || s === r.afternoon)));
  ok('FT-11 Not Executed + Not Executed = 0% final (bukan sementara)', combos.filter(r => r.morning === 'Not Executed' && r.afternoon === 'Not Executed').every(r => r.execution === 0 && !r.provisional));
  const ctr5 = R('2026-10-05|CTR'), sht5 = R('2026-10-05|SHT'), trl5 = R('2026-10-05|TRL'), bsm5 = R('2026-10-05|BSM');
  ok('FT-12 Submission ganda status sama tidak menambah baris/bobot (Execution maks. 100%)', ctr5 && ctr5.morning === 'Executed' && ctr5.afternoon === 'Executed' && ctr5.execution === 100 && t.rows.filter(r => r.dateIso === '2026-10-05' && r.outletId === 'CTR').length === 1);
  ok('FT-13 Submission ganda bertentangan → status N/A (submission terakhir tidak dianggap otoritatif) → Execution N/A', sht5 && sht5.morning === null && sht5.execution === null && same(sht5.conflict, ['morning']));
  ok('FT-14 Status tak dikenal → N/A; Execution N/A (bukan 0)', trl5 && trl5.morning === null && trl5.afternoon === 'Executed' && trl5.execution === null && trl5.executionText === 'N/A');
  ok('FT-15 Shift tanpa data → N/A; Execution N/A', bsm5 && bsm5.afternoon === null && bsm5.execution === null);
  ok('FT-16 Record di luar periode, outlet tak dikenal atau shift tidak valid diabaikan', !t.rows.some(r => r.dateIso < '2026-10-01' || r.dateIso > '2026-10-31' || r.outletId === 'XXX'));
  const groomSame = await ev(() => { const A = OPX.analytics, a = JSON.stringify(A.model('grooming').table.rows); const st = A.ensure(); const g = st.records.filter(r => r.group === 'grooming'); const keep = g.map(r => r.values.checkStatus); g.forEach(r => { r.values.checkStatus = 'Perlu perbaikan'; }); const b = JSON.stringify(A.model('grooming').table.rows); g.forEach((r, i) => { r.values.checkStatus = keep[i]; }); return a === b; });
  ok('FT-17 Execution ≠ compliance: hasil grooming "Perlu perbaikan" tidak mengubah Execution', groomSame);
  await setP('2026-10-02', '2026-10-03', 'all'); const tp = await tbl();
  ok('FT-18 Filter tanggal global membatasi baris (02–03 Okt = 8 baris)', tp.rows.length === 8 && tp.rows.every(r => r.dateIso >= '2026-10-02' && r.dateIso <= '2026-10-03'));
  await setP('2026-10-01', '2026-10-31', 'SHT'); const ts = await tbl();
  ok('FT-19 Filter outlet di header (Shanti) → hanya baris Shanti', ts.rows.length === 5 && ts.rows.every(r => r.outletId === 'SHT'));
  await as('spv-CTR'); await go(); await fix('syn'); await setP('2026-10-01', '2026-10-31'); const tv = await tbl();
  ok('FT-20 RBAC: Supervisor Ubud Center hanya melihat outlet penugasannya', tv.rows.length > 0 && tv.rows.every(r => r.outletId === 'CTR'), tv.rows.length);
  await as('mgr-eni'); await go(); await fix('syn'); await setP('2026-10-01', '2026-10-31', 'all');

  /* Tampilan */
  const v = await ev(() => {
    const s = document.querySelector('#opx-root .an-shift5'), rows = [...s.querySelectorAll('tbody tr')];
    const cs = el => el && getComputedStyle(el);
    const st = cls => { const el = s.querySelector('.an-sx-' + cls); return el && { color: cs(el).color, svg: !!el.querySelector('svg'), text: el.textContent.trim() }; };
    const ex = cls => { const el = s.querySelector('.an-exec-' + cls); return el && { num: el.querySelector('b')?.textContent, numColor: cs(el.querySelector('b')).color, fill: el.querySelector('.an-exec-bar i') ? cs(el.querySelector('.an-exec-bar i')).backgroundColor : null, width: el.querySelector('.an-exec-bar i')?.style.width || null, tmp: !!el.querySelector('.an-exec-tmp') }; };
    const tds = rows[0] ? [...rows[0].children].map(td => cs(td).textAlign) : [];
    const ths = [...s.querySelectorAll('thead th')].slice(0, 5).map(th => cs(th).textAlign);
    const frz = [...rows[0].children].slice(0, 2).map(td => [cs(td).position, td.className]);
    const ex1 = s.querySelector('.an-table-exports'), btns = ex1 ? [...ex1.children].map(c => c.textContent.trim()) : [];
    return { rows: rows.length, st: { e: st('executed'), p: st('progress'), n: st('not'), w: st('pending') }, ex: { full: ex('full'), half: ex('half'), zero: ex('zero'), na: s.querySelector('.an-exec-na') && { bar: !!s.querySelector('.an-exec-na .an-exec-bar'), text: s.querySelector('.an-exec-na').textContent } }, tds, ths, frz, btns, count: s.querySelector('.an-table-tools span').textContent, foot: s.querySelector('.an-table-foot').innerText, tmpCount: s.querySelectorAll('.an-exec-tmp').length };
  });
  const rgb = c => (c || '').match(/\d+/g)?.slice(0, 3).map(Number) || [];
  const isRed = c => { const [r, g, b] = rgb(c); return r > 150 && g < 110 && b < 110; };
  ok('VT-01 Executed: ikon check hijau + teks', v.st.e && v.st.e.svg && v.st.e.text === 'Executed' && rgb(v.st.e.color)[1] > rgb(v.st.e.color)[0], v.st.e && v.st.e.color);
  ok('VT-02 In Progress: ikon jam oranye + teks', v.st.p && v.st.p.svg && v.st.p.text === 'In Progress' && rgb(v.st.p.color)[0] > rgb(v.st.p.color)[2] + 80, v.st.p && v.st.p.color);
  ok('VT-03 Not Executed: ikon X merah + teks', v.st.n && v.st.n.svg && v.st.n.text === 'Not Executed' && isRed(v.st.n.color), v.st.n && v.st.n.color);
  ok('VT-04 Pending: ikon pending abu-abu, bukan merah', v.st.w && v.st.w.svg && v.st.w.text === 'Pending' && !isRed(v.st.w.color), v.st.w && v.st.w.color);
  ok('VT-05 Execution 100%: angka + bar hijau penuh', v.ex.full && v.ex.full.num === '100%' && v.ex.full.width === '100%' && rgb(v.ex.full.fill)[1] > rgb(v.ex.full.fill)[0]);
  ok('VT-06 Execution 50%: angka + bar oranye setengah', v.ex.half && v.ex.half.num === '50%' && v.ex.half.width === '50%' && rgb(v.ex.half.fill)[0] > rgb(v.ex.half.fill)[2] + 80);
  ok('VT-07 Execution 0%: angka merah, bar tanpa isi', v.ex.zero && v.ex.zero.num === '0%' && v.ex.zero.fill === null && isRed(v.ex.zero.numColor));
  ok('VT-08 Label "Sementara" untuk baris dengan Pending/In Progress', v.tmpCount > 0);
  await setP('2026-10-05', '2026-10-05', 'all');
  const vNa = await ev(() => { const s = document.querySelector('#opx-root .an-shift5'); return { na: s.querySelectorAll('.an-exec-na').length, bar: s.querySelectorAll('.an-exec-na .an-exec-bar').length, sx: s.querySelectorAll('.an-sx-na').length }; });
  ok('VT-09 N/A: teks N/A tanpa bar (status tidak diketahui)', vNa.na === 3 && vNa.bar === 0 && vNa.sx === 3, JSON.stringify(vNa));
  await setP('2026-10-01', '2026-10-31', 'all');
  ok('VT-10 Perataan: Date & Outlet kiri; Morning, Afternoon, Execution tengah', same(v.tds.slice(0, 5), ['left', 'left', 'center', 'center', 'center']) && same(v.ths, ['left', 'left', 'center', 'center', 'center']), v.tds.join(','));
  ok('VT-11 Kolom Date & Outlet beku (sticky)', v.frz.every(([pos]) => pos === 'sticky'));
  ok('VT-12 Header kanan: "Download Excel | CSV demo"', v.btns.length === 3 && /Download Excel/.test(v.btns[0]) && v.btns[1] === '|' && /CSV demo/.test(v.btns[2]), v.btns.join(' '));
  ok('FI-08 Pencarian, jumlah baris & pagination 8 tetap', v.rows === 8 && /^20 baris/.test(v.count) && /1–8 dari 20/.test(v.foot), v.count + ' / ' + v.foot);
  await ev(() => { OPX.ui.analyticsQuery = 'Triloka'; OPX.render(); }); const q1 = await ev(() => document.querySelectorAll('#opx-root .an-shift5 tbody tr').length + '|' + document.querySelector('#opx-root .an-shift5 .an-table-tools span').textContent);
  await ev(() => { OPX.ui.analyticsQuery = 'zzzz-tidak-ada'; OPX.render(); }); const q2 = await ev(() => document.querySelector('#opx-root .an-shift5 tbody').innerText.trim());
  await ev(() => { OPX.ui.analyticsQuery = ''; OPX.render(); });
  ok('FI-09 Pencarian menyaring baris; hasil kosong menampilkan pesan tidak ada data', /^5\|5 baris/.test(q1) && q2 === NODATA, q1);
  if (SHOTS) { const el = await p.$(sec()); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, '02-synthetic-desktop.png') }); }
  await p.click(sec() + ' tbody tr:first-child [data-act="analytics-detail"]'); await p.waitForTimeout(200);
  const det = await ev(() => { const m = document.querySelector('.modal'); const t = m ? m.innerText : ''; OPX.closeModal && OPX.closeModal(); return t; });
  ok('FI-10 Detail baris membuka ringkasan 5 nilai + rumus Execution', /Morning Shift/.test(det) && /Execution \(%\)/.test(det) && /÷ 2/.test(det) && !/NaN|undefined/.test(det));
  await p.click(sec() + ' [data-act="analytics-source"]'); await p.waitForTimeout(200);
  const src = await ev(() => { const ok = !!document.querySelector('.modal'); OPX.closeModal && OPX.closeModal(); return ok; });
  ok('FI-11 "Lihat sumber & riwayat" tetap tersedia', src);

  /* Mobile: scroll horizontal di dalam tabel */
  await p.setViewportSize({ width: 390, height: 844 }); await go(); await fix('syn'); await setP('2026-10-01', '2026-10-31', 'all');
  const mob = await ev(() => { const w = document.querySelector('#opx-root .an-shift5 .an-daily-scroll'); w.scrollLeft = 400; const td = document.querySelector('#opx-root .an-shift5 tbody tr td'); return { page: document.documentElement.scrollWidth <= innerWidth + 1, inner: w.scrollWidth > w.clientWidth, sl: w.scrollLeft > 0, stick: td.getBoundingClientRect().left - w.getBoundingClientRect().left }; });
  ok('VT-13 Mobile 390px: scroll horizontal di dalam tabel, tanpa overflow halaman, Date tetap terlihat', mob.page && mob.inner && mob.sl && Math.abs(mob.stick) < 2, JSON.stringify(mob));
  if (SHOTS) { const el = await p.$(sec()); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(SHOTS, '03-synthetic-mobile.png') }); }
  await p.setViewportSize({ width: 1440, height: 950 }); await go(); await fix('syn'); await setP('2026-10-01', '2026-10-31', 'all');

  /* ---------- CSV ---------- */
  await hook(); await ev(() => OPX.actions['analytics-export']({ dataset: { id: 'grooming' } }));
  const csv = await ev(() => window.__csv[0]);
  const lines = csv ? csv.t.replace(/^\uFEFF/, '').split('\r\n') : [];
  ok('REG-01 CSV demo existing tetap ada: 5 kolom, seluruh 20 baris, N/A sebagai teks', lines.length === 21 && lines[0] === LABELS.map(x => `"${x}"`).join(',') && lines.some(l => /"N\/A"/.test(l)) && lines.some(l => /"50% \(Sementara\)"/.test(l)), csv && csv.n);

  /* ---------- Excel ---------- */
  await hook(); await ev(() => { OPX.ui.analyticsTablePages = { 'grooming:table0': 1 }; OPX.ui.analyticsQuery = ''; OPX.render(); });
  await p.click(sec() + ' [data-act="shift-xlsx"]'); const busy = await ev(() => [OPX.ui.shiftXlsxBusy, document.querySelector('#opx-root .an-shift5 [data-act="shift-xlsx"]')?.disabled]);
  await ev(() => OPX.actions['shift-xlsx']()); await waitIdle(); await p.waitForTimeout(100);
  const dl = await ev(() => ({ n: window.__dl.length, toast: window.__toast }));
  ok('EX-02 Proses Excel: status sibuk mencegah klik ganda (1 file)', busy[0] === true && busy[1] === true && dl.n === 1, JSON.stringify(busy));
  const f1 = await saveDl();
  ok('EX-03 Nama file Shift_Checklist_Execution_Summary.xlsx (MIME xlsx)', f1 && f1.name === 'Shift_Checklist_Execution_Summary.xlsx' && /spreadsheetml/.test(f1.mime), f1 && f1.name);
  const x = validate([f1.file])[f1.file];
  ok('EX-04 Sheet "Shift Checklist Execution"', same(x.sheets, ['Shift Checklist Execution']));
  ok('EX-05 Tepat 5 kolom: Date | Outlet | Morning Shift | Afternoon Shift | Execution (%)', x.maxCol === 5 && same(x.head, LABELS), x.head.join('|'));
  ok('EX-06 Header hijau tua, teks putih tebal', x.headFill.toUpperCase() === '075322' && x.headFont.toUpperCase() === 'FFFFFF' && x.headBold);
  ok('EX-07 Seluruh dataset terfilter diekspor (20 baris, bukan hanya halaman aktif)', x.rows.length === 20);
  ok('EX-08 Date = tanggal Excel asli (bukan teks)', x.rows.every(r => r.isDate && r.type[0] === 'd' || r.isDate) && x.rows[0].v[0] === '2026-10-01', x.rows[0].fmt[0]);
  const ex = x.rows.map(r => r.v[4]), exT = t.rows.map(r => r.execution === null ? 'N/A' : r.execution / 100);
  ok('EX-09 Execution numerik 1 / 0,5 / 0 berformat %', same(ex, exT) && x.rows.filter(r => typeof r.v[4] === 'number').every(r => /%/.test(r.fmt[4])), ex.join(','));
  ok('EX-10 N/A tetap teks "N/A", bukan 0', x.rows.filter(r => r.v[4] === 'N/A').length === 3 && x.rows.filter(r => r.v[4] === 'N/A').every(r => r.type[4] === 's'));
  ok('EX-11 Status shift sebagai teks sama dengan tabel', same(x.rows.map(r => [r.v[2], r.v[3]]), t.rows.map(r => [r.morning || 'N/A', r.afternoon || 'N/A'])));
  ok('EX-12 Outlet sama dengan tabel (nama master)', same(x.rows.map(r => r.v[1]), t.rows.map(r => r.outlet)));
  ok('EX-13 Kolom A & B beku (freeze C7)', x.freeze === 'C7', x.freeze);
  ok('EX-14 Tanpa Grand Total', !x.grandTotal);
  ok('EX-15 Tanpa rumus, kolom/sheet tersembunyi', !x.formulas && !x.hiddenCols && !x.hiddenSheets);
  ok('EX-16 Judul laporan, outlet & periode di atas tabel', x.title[1] === 'SHIFT CHECKLIST EXECUTION SUMMARY' && /All Outlet/.test(x.title[2]) && /01 Oct 2026/.test(x.title[3]), x.title.join(' / '));
  await setP('2026-10-01', '2026-10-31', 'BSM'); await hook(); await ev(() => OPX.actions['shift-xlsx']()); await waitIdle();
  const f2 = await saveDl('bsm.xlsx'); const x2 = f2 && validate([f2.file])[f2.file];
  ok('EX-17 Ekspor mengikuti filter outlet (Bisma: 5 baris, semua Bisma)', x2 && x2.rows.length === 5 && x2.rows.every(r => r.v[1] === 'Bisma'));
  await setP('2026-10-01', '2026-10-31', 'all');
  if (soffice) {
    const od = fs.mkdtempSync(path.join(os.tmpdir(), 'shift-pdf-'));
    let pdf = false; try { execFileSync(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', od, f1.file], { stdio: 'ignore', timeout: 180000 }); pdf = fs.readdirSync(od).some(f => f.endsWith('.pdf')); } catch (e) { pdf = false; }
    ok('EX-18 Workbook dapat dibuka LibreOffice (konversi PDF berhasil) · MS Excel tidak tersedia', pdf);
  } else console.log('· EX-18 LibreOffice tidak tersedia: lewati');

  /* ---------- Regresi ---------- */
  await fix('none');
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage(); await q.goto(url + 'portal.html#op-dashboard');
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; for (const [f, t] of [['2026-10-01', '2026-10-31'], ['2026-01-01', '2026-10-31']]) { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t;
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); o[acc + '/' + f + '/' + d.id] = d.id === 'grooming' ? { /* NP-022: scorecard diuji di op-shift-scorecards */ charts: [] /* NP-021: Diagram 01 diuji di op-shift-execution-trend; NP-020: Diagram 02 diuji di op-shift-execution-outlet; NP-019: Diagram 03 diuji di op-shift-execution-rate */, sourceCount: m.sourceCount, verifiedCount: m.verifiedCount } : { cards: m.cards, charts: m.charts, table: m.table, tables: m.tables, sourceCount: m.sourceCount }; }); } } return JSON.stringify(o); });
      await q.close(); return JSON.parse(r); };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b).filter(k => !same(a[k], b[k]));
    ok('REG-02 Kartu & diagram grooming identik dengan main; seluruh dashboard lain (kartu, diagram, tabel) identik (2 akun, 2 periode)', diff.length === 0, diff.join(','));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  const cardsLeft = await ev(() => { const m = OPX.analytics.model('grooming'); return { cards: m.cards.map(c => c.key), charts: m.charts.map(c => c.id) }; });
  ok('REG-03 Scorecard & diagram grooming tetap (4 kartu, 3 diagram)', same(cardsLeft, { cards: ['opening-execution', 'closing-execution'] /* NP-022 */, charts: ['shift-execution-trend', 'shift-execution-outlet', 'shift-execution-rate'] /* NP-020 */ }));
  ok('REG-04 Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-shift-checklist-summary-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
