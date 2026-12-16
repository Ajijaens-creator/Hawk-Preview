/* JAENS ERP · Portal HRD · F7 Payroll & People Budgeting — DATA DEMO / SIMULASI.
   NV01 Dashboard Payroll (hrd-payroll) · NV02 Komponen & Aturan (hrd-pay-rules) · NV03 Rekonsiliasi Komisi POS (hrd-pay-commission) ·
   NV04 Proses Payroll (hrd-pay-process) · NV05 Slip & Status Bayar (hrd-pay-slip) · NV06 Kasbon & Reimburse (hrd-finance / hrd-cash / hrd-reimburse) ·
   NV07 Laporan Payroll, Pajak & BPJS (hrd-reports) · NV08 Handoff Finance (hrd-pay-handoff) · NV09 Dashboard People Budgeting (hrd-budget) ·
   NV10 Rencana Anggaran (hrd-bud-plan) · NV11 Simulasi Rekrutmen & Outlet Baru (hrd-bud-sim) · NV12 Tren Bulanan & Kurva S (hrd-bud-trend). */
(() => {
const H = window.HL;
const { esc, table, card, qs, link, rp } = H;
const hr = () => { const h = HR.ensure(H.state); HR.EXT.ensure?.(h); return h; };
const f7 = () => hr().f7;
const role = () => H.prefs.role;
const def = () => HR.roleDef(role());
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const empName = (id) => id ? (hr().people.find(p => p.id === id)?.name || id) : '—';
const pct = (u, d = 1) => u === null || u === undefined || Number.isNaN(u) ? '—' : `${(u * 100).toFixed(d).replace(/\.0$/, '')}%`;
const jt = (x) => x === null || x === undefined ? '—' : `Rp${(x / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
const tabs = (route, cur, list, params = {}, key = 'tab') => `<nav class="tabs" aria-label="Bagian">${list.map(([k, l]) => `<a class="tab${k === cur ? ' on' : ''}" href="#${route}${qs({ ...params, [key]: k })}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
const denied = (why) => `<section class="card hr-denied" role="alert"><h2>Akses ditolak</h2><p>${why}</p><div class="actions"><button type="button" class="btn" data-hr-role="hrd">Ganti ke Manager HRD</button></div></section>`;
const register = (id, fn, title) => { H.REGISTRY[id] = fn; fn.title = title; };
const KC = ['g-teal', 'g-violet', 'g-blue', 'g-gold'];
const kpiLinks = (es) => `<section class="grid g4 keep2 kpis">${es.map(([l, v, h, sub], i) => `<a class="kpi ${KC[i % 4]}" href="${h}"><div class="lbl">${l}</div><div class="val">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</a>`).join('')}</section>`;
const MGR = () => role() === 'hrd';
const AGG = () => ['hrd', 'owner', 'finance-manager'].includes(role());
const only = (fn, who = 'mgr') => (p) => (who === 'mgr' ? MGR() : who === 'fin' ? ['hrd', 'finance-manager', 'owner'].includes(role()) : AGG()) ? fn(p) : denied(`Role demo <b>${esc(def().label)}</b> tidak membuka ${who === 'mgr' ? 'payroll, slip dan nominal personal (khusus Manager HRD)' : 'agregat biaya tenaga kerja'}. Tidak ada nominal yang dimuat.`);
const period = (p) => p.period === '2610' ? '2610' : '2611';
const demo = (extra = '') => `<p class="active-filters">${chip('DATA DEMO · R&D', 'sandbox')} Nominal, slip, jurnal & laporan sintetis · tarif pajak/BPJS versi aturan simulasi${extra}</p>`;
const perBar = (route, params) => `<p class="active-filters">Periode: ${['2610', '2611'].map(k => k === period(params) ? `<b>${HR7.PERIODS[k].label}</b>` : link(route + qs({ ...params, period: k }), HR7.PERIODS[k].label)).join(' · ')}</p>`;
const scopeSel = (params, all = true) => `<label>Cakupan<select name="scope">${all ? '<option value="">Semua</option>' : ''}${HR.OUTLETS.map(o => `<option value="${o.id}" ${params.scope === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}<option value="${HR.HQ.id}" ${params.scope === HR.HQ.id ? 'selected' : ''}>${esc(HR.HQ.name)}</option></select></label>`;
const inScope = (l, s) => !s || l.loc === s;
const bstat = (b) => !b ? chip('Belum dibuat', 'sandbox') : chip(`${b.status} · v${b.version}`, b.status === 'Dikunci' ? 'ready' : b.status === 'Direview' ? 'planned' : 'sandbox');

/* ---------- NV01 Dashboard Payroll ---------- */
function dashboard(params) {
  const P = period(params), h = hr(), b = HR7.batchOf(h, P);
  if (role() === 'finance-manager' && (!b || b.status !== 'Dikunci')) return demo() + perBar('hrd-payroll', params) + card('Belum ada agregat disetujui', `<p>Finance melihat agregat batch yang sudah dikunci Manager HRD. ${HR7.PERIODS[P].label}: ${b ? esc(b.status) : 'belum dibuat'}.</p><p>${link('hrd-payroll' + qs({ period: '2610' }), 'Buka Oktober 2026 (dikunci)')}</p>`);
  const ls = HR7.batchLines(h, P).filter(l => inScope(l, params.scope)), t = HR7.totals(ls);
  const exc = HR7.excluded(h, P), src = HR7.sources(h, P);
  const pays = b?.payments || {}, paid = ls.filter(l => pays[l.emp]?.status === 'Sudah Bayar').length, fail = ls.filter(l => ['Gagal', 'Sebagian'].includes(pays[l.emp]?.status)).length;
  const sp = { period: P, scope: params.scope || '' };
  const rows = [...HR.OUTLETS, HR.HQ].map(o => { const x = HR7.totals(ls.filter(l => l.loc === o.id)); return [MGR() ? link('hrd-pay-slip' + qs({ period: P, scope: o.id }), o.name) : esc(o.name), x.n, rp(x.gross), rp(x.ded), rp(x.thp), rp(x.employer), rp(x.cost)]; }).filter(r => r[1]);
  return demo() + perBar('hrd-payroll', params) + `<form id="filters" class="filters" aria-label="Filter payroll"><input type="hidden" name="period" value="${P}">${scopeSel(params)}<label>Grup slip<select name="group"><option>Slip Gaji Karyawan</option></select></label><button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>` +
    kpiLinks([['Karyawan dalam batch', t.n, MGR() ? '#hrd-pay-slip' + qs(sp) : '#hrd-payroll' + qs(sp), `${exc.length} di luar periode (mulai kemudian)`], ['Total take-home pay', jt(t.thp), MGR() ? '#hrd-pay-process' + qs(sp) : '#hrd-pay-handoff' + qs(sp), `bruto ${jt(t.gross)} − potongan ${jt(t.ded)}`], ['Biaya perusahaan', jt(t.cost), '#hrd-budget', `+ BPJS perusahaan ${jt(t.employer)}`], ['Status proses', b ? b.status : 'Belum dibuat', MGR() ? '#hrd-pay-process' + qs({ period: P }) : '#hrd-pay-handoff' + qs({ period: P }), b?.status === 'Dikunci' ? `Sudah Bayar ${paid} · Gagal/Sebagian ${fail} · Siap Bayar ${t.n - paid - fail}` : 'belum siap bayar']]) +
    card('Kelengkapan sumber', table(['Sumber', 'Status'], src.map(([n, s, tone]) => [esc(n), chip(s, tone)]))) +
    card(`Per outlet / Office · ${HR7.PERIODS[P].label}`, table(['Cakupan', 'Orang', 'Bruto', 'Potongan', 'Take-home pay', 'BPJS perusahaan', 'Biaya'], rows) + `<p class="muted small">Total dashboard = jumlah slip pada batch ${b?.id || HR7.batchId(P)} dengan filter yang sama. Take-home pay ≠ biaya tenaga kerja.</p>`) +
    (exc.length && MGR() ? card('Di luar periode', table(['Karyawan', 'Keterangan'], exc.map(e => [esc(empName(e.emp)) + ' · ' + e.emp, esc(e.excluded)]))) : '');
}

/* ---------- NV02 Komponen & Aturan (NP-HAWK-HRD-F7-002 · DEMO MODE) ----------
   18 komponen awal sesuai NV F7-NV02 Rev 1.3. Lapisan tampilan: slip(), RULES0 dan versi aturan existing tidak diubah.
   Status Active/Inactive dan komponen tambahan hanya state demo; tidak ada request ke API. */
const nv02Toggle = (c) => {
  const on = c.status === 'Active', to = on ? 'Inactive' : 'Active';
  const lock = on && c.locked;
  return `<button type="button" class="pay-switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="Status ${esc(c.name)}: ${c.status}" data-nv02-toggle data-id="${esc(c.id)}" data-name="${esc(c.name)}" data-to="${to}"${lock ? ' disabled title="Komponen wajib, tidak dapat dinonaktifkan"' : ''}><span class="knob" aria-hidden="true"></span><span class="lbl">${c.status}</span></button>${lock ? '<small class="muted pay-lock">wajib</small>' : ''}`;
};
const nv02Formula = (c) => {
  const extra = c.basis === 'thr' ? `<br>${chip('USULAN SIMULASI', 'sandbox')} <small class="muted">bukan formula payroll aktual; validasi regulasi diperlukan</small>`
    : c.basis === 'verify' ? `<br>${chip('TO VERIFY', 'planned')}`
    : c.existing && c.basis === 'flex' ? `<br><small class="muted">Rumus existing tetap dipakai simulasi slip: ${esc(c.existing)}</small>`
    : c.ref ? `<br><small class="muted">${esc(c.note)}</small>` : c.note && c.demo && !c.added ? `<br><small class="muted">${esc(c.note)}</small>` : c.added ? `<br><small class="muted">${esc(c.note)}</small>` : '';
  return `${c.basis === 'flex' ? `<b data-nv02-flex>${esc(c.formula)}</b>` : esc(c.formula)}${extra}`;
};
function nv02AddForm(rows) {
  const names = JSON.stringify(rows.map(r => r.name.trim().toLowerCase()).concat(f7().rules.map(r => r.name.trim().toLowerCase())));
  return card('Tambah Komponen Payroll', `<p class="muted small">${chip('DEMO MODE', 'sandbox')} Disimpan ke state demo browser. Tidak dikirim ke API payroll aktual dan tidak masuk slip.</p>
    <form class="workflow-form" data-nv02-form data-submit="hr:component-add" data-after="hrd-pay-rules?added={id}" data-names='${esc(names)}' novalidate>
      <label>Rule ID<input name="rid" value="${esc(HR7.nextComponentId(f7()))}" readonly aria-readonly="true"><small class="muted">Auto generate · identitas demo</small></label>
      <label>Nama Komponen *<input name="name" required minlength="3" maxlength="60" autocomplete="off" aria-describedby="nv02-name-err"><small class="field-err" id="nv02-name-err" data-nv02-err="name" role="alert"></small></label>
      <label>Jenis Komponen *<select name="kind" required><option value="Pendapatan">Pendapatan</option><option value="Potongan">Potongan</option></select></label>
      <label>Rumus / Ketentuan<textarea name="formula" rows="2" maxlength="300">${HR7.FLEX}</textarea><small class="muted">Teks keterangan saja, tidak dieksekusi sebagai rumus.</small></label>
      <label>Tanggal Efektif *<input type="date" name="from" required aria-describedby="nv02-from-err"><small class="field-err" id="nv02-from-err" data-nv02-err="from" role="alert"></small></label>
      <label>Versi<input name="ver" value="v1" readonly aria-readonly="true"></label>
      <label>COA<input name="coa" maxlength="60" placeholder="TO VERIFY Finance"><small class="muted">Opsional · kosong = TO VERIFY Finance</small></label>
      <label>Status<select name="status"><option value="Active">Active</option><option value="Inactive">Inactive</option></select></label>
      <div class="actions"><a class="btn ghost" href="#hrd-pay-rules" data-nv02-cancel>Batal</a><button class="btn" type="submit" data-nv02-save disabled>Simpan</button></div>
    </form>`, 'pay-nv02-form');
}
function thrCard() {
  const base = 3600000, rows = [1, 6, 11, 12, 24].map(m => [`${m} bulan`, rp(HR7.thrDemo(base, m)), m < 12 ? `${m} ÷ 12 × ${rp(base)}` : `1 × ${rp(base)}`]);
  return card('Usulan THR · simulasi Demo Mode', `<p>${chip('USULAN SIMULASI', 'sandbox')} Dasar perhitungan <b>Gaji Pokok saja</b> (usulan PIC). Tidak memasukkan Tunjangan Jabatan, Transport, Makan maupun pendapatan tambahan lain.</p>` +
    table(['Masa kerja', 'THR (contoh Gaji Pokok Rp3.600.000)', 'Perhitungan'], rows) +
    '<p class="muted small">Bukan formula payroll aktual dan belum dinyatakan sesuai regulasi. Rumus existing pada riwayat versi (gaji pokok + tunjangan tetap) tidak diubah. Bila ada tunjangan tetap yang wajib menjadi dasar THR, perlu keputusan PIC dan Owner. Jadwal pembayaran dan histori THR tidak berubah.</p>', 'pay-thr');
}
function nv02Dialog() {
  return `<dialog class="pk-dialog" data-nv02-dialog aria-labelledby="nv02-dlg-t"><h2 id="nv02-dlg-t"></h2><p data-nv02-dlg-body></p><p class="muted small" data-nv02-dlg-note></p><div class="actions"><button type="button" class="btn ghost" data-nv02-dlg-cancel>Batal</button><button type="button" class="btn" data-nv02-dlg-ok data-action="hr:component-status" data-after="hrd-pay-rules">Konfirmasi</button></div></dialog>`;
}
function rules(params) {
  const h = hr(), r = params.id && f7().rules.find(x => x.id === params.id);
  const ex = HR7.slip(h, 'EMP-0001', '2610');
  const rows = HR7.components(h), sum = HR7.componentSummary(rows), shown = rows.find(c => c.id === params.id);
  const detail = r ? card(`${r.id} · ${esc(shown ? shown.name : r.name)}${shown?.renamed ? ` <small class="muted">(nama sebelumnya: ${esc(shown.renamed)})</small>` : ''}`, table(['Versi', 'Efektif', 'Rumus', 'Nilai', 'Oleh', 'Alasan'], r.versions.map(v => [`v${v.v}`, HR7.PERIODS[v.from]?.label || v.from, esc(v.formula), v.value ?? '—', esc(v.by), esc(v.note)])) +
    (HR7.NV02_HIDDEN.includes(r.id) ? `<p class="muted small">${chip('Disembunyikan dari daftar', 'sandbox')} Tetap aktif dan dipakai perhitungan simulasi; tidak dihapus atau dinonaktifkan.</p>` : '') +
    `<p>Periode Oktober (dikunci) merujuk v${f7().batches.find(b => b.period === '2610').snapshot.versions[r.id] || 1}. November memakai v${HR7.ruleAt(f7(), r.id, '2611').v}. COA: ${esc(r.coa)}</p>` +
    `<form class="workflow-form" data-submit="hr:rule-version" data-after="hrd-pay-rules?id=${r.id}"><input type="hidden" name="id" value="${r.id}"><label>Nilai baru<input name="value" value="${esc(r.versions[r.versions.length - 1].value ?? '')}"></label><label>Efektif periode<select name="from"><option value="2611">November 2026</option><option value="2612">Desember 2026</option><option value="2610">Oktober 2026 (dikunci)</option></select></label><label>Alasan<input name="note" placeholder="mis. kenaikan komisi hot stone"></label><button class="btn">Simpan versi aturan</button></form>`) + (r.id === 'RUL-THR' ? thrCard() : '') : '';
  const idCell = (c) => c.demo ? `<span class="mono">${esc(c.id)}</span>${c.added ? ' ' + chip('baru', 'ready') : ''}` : link('hrd-pay-rules' + qs({ id: c.id }), c.id);
  const list = `<div class="pay-nv02-bar"><p class="muted small">${chip('DEMO MODE', 'sandbox')} Susunan komponen F7-NV02 Rev 1.3. Status hanya simulasi dan tidak mengubah slip, histori payroll, maupun data aktual.</p><a class="btn" href="#hrd-pay-rules${qs({ add: 1 })}" data-nv02-add>+ Tambah Komponen</a></div>` +
    table(['Rule ID', 'Komponen', 'Jenis', 'Rumus (Versi Terakhir)', 'Versi', 'COA', 'Status'], rows.map(c => [idCell(c), `${esc(c.name)}${c.renamed ? `<br><small class="muted">sebelumnya: ${esc(c.renamed)}</small>` : ''}`, c.kind, nv02Formula(c), c.version, esc(c.coa), nv02Toggle(c)]), 'pay-nv02') +
    `<p class="pay-nv02-sum" data-nv02-sum aria-live="polite"><b>Total ${sum.total} komponen</b> · Pendapatan ${sum.earn} · Potongan ${sum.ded} · Pengali ${sum.mult} · Berbasis aturan ${sum.rule} · Nominal Fleksibel ${sum.flex}${sum.custom ? ` · Rumus lain (demo) ${sum.custom}` : ''} · <span class="ok">Active ${sum.active}</span> · Inactive ${sum.inactive}</p>` +
    `<p class="muted small">Tidak ada tombol hapus: komponen Inactive tetap tercatat dan dapat diaktifkan kembali. Reimburse via payroll, serta RUL-TUNJ dan RUL-BPJS (ditampilkan terpisah) disembunyikan dari daftar ini tanpa dihapus; perhitungan simulasi tetap memakainya. COA komponen baru menunggu konfirmasi Finance.</p>`;
  return demo() + detail + (params.add ? nv02AddForm(rows) : '') + card('Komponen & aturan', list) + nv02Dialog() +
    card(`Contoh perhitungan · ${esc(ex.name)} · Oktober 2026`, table(['Komponen', 'Nominal', 'Aturan', 'Keterangan'], [...ex.earnings.map(([n, v, r2, k]) => [esc(n), rp(v), r2, esc(k)]), ['<b>Bruto</b>', `<b>${rp(ex.gross)}</b>`, '', ''], ...ex.ded.map(([n, v, r2, k]) => [esc(n), '−' + rp(v), r2, esc(k)]), ['<b>Take-home pay</b>', `<b>${rp(ex.thp)}</b>`, '', 'sama dengan THP roster F1']]) + '<p class="muted small">Template slip: TPL-LAYOUT (Pengaturan › Layout & Template). Gaji pokok dummy adalah hasil kalibrasi THP, bukan acuan UMK. Contoh slip memakai aturan existing (Tunjangan dan BPJS gabungan).</p>');
}
/* NV02: dialog konfirmasi status + validasi form tambah komponen (tanpa dialog browser) */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-nv02-toggle]');
  if (t && !t.disabled) {
    const d = document.querySelector('[data-nv02-dialog]'); if (!d) return;
    const off = t.dataset.to === 'Inactive', n = t.dataset.name;
    d.querySelector('h2').textContent = off ? 'Nonaktifkan Komponen?' : 'Aktifkan Komponen?';
    d.querySelector('[data-nv02-dlg-body]').textContent = off ? `Apakah Anda yakin ingin menonaktifkan komponen ${n}?` : `Apakah Anda yakin ingin mengaktifkan kembali komponen ${n}?`;
    d.querySelector('[data-nv02-dlg-note]').textContent = off ? 'Komponen tidak akan digunakan pada payroll baru. Histori payroll sebelumnya tetap tersimpan. (Simulasi demo)' : 'Komponen akan tersedia kembali untuk payroll baru sesuai aturan. Histori tidak berubah. (Simulasi demo)';
    const ok = d.querySelector('[data-nv02-dlg-ok]'); ok.textContent = off ? 'Nonaktifkan' : 'Aktifkan'; ok.dataset.id = t.dataset.id; ok.dataset.status = t.dataset.to;
    d.showModal(); ok.focus(); return;
  }
  if (e.target.closest('[data-nv02-dlg-cancel]')) e.target.closest('dialog').close();
  if (e.target.closest('[data-nv02-dlg-ok]')) e.target.closest('dialog').close();
});
const nv02Check = (form) => {
  const nm = form.elements.namedItem('name'), names = JSON.parse(form.dataset.names || '[]'), name = nm.value.trim().replace(/\s+/g, ' ').toLowerCase(), from = form.elements.namedItem('from').value;
  const dup = !!name && names.includes(name), short = name.length > 0 && name.length < 3;
  form.querySelector('[data-nv02-err="name"]').textContent = dup ? 'Nama komponen sudah ada. Gunakan nama lain.' : short ? 'Minimal 3 karakter.' : '';
  nm.setAttribute('aria-invalid', String(dup || short));
  form.querySelector('[data-nv02-save]').disabled = !name || short || dup || !from;
  return !(dup || short || !name || !from);
};
document.addEventListener('input', (e) => { const f = e.target.closest('[data-nv02-form]'); if (f) nv02Check(f); });
document.addEventListener('change', (e) => { const f = e.target.closest('[data-nv02-form]'); if (f) nv02Check(f); });
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-nv02-form]'); if (!f || nv02Check(f)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!f.elements.namedItem('name').value.trim()) f.querySelector('[data-nv02-err="name"]').textContent = 'Nama Komponen wajib diisi.';
  if (!f.elements.namedItem('from').value) f.querySelector('[data-nv02-err="from"]').textContent = 'Tanggal Efektif wajib diisi.';
}, true);

