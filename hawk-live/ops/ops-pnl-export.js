/* HAWK Operational · NP-HAWK-OP-DASHBOARD-012 v1.1 · Download Excel PNL Summary Table (PIC Tika). DATA DEMO / SIMULASI.
   Keputusan E1–E8 disetujui Aji 15 Des 2026 18:18 WITA ("oke"):
   E1 HLX.xlsxReport diperluas opt-in (freeze kolom+baris, gaya xs), tanpa library baru; E2 format "Rp"#,##0, negatif merah;
   E3 nilai tidak tersedia = teks N/A (bukan 0), Grand Total tidak lengkap = N/A + penjelasan di catatan;
   E4 label DATA DEMO di baris info outlet & catatan, nama file mengikuti pola NP; E5 nama file per bulan/tahun/rentang;
   E6 tanpa data terverifikasi → file tidak dibuat; E7 tombol hijau tua kanan CSV + status proses/gagal; E8 PR ke main Hawk-Preview.
   Read-only: hanya membaca A.model('pnl').table (dataset, filter, lingkup akun & Grand Total yang sama dengan dashboard dan CSV).
   Tidak ada rumus Excel, sheet/kolom tersembunyi, atau tautan eksternal. Tidak menulis state data. */
(function () {
  'use strict';
  const H = window.OPX, A = H.analytics;
  const ID = 'pnl';
  const EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const NOTE = 'Rincian pengeluaran menampilkan kategori biaya dalam lingkup kontrol operasional. Total Expenses dan Net Profit bersumber dari data resmi Finance.';
  const DEMO = 'DATA DEMO / SIMULASI – bukan data resmi Finance';
  const IDR = '"Rp"#,##0;[Red]-"Rp"#,##0';
  const GREEN = '075322', WHITE = 'FFFFFF', ALT = 'F6F8F5', FIN = 'EEF4EC', FIN_ALT = 'E6EFE3', TOTAL = 'DCEAD7', TOTAL_FIN = 'CFE2C9', GREY = '6B7064';
  const MSG = { busy: 'Preparing Excel…', empty: 'Belum ada data terverifikasi untuk outlet dan periode ini. File Excel tidak dibuat.', error: 'File Excel gagal dibuat. Silakan coba lagi.', denied: 'Ekspor di luar lingkup akun ini.' };

  const canExport = () => H.has('analytics') && !!A.canViewDashboard && A.canViewDashboard(ID);
  const period = () => ({ from: H.ui.analyticsFrom || '2026-10-01', to: H.ui.analyticsTo || '2026-10-31' });
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const parts = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
  const dmy = iso => { const p = parts(iso); return p ? `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.y}` : '—'; };
  /* E5: bulan penuh → October_2026; 1 Jan–31 Des → 2026; selain itu rentang tanggal */
  const periodKind = ({ from, to }) => { const a = parts(from), b = parts(to); if (!a || !b) return { kind: 'range' };
    if (a.y === b.y && a.m === 1 && a.d === 1 && b.m === 12 && b.d === 31) return { kind: 'year', y: a.y };
    if (a.y === b.y && a.m === b.m && a.d === 1 && b.d === lastDay(b.y, b.m)) return { kind: 'month', y: a.y, m: a.m };
    return { kind: 'range' }; };
  const periodFile = p => { const k = periodKind(p); return k.kind === 'month' ? `${EN[k.m - 1]}_${k.y}` : k.kind === 'year' ? String(k.y) : `${p.from}_to_${p.to}`; };
  const periodText = p => { const k = periodKind(p); const r = `${dmy(p.from)} – ${dmy(p.to)}`; return k.kind === 'month' ? `${EN[k.m - 1]} ${k.y} (${r})` : k.kind === 'year' ? `Year ${k.y} (${r})` : r; };
  const clean = s => String(s || '').normalize('NFKD').replace(/[^\w\s-]/g, ' ').replace(/[\s-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  /* outlet di nama file & metadata hanya dari baris yang memang ada di lingkup akun (tidak pernah outlet lain) */
  const outletScope = rows => { const names = rows.map(r => r.outlet); const all = H.state.outletId === 'all' && names.length > 1;
    return { file: all ? 'All_Outlet' : names.length === 1 ? clean(names[0]) : clean(names.join(' ')), text: all ? `All Outlet (${names.join(', ')})` : names.join(', ') }; };
  const fileName = (rows, p = period()) => `PNL_Summary_${outletScope(rows).file}_${periodFile(p)}.xlsx`;
  const hasData = t => (t.rows || []).some(r => t.columns.slice(1).some(c => Number.isFinite(r[c.key]) && r[c.key] !== null));

  /* Baris workbook (sel HLX.xlsxReport). Nilai angka tetap presisi penuh; tidak ada rumus. */
  function workbookRows(t, p, generated) {
    const cols = t.columns, n = cols.length, fin = c => !!c.finance;
    const head = { b: true, color: WHITE, fill: GREEN, border: true, align: 'center', valign: 'center', wrap: true };
    const cell = (c, v, ri, total) => {
      const base = { border: true, sz: 10 }, bg = total ? (fin(c) ? TOTAL_FIN : TOTAL) : fin(c) ? (ri % 2 ? FIN_ALT : FIN) : (ri % 2 ? ALT : null);
      if (bg) base.fill = bg; if (total || fin(c)) base.b = true;
      if (!c.unit) return { v, xs: { ...base, align: 'left' } };
      if (v === null || v === undefined || !Number.isFinite(Number(v))) return { v: 'N/A', t: 'text', xs: { ...base, align: 'right', color: GREY } };
      return { v: Number(v), xs: { ...base, align: 'right', numFmt: IDR } };
    };
    const scope = outletScope(t.rows);
    const rows = [
      [{ v: 'JAENS SPA', xs: { b: true, sz: 16, color: GREEN } }],
      [{ v: 'PROFIT & LOSS SUMMARY REPORT', xs: { b: true, sz: 13 } }],
      [{ v: `Reporting Period: ${periodText(p)}`, xs: { sz: 10, color: GREY } }],
      [{ v: `Outlet: ${scope.text} · Currency: IDR · ${DEMO}`, xs: { sz: 10, color: GREY } }],
      [],
      cols.map(c => ({ v: c.label, xs: head })),
      ...t.rows.map((r, ri) => cols.map(c => cell(c, r[c.key], ri, false))),
      cols.map(c => cell(c, c.key === cols[0].key ? 'GRAND TOTAL' : t.totalRow[c.key], 0, true)),
      [],
    ];
    const note = { sz: 9, i: true, color: GREY, wrap: true, valign: 'top' };
    const inc = (t.totalIncomplete || []).map(k => cols.find(c => c.key === k)?.label).filter(Boolean);
    rows.push([{ v: NOTE, xs: note }]);
    if (inc.length) rows.push([{ v: `Data belum lengkap pada sebagian outlet untuk kolom ${inc.join(', ')}; Grand Total kolom tersebut ditulis N/A (tidak dihitung ulang).`, xs: note }]);
    rows.push([{ v: `${DEMO}. Dibuat ${generated} · HAWK Operational · Dashboard Kinerja / Profit & Loss.`, xs: note }]);
    const first = rows.length - (inc.length ? 3 : 2);
    const merges = []; for (let r = first; r <= rows.length; r++) merges.push(`A${r}:${colName(n - 1)}${r}`);
    const heights = { 6: 32 }; for (let r = first; r <= rows.length; r++) heights[r] = 26;
    return { rows, merges, heights, widths: cols.map((c, i) => i === 0 ? 18 : i === 1 ? 17 : fin(c) ? 17 : 14) };
  }
  const colName = i => { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

  /* Membangun file dari model saat tombol ditekan (filter & lingkup tertangkap di saat itu). */
  function build() {
    if (!canExport()) return { error: 'denied' };
    const t = A.model(ID).table, p = period();
    if (!t || !t.columns || t.columns.length !== 21 || !hasData(t)) return { error: 'empty' };
    const wb = workbookRows(t, p, window.HLX.nowWita ? window.HLX.nowWita() : new Date().toISOString());
    const bytes = window.HLX.xlsxReport([{ name: 'PNL Summary', rows: wb.rows, widths: wb.widths, heights: wb.heights, merges: wb.merges, freeze: { col: 2, row: 6 } }]);
    return { bytes, name: fileName(t.rows, p), period: p };
  }
  H.pnlExcel = { build, fileName, periodFile, canExport, MSG };

  H.actions['pnl-xlsx'] = () => {
    if (H.ui.pnlXlsxBusy) return; /* cegah permintaan ganda */
    if (!canExport()) return H.toast(MSG.denied);
    H.ui.pnlXlsxBusy = true; H.render();
    setTimeout(() => {
      let msg;
      try {
        const r = build();
        if (r.error) msg = MSG[r.error];
        else { window.HLX.download(r.name, r.bytes, window.HLX.XLSX_MIME); msg = `File Excel disiapkan untuk diunduh: ${r.name}`; }
      } catch (e) { console.warn('[pnl-xlsx]', e); msg = MSG.error; }
      H.ui.pnlXlsxBusy = false; H.render(); H.toast(msg);
    }, 30);
  };
})();
