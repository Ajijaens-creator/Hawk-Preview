/* HAWK Operational · NP-HAWK-OP-BISNIS-PROSES-003 · Export Excel & PDF Dashboard Bisnis Proses (PIC Okta). DATA DEMO / SIMULASI.
   Keputusan D1–D8 disetujui Aji 11 Des 2026 15:45 WITA:
   D1 izin Export = izin lihat dashboard Bisnis Proses (sama dengan CSV demo existing) + lingkup data akun;
   D2 PDF lewat dialog cetak browser ("Simpan sebagai PDF"), tanpa library; D3 chart Excel asli (HLX.xlsxReport), tanpa library;
   D4 Pemilik Proses dokumen lama = nilai lama + "(data lama)"; D5 Tanggal Pengesahan dokumen Processed = "—";
   D6 Divisi = "Operasional"; D7 file diberi label DATA DEMO; D8 tata letak mengikuti teks NP (NB/NV-003 belum diunggah).
   Read-only: hanya membaca A.model('process') (dataset, filter terapan & lingkup yang sama dengan dashboard). Tidak menulis state. */
(function () {
  'use strict';
  const H = window.OPX, A = H.analytics, E = v => H.escape(v);
  const ID = 'process';
  const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  /* palet donut = palet renderer dashboard (ops-analytics.js) agar warna Diagram 01 konsisten */
  const DONUT = ['#075322','#e4a250','#b84442','#b3c567','#80a862','#ab6407','#5d8e99','#a78ab8'];
  const FORMATS = { xlsx: 'Excel (.xlsx)', pdf: 'PDF (.pdf)' };
  const SCOPES = { dashboard: 'Dashboard', documents: 'Daftar Dokumen Bisnis Proses', both: 'Dashboard & Daftar Dokumen' };
  const MSG = { loading: 'Sedang menyiapkan laporan...', success: 'Laporan berhasil dibuat.', empty: 'Tidak terdapat data terverifikasi pada periode yang dipilih.', error: 'Export gagal diproses. Silakan coba kembali.' };
  const OWNER_NOTE = 'Satu dokumen dapat memberikan kontribusi kepada beberapa Pemilik Proses.';
  const DEMO_NOTE = 'DATA DEMO · data sintetis prototipe HAWK, bukan data operasional JAENS.';

  /* D1: sama dengan izin lihat dashboard & CSV demo existing; diperiksa lagi saat Export dijalankan (bukan hanya menyembunyikan tombol) */
  const canExport = () => H.has('analytics') && !!A.canViewDashboard && A.canViewDashboard(ID);
  const period = () => ({ from: H.ui.analyticsFrom || '2026-10-01', to: H.ui.analyticsTo || '2026-10-31' }); /* nilai TERAPAN, bukan input */
  const dmy = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : '—'; };
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const fullMonth = ({ from, to }) => { const a = /^(\d{4})-(\d{2})-01$/.exec(from), b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(to); return a && b && a[1] === b[1] && a[2] === b[2] && +b[3] === lastDay(+b[1], +b[2]) ? { y: a[1], m: +a[2] } : null; };
  const periodLabel = p => { const f = fullMonth(p); return f ? `${MONTHS[f.m - 1]} ${f.y} (${dmy(p.from)} – ${dmy(p.to)})` : `${dmy(p.from)} – ${dmy(p.to)}`; };
  const fileBase = p => { const f = fullMonth(p); return 'Bisnis_Proses_' + (f ? `${MONTHS[f.m - 1]}_${f.y}` : `${p.from}_${p.to}`); };
  const fileName = (format, p = period()) => `${fileBase(p)}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
  const scopeLabel = () => {
    const u = H.user(), outlet = H.isManager() ? (H.state.outletId === 'all' ? 'Semua outlet' : 'Outlet ' + H.outletName(H.state.outletId)) : 'Outlet ' + H.outletName(u.outlet);
    return `${outlet} · ${u.name} (${u.title})${u.role === 'head' ? ' · dokumen bagian sendiri' : ''}`;
  };
  const ownerLabel = v => (A.PROCESS_OWNERS.find(o => o.value === v) || {}).label || v;
  /* D4: Pemilik Proses multi-select → satu sel, dipisah koma, tanpa duplikat; data lama ditandai */
  const ownersText = v => {
    if (Array.isArray(v?.processOwners) && v.processOwners.length) return [...new Set(v.processOwners)].map(ownerLabel).join(', ');
    return v?.department ? `${v.department} (data lama)` : '—';
  };
  const statusText = r => r.status === 'verified' ? 'Terverifikasi' : String(r.status || '—');

  /* Dataset laporan: satu sumber untuk Excel & PDF. Semua angka dari A.model('process') yang juga merender dashboard. */
  function build() {
    if (!canExport()) throw new Error('forbidden');
    const p = period(), m = A.model(ID);
    if (!m || m.accessDenied) throw new Error('forbidden');
    const docs = (m.exportDocs || []).filter(r => r.status === 'verified'); /* lapis kedua: hanya terverifikasi */
    const card = k => m.cards.find(c => c.key === k) || {};
    const d01 = m.charts.find(c => c.id === 'document-contribution') || { categories: [], series: [{ values: [] }] };
    const d02 = m.charts.find(c => c.id === 'process-role') || { categories: [], series: [], contribution: {} };
    const own = d02.contribution || {};
    const d01Values = (d01.series[0]?.values || []).map(v => Number(v) || 0), d01Total = d01Values.reduce((a, b) => a + b, 0);
    const kpi = (k, label, unit) => { const c = card(k); return { key: k, label, value: c.value === null || c.value === undefined ? null : Number(c.value), unit, target: c.target === null || c.target === undefined ? null : c.target, note: c.description || c.note || '' }; };
    return {
      period: p, periodLabel: periodLabel(p), scope: scopeLabel(), division: A.schemas.process.division.label, exportedAt: HLX.nowWita(),
      kpis: [kpi('bp-total', 'Total Bisnis Proses', 'number'), kpi('approved', 'Approved Rate', 'percent'), kpi('processed', 'Processed', 'number')],
      verified: docs.length,
      d01: { title: 'Diagram 01 — Document Contribution', categories: d01.categories.slice(), values: d01Values, total: d01Total, colors: d01.categories.map((_, i) => (d01.colors && d01.colors[i]) || DONUT[i % DONUT.length]) },
      d02: { title: 'Diagram 02 — Business Process Completion by Process Owner', categories: d02.categories.slice(), approved: (own.approved || []).slice(), processed: (own.processed || []).slice(), approvedTotal: own.approvedTotal || 0, processedTotal: own.processedTotal || 0, total: own.total || 0, unassigned: own.unassigned || 0, colors: [d02.series[0]?.color || '#065b2b', d02.series[1]?.color || '#dfa24d'] },
      docs: docs.map((x, i) => ({
        no: i + 1, id: String(x.values.documentRef ?? ''), title: String(x.values.title ?? ''), division: A.schemas.process.division.label,
        approvalDate: x.values.state === 'Approved' ? x.date : null, /* D5 */
        createdYear: x.values.createdYear !== undefined && x.values.createdYear !== '' && x.values.createdYear !== null ? Number(x.values.createdYear) : (x.values.year ? `${x.values.year} (tahun berlaku, data lama)` : null),
        version: String(x.values.version ?? ''), owners: ownersText(x.values), state: String(x.values.state ?? ''), verification: statusText(x)
      }))
    };
  }

  /* ===== Excel ===== */
  function workbook(d, scope) {
    const meta = [['Divisi', d.division], ['Periode laporan', d.periodLabel], ['Lingkup data', d.scope], ['Sumber', 'Input Data Tim — Terverifikasi'], ['Diekspor', d.exportedAt]];
    const head = (title, compact) => [[{ v: title, s: 'title' }], [{ v: DEMO_NOTE, s: 'note' }], ...meta.map(([k, v]) => compact ? [{ v: `${k}: ${v}`, s: 'plain' }] : [{ v: k, s: 'label' }, { v, s: 'plain' }]), []];
    const sheets = [];
    if (scope !== 'documents') {
      const target = k => k.target === null ? 'Belum ditetapkan' : (k.unit === 'percent' ? { v: k.target / 100, t: 'pct' } : { v: k.target, t: 'int' });
      const rows = head('Business Process Report — Dashboard Summary');
      rows.push([{ v: 'Indikator', s: 'header' }, { v: 'Nilai', s: 'header' }, { v: 'Standar / Target', s: 'header' }, { v: 'Keterangan', s: 'header' }]);
      d.kpis.forEach(k => rows.push([{ v: k.label, s: 'label' }, k.value === null ? '—' : (k.unit === 'percent' ? { v: k.value / 100, t: 'pct' } : { v: k.value, t: 'int' }), target(k), k.key === 'bp-total' ? 'Jumlah bisnis proses Approved dalam periode terpilih.' : k.key === 'approved' ? 'Dokumen Approved ÷ dokumen terverifikasi (versi terakhir per Document ID).' : 'Dokumen terverifikasi yang masih berstatus Processed.']));
      rows.push([{ v: 'Total Dokumen Terverifikasi', s: 'label' }, { v: d.verified, t: 'int' }, '—', 'Dokumen unik (versi terakhir per Document ID) yang sudah diverifikasi.']);
      rows.push([], [{ v: 'Total Tata Kelola tidak termasuk dalam laporan ini.', s: 'note' }]);
      sheets.push({ name: 'Dashboard Summary', rows, widths: [30, 18, 20, 64] });

      const r2 = head('Diagram 01 — Document Contribution'), h2 = r2.length + 1;
      r2.push([{ v: 'Kategori (Judul Bisnis Proses)', s: 'header' }, { v: 'Jumlah Dokumen', s: 'header' }, { v: 'Kontribusi', s: 'header' }]);
      d.d01.categories.forEach((c, i) => r2.push([c, { v: d.d01.values[i], t: 'int' }, { v: d.d01.total ? d.d01.values[i] / d.d01.total : 0, t: 'pct' }]));
      r2.push([{ v: 'Total Dokumen', s: 'total' }, { v: d.d01.total, t: 'int', s: 'total' }, { v: d.d01.total ? 1 : 0, t: 'pct', s: 'total' }]);
      const n1 = d.d01.categories.length, s2 = { name: 'Document Contribution', rows: r2, widths: [36, 16, 14, 3], freezeRow: 0 };
      if (n1) s2.charts = [{ type: 'doughnut', title: 'Document Contribution', cat: [0, h2 + 1, h2 + n1], series: [{ name: 'Jumlah Dokumen', nameRef: [1, h2], col: 1 }], categories: d.d01.categories, values: [d.d01.values], colors: d.d01.colors, anchor: { col: 4, row: h2 - 1, cols: 8, rows: 18 } }];
      sheets.push(s2);

      const r3 = head('Diagram 02 — Business Process Completion by Process Owner'), h3 = r3.length + 1;
      r3.push([{ v: 'Pemilik Proses', s: 'header' }, { v: 'Approved', s: 'header' }, { v: 'Processed', s: 'header' }, { v: 'Total Kontribusi', s: 'header' }]);
      d.d02.categories.forEach((c, i) => r3.push([c, { v: d.d02.approved[i] || 0, t: 'int' }, { v: d.d02.processed[i] || 0, t: 'int' }, { v: (d.d02.approved[i] || 0) + (d.d02.processed[i] || 0), t: 'int' }]));
      r3.push([{ v: 'Total Kontribusi', s: 'total' }, { v: d.d02.approvedTotal, t: 'int', s: 'total' }, { v: d.d02.processedTotal, t: 'int', s: 'total' }, { v: d.d02.total, t: 'int', s: 'total' }]);
      r3.push([], [{ v: OWNER_NOTE, s: 'sub' }], [{ v: `Total kontribusi (${d.d02.total}) dapat lebih besar dari jumlah dokumen unik (${d.verified}) dan tidak dipakai sebagai Total Bisnis Proses.`, s: 'note' }]);
      if (d.d02.unassigned) r3.push([{ v: `${d.d02.unassigned} dokumen belum memiliki Pemilik Proses sehingga belum masuk tabel dan chart ini.`, s: 'note' }]);
      const n2 = d.d02.categories.length;
      sheets.push({ name: 'Process Owner', rows: r3, widths: [24, 14, 14, 18, 3], charts: [{ type: 'bar', title: 'Business Process Completion by Process Owner', cat: [0, h3 + 1, h3 + n2], series: [{ name: 'Approved', nameRef: [1, h3], col: 1, color: d.d02.colors[0] }, { name: 'Processed', nameRef: [2, h3], col: 2, color: d.d02.colors[1] }], categories: d.d02.categories, values: [d.d02.approved, d.d02.processed], anchor: { col: 5, row: h3 - 1, cols: 9, rows: 18 } }] });
    }
    if (scope !== 'dashboard') {
      const r4 = head('Daftar Dokumen Bisnis Proses', true), h4 = r4.length + 1;
      const cols = ['No.', 'Document ID', 'Judul Bisnis Proses', 'Divisi', 'Tanggal Pengesahan', 'Tahun Pembuatan', 'Versi', 'Pemilik Proses', 'Status Dokumen', 'Status Verifikasi'];
      r4.push(cols.map(v => ({ v, s: 'header' })));
      d.docs.forEach(x => r4.push([{ v: x.no, t: 'int' }, { v: x.id, t: 'text' }, { v: x.title, t: 'text' }, x.division, x.approvalDate ? { v: x.approvalDate, t: 'date' } : '—', typeof x.createdYear === 'number' ? { v: x.createdYear, t: 'dec' } : (x.createdYear || '—'), { v: x.version, t: 'text' }, x.owners, x.state, x.verification]));
      r4.push([], [{ v: 'Tanggal Pengesahan "—" = dokumen belum disahkan (status Processed). Pemilik Proses bertanda "(data lama)" berasal dari isian sebelum Multiple Select Pemilik Proses.', s: 'note' }]);
      sheets.push({ name: 'Daftar Dokumen', rows: r4, widths: [6, 18, 38, 14, 18, 16, 10, 34, 16, 16], freezeRow: h4, autoFilter: `A${h4}:J${h4 + d.docs.length}` });
    }
    return HLX.xlsxReport(sheets);
  }

  /* ===== PDF (dialog cetak browser) ===== */
  const fmtNum = v => v === null || v === undefined ? '—' : Number(v).toLocaleString('id-ID');
  const fmtPct = v => v === null || v === undefined ? '—' : Number(v).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  function donutSvg(d) {
    const R = 70, r = 42, cx = 90, cy = 90; let a0 = -Math.PI / 2;
    if (!d.total) return `<svg viewBox="0 0 180 180" width="140" height="140" role="img" aria-label="Diagram kosong"><circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="#e3e8e4" stroke-width="${R - r}"/></svg>`;
    const paths = d.values.map((v, i) => {
      if (!v) return '';
      if (v === d.total) return `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="${d.colors[i]}" stroke-width="${R - r}"/>`;
      const a1 = a0 + v / d.total * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0, P = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
      const path = `<path d="M${P(R, a0)} A${R} ${R} 0 ${big} 1 ${P(R, a1)} L${P(r, a1)} A${r} ${r} 0 ${big} 0 ${P(r, a0)} Z" fill="${d.colors[i]}" stroke="#fff" stroke-width="1.5"/>`;
      a0 = a1; return path;
    }).join('');
    return `<svg viewBox="0 0 180 180" width="140" height="140" role="img" aria-label="Diagram 01 Document Contribution">${paths}<text x="90" y="88" text-anchor="middle" font-size="20" font-weight="700" fill="#17231b">${fmtNum(d.total)}</text><text x="90" y="106" text-anchor="middle" font-size="10" fill="#4b5a50">dokumen</text></svg>`;
  }
  function barsSvg(d) {
    const W = 560, Hh = 210, L = 34, B = 34, T = 18, n = d.categories.length || 1, max = Math.max(1, ...d.approved, ...d.processed);
    const step = Math.max(1, Math.ceil(max / 4)), top = Math.ceil(max / step) * step, gw = (W - L - 8) / n, bw = Math.min(30, gw * 0.32), y = v => T + (Hh - T - B) * (1 - v / top);
    let g = '';
    for (let v = 0; v <= top; v += step) g += `<line x1="${L}" x2="${W - 4}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#e3e8e4"/><text x="${L - 6}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#4b5a50">${v}</text>`;
    d.categories.forEach((c, i) => {
      const x0 = L + gw * i + gw / 2 - bw - 2;
      [[d.approved[i] || 0, d.colors[0]], [d.processed[i] || 0, d.colors[1]]].forEach(([v, col], k) => {
        const x = x0 + k * (bw + 4), yy = y(v);
        g += `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, Hh - B - yy).toFixed(1)}" fill="${col}"/><text x="${(x + bw / 2).toFixed(1)}" y="${(yy - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#17231b">${v}</text>`;
      });
      g += `<text x="${(L + gw * i + gw / 2).toFixed(1)}" y="${Hh - B + 15}" text-anchor="middle" font-size="9.5" fill="#17231b">${E(c)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Diagram 02 per Pemilik Proses">${g}<line x1="${L}" x2="${W - 4}" y1="${Hh - B}" y2="${Hh - B}" stroke="#9aa79e"/></svg>`;
  }
  function printHtml(d, scope) {
    const metaHtml = `<dl class="bpp-meta"><div><dt>Periode laporan</dt><dd>${E(d.periodLabel)}</dd></div><div><dt>Divisi</dt><dd>Divisi ${E(d.division)}</dd></div><div><dt>Lingkup data</dt><dd>${E(d.scope)}</dd></div><div><dt>Sumber</dt><dd>Input Data Tim — Terverifikasi</dd></div><div><dt>Diekspor</dt><dd>${E(d.exportedAt)}</dd></div></dl>`;
    let html = `<header class="bpp-head"><div class="bpp-brand"><strong>JAENS SPA</strong><span>OPERATIONAL DEPARTMENT</span><h1>BUSINESS PROCESS REPORT</h1></div><span class="bpp-demo">DATA DEMO</span></header>${metaHtml}<p class="bpp-demo-note">${E(DEMO_NOTE)}</p>`;
    if (scope !== 'documents') {
      const kp = d.kpis.map(k => `<div class="bpp-kpi"><span>${E(k.label)}</span><strong>${k.unit === 'percent' ? fmtPct(k.value) : fmtNum(k.value)}</strong></div>`).join('');
      const legend = d.d01.categories.map((c, i) => `<tr><td><i style="background:${d.d01.colors[i]}"></i>${E(c)}</td><td class="n">${fmtNum(d.d01.values[i])}</td><td class="n">${fmtPct(d.d01.total ? d.d01.values[i] / d.d01.total * 100 : 0)}</td></tr>`).join('') || '<tr><td colspan="3">Tidak ada data.</td></tr>';
      const own = d.d02.categories.map((c, i) => `<tr><td>${E(c)}</td><td class="n">${fmtNum(d.d02.approved[i] || 0)}</td><td class="n">${fmtNum(d.d02.processed[i] || 0)}</td><td class="n">${fmtNum((d.d02.approved[i] || 0) + (d.d02.processed[i] || 0))}</td></tr>`).join('');
      html += `<section class="bpp-sec"><h2>DASHBOARD BISNIS PROSES</h2><div class="bpp-kpis">${kp}</div>
        <div class="bpp-card"><h3>${E(d.d01.title)}</h3><div class="bpp-donut">${donutSvg(d.d01)}<table class="bpp-tbl"><thead><tr><th>Kategori</th><th class="n">Dokumen</th><th class="n">Kontribusi</th></tr></thead><tbody>${legend}</tbody><tfoot><tr><td>Total Dokumen</td><td class="n">${fmtNum(d.d01.total)}</td><td class="n">${d.d01.total ? '100,0%' : '—'}</td></tr></tfoot></table></div></div>
        <div class="bpp-card"><h3>${E(d.d02.title)}</h3><div class="bpp-legend"><span><i style="background:${d.d02.colors[0]}"></i>Approved</span><span><i style="background:${d.d02.colors[1]}"></i>Processed</span></div>${barsSvg(d.d02)}<table class="bpp-tbl"><thead><tr><th>Pemilik Proses</th><th class="n">Approved</th><th class="n">Processed</th><th class="n">Total Kontribusi</th></tr></thead><tbody>${own}</tbody><tfoot><tr><td>Total Kontribusi</td><td class="n">${fmtNum(d.d02.approvedTotal)}</td><td class="n">${fmtNum(d.d02.processedTotal)}</td><td class="n">${fmtNum(d.d02.total)}</td></tr></tfoot></table><p class="bpp-note">${E(OWNER_NOTE)} Total kontribusi (${fmtNum(d.d02.total)}) dapat lebih besar dari jumlah dokumen unik (${fmtNum(d.verified)}).${d.d02.unassigned ? ' ' + fmtNum(d.d02.unassigned) + ' dokumen belum memiliki Pemilik Proses sehingga belum masuk diagram ini.' : ''}</p></div></section>`;
    }
    if (scope !== 'dashboard') {
      const f = (k, v) => `<div><dt>${E(k)}</dt><dd>${E(v === null || v === undefined || v === '' ? '—' : v)}</dd></div>`;
      const blocks = d.docs.map(x => `<tr><td><article class="bpp-doc"><header><span class="bpp-no">${x.no}</span><strong>${E(x.title || '—')}</strong><code>${E(x.id || '—')}</code></header><dl>${f('Document ID', x.id)}${f('Divisi', x.division)}${f('Tanggal Pengesahan', x.approvalDate ? dmy(x.approvalDate) : '—')}${f('Tahun Pembuatan', x.createdYear)}${f('Versi', x.version)}${f('Status Dokumen', x.state)}${f('Status Verifikasi', x.verification)}<div class="bpp-wide"><dt>Pemilik Proses</dt><dd>${E(x.owners)}</dd></div></dl></article></td></tr>`).join('');
      html += `<section class="bpp-sec bpp-list${scope === 'both' ? ' bpp-break' : ''}"><table class="bpp-docs"><thead><tr><th><h2>DAFTAR DOKUMEN BISNIS PROSES</h2><span>${E(d.periodLabel)} · ${fmtNum(d.docs.length)} dokumen terverifikasi</span></th></tr></thead><tbody>${blocks}</tbody></table><p class="bpp-note">Tanggal Pengesahan "—" = dokumen belum disahkan (status Processed). Pemilik Proses bertanda "(data lama)" berasal dari isian sebelum Multiple Select Pemilik Proses.</p></section>`;
    }
    return html;
  }
  function renderPrint(d, scope) {
    let box = document.getElementById('bp-print');
    if (!box) { box = document.createElement('div'); box.id = 'bp-print'; document.body.appendChild(box); }
    box.innerHTML = printHtml(d, scope);
    return box;
  }
  function printPdf(d, scope, name) {
    renderPrint(d, scope);
    document.body.classList.add('bp-printing');
    const prev = document.title; document.title = name.replace(/\.pdf$/, ''); /* nama file yang disarankan dialog "Simpan sebagai PDF" */
    const done = () => { document.body.classList.remove('bp-printing'); document.title = prev; };
    window.addEventListener('afterprint', done, { once: true });
    try { window.print(); } catch (e) { /* cetak tidak tersedia (frame tertanam) */ }
    setTimeout(done, 800);
  }

  /* ===== Modal & interaksi ===== */
  let busy = false;
  const choice = () => ({ format: document.querySelector('input[name="bpx-format"]:checked')?.value === 'pdf' ? 'pdf' : 'xlsx', scope: SCOPES[document.querySelector('input[name="bpx-scope"]:checked')?.value] ? document.querySelector('input[name="bpx-scope"]:checked').value : 'both' });
  const setStatus = (kind, extra = '') => { const el = document.getElementById('bpx-status'); if (!el) return; el.className = 'bpx-status' + (kind ? ' is-' + kind : ''); el.innerHTML = kind ? `<strong>${E(MSG[kind])}</strong>${extra ? `<span>${E(extra)}</span>` : ''}` : ''; };
  const runLabel = f => f === 'pdf' ? 'Export PDF' : 'Export Excel';
  H.actions['bp-export-open'] = () => {
    if (!canExport()) return H.toast('Export Bisnis Proses tidak tersedia untuk akun ini.');
    busy = false;
    const p = period(), radio = (name, value, label, checked) => `<label class="bpx-opt"><input type="radio" name="${name}" value="${value}" data-change="bp-export-config" ${checked ? 'checked' : ''}><span>${E(label)}</span></label>`;
    H.modal('Export Bisnis Proses', `<div class="bpx stack" data-bp-export>
      <dl class="bpx-info"><div><dt>Periode laporan</dt><dd>${E(periodLabel(p))}</dd></div><div><dt>Lingkup data</dt><dd>${E(scopeLabel())}</dd></div><div><dt>Divisi</dt><dd>Divisi Operasional</dd></div><div><dt>Data</dt><dd>Hanya data terverifikasi</dd></div></dl>
      <p class="small muted">${E(DEMO_NOTE)} Total Tata Kelola tidak termasuk.</p>
      <fieldset class="bpx-group"><legend>Format File</legend>${radio('bpx-format', 'xlsx', FORMATS.xlsx, true)}${radio('bpx-format', 'pdf', FORMATS.pdf, false)}</fieldset>
      <fieldset class="bpx-group"><legend>Cakupan Laporan</legend>${radio('bpx-scope', 'dashboard', SCOPES.dashboard, false)}${radio('bpx-scope', 'documents', SCOPES.documents, false)}${radio('bpx-scope', 'both', SCOPES.both, true)}</fieldset>
      <div class="bpx-file"><span>Nama file</span><code id="bpx-filename">${E(fileName('xlsx', p))}</code></div>
      <p class="small muted" id="bpx-pdf-hint" hidden>PDF dibuat lewat dialog cetak browser: pilih tujuan "Simpan sebagai PDF".</p>
      <div id="bpx-status" class="bpx-status" role="status" aria-live="polite"></div></div>`,
      `<button class="btn" data-act="close-modal">Batal</button><button class="btn btn-primary" id="bpx-run" data-act="bp-export-run">${H.icon('download', 14)} <span>${runLabel('xlsx')}</span></button>`);
  };
  H.actions['bp-export-config'] = () => {
    const c = choice(), fn = document.getElementById('bpx-filename'), btn = document.querySelector('#bpx-run span'), hint = document.getElementById('bpx-pdf-hint');
    if (fn) fn.textContent = fileName(c.format);
    if (btn) btn.textContent = runLabel(c.format);
    if (hint) hint.hidden = c.format !== 'pdf';
    if (!busy) setStatus('');
  };
  H.actions['bp-export-run'] = () => {
    if (busy) return; /* cegah submit ganda */
    const btn = document.getElementById('bpx-run'), c = choice();
    busy = true; if (btn) btn.disabled = true; setStatus('loading');
    setTimeout(() => {
      try {
        const d = build();
        if (!d.docs.length) { setStatus('empty', 'Tutup dialog ini, ubah periode atau lingkup data, lalu coba lagi.'); return; }
        const name = fileName(c.format, d.period);
        if (c.format === 'xlsx') {
          const bytes = workbook(d, c.scope);
          if (!(bytes instanceof Uint8Array) || bytes.length < 100) throw new Error('xlsx kosong');
          HLX.download(name, bytes, HLX.XLSX_MIME); /* unduhan hanya setelah file selesai dibuat */
          setStatus('success', name + ' · ' + d.docs.length + ' dokumen terverifikasi.');
        } else {
          printPdf(d, c.scope, name);
          setStatus('success', 'Dialog cetak dibuka untuk ' + name + '. Pilih "Simpan sebagai PDF".');
        }
      } catch (err) {
        console.error(err);
        setStatus('error', err && err.message === 'forbidden' ? 'Akun ini tidak memiliki izin Export untuk lingkup data tersebut.' : '');
      } finally { busy = false; if (btn) btn.disabled = false; }
    }, 40);
  };
  /* untuk uji otomatis & bukti file (tidak mengubah data) */
  H.bpExport = { canExport, build, workbook, printHtml, renderPrint, fileName, period, scopeLabel };
})();