/* ---------- NV03 Rekonsiliasi Komisi POS (NP F7-NV03 · DEMO) ----------
   Periode komisi 26–25 (khusus NV03, keputusan Owner 2026-12-02). Simulasi: tidak mengubah slip/batch/POS. */
const NV03_OUT = [['', 'All Outlet'], ['OUT-UBD', 'Spa Ubud'], ['OUT-SHT', 'Spa Shanti'], ['OUT-TRL', 'Spa Triloka'], ['OUT-BSM', 'Spa Bisma']];
const nv03Def = () => { const d = HR.TODAY || '2026-11-13'; let m = +d.slice(5, 7), y = +d.slice(0, 4); if (+d.slice(8, 10) > 25) { m += 1; if (m > 12) { m = 1; y += 1; } } return { m, y }; };
const nv03Q = (params) => { const d = nv03Def(); const m = +params.m >= 1 && +params.m <= 12 ? +params.m : d.m, y = [2025, 2026, 2027].includes(+params.y) ? +params.y : d.y, outlet = NV03_OUT.some(o => o[0] === params.outlet) ? params.outlet || '' : ''; return { m, y, outlet }; };
const jam = (mins) => `${(mins / 60).toLocaleString('id-ID', { maximumFractionDigits: 2 })} jam`;
const outName = (o) => o ? HR.locName(o) : 'All Outlet';
function commission(params) {
  const h = hr(), Q = nv03Q(params), r = HR7.recon(h, { month: Q.m, year: Q.y, outlet: Q.outlet }), P = r.period, c = r.cards;
  const base = { m: Q.m, y: Q.y, outlet: Q.outlet || undefined };
  const url = (x = {}) => '#hrd-pay-commission' + qs({ ...base, ...x });
  const head = `<p class="active-filters">${chip('DEMO', 'sandbox')} Mode Demo · data sintetis · periode komisi ${chip(P.text, 'planned')} · ${esc(outName(Q.outlet))}${r.lock ? ' · ' + chip(`Payroll ${r.lock.id} Dikunci`, 'bad') : ''}</p>`;
  const filters = `<form id="filters" class="filters" aria-label="Filter komisi"><label>Bulan<select name="m">${HR7.MONTHS_ID.map((n, i) => `<option value="${i + 1}" ${i + 1 === Q.m ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Tahun<select name="y">${[2025, 2026, 2027].map(y => `<option ${y === Q.y ? 'selected' : ''}>${y}</option>`).join('')}</select></label><label>Outlet<select name="outlet">${NV03_OUT.map(([k, l]) => `<option value="${k}" ${k === Q.outlet ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button type="button" class="btn ghost" data-action="filter-reset">Reset</button><p class="muted small nv03-range" data-nv03-range>Periode: <b>${esc(P.text)}</b> (tanggal 26 bulan sebelumnya s.d. 25, inklusif)</p></form>`;
  const na = !r.available;
  const kp = kpiLinks([
    ['Total Komisi Outlet', na ? '—' : rp(c.total), url(), na ? 'Data Unavailable' : `${c.therapists} therapist · ${c.treatments} treatment`],
    ['Transaksi Four Hands', na ? '—' : `${c.fourTx} transaksi`, url({ view: 'four' }), 'Durasi penuh per therapist'],
    ['Transaksi Refund', na ? '—' : `${c.refundTx} transaksi`, url({ view: 'refund' }), 'Komisi tetap jika treatment selesai'],
    ['Penyesuaian Komisi', na ? '—' : rp(c.adj), url({ view: 'adj' }), `Koreksi sebelum pembayaran${c.adjPlus || c.adjMinus ? ` · +${rp(c.adjPlus)} / −${rp(c.adjMinus)}` : ''}`]
  ]);
  if (na) return head + filters + kp + `<section class="card hr-empty" role="status" data-nv03-unavailable><h2>Data Unavailable</h2><p>Tidak ada transaksi treatment untuk ${esc(outName(Q.outlet))} pada periode ${esc(P.text)}. Nilai ditampilkan “—”, bukan nol. Pilih periode lain atau <button type="button" class="btn ghost sm" data-action="filter-reset">Reset</button>.</p></section>` + nv03Note();
  const four = r.lines.filter(l => l.four && l.status === 'Selesai'), fourTx = [...new Set(four.map(l => l.tx))];
  const refunds = r.lines.filter(l => l.refundIds.length && l.status === 'Selesai');
  const views = params.view === 'four' ? card('Four Hands · durasi penuh per therapist', table(['Transaction ID', 'POS Ref', 'Therapist', 'Grade', 'Durasi', 'Durasi Berkomisi', 'Tarif/Jam', 'Komisi'], four.map(l => [l.tx, esc(l.line), esc(empName(l.emp)) + ` <span class="muted small">${l.emp}</span>`, l.grade, `${l.dur} mnt`, `${l.mins} mnt`, rp(l.rate), rp(l.amount)])) + `<p>Total ${fourTx.length} transaksi = ${rp(four.reduce((s, l) => s + l.amount, 0))} · setiap therapist menerima komisi durasi penuh sesuai grade masing-masing (tidak dibagi).</p>`)
    : params.view === 'refund' ? card('Transaksi Refund · komisi tetap', refunds.length ? table(['Transaction ID', 'POS Ref', 'Therapist', 'Status Treatment', 'Status Refund', 'Komisi'], refunds.map(l => [l.tx, esc(l.line), esc(empName(l.emp)) + ` <span class="muted small">${l.emp}</span>`, esc(l.status), esc(l.refund), rp(l.amount)])) + `<p class="muted small">${new Set(refunds.map(l => l.tx)).size} Transaction ID unik; refund yang tercatat lebih dari sekali dihitung satu kali.</p>` : '<p>Tidak ada refund pada periode ini.</p>')
    : params.view === 'adj' ? card(`Riwayat Penyesuaian · ${esc(P.text)}`, nv03Hist(r.adj, true)) + card('Koreksi terlambat setelah kunci (slip payroll, di luar NV03)', (() => { const adj = HR7.adjustments(h); return adj.length ? table(['Adjustment ID', 'Karyawan', 'Baris asal', 'Nilai', 'Dari → ke', 'Alasan', 'Aturan'], adj.map(a => [a.id, esc(empName(a.emp)), link('hrd-mp-pos' + qs({ line: a.ref }), a.ref), rp(a.amount), `${a.fromPeriod} → ${a.toPeriod}`, esc(a.reason), a.rule])) : '<p>Belum ada refund/koreksi setelah penguncian payroll.</p>'; })()) : '';
  const qRaw = (params.q || '').trim(), q = qRaw.toLowerCase();
  const rows = r.rows.slice().sort((a, b) => b.total - a.total || a.emp.localeCompare(b.emp));
  const shown = q ? rows.filter(x => `${empName(x.emp)} ${x.emp}`.toLowerCase().includes(q)) : rows;
  const tool = `<form class="filters nv03-tools" data-nv03-tools aria-label="Cari therapist"><input type="hidden" name="m" value="${Q.m}"><input type="hidden" name="y" value="${Q.y}"><label class="hr-search">Search<span class="hr-search-box"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" name="q" value="${esc(qRaw)}" placeholder="Cari nama therapist..." autocomplete="off" data-nv03-q></span></label><label>Outlet<select name="outlet" data-nv03-outlet>${NV03_OUT.map(([k, l]) => `<option value="${k}" ${k === Q.outlet ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${r.lock ? `<button type="button" class="btn" disabled title="Periode terkunci">+ Penyesuaian</button>` : `<a class="btn" href="${url({ add: 1, emp: params.emp })}" data-nv03-add>+ Penyesuaian</a>`}</form>`;
  const tot = shown.reduce((s, x) => ({ n: s.n + x.n, mins: s.mins + x.mins, ref: s.ref + x.refunds, total: s.total + x.total }), { n: 0, mins: 0, ref: 0, total: 0 });
  const body = !shown.length ? `<p data-nv03-empty>Data therapist tidak ditemukan untuk "${esc(qRaw)}".</p>` : table(['Nama Therapist', 'Outlet Induk', 'Grade', 'Jumlah Treatment', 'Jam Treatment', 'Refund', 'Komisi'], [...shown.map(x => [`<a href="${url({ emp: x.emp, q: qRaw || undefined })}" data-nv03-emp="${x.emp}">${esc(empName(x.emp))}</a> <span class="muted small">${x.emp}</span>`, (x.help ? chip('Bantuan', 'planned') + ' ' : '') + esc(HR.locName(x.home)), x.grade, x.n, jam(x.mins), x.refunds, rp(x.total) + (x.adj ? ` <span class="muted small">(${x.adj > 0 ? '+' : '−'}${rp(Math.abs(x.adj))})</span>` : '')]), ['<b>TOTAL</b>', '', '', `<b>${tot.n}</b>`, `<b>${jam(tot.mins)}</b>`, `<b>${tot.ref}</b>`, `<b>${rp(tot.total)}</b>`]], 'nv03-rekap');
  const rekap = card(`Rekap Per Therapist · ${esc(outName(Q.outlet))}`, tool + body + `<p class="muted small">Komisi = menit ÷ 60 × tarif grade (C ${rp(HR7.ruleAt(f7(), 'RUL-KOM', P.key).value)} dari RUL-KOM, B ${rp(HR7.NV03_RATE_B)} demo). Dihitung di outlet aktual treatment; All Outlet = satu baris per Employee ID. Penyesuaian dialokasikan ke Outlet Induk.</p>`);
  return head + filters + kp + views + (params.add ? nv03Form(r, Q, params) : '') + (params.emp ? nv03Detail(r, params.emp, url) : '') + rekap + nv03Note();
}
function nv03Hist(adj, withEmp) {
  return adj.length ? table(['Tanggal', ...(withEmp ? ['Therapist'] : []), 'Periode', 'Jenis', 'Nominal', 'Alasan', 'Dicatat oleh'], adj.map(a => [esc(a.at), ...(withEmp ? [esc(empName(a.emp)) + ` <span class="muted small">${a.emp}</span>`] : []), esc(HR7.commissionRange(a.month, a.year).text), esc(a.type), (a.type === 'Penambahan' ? '+' : '−') + rp(a.amount), esc(a.reason), esc(a.by)]), 'nv03-hist') : '<p data-nv03-nohist>Belum ada penyesuaian pada periode ini.</p>';
}
function nv03Detail(r, emp, url) {
  const x = r.rows.find(z => z.emp === emp), P = r.period;
  if (!x) return `<section class="card hr-empty" role="status" data-nv03-detail><h2>Data Unavailable</h2><p>${esc(empName(emp))} (${esc(emp)}) tidak memiliki transaksi komisi pada ${esc(outName(r.outlet))} periode ${esc(P.text)}.</p><p><a href="${url()}">Tutup rincian</a></p></section>`;
  const ls = r.lines.filter(l => l.emp === emp), adj = r.adj.filter(a => a.emp === emp);
  return `<section class="card nv03-detail" data-nv03-detail aria-label="Rincian komisi therapist"><h2>Rincian Komisi · ${esc(empName(emp))}</h2><p><a href="${url()}">Tutup rincian</a></p>` +
    table(['Nama', 'Employee ID', 'Outlet Induk', 'Grade', 'Periode', 'Jumlah Treatment', 'Jam Treatment', 'Komisi Awal', 'Penyesuaian', 'Total'], [[esc(empName(emp)), emp, esc(HR.locName(x.home)), x.grade, esc(P.text), x.n, jam(x.mins), rp(x.base), (x.adj < 0 ? '−' : x.adj > 0 ? '+' : '') + rp(Math.abs(x.adj)), `<b>${rp(x.total)}</b>`]], 'nv03-head') +
    `<h3>Transaksi</h3>` + table(['Tanggal', 'POS Ref', 'Outlet Aktual', 'Treatment', 'Durasi', 'Durasi Berkomisi', 'Grade', 'Tarif/Jam', 'Status', 'Four Hands', 'Status Refund', 'Komisi'], ls.map(l => [l.date, esc(l.line) + (l.src !== 'POS F5' ? ` <span class="muted small">fixture</span>` : ''), esc(HR.locName(l.outlet)), esc(l.svc), `${l.dur} mnt`, `${l.mins} mnt`, l.grade, rp(l.rate), esc(l.status), l.four ? 'Ya' : 'Tidak', l.refund ? esc(l.refund) : '—', rp(l.amount)]), 'nv03-tx') +
    `<h3>Riwayat Penyesuaian</h3>` + nv03Hist(adj, false) + `</section>`;
}
function nv03Form(r, Q, params) {
  const P = r.period, back = '#hrd-pay-commission' + qs({ m: Q.m, y: Q.y, outlet: Q.outlet || undefined, emp: params.emp || undefined });
  if (r.lock) return `<section class="card" data-nv03-form-locked role="status"><h2>Penyesuaian tidak tersedia</h2><p>Periode ${esc(P.text)} terkunci (${r.lock.id} Dikunci). Penyesuaian tidak dipindah otomatis ke periode lain.</p><p><a href="${back}">Kembali</a></p></section>`;
  const after = 'hrd-pay-commission' + qs({ m: Q.m, y: Q.y, outlet: Q.outlet || undefined, emp: params.emp || undefined });
  const opts = r.rows.slice().sort((a, b) => empName(a.emp).localeCompare(empName(b.emp))).map(x => `<option value="${x.emp}" ${x.emp === params.emp ? 'selected' : ''}>${esc(empName(x.emp))} · ${x.emp}</option>`).join('');
  return `<section class="card nv03-adj" aria-label="Form penyesuaian komisi"><h2>+ Penyesuaian Komisi</h2><form class="workflow-form" data-submit="hr:commission-adjust" data-after="${after}" data-nv03-adjform novalidate><input type="hidden" name="month" value="${Q.m}"><input type="hidden" name="year" value="${Q.y}">` +
    `<label>Therapist<select name="emp"><option value="">— pilih therapist —</option>${opts}</select></label><label>Periode<input value="${esc(P.text)}" readonly aria-readonly="true"></label><label>Jenis Penyesuaian<select name="type"><option value="">— pilih —</option><option>Penambahan</option><option>Pengurangan</option></select></label><label>Nominal (Rp)<input name="amount" inputmode="numeric" placeholder="mis. 25000"></label><label>Alasan<input name="reason" maxlength="200" placeholder="wajib diisi"></label>` +
    `<p class="hr-err" data-nv03-err role="alert"></p><div class="actions"><a class="btn ghost" href="${back}" data-nv03-cancel>Batal</a><button class="btn">Simpan Demo</button></div><p class="muted small">Disimpan di browser ini saja (Mode Demo). Tidak mengubah slip, batch payroll, POS, atau periode lain.</p></form></section>`;
}
const nv03Note = () => `<p class="muted small nv03-note">Pending Decision PIC (default demo dipakai): P2 grade & histori grade aktual (demo: Employee ID ganjil = C, genap = B) · P3 perhitungan ini belum dipakai slip payroll · P4 kewenangan penyesuaian (demo: Manager HRD) · P5 pengurangan maks. sebesar komisi · P6 penyesuaian ke Outlet Induk · P7 treatment tidak selesai/Batal tidak berkomisi · P8 payroll terkunci/koreksi setelah pembayaran tidak dapat diubah di layar ini.</p>`;
let nv03T;
const nv03Go = (f) => { const { id } = H.parseHash(); const d = Object.fromEntries(new FormData(f)); H.go(id, { m: d.m, y: d.y, outlet: d.outlet || undefined, q: (d.q || '').trim() || undefined }, true); };
document.addEventListener('input', (e) => { const el = e.target.closest?.('[data-nv03-q]'); if (!el) return; clearTimeout(nv03T); const pos = el.selectionStart; nv03T = setTimeout(() => { nv03Go(el.form); const n = document.querySelector('[data-nv03-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) { /* noop */ } } }, 280); });
document.addEventListener('change', (e) => { const el = e.target.closest?.('[data-nv03-outlet]'); if (el) nv03Go(el.form); });
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('[data-nv03-adjform]'); if (!f) return;
  const v = (n) => String(f.elements.namedItem(n).value || '').trim(), amt = /^\d{1,3}(\.\d{3})+$/.test(v('amount')) ? v('amount').replace(/\./g, '') : v('amount');
  const err = !v('emp') ? 'Therapist wajib dipilih.' : !v('type') ? 'Jenis Penyesuaian wajib dipilih.' : !/^\d+$/.test(amt) || +amt <= 0 ? 'Nominal wajib angka bulat lebih dari 0.' : v('reason').length < 5 ? 'Alasan wajib diisi (minimal 5 karakter).' : '';
  if (!err) return; e.preventDefault(); e.stopImmediatePropagation(); f.querySelector('[data-nv03-err]').textContent = err;
}, true);
document.addEventListener('submit', (e) => { const f = e.target.closest?.('[data-nv03-tools]'); if (!f) return; e.preventDefault(); e.stopPropagation(); clearTimeout(nv03T); nv03Go(f); }, true);

/* ---------- NV04 Proses Payroll Periode per Legal Entity (NP F7-NV04 v1.1 · DEMO) ----------
   Lapisan demo terpisah (keputusan Owner 2026-12-03): periode 26–25, batch per Business Unit ID. Alur batch lama ada di ?view=legacy. */
const nv04Q = (params) => { const d = nv03Def(); const m = +params.m >= 1 && +params.m <= 12 ? +params.m : d.m, y = [2025, 2026, 2027].includes(+params.y) ? +params.y : d.y; return { m, y }; };
const NV04_TONE = { 'Perlu Verifikasi': 'planned', 'Tidak Ada Payroll': 'sandbox', Nonaktif: 'bad', 'Belum Dibuat': 'sandbox', Draft: 'sandbox', 'Sumber Ditarik': 'planned', Validated: 'planned', Reviewed: 'planned', Approved: 'ready', Locked: 'ready' };
const SRC_TONE = { Simulasi: 'planned', 'Perlu Verifikasi': 'bad', 'Data Tersedia': 'ready', Sebagian: 'planned', 'Data Unavailable': 'bad', 'Belum Ditarik': 'sandbox', 'Perlu Validasi': 'planned', 'Tidak Dipakai': 'sandbox' };
const nv04Chip = (s) => chip(s, NV04_TONE[s] || '');
const posName = (id) => HR.pos(id)?.name || id || '—';
const shortLoc = (id) => id ? HR.locName(id).replace(/^Spa /, '') : '—';
const nv04Head = (sub) => `<p class="active-filters">${chip('DEMO MODE', 'sandbox')} ${chip('DATA DEMO', 'sandbox')} ${chip('SIMULASI', 'sandbox')} ${sub} · alur batch lama (kalender) tetap di ${link('hrd-pay-process' + qs({ view: 'legacy' }), 'Proses payroll lama')}</p>`;
const nv04Filters = (Q, P, extra = '', tail = '') => `<form id="filters" class="filters" aria-label="Filter periode payroll">${extra}<label>Bulan<select name="m">${HR7.MONTHS_ID.map((n, i) => `<option value="${i + 1}" ${i + 1 === Q.m ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Tahun<select name="y">${[2025, 2026, 2027].map(y => `<option ${y === Q.y ? 'selected' : ''}>${y}</option>`).join('')}</select></label><button type="button" class="btn ghost" data-action="filter-reset">Reset</button><p class="muted small" data-nv04-range>Periode payroll: <b>${esc(P.text)}</b> (26 bulan sebelumnya s.d. 25, inklusif · ${P.days} hari)</p>${tail}</form>`;
function processPage(params) {
  if (params.view === 'legacy') return legacyProcess(params);
  const h = hr(), Q = nv04Q(params);
  if (params.le) return nv04Detail(h, Q, params);
  if (params.bu) return nv04V10(h, Q, params);
  const all = params.all === '1', S = HR7.nv04Summary(h, Q.m, Q.y), P = S.period, c = S.cards, home = '#hrd-pay-process' + qs({ m: Q.m, y: Q.y, all: all ? '1' : undefined });
  const gen = S.groups.flatMap(g => g.les.filter(r => r.canGen).map(r => ({ ...r, bu: g.bu })));
  const genDlg = `<dialog class="pk-dialog nv04-dlg" data-nv04-dlg="gen" aria-labelledby="nv04-gen-t"><h2 id="nv04-gen-t">Generate Payroll Baru</h2><form class="workflow-form" data-submit="hr:nv04-generate" data-after="hrd-pay-process?m=${Q.m}&y=${Q.y}&le={le}" data-nv04-genform><input type="hidden" name="month" value="${Q.m}"><input type="hidden" name="year" value="${Q.y}"><label>Periode Payroll<input value="${esc(P.label)}" readonly></label><label>Rentang tanggal<input value="${esc(P.text)}" readonly></label><label>Legal Entity<select name="le" required data-nv04-genle><option value="">— pilih Legal Entity —</option>${S.groups.filter(g => gen.some(r => r.bu.id === g.bu.id)).map(g => `<optgroup label="${esc(g.bu.name)}">${gen.filter(r => r.bu.id === g.bu.id).map(r => `<option value="${r.le.id}" data-bu="${esc(g.bu.name)} · ${g.bu.id}">${esc(r.le.name)} · ${r.n} karyawan</option>`).join('')}</optgroup>`).join('')}</select></label><label>Business Unit terkait<input value="—" readonly data-nv04-genbu></label>${gen.length ? '' : '<p class="muted small">Tidak ada Legal Entity yang memenuhi syarat: semua sudah punya batch, belum terverifikasi, atau tanpa karyawan berhak payroll.</p>'}<p class="muted small">Hanya Legal Entity dengan kewajiban payroll terverifikasi, pemetaan pemberi kerja valid, dan belum memiliki batch periode ini.</p><p class="hr-err" data-nv04-err role="alert"></p><div class="actions"><button type="button" class="btn ghost" data-nv04-close>Batal</button><button class="btn" ${gen.length ? '' : 'disabled'}>Generate Draf</button></div></form></dialog>`;
  const leTxt = (r) => `<span class="muted small">${r.le.id} · ${esc(r.le.legal)} (placeholder)${r.le.status !== 'Aktif' ? ' · nonaktif' : ''} · ${r.n} karyawan</span>`;
  const st = (r) => nv04Chip(r.status) + (r.batch ? ` <span class="muted small">${r.batch.id}</span>` : r.status === 'Belum Dibuat' ? '' : ` <span class="muted small">${esc(r.why)}</span>`);
  const det = (r) => `<a class="btn ghost sm" href="#hrd-pay-process${qs({ m: Q.m, y: Q.y, le: r.le.id })}" data-nv04-detail="${r.le.id}">Detail</a>`;
  const rows = [];
  for (const g of S.groups) {
    if (!g.relevant && !all) continue;
    const vis = g.les.filter(r => r.relevant || all), buTag = `<span class="muted small">${g.bu.id}${g.label ? ` · ${esc(g.label)}` : ''}</span>`;
    if (!g.les.length) { rows.push([`${esc(g.bu.name)} ${buTag}`, chip('Perlu Verifikasi', 'planned') + ' <span class="muted small">Belum ada Legal Entity terpetakan · Data Unavailable</span>', '—']); continue; }
    if (g.les.length > 1) {
      rows.push([`<button type="button" class="nv04-tg" style="background:none;border:0;padding:0;font:inherit;font-weight:600;color:inherit;cursor:pointer" data-nv04-tg="${g.bu.id}" aria-expanded="true">▾ ${esc(g.bu.name)}</button> ${buTag} <span class="muted small">· ${vis.length} Legal Entity</span>`, `<b>${g.made}/${g.total} Payroll Dibuat</b>`, `<button type="button" class="btn ghost sm" data-nv04-tg="${g.bu.id}" aria-expanded="true">Collapse</button>`]);
      for (const r of vis) rows.push([`<span class="nv04-child" data-nv04-parent="${g.bu.id}">— ${esc(r.le.name)} ${leTxt(r)}</span>`, st(r), det(r)]);
    } else { const r = vis[0] || g.les[0]; rows.push([`${esc(g.bu.name)} ${buTag}<br>${leTxt(r)}`, st(r), det(r)]); }
  }
  const unm = S.unmapped.length ? `<p class="nv04-note" data-nv04-unmapped>${chip('Perlu Verifikasi', 'planned')} ${S.unmapped.length} karyawan berhak payroll periode ini belum punya pemetaan Legal Entity pemberi kerja (${S.unmapped.slice(0, 5).join(', ')}${S.unmapped.length > 5 ? ', …' : ''}). Tidak dimasukkan ke batch mana pun sampai pemetaan diverifikasi.</p>` : '';
  const leg = S.legacy.length ? card('Histori batch per Business Unit (NV04 v1.0)', table(['Batch ID', 'Business Unit', 'Status', 'Karyawan', 'Take-home Pay'], S.legacy.map(b => { const t = HR7.nv04Totals(HR7.nv04Lines(h, b)); return [b.id, esc(b.buName), nv04Chip(b.status), t.n, rp(t.thp)]; }), 'nv04-legacy') + `<p class="muted small">Batch v1.0 dibuat sebelum payroll per Legal Entity. Disimpan read-only: tidak dihapus, dipindah, atau dipecah otomatis. Batch Legal Entity di Business Unit yang sama periode ini diberi anomali Warning potensi duplikasi.</p>`) : '';
  return nv04Head('Payroll per Legal Entity · periode 26–25') + nv04Filters(Q, P, '', `<label class="nv04-all" style="display:flex;flex-direction:row;align-items:center;gap:6px"><input type="checkbox" name="all" value="1" ${all ? 'checked' : ''} data-nv04-all> Tampilkan Semua Business Unit</label>`) +
    kpiLinks([['Business Unit', c.units, home, 'Relevan terhadap payroll periode ini'], ['Legal Entity', c.entities, home, 'Badan hukum pemberi kerja (simulasi)'], ['Payroll Dibuat', c.made, home, `${c.made} dari ${c.entities} Legal Entity`], ['Payroll Locked', c.locked, home, 'Dikunci HR Manager · bukan Paid']]) + unm +
    card(`Payroll per Legal Entity – ${esc(P.label)}`, `<div class="actions"><button type="button" class="btn" data-nv04-open="gen">+ Generate Payroll</button></div>` +
      table(['Business Unit / Legal Entity', 'Status Payroll', 'Aksi'], rows, 'nv04-le') +
      `<p class="muted small" data-nv04-hidden>${S.hidden ? `${S.hidden} Business Unit disembunyikan secara default karena terverifikasi tanpa kewajiban payroll periode ini${all ? ' (sedang ditampilkan)' : '. Centang Tampilkan Semua Business Unit untuk melihat'}.` : 'Tidak ada Business Unit yang disembunyikan.'} Auto hide hanya visibilitas: Master Data, batch, histori, dan kewajiban tidak berubah. Legal Entity = simulasi demo (nama placeholder, Master Legal Entity belum ada). Master Data dikelola di modul Master Data, bukan di menu ini.</p>`) + leg + genDlg;
}
/* v1.0 URL (?bu=) → batch per Business Unit sekarang histori read-only */
function nv04V10(h, Q, params) {
  const st = HR7.nv04State(h), bu = st.bu.find(x => x.id === params.bu), P = HR7.payrollRange(Q.m, Q.y), b = st.batches.find(x => !x.le && x.bu === params.bu && x.key === P.key);
  return nv04Head('Payroll per Legal Entity') + card(`Business Unit ${esc(bu ? bu.name : params.bu)} · ${esc(P.label)}`, `<p data-nv04-v10>Proses payroll sekarang per Legal Entity. ${b ? `Batch v1.0 ${b.id} (${esc(b.status)}) disimpan sebagai histori read-only.` : 'Tidak ada batch v1.0 untuk periode ini.'}</p><p><a href="#hrd-pay-process${qs({ m: Q.m, y: Q.y })}">← Payroll per Legal Entity</a></p>`);
}
function nv04Detail(h, Q, params) {
  const st = HR7.nv04State(h), le = st.le.find(x => x.id === params.le), P = HR7.payrollRange(Q.m, Q.y);
  if (!le) return card('Data Unavailable', `<p>Legal Entity ${esc(params.le)} tidak dikenal.</p><p><a href="#hrd-pay-process${qs({ m: Q.m, y: Q.y })}">← Payroll per Legal Entity</a></p>`);
  const bu = st.bu.find(x => x.id === le.bu) || { id: le.bu, name: le.bu }, row = HR7.nv04LeRow(h, le, P);
  const b = HR7.nv04Batch(h, le.id, Q.m, Q.y), base = { m: Q.m, y: Q.y, le: le.id }, url = (x = {}) => '#hrd-pay-process' + qs({ ...base, ...x });
  const hid = `<input type="hidden" name="le" value="${le.id}">`, hidA = `<input type="hidden" name="le" value="${le.id}"><input type="hidden" name="month" value="${Q.m}"><input type="hidden" name="year" value="${Q.y}">`;
  const leSel = `<label>Legal Entity<select data-nv04-le>${st.bu.map(g => { const ls = st.le.filter(x => x.bu === g.id); return ls.length ? `<optgroup label="${esc(g.name)}">${ls.map(x => `<option value="${x.id}" ${x.id === le.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>`;
  const nm = esc(le.name), top = nv04Head(`Proses Payroll – ${nm}`) + nv04Filters(Q, P, hid + leSel) + `<p><a href="#hrd-pay-process${qs({ m: Q.m, y: Q.y })}">← Semua Legal Entity</a></p>`;
  const header = (status) => card(`Proses Payroll – ${nm}`, table(['Business Unit', 'Legal Entity', 'Batch Payroll ID', 'Periode', 'Rentang tanggal', 'Status'], [[`${esc(bu.name)} <span class="muted small">${bu.id}</span>`, `${nm} <span class="muted small">${le.id} · ${esc(le.legal)} (placeholder)</span>`, b ? b.id : '—', esc(P.label), esc(P.text), nv04Chip(status)]], 'nv04-head'));
  if (!b) {
    return top + header(row.status) + `<section class="card hr-empty" data-nv04-nobatch><h2>Batch belum dibuat</h2><p>${esc(row.why)}.</p>${nv04ExportBar(null, 0, 'Export tidak tersedia: payroll periode ini belum dibuat.')}${row.canGen ? `<form class="inline-form" data-submit="hr:nv04-generate" data-after="hrd-pay-process?m=${Q.m}&y=${Q.y}&le=${le.id}">${hidA}<button class="btn">Generate Draf</button></form>` : `<p>${chip(row.status, row.status === 'Perlu Verifikasi' ? 'planned' : 'sandbox')} Generate payroll tidak tersedia untuk Legal Entity ini pada periode ${esc(P.label)}.</p>`}</section>`;
  }
  const ls = HR7.nv04Lines(h, b), t = HR7.nv04Totals(ls), an = HR7.nv04Anomalies(h, b), locked = b.status === 'Locked', frozen = locked || b.status === 'Approved';
  const crit = an.filter(a => a.cat === 'Critical').reduce((s, a) => s + a.n, 0), warn = an.filter(a => a.cat === 'Warning').reduce((s, a) => s + a.n, 0);
  const idx = HR7.NV04_STATUS.indexOf(b.status), steps = [['Generate Draf', 1], ['Tarik Sumber', 2], ['Validasi Anomali', 3], ['Review', 4], ['Persetujuan & Kunci', 6]];
  const prog = `<ol class="hr-steps hr-flow" data-nv04-progress>${steps.map(([s, k], i) => `<li class="${idx >= k ? 'done' : (i === 0 ? idx < 1 : idx >= steps[i - 1][1]) ? 'on' : ''}">${s}${k === 6 ? ` <span class="muted small">${b.approve ? 'Approved ✓' : 'Approve'} · ${b.lock ? 'Locked ✓' : 'Lock'}</span>` : ''}</li>`).join('')}</ol>`;
  const after = `hrd-pay-process?m=${Q.m}&y=${Q.y}&le=${le.id}`;
  const act = (a, label, cls = 'btn', dis = false) => `<form class="inline-form" data-submit="hr:${a}" data-after="${after}">${hidA}<button class="${cls}" ${dis ? 'disabled' : ''}>${label}</button></form>`;
  const actions = locked ? `<p>${chip('Locked', 'ready')} Dikunci ${esc(b.lock.by)} · ${esc(b.lock.at)}. Komponen read-only; status pembayaran tidak berubah otomatis (bukan Paid). Unlock belum disetujui. Legal Entity lain tetap dapat diproses.</p>` :
    `<div class="actions nv04-actions">${act('nv04-pull', b.sources ? 'Tarik Ulang Sumber' : 'Tarik Sumber', 'btn ghost', b.status === 'Approved')}${act('nv04-validate', 'Validasi', 'btn ghost', !b.sources || frozen)}${act('nv04-review', 'Review', 'btn ghost', b.status !== 'Validated')}<button type="button" class="btn" data-nv04-open="approve" ${b.status === 'Reviewed' ? '' : 'disabled'}>Approve Payroll</button><button type="button" class="btn" data-nv04-open="lock" ${b.status === 'Approved' ? '' : 'disabled'}>Lock Payroll</button></div>`;
  const info = table(['Item', 'Nilai'], [['Legal Entity', nm], ['Business Unit', esc(bu.name)], ['Periode Payroll', esc(P.label)], ['Batch Payroll ID', b.id], ['Jumlah Karyawan', t.n], ['Total Take-home Pay', rp(t.thp)]], 'nv04-dlginfo');
  const dlg = (k, a, q) => `<dialog class="pk-dialog nv04-dlg" data-nv04-dlg="${k}" aria-labelledby="nv04-${k}-t"><h2 id="nv04-${k}-t">${k === 'approve' ? 'Approve Payroll' : 'Lock Payroll'}</h2><p>${q}</p>${info}<form data-submit="hr:${a}" data-after="${after}">${hidA}<div class="actions"><button type="button" class="btn ghost" data-nv04-close>Batal</button><button class="btn">${k === 'approve' ? 'Ya, Approve' : 'Ya, Lock'}</button></div></form></dialog>`;
  const cards = kpiLinks([['Total Karyawan', t.n, url({ st: '' }), `${t.active} Active · ${t.resign} Resign`], ['Total Bruto', rp(t.gross), url(), 'Pendapatan setelah aturan payroll'], ['Total Potongan', rp(t.ded), url(), 'BPJS, PPh 21, cicilan, unpaid'], ['Take-home Pay', rp(t.thp), url(), 'Total Bruto − Total Potongan']]);
  const srcRows = (b.sources || HR7.nv04Sources(h, b)).map(([n, info, s]) => [esc(n), esc(info), chip(b.sources ? s : 'Belum Ditarik', SRC_TONE[b.sources ? s : 'Belum Ditarik'])]);
  const sources = card('Sumber Data Payroll', table(['Sumber', 'Informasi', 'Status'], srcRows, 'nv04-src') + `<p class="muted small">${b.sources ? `Ditarik ${b.pulls}× · terakhir ${esc(b.pulledAt)}. Tarik ulang tidak menggandakan komponen dan tidak menimpa input manual.` : 'Belum ditarik. Klik Tarik Sumber.'} Sumber sebagian/tidak tersedia tidak dianggap nominal final nol. Komisi lintas outlet dihitung sekali per Employee ID dan masuk ke pemberi kerja karyawan.</p>`);
  const anoms = card('Validasi Anomali Payroll', `<div class="nv04-anom-sum" data-nv04-anom><span>Total Anomali <b>${an.length}</b></span> <span>${chip(`Critical ${crit}`, crit ? 'bad' : 'ready')}</span> <span>${chip(`Warning ${warn}`, warn ? 'planned' : 'ready')}</span> <span>Validasi: ${b.validation ? (b.validation.ok ? chip(`Lolos · ${esc(b.validation.at)}`, 'ready') : chip(`Belum lolos · ${esc(b.validation.at)}`, 'bad')) : chip('Belum divalidasi', 'sandbox')}</span></div>` +
    (an.length ? table(['Anomali', 'Jumlah', 'Kategori', 'Status penyelesaian'], an.map(a => [esc(a.kind), a.n, chip(a.cat, a.cat === 'Critical' ? 'bad' : 'planned'), a.cat === 'Critical' ? 'Wajib diselesaikan sebelum approval & lock' : 'Perlu diperiksa'])) : '<p>Tidak ada anomali.</p>') + `<p class="muted small">Klasifikasi Critical/Warning = default demo (pending keputusan PIC). Ambang 20% adalah aturan anomali existing.</p>`);
  const review = card('Review Payroll', table(['Item', 'Nilai'], [['Business Unit', esc(bu.name)], ['Legal Entity', `${nm} (${le.id})`], ['Periode Payroll', esc(`${P.label} · ${P.text}`)], ['Jumlah Karyawan', `${t.n} (${t.active} Active · ${t.resign} Resign)`], ['Total Pendapatan', rp(t.gross)], ['Total Potongan', rp(t.ded)], ['Take-home Pay', rp(t.thp)], ['Status sumber data', b.sources ? b.sources.filter(s => s[2] !== 'Data Tersedia').map(s => `${s[0]}: ${s[2]}`).join(' · ') || 'Semua tersedia' : 'Belum ditarik'], ['Status anomali', `${crit} Critical · ${warn} Warning`], ['Perubahan komponen (input manual)', `${t.manual} komponen`], ['Status Validasi', b.validation ? (b.validation.ok ? 'Lolos' : 'Belum lolos') : '—'], ['Status Review', b.review ? `Reviewed · ${esc(b.review.by)} · ${esc(b.review.at)}` : '—'], ['Approver', b.approve ? `${esc(b.approve.by)} (HR Manager) · ${esc(b.approve.at)}` : '—'], ['Status Approval', b.approve ? 'Approved' : 'Belum'], ['Status Lock', b.lock ? `Locked · ${esc(b.lock.by)} · ${esc(b.lock.at)}` : 'Belum']], 'nv04-review'));
  const qRaw = (params.q || '').trim(), q = qRaw.toLowerCase(), sf = ['Active', 'Resign'].includes(params.st) ? params.st : '';
  const shown = ls.filter(l => (!q || `${l.name} ${l.emp}`.toLowerCase().includes(q)) && (!sf || l.status === sf));
  const tools = `<form class="filters nv04-tools" data-nv04-tools aria-label="Cari karyawan"><input type="hidden" name="m" value="${Q.m}"><input type="hidden" name="y" value="${Q.y}"><input type="hidden" name="le" value="${le.id}"><label class="hr-search">Search<span class="hr-search-box"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" name="q" value="${esc(qRaw)}" placeholder="Cari nama karyawan..." autocomplete="off" data-nv04-q></span></label><label>Status<select name="st" data-nv04-st><option value="">All Status</option><option ${sf === 'Active' ? 'selected' : ''}>Active</option><option ${sf === 'Resign' ? 'selected' : ''}>Resign</option></select></label></form>`;
  const tt = shown.reduce((s, l) => ({ g: s.g + l.gross, d: s.d + l.dedT, t: s.t + l.thp }), { g: 0, d: 0, t: 0 });
  const rekap = card(`Rekap Payroll Karyawan`, nv04ExportBar(b, ls.length) + tools + (!shown.length ? `<p data-nv04-empty>Data karyawan tidak ditemukan untuk filter ini.</p>` : table(['Nama Karyawan', 'Jabatan', 'Outlet', 'Status', 'Bruto', 'Potongan', 'Take-home Pay'], [...shown.map(l => [`<a href="${url({ emp: l.emp, q: qRaw || undefined, st: sf || undefined })}" data-nv04-emp="${l.emp}">${esc(l.name)}</a> <span class="muted small">${l.emp}</span>`, esc(posName(l.pos)), esc(shortLoc(l.loc)), l.status === 'Resign' ? chip('Resign', 'bad') : chip('Active', 'ready'), rp(l.gross), rp(l.dedT), rp(l.thp)]), ['<b>TOTAL</b>', '', '', '', `<b>${rp(tt.g)}</b>`, `<b>${rp(tt.d)}</b>`, `<b>${rp(tt.t)}</b>`]], 'nv04-rekap')) + `<p class="muted small">Total tabel mengikuti pencarian & filter (${shown.length} dari ${ls.length}); Summary Card tetap seluruh batch. Outlet = lokasi kerja (home outlet), bukan dasar pemberi kerja.</p>`);
  const sn = b.snapshot;
  const hist = card('Histori Payroll', table(['Waktu', 'Peristiwa'], b.history.slice().reverse().map(([a, e]) => [esc(a), esc(e)]), 'nv04-hist') + (sn ? `<p class="muted small" data-nv04-snapshot>Snapshot ${esc(sn.batch)} · ${esc(sn.le ? `${sn.le.id} ${sn.le.name}` : '')} · ${esc(sn.bu.id)} ${esc(sn.bu.name)} · ${esc(sn.from)} s.d. ${esc(sn.to)} · ${sn.lines.length} karyawan · THP ${rp(sn.totals.thp)} · ${esc(sn.at)}. Dasar Slip & Pembayaran dan Handoff Finance per Legal Entity (integrasi = NP terpisah).</p>` : ''));
  const emp = params.emp ? nv04Emp(h, b, ls.find(l => l.emp === params.emp), params, url, hidA, frozen) : '';
  return top + header(b.status) + cards + `${prog}${actions}` + emp + sources + anoms + review + rekap + hist +
    dlg('approve', 'nv04-approve', `Apakah Anda yakin ingin menyetujui payroll ${nm} untuk periode ${esc(P.label)}?`) + dlg('lock', 'nv04-lock', `Apakah Anda yakin ingin mengunci payroll ${nm} untuk periode ${esc(P.label)}?`);
}
function nv04Emp(h, b, l, params, url, hidA, frozen) {
  const back = url({ q: params.q || undefined, st: params.st || undefined });
  if (!l) return `<section class="card hr-empty" data-nv04-empdetail role="status"><h2>Data Unavailable</h2><p>${esc(params.emp)} tidak ada di batch ini.</p><p><a href="${back}">Tutup</a></p></section>`;
  const P = HR7.payrollRange(b.month, b.year), bu = HR7.nv04State(h).bu.find(x => x.id === b.bu), le = HR7.nv04State(h).le.find(x => x.id === b.le);
  const cell = (c) => c.flex && !frozen ? `<input name="${c.id}" value="${c.amount}" inputmode="numeric" aria-label="${esc(c.name)}" data-nv04-num>` : rp(c.amount) + (c.unavailable ? ` ${chip('Data Unavailable', 'bad')}` : '');
  const rows = (list) => list.map(c => [esc(c.name), cell(c), `<span class="muted small">${c.flex ? 'Input fleksibel · ' : ''}${esc(c.src)}</span>`]);
  return `<section class="card nv04-emp" data-nv04-empdetail aria-label="Detail payroll karyawan"><h2>Detail Payroll · ${esc(l.name)}</h2>` +
    (l.status === 'Resign' ? `<p class="nv04-note">${chip('Resign', 'bad')} Karyawan resign tetap diproses sesuai hak penggajian pada periode berjalan (resign ${esc(l.resign)}).</p>` : '') +
    table(['Nama Karyawan', 'Employee ID', 'Business Unit', 'Legal Entity', 'Outlet', 'Jabatan', 'Status Karyawan', 'Periode Payroll'], [[esc(l.name), l.emp, esc(bu ? bu.name : b.bu), esc(le ? le.name : b.le), esc(l.loc ? HR.locName(l.loc) : '—'), esc(posName(l.pos)), l.status, esc(P.text)]], 'nv04-emphead') +
    `<form class="workflow-form nv04-empform" data-submit="hr:nv04-input" data-after="${back.slice(1)}&emp=${l.emp}" data-nv04-form novalidate>${hidA}<input type="hidden" name="emp" value="${l.emp}">` +
    `<h3>Komponen Pendapatan</h3>${table(['Komponen', 'Nominal', 'Sumber'], rows(l.earn), 'nv04-earn')}<h3>Komponen Potongan</h3>${table(['Komponen', 'Nominal', 'Sumber'], rows(l.ded), 'nv04-ded')}` +
    table(['Prorata (pengali)', 'Total Bruto', 'Total Potongan', 'Take-home Pay'], [[`${(l.pro * 100).toFixed(1).replace(/\.0$/, '')}% · ${l.active}/${l.days} hari (RUL-PRO)`, rp(l.gross), rp(l.dedT), `<b>${rp(l.thp)}</b>`]], 'nv04-empsum') +
    (frozen ? `<p class="muted small">${chip(b.status, 'ready')} Komponen read-only.</p><p><a class="btn ghost" href="${back}">Tutup</a></p>` : `<p class="hr-err" data-nv04-ferr role="alert"></p><div class="actions"><a class="btn ghost" href="${back}" data-nv04-cancel>Batal</a><button class="btn">Simpan Perubahan</button></div><p class="muted small">Komponen otomatis (Gaji Pokok, BPJS, PPh 21, Lembur, Komisi, Unpaid Leave) mengikuti aturan existing dan tidak dapat di-override (pending keputusan).</p>`) + `</form></section>`;
}
document.addEventListener('click', (e) => {
  const o = e.target.closest?.('[data-nv04-open]'); if (o) { const d = document.querySelector(`[data-nv04-dlg="${o.dataset.nv04Open}"]`); if (d && !d.open) { d.showModal(); (d.querySelector('select, button.btn:not(.ghost)') || d.querySelector('button'))?.focus(); } return; }
  const c = e.target.closest?.('[data-nv04-close]'); if (c) { c.closest('dialog')?.close(); return; }
  /* expand / collapse Business Unit: hanya tampilan */
  const tg = e.target.closest?.('[data-nv04-tg]'); if (tg) { const k = tg.dataset.nv04Tg, open = tg.getAttribute('aria-expanded') !== 'true'; document.querySelectorAll(`[data-nv04-parent="${k}"]`).forEach(x => { x.closest('tr').hidden = !open; }); document.querySelectorAll(`[data-nv04-tg="${k}"]`).forEach(b => { b.setAttribute('aria-expanded', String(open)); if (b.classList.contains('nv04-tg')) b.textContent = `${open ? '▾' : '▸'} ${b.textContent.slice(2)}`; else b.textContent = open ? 'Collapse' : 'Expand'; }); }
});
document.addEventListener('change', (e) => {
  const s = e.target.closest?.('[data-nv04-le]'); if (s) { const { id, params } = H.parseHash(); H.go(id, { m: params.m, y: params.y, le: s.value }); return; }
  const gl = e.target.closest?.('[data-nv04-genle]'); if (gl) { const o = gl.selectedOptions[0]; gl.form.querySelector('[data-nv04-genbu]').value = o && o.dataset.bu ? o.dataset.bu : '—'; return; }
  const t = e.target.closest?.('[data-nv04-st]'); if (t) nv04Go(t.form);
});
let nv04T;
const nv04Go = (f) => { const { id } = H.parseHash(); const d = Object.fromEntries(new FormData(f)); H.go(id, { m: d.m, y: d.y, le: d.le, q: (d.q || '').trim() || undefined, st: d.st || undefined }, true); };
document.addEventListener('input', (e) => { const el = e.target.closest?.('[data-nv04-q]'); if (!el) return; clearTimeout(nv04T); const pos = el.selectionStart; nv04T = setTimeout(() => { nv04Go(el.form); const n = document.querySelector('[data-nv04-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) { /* noop */ } } }, 280); });
document.addEventListener('submit', (e) => {
  const t = e.target.closest?.('[data-nv04-tools]'); if (t) { e.preventDefault(); e.stopPropagation(); clearTimeout(nv04T); nv04Go(t); return; }
  const g = e.target.closest?.('[data-nv04-genform]'); if (g && !g.elements.namedItem('le').value) { e.preventDefault(); e.stopImmediatePropagation(); g.querySelector('[data-nv04-err]').textContent = 'Legal Entity wajib dipilih.'; return; }
  if (g) { const v = g.elements.namedItem('le').value; g.dataset.after = g.dataset.after.replace('{le}', v); g.closest('dialog')?.close(); return; }
  const f = e.target.closest?.('[data-nv04-form]'); if (!f) { e.target.closest?.('dialog')?.close(); return; }
  const bad = [...f.querySelectorAll('[data-nv04-num]')].find(i => { const v = i.value.trim(); return !(/^\d+$/.test(v) || /^\d{1,3}(\.\d{3})+$/.test(v)); });
  if (bad) { e.preventDefault(); e.stopImmediatePropagation(); f.querySelector('[data-nv04-ferr]').textContent = `Nominal ${bad.getAttribute('aria-label')} tidak valid: gunakan angka bulat ≥ 0. Perubahan tidak disimpan.`; bad.focus(); }
}, true);

/* ---------- NV04 Proses Payroll (alur batch lama, kalender · ?view=legacy) ---------- */
function legacyProcess(params) {
  const P = period(params), h = hr(), b = HR7.batchOf(h, P), ls = HR7.batchLines(h, P), t = HR7.totals(ls), an = HR7.anomalies(h, P);
  const ver = b ? `<input type="hidden" name="version" value="${b.version}">` : '';
  const steps = ['Generate draf', 'Tarik sumber', 'Validasi anomali', 'Review', 'Persetujuan & kunci'];
  const at = !b ? 0 : b.status === 'Draf' ? 3 : b.status === 'Direview' ? 4 : 5;
  const diff = b?.preview ? t.thp - b.preview.thp : null;
  return demo(' · alur batch lama per periode kalender; NV04 per Legal Entity (26–25) ada di ' + link('hrd-pay-process', 'Proses Payroll Periode')) + perBar('hrd-pay-process', { ...params, view: 'legacy' }) + `<ol class="hr-steps hr-flow">${steps.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'on' : ''}">${s}</li>`).join('')}</ol>` +
    card(`Batch ${b?.id || HR7.batchId(P)} · ${HR7.PERIODS[P].label}`, `<p>${bstat(b)} ${b?.reviewer ? `· reviewer ${esc(b.reviewer)}` : ''} ${b?.snapshot ? `· snapshot ${esc(b.snapshot.at)}` : ''}</p>` + table(['Ringkasan', 'Nilai'], [['Orang', t.n], ['Bruto', rp(t.gross)], ['Potongan', rp(t.ded)], ['Take-home pay', rp(t.thp)], ['Pratinjau perubahan sejak generate', diff === null ? '—' : diff === 0 ? 'tidak ada perubahan' : `${diff > 0 ? '+' : ''}${rp(diff)} (sumber berubah, regenerasi untuk memperbarui)`]]) +
      `<div class="actions">${b?.status === 'Dikunci' ? `${chip('Periode terkunci', 'ready')} Koreksi berikutnya dicatat sebagai penyesuaian (${link('hrd-pay-commission' + qs({ view: 'adj' }), 'lihat')}).` : `<form class="inline-form" data-submit="hr:pay-generate" data-after="hrd-pay-process?view=legacy&period=${P}"><input type="hidden" name="period" value="${P}">${ver}<button class="btn">${b ? 'Regenerasi draf (batch sama)' : 'Generate draf'}</button></form>${b ? `<form class="inline-form" data-submit="hr:pay-reset" data-after="hrd-pay-process?view=legacy&period=${P}"><input type="hidden" name="period" value="${P}"><button class="btn ghost">Reset draf</button></form>` : ''}${b?.status === 'Draf' ? `<form class="inline-form" data-submit="hr:pay-review" data-after="hrd-pay-process?view=legacy&period=${P}"><input type="hidden" name="period" value="${P}">${ver}<button class="btn">Tandai sudah direview</button></form>` : ''}${b?.status === 'Direview' ? `<form class="inline-form" data-submit="hr:pay-lock" data-after="hrd-pay-process?view=legacy&period=${P}"><input type="hidden" name="period" value="${P}">${ver}<button class="btn">Setujui & kunci</button></form>` : ''}`}</div>`) +
    card('Sumber', table(['Sumber', 'Status'], HR7.sources(h, P).map(([n, s, tone]) => [esc(n), chip(s, tone)]))) +
    card(`Anomali · ${an.length}`, an.length ? table(['Karyawan', 'Jenis', 'Detail'], an.slice(0, 30).map(a => [link('hrd-pay-slip' + qs({ emp: a.emp, period: P }), esc(empName(a.emp))), esc(a.kind), esc(a.detail)])) + (an.length > 30 ? `<p class="muted small">+${an.length - 30} lainnya (THP November provisional: komisi baru 1 minggu).</p>` : '') : '<p>Tidak ada anomali.</p>') +
    card('Impor (pratinjau)', `<p>Impor lembur/insentif dari CSV menampilkan pratinjau perubahan sebelum diterapkan. Preview: simulasi, tidak membaca file.</p>`) +
    (b ? card('Riwayat batch', table(['Waktu', 'Peristiwa'], b.history.map(([a, c]) => [a, esc(c)]))) : '');
}

/* ---------- NV05 Slip & Status Pembayaran ---------- */
/* halaman lama: batch kalender PAY-YYMM-01 (?view=legacy, ?period=…, ?emp=… tanpa le) — tidak diubah selain tautan ke NV05 v1.0 */
function legacySlips(params) {
  const P = period(params), h = hr(), b = HR7.batchOf(h, P);
  if (params.emp) {
    const s = b?.snapshot ? b.snapshot.lines.find(l => l.emp === params.emp) : HR7.slip(h, params.emp, P);
    if (!s || s.excluded) return card('Tidak ada slip', `<p>${esc(s?.excluded || 'Karyawan tidak ada di periode ini.')}</p>`);
    const pay = b?.payments?.[s.emp], ready = b?.status === 'Dikunci';
    return demo() + perBar('hrd-pay-slip', params) + card(`Slip ${esc(s.name)} · ${s.emp} · ${HR7.PERIODS[P].label}`, `<p>${esc(HR.locName(s.loc))} · ${esc(HR.pos(s.pos).name)} · batch ${b?.id || '—'} ${bstat(b)} · pembayaran ${pay ? chip(pay.status, pay.status === 'Sudah Bayar' ? 'ready' : 'bad') + ` ref ${esc(pay.ref)}${pay.note ? ' · ' + esc(pay.note) : ''}` : ready ? chip('Siap Bayar', 'planned') : chip('Belum siap', 'sandbox')}</p>` +
      `<div class="grid g2">${card('Pendapatan', table(['Komponen', 'Nominal', 'Bukti'], [...s.earnings.map(([n, v, r, k]) => [esc(n), rp(v), r === 'RUL-KOM' && P === '2611' ? link('hrd-pay-commission' + qs({ outlet: s.loc, emp: s.emp }), esc(k)) : esc(k || r)]), ['<b>Bruto</b>', `<b>${rp(s.gross)}</b>`, '']]))}${card('Potongan', table(['Komponen', 'Nominal', 'Bukti'], [...s.ded.map(([n, v, r, k]) => [esc(n), rp(v), r === 'RUL-KSB' ? link('hrd-finance' + qs({ emp: s.emp }), esc(k)) : esc(k || r)]), ['<b>Total potongan</b>', `<b>${rp(s.dedT)}</b>`, '']]))}</div>` +
      `<p class="kpi-big">Take-home pay <b>${rp(s.thp)}</b> = ${rp(s.gross)} − ${rp(s.dedT)} ${s.gross - s.dedT === s.thp ? chip('Rekonsiliasi ✓', 'ready') : chip('Selisih', 'bad')}</p><p class="muted small">Versi aturan: ${Object.entries(s.versions).map(([k, v]) => `${k} v${v}`).join(', ')}. Biaya perusahaan (BPJS perusahaan ${rp(s.employer)}) tidak tampil di slip karyawan.</p>` +
      (ready && pay?.status !== 'Sudah Bayar' ? `<form class="workflow-form" data-submit="hr:pay-mark" data-after="hrd-pay-slip?emp=${s.emp}&period=${P}"><input type="hidden" name="period" value="${P}"><input type="hidden" name="emp" value="${s.emp}"><label>Status<select name="status"><option value="paid">Sudah Bayar</option><option value="partial">Sebagian</option><option value="failed">Gagal</option></select></label><label>Referensi bukti bank<input name="ref" placeholder="BANK-…"></label><label>Catatan<input name="note"></label><button class="btn">Catat status pembayaran</button></form>` : ''));
  }
  const ls = HR7.batchLines(h, P).filter(l => inScope(l, params.scope) && (!params.pay || (b?.payments?.[l.emp]?.status || (b?.status === 'Dikunci' ? 'Siap Bayar' : 'Belum siap')) === params.pay));
  const st = (l) => b?.payments?.[l.emp]?.status || (b?.status === 'Dikunci' ? 'Siap Bayar' : 'Belum siap');
  /* Search (NP-HAWK-HRD-F7-001): nama / Employee ID atas seluruh baris hasil Cakupan + Status bayar; ringkasan tetap dari ls */
  const qRaw = (params.q || '').trim(), q = qRaw.toLowerCase();
  const shown = q ? ls.filter(l => `${l.name} ${l.emp}`.toLowerCase().includes(q)) : ls;
  const search = `<label class="hr-search hr-pay-search">Search<span class="hr-search-box"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" name="q" value="${esc(qRaw)}" placeholder="Cari nama / ID..." autocomplete="off" spellcheck="false" data-live-search>${qRaw ? '<button type="button" class="hr-search-clear" data-search-clear aria-label="Hapus kata pencarian">×</button>' : ''}</span></label>`;
  return demo() + `<p class="active-filters" data-slp-legacy>Halaman lama · batch kalender (PAY-YYMM-01) · slip per Legal Entity ada di ${link('hrd-pay-slip', 'Slip Gaji & Status Pembayaran (NV05 v1.0)')}</p>` + perBar('hrd-pay-slip', params) + `<form id="filters" class="filters" aria-label="Filter slip"><input type="hidden" name="view" value="legacy"><input type="hidden" name="period" value="${P}">${scopeSel(params)}<label>Status bayar<select name="pay"><option value="">Semua</option>${['Siap Bayar', 'Sudah Bayar', 'Sebagian', 'Gagal', 'Belum siap'].map(s => `<option ${params.pay === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>${search}<button type="button" class="btn ghost" data-action="filter-reset" data-slp-legacy-reset>Reset</button></form>` +
    (ls.length && !shown.length ? `<section class="card hr-empty"><h2>Data karyawan tidak ditemukan</h2><p>Tidak ada karyawan dengan nama atau ID "${esc(qRaw)}" pada filter ini.</p></section>` :
    ls.length ? card(`Slip · ${ls.length} orang · total THP ${rp(HR7.totals(ls).thp)}${q ? ` · ${shown.length} hasil pencarian` : ''}`, `<p><button type="button" class="btn ghost sm" data-action="hr:noop-download" disabled title="Simulasi">Unduh massal slip (simulasi, Manager HRD)</button> · Slip tidak tetap: ${chip('Insentif pelatih Hot Stone · SLP-NT-2611-01', 'planned')}</p>` + table(['Karyawan', 'Outlet', 'Bruto', 'Potongan', 'Take-home pay', 'Status bayar'], shown.slice(0, 60).map(l => [link('hrd-pay-slip' + qs({ emp: l.emp, period: P }), `${esc(l.name)} · ${l.emp}`), esc(HR.locName(l.loc)), rp(l.gross), rp(l.dedT), rp(l.thp), chip(st(l), st(l) === 'Sudah Bayar' ? 'ready' : ['Gagal', 'Sebagian'].includes(st(l)) ? 'bad' : 'planned')])) + (shown.length > 60 ? `<p class="muted small">Menampilkan 60 dari ${shown.length}; filter cakupan atau Search untuk mempersempit.</p>` : '') + '<p class="muted small">Siap Bayar tidak otomatis menjadi Sudah Bayar; status bayar butuh referensi bukti bank.</p>') : `<section class="card hr-empty"><h2>Tidak ada slip</h2><p>Tidak ada slip untuk filter ini.</p><button type="button" class="btn" data-action="filter-reset" data-slp-legacy-reset>Reset filter</button></section>`);
}

/* ---------- NV05 v1.0 · Slip Gaji & Status Pembayaran per Legal Entity (NP F7-NV05 v1.0 · DEMO, T1 Owner 2026-12-15) ----------
   Sumber: batch NV04 (Legal Entity × periode 26–25 × Batch ID; snapshot bila Locked) lewat HR7.nv05List / nv05Payslip / nv05Bulk.
   Lihat & Download tidak mengubah status payroll maupun status bayar. PDF ditulis tanpa library (font standar Helvetica, A4 portrait);
   ZIP memakai HLX.zip (export.js tidak diubah). Halaman lama (batch kalender) tetap di ?view=legacy. */
const PAY_TONE = { 'Belum Siap': 'sandbox', 'Siap Bayar': 'planned', 'Sudah Bayar': 'ready', Sebagian: 'bad', Gagal: 'bad' };
const payChip = (s) => chip(s, PAY_TONE[s] || '');
const SLP_LOCK = 'Payslip final dapat didownload setelah payroll dikunci oleh HR Manager.';
const SLP_ICO = {
  eye: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  dl: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M12 3v12m0 0-5-5m5 5 5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const slpUrl = (x) => '#hrd-pay-slip' + qs(x);
/* D5: komponen Rp0 disembunyikan kecuali Gaji Pokok; komponen "data tidak tersedia" tetap tampil */
const slpShow = (list) => list.filter(c => c.unavailable || c.amount !== 0 || c.id === 'RUL-GAPOK');
/* filter BU & LE dependen: Legal Entity tanpa relevansi payroll periode ini (mis. Jaens Academy) tidak ditawarkan */
function slpScope(h, params) {
  const Q = nv04Q(params), P = HR7.payrollRange(Q.m, Q.y), st = HR7.nv04State(h);
  const rel = st.le.filter(le => le.id === params.le || HR7.nv04LeRow(h, le, P).relevant);
  const bus = st.bu.filter(b => b.id === params.bu || rel.some(le => le.bu === b.id));
  const bu = bus.some(b => b.id === params.bu) ? params.bu : '';
  const les = rel.filter(le => !bu || le.bu === bu), le = les.some(x => x.id === params.le) ? params.le : '';
  return { Q, P, st, bus, bu, les, le };
}
const slpHead = (P) => `<p class="active-filters">${chip('DEMO MODE', 'sandbox')} ${chip('DATA DEMO', 'sandbox')} Slip dari batch Proses Payroll per Legal Entity · periode ${chip(P.text, 'planned')} · slip batch lama (kalender) tetap di ${link('hrd-pay-slip' + qs({ view: 'legacy' }), 'Slip gaji lama')}</p>`;
function slips(params) {
  if (params.view === 'legacy' || params.period || (params.emp && !params.le)) return legacySlips(params);
  const h = hr(), S = slpScope(h, params), { Q, P } = S;
  if (params.emp && S.le) return slpDetail(h, S, params);
  const L = HR7.nv05List(h, role(), { month: Q.m, year: Q.y, bu: S.bu, le: S.le }), c = L.cards;
  const pay = HR7.NV05_PAY.includes(params.pay) ? params.pay : '';
  const qRaw = (params.q || '').trim(), q = qRaw.toLowerCase();
  const shown = L.rows.filter(r => (!pay || r.pay === pay) && (!q || `${r.name} ${r.emp}`.toLowerCase().includes(q)));
  const base = { m: Q.m, y: Q.y, bu: S.bu || undefined, le: S.le || undefined };
  const sel = (name, label, opts, cur, all) => `<label>${label}<select name="${name}" data-slp-f="${name}"><option value="">${all}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const filters = `<form id="filters" class="filters slp-filters" aria-label="Filter slip gaji"><label>Bulan<select name="m">${HR7.MONTHS_ID.map((n, i) => `<option value="${i + 1}" ${i + 1 === Q.m ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Tahun<select name="y">${[2025, 2026, 2027].map(y => `<option ${y === Q.y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>` +
    sel('bu', 'Business Unit', S.bus.map(b => [b.id, b.name]), S.bu, 'Semua Business Unit') + sel('le', 'Legal Entity', S.les.map(x => [x.id, x.name]), S.le, S.bu ? `All Legal Entity · ${esc(S.bus.find(b => b.id === S.bu).name)}` : 'Semua Legal Entity') + sel('pay', 'Status Bayar', HR7.NV05_PAY.map(s => [s, s]), pay, 'Semua Status') +
    `<label class="hr-search">Search<span class="hr-search-box"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" name="q" value="${esc(qRaw)}" placeholder="Cari nama / Employee ID..." autocomplete="off" spellcheck="false" data-live-search>${qRaw ? '<button type="button" class="hr-search-clear" data-search-clear aria-label="Hapus kata pencarian">×</button>' : ''}</span></label>` +
    `<button type="button" class="btn ghost" data-action="filter-reset">Reset</button><p class="muted small" data-slp-range>Periode payroll: <b>${esc(P.text)}</b> (26 bulan sebelumnya s.d. 25, inklusif)</p></form>`;
  const kp = kpiLinks([
    ['Total Slip', c.total, slpUrl(base), 'Periode, Business Unit & Legal Entity terpilih'],
    ['Belum Siap', c.belum, slpUrl({ ...base, pay: 'Belum Siap' }), 'Payroll belum Locked'],
    ['Siap Bayar', c.siap, slpUrl({ ...base, pay: 'Siap Bayar' }), c.sebagian + c.gagal ? `termasuk ${c.sebagian} Sebagian · ${c.gagal} Gagal` : 'Payroll Locked, belum dibayar'],
    ['Sudah Bayar', c.sudah, slpUrl({ ...base, pay: 'Sudah Bayar' }), 'Tercatat dengan referensi bank']
  ]).replace('<section class="grid g4 keep2 kpis">', '<section class="grid g4 keep2 kpis" data-slp-cards>');
  const sc = L.scope.filter(s => s.relevant || s.batch);
  const scope = sc.length ? `<p class="slp-scope" data-slp-scope>Status payroll: ${sc.map(s => `<span>${esc(s.le.name)} ${nv04Chip(s.bStatus || s.status)}${s.batch ? ` <span class="muted small">${s.batch}</span>` : ''}</span>`).join('')}</p>` : '';
  const bl = S.le ? L.scope.find(s => s.le.id === S.le) : null, bulkOk = !!(bl && bl.bStatus === 'Locked');
  const why = !S.le ? 'Pilih satu Legal Entity untuk Download Massal.' : !bl || !bl.batch ? 'Payroll Legal Entity ini belum dibuat untuk periode ini.' : bulkOk ? `Seluruh slip final batch ${bl.batch} (tidak mengikuti Search / Status Bayar).` : SLP_LOCK;
  const bar = `<div class="slp-bar"><button type="button" class="btn sm" data-slp-bulk ${bulkOk ? `data-le="${S.le}" data-batch="${bl.batch}"` : 'disabled aria-disabled="true"'}>${SLP_ICO.dl}<span>Download Massal</span></button><span class="muted small" data-slp-bulk-why>${esc(why)}</span><span class="slp-nt muted small">Slip tidak tetap: ${chip('Insentif pelatih Hot Stone · SLP-NT-2611-01', 'planned')}</span></div>`;
  const menu = (r) => `<details class="pk-menu slp-menu"><summary aria-label="Aksi slip ${esc(r.name)} ${r.emp}" title="Aksi">⋮</summary><div class="pk-menu-list" role="menu"><button type="button" role="menuitem" data-slp-view="${r.emp}" data-le="${r.le}">${SLP_ICO.eye}<span>Lihat Payslip</span></button><button type="button" role="menuitem" data-slp-pdf="${r.emp}" data-le="${r.le}" ${r.final ? '' : 'disabled aria-disabled="true"'}>${SLP_ICO.dl}<span>Download Payslip</span></button>${r.final ? '' : `<small class="muted pk-why">${r.bStatus === 'Locked' ? 'Snapshot payroll Locked tidak tersedia. Payslip final tidak diterbitkan.' : SLP_LOCK}</small>`}</div></details>`;
  const det = (r) => slpUrl({ m: Q.m, y: Q.y, bu: S.bu || undefined, le: r.le, emp: r.emp, all: S.le ? undefined : '1', pay: pay || undefined, q: qRaw || undefined });
  const tt = shown.reduce((s, r) => ({ g: s.g + r.gross, d: s.d + r.dedT, t: s.t + r.thp }), { g: 0, d: 0, t: 0 });
  const tbl = table(['Nama Karyawan', 'Legal Entity', 'Bruto', 'Potongan', 'Take-home Pay', 'Status Bayar', 'Aksi'], [...shown.map(r => [`<a href="${det(r)}" data-slp-emp="${r.emp}">${esc(r.name)}</a><span class="slp-sub muted small">${r.emp}${r.status === 'Resign' ? ' · Resign' : ''}</span>`, `${esc(r.leName)}<span class="slp-sub muted small">${r.batch} · ${esc(r.bStatus)}</span>`, rp(r.gross), rp(r.dedT), `<b>${rp(r.thp)}</b>`, payChip(r.pay) + (r.payInfo?.ref ? `<span class="slp-sub muted small">${esc(r.payInfo.ref)}</span>` : ''), menu(r)]), ['<b>TOTAL</b>', '', `<b>${rp(tt.g)}</b>`, `<b>${rp(tt.d)}</b>`, `<b>${rp(tt.t)}</b>`, '', '']], 'slp-tbl');
  const list = !L.rows.length ? `<section class="card hr-empty" data-slp-empty><h2>Belum ada slip gaji</h2><p>Belum ada batch payroll Legal Entity untuk periode ${esc(P.label)} pada filter ini. Slip muncul setelah batch dibuat di ${link('hrd-pay-process' + qs({ m: Q.m, y: Q.y }), 'Proses Payroll')}; payslip final dapat diunduh setelah payroll Locked.</p><p class="muted small">Demo: Demo Experience Center → skenario "Slip gaji & payslip November 2026" menyiapkan contoh data.</p></section>`
    : !shown.length ? `<section class="card hr-empty" data-slp-empty><h2>Data karyawan tidak ditemukan</h2><p>Tidak ada slip${qRaw ? ` dengan nama atau Employee ID "${esc(qRaw)}"` : ''}${pay ? ` berstatus ${esc(pay)}` : ''} pada filter ini.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></section>`
    : card(`Daftar Slip Gaji · ${shown.length} slip · total THP ${rp(tt.t)}`, bar + tbl + `<p class="muted small">Total tabel mengikuti Search & Status Bayar (${shown.length} dari ${L.rows.length}); Summary Card mengikuti periode, Business Unit dan Legal Entity. Status Bayar terpisah dari status payroll: Lihat/Download tidak mengubah keduanya. Sebagian dan Gagal dihitung di kartu Siap Bayar.</p>`);
  return slpHead(P) + filters + kp + scope + list;
}
/* Detail Administrasi Payroll (klik nama): identitas, komponen + sumber, status payroll & bayar, pencatatan pembayaran */
function slpDetail(h, S, params) {
  const { Q, P } = S, back = slpUrl({ m: Q.m, y: Q.y, bu: S.bu || undefined, le: params.all ? undefined : S.le, pay: params.pay || undefined, q: params.q || undefined });
  let x; try { x = HR7.nv05Payslip(h, role(), { emp: params.emp, le: S.le, month: Q.m, year: Q.y }); } catch (e) { return slpHead(P) + `<section class="card hr-empty" data-slp-detail-err><h2>Slip tidak tersedia</h2><p role="alert">${esc(e.message)}</p><p><a href="${back}">← Daftar Slip Gaji</a></p></section>`; }
  const b = HR7.nv04Batch(h, S.le, Q.m, Q.y), pi = (b.payments || {})[x.emp];
  const id = table(['Item', 'Nilai'], [['Employee ID', x.emp], ['Nama Karyawan', esc(x.name)], ['Jabatan', esc(posName(x.pos))], ['Outlet (lokasi kerja)', esc(shortLoc(x.loc))], ['Status Karyawan', x.status === 'Resign' ? chip('Resign', 'bad') : chip('Active', 'ready')], ['Legal Entity (pemberi kerja)', `${esc(x.le.name)} <span class="muted small">${x.le.id} · ${esc(x.le.legal)} (placeholder)</span>`], ['Business Unit', `${esc(x.bu.name)} <span class="muted small">${x.bu.id}</span>`], ['Periode Payroll', `${esc(x.label)} · ${esc(x.range)}`], ['Batch Payroll ID', x.batch], ['Hari aktif / hari periode', `${x.active}/${x.days}${x.active < x.days ? ' (prorata)' : ''}`], ['Status Payroll', nv04Chip(x.payrollStatus)], ['Status Bayar', payChip(x.pay) + (pi ? ` <span class="muted small">ref ${esc(pi.ref)}${pi.note ? ' · ' + esc(pi.note) : ''} · ${esc(pi.by)} · ${esc(pi.at)}</span>` : '')], ['Sumber data', x.final ? `Snapshot Locked · ${esc(x.snapshotAt)}` : 'Data batch berjalan (belum Locked)']], 'slp-admin');
  const comp = (list) => table(['Komponen', 'Nominal', 'Sumber / Bukti'], list.map(c => [esc(c.name), c.unavailable ? chip('Data tidak tersedia', 'bad') : rp(c.amount), `<span class="muted small">${esc(c.src || '—')}</span>`]));
  const acts = `<div class="slp-acts"><button type="button" class="btn ghost" data-slp-view="${x.emp}" data-le="${x.le.id}">${SLP_ICO.eye}<span>Lihat Payslip</span></button><button type="button" class="btn" data-slp-pdf="${x.emp}" data-le="${x.le.id}" ${x.final ? '' : 'disabled aria-disabled="true"'}>${SLP_ICO.dl}<span>Download Payslip</span></button>${x.final ? '' : `<span class="muted small" data-slp-lockmsg>${SLP_LOCK}</span>`}</div>`;
  const after = 'hrd-pay-slip' + qs({ m: Q.m, y: Q.y, bu: S.bu || undefined, le: S.le, emp: x.emp, all: params.all || undefined });
  const form = !x.final ? `<p class="muted small" data-slp-paynote>Status bayar dapat dicatat setelah payroll Locked (Siap Bayar).</p>` : x.pay === 'Sudah Bayar' ? '' : `<form class="workflow-form" data-submit="hr:pay-mark" data-after="${after}" data-slp-payform><input type="hidden" name="le" value="${x.le.id}"><input type="hidden" name="month" value="${Q.m}"><input type="hidden" name="year" value="${Q.y}"><input type="hidden" name="emp" value="${x.emp}"><label>Status<select name="status"><option value="paid">Sudah Bayar</option><option value="partial">Sebagian</option><option value="failed">Gagal</option></select></label><label>Referensi bukti bank<input name="ref" placeholder="BANK-…" required></label><label>Catatan<input name="note"></label><button class="btn">Catat status pembayaran</button></form>`;
  return slpHead(P) + `<p><a href="${back}" data-slp-back>← Daftar Slip Gaji</a></p>` + card(`Detail Administrasi Payroll · ${esc(x.name)} · ${x.emp}`, acts + id) +
    `<div class="grid g2">${card('Pendapatan', comp(x.earn) + `<p><b>Total Pendapatan ${rp(x.gross)}</b></p>`)}${card('Potongan', comp(x.ded) + `<p><b>Total Potongan ${rp(x.dedT)}</b></p>`)}</div>` +
    card('Take-home Pay & Pembayaran', `<p class="kpi-big" data-slp-thp>Take-home pay <b>${rp(x.thp)}</b> = ${rp(x.gross)} − ${rp(x.dedT)} ${chip('Rekonsiliasi ✓', 'ready')}</p><p class="muted small">Versi aturan per komponen tidak tersimpan di snapshot NV04 (sumber per komponen ditampilkan di atas). Biaya perusahaan (BPJS porsi perusahaan) tidak tampil di slip karyawan. Komponen Rp0 disembunyikan di payslip kecuali Gaji Pokok.</p>` + form);
}
/* dokumen payslip (HTML) — tata letak sama dengan PDF; watermark bila belum Locked */
function slpDoc(x, at) {
  const rows = (list) => slpShow(list).map(c => `<tr><td>${esc(c.name)}</td><td>${c.unavailable ? '<i>Data tidak tersedia</i>' : esc(rp(c.amount))}</td></tr>`).join('');
  const kv = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<article class="slp-doc${x.final ? '' : ' draft'}" data-slp-doc data-final="${x.final ? 1 : 0}">` +
    (x.final ? '' : `<div class="slp-wm" aria-hidden="true">PREVIEW — BUKAN SLIP GAJI FINAL</div><p class="slp-wm-note" role="note" data-slp-wm>PREVIEW — BUKAN SLIP GAJI FINAL · payroll ${esc(x.payrollStatus)}</p>`) +
    `<header class="slp-hd"><div><div class="slp-brand">JAENS</div><div class="slp-le">${esc(x.le.name)}</div><div class="slp-legal">${esc(x.le.legal)} · nama resmi menunggu Master Legal Entity</div></div><div class="slp-title"><b>SLIP GAJI</b><span>PAYSLIP</span><span class="slp-per">Periode ${esc(x.label)}</span><small>${esc(x.range)}</small></div></header>` +
    `<dl class="slp-ids">${kv('Nama Karyawan', esc(x.name))}${kv('Legal Entity', esc(x.le.name))}${kv('Employee ID', x.emp)}${kv('Business Unit', esc(x.bu.name))}${kv('Jabatan', esc(posName(x.pos)))}${kv('Batch Payroll ID', x.batch)}${kv('Outlet', esc(shortLoc(x.loc)))}${kv('Status Karyawan', `${esc(x.status)} · hari aktif ${x.active}/${x.days}`)}</dl>` +
    `<div class="slp-cols"><section><h4><span>PENDAPATAN</span><span>Nominal</span></h4><table>${rows(x.earn)}<tr class="tot"><td>Total Pendapatan</td><td>${esc(rp(x.gross))}</td></tr></table></section><section><h4><span>POTONGAN</span><span>Nominal</span></h4><table>${rows(x.ded)}<tr class="tot"><td>Total Potongan</td><td>${esc(rp(x.dedT))}</td></tr></table></section></div>` +
    `<div class="slp-thp"><span>TAKE-HOME PAY</span><b>${esc(rp(x.thp))}</b></div>` +
    `<footer class="slp-ft"><div><b>Confidential</b><span>Human Growth Department</span><span>Generated electronically by HAWK ERP${at ? ' · ' + esc(at) : ''}</span></div><div class="r"><b>DATA DEMO / SIMULASI</b><i>Bukan dokumen payroll resmi</i><span>Status payroll ${esc(x.payrollStatus)}${x.snapshotAt ? ' · snapshot ' + esc(x.snapshotAt) : ''}</span></div></footer></article>`;
}
/* ---- penulis PDF minimal (PDF 1.4, satu halaman A4 portrait, Type1 standar WinAnsi; tanpa library) ---- */
const PDF_HV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const PDF_HB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const PDF_MAP = { 0x2014: 0x97, 0x2013: 0x96, 0x2022: 0x95, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2026: 0x85, 0x20ac: 0x80, 0x2212: 45, 0xa0: 32 };
/* teks → kode WinAnsi; karakter di luar WinAnsi diganti "?" agar PDF tetap valid */
const pdfCodes = (s) => [...String(s ?? '').normalize('NFC')].map(ch => { const c = ch.codePointAt(0); return PDF_MAP[c] || (c >= 32 && c < 127 ? c : c >= 160 && c <= 255 ? c : 63); });
const pdfStr = (codes) => codes.map(b => b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b < 127 ? String.fromCharCode(b) : '\\' + b.toString(8).padStart(3, '0')).join('');
const pdfWidth = (codes, font, size) => codes.reduce((s, b) => s + (b >= 32 && b < 127 ? (font === 'F2' ? PDF_HB : PDF_HV)[b - 32] : 556), 0) * size / 1000;
function slpPdfBytes(x, at) {
  const W = 595.28, Hh = 841.89, M = 48, ops = [];
  const f = (n) => String(Math.round(n * 100) / 100);
  const C = { ink: [0.067, 0.067, 0.067], gold: [0.788, 0.635, 0.153], white: [1, 1, 1], grey: [0.42, 0.42, 0.42], soft: [0.8, 0.8, 0.8], band: [0.965, 0.937, 0.851], rule: [0.86, 0.85, 0.82] };
  const fit = (s, font, size, max) => { let cs = pdfCodes(s); if (pdfWidth(cs, font, size) <= max) return cs; while (cs.length > 1 && pdfWidth([...cs, 46, 46, 46], font, size) > max) cs = cs.slice(0, -1); return [...cs, 46, 46, 46]; };
  const text = (s, x0, y, font = 'F1', size = 10, rgb = C.ink, align = 'left', max = 9999) => { const cs = fit(s, font, size, max), w = pdfWidth(cs, font, size); const xx = align === 'right' ? x0 - w : x0; ops.push(`${rgb.map(f).join(' ')} rg BT /${font} ${f(size)} Tf ${f(xx)} ${f(y)} Td (${pdfStr(cs)}) Tj ET`); };
  const rect = (x0, y, w, h, rgb) => ops.push(`${rgb.map(f).join(' ')} rg ${f(x0)} ${f(y)} ${f(w)} ${f(h)} re f`);
  const line = (x1, y1, x2, y2, rgb, lw = 0.6) => ops.push(`${rgb.map(f).join(' ')} RG ${f(lw)} w ${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S`);
  /* kop: hitam + aksen emas */
  rect(0, Hh - 100, W, 100, C.ink); rect(0, Hh - 104, W, 4, C.gold);
  text('JAENS', M, Hh - 48, 'F2', 24, C.gold); text(x.le.name, M, Hh - 68, 'F2', 11, C.white, 'left', 300); text(`${x.le.legal} (placeholder · nama resmi menunggu Master Legal Entity)`, M, Hh - 84, 'F1', 7.5, C.soft, 'left', 300);
  text('SLIP GAJI', W - M, Hh - 46, 'F2', 16, C.white, 'right'); text('PAYSLIP', W - M, Hh - 60, 'F1', 9, C.gold, 'right'); text(`Periode ${x.label}`, W - M, Hh - 75, 'F2', 10, C.white, 'right'); text(x.range, W - M, Hh - 88, 'F1', 8, C.soft, 'right');
  /* identitas: 2 kolom */
  let y = Hh - 132; const cx = [M, W / 2 + 8], cw = W / 2 - M - 16;
  const ids = [['Nama Karyawan', x.name], ['Legal Entity', x.le.name], ['Employee ID', x.emp], ['Business Unit', x.bu.name], ['Jabatan', posName(x.pos)], ['Batch Payroll ID', x.batch], ['Outlet', shortLoc(x.loc)], ['Status Karyawan', `${x.status} · hari aktif ${x.active}/${x.days}`]];
  ids.forEach(([k, v], i) => { const col = i % 2, yy = y - Math.floor(i / 2) * 28; text(k.toUpperCase(), cx[col], yy, 'F1', 7, C.grey); text(v, cx[col], yy - 12, 'F2', 9.5, C.ink, 'left', cw); });
  y -= 4 * 28 + 2; line(M, y, W - M, y, C.gold, 1); y -= 22;
  const section = (title, list, totLabel, tot) => {
    rect(M, y - 5, W - 2 * M, 18, C.band); text(title, M + 8, y, 'F2', 9, C.ink); text('Nominal', W - M - 8, y, 'F2', 9, C.ink, 'right'); y -= 20;
    for (const c of slpShow(list)) { text(c.name, M + 8, y, 'F1', 9.5, C.ink, 'left', 300); if (c.unavailable) text('Data tidak tersedia', W - M - 8, y, 'F3', 9, C.grey, 'right'); else text(rp(c.amount), W - M - 8, y, 'F1', 9.5, C.ink, 'right'); line(M, y - 5, W - M, y - 5, C.rule, 0.4); y -= 16; }
    line(M, y + 9, W - M, y + 9, C.ink, 0.8); y -= 2; text(totLabel, M + 8, y, 'F2', 10, C.ink); text(rp(tot), W - M - 8, y, 'F2', 10, C.ink, 'right'); y -= 26;
  };
  section('PENDAPATAN', x.earn, 'Total Pendapatan', x.gross);
  section('POTONGAN', x.ded, 'Total Potongan', x.dedT);
  rect(M, y - 34, W - 2 * M, 44, C.ink); rect(M, y - 34, 5, 44, C.gold);
  text('TAKE-HOME PAY', M + 18, y - 16, 'F2', 11, C.gold); text('Total Pendapatan - Total Potongan', M + 18, y - 28, 'F1', 7.5, C.soft); text(rp(x.thp), W - M - 14, y - 19, 'F2', 17, C.white, 'right');
  /* footer */
  line(M, 112, W - M, 112, C.gold, 1);
  text('Confidential', M, 94, 'F2', 10, C.ink); text('Human Growth Department', M, 80, 'F1', 9, C.ink); text(`Generated electronically by HAWK ERP · ${at}`, M, 66, 'F1', 8, C.grey, 'left', 290);
  text('DATA DEMO / SIMULASI', W - M, 94, 'F2', 8.5, C.gold, 'right'); text('Bukan dokumen payroll resmi', W - M, 80, 'F3', 8, C.grey, 'right'); text(`Status payroll ${x.payrollStatus}${x.snapshotAt ? ' · snapshot ' + x.snapshotAt : ''}`, W - M, 66, 'F1', 7.5, C.grey, 'right', 240);
  text('Payslip dibuat secara elektronik tanpa tanda tangan. Bersifat rahasia.', M, 46, 'F3', 7.5, C.grey);
  const stream = ops.join('\n');
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date()).reduce((o, p) => ({ ...o, [p.type]: p.value }), {});
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${Hh}] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>',
    `<< /Title (${pdfStr(pdfCodes(`Payslip ${x.name} ${x.emp} ${x.label}`))}) /Author (Human Growth Department) /Subject (${pdfStr(pdfCodes(`${x.le.name} · ${x.batch}`))}) /Creator (HAWK ERP · Demo Mode) /Producer (HAWK ERP) /CreationDate (D:${d.year}${d.month}${d.day}${d.hour === '24' ? '00' : d.hour}${d.minute}${d.second}+08'00') >>`
  ];
  let out = '%PDF-1.4\n%âãÏÓ\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 8 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (ch) => ch.charCodeAt(0) & 255);
}
/* ---- interaksi ---- */
const slpQ = () => nv04Q(H.parseHash().params);
const slpLog = (format, input) => { try { HR.update(H.state, 'nv05-log', { role: role(), by: H.HOOKS.actor ? H.HOOKS.actor() : 'Demo', ...input, format }); localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(H.state)); } catch (e) { /* log gagal tidak membatalkan tampilan/file */ } };
const slpDialog = (key, label) => { let d = document.querySelector(`[data-slp-dlg="${key}"]`); if (!d) { d = document.createElement('dialog'); d.className = `pk-dialog slp-dlg slp-dlg-${key}`; d.dataset.slpDlg = key; d.setAttribute('aria-labelledby', `slp-${key}-t`); document.getElementById('view').appendChild(d); } return d; };
function slpOpen(emp, le) {
  const Q = slpQ(); let x;
  try { x = HR7.nv05Payslip(hr(), role(), { emp, le, month: Q.m, year: Q.y }); } catch (e) { nv04Status(e.message, true); return; }
  const d = slpDialog('view');
  d.innerHTML = `<div class="slp-dlg-hd"><h2 id="slp-view-t">Payslip ${esc(x.name)} · ${x.emp}</h2><button type="button" class="btn ghost sm" data-slp-close aria-label="Tutup">×</button></div>${slpDoc(x, HLX.nowWita())}<div class="actions">${x.final ? '' : `<span class="muted small" data-slp-lockmsg>${SLP_LOCK}</span>`}<button type="button" class="btn ghost" data-slp-close>Tutup</button><button type="button" class="btn" data-slp-pdf="${x.emp}" data-le="${x.le.id}" ${x.final ? '' : 'disabled aria-disabled="true"'}>${SLP_ICO.dl}<span>Download Payslip</span></button></div>`;
  d.showModal(); d.querySelector('[data-slp-close]').focus();
  slpLog('view', { emp: x.emp, le: x.le.id, month: Q.m, year: Q.y, batch: x.batch });
  window.__nv05LastView = { emp: x.emp, batch: x.batch, final: x.final };
}
function slpPdf(emp, le) {
  const Q = slpQ(); let x;
  try { x = HR7.nv05Payslip(hr(), role(), { emp, le, month: Q.m, year: Q.y, final: true }); } catch (e) { nv04Status(e.message, true); return false; }
  try { HLX.download(x.file, slpPdfBytes(x, HLX.nowWita()), 'application/pdf'); } catch (e) { nv04Status(`File gagal dibuat: ${e.message}`, true); return false; }
  slpLog('pdf', { emp: x.emp, le: x.le.id, month: Q.m, year: Q.y, batch: x.batch });
  window.__nv05Last = { fmt: 'pdf', file: x.file, batch: x.batch };
  nv04Status(`File ${x.file} dibuat · ${x.batch}. Status payroll dan status bayar tidak berubah.`);
  return true;
}
function slpBulkAsk(le, batch) {
  const Q = slpQ(); let x;
  try { x = HR7.nv05Bulk(hr(), role(), { le, month: Q.m, year: Q.y, batch }); } catch (e) { nv04Status(e.message, true); return; }
  if (!x.slips.length) { nv04Status(SLP_LOCK, true); return; }
  const d = slpDialog('bulk');
  d.innerHTML = `<h2 id="slp-bulk-t">Download Massal Payslip</h2><p>Seluruh payslip final dalam batch berikut akan dibuat sebagai PDF terpisah di dalam satu file ZIP.</p>` +
    table(['Item', 'Nilai'], [['Legal Entity', `${esc(x.le.name)} <span class="muted small">${x.le.id}</span>`], ['Periode Payroll', `${esc(x.label)} · ${esc(x.range)}`], ['Batch Payroll ID', x.batch], ['Status Payroll', nv04Chip(x.status)], ['Jumlah payslip', `<b data-slp-bulk-n>${x.slips.length}</b>`], ['Tidak memenuhi syarat', `<span data-slp-bulk-skip>${x.pending}</span> <span class="muted small">(slip tidak tetap tidak termasuk)</span>`], ['Nama file', `<span class="mono">${esc(x.zip)}</span>`]], 'slp-bulkinfo') +
    `<p class="muted small">Tidak mengikuti Search / Status Bayar. Download tidak mengubah status payroll maupun status bayar.</p><div class="actions"><button type="button" class="btn ghost" data-slp-close>Batal</button><button type="button" class="btn" data-slp-bulk-go data-le="${x.le.id}" data-batch="${x.batch}">Download ZIP</button></div>`;
  d.showModal(); d.querySelector('[data-slp-bulk-go]').focus();
}
function slpBulk(le, batch) {
  const Q = slpQ(); let x;
  try { x = HR7.nv05Bulk(hr(), role(), { le, month: Q.m, year: Q.y, batch }); if (!x.slips.length) throw new Error(SLP_LOCK); } catch (e) { nv04Status(e.message, true); return false; }
  const at = HLX.nowWita();
  try { HLX.download(x.zip, HLX.zip(x.slips.map(s => ({ name: s.file, data: slpPdfBytes(s, at) }))), 'application/zip'); } catch (e) { nv04Status(`File ZIP gagal dibuat: ${e.message}`, true); return false; }
  slpLog('zip', { le: x.le.id, month: Q.m, year: Q.y, batch: x.batch });
  window.__nv05Last = { fmt: 'zip', file: x.zip, batch: x.batch, n: x.slips.length };
  nv04Status(`File ${x.zip} dibuat · ${x.slips.length} payslip · ${x.batch}.`);
  return true;
}
/* Reset di halaman lama tetap di halaman lama (tanpa mengubah handler filter-reset bersama di app.js) */
document.addEventListener('click', (e) => { const r = e.target.closest?.('[data-action="filter-reset"][data-slp-legacy-reset]'); if (!r) return; e.preventDefault(); e.stopImmediatePropagation(); H.go('hrd-pay-slip', { view: 'legacy' }); }, true);
document.addEventListener('click', (e) => {
  const v = e.target.closest?.('[data-slp-view]'); if (v) { v.closest('details')?.removeAttribute('open'); slpOpen(v.dataset.slpView, v.dataset.le); return; }
  const p = e.target.closest?.('[data-slp-pdf]'); if (p) { if (p.disabled) return; p.closest('details')?.removeAttribute('open'); slpPdf(p.dataset.slpPdf, p.dataset.le); return; }
  const g = e.target.closest?.('[data-slp-bulk-go]'); if (g) { g.closest('dialog')?.close(); slpBulk(g.dataset.le, g.dataset.batch); return; }
  const b = e.target.closest?.('[data-slp-bulk]'); if (b) { if (!b.disabled) slpBulkAsk(b.dataset.le, b.dataset.batch); return; }
  const c = e.target.closest?.('[data-slp-close]'); if (c) c.closest('dialog')?.close();
});

/* ---------- NV06 Kasbon & Reimburse ---------- */
function finance(params) {
  const tab = params.tab === 'rmb' ? 'rmb' : params.tab === 'ledger' ? 'ledger' : 'ksb', h = hr();
  const top = tabs(H.parseHash().id, tab, [['ksb', 'Kasbon'], ['rmb', 'Reimburse'], ['ledger', 'Ledger saldo']], params.emp ? { emp: params.emp } : {});
  if (tab === 'ksb') return demo() + top + card('Kasbon', table(['Request ID', 'Karyawan', 'Nominal', 'Alasan', 'Status', 'Cicilan (periode · nominal · dipakai di)', 'Aksi'], f7().advances.filter(a => !params.emp || a.emp === params.emp).map(a => [a.id, esc(empName(a.emp)), rp(a.amount), esc(a.reason), chip(a.status, a.status === 'Dicairkan' ? 'ready' : 'sandbox'), a.schedule.map(s => { const bb = HR7.batchOf(h, s.period); const used = bb?.snapshot?.lines.some(l => l.emp === a.emp && l.ded.some(d => d[3] === s.id)); return `${s.id} · ${s.period} · ${rp(s.amount)} · ${used ? bb.id : bb ? `draf ${bb.id}` : 'belum'}`; }).join('<br>'), a.status === 'Diajukan' ? `<button type="button" class="btn sm" data-action="hr:adv-approve" data-id="${a.id}">Setujui</button>` : a.status === 'Disetujui' ? `<button type="button" class="btn sm" data-action="hr:adv-disburse" data-id="${a.id}">Cairkan</button>` : '—'])) +
    `<form class="workflow-form" data-submit="hr:adv-request"><label>Karyawan<input name="emp" value="EMP-0010"></label><label>Nominal (Rp)<input type="number" name="amount" value="900000"></label><label>Cicilan (bulan)<input type="number" name="months" value="3" min="1" max="6"></label><label>Alasan<input name="reason" value="Perbaikan motor"></label><button class="btn ghost">Ajukan kasbon</button></form><p class="muted small">Cicilan dipotong tepat sekali pada periode terkait (kunci = ID cicilan).</p>`);
  if (tab === 'rmb') return demo() + top + card('Reimburse', table(['Request ID', 'Karyawan', 'Jenis', 'Nominal', 'Bukti', 'Status', 'Penyelesaian', 'Aksi'], f7().reimburse.filter(r => !params.emp || r.emp === params.emp).map(r => [r.id, esc(empName(r.emp)), esc(r.kind), rp(r.amount), esc(r.proof), chip(r.status, r.status === 'Disetujui' ? 'ready' : r.status === 'Ditolak' ? 'bad' : 'sandbox'), r.settledOther ? `Kanal lain: ${esc(r.settledOther)} (tidak masuk payroll)` : r.status === 'Disetujui' ? `Payroll ${r.period}` : '—', r.status === 'Diajukan' ? `<button type="button" class="btn sm" data-action="hr:rmb-decide" data-id="${r.id}">Setujui (via payroll)</button> <button type="button" class="btn ghost sm" data-action="hr:rmb-decide" data-id="${r.id}" data-decision="other" data-ref="Kas kecil outlet">Selesai di kas kecil</button> <button type="button" class="btn ghost sm" data-action="hr:rmb-decide" data-id="${r.id}" data-decision="reject">Tolak</button>` : '—'])) +
    `<form class="workflow-form" data-submit="hr:rmb-request"><label>Karyawan<input name="emp" value="EMP-0012"></label><label>Jenis<input name="kind" value="Transport"></label><label>Nominal (Rp)<input type="number" name="amount" value="150000"></label><label>Bukti<input name="proof" value="struk.jpg"></label><button class="btn ghost">Ajukan reimburse</button></form>`);
  const lg = HR7.ledger(h, params.emp);
  return demo() + top + card('Ledger kasbon', lg.length ? table(['Ref', 'Karyawan', 'Tanggal', 'Jenis', 'Debit', 'Kredit', 'Saldo'], lg.map(r => [r.ref, esc(empName(r.emp)), r.date, esc(r.kind), r.debit ? rp(r.debit) : '—', r.credit ? rp(r.credit) : '—', rp(r.balance)])) : '<p>Belum ada mutasi.</p>');
}

/* ---------- NV07 Laporan ---------- */
function reports(params) {
  const h = hr(), P = period(params), g = params.group, it = params.item;
  const ls = HR7.batchLines(h, P), t = HR7.totals(ls), b = HR7.batchOf(h, P), mgr = MGR();
  if (!g) return demo() + perBar('hrd-reports', params) + Object.entries(HR7.REPORTS).map(([grp, list]) => card(`${grp} · ${list.length}`, table(['Laporan', 'Status', 'Ekspor'], list.map(n => [link('hrd-reports' + qs({ group: grp, item: n, period: P }), n), grp === 'Coretax' ? chip('Template perlu verifikasi', 'sandbox') : b?.status === 'Dikunci' ? chip('Lengkap', 'ready') : chip('Provisional', 'sandbox'), mgr ? 'CSV/PDF (simulasi)' : 'Khusus Manager HRD'])))).join('') + `<p class="muted small">${Object.values(HR7.REPORTS).flat().length} entri katalog GajiHub.</p>`;
  let body = '';
  if (it === 'Ringkasan Gaji') body = table(['Ukuran', 'Nilai'], [['Orang', t.n], ['Bruto', rp(t.gross)], ['Potongan', rp(t.ded)], ['Take-home pay', rp(t.thp)], ['Batch', `${b?.id || '—'} · ${b?.status || 'belum'}`]]) + `<p>${chip('Rekonsiliasi batch ✓', 'ready')} total = jumlah slip ${b?.id || ''}.</p>`;
  else if (it === 'Ringkasan Gaji per Organisasi') body = table(['Cakupan', 'Orang', 'Bruto', 'THP'], [...HR.OUTLETS, HR.HQ].map(o => { const x = HR7.totals(ls.filter(l => l.loc === o.id)); return [esc(o.name), x.n, rp(x.gross), rp(x.thp)]; }));
  else if (it === 'Ringkasan Gaji per Komponen') body = table(['Komponen', 'Nominal'], [['Gaji pokok', t.base], ['Tunjangan', t.allow], ['Komisi', t.comm], ['Lembur', t.ot], ['Reimburse', t.rmb], ['BPJS karyawan', -t.bpjs], ['PPh 21', -t.pph], ['Cicilan kasbon', -t.ksb]].map(([n, v]) => [n, rp(v)]));
  else if (it === 'Ringkasan Gaji per Karyawan' || it === 'Pembayaran Gaji') body = mgr ? table(['Karyawan', 'Bruto', 'THP', 'Status bayar'], ls.slice(0, 40).map(l => [esc(l.name), rp(l.gross), rp(l.thp), b?.payments?.[l.emp]?.status || (b?.status === 'Dikunci' ? 'Siap Bayar' : '—')])) : '<p>Rincian per karyawan khusus Manager HRD.</p>';
  else if (it === 'Payroll Tahun Berjalan (YTD)') { const rows = HR7.budgetYear(h).filter(r => r.cost !== null); body = table(['Bulan', 'Biaya (aktual)'], rows.map(r => [r.name, rp(r.cost)])) + `<p>YTD ${rp(rows.reduce((s, r) => s + r.cost, 0))}</p>`; }
  else if (g === 'PPH 21/26') body = table(['Ukuran', 'Nilai'], [['Pegawai tetap dipotong', ls.filter(l => l.ded.some(d => d[2] === 'RUL-PPH' && d[1] > 0)).length], ['Total PPh 21', rp(t.pph)], ['Versi aturan', `RUL-PPH v${HR7.ruleAt(f7(), 'RUL-PPH', P).v} (TER simulasi)`], ['PPh 26', '0 · tidak ada pegawai asing di dataset demo']]);
  else if (g === 'BPJS') body = table(['Ukuran', 'Nilai'], [['Peserta', t.n], ['Iuran karyawan', rp(t.bpjs)], ['Iuran perusahaan', rp(t.employer)], ['Versi aturan', `RUL-BPJS v${HR7.ruleAt(f7(), 'RUL-BPJS', P).v} (simulasi)`]]);
  else body = `<p>${chip('Template Coretax perlu verifikasi', 'sandbox')} Format bukti pemotongan resmi belum dipetakan. Data sumber: PPh 21 ${rp(t.pph)} dari ${b?.id || '—'}.</p>`;
  return demo() + perBar('hrd-reports', { group: g, item: it }) + card(`${esc(g)} · ${esc(it)}`, body + `<p>${link('hrd-reports' + qs({ period: P }), '‹ Katalog laporan')}</p>`);
}

/* ---------- NV08 Handoff Finance & Accounting ---------- */
function handoff(params) {
  const P = period(params), h = hr(), b = HR7.batchOf(h, P);
  if (!b || b.status !== 'Dikunci') return demo() + perBar('hrd-pay-handoff', params) + card('Belum ada snapshot terkunci', `<p>Handoff dibuat dari batch yang dikunci Manager HRD. Status ${HR7.PERIODS[P].label}: ${b ? esc(b.status) : 'belum dibuat'}.</p>`);
  const j = HR7.journal(h, P), t = HR7.totals(b.snapshot.lines), ho = b.handoff;
  return demo() + perBar('hrd-pay-handoff', params) + kpiLinks([['Total biaya (debit)', jt(j.debit), '#hrd-pay-handoff' + qs({ period: P }), 'bruto + BPJS perusahaan'], ['Kredit', jt(j.credit), '#hrd-pay-handoff' + qs({ period: P }), j.balanced ? 'jurnal seimbang' : 'TIDAK seimbang'], ['Snapshot HRD', jt(t.cost), MGR() ? '#hrd-pay-process' + qs({ period: P }) : '#hrd-payroll' + qs({ period: P }), b.id], ['Status penerimaan', ho ? ho.status : 'Belum dikirim', '#hrd-pay-handoff' + qs({ period: P }), ho ? `percobaan ${ho.attempts}` : '']]) +
    card(`Jurnal ${j.id} · ${j.balanced ? chip('Seimbang', 'ready') : chip('Tidak seimbang', 'bad')}`, table(['Cost center', '6101 Gaji', '6102 Tunjangan', '6103 Komisi', '6104 Lembur', '6105 BPJS perusahaan', '6106 Reimburse'], j.centers.map(c => [esc(c.cc.startsWith('HQ-') ? 'Office · ' + (HR.DIVISIONS.find(d => d.id === c.cc.slice(3))?.name || c.cc) : HR.locName(c.cc)), rp(c['6101'] + (c.round || 0)), rp(c['6102']), rp(c['6103']), rp(c['6104']), rp(c['6105']), rp(c['6106'])])) +
      table(['COA kredit', 'Akun', 'Nominal'], j.lines.map(([c, n, v]) => [c, esc(n), rp(v)])) + `<p>Debit ${rp(j.debit)} = Kredit ${rp(j.credit)} · total = snapshot HRD ${rp(t.cost)} ${Math.abs(j.debit - t.cost) < 1 ? chip('Rekonsiliasi ✓', 'ready') : chip('Selisih', 'bad')}</p>`) +
    card('Pengiriman & penerimaan', table(['Field', 'Nilai'], [['Journal Batch ID (kunci retry)', ho?.id || j.id], ['Status', ho ? chip(ho.status, ho.status === 'Diterima Finance' ? 'ready' : ho.status === 'Gagal kirim' ? 'bad' : 'planned') : '—'], ['Dikirim', ho?.sent || '—'], ['Percobaan', ho?.attempts || 0], ['Diterima', ho?.ack || '—'], ['Selisih', ho?.variance === null || ho?.variance === undefined ? '—' : rp(ho.variance)], ['Galat', esc(ho?.error || '—')]]) +
      `<div class="actions">${MGR() && (!ho || ho.status === 'Gagal kirim') ? `<button type="button" class="btn" data-action="hr:fin-handoff" data-period="${P}">${ho ? 'Kirim ulang (kunci sama)' : 'Kirim ke Finance'}</button> <button type="button" class="btn ghost" data-action="hr:fin-handoff" data-period="${P}" data-fail="1">Simulasikan gagal</button>` : ''}${role() === 'finance-manager' && ho?.status === 'Terkirim' ? `<form class="inline-form" data-submit="hr:fin-ack" data-after="hrd-pay-handoff?period=${P}"><input type="hidden" name="period" value="${P}"><label>Selisih (Rp)<input type="number" name="variance" value="0"></label><label>Catatan<input name="note"></label><button class="btn">Terima jurnal</button></form>` : ''}</div><p class="muted small">Endpoint Finance: NEW INTEGRATION REQUIRED (simulasi). Finance melihat agregat per cost center, bukan slip individu.</p>`) +
    card('Pemetaan COA', table(['COA', 'Akun', 'Sisi'], HR7.COA.map(([c, n, s]) => [c, esc(n), s === 'D' ? 'Debit' : 'Kredit'])));
}

/* ---------- NV09–NV12 People Budgeting ---------- */
const budScope = (p) => HR.OUTLETS.some(o => o.id === p.scope) ? p.scope : 'all';
const budBar = (route, p) => `<form id="filters" class="filters" aria-label="Filter anggaran"><label>Tahun<select name="year"><option value="2026">2026</option><option value="2025" ${p.year === '2025' ? 'selected' : ''}>2025</option></select></label><label>Cakupan<select name="scope"><option value="">Grup Spa (konsolidasi)</option>${HR.OUTLETS.map(o => `<option value="${o.id}" ${p.scope === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label><button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>`;
function budget(params) {
  const h = hr(), s = budScope(params), yr = Number(params.year || 2026), rows = HR7.budgetYear(h, s, yr);
  const hc = s === 'all' ? h.people.filter(p => HR.placementOn(h, p.id)).length : HR.people(h, 'hrd', { outlet: s }).length;
  const r = HR7.ratios(rows, hc), oct = rows[9];
  const t10 = HR7.totals(HR7.batchLines(h, '2610').filter(l => s === 'all' || l.loc === s));
  const salR = oct.rev ? (t10.gross) / oct.rev : null;
  const sp = { scope: params.scope || '', year: params.year || '' };
  return demo(` · koridor demo 25–30% (25% rencana SER, 30% batas review) · ${f7().budget.id}`) + budBar('hrd-budget', params) +
    kpiLinks([['Salary Ratio · Okt', pct(salR), '#hrd-bud-trend' + qs(sp), `bruto ${jt(t10.gross)} ÷ revenue ${jt(oct.rev)}${s === 'all' ? '' : ' (outlet, tanpa alokasi Office)'}`], ['Total People Cost Ratio · tahun', pct(r.ratio), '#hrd-bud-trend' + qs(sp), `biaya ${jt(r.cost)} ÷ revenue ${jt(r.rev)} (aktual + forecast)`], ['Revenue per Employee / bulan', jt(r.revPerEmp), '#hrd-bud-plan' + qs(sp), `rata-rata ${hc} orang (headcount akhir periode)`], ['Ruang anggaran tahun', jt(r.room), '#hrd-bud-plan' + qs(sp), `pagu ${jt(r.budget)} − forecast ${jt(r.cost)}`]]) +
    kpiLinks([['Salary per Employee · Okt', jt(hc ? t10.gross / hc : null), MGR() ? '#hrd-payroll' + qs({ period: '2610', scope: s === 'all' ? '' : s }) : '#hrd-budget', 'bruto ÷ headcount aktif'], ['Status rasio', r.ratio === null ? 'Belum tersedia' : r.ratio > 0.30 ? 'Di atas batas 30%' : r.ratio >= 0.25 ? 'Dalam koridor' : 'Di bawah 25%', '#hrd-bud-trend' + qs(sp), r.ratio !== null && r.ratio < 0.25 ? 'baca bersama coverage shift & kualitas layanan (F5)' : ''], ['Skenario disetujui', f7().scenarios.filter(x => x.status === 'Disetujui').length, '#hrd-bud-sim', 'masuk forecast'], ['Data terakhir', 'Okt ditutup · Nov provisional', '#hrd-bud-trend' + qs(sp), HR.TODAY]]) +
    card('Definisi', table(['Metrik', 'Pembilang', 'Penyebut', 'Cakupan'], [['Salary Ratio', 'Bruto gaji diakui periode (gaji, tunjangan, komisi, lembur)', 'Revenue bersih periode', 'Entitas/outlet & periode sama'], ['Total People Cost Ratio', 'Bruto + BPJS perusahaan + alokasi Office', 'Revenue bersih', 'Kuartal/tahun = total ÷ total'], ['Salary per Employee', 'Bruto periode', 'Headcount aktif akhir periode (metode demo)', 'Sama'], ['Revenue per Employee', 'Revenue bersih', 'Headcount aktif', 'FTE = 173 jam/bulan (kebijakan demo)']]) + '<p class="muted small">Revenue per outlet: simulasi (Finance TO VERIFY). Revenue nol atau belum tersedia menampilkan rasio "Belum tersedia".</p>');
}
function plan(params) {
  const h = hr(), s = budScope(params), yr = Number(params.year || 2026), rows = HR7.budgetYear(h, s, yr);
  const q = [0, 1, 2, 3].map(k => rows.slice(k * 3, k * 3 + 3)), sum = (a, kk) => a.reduce((x, r) => x + (r[kk] || 0), 0);
  const revAll = Object.values({ 'OUT-UBD': 850e6, 'OUT-SHT': 480e6, 'OUT-TRL': 650e6, 'OUT-BSM': 570e6 }), tot = revAll.reduce((a, b) => a + b, 0);
  const office = HR7.totals(HR7.batchLines(h, '2610').filter(l => l.loc === HR.HQ.id)).cost;
  return demo(` · ${f7().budget.id}`) + budBar('hrd-bud-plan', params) +
    card(`Anggaran ${yr} per bulan · ${s === 'all' ? 'Grup Spa' : esc(HR.locName(s))}`, table(['Bulan', 'Revenue rencana', 'Pagu (25%)', 'Biaya aktual/forecast', 'Status', 'Ruang'], [...rows.map(r => [r.name, rp(r.revPlan), rp(r.budget), rp(r.forecast), esc(r.status), rp(r.budget - r.forecast)]), ['<b>Tahun</b>', `<b>${rp(sum(rows, 'revPlan'))}</b>`, `<b>${rp(sum(rows, 'budget'))}</b>`, `<b>${rp(sum(rows, 'forecast'))}</b>`, '', `<b>${rp(sum(rows, 'budget') - sum(rows, 'forecast'))}</b>`]]) + `<p>Jumlah 12 bulan = total tahun ${chip('✓', 'ready')} · pola musiman: ${HR7.SEASON.map((x, i) => `${HR7.MONTHS[i]} ${x}`).join(' · ')}</p>`) +
    card('Per kuartal', table(['Kuartal', 'Revenue', 'Pagu', 'Forecast', 'Rasio (total ÷ total)'], q.map((a, k) => [`Q${k + 1}`, rp(sum(a, 'revForecast')), rp(sum(a, 'budget')), rp(sum(a, 'forecast')), pct(sum(a, 'forecast') / sum(a, 'revForecast'))]))) +
    card('Alokasi biaya Office (divisi pendukung) ke outlet', table(['Outlet penerima', 'Dasar alokasi (revenue Okt)', 'Porsi', 'Biaya Office dialokasikan / bulan'], HR.OUTLETS.map((o, k) => [esc(o.name), rp(revAll[k]), pct(revAll[k] / tot), rp(office * revAll[k] / tot)])) + `<p>Total porsi 100% · biaya Office ${rp(office)} / bulan dihitung sekali pada konsolidasi (entitas sumber: Office Ubud).</p>`);
}
function sim(params) {
  const h = hr(), scs = f7().scenarios;
  const reqs = (h.f4?.reqs || []).filter(r => r.position === 'POS-THR');
  const s = params.id && scs.find(x => x.id === params.id);
  const base = HR7.ratios(HR7.budgetYear(h, s?.outlet || 'all'), 1);
  return demo(' · skenario memengaruhi forecast setelah disetujui') + (s ? card(`${s.id} · ${s.kind === 'bantuan' ? 'Bantuan outlet' : `Tambah ${s.n} Therapist`} · ${esc(HR.locName(s.outlet))}`, table(['Ukuran', 'Nilai'], [['Mulai', s.start], ['Biaya tahun berjalan (2026)', rp(s.ytd)], ['Biaya setahun penuh', rp(s.fullYear)], ['Forecast biaya baseline', rp(base.cost)], ['Forecast + skenario', rp(base.cost + (s.status === 'Disetujui' ? 0 : s.ytd))], ['Requisition ID F4', s.req ? link('hrd-rec-manage', s.req) : chip('Belum tertaut', 'sandbox')], ['Status', chip(s.status, s.status === 'Disetujui' ? 'ready' : 'sandbox')]]) + `<p>Asumsi:</p><ul>${s.assume.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` + table(['Bulan', ...HR7.MONTHS], [['Tambahan', ...s.monthly.map(v => v ? jt(v) : '—')]]) + (s.status === 'Draf' && MGR() ? `<button type="button" class="btn" data-action="hr:bud-sim-approve" data-id="${s.id}">Setujui masuk forecast</button>` : '')) : '') +
    (MGR() ? card('Simulasi baru', `<form class="workflow-form" data-submit="hr:bud-sim" data-after="hrd-bud-sim?id={id}"><label>Jenis<select name="kind"><option value="tambah">Tambah Therapist</option><option value="bantuan">Bantuan outlet</option></select></label><label>Outlet<select name="outlet">${HR.OUTLETS.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></label><label>Jumlah<input type="number" name="count" value="2" min="1" max="10"></label><label>Mulai<input type="date" name="start" value="2026-12-01"></label><label>Requisition ID F4<select name="req"><option value="">—</option>${reqs.map(r => `<option value="${r.id}">${r.id} · ${esc(HR.locName(r.outlet))} · ${r.count}</option>`).join('')}</select></label><button class="btn">Hitung skenario</button></form><p class="muted small">Outlet baru: pra-pembukaan memakai biaya rupiah dengan revenue 0 sehingga rasio "Belum tersedia" (contoh: Spa Canggu rencana, pagu pra-pembukaan Rp180 jt, simulasi).</p>`) : '') +
    card(`Skenario · ${scs.length}`, scs.length ? table(['Scenario ID', 'Jenis', 'Outlet', 'Orang', 'Mulai', 'Tahun berjalan', 'Setahun penuh', 'Requisition', 'Status'], scs.map(x => [link('hrd-bud-sim' + qs({ id: x.id }), x.id), x.kind, esc(HR.locName(x.outlet)), x.n, x.start, rp(x.ytd), rp(x.fullYear), x.req || '—', x.status])) : '<p>Belum ada skenario.</p>') +
    card('Outlet baru (rencana)', table(['Outlet', 'Revenue', 'Biaya pra-pembukaan', 'Rasio'], [['Spa Canggu (rencana, simulasi)', rp(0), rp(180e6), chip('Belum tersedia (revenue 0)', 'sandbox')]]));
}
function chart(rows, key, lines, fmt = (v) => pct(v, 0)) {
  const W = 640, Hh = 220, pad = 48, xs = (i) => pad + i * (W - pad * 2) / 11, max = Math.max(...lines.flatMap(l => rows.map(r => l.get(r) ?? 0))) * 1.1 || 1, ys = (v) => Hh - pad - v / max * (Hh - pad * 2);
  const path = (l) => { let d = '', on = false; rows.forEach((r, i) => { const v = l.get(r); if (v === null || v === undefined) { on = false; return; } d += `${on ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(v).toFixed(1)} `; on = true; }); return d; };
  return `<figure class="hr-chart"><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(key)}">${[0, 0.5, 1].map(k => `<line x1="${pad}" y1="${ys(max / 1.1 * k)}" x2="${W - pad}" y2="${ys(max / 1.1 * k)}" stroke="currentColor" opacity="${k ? 0.1 : 0.3}"/><text x="${pad - 4}" y="${ys(max / 1.1 * k) + 3}" font-size="10" text-anchor="end" fill="currentColor" opacity=".7">${fmt(max / 1.1 * k)}</text>`).join('')}${rows.map((r, i) => `<text x="${xs(i)}" y="${Hh - pad + 16}" font-size="10" text-anchor="middle" fill="currentColor" opacity=".7">${r.name}</text>`).join('')}${lines.map(l => `<path d="${path(l)}" fill="none" stroke="${l.color}" stroke-width="2.5" ${l.dash ? 'stroke-dasharray="5 4"' : ''}/>`).join('')}</svg><figcaption class="hr-legend">${lines.map(l => `<span><i style="background:${l.color}"></i>${esc(l.name)}</span>`).join('')}</figcaption></figure>`;
}
function trend(params) {
  const h = hr(), s = budScope(params), rows = HR7.budgetYear(h, s, 2026), prev = HR7.budgetYear(h, s, 2025);
  let cum = 0, cumP = 0; const cumRows = rows.map(r => ({ ...r, cum: (cum += r.forecast), cumBud: (cumP += r.budget) }));
  const ratio = (r) => r.rev ? (r.cost ?? r.costProv) / r.rev : null;
  const C = { a: '#C99A2E', f: '#8B6914', p: '#2E7D6B', y: '#6B7280', u: '#B42318' };
  const total = rows.reduce((a, r) => a + r.forecast, 0);
  return demo(' · aktual berhenti pada Oktober (ditutup); November provisional; Desember forecast') + budBar('hrd-bud-trend', params) +
    card('Rasio biaya tenaga kerja bulanan', chart(rows, 'Rasio bulanan', [{ name: 'Aktual', color: C.a, get: (r) => r.m <= 9 ? ratio(r) : null }, { name: 'Forecast', color: C.f, dash: true, get: (r) => r.m >= 9 ? r.forecast / r.revForecast : null }, { name: 'Rencana 25%', color: C.p, get: () => 0.25 }, { name: 'Batas 30%', color: C.u, dash: true, get: () => 0.30 }, { name: '2025', color: C.y, dash: true, get: (r) => prev[r.m].cost / prev[r.m].rev }]) +
      table(['Bulan', 'Revenue', 'Biaya', 'Rasio', '2025', 'Status', 'Rincian'], rows.map(r => [r.name, rp(r.rev ?? r.revForecast), rp(r.cost ?? r.costProv ?? r.forecast), pct(r.rev ? (r.cost ?? r.costProv) / r.rev : r.forecast / r.revForecast), pct(prev[r.m].cost / prev[r.m].rev), esc(r.status), r.m === 9 && MGR() ? link('hrd-payroll' + qs({ period: '2610' }), 'komponen Okt') : r.m === 9 ? link('hrd-bud-plan', 'outlet/divisi') : '—']))) +
    card('Kurva S biaya kumulatif', chart(cumRows, 'Kurva S', [{ name: 'Kumulatif aktual', color: C.a, get: (r) => r.m <= 9 ? r.cum : null }, { name: 'Kumulatif forecast', color: C.f, dash: true, get: (r) => r.m >= 9 ? r.cum : null }, { name: 'Kumulatif pagu', color: C.p, get: (r) => r.cumBud }], (v) => `${(v / 1e9).toFixed(1)} M`) + table(['Bulan', 'Kumulatif biaya', 'Kumulatif pagu'], cumRows.map(r => [r.name, rp(r.cum), rp(r.cumBud)])) + `<p>Titik akhir ${rp(cumRows[11].cum)} = total tahun ${rp(total)} ${Math.abs(cumRows[11].cum - total) < 1 ? chip('Rekonsiliasi ✓', 'ready') : chip('Selisih', 'bad')}</p>`);
}

/* ---------- sidebar & registrasi ---------- */
const items = H.PORTALS.HRD.items;
const set = (route, code, title) => { const it = items.find(i => i[0] === route); if (it) { it[2] = code; it[3] = 'ready'; it[4] = ''; if (title) it[1] = title; } };
set('hrd-payroll', 'F7-NV01'); set('hrd-finance', 'F7-NV06'); set('hrd-cash', 'F7-NV06'); set('hrd-reimburse', 'F7-NV06'); set('hrd-reports', 'F7-NV07'); set('hrd-budget', 'F7-NV09');
const ip = items.findIndex(i => i[0] === 'hrd-payroll');
items.splice(ip + 1, 0, ['hrd-pay-rules', 'Komponen & Aturan', 'F7-NV02', 'ready', '', 'sub'], ['hrd-pay-commission', 'Komisi POS', 'F7-NV03', 'ready', '', 'sub'], ['hrd-pay-process', 'Proses Payroll', 'F7-NV04', 'ready', '', 'sub'], ['hrd-pay-slip', 'Slip & Pembayaran', 'F7-NV05', 'ready', '', 'sub'], ['hrd-pay-handoff', 'Handoff Finance', 'F7-NV08', 'ready', '', 'sub']);
const ib = items.findIndex(i => i[0] === 'hrd-budget');
items.splice(ib + 1, 0, ['hrd-bud-plan', 'Rencana Anggaran', 'F7-NV10', 'ready', '', 'sub'], ['hrd-bud-sim', 'Simulasi Rekrutmen', 'F7-NV11', 'ready', '', 'sub'], ['hrd-bud-trend', 'Tren & Kurva S', 'F7-NV12', 'ready', '', 'sub']);
Object.assign(H.PURPOSE, {
  'hrd-payroll': 'Periode, grup slip, cakupan, jumlah karyawan, total komponen, kelengkapan sumber dan status proses.',
  'hrd-pay-rules': 'Komponen & aturan berversi dengan periode efektif, contoh perhitungan dan template slip.',
  'hrd-pay-commission': 'Monitoring komisi therapist berdasarkan realisasi treatment dan periode payroll.',
  'hrd-pay-process': 'Pengelolaan penggajian berdasarkan Legal Entity dan periode payroll.',
  'hrd-pay-slip': 'Pengelolaan slip gaji dan monitoring pembayaran karyawan.',
  'hrd-finance': 'Kasbon & reimburse: pengajuan, persetujuan, pencairan, cicilan, ledger saldo.',
  'hrd-cash': 'Kasbon: pengajuan, pencairan, cicilan per periode dan saldo.', 'hrd-reimburse': 'Reimburse: bukti, persetujuan, penyelesaian lewat payroll atau kanal lain.',
  'hrd-reports': 'Katalog 19 laporan Payroll, PPh 21/26, BPJS dan Coretax yang merekonsiliasi batch.',
  'hrd-pay-handoff': 'Pemetaan COA, jurnal agregat per cost center, Batch ID stabil, status penerimaan Finance.',
  'hrd-budget': 'Salary Ratio, Total People Cost Ratio, Revenue/Salary per Employee, pagu, forecast dan ruang anggaran.',
  'hrd-bud-plan': 'Anggaran tahunan → kuartal → bulan dengan musim bisnis dan alokasi Office ke outlet (100%).',
  'hrd-bud-sim': 'Simulasi tambah orang/bantuan/outlet baru: asumsi, tahun berjalan vs setahun penuh, Requisition ID F4.',
  'hrd-bud-trend': 'Rasio bulanan, rencana, forecast, tahun lalu dan kurva S biaya kumulatif.'
});
H.SCREENS.push(...[['F7-NV01', 'Dashboard Payroll', 'hrd-payroll'], ['F7-NV02', 'Komponen & Aturan Payroll', 'hrd-pay-rules'], ['F7-NV03', 'Rekonsiliasi Komisi POS', 'hrd-pay-commission'], ['F7-NV04', 'Proses Payroll Periode', 'hrd-pay-process'], ['F7-NV05', 'Slip Gaji & Status Pembayaran', 'hrd-pay-slip?period=2610'], ['F7-NV06', 'Kasbon & Reimburse', 'hrd-finance'], ['F7-NV07', 'Laporan Payroll, Pajak & BPJS', 'hrd-reports'], ['F7-NV08', 'Handoff Finance & Accounting', 'hrd-pay-handoff?period=2610'], ['F7-NV09', 'Dashboard People Budgeting', 'hrd-budget'], ['F7-NV10', 'Rencana Anggaran & Alokasi', 'hrd-bud-plan'], ['F7-NV11', 'Simulasi Rekrutmen & Outlet Baru', 'hrd-bud-sim'], ['F7-NV12', 'Tren Bulanan & Kurva S', 'hrd-bud-trend']].map(([c, t, r]) => [c, 'HRD · ' + t, 'HRD 7', r, 'ready', 'Manager HRD; Finance & Owner agregat']));
/* ---------- NV04 v1.2 · Payroll Export per Legal Entity: Copy · CSV · Export Excel (NP F7-NV04 v1.2 · DEMO, T1 Owner 2026-12-07) ----------
   Dataset dari HR7.nv04ExportData (batch LE × periode × Batch ID, snapshot bila Locked) — bukan baris tabel layar, jadi search/filter tidak membatasi.
   Tidak ada library baru: XLSX memakai HLX.zip/HLX.download (export.js) dengan sheet bergaya lokal; export.js tidak diubah. */
const ICO = {
  copy: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  csv: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 3v6h6M8 13h8M8 17h8" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  xlsx: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m8 8 8 8M16 8l-8 8" stroke="currentColor" stroke-width="2"/></svg>'
};
const nv04ExportBar = (b, n, off = '') => `<div class="export-actions nv04-export" role="group" aria-label="Export payroll Legal Entity" data-nv04-export-bar>` +
  [['copy', 'Copy'], ['csv', 'CSV'], ['xlsx', 'Export Excel']].map(([k, l]) => `<button type="button" class="btn ghost sm" data-nv04-export="${k}" ${b ? `data-batch="${b.id}"` : 'disabled aria-disabled="true"'}>${ICO[k]}<span>${l}</span></button>`).join('') +
  `<p class="muted small nv04-export-note" data-nv04-export-scope>${b ? `Export berisi seluruh ${n} karyawan batch ${esc(b.id)} (tidak mengikuti search, filter, atau halaman tabel)${['Approved', 'Locked'].includes(b.status) ? '' : ' · laporan sementara (belum final)'}${b.status === 'Locked' ? ' · dari snapshot Locked' : ''}.` : esc(off)}</p></div>`;
/* kolom Payroll Detail: identitas · info prorata · pendapatan · Total Bruto · potongan · Total Potongan · Take-home Pay · Catatan */
function nv04Table(x) {
  const head = ['No.', 'Employee ID', 'Nama Karyawan', 'Jabatan', 'Outlet', 'Status Karyawan', 'Hari Aktif / Hari Periode (Prorata)', ...x.comps.earn.map(c => c.name), 'Total Bruto', ...x.comps.ded.map(c => c.name), 'Total Potongan', 'Take-home Pay', 'Catatan Data'];
  const body = x.rows.map(r => [r.no, r.emp, r.name, posName(r.pos), shortLoc(r.loc), r.status, `${r.active}/${r.days}`, ...r.earn.map(v => v ?? ''), r.gross, ...r.ded.map(v => v ?? ''), r.dedT, r.thp, r.notes.join('; ')]);
  const total = ['', '', 'TOTAL', '', '', '', '', ...x.totals.earnBy, x.totals.gross, ...x.totals.dedBy, x.totals.ded, x.totals.thp, ''];
  return { head, body, total };
}
/* CSV/TSV: satu tabel; identitas LE, periode, Batch ID dan status di setiap baris (tanpa metadata bebas) */
const ID_HEAD = ['Legal Entity ID', 'Legal Entity', 'Payroll Batch ID', 'Periode Payroll', 'Status Payroll'];
const idCols = (x) => [x.le.id, x.le.name, x.batch, `20${x.key.slice(0, 2)}-${x.key.slice(2)}`, x.status];
const riskyTxt = (v) => typeof v === 'string' && /^[=+\-@\t\r]/.test(v);
const csvCell = (v) => { if (typeof v === 'number') return String(v); let t = String(v ?? ''); if (riskyTxt(t)) t = "'" + t; return /[",\r\n;]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const tsvCell = (v) => { if (typeof v === 'number') return String(v); let t = String(v ?? '').replace(/[\t\r\n]+/g, ' '); if (riskyTxt(t)) t = "'" + t; return t; };
function nv04Flat(x) { const T = nv04Table(x), id = idCols(x); return [[...ID_HEAD, ...T.head], ...T.body.map(r => [...id, ...r]), [...id, ...T.total]]; }
const nv04Csv = (x) => '﻿' + nv04Flat(x).map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
const nv04Tsv = (x) => nv04Flat(x).map(r => r.map(tsvCell).join('\t')).join('\r\n') + '\r\n';
/* XLSX bergaya (header gelap + font putih, aksen gold, Rupiah, freeze pane, auto filter, TOTAL tebal). Teks selalu inlineStr (tidak pernah formula). */
const XS = { title: 1, bold: 2, head: 3, money: 4, totL: 5, totM: 6, text: 7, band: 8, note: 9, qp: 10, totN: 11 };
const XSTYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;Rp&quot;#,##0;-&quot;Rp&quot;#,##0"/></numFmts>' +
  '<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF111111"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF8A6D1E"/><name val="Calibri"/></font></fonts>' +
  '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF111111"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC9A227"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF6EFD9"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="medium"><color rgb="FFC9A227"/></bottom><diagonal/></border><border><left/><right/><top style="medium"><color rgb="FFC9A227"/></top><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center" horizontal="center"/></xf>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
  '<xf numFmtId="164" fontId="2" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" quotePrefix="1"/>' +
  '<xf numFmtId="3" fontId="2" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
const xe = (v) => String(v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const xcol = (i) => { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
/* rows: [[ [value, style], ... ]] */
function xSheet(rows, { widths = [], freeze = null, filter = null, merges = [] } = {}) {
  const view = freeze ? `<sheetViews><sheetView workbookViewId="0"><pane xSplit="${freeze.x}" ySplit="${freeze.y}" topLeftCell="${xcol(freeze.x)}${freeze.y + 1}" activePane="bottomRight" state="frozen"/><selection pane="bottomRight"/></sheetView></sheetViews>` : '';
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const data = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((cell, ci) => {
    if (!cell) return ''; const [v, st0] = cell, ref = xcol(ci) + (ri + 1);
    if (v === null || v === undefined || v === '') return st0 ? `<c r="${ref}" s="${st0}"/>` : '';
    const s = st0 ? ` s="${st0}"` : '';
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
    const st = riskyTxt(String(v)) && (!st0 || st0 === XS.text) ? ` s="${XS.qp}"` : s;
    return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${view}${cols}<sheetData>${data}</sheetData>${filter ? `<autoFilter ref="${filter}"/>` : ''}${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}</worksheet>`;
}
function xBook(sheets) {
  const names = sheets.map(s => s.name);
  const dn = sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xe(s.name)}'!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '').join('');
  return HLX.zip([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${dn ? `<definedNames>${dn}</definedNames>` : ''}</workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: XSTYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: s.xml }))
  ]);
}
function nv04Xlsx(x, at) {
  const meta = [['Business Unit', `${x.bu.name} (${x.bu.id})`], ['Legal Entity', x.le.name], ['Legal Entity ID', x.le.id], ['Nama badan hukum', `${x.le.legal} (placeholder, menunggu Master Legal Entity)`], ['Payroll Batch ID', x.batch], ['Periode Payroll', x.label], ['Rentang Tanggal Payroll', x.range], ['Status Payroll', x.status + (x.temporary ? ' · LAPORAN SEMENTARA (belum final)' : '')], ['Sumber Data', x.snapshot ? `Snapshot payroll Locked (${x.snapshotAt})` : 'Data batch tersimpan saat export (perubahan yang belum disimpan tidak ikut)'], ['Tanggal & waktu export', at]];
  /* Detail: label digabung A:C (kolom No. sempit), nilai di D; Summary: label A, nilai B */
  const top = (title, wide) => [[[title, XS.title]], [['DATA DEMO / SIMULASI · bukan data payroll aktual · Demo Mode HAWK-Preview', XS.note]], ...meta.map(([k, v]) => wide ? [[k, XS.bold], ['', XS.bold], ['', XS.bold], [v, XS.text]] : [[k, XS.bold], [v, XS.text]])];
  const metaMerges = meta.map((_, i) => `A${i + 3}:C${i + 3}`);
  const T = nv04Table(x), ne = x.comps.earn.length, nd = x.comps.ded.length, ID = 7;
  const det = top(`PAYROLL REPORT – ${x.le.name.toUpperCase()}`, true);
  det.push([[`Cakupan: seluruh ${x.totals.n} karyawan batch (tidak mengikuti search/filter tabel). Hari Aktif / Hari Periode adalah informasi prorata (pengali), bukan pendapatan atau potongan.`, XS.note]], []);
  const band = Array(T.head.length).fill(null); band[0] = ['IDENTITAS KARYAWAN', XS.band]; for (let i = 1; i < ID; i++) band[i] = ['', XS.band];
  band[ID] = ['PENDAPATAN', XS.band]; for (let i = 1; i <= ne; i++) band[ID + i] = ['', XS.band];
  band[ID + ne + 1] = ['POTONGAN', XS.band]; for (let i = 1; i <= nd + 2; i++) band[ID + ne + 1 + i] = ['', XS.band]; band[T.head.length - 1] = ['', XS.band];
  det.push(band);
  const hr0 = det.length + 1; det.push(T.head.map(h => [h, XS.head]));
  const money = (ci) => ci >= ID && ci < T.head.length - 1;
  for (const r of T.body) det.push(r.map((v, ci) => [v, ci === 1 ? XS.text : money(ci) && v !== '' ? XS.money : 0]));
  det.push(T.total.map((v, ci) => [v, money(ci) ? XS.totM : XS.totL]));
  const last = xcol(T.head.length - 1);
  const filter = `A${hr0}:${last}${hr0 + T.body.length}`;
  const widths = [6, 13, 26, 20, 14, 15, 16, ...x.comps.earn.map(() => 16), 17, ...x.comps.ded.map(() => 16), 17, 17, 34];
  const sm = top(`PAYROLL SUMMARY – ${x.le.name.toUpperCase()}`, false); sm.push([]);
  sm.push([['Ringkasan', XS.head], ['Nilai', XS.head]]);
  sm.push([['Total Karyawan'], [x.totals.n]], [['Karyawan Aktif dalam batch'], [x.totals.active]], [['Karyawan Resign dalam batch'], [x.totals.resign]]);
  sm.push([['PENDAPATAN', XS.band], ['', XS.band]]); x.comps.earn.forEach((c, i) => sm.push([[c.name], [x.totals.earnBy[i], XS.money]])); sm.push([['Total Bruto', XS.totL], [x.totals.gross, XS.totM]]);
  sm.push([['POTONGAN', XS.band], ['', XS.band]]); x.comps.ded.forEach((c, i) => sm.push([[c.name], [x.totals.dedBy[i], XS.money]])); sm.push([['Total Potongan', XS.totL], [x.totals.ded, XS.totM]]);
  sm.push([['Take-home Pay', XS.totL], [x.totals.thp, XS.totM]]);
  return xBook([
    { name: 'Payroll Detail', xml: xSheet(det, { widths, freeze: { x: 3, y: hr0 }, filter, merges: metaMerges }), filter },
    { name: 'Payroll Summary', xml: xSheet(sm, { widths: [34, 48] }) }
  ]);
}
/* --- interaksi --- */
const nv04Status = (msg, err = false) => { const s = document.querySelector('#view .status'); if (!s) return; s.textContent = msg; s.classList.toggle('error', err); s.setAttribute('role', err ? 'alert' : 'status'); };
const nv04Dirty = () => [...document.querySelectorAll('[data-nv04-form] input[data-nv04-num]')].some(i => i.value !== i.defaultValue);
async function nv04Clip(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* fallback */ }
  try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return !!ok; } catch (e) { return false; }
}
async function nv04Export(fmt, batch) {
  const { params } = H.parseHash(), Q = nv04Q(params), h = hr();
  const input = { le: params.le, month: Q.m, year: Q.y, batch };
  let x;
  try { x = HR7.nv04ExportData(h, role(), input); } catch (e) { nv04Status(e.message, true); return false; }
  const at = HLX.nowWita();
  try {
    if (fmt === 'copy') { if (!(await nv04Clip(nv04Tsv(x)))) throw new Error('Clipboard tidak dapat diakses oleh browser. Data tidak tersalin; gunakan CSV atau Export Excel.'); }
    else if (fmt === 'csv') HLX.download(x.file('csv'), nv04Csv(x), 'text/csv;charset=utf-8');
    else { if (!window.HLX || !HLX.zip) throw new Error('Pembuat file Excel tidak tersedia.'); HLX.download(x.file('xlsx'), nv04Xlsx(x, at), HLX.XLSX_MIME); }
  } catch (e) { nv04Status(e.message.startsWith('Clipboard') ? e.message : `File gagal dibuat: ${e.message}`, true); return false; }
  /* log aktivitas export (tanpa nominal); tidak me-render ulang sehingga input di layar tidak hilang */
  try { HR.update(H.state, 'nv04-export', { role: role(), by: H.HOOKS.actor ? H.HOOKS.actor() : 'Demo', ...input, format: fmt }); localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(H.state)); } catch (e) { /* log gagal tidak membatalkan file yang sudah dibuat */ }
  window.__nv04LastExport = { fmt, file: fmt === 'copy' ? null : x.file(fmt), batch: x.batch, n: x.totals.n, at };
  nv04Status(fmt === 'copy' ? `Payroll Detail ${x.le.name} (${x.totals.n} karyawan + baris TOTAL) tersalin ke clipboard. Tempel ke Excel atau Google Sheets.` : `File ${x.file(fmt)} dibuat · ${x.totals.n} karyawan · ${x.batch}.`);
  return true;
}
function nv04Warn(fmt, batch) {
  let d = document.querySelector('[data-nv04-dlg="export-warn"]');
  if (!d) { d = document.createElement('dialog'); d.className = 'pk-dialog nv04-dlg'; d.dataset.nv04Dlg = 'export-warn'; d.setAttribute('aria-labelledby', 'nv04-xw-t'); document.getElementById('view').appendChild(d); }
  d.innerHTML = `<h2 id="nv04-xw-t">Ada perubahan yang belum disimpan</h2><p>Export memakai data batch yang tersimpan. Perubahan input komponen yang belum disimpan <b>tidak</b> ikut ter-export.</p><div class="actions"><button type="button" class="btn ghost" data-nv04-close>Batal</button><button type="button" class="btn" data-nv04-export-go="${fmt}" data-batch="${esc(batch)}">Lanjutkan Export</button></div>`;
  d.showModal(); d.querySelector('[data-nv04-export-go]').focus();
}
document.addEventListener('click', (e) => {
  const go = e.target.closest?.('[data-nv04-export-go]'); if (go) { go.closest('dialog').close(); nv04Export(go.dataset.nv04ExportGo, go.dataset.batch); return; }
  const b = e.target.closest?.('[data-nv04-export]'); if (!b || b.disabled) return;
  if (nv04Dirty()) { nv04Warn(b.dataset.nv04Export, b.dataset.batch); return; }
  nv04Export(b.dataset.nv04Export, b.dataset.batch);
});
register('hrd-payroll', only(dashboard, 'agg'), () => 'Dashboard Payroll');
register('hrd-pay-rules', only(rules), (p) => p.id || 'Komponen & Aturan Payroll');
register('hrd-pay-commission', only(commission), () => 'Rekonsiliasi Komisi POS');
register('hrd-pay-process', only(processPage), () => 'Proses Payroll Periode');
register('hrd-pay-slip', only(slips), (p) => p.emp ? 'Slip Gaji' : 'Slip Gaji & Status Pembayaran');
register('hrd-finance', only(finance), () => 'Kasbon & Reimburse');
register('hrd-cash', only((p) => finance({ ...p, tab: p.tab || 'ksb' })), () => 'Kasbon');
register('hrd-reimburse', only((p) => finance({ ...p, tab: p.tab || 'rmb' })), () => 'Reimburse');
register('hrd-reports', only(reports, 'agg'), (p) => p.item || 'Laporan Payroll, Pajak & BPJS');
register('hrd-pay-handoff', only(handoff, 'fin'), () => 'Handoff Finance & Accounting');
register('hrd-budget', only(budget, 'agg'), () => 'Dashboard People Budgeting');
register('hrd-bud-plan', only(plan, 'agg'), () => 'Rencana Anggaran & Alokasi Divisi');
register('hrd-bud-sim', only(sim, 'agg'), (p) => p.id || 'Simulasi Rekrutmen & Outlet Baru');
register('hrd-bud-trend', only(trend, 'agg'), () => 'Tren Bulanan & Kurva S');
/* NV05 Search: tombol X hanya menghapus kata pencarian; Cakupan, Status bayar dan periode tetap */
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-search-clear]'); if (!b || !b.form) return;
  const { id } = H.parseHash(), data = Object.fromEntries(new FormData(b.form));
  H.go(id, { ...data, q: '' }, true);
  document.querySelector('#filters [data-live-search]')?.focus();
});
})();
