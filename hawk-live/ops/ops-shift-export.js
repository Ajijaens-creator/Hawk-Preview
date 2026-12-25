/* HAWK Operational · NP-HAWK-OP-DASHBOARD-018 v1.0 · Download Excel SHIFT CHECKLIST EXECUTION SUMMARY (D13 Operational Control, PIC Tika).
   Read-only: membaca A.model('grooming').table (tabel yang sama dengan layar & CSV: filter global, lingkup outlet akun, RBAC dashboard).
   Seluruh baris dalam filter diekspor (tidak dipotong pencarian/halaman). 5 kolom: Date | Outlet | Morning Shift | Afternoon Shift | Execution (%).
   Date = tanggal Excel asli; Execution disimpan 1 / 0,5 / 0 (format %); N/A tetap teks (bukan 0). Tanpa Grand Total, rumus, sheet/kolom tersembunyi.
   Bila sumber checklist belum tersedia / tidak ada data → tidak ada file kosong, hanya pesan. Memakai HLX.xlsxReport (tanpa dependency baru). */
(function () {
  'use strict';
  const H = window.OPX, A = H.analytics;
  const ID = 'grooming', FILE = 'Shift_Checklist_Execution_Summary.xlsx', SHEET = 'Shift Checklist Execution';
  const GREEN = '075322', WHITE = 'FFFFFF', ALT = 'F6F8F5', GREY = '6B7064', RED = 'B53F3E', OK = '1F6A35', ORANGE = 'B26A00';
  const DATE_FMT = 'dd mmm yyyy', PCT = '0%', WIDTHS = [16, 18, 20, 20, 18];
  const STATUS_COLOR = { 'Executed': OK, 'In Progress': ORANGE, 'Not Executed': RED, 'Pending': GREY };
  const MSG = { busy: 'Preparing Excel...', error: 'Gagal menyiapkan file Excel', denied: 'Ekspor di luar lingkup akun ini.' };

  const canExport = () => H.has('analytics') && !!A.canViewDashboard && A.canViewDashboard(ID);
  const period = () => ({ from: H.ui.analyticsFrom || '2026-10-01', to: H.ui.analyticsTo || '2026-10-31' });
  const outletFull = () => H.state.outletId === 'all' ? 'All Outlet' : (H.outlets.find(o => o.id === H.state.outletId)?.name || H.state.outletId);
  const dateSerial = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000 : null; };
  const tableOf = () => A.model(ID).table;
  const emptyMsg = t => (t && t.csvEmptyMsg) || A.SHIFT_SOURCE_UNAVAILABLE;

  function workbookRows(t, p) {
    const head = { b: true, color: WHITE, fill: GREEN, border: true, align: 'center', valign: 'center', wrap: true };
    const cell = (c, r, ri) => {
      const base = { border: true, sz: 10, valign: 'center', align: c.align || 'left' };
      if (ri % 2) base.fill = ALT;
      if (c.key === 'date') { const n = dateSerial(r.dateIso); return n === null ? { v: 'N/A', t: 'text', xs: base } : { v: n, xs: { ...base, numFmt: DATE_FMT } }; }
      if (c.shift) { const v = r[c.key]; return v ? { v, t: 'text', xs: { ...base, b: true, color: STATUS_COLOR[v] || GREY } } : { v: 'N/A', t: 'text', xs: { ...base, color: GREY } }; }
      if (c.exec) {
        const v = r.execution;
        if (v === null || v === undefined || !Number.isFinite(Number(v))) return { v: 'N/A', t: 'text', xs: { ...base, color: GREY } };
        const n = Number(v);
        return { v: n / 100, xs: { ...base, numFmt: PCT, b: true, color: n >= 100 ? OK : n >= 50 ? ORANGE : RED } };
      }
      return { v: String(r[c.key] ?? 'N/A'), t: 'text', xs: base };
    };
    return [
      [{ v: 'JAENS SPA', xs: { b: true, sz: 16, color: GREEN } }],
      [{ v: 'SHIFT CHECKLIST EXECUTION SUMMARY', xs: { b: true, sz: 13 } }],
      [{ v: `Outlet: ${outletFull()}`, xs: { sz: 10, color: GREY } }],
      [{ v: `Period: ${A.docDate(p.from)} – ${A.docDate(p.to)}`, xs: { sz: 10, color: GREY } }],
      [{ v: 'Execution = shift Executed ÷ 2. Pending / In Progress = hasil sementara. N/A = status tidak diketahui.', xs: { sz: 9, color: GREY } }],
      t.columns.map(c => ({ v: c.label, xs: head })),
      ...t.rows.map((r, ri) => t.columns.map(c => cell(c, r, ri))),
    ];
  }

  function build() {
    if (!canExport()) return { error: 'denied' };
    const t = tableOf(), p = period();
    if (!t || t.variant !== 'daily' || !t.columns || t.columns.length !== 5 || !(t.rows || []).length) return { error: 'empty', msg: emptyMsg(t) };
    const bytes = window.HLX.xlsxReport([{ name: SHEET, rows: workbookRows(t, p), widths: WIDTHS, heights: { 6: 30 }, freeze: { col: 2, row: 6 } }]);
    return { bytes, name: FILE, count: t.rows.length };
  }

  function run() {
    if (H.ui.shiftXlsxBusy) return; /* cegah permintaan ganda */
    if (!canExport()) return H.toast(MSG.denied);
    const t = tableOf();
    if (!t || !(t.rows || []).length) return H.toast(emptyMsg(t));
    H.ui.shiftXlsxBusy = true; H.render();
    setTimeout(() => {
      let msg;
      try {
        const r = build();
        if (r.error) msg = r.msg || MSG[r.error];
        else { window.HLX.download(r.name, r.bytes, window.HLX.XLSX_MIME); msg = `File Excel disiapkan untuk diunduh: ${r.name}`; }
      } catch (e) { console.warn('[shift-xlsx]', e); msg = MSG.error; }
      H.ui.shiftXlsxBusy = false; H.render(); H.toast(msg);
    }, 30);
  }

  H.shiftExcel = { build, fileName: () => FILE, canExport, MSG, WIDTHS };
  H.actions['shift-xlsx'] = run;
})();
