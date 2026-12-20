/* HAWK Operational · NP-HAWK-OP-DASHBOARD-016 v1.0 · Download Excel Waste & Accuracy (PIC Tika). DATA DEMO.
   Dua workbook terpisah: TRACKING WASTE (A.model('waste').tables[0], 10 kolom) dan ACCURACY STOCK OPNAME (tables[1], 7 kolom).
   Read-only: membaca model yang sama dengan tabel & CSV (filter global, lingkup akun, data terverifikasi). Semua baris dalam filter diekspor
   (tidak dipotong pencarian/halaman). Tanpa Detail, Grand Total, subtotal, rumus, sheet/kolom tersembunyi atau tautan eksternal.
   Angka disimpan numerik: Rupiah penuh, persen sebagai pecahan (1,50% → 0,015), GAP sebagai poin persen (−2,00 pp → −2), Bulan = tanggal Excel. */
(function () {
  'use strict';
  const H = window.OPX, A = H.analytics;
  const ID = 'waste';
  const EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const GREEN = '075322', WHITE = 'FFFFFF', ALT = 'F6F8F5', GREY = '6B7064', RED = 'B53F3E', OK = '1F6A35';
  const MONTH_FMT = 'yyyy-mm', IDR = '"Rp"#,##0;[Red]-"Rp"#,##0', PCT = '0.00%', PP = '+0.00" pp";-0.00" pp";0.00" pp"';
  const MSG = { busy: 'Preparing Excel...', empty: 'Tidak ada data untuk diunduh', error: 'Gagal menyiapkan file Excel', denied: 'Ekspor di luar lingkup akun ini.' };
  const SPECS = {
    tracking: { index: 0, cols: 10, title: 'TRACKING WASTE REPORT', sheet: 'Tracking Waste', file: 'Tracking_Waste', busy: 'wasteXlsxBusy', act: 'waste-xlsx', widths: [18, 12, 20, 18, 12, 20, 18, 12, 20, 12] },
    accuracy: { index: 1, cols: 7, title: 'ACCURACY STOCK OPNAME REPORT', sheet: 'Accuracy Stock Opname', file: 'Accuracy_Stock_Opname', busy: 'accuracyXlsxBusy', act: 'accuracy-xlsx', widths: [18, 12, 18, 18, 18, 16, 16] }
  };

  const canExport = () => H.has('analytics') && !!A.canViewDashboard && A.canViewDashboard(ID);
  const period = () => ({ from: H.ui.analyticsFrom || '2026-10-01', to: H.ui.analyticsTo || '2026-10-31' });
  const parts = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const isMonth = p => { const a = parts(p.from), b = parts(p.to); return a && b && a.y === b.y && a.m === b.m && a.d === 1 && b.d === lastDay(b.y, b.m) ? a : null; };
  const periodFile = p => { const k = isMonth(p); return k ? `${EN[k.m - 1]}_${k.y}` : `${String(p.from).replace(/-/g, '')}-${String(p.to).replace(/-/g, '')}`; };
  const periodText = p => { const k = isMonth(p), r = `${A.docDate(p.from)} – ${A.docDate(p.to)}`; return k ? `${EN[k.m - 1]} ${k.y} (${r})` : r; };
  const outletShort = () => H.state.outletId === 'all' ? 'All Outlet' : (H.outlets.find(o => o.id === H.state.outletId)?.short || H.state.outletId);
  const outletFull = () => H.state.outletId === 'all' ? 'All Outlet' : (H.outlets.find(o => o.id === H.state.outletId)?.name || H.state.outletId);
  const outletFile = () => outletShort().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const fileName = (kind, p = period()) => `${SPECS[kind].file}_${outletFile()}_${periodFile(p)}.xlsx`;
  /* 'YYYY-MM' → nomor seri Excel tanggal 1 bulan tsb (UTC, tanpa pergeseran zona waktu) */
  const monthSerial = ym => { const m = /^(\d{4})-(\d{2})$/.exec(ym || ''); return m ? (Date.UTC(+m[1], +m[2] - 1, 1) - Date.UTC(1899, 11, 30)) / 86400000 : null; };
  const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  const tableOf = kind => (A.model(ID).tables || [])[SPECS[kind].index];

  function workbookRows(kind, t, p) {
    const head = { b: true, color: WHITE, fill: GREEN, border: true, align: 'center', valign: 'center', wrap: true };
    const cell = (c, r, ri) => {
      const base = { border: true, sz: 10, valign: 'center', align: c.unit ? 'right' : 'left' };
      if (ri % 2) base.fill = ALT;
      if (c.key === 'month') { const n = monthSerial(r.month); return n === null ? { v: 'N/A', t: 'text', xs: base } : { v: n, xs: { ...base, numFmt: MONTH_FMT } }; }
      if (!c.unit) return { v: String(r[c.key] ?? 'N/A'), t: 'text', xs: base }; /* teks (Outlet): quotePrefix otomatis bila mirip rumus */
      const v = num(r[c.key]);
      if (v === null) return { v: c.na || 'N/A', t: 'text', xs: { ...base, align: 'right', color: GREY } }; /* kosong tetap N/A, bukan 0 */
      if (c.unit === 'pct2') return { v: v / 100, xs: { ...base, numFmt: PCT, b: !!c.strong } }; /* 1,5% → 0,015 (presisi penuh) */
      if (c.unit === 'pp') return { v, xs: { ...base, numFmt: PP, b: true, color: v < 0 ? RED : OK } }; /* poin persen, bukan format % */
      return { v, xs: { ...base, numFmt: IDR, b: !!c.strong } };
    };
    return [
      [{ v: 'JAENS SPA', xs: { b: true, sz: 16, color: GREEN } }],
      [{ v: SPECS[kind].title, xs: { b: true, sz: 13 } }],
      [{ v: `Outlet: ${outletFull()}`, xs: { sz: 10, color: GREY } }],
      [{ v: `Period: ${periodText(p)}`, xs: { sz: 10, color: GREY } }],
      [],
      t.columns.map(c => ({ v: c.label, xs: head })),
      ...t.rows.map((r, ri) => t.columns.map(c => cell(c, r, ri))),
    ];
  }

  function build(kind) {
    const spec = SPECS[kind];
    if (!spec) return { error: 'error' };
    if (!canExport()) return { error: 'denied' };
    const t = tableOf(kind), p = period();
    if (!t || t.variant !== 'daily' || !t.columns || t.columns.length !== spec.cols || !(t.rows || []).length) return { error: 'empty' };
    const bytes = window.HLX.xlsxReport([{ name: spec.sheet, rows: workbookRows(kind, t, p), widths: spec.widths, heights: { 6: 32 }, freeze: { col: 2, row: 6 } }]);
    return { bytes, name: fileName(kind, p), count: t.rows.length };
  }

  function run(kind) {
    const spec = SPECS[kind];
    if (H.ui[spec.busy]) return; /* cegah permintaan ganda */
    if (!canExport()) return H.toast(MSG.denied);
    const t = tableOf(kind);
    if (!t || !(t.rows || []).length) return H.toast(MSG.empty);
    H.ui[spec.busy] = true; H.render();
    setTimeout(() => {
      let msg;
      try {
        const r = build(kind);
        if (r.error) msg = MSG[r.error];
        else { window.HLX.download(r.name, r.bytes, window.HLX.XLSX_MIME); msg = `File Excel disiapkan untuk diunduh: ${r.name}`; }
      } catch (e) { console.warn('[' + spec.act + ']', e); msg = MSG.error; }
      H.ui[spec.busy] = false; H.render(); H.toast(msg);
    }, 30);
  }

  const api = kind => ({ build: () => build(kind), fileName: p => fileName(kind, p), periodFile, canExport, MSG, WIDTHS: SPECS[kind].widths });
  H.wasteExcel = api('tracking');
  H.accuracyExcel = api('accuracy');
  H.actions['waste-xlsx'] = () => run('tracking');
  H.actions['accuracy-xlsx'] = () => run('accuracy');
})();
