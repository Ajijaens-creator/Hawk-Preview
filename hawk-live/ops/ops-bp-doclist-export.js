/* HAWK Operational · NP-HAWK-OP-DASHBOARD-013 v1.0 · Download Excel LIST OF BUSINESS PROCESS & GOVERNANCE (PIC Tika). DATA DEMO / SIMULASI.
   Aji 17 Des 2026 18:59 WITA: "susun sesuai NP, data muasalnya nanti disusun belakangan".
   Read-only: hanya membaca A.model('process').table (dataset, filter global, lingkup akun & 1 dokumen = 1 baris yang sama dengan tabel & CSV).
   Seluruh dokumen dalam filter diekspor (tidak dipotong pencarian/halaman, sama dengan CSV existing). 6 kolom data, tanpa Detail.
   Tanpa library baru (HLX.xlsxReport), tanpa rumus, sheet/kolom tersembunyi, atau tautan eksternal. */
(function () {
  'use strict';
  const H = window.OPX, A = H.analytics;
  const ID = 'process';
  const EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DEMO = 'DATA DEMO / SIMULASI – bukan data operasional resmi';
  const GREEN = '075322', WHITE = 'FFFFFF', ALT = 'F6F8F5', GREY = '6B7064', APPROVED = '1F6A35', PROCESSED = '9A6A06';
  const DATE_FMT = 'dd mmm yyyy';
  const MSG = { busy: 'Preparing Excel...', empty: 'Tidak ada dokumen untuk diunduh.', error: 'Gagal menyiapkan file Excel.', denied: 'Ekspor di luar lingkup akun ini.' };
  const DATE_ISO = { submitted: 'submittedIso', approved: 'approvedIso' };

  const canExport = () => H.has('analytics') && !!A.canViewDashboard && A.canViewDashboard(ID);
  const period = () => ({ from: H.ui.analyticsFrom || '2026-10-01', to: H.ui.analyticsTo || '2026-10-31' });
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const parts = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
  const periodKind = ({ from, to }) => { const a = parts(from), b = parts(to); if (!a || !b) return { kind: 'range' };
    if (a.y === b.y && a.m === 1 && a.d === 1 && b.m === 12 && b.d === 31) return { kind: 'year', y: a.y };
    if (a.y === b.y && a.m === b.m && a.d === 1 && b.d === lastDay(b.y, b.m)) return { kind: 'month', y: a.y, m: a.m };
    return { kind: 'range' }; };
  const periodFile = p => { const k = periodKind(p); return k.kind === 'month' ? `${EN[k.m - 1]}_${k.y}` : k.kind === 'year' ? String(k.y) : `${p.from}_to_${p.to}`; };
  const periodText = p => { const k = periodKind(p), r = `${A.docDate(p.from)} – ${A.docDate(p.to)}`; return k.kind === 'month' ? `${EN[k.m - 1]} ${k.y} (${r})` : k.kind === 'year' ? `${k.y} (${r})` : r; };
  const fileName = (p = period()) => `Business_Process_Governance_${periodFile(p)}.xlsx`;
  /* tanggal ISO → nomor seri Excel (UTC, tanpa pergeseran zona waktu) */
  const serial = iso => { const p = parts(iso); return p ? (Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(1899, 11, 30)) / 86400000 : null; };
  const outletText = () => H.state.outletId === 'all' ? 'All Outlet' : (H.outlets.find(o => o.id === H.state.outletId)?.name || H.state.outletId);

  function workbookRows(t, p, generated) {
    const cols = t.columns;
    const head = { b: true, color: WHITE, fill: GREEN, border: true, align: 'center', valign: 'center', wrap: true };
    const cell = (c, r, ri) => {
      const base = { border: true, sz: 10, align: c.align || 'left', wrap: !DATE_ISO[c.key], valign: 'center' }; /* teks panjang (nama, divisi) terbungkus dalam lebar kolom */
      if (ri % 2) base.fill = ALT;
      if (DATE_ISO[c.key]) { const n = serial(r[DATE_ISO[c.key]]); return n === null ? { v: '—', t: 'text', xs: { ...base, align: 'center', color: GREY } } : { v: n, xs: { ...base, align: 'center', numFmt: DATE_FMT } }; }
      const v = r[c.key] ?? '—';
      if (c.status) return { v: String(v), t: 'text', xs: { ...base, b: true, color: v === 'Approved' ? APPROVED : v === 'Processed' ? PROCESSED : undefined } };
      return { v: String(v), t: 'text', xs: base };
    };
    const rows = [
      [{ v: 'JAENS SPA', xs: { b: true, sz: 16, color: GREEN } }],
      [{ v: 'BUSINESS PROCESS & GOVERNANCE REPORT', xs: { b: true, sz: 13 } }],
      [{ v: `Periode Pelaporan: ${periodText(p)}`, xs: { sz: 10, color: GREY } }],
      [{ v: `Total Dokumen: ${t.rows.length} · Outlet: ${outletText()} · ${DEMO}`, xs: { sz: 10, color: GREY } }],
      [],
      cols.map(c => ({ v: c.label, xs: head })),
      ...t.rows.map((r, ri) => cols.map(c => cell(c, r, ri))),
      [],
      [{ v: `${DEMO}. Satu dokumen = satu baris (Document ID resmi). Dibuat ${generated} · HAWK Operational · Dashboard Kinerja / Bisnis Proses.`, xs: { sz: 9, i: true, color: GREY } }],
    ];
    return { rows, widths: [42, 22, 22, 18, 22, 16], heights: { 6: 30 } };
  }

  function build() {
    if (!canExport()) return { error: 'denied' };
    const t = A.model(ID).table, p = period();
    if (!t || t.variant !== 'doclist' || !t.columns || t.columns.length !== 6 || !(t.rows || []).length) return { error: 'empty' };
    const wb = workbookRows(t, p, window.HLX.nowWita ? window.HLX.nowWita() : new Date().toISOString());
    const bytes = window.HLX.xlsxReport([{ name: 'List of Documents', rows: wb.rows, widths: wb.widths, heights: wb.heights, freeze: { col: 0, row: 6 } }]);
    return { bytes, name: fileName(p), count: t.rows.length };
  }
  H.bpDocExcel = { build, fileName, periodFile, canExport, MSG };

  H.actions['bp-doc-xlsx'] = () => {
    if (H.ui.bpDocXlsxBusy) return; /* cegah permintaan ganda */
    if (!canExport()) return H.toast(MSG.denied);
    H.ui.bpDocXlsxBusy = true; H.render();
    setTimeout(() => {
      let msg;
      try {
        const r = build();
        if (r.error) msg = MSG[r.error];
        else { window.HLX.download(r.name, r.bytes, window.HLX.XLSX_MIME); msg = `File Excel disiapkan untuk diunduh: ${r.name}`; }
      } catch (e) { console.warn('[bp-doc-xlsx]', e); msg = MSG.error; }
      H.ui.bpDocXlsxBusy = false; H.render(); H.toast(msg);
    }, 30);
  };
})();
