/* HAWK Operational · NP-HAWK-OP-DASHBOARD-014 v1.0 · Download Excel DAILY REVENUE PERFORMANCE (PIC Tika). DATA DEMO.
   Aji 18 Des 2026 "oke" = G1–G11 sesuai rekomendasi audit.
   Read-only: hanya membaca A.model('revenue').table (variant 'daily': filter global, lingkup akun, 1 tanggal = 1 baris; sama dengan tabel & CSV).
   Semua baris dalam filter diekspor (tidak dipotong pencarian/halaman). 10 kolom data, tanpa Detail, tanpa Grand Total.
   Tanpa library baru (HLX.xlsxReport), tanpa rumus, sheet/kolom tersembunyi, atau tautan eksternal. */
(function () {
  'use strict';
  const H = window.OPX, A = H.analytics;
  const ID = 'revenue';
  const EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const GREEN = '075322', WHITE = 'FFFFFF', ALT = 'F6F8F5', GREY = '6B7064', OK = '1F6A35', LOW = 'B53F3E';
  const DATE_FMT = 'dd mmm yyyy', IDR = '"Rp"#,##0;[Red]-"Rp"#,##0', PCT = '0.0%', INT = '#,##0';
  const MSG = { busy: 'Preparing Excel...', empty: 'Belum ada data revenue pada periode ini.', error: 'Gagal menyiapkan file Excel.', denied: 'Ekspor di luar lingkup akun ini.' };
  const WIDTHS = [18, 20, 22, 20, 22, 22, 22, 18, 14, 20];

  const canExport = () => H.has('analytics') && !!A.canViewDashboard && A.canViewDashboard(ID);
  const period = () => ({ from: H.ui.analyticsFrom || '2026-10-01', to: H.ui.analyticsTo || '2026-10-31' });
  const parts = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const isMonth = p => { const a = parts(p.from), b = parts(p.to); return a && b && a.y === b.y && a.m === b.m && a.d === 1 && b.d === lastDay(b.y, b.m) ? a : null; };
  const periodFile = p => { const k = isMonth(p); return k ? `${EN[k.m - 1]}_${k.y}` : `${String(p.from).replace(/-/g, '')}-${String(p.to).replace(/-/g, '')}`; };
  const periodText = p => { const k = isMonth(p), r = `${A.docDate(p.from)} – ${A.docDate(p.to)}`; return k ? `${EN[k.m - 1]} ${k.y} (${r})` : r; };
  const outletName = () => H.state.outletId === 'all' ? 'All Outlet' : (H.outlets.find(o => o.id === H.state.outletId)?.short || H.state.outletId);
  const outletFile = () => outletName().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const fileName = (p = period()) => `Daily_Revenue_Performance_${outletFile()}_${periodFile(p)}.xlsx`;
  /* tanggal ISO → nomor seri Excel (UTC, tanpa pergeseran zona waktu) */
  const serial = iso => { const p = parts(iso); return p ? (Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(1899, 11, 30)) / 86400000 : null; };
  const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);

  function workbookRows(t, p) {
    const cols = t.columns;
    const head = { b: true, color: WHITE, fill: GREEN, border: true, align: 'center', valign: 'center', wrap: true };
    const cell = (c, r, ri) => {
      const base = { border: true, sz: 10, valign: 'center', align: c.unit ? 'right' : 'left' };
      if (ri % 2) base.fill = ALT;
      if (c.key === 'date') { const n = serial(r.dateIso); return n === null ? { v: '—', t: 'text', xs: base } : { v: n, xs: { ...base, align: 'left', numFmt: DATE_FMT } }; }
      const v = num(r[c.key]);
      if (v === null) return { v: c.na || '—', t: 'text', xs: { ...base, align: 'center', color: GREY } };
      if (c.unit === 'pct1') return { v: v / 100, xs: { ...base, numFmt: PCT, b: true, color: v >= 100 ? OK : LOW } };
      if (c.unit === 'int') return { v: Math.round(v), xs: { ...base, numFmt: INT, align: 'center' } };
      return { v: Math.round(v), xs: { ...base, numFmt: IDR, b: !!c.strong } };
    };
    return [
      [{ v: 'JAENS SPA', xs: { b: true, sz: 16, color: GREEN } }],
      [{ v: 'DAILY REVENUE PERFORMANCE REPORT', xs: { b: true, sz: 13 } }],
      [{ v: `Outlet: ${H.state.outletId === 'all' ? 'All Outlet' : (H.outlets.find(o => o.id === H.state.outletId)?.name || H.state.outletId)}`, xs: { sz: 10, color: GREY } }],
      [{ v: `Period: ${periodText(p)}`, xs: { sz: 10, color: GREY } }],
      [],
      cols.map(c => ({ v: c.label, xs: head })),
      ...t.rows.map((r, ri) => cols.map(c => cell(c, r, ri))),
    ];
  }

  function build() {
    if (!canExport()) return { error: 'denied' };
    const t = A.model(ID).table, p = period();
    if (!t || t.variant !== 'daily' || !t.columns || t.columns.length !== 10 || !(t.rows || []).length) return { error: 'empty' };
    const rows = workbookRows(t, p);
    const bytes = window.HLX.xlsxReport([{ name: 'Daily Revenue', rows, widths: WIDTHS, heights: { 6: 30 }, freeze: { col: 1, row: 6 } }]);
    return { bytes, name: fileName(p), count: t.rows.length };
  }
  H.dailyRevExcel = { build, fileName, periodFile, canExport, MSG, WIDTHS };

  H.actions['daily-rev-xlsx'] = () => {
    if (H.ui.dailyRevXlsxBusy) return; /* cegah permintaan ganda */
    if (!canExport()) return H.toast(MSG.denied);
    const t = A.model(ID).table;
    if (!t || !(t.rows || []).length) return H.toast(MSG.empty);
    H.ui.dailyRevXlsxBusy = true; H.render();
    setTimeout(() => {
      let msg;
      try {
        const r = build();
        if (r.error) msg = MSG[r.error];
        else { window.HLX.download(r.name, r.bytes, window.HLX.XLSX_MIME); msg = `File Excel disiapkan untuk diunduh: ${r.name}`; }
      } catch (e) { console.warn('[daily-rev-xlsx]', e); msg = MSG.error; }
      H.ui.dailyRevXlsxBusy = false; H.render(); H.toast(msg);
    }, 30);
  };
})();
