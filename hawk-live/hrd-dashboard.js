/* JAENS ERP · Portal HRD · F2-NV01 Employee Dashboard — SIMULASI · DATA DEMO.
   NP-HAWK-HRD-EMPLOYEE-DASHBOARD-001 v1.0 + Addendum v1.1 (PIC Ayu, T1 Aji 2026-12-01).
   Hanya membaca arsip demo (HR.people sesuai cakupan role) dan overlay status simulasi (H.SIM_STATUS dari hrd-f2.js).
   Tidak menulis ke state, localStorage, API, atau model. Tidak membaca gaji/THP. Tidak dirender saat data asli login aktif
   (keputusan diambil di rosterF2, hrd-f2.js). Data yang tidak tersedia ditampilkan "Data Unavailable" / "Not Verified", bukan 0. */
(() => {
const H = window.HL;
const { esc, num } = H;
const hr = () => { const h = HR.ensure(H.state); if (window.HR2) HR2.ensure(h); return h; };
const role = () => H.prefs.role;
const YEAR = Number(HR.TODAY.slice(0, 4)), MONTH = Number(HR.TODAY.slice(5, 7));
const pctTxt = (n, d) => d ? (n / d * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%' : 'N/A';
const NA = '<span class="edb-na" data-edb-na>Data Unavailable</span>';
const NV = '<span class="edb-na" data-edb-nv>Not Verified</span>';
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/* record hasil Tambah karyawan / Impor (demo) memakai nilai pengisi di model (lahir 2000, P, "—", Probation): dibaca Unassigned */
const placeholder = (p) => has(p, 'batch');
const blank = (v) => v == null || String(v).trim() === '' || String(v).trim() === '—';

/* ---------- status (overlay simulasi) ---------- */
const STATUS = () => H.SIM_STATUS || { values: [], statusOf: () => null };
const statusOf = (p) => STATUS().statusOf(p);
const isActive = (p) => statusOf(p) === 'Active';
const isInactive = (p) => { const s = statusOf(p); return !!s && s !== 'Active'; };
const LOCAL = [['active', 'Active'], ['inactive', 'Inactive'], ['all', 'All Records']];
/* Global Employee Status menjadi prioritas; selector lokal hanya berlaku bila global = All */
function statusScope(params, key, dflt) {
  const g = STATUS().values.includes(params.status) ? params.status : '';
  if (g) return { key, locked: true, global: g, value: g === 'Active' ? 'active' : 'inactive', test: (p) => statusOf(p) === g, label: g };
  const v = LOCAL.some(([k]) => k === params[key]) ? params[key] : dflt;
  return { key, locked: false, value: v, test: v === 'active' ? isActive : v === 'inactive' ? isInactive : () => true, label: LOCAL.find(([k]) => k === v)[1] };
}
const selector = (sc) => `<div class="edb-seg" role="group" aria-label="Status karyawan" data-edb-seg="${sc.key}">${LOCAL.map(([k, l]) => `<button type="button" class="edb-seg-btn${k === sc.value ? ' on' : ''}" data-edb-set="${sc.key}" data-edb-val="${k}" aria-pressed="${k === sc.value}" ${sc.locked ? 'disabled aria-disabled="true"' : ''}>${l}</button>`).join('')}</div>${sc.locked ? `<p class="muted small edb-lock" data-edb-locked>Mengikuti Global Filter: <b>${esc(sc.global)}</b> (simulasi).</p>` : ''}`;

/* ---------- Global Filter existing (params entity/outlet/division/position/status, logika AND) ---------- */
const GF_KEYS = [['entity', p => p.placement.entity], ['outlet', p => p.placement.location], ['division', p => p.placement.division], ['position', p => p.placement.position]];
function scoped(params) {
  const all = HR.people(hr(), role());
  const noStatus = all.filter(p => GF_KEYS.every(([k, get]) => !params[k] || get(p) === params[k]));
  const g = STATUS().values.includes(params.status) ? params.status : '';
  return { all, noStatus, base: g ? noStatus.filter(p => statusOf(p) === g) : noStatus };
}

/* ---------- komponen visual ---------- */
const PALETTE = ['#c99a2e', '#1a1a1a', '#e5c66a', '#8b6914', '#6b665c', '#b9a36a', '#4b463c'];
const GREY = '#d6d3cb';
function hbar(rows, total, opts = {}) {
  /* rows: {label, n|null(=Data Unavailable), masked?, note?} */
  const max = Math.max(1, ...rows.filter(r => r.n != null && !r.masked).map(r => r.n));
  return `<ul class="edb-bars" ${opts.attr || ''}>${rows.map(r => {
    let val, bar;
    if (r.n == null) { val = NA; bar = '<span class="edb-bar-na"></span>'; }
    else if (r.masked) { val = `<b>${r.n > 0 && r.n < 3 ? '&lt; 3' : 'Disamarkan'}</b>`; bar = '<span class="edb-bar-mask" title="Kelompok kecil disamarkan"></span>'; }
    else { val = `<b>${num(r.n)}</b> <span class="muted">${pctTxt(r.n, total)}</span>`; bar = `<span class="edb-bar-fill" style="width:${(r.n / max * 100).toFixed(1)}%"></span>`; }
    return `<li class="edb-bar-row" data-edb-row="${esc(r.label)}" data-edb-value="${r.n == null ? 'na' : r.masked ? 'masked' : r.n}"><span class="edb-bar-label">${esc(r.label)}${r.note ? ` <span class="muted small">${esc(r.note)}</span>` : ''}</span><span class="edb-bar-track">${bar}</span><span class="edb-bar-val">${val}</span></li>`;
  }).join('')}</ul>`;
}
function donut(rows, total, center, opts = {}) {
  /* slice hanya untuk kelompok terverifikasi & tidak disamarkan; disamarkan digabung abu-abu; Data Unavailable tanpa slice */
  const R = 52, C = 2 * Math.PI * R;
  const shown = rows.filter(r => r.n != null && !r.masked && r.n > 0), maskedSum = rows.filter(r => r.masked).reduce((a, r) => a + r.n, 0);
  let off = 0; const arcs = [];
  shown.forEach((r, i) => { const len = total ? r.n / total * C : 0; arcs.push(`<circle r="${R}" cx="64" cy="64" fill="none" stroke="${r.color || PALETTE[i % PALETTE.length]}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"><title>${esc(r.label)}: ${r.n}</title></circle>`); off += len; });
  if (maskedSum && total) { const len = maskedSum / total * C; arcs.push(`<circle r="${R}" cx="64" cy="64" fill="none" stroke="${GREY}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"><title>Disamarkan</title></circle>`); }
  const ci = new Map(shown.map((r, i) => [r.label, r.color || PALETTE[i % PALETTE.length]]));
  const legend = rows.map(r => {
    const sw = r.n == null ? '' : r.masked ? GREY : (ci.get(r.label) || GREY);
    const val = r.n == null ? NA : r.masked ? `<b>${r.n > 0 && r.n < 3 ? '&lt; 3' : 'Disamarkan'}</b>` : `<b>${num(r.n)}</b> <span class="muted">${pctTxt(r.n, total)}</span>`;
    return `<li data-edb-row="${esc(r.label)}" data-edb-value="${r.n == null ? 'na' : r.masked ? 'masked' : r.n}"><span class="edb-sw${r.n == null ? ' na' : ''}" style="${sw ? `background:${sw}` : ''}"></span><span class="edb-lg-label">${esc(r.label)}</span><span class="edb-lg-val">${val}</span></li>`;
  }).join('');
  return `<div class="edb-donut" ${opts.attr || ''}><svg viewBox="0 0 128 128" role="img" aria-label="${esc(opts.aria || 'Donut chart')}"><circle r="${R}" cx="64" cy="64" fill="none" stroke="#f0ede6" stroke-width="18"></circle><g transform="rotate(-90 64 64)">${arcs.join('')}</g><text x="64" y="62" text-anchor="middle" class="edb-dn-big">${esc(center[0])}</text><text x="64" y="78" text-anchor="middle" class="edb-dn-sub">${esc(center[1])}</text></svg><ul class="edb-legend">${legend}</ul></div>`;
}
const panel = (id, title, body, extra = '') => `<section class="card edb-panel" data-edb-widget="${id}"><div class="edb-head"><h2>${title}</h2>${extra}</div>${body}</section>`;

/* ---------- perlindungan kelompok kecil (C7, simulasi) ---------- */
function protect(rows) {
  const live = rows.filter(r => r.n != null && r.n > 0);
  live.forEach(r => { r.masked = r.n < 3; });
  let masked = live.filter(r => r.masked);
  /* supresi pelengkap: satu kelompok tersamar atau jumlahnya < 3 masih bisa dihitung dari total → ikut samarkan kelompok terkecil berikutnya */
  while (masked.length && (masked.length === 1 || masked.reduce((a, r) => a + r.n, 0) < 3)) {
    const next = live.filter(r => !r.masked).sort((a, b) => a.n - b.n)[0];
    if (!next) break; next.masked = true; masked = live.filter(r => r.masked);
  }
  return rows;
}

/* ---------- 2. Employee Summary ---------- */
function completenessOf(p) {
  /* per kategori: 'complete' | 'incomplete' (field wajib terverifikasi kosong) | 'nv' (ada field wajib yang tidak tersedia di sumber demo) */
  const ph = placeholder(p), pl = p.placement || {};
  const miss = [];
  const personalMiss = [['Nama lengkap', blank(p.name)], ['Jenis kelamin', ph || blank(p.gender)], ['Pendidikan terakhir', blank(p.education)], ['Status perkawinan', blank(p.marital)]].filter(x => x[1]).map(x => x[0]);
  const outletStaff = pl.entity === 'ENT-SPA';
  const typeKnown = ['PKWT', 'PKWTT', 'DW', 'Intern'].includes(p.contract);
  const empMiss = [['Employee ID', blank(p.id)], ['Business Unit', blank(pl.entity)], ['Department', blank(pl.division)], ['Position', blank(pl.position)], ['Employment Type', !typeKnown], ['Tanggal bergabung', blank(p.joined)], ['Home Outlet', outletStaff && !/^OUT-/.test(pl.location || '')]].filter(x => x[1]).map(x => x[0]);
  const contactMiss = [['Nomor telepon', blank(p.phone)]].filter(x => x[1]).map(x => x[0]);
  miss.push(...personalMiss, ...empMiss, ...contactMiss);
  return {
    personal: personalMiss.length ? 'incomplete' : 'nv', /* NIK & tanggal lahir lengkap tidak ada di sumber demo */
    employment: empMiss.length ? 'incomplete' : 'complete',
    contact: contactMiss.length ? 'incomplete' : 'nv', /* alamat domisili tidak ada di sumber demo */
    emergency: 'nv', documents: 'nv',
    miss
  };
}
const CATS = [['personal', 'Personal Information'], ['employment', 'Employment Information'], ['contact', 'Contact Information'], ['emergency', 'Emergency Contact'], ['documents', 'Supporting Documents']];
function completeness(list) {
  const rec = list.map(completenessOf);
  const incomplete = rec.filter(r => CATS.some(([k]) => r[k] === 'incomplete')).length;
  const anyNV = rec.some(r => CATS.some(([k]) => r[k] === 'nv'));
  const complete = anyNV ? null : rec.filter(r => CATS.every(([k]) => r[k] === 'complete')).length;
  const cats = CATS.map(([k, label]) => {
    const c = rec.filter(r => r[k] === 'complete').length, inc = rec.filter(r => r[k] === 'incomplete').length, nv = rec.filter(r => r[k] === 'nv').length;
    return { k, label, applicable: rec.length, complete: nv ? null : c, incomplete: inc, nv };
  });
  const missing = {}; rec.forEach(r => r.miss.forEach(m => { missing[m] = (missing[m] || 0) + 1; }));
  return { total: list.length, incomplete, complete, cats, missing };
}
function summary(base) {
  const act = base.filter(isActive).length, inact = base.filter(isInactive), unknown = base.filter(p => !statusOf(p)).length, total = base.length;
  const by = (s) => inact.filter(p => statusOf(p) === s).length;
  const cmp = completeness(base);
  const card = (cls, lbl, val, sub, key) => `<div class="kpi edb-kpi ${cls}" data-edb-sum="${key}"><div class="lbl">${lbl}</div><div class="val">${val}</div><div class="sub">${sub}</div></div>`;
  return `<section class="grid g4 keep2 kpis edb-sum" data-edb-widget="summary" aria-label="Employee Summary">
    ${card('g-dark', 'Active Employee', num(act), `${pctTxt(act, total)} dari total record`, 'active')}
    ${card('edb-k-light', 'Inactive Employee', num(inact.length), `${pctTxt(inact.length, total)} · Resigned ${num(by('Resigned'))} · Terminated ${num(by('Terminated'))} · End of Contract ${num(by('End of Contract'))}`, 'inactive')}
    ${card('g-gold', 'Total Employee Records', num(total), `${total ? '100%' : 'N/A'} · cakupan filter${unknown ? ` · ${num(unknown)} tanpa status simulasi` : ''}`, 'total')}
    ${card('edb-k-light', 'Employee Data Incomplete', cmp.complete == null ? 'Not Verified' : num(cmp.incomplete), `${num(cmp.incomplete)} record terverifikasi belum lengkap${cmp.complete == null ? ' · kategori lain belum dapat diverifikasi dari data demo' : ` · ${pctTxt(cmp.incomplete, total)}`}`, 'incomplete')}
  </section>`;
}

/* ---------- 3. Employee by Business Unit (6 BU NV + Unassigned; tanpa master baru) ---------- */
const BU_ = () => HR.BU.map(b => [b.name, HR.ENTITIES.some(e => e.id === b.id) ? b.id : null]); /* NP-HAWK-HRD-F1-NV02-001 T1-d: satu sumber BU (hrd-model.js HR.BU / Master Organisasi); BU tanpa data penempatan = Data Unavailable */
function byBU(sets, params) {
  const sc = statusScope(params, 'edb_bu', 'active'), list = sets.base.filter(sc.test);
  const known = new Set(BU_().map(b => b[1]).filter(Boolean));
  const rows = BU_().map(([label, id]) => ({ label, n: id ? list.filter(p => p.placement.entity === id).length : null, note: id === 'ENT-HQ' ? '(Corporate demo)' : '' }))
    .concat([{ label: 'Unassigned', n: list.filter(p => !known.has(p.placement.entity)).length }]);
  return panel('bu', 'Employee by Business Unit', hbar(rows, list.length, { attr: 'data-edb-chart="bu"' }) + `<p class="muted small">${num(list.length)} record · ${esc(sc.label)}. Business Unit tanpa sumber data demo ditandai Data Unavailable. Persentase dari record yang tersedia.</p>`, selector(sc));
}
/* ---------- 4. Employee by Outlet (Home Outlet ≈ lokasi penempatan, khusus demo) ---------- */
function byOutlet(sets, params) {
  const sc = statusScope(params, 'edb_out', 'active'), list = sets.base.filter(sc.test);
  const locs = [...HR.OUTLETS, HR.HQ];
  const rows = locs.map(o => ({ label: o.name, n: list.filter(p => p.placement.location === o.id).length }))
    .sort((a, b) => b.n - a.n)
    .concat([{ label: 'Unassigned', n: list.filter(p => !locs.some(o => o.id === p.placement.location)).length }]);
  return panel('outlet', 'Employee by Outlet', hbar(rows, list.length, { attr: 'data-edb-chart="outlet"' }) + `<p class="muted small" data-edb-homeoutlet>Mode demo: Home Outlet memakai pendekatan <b>lokasi penempatan aktif</b>. Supervisor dihitung di lokasi penempatannya (tanpa hitung ganda). Ketentuan ini tidak berlaku otomatis untuk data aktual.</p>`, selector(sc));
}
/* ---------- 5. Employment Type ---------- */
function empType(sets, params) {
  const sc = statusScope(params, 'edb_type', 'active'), list = sets.base.filter(sc.test);
  const c = (v) => list.filter(p => p.contract === v).length;
  const rows = [{ label: 'PKWT', n: c('PKWT'), color: '#c99a2e' }, { label: 'PKWTT', n: c('PKWTT'), color: '#1a1a1a' }, { label: 'Daily Worker (DW)', n: null }, { label: 'Intern (Trainee)', n: null },
    { label: 'Unassigned', n: list.filter(p => !['PKWT', 'PKWTT', 'DW', 'Intern'].includes(p.contract)).length, color: GREY }];
  return panel('type', 'Employment Type', donut(rows, list.length, [num(list.length), 'record'], { attr: 'data-edb-chart="type"', aria: 'Employment Type' }) + '<p class="muted small">Probation tidak dipetakan ke PKWT/PKWTT dan dihitung Unassigned. DW dan Intern belum punya sumber data demo.</p>', selector(sc));
}

/* ---------- 6. Demographics ---------- */
const AGE = [['≤ 20 tahun', a => a <= 20], ['21–25 tahun', a => a >= 21 && a <= 25], ['26–30 tahun', a => a >= 26 && a <= 30], ['31–35 tahun', a => a >= 31 && a <= 35], ['36–40 tahun', a => a >= 36 && a <= 40], ['> 40 tahun', a => a > 40]];
const TEN = [['< 1 tahun', y => y < 1], ['1 – < 3 tahun', y => y >= 1 && y < 3], ['3 – < 5 tahun', y => y >= 3 && y < 5], ['5 – < 10 tahun', y => y >= 5 && y < 10], ['≥ 10 tahun', y => y >= 10]];
const years = (from, to) => (Date.parse(to) - Date.parse(from)) / (365.2425 * 864e5);
const cat = (list, get, order) => {
  const vals = list.map(get), rows = (order || [...new Set(vals.filter(v => v !== 'Unassigned'))].sort()).map(l => ({ label: l, n: vals.filter(v => v === l).length }));
  return rows.concat([{ label: 'Unassigned', n: vals.filter(v => v === 'Unassigned').length }]);
};
const DIMS = {
  age: { label: 'Usia', chart: 'bar', note: 'Estimated Age: dihitung dari tahun lahir demo (tanpa tanggal lahir lengkap).',
    rows: (l) => cat(l, p => { if (placeholder(p) || !p.birth) return 'Unassigned'; const a = YEAR - Number(p.birth); return (AGE.find(([, t]) => t(a)) || ['Unassigned'])[0]; }, AGE.map(x => x[0])) },
  edu: { label: 'Pendidikan', chart: 'bar', rows: (l) => cat(l, p => blank(p.education) ? 'Unassigned' : p.education, ['SMA/SMK', 'D1 Spa', 'D3', 'S1'].concat([...new Set(l.map(p => p.education).filter(v => !blank(v) && !['SMA/SMK', 'D1 Spa', 'D3', 'S1'].includes(v)))])) },
  rel: { label: 'Agama', chart: 'donut', rows: (l) => cat(l, p => blank(p.religion) ? 'Unassigned' : p.religion) },
  gender: { label: 'Jenis Kelamin', chart: 'donut', rows: (l) => cat(l, p => placeholder(p) || blank(p.gender) ? 'Unassigned' : p.gender === 'L' ? 'Laki-laki' : 'Perempuan', ['Perempuan', 'Laki-laki']) },
  marital: { label: 'Status Perkawinan', chart: 'donut', rows: (l) => cat(l, p => blank(p.marital) ? 'Unassigned' : p.marital, ['Kawin', 'Belum kawin']) },
  tenure: { label: 'Lama Kerja', chart: 'bar', note: 'Dihitung dari tanggal bergabung sampai hari ini. Karyawan inactive: Data Unavailable karena tanggal keluar tidak tersedia.',
    rows: (l) => cat(l.filter(p => !isInactive(p)), p => blank(p.joined) || p.joined > HR.TODAY ? 'Unassigned' : (TEN.find(([, t]) => t(years(p.joined, HR.TODAY))) || ['Unassigned'])[0], TEN.map(x => x[0])) }
};
function demographics(sets, params) {
  const sc = statusScope(params, 'edb_demo', 'active'), list = sets.base.filter(sc.test);
  const dim = DIMS[params.edb_dim] ? params.edb_dim : 'age';
  const cards = Object.entries(DIMS).map(([k, d]) => {
    const base = k === 'tenure' ? list.filter(p => !isInactive(p)) : list;
    const rows = protect(d.rows(list)), top = rows.filter(r => r.label !== 'Unassigned' && r.n > 0 && !r.masked).sort((a, b) => b.n - a.n)[0];
    const val = k === 'tenure' && !base.length && list.length ? NA : top ? `<b>${esc(top.label)}</b><span>${num(top.n)} · ${pctTxt(top.n, base.length)}</span>` : (rows.some(r => r.masked) ? '<b>Disamarkan</b><span>kelompok kecil</span>' : '<b>—</b><span>Tidak ada record</span>');
    return `<button type="button" class="edb-dcard${k === dim ? ' on' : ''}" data-edb-set="edb_dim" data-edb-val="${k}" aria-pressed="${k === dim}" data-edb-dcard="${k}"><span class="edb-dc-lbl">${d.label}</span><span class="edb-dc-val">${val}</span><span class="edb-dc-sub muted small">Kategori dominan</span></button>`;
  }).join('');
  const d = DIMS[dim], rows = protect(d.rows(list)), denom = dim === 'tenure' ? list.filter(p => !isInactive(p)).length : list.length;
  const inactN = dim === 'tenure' ? list.filter(isInactive).length : 0;
  const detail = d.chart === 'bar' ? hbar(rows, denom, { attr: `data-edb-chart="demo-${dim}"` }) : donut(rows, denom, [num(denom), 'record'], { attr: `data-edb-chart="demo-${dim}"`, aria: d.label });
  return panel('demographics', 'Employee Demographics', `<div class="edb-dcards" role="group" aria-label="Pilih profil">${cards}</div>
    <div class="edb-detail" data-edb-detail="${dim}"><h3>${d.label}${dim === 'age' ? ' <span class="status-chip sandbox" data-edb-estimated>Estimated Age</span>' : ''}</h3>${detail}
    ${d.note ? `<p class="muted small">${d.note}</p>` : ''}${inactN ? `<p class="small" data-edb-tenure-na>${num(inactN)} record inactive: ${NA}</p>` : ''}
    <p class="muted small" data-edb-privacy>Perlindungan data (simulasi): kelompok 1–2 orang ditampilkan "&lt; 3" tanpa persentase; bila perlu kelompok lain ikut disamarkan agar jumlahnya tidak dapat dihitung. Tidak ada drill-down ke daftar orang.</p></div>`, selector(sc));
}

/* ---------- 7. Employee Trend ---------- */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function trend(sets, params) {
  const list = sets.noStatus; /* status historis tidak tersedia: status saat ini tidak dipakai sebagai pengganti */
  const ys = sets.all.map(p => Number(String(p.joined || '').slice(0, 4))).filter(Boolean);
  const y0 = Math.min(YEAR, ...ys), yrs = []; for (let y = YEAR; y >= y0; y--) yrs.push(y);
  const year = yrs.includes(Number(params.edb_year)) ? Number(params.edb_year) : YEAR;
  const vals = MONTHS.map((m, i) => (year === YEAR && i + 1 > MONTH) ? null : list.filter(p => String(p.joined || '').startsWith(`${year}-${String(i + 1).padStart(2, '0')}`)).length);
  const max = Math.max(1, ...vals.filter(v => v != null));
  const W = 600, Hh = 170, pad = 28, bw = (W - pad * 2) / 12;
  const bars = vals.map((v, i) => {
    const x = pad + i * bw;
    const lbl = `<text x="${(x + bw / 2).toFixed(1)}" y="${Hh - 6}" text-anchor="middle" class="edb-ax">${MONTHS[i]}</text>`;
    if (v == null) return lbl;
    const h = v / max * (Hh - 50);
    return `<rect x="${(x + bw * 0.22).toFixed(1)}" y="${(Hh - 22 - h).toFixed(1)}" width="${(bw * 0.56).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="#1f9d55" data-edb-month="${i + 1}" data-edb-join="${v}"><title>${MONTHS[i]} ${year}: New Join ${v}</title></rect><text x="${(x + bw / 2).toFixed(1)}" y="${(Hh - 26 - h).toFixed(1)}" text-anchor="middle" class="edb-ax-v">${v}</text>${lbl}`;
  }).join('');
  const svg = `<svg class="edb-trend-svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Employee Trend ${year}: New Join per bulan"><line x1="${pad}" x2="${W - pad}" y1="${Hh - 22}" y2="${Hh - 22}" stroke="#e7e4dc"></line>${bars}</svg>`;
  const total = vals.filter(v => v != null).reduce((a, v) => a + v, 0);
  const statusNote = STATUS().values.includes(params.status) ? `<p class="small edb-warn" data-edb-trend-status>Filter Employee Status (${esc(params.status)}) belum dapat diterapkan pada Employee Trend karena histori status tidak tersedia.</p>` : '';
  const yearSel = `<label class="edb-year">Tahun <select data-edb-year>${yrs.map(y => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
  return panel('trend', 'Employee Trend', `<ul class="edb-tlegend">
      <li data-edb-series="active"><span class="edb-sw-line"></span>Active Employee · ${NA}</li>
      <li data-edb-series="join"><span class="edb-sw" style="background:#1f9d55"></span>New Join · <b>${num(total)}</b> (${year}${year === YEAR ? ` s.d. ${MONTHS[MONTH - 1]}` : ''})</li>
      <li data-edb-series="exit"><span class="edb-sw" style="background:#c53030"></span>Employee Exit · ${NA}</li>
      <li data-edb-series="net"><span class="edb-sw na"></span>Net Employee Growth · ${NA}</li></ul>
    <div class="edb-trend-wrap">${svg}</div>${statusNote}
    <p class="muted small">New Join dari tanggal bergabung record demo, dikelompokkan dengan penempatan saat ini. Histori headcount, tanggal keluar dan Net Growth belum tersedia sehingga garis dan bar tidak digambar. Bulan mendatang tidak ditampilkan.</p>`, yearSel);
}

/* ---------- 8. Data Completeness ---------- */
function dataCompleteness(sets, params) {
  const sc = statusScope(params, 'edb_cmp', 'all'), list = sets.base.filter(sc.test), r = completeness(list);
  const R = 46, C = 2 * Math.PI * R, pct = r.complete == null || !r.total ? null : r.complete / r.total;
  const ring = `<svg viewBox="0 0 120 120" class="edb-ring" role="img" aria-label="Overall Data Completeness ${pct == null ? (r.total ? 'Not Verified' : 'N/A') : Math.round(pct * 100) + '%'}"><circle r="${R}" cx="60" cy="60" fill="none" stroke="#f0ede6" stroke-width="12" ${pct == null ? 'stroke-dasharray="4 5"' : ''}></circle>${pct == null ? '' : `<circle r="${R}" cx="60" cy="60" fill="none" stroke="#c99a2e" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(pct * C).toFixed(2)} ${C.toFixed(2)}" transform="rotate(-90 60 60)"></circle>`}<text x="60" y="${pct == null ? 64 : 66}" text-anchor="middle" class="${pct == null ? 'edb-ring-nv' : 'edb-ring-big'}">${pct == null ? (r.total ? 'Not Verified' : 'N/A') : pctTxt(r.complete, r.total)}</text></svg>`;
  const bars = `<ul class="edb-bars" data-edb-chart="completeness">${r.cats.map(c => {
    const v = !c.applicable ? 'N/A' : c.complete == null ? NV : pctTxt(c.complete, c.applicable);
    const bar = c.complete == null || !c.applicable ? '<span class="edb-bar-na"></span>' : `<span class="edb-bar-fill gold" style="width:${(c.complete / c.applicable * 100).toFixed(1)}%"></span>`;
    return `<li class="edb-bar-row" data-edb-row="${c.k}" data-edb-value="${c.complete == null ? 'nv' : c.complete}"><span class="edb-bar-label">${c.label}${c.incomplete ? ` <span class="muted small">${num(c.incomplete)} belum lengkap</span>` : ''}</span><span class="edb-bar-track">${bar}</span><span class="edb-bar-val">${v}</span></li>`;
  }).join('')}</ul>`;
  const miss = Object.entries(r.missing).sort((a, b) => b[1] - a[1]);
  return panel('completeness', 'Employee Data Completeness', `<div class="edb-cmp">${ring}<dl class="edb-cmp-stats">
      <div><dt>Total Records</dt><dd data-edb-cmp="total">${num(r.total)}</dd></div>
      <div><dt>Complete</dt><dd data-edb-cmp="complete">${r.complete == null ? NV : num(r.complete)}</dd></div>
      <div><dt>Incomplete (terverifikasi)</dt><dd data-edb-cmp="incomplete">${num(r.incomplete)}</dd></div>
      <div><dt>Target</dt><dd>100%</dd></div></dl></div>${bars}
    ${miss.length ? `<p class="small" data-edb-missing><b>Missing information:</b> ${miss.map(([k, n]) => `${esc(k)} ${num(n)}`).join(' · ')}</p>` : ''}
    <p class="muted small">Dihitung per Employee Record. NIK, tanggal lahir lengkap, alamat domisili, kontak darurat dan KTP tidak ada di sumber data demo, sehingga status record tersebut Not Verified (bukan dianggap kosong atau lengkap). NPWP/BPJS belum dihitung (menunggu ketentuan). Tidak memuat kontrak, gaji atau payroll.</p>`, selector(sc));
}

/* ---------- rakitan ---------- */
function dashboard(params) {
  /* hanya role dengan izin "people" existing (agregat cakupan); ESS/self dan role tanpa akses tidak mendapat dashboard */
  if (!HR.can(role(), 'people') || HR.roleDef(role()).scope === 'self') return '';
  const sets = scoped(params);
  if (!sets.all.length) return '';
  const active = GF_KEYS.filter(([k]) => params[k]).length + (STATUS().values.includes(params.status) ? 1 : 0);
  return `<section class="edb" data-edb aria-label="Employee Dashboard">
    <div class="edb-top"><h2>Employee Dashboard</h2><span class="edb-sim" data-edb-sim>SIMULASI · DATA DEMO</span></div>
    <p class="muted small">Arsip demo ${num(sets.all.length)} orang sintetis di cakupan ${esc(HR.roleDef(role()).label)}${active ? ` · ${active} Global Filter aktif · ${num(sets.base.length)} record` : ''}. Angka ini terpisah dari data karyawan asli dan tidak dipakai untuk payroll. Status karyawan bersifat simulasi.</p>
    ${summary(sets.base)}
    <div class="grid g2 edb-row">${byBU(sets, params)}${byOutlet(sets, params)}</div>
    ${demographics(sets, params)}
    <div class="grid g2 edb-row">${empType(sets, params)}${dataCompleteness(sets, params)}</div>
    ${trend(sets, params)}
  </section>`;
}
H.HOOKS.empDashboard = dashboard;
H.EDB = { protect, completeness, statusScope, scoped };

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-edb] [data-edb-set]'); if (!b || b.disabled) return;
  const { id, params } = H.parseHash(), k = b.dataset.edbSet, v = b.dataset.edbVal;
  H.go(id, { ...params, [k]: v, arsip: params.arsip }, true);
  setTimeout(() => document.querySelector(`[data-edb] [data-edb-set="${k}"][data-edb-val="${v}"]`)?.focus(), 30);
});
document.addEventListener('change', (ev) => {
  const s = ev.target.closest('[data-edb] [data-edb-year]'); if (!s) return;
  ev.stopPropagation();
  const { id, params } = H.parseHash();
  H.go(id, { ...params, edb_year: s.value }, true);
  setTimeout(() => document.querySelector('[data-edb] [data-edb-year]')?.focus(), 30);
}, true);
})();
