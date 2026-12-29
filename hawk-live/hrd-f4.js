/* JAENS ERP · Portal HRD · F4 Rekrutmen sampai Penempatan — DATA DEMO / SIMULASI.
   NV01 Landing Karier (hrd-rec-profile, publik: karier.html) · NV02 Detail Lowongan (hrd-career-job) · NV03 Formulir (hrd-career-apply) ·
   NV04 Permintaan & Lowongan (hrd-rec-manage / hrd-rec-jobs) · NV05 Pipeline (hrd-rec-candidates) · NV06 Detail & AI Screening (hrd-rec-candidates?id=) ·
   NV07 Jadwal Interview · NV08 Interview & Praktik · NV09 Keputusan & Penawaran · NV10 Kontrak & Dokumen · NV11 Onboarding · NV12 Penempatan & Akun. */
(() => {
const H = window.HL;
const { esc, table, card, qs, link } = H;
const hr = () => { const h = HR.ensure(H.state); HR.EXT.ensure?.(h); return h; };
const f4 = () => hr().f4;
const role = () => H.prefs.role;
const def = () => HR.roleDef(role());
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const person = (id) => hr().people.find(p => p.id === id);
const empName = (id) => id ? (person(id)?.name || id) : '—';
const tabs = (route, cur, list, params = {}, key = 'tab') => `<nav class="tabs" aria-label="Bagian">${list.map(([k, l]) => `<a class="tab${k === cur ? ' on' : ''}" href="#${route}${qs({ ...params, [key]: k })}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
const denied = (why) => `<section class="card hr-denied" role="alert"><h2>Akses ditolak</h2><p>${why}</p><div class="actions"><button type="button" class="btn" data-hr-role="hrd">Ganti ke Manager HRD</button><button type="button" class="btn ghost" data-hr-role="hrd-ops">Ganti ke Staf HRD</button></div></section>`;
const register = (id, fn, title, code) => { H.REGISTRY[id] = fn; fn.title = title; if (code) fn.code = code; };
const empty = (title, body, reset = true) => `<section class="card hr-empty"><h2>${title}</h2><p>${body}</p>${reset ? '<button type="button" class="btn" data-action="filter-reset">Reset filter</button>' : ''}</section>`;
const KC = ['g-teal', 'g-violet', 'g-blue', 'g-gold'];
const kpiLinks = (es) => `<section class="grid g4 keep2 kpis">${es.map(([l, v, h, sub], i) => `<a class="kpi ${KC[i % 4]}" href="${h}"><div class="lbl">${l}</div><div class="val">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</a>`).join('')}</section>`;
const REC_ROLES = ['owner', 'hrd', 'hrd-ops', 'hg-lead', 'ops-manager', 'outlet-spv'];
const staff = () => ['owner', 'hrd', 'hrd-ops'].includes(role());
const guard = (fn, roles = REC_ROLES) => (p) => roles.includes(role()) ? fn(p) : denied(`Role demo <b>${esc(def().label)}</b> tidak punya akses Rekrutmen. Tidak ada data kandidat yang dimuat.`);
const STAGE_TONE = (s) => HR4.ENDS.includes(s) ? 'bad' : s === 'Penempatan Aktif' ? 'ready' : ['Klarifikasi', 'Lamaran Masuk'].includes(s) ? 'sandbox' : 'planned';
const SCR_TONE = { Terpenuhi: 'ready', 'Perlu Klarifikasi': 'sandbox', 'Tidak Sesuai': 'bad' };
const vac = (id) => HR4.vacOf(hr(), id);
const cand = (id) => HR4.candOf(hr(), id);
const apps = () => HR4.scopeApps(hr(), role());
const appLink = (a, route = 'hrd-rec-candidates') => `<a href="#${route}${qs({ id: a.id })}">${a.id}</a>`;
const vacLabel = (v) => v ? `${esc(v.title)} · ${esc(HR.locName(v.location))}` : '—';
const flow = (a) => `<ol class="hr-steps hr-flow">${HR4.STAGES.map(s => `<li class="${s === a.stage ? 'on' : HR4.STAGES.indexOf(s) < HR4.STAGES.indexOf(a.stage) ? 'done' : ''}">${s}</li>`).join('')}${HR4.ENDS.includes(a.stage) ? `<li class="on bad">${a.stage}</li>` : ''}</ol>`;
const NAV = [['hrd-rec-candidates', 'Detail'], ['hrd-rec-schedule', 'Jadwal'], ['hrd-rec-interview', 'Interview'], ['hrd-rec-offer', 'Keputusan'], ['hrd-rec-contract', 'Kontrak'], ['hrd-rec-onboard', 'Onboarding'], ['hrd-rec-place', 'Penempatan']];
const appNav = (a, cur) => `<nav class="tabs" aria-label="Tahap lamaran">${NAV.map(([r, l]) => `<a class="tab${r === cur ? ' on' : ''}" href="#${r}${qs({ id: a.id })}">${l}</a>`).join('')}</nav>`;
const head = (a, cur) => { const c = cand(a.cand), v = vac(a.vac); return `<section class="card"><h2>${esc(c.name)} · ${a.id}</h2><p class="small">${esc(c.id)} · ${vacLabel(v)} · ${esc(v.id)} · kanal ${esc(a.channel)} · ${chip(a.stage, STAGE_TONE(a.stage))}</p>${flow(a)}${appNav(a, cur)}</section>`; };

/* ---------- NV01–NV03: pratinjau publik di dalam portal ---------- */
const R = { land: 'hrd-rec-profile', job: 'hrd-career-job', apply: 'hrd-career-apply', href: (r, p) => `#${r}${qs(p)}` };
const publicNote = `<p class="active-filters">Pratinjau halaman publik. Kandidat membuka <a href="karier.html" target="_blank" rel="noopener">karier.html</a> tanpa login internal. Lamaran masuk ke Pipeline yang sama.</p>`;
/* F4-NV01 Profil Karier (NP-HAWK-HRD-F4-NV01-001, Opsi A): kelola profil & lowongan hanya untuk Owner/Manager HRD/Staf HRD (staff() existing).
   Profil = lowongan Draf tanpa Permintaan Tenaga. Aktif = Dipublikasikan; Tidak Aktif = Draf, Internal, Ditutup (status asli tetap).
   Publikasi tetap lewat Permintaan Tenaga + approval existing. Role lain & karier.html: pratinjau publik tidak berubah. */
const ACTIVE = (v) => v.status === 'Dipublikasikan';
const groupOf = (v) => ACTIVE(v) ? 'aktif' : 'nonaktif';
const divOf = (v) => HR.pos(v.position)?.division;
const statusBadge = (v) => `<span class="status-chip ${ACTIVE(v) ? 'ready' : 'pk-off'}" data-pk-badge>${ACTIVE(v) ? 'Aktif' : 'Tidak Aktif'}</span> <small class="muted" data-pk-raw>${esc(v.status || 'Draf')}</small>`;
const pkSel = (name, opts, cur, label) => `<label>${label}<select name="${name}"><option value="">Semua</option>${opts.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const pkConfirm = (label, action, data, v, body) => `<button type="button" role="menuitem" data-pk-confirm="${esc(label)}" data-pk-act="${action}" data-pk-data="${esc(JSON.stringify(data))}" data-pk-body="${esc(body)}">${label}</button>`;
const pkOff = (label, why) => `<button type="button" role="menuitem" disabled aria-disabled="true">${label}</button><small class="muted pk-why">${esc(why)}</small>`;
function pkMenu(v) {
  const r = v.req ? HR4.reqOf(hr(), v.req) : null, name = `${v.id} · ${v.title}`;
  const items = [`<a role="menuitem" href="#hrd-rec-profile${qs({ edit: v.id })}" data-pk-edit>Edit Lowongan</a>`];
  if (ACTIVE(v)) items.push(pkConfirm('Nonaktifkan Lowongan', 'hr:vac-close', { id: v.id }, v, `${name} menjadi Tidak Aktif (Ditutup) dan tidak tampil di halaman karier publik. Record, deskripsi, kualifikasi dan histori kandidat tetap tersimpan.`));
  else if (r && r.status === 'Disetujui') items.push(pkConfirm('Aktifkan Lowongan', 'hr:vac-publish', { req: r.id }, v, `${name} dipublikasikan ke halaman karier (Aktif) berdasarkan ${r.id} yang sudah disetujui.`));
  else if (r && r.status === 'Menunggu Persetujuan') items.push(pkOff('Aktifkan Lowongan', `Menunggu persetujuan ${r.id}`));
  else if (v.status === 'Draf') items.push(`<a role="menuitem" href="#hrd-rec-manage${qs({ profile: v.id, position: v.position, outlet: v.location, count: v.count })}" data-pk-activate>Aktifkan Lowongan</a><small class="muted pk-why">Ajukan Permintaan Tenaga, publikasi setelah disetujui</small>`);
  else items.push(pkOff('Aktifkan Lowongan', 'Tidak ada Permintaan Tenaga yang disetujui'));
  return `<details class="pk-menu"><summary aria-label="Aksi lainnya ${esc(v.id)}" title="Aksi lainnya">⋮</summary><div class="pk-menu-list" role="menu">${items.join('')}</div></details>`;
}
function profileForm(v, o = {}) {
  /* NV04-005 T04: o.req = Permintaan Tenaga Disetujui (data permintaan read-only); o.from = 'manage' menjaga navigasi kembali */
  const rq = o.req || null, fromM = o.from === 'manage';
  const lock = v ? HR4.editLock(hr(), v) : rq ? `dari ${rq.id}` : '', dis = lock ? 'disabled' : '';
  const pre = rq ? { title: HR.pos(rq.position).name, position: rq.position, location: rq.outlet, count: rq.count } : {};
  const after = v ? (fromM ? `hrd-rec-profile?view=${v.id}&from=manage` : 'hrd-rec-profile') : rq ? 'hrd-rec-profile?view={id}&from=manage' : 'hrd-rec-profile';
  const cancel = v && fromM ? `#hrd-rec-profile${qs({ view: v.id, from: 'manage' })}` : rq && fromM ? '#hrd-rec-manage' : '#hrd-rec-profile';
  const posOpts = HR.DIVISIONS.map(d => { const ps = HR.POSITIONS.filter(x => x.division === d.id); return ps.length ? `<optgroup label="${esc(d.name)}">${ps.map(x => `<option value="${x.id}" ${x.id === v?.position ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>` : ''; }).join('');
  const rev = v?.revisions?.length ? '<h3>Riwayat revisi</h3>' + table(['Waktu', 'Oleh', 'Catatan'], v.revisions.slice().reverse().map(r => [r.at, esc(r.by), esc(r.note) + (r.changes ? '<br><small class="muted">' + r.changes.map(c => `${esc(c.field)}: “${esc(String(c.before).slice(0, 60))}” → “${esc(String(c.after).slice(0, 60))}”`).join('<br>') + '</small>' : '')])) : '';
  return card(v ? `Edit Lowongan · ${esc(v.id)}` : 'Tambah Lowongan', `<form class="workflow-form pk-form" data-submit="hr:${v ? 'vac-edit' : 'profile-create'}" data-after="${esc(after)}" data-pk-form="${v ? 'edit' : rq ? 'add-req' : 'add'}">
    ${v ? `<input type="hidden" name="id" value="${esc(v.id)}">` : ''}${rq ? `<input type="hidden" name="req" value="${esc(rq.id)}"><p class="wide active-filters nv045-reqnote" data-nv045-reqnote>Lowongan untuk <b>${esc(rq.id)}</b> (Disetujui). ID Permintaan, Posisi, Unit Bisnis, Outlet/Lokasi dan Jumlah Kebutuhan otomatis dari Manajemen Rekrutmen (read-only). Lengkapi deskripsi dan kualifikasi. Disimpan sebagai Draf, publikasi tetap lewat Manajemen Rekrutmen.</p>
    <label>ID Permintaan<input value="${esc(rq.id)}" readonly data-nv045-ro="req"></label><label>Unit Bisnis<input value="${esc(HR.ENTITIES.find(e => e.id === BU_OF(rq.outlet))?.name || '—')}" readonly data-nv045-ro="bu"></label>` : ''}
    <label>Nama Posisi<input name="title" required minlength="3" value="${esc(v?.title || pre.title || '')}" placeholder="mis. Senior Therapist"></label>
    <label>Divisi · Posisi (master)<select name="position" required ${dis}>${v || rq ? '' : '<option value="">Pilih posisi</option>'}${rq ? posOpts.replace(`value="${rq.position}"`, `value="${rq.position}" selected`) : posOpts}</select></label>
    <label>Outlet / Lokasi<select name="outlet" required ${dis}>${v || rq ? '' : '<option value="">Pilih outlet</option>'}${[...HR.OUTLETS, HR.HQ].map(o => `<option value="${o.id}" ${o.id === (v?.location || pre.location) ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
    <label>Jumlah Kebutuhan<input type="number" name="count" min="1" max="20" step="1" required value="${esc(v?.count || pre.count || 1)}" ${dis}></label>
    <label class="wide">Deskripsi Pekerjaan<textarea name="resp" rows="3" required minlength="10">${esc(v?.resp || '')}</textarea></label>
    <label class="wide">Kualifikasi (opsional, satu baris per poin)<textarea name="qual" rows="3">${esc(v?.qual || '')}</textarea></label>
    <p class="wide small">Status Lowongan: ${statusBadge(v || { status: 'Draf' })}${v ? '' : ' · profil disimpan sebagai Draf. Menjadi Aktif setelah Permintaan Tenaga disetujui dan dipublikasikan.'}</p>
    ${lock ? `<p class="wide muted small" data-pk-lock>Posisi, outlet dan jumlah dikunci (${esc(lock)}).</p>` : ''}
    <p class="wide muted small">Kualifikasi tampil di detail lowongan. Kriteria AI Screening per posisi tidak berubah; hasil screening dan histori kandidat sebelumnya tetap.</p>
    <div class="actions wide"><a class="btn ghost" href="${cancel}" data-pk-cancel>Batal</a><button class="btn" data-nv045-save>Simpan</button></div></form>` + rev);
}
function profileAdmin(p) {
  const all = hr().vacancies, nOn = all.filter(ACTIVE).length;
  const st = ['aktif', 'nonaktif'].includes(p.vstatus) ? p.vstatus : '';
  const list = all.filter(v => (!p.division || divOf(v) === p.division) && (!p.position || v.position === p.position) && (!p.outlet || v.location === p.outlet) && (!st || groupOf(v) === st));
  const ev = p.edit ? vac(p.edit) : null;
  const back = p.from === 'manage' ? `<p class="nv045-back"><a class="btn ghost sm" href="#hrd-rec-manage" data-nv045-back>← Kembali ke Manajemen Rekrutmen</a></p>` : '';
  const panel = back + (p.view ? nv045Detail(p.view, p) : p.add ? (p.req ? addFromReq(p) : profileForm(null)) : p.edit ? (ev ? profileForm(ev, { from: p.from }) : empty('Lowongan tidak ditemukan', `${esc(p.edit)} tidak ada.`, false)) : '');
  const cardOf = (v) => `<article class="card hr-vac pk-card" data-pk-vac="${esc(v.id)}" data-pk-status="${groupOf(v)}"><div class="pk-chips"><span class="status-chip planned">${esc(HR.locName(v.location))}</span> ${statusBadge(v)}</div><h3>${esc(v.title)}</h3><p class="small">${esc(HRCAREER.divName(divOf(v)))} · Shift ${esc(v.shift || '—')} · ${v.count} posisi</p><p class="small muted">${ACTIVE(v) ? `Dibuka ${esc(v.published || '—')}` : v.status === 'Ditutup' ? `Ditutup ${esc(v.closed || '—')}` : v.req ? `Permintaan ${esc(v.req)}` : 'Belum ada Permintaan Tenaga'} · ${esc(v.id)}</p><div class="pk-foot">${ACTIVE(v) ? `<a class="btn sm" href="#hrd-career-job${qs({ id: v.id })}">Lihat & lamar ›</a>` : v.status === 'Ditutup' ? `<a class="btn ghost sm" href="#hrd-career-job${qs({ id: v.id })}">Tautan lama ›</a>` : '<span></span>'}${pkMenu(v)}</div></article>`;
  return `<div class="pk-head"><p class="active-filters">Kelola Profil Karier (internal). Kandidat di <a href="karier.html" target="_blank" rel="noopener">karier.html</a> hanya melihat lowongan Aktif.</p><a class="btn" href="#hrd-rec-profile?add=1" data-pk-add>+ Tambah Lowongan</a></div>${panel}${HRCAREER.hero()}
    <section class="grid g3 pk-summary" aria-label="Ringkasan lowongan"><div class="card pk-sum" data-pk-sum="total"><div class="lbl">Total Lowongan</div><div class="val">${all.length}</div></div><div class="card pk-sum on" data-pk-sum="aktif"><div class="lbl">Aktif</div><div class="val">${nOn}</div></div><div class="card pk-sum off" data-pk-sum="nonaktif"><div class="lbl">Tidak Aktif</div><div class="val">${all.length - nOn}</div></div></section>
    <form id="filters" class="filters" aria-label="Filter lowongan">${pkSel('division', [...new Set(all.map(divOf))].map(d => [d, HRCAREER.divName(d)]), p.division, 'Divisi')}${pkSel('position', [...new Set(all.map(v => v.position))].map(x => [x, HR.pos(x).name]), p.position, 'Posisi')}${pkSel('outlet', [...new Set(all.map(v => v.location))].map(o => [o, HR.locName(o)]), p.outlet, 'Outlet / lokasi')}${pkSel('vstatus', [['aktif', 'Aktif'], ['nonaktif', 'Tidak Aktif']], st, 'Status Lowongan')}<button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>
    ${list.length ? `<div class="grid g3 hr-vacs">${list.map(cardOf).join('')}</div>` : empty('Belum ada lowongan yang cocok', 'Coba ubah filter status, divisi, posisi atau outlet.')}
    <dialog class="pk-dialog" data-pk-dialog aria-labelledby="pk-dlg-t"><h2 id="pk-dlg-t"></h2><p data-pk-dlg-body></p><div class="actions"><button type="button" class="btn ghost" data-pk-dlg-cancel>Batal</button><button type="button" class="btn" data-pk-dlg-ok>Konfirmasi</button></div></dialog>`;
}
/* NP-HAWK-HRD-F4-NV04-005 T03: Detail Lowongan internal di Profil Karier (semua status, data lowongan yang sama; tanpa route/submenu baru) */
function nv045Detail(id, p) {
  const v = vac(id);
  if (!v) return empty('Lowongan tidak ditemukan', `${esc(id)} tidak ada.`, false);
  const r = v.req ? HR4.reqOf(hr(), v.req) : null, loc = r ? r.outlet : v.location;
  const quals = String(v.qual || '').split(/\n+/).map(l => l.trim().replace(/^[-•*]\s*/, '')).filter(Boolean);
  const dl = [['Posisi', esc(v.title)], ['ID Lowongan', esc(v.id)], ['ID Permintaan', r ? esc(r.id) : '<span class="muted">— (lowongan historis, tidak tertaut permintaan)</span>'],
    ['Unit Bisnis', esc(HR.ENTITIES.find(e => e.id === BU_OF(loc))?.name || '—')], ['Outlet/Lokasi', esc(HR.locName(loc))], ['Divisi', esc(HRCAREER.divName(divOf(v)))],
    ['Jumlah Kebutuhan', `${r ? r.count : v.count} Orang`], ['Jadwal Kerja', `Shift ${esc(v.shift || '—')}`], ['Status Lowongan', statusBadge(v)], ['Platform Publikasi', pfBadgesV(v)]];
  return `<section class="card nv045-detail" data-nv045-detail="${esc(v.id)}" aria-labelledby="nv045-t"><div class="nv045-dhead"><h2 id="nv045-t">Detail Lowongan · ${esc(v.title)}</h2><a class="btn" href="#hrd-rec-profile${qs({ edit: v.id, from: p.from })}" data-nv045-edit>✎ Edit Lowongan</a></div>
    <h3>A. Informasi Lowongan</h3><dl class="def compact nv045-info" data-nv045-info>${dl.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join('')}</dl>
    <h3>B. Deskripsi Pekerjaan</h3><p data-nv045-desc>${esc(v.resp || '') || '<span class="muted">Belum diisi.</span>'}</p>
    <h3>C. Kualifikasi</h3>${quals.length ? `<ul data-nv045-qual>${quals.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p class="muted" data-nv045-qual>Belum diisi. Lengkapi lewat Edit Lowongan.</p>'}
    <p class="muted small">Internal HRD. Halaman karier publik tidak menampilkan ID Permintaan maupun Platform Publikasi. Status Aktif tidak berarti sudah diposting ke platform eksternal; platform dikelola lewat Kelola Platform Publikasi di Manajemen Rekrutmen.</p></section>`;
}
/* T02.2: hanya permintaan Disetujui tanpa lowongan; relasi yang sudah ada tidak dibuat ulang */
function addFromReq(p) {
  const r = HR4.reqOf(hr(), p.req);
  if (!r) return empty('Permintaan tidak ditemukan', `${esc(p.req)} tidak ada.`, false);
  if (r.vacancy) { const v = vac(r.vacancy); return v && v.req === r.id ? nv045Detail(v.id, p) : empty('Relasi lowongan perlu konfirmasi', `${esc(r.id)} menunjuk ${esc(r.vacancy)} yang tidak valid. Lowongan tidak dibuat.`, false); }
  if (r.status !== 'Disetujui') return empty('Lowongan belum bisa dibuat', `${esc(r.id)} berstatus ${esc(r.status)}. Lowongan dibuat setelah permintaan Disetujui.`, false);
  return profileForm(null, { req: r, from: p.from });
}
register('hrd-rec-profile', (p) => staff() ? profileAdmin(p) : publicNote + HRCAREER.landing(hr(), p, R), () => staff() ? 'Profil Karier' : 'Landing Karier');
/* menu ⋮ dan dialog konfirmasi (tanpa dialog browser) */
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-pk-confirm]');
  if (c) {
    const d = document.querySelector('[data-pk-dialog]'); if (!d) return;
    c.closest('details')?.removeAttribute('open');
    d.querySelector('h2').textContent = c.dataset.pkConfirm + '?';
    d.querySelector('[data-pk-dlg-body]').textContent = c.dataset.pkBody;
    const okb = d.querySelector('[data-pk-dlg-ok]'), data = JSON.parse(c.dataset.pkData);
    okb.dataset.action = c.dataset.pkAct; okb.dataset.after = location.hash.slice(1) || 'hrd-rec-profile';
    Object.entries(data).forEach(([k, v]) => { okb.dataset[k] = v; });
    d.showModal(); okb.focus(); return;
  }
  if (e.target.closest('[data-pk-dlg-cancel]')) { e.target.closest('dialog').close(); return; }
  document.querySelectorAll('details.pk-menu[open]').forEach(m => { if (!m.contains(e.target)) m.removeAttribute('open'); });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('details.pk-menu[open]').forEach(m => { m.removeAttribute('open'); m.querySelector('summary').focus(); }); });
register('hrd-career-job', (p) => publicNote + HRCAREER.job(hr(), p, R), (p) => p.id ? `Lowongan ${p.id}` : 'Detail Lowongan');
register('hrd-career-apply', (p) => publicNote + HRCAREER.apply(hr(), p, R, { after: 'hrd-career-apply?done={id}' }), () => 'Formulir Lamaran');

/* ---------- NV04 Manajemen Rekrutmen ---------- */
/* ---------- NP-HAWK-HRD-F4-NV04-004 v1.1 · Manajemen Rekrutmen (Demo Mode, usulan P01–P11, menunggu jawaban PIC) ----------
   (menggantikan tampilan NP-NV04-002; model approval & pengajuan tidak berubah)
   - T02 4 summary dari permintaan Disetujui; ikut Periode/BU/Outlet/Platform, bukan search/pagination. % = N/A bila Total 0.
   - P01 Terpenuhi = kandidat Bergabung (HR4.filledOf, per Application ID, maks. kebutuhan). Dibatalkan tidak dihitung.
   - T06 Platform dibaca dari lowongan permintaan (satu sumber: vacancy.platforms, aksi vac-platforms). Historis WEB/WA tetap (P07).
     Belum Dipublikasikan = tanpa lowongan / lowongan Draf-Internal tanpa platform · Data Unavailable = sudah dipublikasikan tanpa catatan platform (P10).
   - T07 menu ⋯: Lihat Detail · Edit (P08 req-edit, hanya Menunggu Persetujuan) · Kelola Platform (P04) · Riwayat · Batalkan (P09 req-cancel).
   - T08 tab Lowongan Pekerjaan disembunyikan; route ?tab=vac tetap. Periode = bulan approval pertama. Prioritas belum ada di data (P03). */
const BU_OF = (loc) => (HR.OUTLETS.find(o => o.id === loc) || (loc === HR.HQ.id ? HR.HQ : {})).entity || '';
const filledOf = (r) => HR4.filledOf(hr(), r);
const periodOf = (r) => (r.approvals[0]?.at || '').slice(0, 7);
const viewStatus = (r) => {
  if (r.status === 'Dibatalkan') return ['Dibatalkan', 'bad'];
  if (r.status !== 'Disetujui') return [r.status, r.status === 'Ditolak' ? 'bad' : 'sandbox'];
  if (filledOf(r) >= r.count) return ['Terpenuhi', 'ready'];
  const v = r.vacancy && vac(r.vacancy);
  return v && v.status === 'Dipublikasikan' ? ['In Progress', 'warn'] : ['Open', 'info'];
};
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const monthName = (ym) => ym ? `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}` : 'Belum disetujui';
const nextStageOf = (r) => r.status !== 'Menunggu Persetujuan' ? '—' : r.approvals.length ? 'Manager HRD' : (HR.pos(r.position).division === 'DIV-OPS' ? 'Operational Manager' : 'Manager divisi');
const canApproveNow = (r) => { const st = nextStageOf(r); return st === 'Manager HRD' ? ['hrd', 'owner'].includes(role()) : st === 'Operational Manager' ? ['ops-manager', 'owner'].includes(role()) : st === 'Manager divisi' ? ['ops-manager', 'owner', 'hrd'].includes(role()) : false; };
const PF_SHORT = { IG: 'IG', FB: 'FB', JS: 'JobStreet', IN: 'Indeed', GL: 'Glints', OTH: 'Lainnya', WEB: 'Website Karier', WA: 'WhatsApp' };
const PF_MAIN = ['IG', 'FB', 'JS', 'IN', 'GL'];
/* NV04-005 T05: satu sumber (lowongan.platforms) dipakai Manajemen Rekrutmen & Detail Lowongan Profil Karier */
const pfInfoV = (v) => {
  const list = (v && v.platforms) || [];
  if (list.length) return { v, list, state: 'set' };
  return { v, list, state: !v || !['Dipublikasikan', 'Ditutup'].includes(v.status) ? 'none' : 'na' };
};
const pfName = (c, v) => c === 'OTH' && v?.platformOther ? `Lainnya: ${v.platformOther}` : HR4.PLATFORM_LABEL[c] || c;
const pfInfo = (r) => pfInfoV(r.vacancy && vac(r.vacancy));
const pfBadges = (r) => pfBadgesV(r.vacancy && vac(r.vacancy));
const pfBadgesV = (vv) => {
  const { v, list, state } = pfInfoV(vv);
  if (state === 'none') return '<span class="nv044-pf none" data-nv044-pf="none">Belum Dipublikasikan</span>';
  if (state === 'na') return '<span class="nv044-pf na" data-nv044-pf="na">Data Unavailable</span>';
  return `<span class="nv044-pfs">${list.map(c => `<span class="nv044-pf p-${c}" data-nv044-pf="${c}" title="${esc(pfName(c, v))}" aria-label="${esc(pfName(c, v))}">${esc(PF_SHORT[c] || c)}</span>`).join('')}</span>`;
};
const pfMatch = (r, f) => { const { list, state } = pfInfo(r); return f === 'none' ? state === 'none' : f === 'OTH' ? list.some(c => !PF_MAIN.includes(c)) : list.includes(f); };
const pct = (filled, total) => total ? Math.round(filled / total * 100) : null;
const bar = (p) => p === null ? '<span class="muted">N/A</span>' : `<span class="nv044-pct"><span class="nv044-bar" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" aria-label="Pemenuhan ${p}%"><span style="width:${p}%"></span></span><b>${p}%</b></span>`;
const canEditReq = (r) => r.status === 'Menunggu Persetujuan' && (staff() || role() === 'ops-manager' || (role() === 'outlet-spv' && r.outlet === 'OUT-UBD'));
/* NP-HAWK-HRD-F4-NV04-005 T01/T02: Detail Lowongan → Profil Karier lewat relasi ID (permintaan.vacancy ↔ lowongan.req), bukan nama posisi.
   Ada lowongan → detail internal (semua status). Belum ada + Disetujui → form Tambah Lowongan terisi dari permintaan (P04). Non-HRD → nonaktif (P07). */
function vacLinkItem(r, v) {
  const lbl = '💼 Detail Lowongan', off = (why) => pkOff(lbl, why).replace('<button', '<button data-nv044-act="vacancy"');
  if (!staff()) return off('Khusus HRD (Profil Karier)');
  if (r.vacancy && (!v || v.req !== r.id)) return off(`Relasi ke ${r.vacancy} tidak valid, perlu konfirmasi`);
  if (v) return `<a role="menuitem" href="#hrd-rec-profile${qs({ view: v.id, from: 'manage' })}" data-nv044-act="vacancy">${lbl}</a>`;
  if (r.status === 'Disetujui') return `<a role="menuitem" href="#hrd-rec-profile${qs({ add: 1, req: r.id, from: 'manage' })}" data-nv044-act="vacancy">${lbl}</a><small class="muted pk-why">Belum ada lowongan · buat di Profil Karier</small>`;
  return off(`Permintaan ${r.status}; lowongan dibuat setelah Disetujui`);
}
function reqMenu(r) {
  const p = H.parseHash().params, items = [], v = r.vacancy && vac(r.vacancy);
  items.push(`<a role="menuitem" href="#hrd-rec-manage${qs({ ...p, req: r.id, rv: '' })}" data-nv044-act="detail">👁 Lihat Detail</a>`);
  items.push(canEditReq(r) ? `<a role="menuitem" href="#hrd-rec-manage${qs({ ...p, req: r.id, rv: 'edit' })}" data-nv044-act="edit">✎ Edit Permintaan</a>` : pkOff('✎ Edit Permintaan', r.status === 'Menunggu Persetujuan' ? 'Bukan wewenang ' + def().label : `Sudah ${r.status}; edit hanya selama Menunggu Persetujuan`).replace('<button', '<button data-nv044-act="edit"'));
  items.push(vacLinkItem(r, v));
  items.push(staff() && v ? `<button type="button" role="menuitem" data-nv044-platform="${esc(r.id)}" data-nv044-act="platform">📣 Kelola Platform Publikasi</button>` : pkOff('📣 Kelola Platform Publikasi', staff() ? 'Publikasikan lowongan terlebih dahulu' : 'Khusus HRD').replace('<button', '<button data-nv044-act="platform"'));
  items.push(`<a role="menuitem" href="#hrd-rec-manage${qs({ ...p, req: r.id, rv: 'hist' })}" data-nv044-act="hist">🕘 Riwayat Permintaan</a>`);
  const canCancel = staff() && (r.status === 'Menunggu Persetujuan' || (r.status === 'Disetujui' && filledOf(r) < r.count));
  items.push(canCancel ? `<button type="button" role="menuitem" class="nv044-danger" data-nv044-cancel="${esc(r.id)}" data-nv044-act="cancel">⊘ Batalkan Permintaan</button>` : pkOff('⊘ Batalkan Permintaan', !staff() ? 'Khusus HRD' : `Status ${viewStatus(r)[0]}`).replace('<button', '<button data-nv044-act="cancel"'));
  const more = [];
  if (r.status === 'Menunggu Persetujuan') more.push(canApproveNow(r) ? `<button type="button" role="menuitem" data-action="hr:req-approve" data-id="${r.id}">Setujui tahap ${esc(nextStageOf(r))}</button>` : `<button type="button" role="menuitem" disabled>Setujui tahap ${esc(nextStageOf(r))}</button><small class="muted pk-why">Bukan wewenang ${esc(def().label)}</small>`);
  if (r.status === 'Disetujui' && staff() && (!v || v.status !== 'Dipublikasikan')) more.push(`<button type="button" role="menuitem" data-action="hr:vac-publish" data-req="${r.id}">Publikasikan lowongan</button>`);
  if (r.status === 'Disetujui' && staff() && !r.vacancy) more.push(`<button type="button" role="menuitem" data-action="hr:vac-publish" data-req="${r.id}" data-mode="Internal">Publikasikan internal</button>`);
  if (v && f4().apps.some(a => a.vac === v.id)) more.push(`<a role="menuitem" href="#hrd-rec-candidates${qs({ vac: v.id })}">Lihat kandidat</a>`);
  if (r.task) more.push(`<a role="menuitem" href="#hrd-task${qs({ id: r.task })}">Lihat Task ${esc(r.task)}</a>`);
  return `<details class="pk-menu nv04-menu"><summary aria-label="Aksi lainnya ${esc(r.id)}" title="Aksi lainnya">⋯</summary><div class="pk-menu-list" role="menu">${items.join('')}${more.length ? '<hr class="nv044-sep">' + more.join('') : ''}</div></details>`;
}
function reqHistory(r) {
  const v = r.vacancy && vac(r.vacancy), ev = [];
  (r.history || []).forEach(x => ev.push([x.at, x.by, x.note]));
  r.approvals.forEach(x => ev.push([x.at, x.by, `Approval ${x.stage}: ${x.decision || 'Disetujui'}${x.reason ? ' · ' + x.reason : ''}`]));
  if (v) (v.revisions || []).forEach(x => ev.push([x.at, x.by, `${v.id}: ${x.note}`]));
  ev.sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  const noCreate = !(r.history || []).some(x => /diajukan/i.test(x.note));
  return (ev.length ? table(['Waktu (WITA)', 'Oleh', 'Catatan'], ev.map(x => [esc(x[0]), esc(x[1]), esc(x[2])])) : '<p class="muted">Belum ada histori.</p>') + (noCreate ? '<p class="muted small" data-nv044-nocreate>Waktu pengajuan tidak tercatat pada data demo lama (tidak dibuat histori fiktif).</p>' : '');
}
function reqPanel(r, params) {
  const v = r.vacancy && vac(r.vacancy), [st, tone] = viewStatus(r), f = filledOf(r), ok = r.status === 'Disetujui' || r.status === 'Dibatalkan';
  const close = `#hrd-rec-manage${qs({ ...params, req: '', rv: '' })}`;
  const head = (t) => `<div class="nv04-dhead"><h2>${t}</h2><a class="btn ghost sm" href="${close}" aria-label="Tutup">✕</a></div><p class="small muted">${esc(r.id)} · ${esc(HR.pos(r.position).name)} · ${esc(HR.locName(r.outlet))} · ${chip(st, tone)}</p>`;
  let body;
  if (params.rv === 'edit' && canEditReq(r)) body = head('Edit Permintaan') + `<form class="workflow-form" data-submit="hr:req-edit" data-after="hrd-rec-manage${qs({ ...params, rv: '', req: '' })}"><input type="hidden" name="id" value="${r.id}">
    <label>Posisi<select name="position"${r.vacancy ? ' disabled' : ''}>${HR.POSITIONS.map(p => `<option value="${p.id}" ${p.id === r.position ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>${r.vacancy ? `<input type="hidden" name="position" value="${r.position}">` : ''}
    <label>Outlet/Lokasi<select name="outlet">${[...HR.OUTLETS, HR.HQ].filter(o => role() !== 'outlet-spv' || o.id === 'OUT-UBD').map(o => `<option value="${o.id}" ${o.id === r.outlet ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
    <label>Kebutuhan (orang)<input type="number" name="count" min="1" max="20" value="${r.count}" required></label><label>Shift<input name="shift" value="${esc(r.shift)}"></label><label>Skill<input name="skills" value="${esc(r.skills || '')}"></label>
    <div class="actions"><a class="btn ghost" href="${close}">Batal</a><button class="btn">Simpan perubahan</button></div></form><p class="muted small">Edit hanya selama Menunggu Persetujuan. Approval yang sudah berjalan tetap tercatat; perubahan masuk Riwayat Permintaan.</p>`;
  else if (params.rv === 'hist') body = head('Riwayat Permintaan') + reqHistory(r);
  else body = head('Detail Permintaan') + `<dl class="def compact" data-nv044-detail><dt>ID Permintaan</dt><dd>${esc(r.id)}</dd><dt>Posisi</dt><dd>${esc(HR.pos(r.position).name)}</dd><dt>Unit Bisnis</dt><dd>${esc(HR.ENTITIES.find(e => e.id === BU_OF(r.outlet))?.name || '—')}</dd><dt>Outlet/Lokasi</dt><dd>${esc(HR.locName(r.outlet))}</dd>
    <dt>Kebutuhan</dt><dd>${r.count}</dd><dt>Terpenuhi</dt><dd>${f}</dd><dt>Gap</dt><dd>${r.count - f}</dd><dt>Persentase Pemenuhan</dt><dd>${bar(pct(f, r.count))}</dd><dt>Platform Publikasi</dt><dd>${pfBadges(r)}</dd><dt>Prioritas</dt><dd>—</dd>
    <dt>Status</dt><dd>${chip(st, tone)} <span class="muted small">status asli: ${esc(r.status)}${!ok ? ' · tahap berikut ' + esc(nextStageOf(r)) : ''}</span>${r.cancel ? `<br><small class="muted">Dibatalkan ${esc(r.cancel.at)} · ${esc(r.cancel.by)} · ${esc(r.cancel.reason)}</small>` : ''}</dd>
    <dt>Lowongan</dt><dd>${v ? `${link('hrd-career-job' + qs({ id: v.id }), v.id)} · ${esc(v.status)}` : '—'}</dd><dt>Sumber</dt><dd>${esc(r.source)}${r.task ? ` · ${link('hrd-task' + qs({ id: r.task }), r.task)}` : ''}</dd><dt>Shift · Skill</dt><dd>${esc(r.shift)} · ${esc(r.skills || '—')}</dd></dl>`;
  return `<div class="nv05-scrim" aria-hidden="true"></div><aside class="card nv05-drawer nv044-drawer" role="dialog" aria-label="${esc(r.id)}" data-nv044-panel="${esc(params.rv || 'detail')}">${body}</aside>`;
}
function reqTab(params, reqsAll, canReq, top, formCard) {
  const per = [10, 25, 50].includes(+params.per) ? +params.per : 10;
  const bu = params.bu || '', period = params.period || '', q = (params.q || '').trim().toLowerCase();
  const plat = [...Object.keys(HR4.PLATFORMS), 'none'].includes(params.platform) ? params.platform : '';
  const locs = [...HR.OUTLETS, HR.HQ].filter(o => !bu || o.entity === bu);
  const outlet = locs.some(o => o.id === params.outlet) ? params.outlet : '';
  const inF = reqsAll.filter(r => (!bu || BU_OF(r.outlet) === bu) && (!outlet || r.outlet === outlet) && (!period || periodOf(r) === period) && (!plat || pfMatch(r, plat)));
  const list = inF.filter(r => !q || r.id.toLowerCase().includes(q) || HR.pos(r.position).name.toLowerCase().includes(q));
  const ok = inF.filter(r => r.status === 'Disetujui'), total = ok.reduce((t, r) => t + r.count, 0), filled = ok.reduce((t, r) => t + filledOf(r), 0), p = pct(filled, total);
  const sum = `<section class="grid g4 pk-summary nv04-summary nv044-summary" aria-label="Ringkasan kebutuhan tenaga kerja">
    <div class="card pk-sum nv04-sum nv044-sum" data-nv04-sum="total"><span class="nv04-ico" aria-hidden="true">👥</span><div><div class="val">${total}</div><div class="lbl">Total Kebutuhan</div></div></div>
    <div class="card pk-sum nv04-sum nv044-sum ok" data-nv04-sum="filled"><span class="nv04-ico" aria-hidden="true">✓</span><div><div class="val">${filled}</div><div class="lbl">Terpenuhi</div></div></div>
    <div class="card pk-sum nv04-sum nv044-sum gold" data-nv04-sum="open"><span class="nv04-ico" aria-hidden="true">⏳</span><div><div class="val">${total - filled}</div><div class="lbl">Belum Terpenuhi</div></div></div>
    <div class="card pk-sum nv04-sum nv044-sum" data-nv04-sum="pct"><span class="nv04-ico" aria-hidden="true">%</span><div><div class="val">${p === null ? 'N/A' : p + '%'}</div><div class="lbl">Persentase Pemenuhan</div></div></div></section>
    <p class="muted small nv04-note">DATA DEMO / SIMULASI · Dari ${ok.length} permintaan Disetujui sesuai filter Periode, Unit Bisnis, Outlet/Lokasi dan Platform (bukan pencarian atau halaman). Terpenuhi = kandidat Bergabung, dihitung per Application ID, maks. sebanyak kebutuhan. Persentase = Terpenuhi ÷ Total Kebutuhan × 100%. Carry-over & extra join belum ditetapkan.</p>`;
  const periods = [...new Set(reqsAll.map(periodOf))].filter(Boolean).sort().reverse();
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  const search = `<form class="nv04-search" data-search="1" role="search"><label class="sr-only" for="nv04-q">Cari</label><input id="nv04-q" name="q" value="${esc(params.q || '')}" placeholder="Cari ID permintaan atau posisi..."><button class="btn ghost">Cari</button></form>`;
  const filters = `<form id="filters" class="filters nv04-filters" aria-label="Filter permintaan tenaga">${params.q ? `<input type="hidden" name="q" value="${esc(params.q)}">` : ''}<input type="hidden" name="per" value="${per}">
    <label>Periode<select name="period">${opt('', 'Semua Periode', period)}${periods.map(x => opt(x, monthName(x), period)).join('')}</select></label>
    <label>Unit Bisnis<select name="bu">${opt('', 'Semua', bu)}${HR.ENTITIES.map(e => opt(e.id, e.name, bu)).join('')}</select></label>
    <label>Outlet/Lokasi<select name="outlet">${opt('', 'Semua', outlet)}${locs.map(o => opt(o.id, o.name, outlet)).join('')}</select></label>
    <label>Platform Publikasi<select name="platform">${opt('', 'Semua', plat)}${Object.keys(HR4.PLATFORMS).map(c => opt(c, PF_SHORT[c], plat)).join('')}${opt('none', 'Belum Dipublikasikan', plat)}</select></label>
    <button type="button" class="btn ghost" data-action="filter-reset">↻ Reset</button></form>`;
  const pages = Math.max(1, Math.ceil(list.length / per)), pg = Math.min(Math.max(1, +params.page || 1), pages);
  const rows = list.slice((pg - 1) * per, pg * per);
  const sel = rows.length ? table(['No.', 'ID Permintaan', 'Posisi', 'Outlet/Lokasi', 'Platform Publikasi', 'Kebutuhan', 'Terpenuhi', 'Gap', '% Pemenuhan', 'Prioritas', 'Status', 'Aksi'], rows.map((r, i) => { const [st, tone] = viewStatus(r), f = filledOf(r), gap = r.count - f; return [(pg - 1) * per + i + 1, `<a href="#hrd-rec-manage${qs({ ...params, req: r.id, rv: '' })}" data-nv04-id="${r.id}">${r.id}</a>`, esc(HR.pos(r.position).name), esc(HR.locName(r.outlet)), pfBadges(r), r.count, f, `<span class="${gap > 0 ? 'nv044-gap' : ''}">${gap}</span>`, bar(pct(f, r.count)), `<span class="muted" title="Prioritas belum ada di data">—</span>`, chip(st, tone), reqMenu(r)]; }), 'nv04-tbl nv044-tbl')
    : `<div class="hr-empty nv04-empty" role="status"><h3>${q ? 'Tidak ada data yang sesuai' : 'Belum ada permintaan tenaga'}</h3><p class="muted">${q ? `Tidak ada ID permintaan atau posisi yang cocok dengan "${esc(params.q)}".` : 'Ubah filter atau ajukan permintaan baru.'}</p></div>`;
  const go = (n) => `#hrd-rec-manage${qs({ ...params, page: n })}`;
  const pager = `<nav class="nv04-pager" aria-label="Halaman tabel"><span>Menampilkan ${list.length ? (pg - 1) * per + 1 : 0}–${(pg - 1) * per + rows.length} dari ${list.length} data</span><label>Baris per halaman <select data-nv04-per>${[10, 25, 50].map(n => `<option ${n === per ? 'selected' : ''}>${n}</option>`).join('')}</select></label><span class="nv04-pages">${pg > 1 ? `<a class="btn ghost sm" href="${go(pg - 1)}" aria-label="Halaman sebelumnya">‹</a>` : '<span class="btn ghost sm" aria-disabled="true">‹</span>'}<span class="btn sm" aria-current="page">${pg}</span>${pg < pages ? `<a class="btn ghost sm" href="${go(pg + 1)}" aria-label="Halaman berikutnya">›</a>` : '<span class="btn ghost sm" aria-disabled="true">›</span>'}</span></nav>`;
  const sr = params.req && reqsAll.find(r => r.id === params.req);
  const addBtn = canReq ? `<button type="button" class="btn nv04-add" data-nv04-add>＋ Permintaan Tenaga</button>` : '';
  const dlg = canReq && !params.profile ? `<dialog class="pk-dialog nv04-dlg" data-nv04-dlg aria-label="Buat permintaan tenaga">${formCard}<div class="actions"><button type="button" class="btn ghost" data-nv04-close>Batal</button></div></dialog>` : '';
  const after = `hrd-rec-manage${qs({ ...params, req: '', rv: '' })}`;
  const pfDlg = staff() ? `<dialog class="pk-dialog nv04-dlg nv044-pfdlg" data-nv044-pfdlg aria-labelledby="nv044-pf-t"><form class="workflow-form" data-submit="hr:vac-platforms" data-after="${esc(after)}"><h2 id="nv044-pf-t">Kelola Platform Publikasi</h2><p class="small" data-nv044-pf-info></p><input type="hidden" name="id" value="">
    <fieldset class="nv043-pf nv044-pfset"><legend>Pilih satu atau beberapa platform</legend>${Object.keys(HR4.PLATFORMS).map(c => `<label class="check"><input type="checkbox" name="pf_${c}" value="1" data-nv044-pfc="${c}"> ${esc(PF_SHORT[c])}${PF_SHORT[c] !== HR4.PLATFORMS[c] ? ` <small class="muted">(${esc(HR4.PLATFORMS[c])})</small>` : ''}</label>`).join('')}</fieldset>
    <label class="nv044-other" data-nv044-other hidden>Nama Platform (Lainnya)<input name="other" maxlength="40" placeholder="mis. Komunitas Spa Bali"></label>
    <p class="muted small" data-nv044-legacy></p><p class="muted small">Pencatatan & monitoring saja (tanpa auto-posting). Sumber data sama dengan lowongan terkait.</p><div class="actions"><button type="button" class="btn ghost" data-nv04-close>Batal</button><button class="btn">Simpan</button></div></form></dialog>` : '';
  const cancelDlg = staff() ? `<dialog class="pk-dialog" data-nv044-canceldlg aria-labelledby="nv044-c-t"><form class="workflow-form" data-submit="hr:req-cancel" data-after="${esc(after)}"><h2 id="nv044-c-t">Batalkan Permintaan?</h2><p data-nv044-cancel-info></p><input type="hidden" name="id" value=""><label>Alasan pembatalan<input name="reason" required minlength="5"></label><p class="muted small">Data dan histori permintaan tetap tersimpan. Lowongan, kandidat dan kontrak tidak dibatalkan otomatis. Permintaan Dibatalkan tidak dihitung di Summary.</p><div class="actions"><button type="button" class="btn ghost" data-nv04-close>Batal</button><button class="btn nv044-btn-danger">Batalkan Permintaan</button></div></form></dialog>` : '';
  const data = `<script type="application/json" data-nv044-data>${JSON.stringify(Object.fromEntries(reqsAll.map(r => { const v = r.vacancy && vac(r.vacancy); return [r.id, { t: `${HR.pos(r.position).name} · ${HR.locName(r.outlet)}`, vac: v ? v.id : '', p: (v && v.platforms) || [], o: (v && v.platformOther) || '' }]; }))).replace(/</g, '\\u003c')}</script>`;
  return `<div class="nv04-top nv044-top">${top}${addBtn}</div>` + (params.profile ? formCard : '') + sum + `<div class="nv04-bar">${search}${filters}</div>` + `<section class="card nv04-list"><h2>Daftar Permintaan Tenaga</h2>${sel}${pager}</section>` + (sr ? reqPanel(sr, params) : '') + dlg + pfDlg + cancelDlg + data;
}
const nv044Data = () => { try { return JSON.parse(document.querySelector('[data-nv044-data]').textContent); } catch (_) { return {}; } };
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-nv04-add]')) { document.querySelector('[data-nv04-dlg]')?.showModal(); return; }
  const pf = e.target.closest('[data-nv044-platform]');
  if (pf) {
    const d = document.querySelector('[data-nv044-pfdlg]'); if (!d) return; pf.closest('details')?.removeAttribute('open');
    const info = nv044Data()[pf.dataset.nv044Platform] || {};
    d.querySelector('[name=id]').value = info.vac || ''; d.querySelector('[data-nv044-pf-info]').innerHTML = `Posisi: <b>${esc(info.t || '')}</b> · Lowongan ${esc(info.vac || '')}`;
    d.querySelectorAll('[data-nv044-pfc]').forEach(c => { c.checked = (info.p || []).includes(c.dataset.nv044Pfc); });
    d.querySelector('[name=other]').value = info.o || ''; d.querySelector('[data-nv044-other]').hidden = !(info.p || []).includes('OTH');
    const leg = (info.p || []).filter(c => HR4.LEGACY_PLATFORMS[c]);
    d.querySelector('[data-nv044-legacy]').textContent = leg.length ? `Data historis tetap tersimpan: ${leg.map(c => HR4.LEGACY_PLATFORMS[c]).join(', ')}.` : '';
    d.showModal(); return;
  }
  const cx = e.target.closest('[data-nv044-cancel]');
  if (cx) {
    const d = document.querySelector('[data-nv044-canceldlg]'); if (!d) return; cx.closest('details')?.removeAttribute('open');
    const info = nv044Data()[cx.dataset.nv044Cancel] || {};
    d.querySelector('[name=id]').value = cx.dataset.nv044Cancel; d.querySelector('[data-nv044-cancel-info]').textContent = `${cx.dataset.nv044Cancel} · ${info.t || ''} akan berstatus Dibatalkan.`;
    d.querySelector('[name=reason]').value = ''; d.showModal(); return;
  }
  if (e.target.closest('[data-nv04-close]')) { e.target.closest('dialog').close(); }
});
document.addEventListener('change', (e) => {
  const o = e.target.closest('[data-nv044-pfc="OTH"]'); if (o) { const f = o.closest('form'), w = f.querySelector('[data-nv044-other]'); w.hidden = !o.checked; f.querySelector('[name=other]').required = o.checked; return; }
  const t = e.target.closest('[data-nv04-per]'); if (!t) return;
  const { params } = H.parseHash(); H.go('hrd-rec-manage', { ...params, per: t.value, page: '' });
});

/* ---------- NP-HAWK-HRD-F4-NV04-003 · tab Lowongan Pekerjaan (konfirmasi PIC 4 Des 2026) ----------
   P01 Aktif = Dipublikasikan · Nonaktif = Draf + Internal · Ditutup = Ditutup (status asli tetap).
   P02 + Lowongan Pekerjaan = daftar Permintaan Tenaga Disetujui tanpa lowongan → vac-publish existing.
   P03/P04 Platform Publikasi = field demo v.platforms (aksi vac-platforms), terpisah dari channels & sumber lamaran.
   P05 Periode = bulan tanggal publikasi; Draf tanpa tanggal hanya di Semua Periode. P06 Summary ikut filter, bukan search/pagination.
   P07 Lihat Lowongan untuk Aktif & Ditutup. P08 Menu ⋯ dari aksi existing + Kelola Platform, sesuai status & RBAC. */
const VGROUP = (v) => v.status === 'Dipublikasikan' ? 'aktif' : v.status === 'Ditutup' ? 'ditutup' : 'nonaktif';
const VLABEL = { aktif: ['Aktif', 'ready'], nonaktif: ['Nonaktif', 'planned'], ditutup: ['Ditutup', 'bad'] };
const vPeriod = (v) => (v.published || '').slice(0, 7);
const platformsOf = (v) => Array.isArray(v.platforms) && v.platforms.length ? v.platforms.map(c => c === 'OTH' && v.platformOther ? `Lainnya (${v.platformOther})` : HR4.PLATFORM_LABEL[c] || c).join(', ') : '';
function vacMenu(v, req) {
  const items = [`<a role="menuitem" href="#hrd-rec-manage${qs({ ...H.parseHash().params, vac: v.id })}" data-nv043-act="detail">Lihat Detail</a>`];
  if (staff()) {
    const lock = HR4.editLock(hr(), v);
    items.push(`<a role="menuitem" href="#hrd-rec-profile${qs({ edit: v.id })}" data-nv043-act="edit">Edit Lowongan</a>${lock ? `<small class="muted pk-why">Posisi, outlet & formasi dikunci: ${esc(lock)}</small>` : ''}`);
    items.push(`<button type="button" role="menuitem" data-nv043-platform="${esc(v.id)}" data-nv043-act="platform">Kelola Platform</button>`);
  }
  items.push(`<a role="menuitem" href="#hrd-rec-candidates${qs({ vac: v.id })}" data-nv043-act="apps">Lihat Pelamar</a>`);
  if (staff() && v.status !== 'Dipublikasikan' && v.status !== 'Ditutup') {
    if (req && req.status === 'Disetujui') items.push(pkConfirm('Publikasikan', 'hr:vac-publish', { req: req.id }, v, `${v.id} · ${v.title} dipublikasikan ke halaman karier (Aktif) berdasarkan ${req.id} yang sudah disetujui.`).replace('<button', '<button data-nv043-act="publish"'));
    else items.push(pkOff('Publikasikan', req ? `Menunggu persetujuan ${req.id}` : 'Belum ada Permintaan Tenaga yang disetujui').replace('<button', '<button data-nv043-act="publish"'));
  }
  if (staff() && v.status === 'Dipublikasikan') items.push(pkConfirm('Tutup Lowongan', 'hr:vac-close', { id: v.id }, v, `${v.id} · ${v.title} ditutup dan tidak menerima lamaran baru. Record, tautan lama dan histori kandidat tetap tersimpan.`).replace('<button', '<button data-nv043-act="close"'));
  return `<details class="pk-menu nv04-menu"><summary aria-label="Aksi lainnya ${esc(v.id)}" title="Aksi lainnya">⋯</summary><div class="pk-menu-list" role="menu">${items.join('')}</div></details>`;
}
function vacDetail(v, params, cnt) {
  const req = v.req && HR4.reqOf(hr(), v.req), [gl, tone] = VLABEL[VGROUP(v)];
  const close = `#hrd-rec-manage${qs({ ...params, vac: '' })}`;
  const rev = (v.revisions || []).slice(-5).reverse().map(r => `<li>${esc(r.at)} · ${esc(r.by)} · ${esc(r.note)}</li>`).join('') || '<li>Belum ada revisi</li>';
  return `<section class="card nv04-detail" data-nv043-detail="${esc(v.id)}" aria-label="Detail ${esc(v.id)}"><div class="nv04-dhead"><h2>${esc(v.id)} · ${esc(v.title)}</h2><a class="btn ghost sm" href="${close}">Tutup</a></div>
    <dl class="def compact"><dt>Outlet/Lokasi</dt><dd>${esc(HR.locName(v.location))}</dd><dt>Formasi</dt><dd>${v.count}</dd><dt>Status</dt><dd>${chip(gl, tone)} <span class="muted small">status asli: ${esc(v.status || 'Draf')}</span></dd>
    <dt>Tanggal publikasi</dt><dd>${esc(v.published || '—')}${v.closed ? ` · ditutup ${esc(v.closed)}` : ''}</dd><dt>Permintaan Tenaga</dt><dd>${req ? `${esc(req.id)} · ${esc(req.status)}` : '—'}</dd>
    <dt>Platform Publikasi</dt><dd>${esc(platformsOf(v)) || '<span class="muted">Belum diisi</span>'}</dd><dt>Tautan berkode (kanal)</dt><dd>${(v.channels || []).map(c => esc(HR4.CHANNELS[c] || c)).join(', ') || '—'}</dd>
    <dt>Versi kriteria</dt><dd>v${v.criteriaVersion || 1}</dd><dt>Lamaran</dt><dd>${cnt}</dd></dl><h3>Riwayat</h3><ul class="nv04-hist">${rev}</ul></section>`;
}
function vacTab(params, vs, top) {
  const per = [10, 25, 50].includes(+params.per) ? +params.per : 10;
  const bu = params.bu || '', period = params.period || '', q = (params.q || '').trim().toLowerCase();
  const vst = ['aktif', 'nonaktif', 'ditutup'].includes(params.vstatus) ? params.vstatus : '';
  const plat = HR4.PLATFORMS[params.platform] || params.platform === 'none' ? params.platform : '';
  const locs = [...HR.OUTLETS, HR.HQ].filter(o => !bu || o.entity === bu);
  const outlet = locs.some(o => o.id === params.outlet) ? params.outlet : '';
  const hasP = (v, c) => c === 'none' ? !(v.platforms || []).length : (v.platforms || []).includes(c);
  const inF = vs.filter(v => (!bu || BU_OF(v.location) === bu) && (!outlet || v.location === outlet) && (!period || vPeriod(v) === period) && (!vst || VGROUP(v) === vst) && (!plat || hasP(v, plat)));
  const list = inF.filter(v => !q || v.id.toLowerCase().includes(q) || String(v.title).toLowerCase().includes(q) || HR.pos(v.position)?.name.toLowerCase().includes(q) || HR.locName(v.location).toLowerCase().includes(q));
  const n = (g) => inF.filter(v => VGROUP(v) === g).length;
  const cnt = (v) => f4().apps.filter(a => a.vac === v.id).length;
  const sum = `<section class="grid g4 keep2 pk-summary nv04-summary" aria-label="Ringkasan lowongan pekerjaan">
    <div class="card pk-sum nv04-sum" data-nv043-sum="total"><span class="nv04-ico" aria-hidden="true">▤</span><div><div class="val">${inF.length}</div><div class="lbl">Total Lowongan</div></div></div>
    <div class="card pk-sum nv04-sum ok" data-nv043-sum="aktif"><span class="nv04-ico" aria-hidden="true">✓</span><div><div class="val">${n('aktif')}</div><div class="lbl">Aktif</div></div></div>
    <div class="card pk-sum nv04-sum" data-nv043-sum="nonaktif"><span class="nv04-ico" aria-hidden="true">−</span><div><div class="val">${n('nonaktif')}</div><div class="lbl">Nonaktif</div></div></div>
    <div class="card pk-sum nv04-sum bad" data-nv043-sum="ditutup"><span class="nv04-ico" aria-hidden="true">×</span><div><div class="val">${n('ditutup')}</div><div class="lbl">Ditutup</div></div></div></section>
    <p class="muted small nv04-note">DATA DEMO / SIMULASI · Dihitung per Vacancy ID (bukan formasi) dari ${inF.length} lowongan sesuai filter, tidak mengikuti pencarian dan halaman aktif. Nonaktif = Draf + Internal.</p>`;
  const periods = [...new Set(vs.map(vPeriod))].filter(Boolean).sort().reverse();
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  const search = `<form class="nv04-search" data-search="1" role="search"><label class="sr-only" for="nv043-q">Cari</label><input id="nv043-q" name="q" value="${esc(params.q || '')}" placeholder="Cari ID lowongan, posisi, atau outlet..."><button class="btn ghost">Cari</button></form>`;
  const filters = `<form id="filters" class="filters nv04-filters" aria-label="Filter lowongan pekerjaan"><input type="hidden" name="tab" value="vac">${params.q ? `<input type="hidden" name="q" value="${esc(params.q)}">` : ''}<input type="hidden" name="per" value="${per}">
    <label>Periode<select name="period">${opt('', 'Semua Periode', period)}${periods.map(p => opt(p, monthName(p), period)).join('')}</select></label>
    <label>Unit Bisnis<select name="bu">${opt('', 'Semua', bu)}${HR.ENTITIES.map(e => opt(e.id, e.name, bu)).join('')}</select></label>
    <label>Outlet/Lokasi<select name="outlet">${opt('', 'Semua', outlet)}${locs.map(o => opt(o.id, o.name, outlet)).join('')}</select></label>
    <label>Status Lowongan<select name="vstatus">${opt('', 'Semua', vst)}${opt('aktif', 'Aktif', vst)}${opt('nonaktif', 'Nonaktif', vst)}${opt('ditutup', 'Ditutup', vst)}</select></label>
    <label>Platform Publikasi<select name="platform">${opt('', 'Semua', plat)}${Object.entries(HR4.PLATFORMS).map(([c, l]) => opt(c, l, plat)).join('')}${opt('none', 'Belum diisi', plat)}</select></label>
    <a class="btn ghost" href="#hrd-rec-manage?tab=vac" data-nv043-reset>↻ Reset</a></form>`;
  const pages = Math.max(1, Math.ceil(list.length / per)), pg = Math.min(Math.max(1, +params.page || 1), pages);
  const rows = list.slice((pg - 1) * per, pg * per);
  const tautan = (v) => VGROUP(v) === 'nonaktif' ? '<span class="muted small">Belum dipublikasikan</span>' : `<a href="#hrd-career-job${qs({ id: v.id })}" data-nv043-link="${esc(v.id)}">Lihat Lowongan</a>${VGROUP(v) === 'ditutup' ? '<br><small class="muted">Tidak menerima lamaran</small>' : ''}`;
  const reqOfV = (v) => v.req ? HR4.reqOf(hr(), v.req) : f4().reqs.find(r => r.vacancy === v.id);
  const tbl = rows.length ? table(['No.', 'Vacancy ID', 'Posisi', 'Outlet/Lokasi', 'Formasi', 'Platform Publikasi', 'Tautan (Profil Karier)', 'Status', 'Lamaran', 'Aksi'], rows.map((v, i) => { const [gl, tone] = VLABEL[VGROUP(v)]; return [(pg - 1) * per + i + 1, `<a href="#hrd-rec-manage${qs({ ...params, vac: v.id })}" data-nv043-id="${v.id}">${v.id}</a>`, esc(v.title), esc(HR.locName(v.location)), v.count, platformsOf(v) ? `<span data-nv043-pf>${esc(platformsOf(v))}</span>` : '<span class="muted small" data-nv043-pf>Belum diisi</span>', tautan(v), `${chip(gl, tone)}<br><small class="muted">${esc(v.status || 'Draf')}</small>`, `<a href="#hrd-rec-candidates${qs({ vac: v.id })}">${cnt(v)}</a>`, vacMenu(v, reqOfV(v))]; }), 'nv04-tbl nv043-tbl')
    : `<div class="hr-empty nv04-empty" role="status"><h3>${q ? 'Tidak ada data yang sesuai' : 'Belum ada lowongan'}</h3><p class="muted">${q ? `Tidak ada ID lowongan, posisi atau outlet yang cocok dengan "${esc(params.q)}".` : 'Ubah filter atau buat lowongan dari Permintaan Tenaga yang disetujui.'}</p></div>`;
  const go = (k) => `#hrd-rec-manage${qs({ ...params, page: k })}`;
  const pager = `<nav class="nv04-pager" aria-label="Halaman tabel"><span>Menampilkan ${list.length ? (pg - 1) * per + 1 : 0}–${(pg - 1) * per + rows.length} dari ${list.length} data</span><label>Baris per halaman <select data-nv04-per>${[10, 25, 50].map(k => `<option ${k === per ? 'selected' : ''}>${k}</option>`).join('')}</select></label><span class="nv04-pages">${pg > 1 ? `<a class="btn ghost sm" href="${go(pg - 1)}" aria-label="Halaman sebelumnya">‹</a>` : '<span class="btn ghost sm" aria-disabled="true">‹</span>'}<span class="btn sm" aria-current="page">${pg}</span>${pg < pages ? `<a class="btn ghost sm" href="${go(pg + 1)}" aria-label="Halaman berikutnya">›</a>` : '<span class="btn ghost sm" aria-disabled="true">›</span>'}</span></nav>`;
  const sv = params.vac && vs.find(v => v.id === params.vac);
  /* + Lowongan Pekerjaan: Permintaan Tenaga Disetujui tanpa lowongan (P02), publikasi lewat vac-publish existing */
  const pend = f4().reqs.filter(r => r.status === 'Disetujui' && !(r.vacancy && vac(r.vacancy)));
  const addBtn = staff() ? `<button type="button" class="btn nv04-add" data-nv043-add>＋ Lowongan Pekerjaan</button>` : '';
  const addDlg = staff() ? `<dialog class="pk-dialog nv04-dlg" data-nv043-dlg aria-labelledby="nv043-dlg-t"><h2 id="nv043-dlg-t">Buat Lowongan Pekerjaan</h2><p class="muted small">Lowongan dibuat dari Permintaan Tenaga yang sudah disetujui (alur existing). DATA DEMO / SIMULASI.</p>
    ${pend.length ? table(['ID Permintaan', 'Posisi', 'Outlet/Lokasi', 'Formasi', 'Aksi'], pend.map(r => [esc(r.id), esc(HR.pos(r.position).name), esc(HR.locName(r.outlet)), r.count, `<button type="button" class="btn sm" data-action="hr:vac-publish" data-req="${r.id}" data-after="hrd-rec-manage?tab=vac">Publikasikan</button> <button type="button" class="btn ghost sm" data-action="hr:vac-publish" data-req="${r.id}" data-mode="Internal" data-after="hrd-rec-manage?tab=vac">Internal</button>`]))
      : '<div class="hr-empty nv04-empty" role="status" data-nv043-none><h3>Belum ada Permintaan Tenaga yang disetujui tanpa lowongan</h3><p class="muted">Ajukan dan setujui permintaan di tab Permintaan Tenaga terlebih dahulu.</p></div>'}
    <div class="actions"><a class="btn ghost" href="#hrd-rec-manage">Ke tab Permintaan Tenaga</a><button type="button" class="btn ghost" data-nv043-close>Batal</button></div></dialog>` : '';
  const pfDlg = staff() ? `<dialog class="pk-dialog nv04-dlg" data-nv043-pfdlg aria-labelledby="nv043-pf-t"><form class="workflow-form" data-submit="hr:vac-platforms"><h2 id="nv043-pf-t">Kelola Platform Publikasi</h2><p class="muted small" data-nv043-pf-vac></p><input type="hidden" name="id" value=""><input type="hidden" name="platforms" value="">
    <fieldset class="nv043-pf"><legend>Platform (boleh lebih dari satu)</legend>${Object.entries(HR4.PLATFORMS).map(([c, l]) => `<label class="check"><input type="checkbox" value="${c}" data-nv043-pfc> ${esc(l)}</label>`).join('')}</fieldset>
    <p class="muted small">Dicatat manual (Demo Mode). Tidak mengubah tautan berkode kanal dan sumber lamaran kandidat.</p><div class="actions"><button type="button" class="btn ghost" data-nv043-close>Batal</button><button class="btn">Simpan</button></div></form></dialog>` : '';
  const conf = `<dialog class="pk-dialog" data-pk-dialog aria-labelledby="pk-dlg-t"><h2 id="pk-dlg-t"></h2><p data-pk-dlg-body></p><div class="actions"><button type="button" class="btn ghost" data-pk-dlg-cancel>Batal</button><button type="button" class="btn" data-pk-dlg-ok>Konfirmasi</button></div></dialog>`;
  const data = `<script type="application/json" data-nv043-data>${JSON.stringify(Object.fromEntries(vs.map(v => [v.id, { t: `${v.id} · ${v.title}`, p: v.platforms || [] }]))).replace(/</g, '\\u003c')}</script>`;
  return `<div class="nv04-top">${top}${addBtn}</div>` + sum + `<div class="nv04-bar">${search}${filters}</div>` + (sv ? vacDetail(sv, params, cnt(sv)) : '') + `<section class="card nv04-list"><h2>Daftar Lowongan Pekerjaan</h2>${tbl}${pager}</section>` + addDlg + pfDlg + conf + data;
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-nv043-add]')) { document.querySelector('[data-nv043-dlg]')?.showModal(); return; }
  const pf = e.target.closest('[data-nv043-platform]');
  if (pf) {
    const d = document.querySelector('[data-nv043-pfdlg]'); if (!d) return;
    pf.closest('details')?.removeAttribute('open');
    let info = {}; try { info = JSON.parse(document.querySelector('[data-nv043-data]').textContent)[pf.dataset.nv043Platform] || {}; } catch (_) { /* data demo */ }
    d.querySelector('[name=id]').value = pf.dataset.nv043Platform; d.querySelector('[data-nv043-pf-vac]').textContent = info.t || pf.dataset.nv043Platform;
    d.querySelectorAll('[data-nv043-pfc]').forEach(c => { c.checked = (info.p || []).includes(c.value); });
    d.querySelector('[name=platforms]').value = (info.p || []).join(',');
    d.showModal(); return;
  }
  if (e.target.closest('[data-nv043-close]')) { e.target.closest('dialog').close(); }
});
document.addEventListener('change', (e) => {
  const c = e.target.closest('[data-nv043-pfc]'); if (!c) return;
  const f = c.closest('form'); f.querySelector('[name=platforms]').value = [...f.querySelectorAll('[data-nv043-pfc]:checked')].map(x => x.value).join(',');
});

function manage(params) {
  const tab = params.tab === 'vac' ? 'vac' : 'req';
  const h = hr(), reqs = f4().reqs.filter(r => staff() || role() === 'ops-manager' ? true : role() === 'outlet-spv' ? r.outlet === 'OUT-UBD' : true);
  const canReq = ['owner', 'hrd', 'hrd-ops', 'ops-manager', 'outlet-spv'].includes(role());
  /* NP-NV04-004 T08: tab Lowongan Pekerjaan disembunyikan (hide, bukan delete). Route ?tab=vac tetap aktif untuk tautan lama. */
  const top = tab === 'vac' ? tabs('hrd-rec-manage', tab, [['req', 'Permintaan Tenaga'], ['vac', 'Lowongan Pekerjaan']]) + '<p class="muted small" data-nv044-hidden-tab>Tab Lowongan Pekerjaan disembunyikan dari Manajemen Rekrutmen. Kelola lowongan lewat Profil Karier atau menu ⋯ Permintaan Tenaga.</p>' : '';
  if (tab === 'req') {
    const formCard = canReq ? card('Buat permintaan tenaga', `<form class="workflow-form" data-submit="hr:req-create"${params.profile ? ' data-after="hrd-rec-manage"' : ''}>${params.profile ? `<input type="hidden" name="profile" value="${esc(params.profile)}"><p class="active-filters" data-pk-req-note>Permintaan untuk mengaktifkan profil <b>${esc(params.profile)}</b> (Profil Karier). Posisi mengikuti profil; lowongan dipublikasikan setelah approval.</p>` : ''}<label>Posisi<select name="position">${HR.POSITIONS.map(p => `<option value="${p.id}" ${p.id === (params.position || 'POS-THR') ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><label>Outlet / lokasi<select name="outlet">${[...HR.OUTLETS, HR.HQ].map(o => `<option value="${o.id}" ${o.id === (params.outlet || 'OUT-UBD') ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label><label>Formasi<input type="number" name="count" min="1" max="20" value="${esc(params.count || 2)}"></label><label>Shift<select name="shift"><option>Pagi/Sore</option><option>Pagi</option><option>Sore</option><option>Kantor</option></select></label><label>Skill<input name="skills" placeholder="mis. hot stone"></label><label>Sumber kebutuhan<input name="source" value="${esc(params.source || 'Manual (F4)')}"></label><input type="hidden" name="task" value="${esc(params.task || '')}"><button class="btn">Ajukan</button></form><p class="muted small">Persetujuan: Operational Manager / Manager divisi → Manager HRD. Kebutuhan dari Manpower (F5) membawa sumber dan Task ID.</p>`) : '';
    return reqTab(params, reqs, canReq, top, formCard);
  }
  const vs = h.vacancies.filter(v => staff() || /^OUT-/.test(v.location) && (role() !== 'outlet-spv' || v.location === 'OUT-UBD'));
  return vacTab(params, vs, top);
}

/* ---------- NV05 Manajemen Kandidat (NP-HAWK-HRD-F4-NV05-001, Demo Mode) ----------
   T01 judul · T02 5 summary kumulatif (HR4.summary, ikut filter Periode/Lowongan/Outlet, bukan search/status/pagination) ·
   T03 + Rekap Lamaran Masuk (panel kanan, intake-save) · T04 + Tambah Kandidat (cand-add → iv-schedule existing) ·
   T05 search + filter · T06 Daftar Kandidat (hanya yang sudah diundang; pelamar lain tetap tersimpan, buka lewat Status "Belum Diundang") ·
   T07 menu ⋯ · T08 pagination. Aturan memakai usulan K01–K15 (menunggu konfirmasi PIC Harja). AI Screening tetap di detail (NV06). */
const NV05_TONE = { Diundang: 'planned', 'Tidak Hadir': 'sandbox', Diinterview: 'planned', Ditolak: 'bad', Diterima: 'ready', 'Menunggu Bergabung': 'sandbox', 'Mengundurkan Diri': 'bad', Bergabung: 'ready', 'Belum Diundang': '' };
const NV05_SUM = [
  ['masuk', 'Lamaran Masuk', '📥', 'Rekap manual lamaran dari platform eksternal + lamaran otomatis dari Profil Karier (formulir karier). Kandidat input manual tidak dihitung ulang karena sudah termasuk rekap.'],
  ['diundang', 'Diundang', '✉', 'Kandidat yang pernah diundang interview (punya jadwal interview), termasuk yang kemudian tidak hadir, ditolak, atau sudah melanjutkan ke tahap berikutnya.'],
  ['diinterview', 'Diinterview', '🗣', 'Kandidat yang sudah mengikuti interview & uji praktik (rubric penilaian terisi).'],
  ['diterima', 'Diterima', '✓', 'Kandidat yang pernah mendapat keputusan Diterima dari Manager HRD.'],
  ['bergabung', 'Bergabung', '★', 'Kandidat yang sudah dikonfirmasi mulai bekerja (Penempatan Aktif).']
];
const nv05Status = (a) => HR4.candStatus(a) || 'Belum Diundang';
const srcName = (c) => HR4.SOURCES[c] || c || '—';
const NV05_ROUTE = 'hrd-rec-candidates';
const nv05Href = (params, extra) => `#${NV05_ROUTE}${qs({ ...params, ...extra })}`;
/* NP-HAWK-HRD-F4-NV05-004 T08: aksi dinamis per Status Kandidat. Semua aksi memakai proses existing (tanpa bypass rubric, keputusan, kontrak, onboarding, penempatan). */
const nv054Mgr = () => ['owner', 'hrd'].includes(role());
const nv054Resched = (a) => staff() && a.interview && nv08Open(a) && ['Diundang', 'Tidak Hadir'].includes(HR4.candStatus(a));
const nv054Slot = (slot) => slot ? `${fmtSlot(slot)} WITA` : '—';
/* NP-HAWK-HRD-F4-NV05-005 T01: menu Aksi tetap 6 pilihan; yang tidak berlaku tampil disabled dengan alasan.
   Perubahan status digabung ke Update Status Kandidat (aksi cand-status → aksi existing). Kontrak & Onboarding tidak lagi di menu (T05):
   tetap lewat Detail Kandidat (tab Kontrak/Onboarding), sidebar Onboarding, dan tautan pada alasan di pop-up. */
const NV055_END = ['Bergabung', 'Ditolak', 'Mengundurkan Diri'];
function nv05Menu(a, params) {
  const st = HR4.candStatus(a), items = [], mi = (ico, label, href, act) => `<a role="menuitem" href="${href}" data-nv05-act="${act}"><span aria-hidden="true">${ico}</span> ${label}</a>`;
  const off = (ico, label, why, act) => pkOff(`<span aria-hidden="true">${ico}</span> ${label}`, why).replace('<button ', `<button data-nv05-act="${act}" `);
  items.push(mi('👁', 'Lihat Detail Kandidat', `#${NV05_ROUTE}${qs({ id: a.id })}`, 'detail'));
  items.push(HR4.canSeeDocs(role()) ? mi('📄', 'Lihat CV', nv05Href(params, { app: a.id, view: 'cv' }), 'cv') : off('📄', 'Lihat CV', 'Dokumen personal khusus HRD', 'cv'));
  items.push(!staff() ? off('✏️', 'Edit Kandidat', 'Khusus HRD', 'edit') : NV055_END.includes(st) ? off('✏️', 'Edit Kandidat', `Status akhir (${st})`, 'edit') : mi('✏️', 'Edit Kandidat', nv05Href(params, { app: a.id, view: 'edit' }), 'edit'));
  items.push(nv054Resched(a) ? mi('🗓', 'Reschedule Interview', nv05Href(params, { app: a.id, view: 'resched' }), 'resched')
    : off('🗓', 'Reschedule Interview', !staff() ? 'Khusus HRD' : !st ? 'Belum diundang. Jadwalkan dari Detail Kandidat (tab Jadwal).' : 'Hanya untuk status Diundang atau Tidak Hadir', 'resched'));
  items.push(!staff() ? off('🔄', 'Update Status Kandidat', 'Khusus HRD', 'status') : !st ? off('🔄', 'Update Status Kandidat', 'Belum diundang interview', 'status') : NV055_END.includes(st) ? off('🔄', 'Update Status Kandidat', `Status akhir (${st})`, 'status') : mi('🔄', 'Update Status Kandidat', nv05Href(params, { app: a.id, view: 'status' }), 'status'));
  items.push(mi('🕘', 'Lihat Riwayat Kandidat', nv05Href(params, { app: a.id, view: 'hist' }), 'hist'));
  return `<details class="pk-menu nv04-menu nv054-menu"><summary aria-label="Aksi lainnya ${esc(a.id)}" title="Aksi lainnya">⋯</summary><div class="pk-menu-list" role="menu">${items.join('')}</div></details>`;
}
/* T02/T03 pop-up Update Status Kandidat: alasan disabled menautkan ke proses yang harus diselesaikan (akses alternatif T05/T06) */
const NV055_LINK = { 'Isi Penilaian Interview & Uji Praktik terlebih dahulu.': ['hrd-rec-interview', 'Buka Penilaian'], 'Kirim Penawaran Kerja terlebih dahulu.': ['hrd-rec-offer', 'Buka Penawaran Kerja'], 'Keputusan oleh Manager HRD.': ['hrd-rec-offer', 'Lihat Keputusan & Penawaran'], 'Kontrak belum ditandatangani (dokumen wajib terverifikasi).': ['hrd-rec-contract', 'Buka Kontrak & Dokumen'], 'Buat paket Onboarding terlebih dahulu.': ['hrd-rec-onboard', 'Buka Onboarding'], 'Gunakan Reschedule Interview untuk menjadwalkan ulang.': ['resched', 'Reschedule Interview'], 'Jadwalkan ulang interview terlebih dahulu.': ['resched', 'Reschedule Interview'] };
function nv055Status(a, params, close) {
  const c = cand(a.cand), cur = HR4.candStatus(a), opts = HR4.statusOptions(a, role());
  const why = (o) => { const l = NV055_LINK[o.why]; if (!l) return esc(o.why); const href = l[0] === 'resched' ? nv05Href(params, { app: a.id, view: 'resched' }) : `#${l[0]}${qs({ id: a.id })}`; return `${esc(o.why)} <a href="${href}" data-nv055-link="${l[0]}">${l[1]}</a>`; };
  const curTxt = cur + (a.interview && ['Diundang', 'Tidak Hadir'].includes(cur) ? ` · interview ${nv054Slot(a.interview.slot)}` : a.rubric && cur === 'Diinterview' ? ` · rubric ${String(a.rubric.avg).replace('.', ',')}` : a.offer?.start && cur === 'Menunggu Bergabung' ? ` · mulai ${a.offer.start}` : '');
  const minJ = a.offer?.start || HR.TODAY;
  return `<div class="nv05-scrim" aria-hidden="true"></div><section class="card nv054-dlg nv055-dlg" role="dialog" aria-modal="true" aria-labelledby="nv055-t" data-nv055-status="${esc(a.id)}"><div class="nv04-dhead"><h2 id="nv055-t">Update Status Kandidat</h2><a class="btn ghost sm" href="${close}" aria-label="Tutup">✕</a></div>
    <form class="workflow-form pk-form nv054-form" data-submit="hr:cand-status" data-after="${NV05_ROUTE}${qs({ ...params, app: '', view: '' })}"><input type="hidden" name="id" value="${a.id}">
    <label>Nama Kandidat<input value="${esc(c.name)}" readonly></label><label>Application ID<input value="${esc(a.id)}" readonly></label><label class="wide">Status Saat Ini<input value="${esc(curTxt)}" readonly data-nv055-cur></label>
    <fieldset class="wide nv055-opts"><legend>Status Kandidat <span class="nv055-req" aria-hidden="true">*</span></legend><div class="nv055-grid">${opts.map(o => `<label class="nv055-opt${o.ok ? '' : ' off'}" data-nv055-opt="${esc(o.s)}"><input type="radio" name="status" value="${esc(o.s)}" required ${o.ok ? '' : 'disabled'}><span><b>${esc(o.s)}</b>${o.why ? `<small>${why(o)}</small>` : ''}</span></label>`).join('')}</div></fieldset>
    <label class="wide" data-nv055-join hidden><span>Tanggal Aktual Bergabung <b class="nv055-req" aria-hidden="true">*</b></span><input type="date" name="joined" min="${esc(minJ)}" max="${esc(HR.TODAY)}" value=""></label>
    <label class="wide">Catatan<textarea name="note" rows="2" maxlength="500" placeholder="Catatan perubahan status (wajib min. 5 karakter untuk Diterima/Ditolak)" data-nv055-note></textarea></label>
    <p class="muted small wide">Pilihan mengikuti tahapan & hak akses existing. Status yang belum memenuhi syarat tidak bisa dipilih. Bergabung tetap memerlukan kontrak ditandatangani, onboarding dan persetujuan Manager HRD.</p>
    <div class="actions"><a class="btn ghost" href="${close}" data-nv055-cancel>Batal</a><button class="btn">Simpan</button></div></form></section>`;
}
/* T12 Riwayat Kandidat: satu tabel gabungan (tahap + jadwal interview), jadwal sebelumnya/baru per reschedule */
function nv054Hist(a) {
  const rows = a.history.map((x, i) => ({ at: x.at, by: x.by, act: x.kind === 'status' ? 'Update Status Kandidat' : x.kind === 'reschedule' ? 'Reschedule Interview' : x.from === x.to ? 'Pembaruan data' : 'Perubahan tahap', st: x.kind === 'status' ? `${x.prevStatus} → ${x.newStatus}` : x.kind === 'reschedule' || x.from === x.to ? '—' : `${x.from || '—'} → ${x.to}`, prev: x.prevSlot, next: x.newSlot, join: x.joinedAt, note: x.kind === 'status' ? (x.note || '—') : x.reason, o: i }));
  (a.interview?.history || []).forEach((x, i) => {
    if (x.from) return; /* reschedule baru sudah tercatat di riwayat tahap */
    const m = /^Dijadwalkan ulang dari (.+)$/.exec(x.note || '');
    rows.push({ at: x.at, by: x.by, act: m ? 'Reschedule Interview' : /^Dijadwalkan$/.test(x.note) ? 'Undangan Interview' : 'Interview', st: '—', prev: m ? m[1] : null, next: m || /^Dijadwalkan$/.test(x.note) ? x.slot : null, note: x.note, o: 1000 + i });
  });
  rows.sort((x, y) => String(y.at).localeCompare(String(x.at)) || y.o - x.o);
  return table(['Waktu (WITA)', 'Oleh', 'Aktivitas', 'Status / Tahap', 'Jadwal Sebelumnya', 'Jadwal Baru', 'Tgl Aktual Bergabung', 'Catatan'], rows.map(r => [esc(r.at), esc(r.by), esc(r.act), esc(r.st), r.prev ? esc(nv054Slot(r.prev)) : '—', r.next ? esc(nv054Slot(r.next)) : '—', r.join ? esc(r.join) : '—', esc(r.note || '—')]), 'nv054-hist');
}
const nv054PfSelect = (cur, other) => `<label>Platform<select name="ch" required data-nv054-ch><option value="">Pilih platform</option>${HR4.MANUAL_PLATFORMS.map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(HR4.CAND_PLATFORMS[k])}</option>`).join('')}</select></label><label data-nv054-other ${cur === 'OTH' ? '' : 'hidden'}>Nama platform lainnya<input name="platformOther" value="${esc(other || '')}" maxlength="60" placeholder="mis. Komunitas Spa Bali"></label>`;
const nv054When = (date, time) => `<label>Tanggal interview (WITA)<input type="date" name="date" required min="${HR4.addDays(HR.TODAY, 1)}" value="${esc(date || '')}"></label><label>Jam interview (WITA)<input type="time" name="time" required step="900" value="${esc(time || '')}"></label>`;
function nv05Panel(a, params) {
  const close = nv05Href(params, { app: '', view: '' }), c = cand(a.cand), v = vac(a.vac);
  const headP = (t) => `<div class="nv04-dhead"><h2>${t}</h2><a class="btn ghost sm" href="${close}">Tutup</a></div><p class="small muted">${esc(a.id)} · ${esc(c.name)} · ${vacLabel(v)} · ${chip(nv05Status(a), NV05_TONE[nv05Status(a)])}</p>`;
  let body;
  if (params.view === 'edit' && staff()) body = headP('Edit Data Kandidat') + `<form class="workflow-form" data-submit="hr:cand-edit" data-after="${NV05_ROUTE}${qs({ ...params, app: '', view: '' })}"><input type="hidden" name="id" value="${a.id}"><label>Nama kandidat<input name="name" value="${esc(c.name)}" required minlength="3"></label><label>Email<input type="email" name="email" value="${esc(c.email || '')}"></label><label>No. HP<input name="phone" value="${esc(c.phone || '')}"></label>${a.manual ? nv054PfSelect(HR4.CAND_PLATFORMS[a.channel] ? a.channel : '', a.platformOther) : `<label>Platform<input value="${esc(HR4.platformLabel(a))}" readonly data-nv054-pf-ro></label>`}<div class="actions"><a class="btn ghost" href="${close}">Batal</a><button class="btn">Simpan perubahan</button></div></form><p class="muted small">Perubahan tercatat di Riwayat Rekrutmen dan Audit. Tahap, keputusan dan data screening tidak berubah.</p>`;
  else if (params.view === 'cv' && HR4.canSeeDocs(role())) body = headP('CV & Dokumen') + (a.docs.length ? table(['Dokumen', 'File'], a.docs.map(d => [esc(d.kind), esc(d.name)])) : '<p class="muted">Belum ada CV. Kandidat input manual dapat melengkapi CV saat interview.</p>') + `<p class="small">${link(NV05_ROUTE + qs({ id: a.id }), 'Buka detail kandidat & AI Screening')}</p>`;
  else if (params.view === 'hist') body = headP('Riwayat Kandidat') + nv054Hist(a);
  else if (params.view === 'status' && staff() && HR4.candStatus(a) && !NV055_END.includes(HR4.candStatus(a))) return nv055Status(a, params, close);
  else if (params.view === 'resched' && nv054Resched(a)) {
    const iv = a.interview;
    return `<div class="nv05-scrim" aria-hidden="true"></div><section class="card nv054-dlg" role="dialog" aria-modal="true" aria-labelledby="nv054-rs-t" data-nv054-resched="${esc(a.id)}"><div class="nv04-dhead"><h2 id="nv054-rs-t">Reschedule Interview</h2><a class="btn ghost sm" href="${close}" aria-label="Tutup">✕</a></div>
      <form class="workflow-form pk-form nv054-form" data-submit="hr:iv-schedule" data-after="${NV05_ROUTE}${qs({ ...params, app: '', view: '' })}"><input type="hidden" name="id" value="${a.id}"><input type="hidden" name="iv1" value="${esc(iv.interviewers[0] || '')}"><input type="hidden" name="iv2" value="${esc(iv.interviewers[1] || '')}">
      <label>Nama Kandidat<input value="${esc(c.name)}" readonly></label><label>Application ID<input value="${esc(a.id)}" readonly></label><label>Posisi<input value="${esc(v.title)} · ${esc(HR.locName(v.location))}" readonly></label><label>Jadwal Interview Sebelumnya<input value="${esc(nv054Slot(iv.slot))}" readonly data-nv054-prev></label>
      ${nv054When('', '')}
      <p class="muted small wide">Jadwal baru wajib berbeda dari jadwal sebelumnya, minimal besok, zona waktu WITA. Status kembali menjadi Diundang, riwayat jadwal lama tetap tersimpan, jumlah Diundang tidak bertambah. Event kalender yang sama diperbarui (tidak dibuat ganda) dan Manajemen Interview ikut berubah.</p>
      <div class="actions"><a class="btn ghost" href="${close}">Batal</a><button class="btn">Simpan Jadwal Baru</button></div></form></section>`;
  }
  else return '';
  return `<section class="card nv04-detail nv05-panel" data-nv05-panel="${esc(params.view)}" aria-label="${esc(a.id)}">${body}</section>`;
}
function nv05Rekap(params, close) {
  const vs = hr().vacancies.filter(v => v.status && v.status !== 'Draf');
  const srcs = HR4.MANUAL_PLATFORMS.map(k => [k, HR4.CAND_PLATFORMS[k]]);
  const vOpt = vs.map(v => `<option value="${v.id}" data-loc="${esc(HR.locName(v.location))}">${esc(v.id)} · ${esc(v.title)} (${esc(HR.locName(v.location))})</option>`).join('');
  const row = (i) => `<tr data-nv05-row><td><label class="sr-only">Lowongan</label><select name="vac_${i}" required data-nv05-vac><option value="">Pilih lowongan</option>${vOpt}</select></td><td data-nv05-loc class="muted">—</td><td><label class="sr-only">Platform</label><select name="ch_${i}" required><option value="">Pilih platform</option>${srcs.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></td><td><label class="sr-only">Jumlah</label><input type="number" name="n_${i}" min="0" step="1" inputmode="numeric" required data-nv05-n></td><td><button type="button" class="btn ghost sm" data-nv05-del aria-label="Hapus baris">✕</button></td></tr>`;
  const recent = HR4.scopeIntakes(hr(), role()).slice().sort((a, b) => (b.period + b.at).localeCompare(a.period + a.at)).slice(0, 8);
  return `<aside class="card nv05-drawer" role="dialog" aria-label="Rekap Lamaran Masuk" data-nv05-drawer="rekap"><div class="nv04-dhead"><h2>Rekap Lamaran Masuk</h2><a class="btn ghost sm" href="${close}" aria-label="Tutup">✕</a></div>
    <p class="muted small">Catat jumlah lamaran dari platform eksternal per lowongan dan platform. Tidak perlu nama atau CV pelamar. Lamaran dari formulir karier (Website Karier) sudah tercatat otomatis dan tidak direkap ulang. Periode × lowongan × platform yang sama = koreksi (riwayat disimpan).</p>
    <form class="workflow-form nv05-rekap" data-submit="hr:intake-save" data-after="${NV05_ROUTE}${qs({ ...params, panel: '' })}"><label>Periode<input type="month" name="period" value="${esc(params.period || HR.TODAY.slice(0, 7))}" required></label>
    <div class="tbl-wrap"><table class="nv05-rows"><thead><tr><th>Lowongan</th><th>Outlet/Lokasi</th><th>Platform</th><th>Jumlah</th><th></th></tr></thead><tbody data-nv05-rows>${row(0)}</tbody></table></div>
    <template data-nv05-tpl>${row('ROWIDX')}</template>
    <button type="button" class="btn ghost sm" data-nv05-addrow>＋ Tambah Baris</button>
    <p class="nv05-total">Total Lamaran Masuk: <b data-nv05-total>0</b></p>
    <div class="actions"><a class="btn ghost" href="${close}">Batal</a><button class="btn">Simpan Rekap</button></div></form>
    ${recent.length ? '<h3>Rekap terakhir</h3>' + table(['Periode', 'Lowongan', 'Platform', 'Jumlah', 'Koreksi'], recent.map(r => [monthName(r.period), `${esc(r.vac)} · ${esc(vac(r.vac)?.title || '')}`, esc(srcName(r.channel)), r.count.toLocaleString('id-ID'), r.revisions.length ? `${r.revisions.length}× (terakhir ${esc(r.revisions[r.revisions.length - 1].before)} → ${esc(r.revisions[r.revisions.length - 1].after)})` : '—'])) : ''}</aside>`;
}
function nv05Cand(params, close) {
  const vs = hr().vacancies.filter(v => v.status && v.status !== 'Draf');
  return `<aside class="card nv05-drawer" role="dialog" aria-label="Tambah Kandidat" data-nv05-drawer="cand"><div class="nv04-dhead"><h2>Tambah Kandidat</h2><a class="btn ghost sm" href="${close}" aria-label="Tutup">✕</a></div>
    <p class="muted small">Untuk kandidat yang sudah diundang interview tetapi belum tercatat di sistem. Kandidat dengan lowongan yang sama tidak bisa dicatat dua kali. Jadwal mengikuti aturan Jadwal Interview (minimal besok, cek bentrok, Event ID).</p>
    <form class="workflow-form" data-submit="hr:cand-add" data-after="${NV05_ROUTE}${qs({ ...params, panel: '' })}">
    <label>Nama kandidat<input name="name" required minlength="3"></label><label>Email<input type="email" name="email"></label><label>No. HP<input name="phone" placeholder="08xx-xxxx-xxxx"></label>
    <label>Lowongan<select name="vac" required><option value="">Pilih lowongan</option>${vs.map(v => `<option value="${v.id}">${esc(v.id)} · ${esc(v.title)} (${esc(HR.locName(v.location))})</option>`).join('')}</select></label>
    ${nv054PfSelect('', '')}
    ${nv054When(HR4.addDays(HR.TODAY, 1), '10:00')}
    <label>Pewawancara<select name="iv1">${empOpt(['EMP-0145', 'EMP-0143', 'EMP-0142'], 'EMP-0145')}</select></label>
    <label>CV (opsional)<input name="cv" placeholder="nama-file-cv.pdf"></label>
    <div class="actions"><a class="btn ghost" href="${close}">Batal</a><button class="btn">Simpan Kandidat</button></div></form>
    <p class="muted small">AI Screening tetap bisa dijalankan dari detail kandidat.</p></aside>`;
}
function pipeline(params) {
  if (params.id) return detail(params);
  const h = hr(), all = apps();
  const per = [10, 25, 50].includes(+params.per) ? +params.per : 10;
  const period = params.period || '', q = (params.q || '').trim().toLowerCase(), status = params.status || '';
  const legacy = params.stage || params.clar;
  const locs = [...new Set(all.map(a => vac(a.vac)?.location).filter(Boolean))];
  const outlet = locs.includes(params.outlet) ? params.outlet : '';
  const inF = all.filter(a => (!params.vac || a.vac === params.vac) && (!outlet || vac(a.vac)?.location === outlet) && (!period || HR4.appPeriod(a) === period) && (!params.ch || a.channel === params.ch) && (!params.plat || HR4.platformOf(a) === params.plat) && (!params.stage || a.stage === params.stage) && (!params.clar || a.screening?.summary?.clar > 0 || a.stage === 'Klarifikasi'));
  const byStatus = status === 'belum' ? inF.filter(a => !HR4.candStatus(a)) : status ? inF.filter(a => HR4.candStatus(a) === status) : legacy ? inF : inF.filter(a => HR4.candStatus(a));
  const list = byStatus.filter(a => !q || a.id.toLowerCase().includes(q) || cand(a.cand).name.toLowerCase().includes(q) || (vac(a.vac)?.title || '').toLowerCase().includes(q) || (HR.pos(vac(a.vac)?.position)?.name || '').toLowerCase().includes(q));
  const s = HR4.summary(h, role(), { period, vac: params.vac, outlet });
  const multi = {}; f4().apps.forEach(a => { multi[a.cand] = (multi[a.cand] || 0) + 1; });
  const sum = `<section class="grid pk-summary nv04-summary nv05-summary" aria-label="Summary tahapan rekrutmen">${NV05_SUM.map(([k, l, ico, tip]) => `<div class="card pk-sum nv04-sum nv05-sum" data-nv05-sum="${k}"><span class="nv04-ico" aria-hidden="true">${ico}</span><div><div class="val">${s[k].toLocaleString('id-ID')}</div><div class="lbl">${l} <span class="nv05-tip" tabindex="0" role="img" aria-label="Info ${l}: ${esc(tip)}" title="${esc(tip)}" data-tip="${esc(tip)}">ⓘ</span></div></div></div>`).join('')}</section>
    <p class="muted small nv04-note">DATA DEMO / SIMULASI · Kumulatif per tahap yang pernah dicapai (bukan status terakhir), dihitung per Application ID, mengikuti filter Periode, Lowongan dan Outlet (bukan pencarian, status, atau halaman). Lamaran Masuk = rekap ${s.rekap.toLocaleString('id-ID')} + formulir karier ${s.sys}. Periode = bulan lamaran/rekap. Summary tidak mengikuti filter Platform & Status (NV05-004 P07). Platform = sumber kandidat; formulir karier otomatis Website Karier; kode lama QR/Referensi/WhatsApp tampil sebagai Lainnya.</p>`;
  const periods = [...new Set([...all.map(HR4.appPeriod), ...HR4.scopeIntakes(h, role()).map(r => r.period)])].filter(Boolean).sort().reverse();
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  const search = `<form class="nv04-search" data-search="1" role="search"><label class="sr-only" for="nv05-q">Cari</label><input id="nv05-q" name="q" value="${esc(params.q || '')}" placeholder="Cari nama kandidat, Application ID, atau posisi..."><button class="btn ghost">Cari</button></form>`;
  const vacIds = [...new Set(all.map(a => a.vac))];
  const filters = `<form id="filters" class="filters nv04-filters" aria-label="Filter kandidat">${params.q ? `<input type="hidden" name="q" value="${esc(params.q)}">` : ''}<input type="hidden" name="per" value="${per}">
    <label>Periode<select name="period">${opt('', 'Semua Periode', period)}${periods.map(p => opt(p, monthName(p), period)).join('')}</select></label>
    <label>Lowongan<select name="vac">${opt('', 'Semua', params.vac || '')}${vacIds.map(v => opt(v, `${v} · ${vac(v)?.title || ''}`, params.vac || '')).join('')}</select></label>
    <label>Outlet/Lokasi<select name="outlet">${opt('', 'Semua', outlet)}${locs.map(o => opt(o, HR.locName(o), outlet)).join('')}</select></label>
    <label>Platform<select name="plat">${opt('', 'Semua Platform', params.plat || '')}${Object.entries(HR4.CAND_PLATFORMS).map(([k, l]) => opt(k, l, params.plat || '')).join('')}</select></label>
    <label>Status Kandidat<select name="status">${opt('', 'Semua (sudah diundang)', status)}${HR4.CAND_STATUS.map(x => opt(x, x, status)).join('')}${opt('belum', 'Belum Diundang (pelamar)', status)}</select></label>
    <button type="button" class="btn ghost" data-action="filter-reset">↻ Reset</button></form>`;
  const pages = Math.max(1, Math.ceil(list.length / per)), pg = Math.min(Math.max(1, +params.page || 1), pages);
  const rows = list.slice((pg - 1) * per, pg * per);
  const tbl = rows.length ? table(['No.', 'Application ID', 'Nama Kandidat', 'Lowongan', 'Outlet/Lokasi', 'Platform', 'Status Kandidat', 'Tanggal Interview', 'Aksi'], rows.map((a, i) => { const v = vac(a.vac), st = nv05Status(a); return [(pg - 1) * per + i + 1, `<a href="#${NV05_ROUTE}${qs({ id: a.id })}" data-nv05-id="${a.id}">${a.id}</a>`, esc(cand(a.cand).name) + (multi[a.cand] > 1 ? ` <span class="status-chip planned" title="Satu profil, ${multi[a.cand]} lamaran">${multi[a.cand]} lamaran</span>` : '') + (a.manual ? ' <small class="muted">input manual</small>' : ''), esc(v?.title || '—'), esc(HR.locName(v?.location)), `<span data-nv054-pf="${HR4.platformOf(a)}">${esc(HR4.platformLabel(a))}</span>`, chip(st, NV05_TONE[st]), a.interview ? `<span data-nv054-slot>${esc(nv054Slot(a.interview.slot))}</span>` : '<span class="muted">—</span>', nv05Menu(a, params)]; }), 'nv04-tbl nv05-tbl')
    : `<div class="hr-empty nv04-empty" role="status"><h3>${q ? 'Tidak ada data yang sesuai' : 'Belum ada kandidat'}</h3><p class="muted">${q ? `Tidak ada nama kandidat, Application ID, atau posisi yang cocok dengan "${esc(params.q)}".` : 'Ubah filter, atau tambahkan kandidat yang sudah diundang interview.'}</p><button type="button" class="btn ghost" data-action="filter-reset">Reset filter</button></div>`;
  const go = (n) => nv05Href(params, { page: n });
  const pager = `<nav class="nv04-pager" aria-label="Halaman tabel"><span>Menampilkan ${list.length ? (pg - 1) * per + 1 : 0}–${(pg - 1) * per + rows.length} dari ${list.length} data</span><label>Baris per halaman <select data-nv05-per>${[10, 25, 50].map(n => `<option ${n === per ? 'selected' : ''}>${n}</option>`).join('')}</select></label><span class="nv04-pages">${pg > 1 ? `<a class="btn ghost sm" href="${go(pg - 1)}" aria-label="Halaman sebelumnya">‹</a>` : '<span class="btn ghost sm" aria-disabled="true">‹</span>'}<span class="btn sm" aria-current="page">${pg}</span>${pg < pages ? `<a class="btn ghost sm" href="${go(pg + 1)}" aria-label="Halaman berikutnya">›</a>` : '<span class="btn ghost sm" aria-disabled="true">›</span>'}</span></nav>`;
  const notInv = inF.filter(a => !HR4.candStatus(a)).length;
  const hint = !status && !legacy && notInv ? `<p class="muted small nv05-hint" data-nv05-belum>${notInv} pelamar belum diundang tetap tersimpan untuk screening dan undangan. <a href="${nv05Href(params, { status: 'belum', page: '' })}">Tampilkan pelamar belum diundang</a></p>` : '';
  const close = nv05Href(params, { panel: '' });
  const btns = staff() ? `<div class="nv05-actions"><a class="btn nv04-add" href="${nv05Href(params, { panel: 'rekap' })}" data-nv05-open="rekap">＋ Rekap Lamaran Masuk</a><a class="btn nv04-add" href="${nv05Href(params, { panel: 'cand' })}" data-nv05-open="cand">＋ Tambah Kandidat</a></div>` : '';
  const sel = params.app && all.find(a => a.id === params.app);
  const drawer = staff() && params.panel === 'rekap' ? nv05Rekap(params, close) : staff() && params.panel === 'cand' ? nv05Cand(params, close) : '';
  return `<div class="nv04-top nv05-top">${btns}</div>` + sum + `<div class="nv04-bar">${search}${filters}</div>` + (sel ? nv05Panel(sel, params) : '') + `<section class="card nv04-list"><h2>Daftar Kandidat</h2>${tbl}${pager}${hint}</section>` + (drawer ? `<div class="nv05-scrim" aria-hidden="true"></div>${drawer}` : '') +
    `<dialog class="pk-dialog" data-pk-dialog aria-labelledby="pk-dlg-t"><h2 id="pk-dlg-t"></h2><p data-pk-dlg-body></p><div class="actions"><button type="button" class="btn ghost" data-pk-dlg-cancel>Batal</button><button type="button" class="btn" data-pk-dlg-ok>Konfirmasi</button></div></dialog>`;
}
document.addEventListener('change', (e) => {
  const t = e.target.closest('[data-nv05-per]'); if (t) { const { params } = H.parseHash(); H.go(NV05_ROUTE, { ...params, per: t.value, page: '' }); return; }
  const rs = e.target.closest('[data-nv055-status] input[name=status]'); if (rs) { const j = rs.closest('form').querySelector('[data-nv055-join]'); j.hidden = rs.value !== 'Bergabung'; const ji = j.querySelector('input'); ji.required = rs.value === 'Bergabung'; if (rs.value === 'Bergabung' && !ji.value) ji.value = ji.min <= ji.max ? ji.min : ''; rs.closest('form').querySelectorAll('.nv055-opt').forEach(l => l.classList.toggle('on', l.contains(rs))); return; }
  const pf = e.target.closest('[data-nv054-ch]'); if (pf) { const o = pf.closest('form').querySelector('[data-nv054-other]'); if (o) { o.hidden = pf.value !== 'OTH'; o.querySelector('input').required = pf.value === 'OTH'; } return; }
  const v = e.target.closest('[data-nv05-vac]'); if (v) { const o = v.selectedOptions[0]; v.closest('tr').querySelector('[data-nv05-loc]').textContent = o?.dataset.loc || '—'; }
});
const nv05Total = (root) => { const n = [...root.querySelectorAll('[data-nv05-n]')].reduce((t, i) => t + (/^\d+$/.test(i.value) ? Number(i.value) : 0), 0); const b = root.querySelector('[data-nv05-total]'); if (b) b.textContent = n.toLocaleString('id-ID'); };
document.addEventListener('input', (e) => { if (e.target.closest('[data-nv05-n]')) nv05Total(e.target.closest('form')); });
let nv05Seq = 1;
document.addEventListener('click', (e) => {
  const add = e.target.closest('[data-nv05-addrow]');
  if (add) { const f = add.closest('form'), tpl = f.querySelector('[data-nv05-tpl]'); f.querySelector('[data-nv05-rows]').insertAdjacentHTML('beforeend', tpl.innerHTML.replace(/ROWIDX/g, String(nv05Seq++))); return; }
  const del = e.target.closest('[data-nv05-del]');
  if (del) { const f = del.closest('form'), rows = f.querySelectorAll('[data-nv05-row]'); if (rows.length > 1) del.closest('tr').remove(); nv05Total(f); }
});

/* ---------- NV06 Detail Kandidat & AI Screening ---------- */
function detail(params) {
  const a = HR4.appOf(hr(), params.id); if (!a || !apps().includes(a)) return denied(`Lamaran ${esc(params.id)} di luar cakupan ${esc(def().label)} atau tidak ditemukan.`);
  const c = cand(a.cand), v = vac(a.vac), f = HR4.formOf(v.position), s = a.screening || {};
  const others = f4().apps.filter(x => x.cand === a.cand && x !== a);
  const ans = f.q.map(([k, l]) => [esc(l), `<span id="ans-${k}">${esc(a.answers[k] || '—')}</span>`]).concat([['Kesiapan shift', esc(a.answers.shiftReady || '—')], ['Siap mulai', esc(a.answers.startReady || '—')], ['Pilihan interview', esc(a.answers.ivPref || '—')], ['Ekspektasi gaji', def().payroll === 'detail' ? esc(a.answers.salary || '—') : '<i>Dibatasi · khusus Manager HRD</i>']]);
  const scr = s.status === 'Selesai' ? table(['Kriteria', 'Status', 'Bukti', 'Aksi'], s.items.map(i => [esc(i.label), chip(i.status, SCR_TONE[i.status]), i.evidence ? `<a href="#ans-${i.evidence.field}">${esc(i.evidence.field)}: ${esc(i.evidence.value || '(kosong)')}</a>` : '—', i.status === 'Perlu Klarifikasi' && staff() ? `<button type="button" class="btn sm" data-action="hr:app-clarify" data-id="${a.id}" data-item="${i.id}">Buat kartu klarifikasi</button>` : '—'])) + `<p class="small">Versi kriteria v${s.version} · dijalankan ${esc(s.at)} oleh ${esc(s.by)} · run ke-${s.runs}. Dikecualikan dari penilaian AI: ${HR4.EXCLUDED.join(', ')}.</p>`
    : s.status === 'Gagal' ? `<p class="hr-denied" role="alert">Screening gagal (simulasi): ${esc(s.error)}. Data lamaran tetap aman.</p>` : '<p>Screening menunggu antrean.</p>';
  return head(a, 'hrd-rec-candidates') + `<div class="grid g2">${card('Jawaban kandidat', table(['Pertanyaan', 'Jawaban'], ans) + `<p class="small">Sumber dijawab kandidat: ${esc(a.sourceAnswer || '—')} · kode kanal: ${esc(a.channel)}</p>` + (others.length ? `<p class="small">Profil yang sama juga melamar: ${others.map(o => appLink(o) + ' · ' + vacLabel(vac(o.vac))).join(', ')}</p>` : ''))}
    ${card('Dokumen', HR4.canSeeDocs(role()) ? table(['Dokumen', 'File'], a.docs.map(d => [esc(d.kind), esc(d.name)])) : '<p><i>Dokumen personal hanya untuk HRD.</i></p>')}</div>` +
    card(`AI Screening (simulasi) · ${esc(s.status || 'Menunggu')}`, scr + (staff() && !HR4.ENDS.includes(a.stage) ? `<div class="actions"><button type="button" class="btn" data-action="hr:screen-run" data-id="${a.id}">${s.status === 'Selesai' ? 'Jalankan ulang' : s.status === 'Gagal' ? 'Coba lagi' : 'Jalankan screening'}</button><button type="button" class="btn ghost sm" data-action="hr:screen-run" data-id="${a.id}" data-fail="1">Simulasikan gagal</button></div>` : '')) +
    (s.status === 'Selesai' && staff() && s.items.some(i => i.status === 'Perlu Klarifikasi') ? card('Catat jawaban klarifikasi', `<form class="workflow-form" data-submit="hr:app-answer"><input type="hidden" name="id" value="${a.id}"><label>Jawaban<select name="field">${f.q.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label><label>Nilai<input name="value" required></label><button class="btn ghost">Simpan & screening ulang</button></form>`) : '') +
    (a.clarify.length ? `<p>Kartu klarifikasi: ${a.clarify.map(t => link('hrd-task' + qs({ id: t }), t)).join(', ')}</p>` : '') +
    (staff() && !HR4.ENDS.includes(a.stage) && ['Screening', 'Klarifikasi', 'Lamaran Masuk'].includes(a.stage) ? card('Keputusan reviewer', `<div class="actions"><button type="button" class="btn" data-action="hr:app-stage" data-id="${a.id}" data-to="Shortlist">Shortlist</button><form class="inline-form" data-submit="hr:app-stage"><input type="hidden" name="id" value="${a.id}"><input type="hidden" name="to" value="Ditolak"><label class="sr" for="rj-${a.id}">Alasan</label><input id="rj-${a.id}" name="reason" placeholder="Alasan tidak lanjut" minlength="5" required><button class="btn ghost sm">Tidak lanjut</button></form></div><p class="muted small">Reviewer memutuskan shortlist sesuai kapasitas interview (3 kandidat per formasi). AI tidak memutuskan.</p>`) : '') +
    card('Histori tahap', table(['Waktu (WITA)', 'Oleh', 'Dari', 'Ke', 'Alasan'], a.history.slice().reverse().map(x => [x.at, esc(x.by), esc(x.from || '—'), esc(x.to), esc(x.reason || '—')])));
}

/* ---------- daftar per tahap untuk NV07–NV12 ---------- */
const stageList = (route, title, pred, cols, empMsg) => (params) => {
  if (params.id) return null;
  const list = apps().filter(pred);
  return list.length ? card(`${title} · ${list.length}`, table(['Application ID', 'Kandidat', 'Lowongan', ...cols.map(c => c[0])], list.map(a => [appLink(a, route), esc(cand(a.cand).name), vacLabel(vac(a.vac)), ...cols.map(c => c[1](a))]))) : empty('Belum ada data', empMsg, false);
};
const pick = (params, route) => { const a = HR4.appOf(hr(), params.id); if (!a || !apps().includes(a)) return [null, denied(`Lamaran ${esc(params.id)} di luar cakupan ${esc(def().label)} atau tidak ditemukan.`)]; return [a, head(a, route)]; };
const empOpt = (ids, cur) => ids.map(id => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(empName(id))}</option>`).join('');

/* NV07 Jadwal Interview */
function schedule(params) {
  if (!params.id) return stageList('hrd-rec-schedule', 'Interview', a => a.interview || a.stage === 'Shortlist', [['Slot (WITA)', a => a.interview ? a.interview.slot : chip('Belum dijadwalkan', 'sandbox')], ['Event ID', a => a.interview?.eventId || '—'], ['Sinkron', a => a.interview ? chip(a.interview.sync === 'OK' ? 'Tersinkron' : 'Gagal', a.interview.sync === 'OK' ? 'ready' : 'bad') : '—'], ['Status', a => esc(a.interview?.status || '—')]], 'Belum ada kandidat shortlist.')(params);
  const [a, top] = pick(params, 'hrd-rec-schedule'); if (!a) return top; const iv = a.interview;
  return top + (iv ? card(`${iv.id} · Event ${iv.eventId}`, table(['Field', 'Nilai'], [['Slot', iv.slot + ' WITA'], ['Pewawancara', iv.interviewers.map(empName).map(esc).join(', ')], ['Konfirmasi kandidat', esc(iv.status)], ['Google Calendar', iv.sync === 'OK' ? chip('Tersinkron', 'ready') : chip('Gagal sinkron (simulasi)', 'bad')], ['Undangan terkirim', String(iv.invites ?? 1)], ['Meet', `<code>${esc(iv.meet)}</code>`]]) + (iv.sync !== 'OK' && staff() ? `<button type="button" class="btn" data-action="hr:iv-sync-retry" data-id="${a.id}">Coba sinkron lagi</button>` : '') + (iv.status !== 'Dikonfirmasi' ? ` <button type="button" class="btn ghost" data-action="hr:iv-confirm" data-id="${a.id}">Kandidat konfirmasi (simulasi)</button>` : '') + '<h3>Riwayat jadwal</h3>' + table(['Waktu', 'Oleh', 'Slot', 'Catatan'], iv.history.slice().reverse().map(x => [x.at, esc(x.by), x.slot, esc(x.note)]))) : '') +
    (staff() && ['Shortlist', 'Interview'].includes(a.stage) ? card(iv ? 'Jadwalkan ulang' : 'Jadwalkan interview', `<form class="workflow-form" data-submit="hr:iv-schedule"><input type="hidden" name="id" value="${a.id}"><label>Slot WITA<input name="slot" value="${esc(iv?.slot || a.answers.ivPref || '2026-11-17 10:00')}" required></label><label>Pewawancara 1<select name="iv1">${empOpt(['EMP-0145', 'EMP-0143', 'EMP-0142'], iv?.interviewers[0])}</select></label><label>Pewawancara 2<select name="iv2"><option value="">—</option>${empOpt(['EMP-0153', 'EMP-0154', 'EMP-0155', 'EMP-0156', 'EMP-0144'], iv?.interviewers[1])}</select></label><label class="check"><input type="checkbox" name="fail" value="1"> Simulasikan gagal sinkron</label><button class="btn">${iv ? 'Simpan jadwal ulang' : 'Jadwalkan'}</button></form><p class="muted small">Penjadwalan ulang memakai Event ID yang sama. Google Calendar/Meet: NEW INTEGRATION REQUIRED (simulasi).</p>`) : '');
}
/* ---------- NV08 Manajemen Interview (NP-HAWK-HRD-F4-NV08-001, Demo Mode, usulan C01–C08) ----------
   T01 judul · T02 3 summary (HR4.ivSummary: Periode/Lowongan/Outlet, bukan search/status/halaman) · T03 search + filter + Reset ·
   T04 penjadwalan F4-NV07 lewat panel Ubah Jadwal (aksi iv-schedule existing, Event ID sama; Jadwal Interview tetap hidden) ·
   T05 Daftar Interview (kolom Rubric disembunyikan, Lowongan & Outlet dipisah, WITA) · T06/T07 menu ⋯ + pop-up konfirmasi ·
   T09 pagination. Form rubric (detail ?id=) tidak berubah dan tetap syarat masuk Keputusan (C01). */
const NV08_ROUTE = 'hrd-rec-interview';
const NV08_TONE = { 'Menunggu Interview': 'nv08-wait', Diinterview: 'ready', 'Tidak Hadir': 'bad' };
const NV08_SUM = [['menunggu', 'Menunggu Interview', '⏳', 'Kandidat yang sudah diundang dan belum mengikuti interview.'], ['diinterview', 'Diinterview', '✓', 'Kandidat yang sudah mengikuti interview, termasuk yang sudah lanjut ke Keputusan & Penawaran.'], ['tidakHadir', 'Tidak Hadir', '✕', 'Kandidat yang tidak hadir pada jadwal interview terakhir dan belum dijadwalkan ulang.']];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const fmtSlot = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s || ''); return m ? `${+m[3]} ${MON[+m[2] - 1]} ${m[1]}, ${m[4]}.${m[5]}` : (s || '—'); };
const nv08Href = (params, extra) => `#${NV08_ROUTE}${qs({ ...params, ...extra })}`;
const nv08Open = (a) => !HR4.ENDS.includes(a.stage) && ['Shortlist', 'Interview', 'Uji Praktik'].includes(a.stage);
function nv08Menu(a, params) {
  const st = HR4.ivStatus(a), c = cand(a.cand), can = staff() && nv08Open(a), items = [];
  items.push(`<a role="menuitem" href="#hrd-rec-candidates${qs({ id: a.id })}" data-nv08-act="detail">Lihat Detail Kandidat</a>`);
  if (can && st !== 'Diinterview') items.push(`<a role="menuitem" href="${nv08Href(params, { app: a.id, view: 'jadwal' })}" data-nv08-act="jadwal">Ubah Jadwal Interview</a>`);
  if (can && st === 'Menunggu Interview') {
    items.push(pkConfirm('Diinterview', 'hr:iv-attend', { id: a.id }, null, `${c.name} (${a.id}) sudah mengikuti interview ${fmtSlot(a.interview.slot)} WITA? Status Interview menjadi Diinterview. Penilaian rubric tetap diisi sebelum masuk Keputusan & Penawaran.`).replace('role="menuitem"', 'role="menuitem" data-nv08-act="attend"'));
    items.push(pkConfirm('Tidak Hadir', 'hr:iv-noshow', { id: a.id }, null, `${c.name} (${a.id}) tidak hadir pada jadwal ${fmtSlot(a.interview.slot)} WITA? Status Interview menjadi Tidak Hadir. Kandidat tidak diteruskan ke Keputusan sebelum mengikuti interview dan dapat dijadwalkan ulang.`).replace('role="menuitem"', 'role="menuitem" data-nv08-act="noshow"'));
  }
  items.push(`<a role="menuitem" href="${nv08Href(params, { app: a.id, view: 'hist' })}" data-nv08-act="hist">Riwayat Interview</a>`);
  return `<details class="pk-menu nv04-menu"><summary aria-label="Aksi ${esc(a.id)}" title="Aksi">⋯</summary><div class="pk-menu-list" role="menu">${items.join('')}</div></details>`;
}
function nv08Panel(a, params) {
  const close = nv08Href(params, { app: '', view: '' }), c = cand(a.cand), v = vac(a.vac), iv = a.interview, st = HR4.ivStatus(a);
  const headP = (t) => `<div class="nv04-dhead"><h2>${t}</h2><a class="btn ghost sm" href="${close}" aria-label="Tutup">✕</a></div><p class="small muted">${esc(a.id)} · ${esc(c.name)} · ${esc(v.title)} · ${esc(HR.locName(v.location))} · ${chip(st, NV08_TONE[st])}</p>`;
  let body;
  if (params.view === 'jadwal' && staff() && nv08Open(a) && st !== 'Diinterview') body = headP('Ubah Jadwal Interview') +
    `<p class="small">Jadwal saat ini: <b>${fmtSlot(iv.slot)} WITA</b> · pewawancara ${iv.interviewers.map(empName).map(esc).join(', ')}</p>${st === 'Tidak Hadir' ? '<p class="active-filters" data-nv08-noshow-note>Kandidat berstatus Tidak Hadir. Setelah dijadwalkan ulang, status kembali menjadi Menunggu Interview. Catatan ketidakhadiran tetap tersimpan di Riwayat Interview.</p>' : ''}
    <form class="workflow-form" data-submit="hr:iv-schedule" data-after="${NV08_ROUTE}${qs({ ...params, app: '', view: '' })}"><input type="hidden" name="id" value="${a.id}"><label>Jadwal sebelumnya<input value="${esc(fmtSlot(iv.slot))} WITA" readonly></label>${nv054When('', '')}<label>Pewawancara 1<select name="iv1">${empOpt(['EMP-0145', 'EMP-0143', 'EMP-0142'], iv.interviewers[0])}</select></label><label>Pewawancara 2<select name="iv2"><option value="">—</option>${empOpt(['EMP-0153', 'EMP-0154', 'EMP-0155', 'EMP-0156', 'EMP-0144'], iv.interviewers[1])}</select></label><label class="check"><input type="checkbox" name="fail" value="1"> Simulasikan gagal sinkron kalender</label><div class="actions"><a class="btn ghost" href="${close}">Batal</a><button class="btn">Simpan Jadwal</button></div></form>
    <p class="muted small">Memakai fungsi penjadwalan Jadwal Interview (F4-NV07): minimal besok, cek bentrok pewawancara, Event ID kalender tetap sama, histori jadwal disimpan. Google Calendar/Meet: simulasi.</p>`;
  else if (params.view === 'hist') body = headP('Riwayat Interview') +
    table(['Field', 'Nilai'], [['Interview ID', esc(iv.id)], ['Jadwal terakhir', fmtSlot(iv.slot) + ' WITA'], ['Pewawancara', iv.interviewers.map(empName).map(esc).join(', ')], ['Event ID kalender', `<code>${esc(iv.eventId)}</code>`], ['Sinkron kalender', iv.sync === 'OK' ? chip('Tersinkron', 'ready') : chip('Gagal sinkron (simulasi)', 'bad')], ['Konfirmasi kandidat', esc(iv.status)], ['Penilaian rubric', a.rubric ? `rata-rata ${a.rubric.avg} · ${link('hrd-rec-interview' + qs({ id: a.id }), 'lihat')}` : 'Belum dinilai']]) +
    (iv.sync !== 'OK' && staff() ? `<button type="button" class="btn sm" data-action="hr:iv-sync-retry" data-id="${a.id}">Coba sinkron lagi</button>` : '') +
    '<h3>Histori jadwal & status</h3>' + table(['Waktu (WITA)', 'Oleh', 'Jadwal', 'Catatan'], iv.history.slice().reverse().map(x => [esc(x.at), esc(x.by), fmtSlot(x.slot), esc(x.note)]), 'nv08-hist') +
    ((iv.noShows || []).length || iv.noShow ? '<h3>Catatan ketidakhadiran</h3>' + table(['Dicatat', 'Oleh', 'Keterangan', 'Status'], [...(iv.noShows || []).map(n => [esc(n.at), esc(n.by), esc(n.reason), 'Dijadwalkan ulang']), ...(iv.noShow ? [[esc(iv.noShow.at), esc(iv.noShow.by), esc(iv.noShow.reason), chip('Tidak Hadir', 'bad')]] : [])]) : '');
  else return '';
  return `<div class="nv05-scrim" aria-hidden="true"></div><aside class="card nv05-drawer nv08-drawer" role="dialog" aria-label="${esc(a.id)}" data-nv08-panel="${esc(params.view)}">${body}</aside>`;
}
function interviewList(params) {
  const h = hr(), all = apps().filter(a => a.interview);
  const per = [10, 25, 50].includes(+params.per) ? +params.per : 10;
  const period = params.period || '', q = (params.q || '').trim().toLowerCase(), status = HR4.IV_STATUS.includes(params.status) ? params.status : '';
  const locs = [...new Set(all.map(a => vac(a.vac)?.location).filter(Boolean))];
  const outlet = locs.includes(params.outlet) ? params.outlet : '';
  const vacIds = [...new Set(all.map(a => a.vac))];
  const vf = vacIds.includes(params.vac) ? params.vac : '';
  const inF = all.filter(a => (!vf || a.vac === vf) && (!outlet || vac(a.vac)?.location === outlet) && (!period || HR4.ivPeriod(a) === period));
  const list = inF.filter(a => (!status || HR4.ivStatus(a) === status) && (!q || a.id.toLowerCase().includes(q) || cand(a.cand).name.toLowerCase().includes(q) || (vac(a.vac)?.title || '').toLowerCase().includes(q) || (HR.pos(vac(a.vac)?.position)?.name || '').toLowerCase().includes(q)))
    .sort((x, y) => (x.interview.slot || '').localeCompare(y.interview.slot || '') || x.id.localeCompare(y.id));
  const s = HR4.ivSummary(h, role(), { period, vac: vf, outlet });
  const sum = `<section class="grid pk-summary nv04-summary nv08-summary" aria-label="Summary interview">${NV08_SUM.map(([k, l, ico, tip]) => `<div class="card pk-sum nv04-sum nv08-sum" data-nv08-sum="${k}"><span class="nv04-ico" aria-hidden="true">${ico}</span><div><div class="val">${s[k].toLocaleString('id-ID')}</div><div class="lbl">${l} <span class="nv05-tip" tabindex="0" role="img" aria-label="Info ${l}: ${esc(tip)}" title="${esc(tip)}" data-tip="${esc(tip)}">ⓘ</span></div></div></div>`).join('')}</section>
    <p class="muted small nv04-note">DATA DEMO / SIMULASI · Dihitung per Application ID dari kandidat yang sudah diundang interview, mengikuti filter Periode, Lowongan dan Outlet/Lokasi (bukan pencarian, Status Interview, atau halaman). Periode = bulan jadwal interview terakhir.</p>`;
  const periods = [...new Set(all.map(HR4.ivPeriod))].filter(Boolean).sort().reverse();
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  const search = `<form class="nv04-search" data-search="1" role="search"><label class="sr-only" for="nv08-q">Cari</label><input id="nv08-q" name="q" value="${esc(params.q || '')}" placeholder="Cari nama kandidat, Application ID atau posisi..."><button class="btn ghost">Cari</button></form>`;
  const filters = `<form id="filters" class="filters nv04-filters" aria-label="Filter interview">${params.q ? `<input type="hidden" name="q" value="${esc(params.q)}">` : ''}<input type="hidden" name="per" value="${per}">
    <label>Periode<select name="period">${opt('', 'Semua Periode', period)}${periods.map(p => opt(p, monthName(p), period)).join('')}</select></label>
    <label>Lowongan<select name="vac">${opt('', 'Semua', vf)}${vacIds.map(v => opt(v, `${v} · ${vac(v)?.title || ''}`, vf)).join('')}</select></label>
    <label>Outlet/Lokasi<select name="outlet">${opt('', 'Semua', outlet)}${locs.map(o => opt(o, HR.locName(o), outlet)).join('')}</select></label>
    <label>Status Interview<select name="status">${opt('', 'Semua', status)}${HR4.IV_STATUS.map(x => opt(x, x, status)).join('')}</select></label>
    <button type="button" class="btn ghost" data-action="filter-reset">↻ Reset</button></form>`;
  const pages = Math.max(1, Math.ceil(list.length / per)), pg = Math.min(Math.max(1, +params.page || 1), pages);
  const rows = list.slice((pg - 1) * per, pg * per);
  const tbl = rows.length ? table(['Application ID', 'Nama Kandidat', 'Lowongan', 'Outlet/Lokasi', 'Jadwal Interview (WITA)', 'Status Interview', 'Aksi'], rows.map(a => { const v = vac(a.vac), st = HR4.ivStatus(a); return [`<a href="#hrd-rec-candidates${qs({ id: a.id })}" data-nv08-id="${a.id}">${a.id}</a>`, esc(cand(a.cand).name) + (HR4.ENDS.includes(a.stage) ? ` <small class="muted">lamaran ${esc(a.stage)}</small>` : ''), esc(v?.title || '—'), esc(HR.locName(v?.location)), fmtSlot(a.interview.slot), chip(st, NV08_TONE[st]), nv08Menu(a, params)]; }), 'nv04-tbl nv08-tbl')
    : `<div class="hr-empty nv04-empty" role="status"><h3>${q ? 'Tidak ada data yang sesuai' : 'Belum ada interview'}</h3><p class="muted">${q ? `Tidak ada nama kandidat, Application ID, atau posisi yang cocok dengan "${esc(params.q)}".` : 'Ubah filter. Kandidat yang diundang dari submenu Kandidat otomatis tampil di sini.'}</p><button type="button" class="btn ghost" data-action="filter-reset">Reset filter</button></div>`;
  const go = (n) => nv08Href(params, { page: n });
  const pager = `<nav class="nv04-pager" aria-label="Halaman tabel"><span>Menampilkan ${list.length ? (pg - 1) * per + 1 : 0}–${(pg - 1) * per + rows.length} dari ${list.length} data</span><label>Baris per halaman <select data-nv08-per>${[10, 25, 50].map(n => `<option ${n === per ? 'selected' : ''}>${n}</option>`).join('')}</select></label><span class="nv04-pages">${pg > 1 ? `<a class="btn ghost sm" href="${go(pg - 1)}" aria-label="Halaman sebelumnya">‹</a>` : '<span class="btn ghost sm" aria-disabled="true">‹</span>'}<span class="btn sm" aria-current="page">${pg}</span>${pg < pages ? `<a class="btn ghost sm" href="${go(pg + 1)}" aria-label="Halaman berikutnya">›</a>` : '<span class="btn ghost sm" aria-disabled="true">›</span>'}</span></nav>`;
  const sel = params.app && all.find(a => a.id === params.app);
  const dlg = `<dialog class="pk-dialog" data-pk-dialog aria-labelledby="pk-dlg-t"><h2 id="pk-dlg-t"></h2><p data-pk-dlg-body></p><div class="actions"><button type="button" class="btn ghost" data-pk-dlg-cancel>Batal</button><button type="button" class="btn" data-pk-dlg-ok>Konfirmasi</button></div></dialog>`;
  return sum + `<div class="nv04-bar">${search}${filters}</div>` + `<section class="card nv04-list nv08-list"><h2>Daftar Interview</h2>${tbl}${pager}<p class="muted small">Penilaian rubric & uji praktik tetap diisi lewat Lihat Detail Kandidat › tab Interview, dan menjadi syarat masuk Keputusan & Penawaran.</p></section>` + (sel ? nv08Panel(sel, params) : '') + dlg;
}
document.addEventListener('change', (e) => { const t = e.target.closest('[data-nv08-per]'); if (t) { const { params } = H.parseHash(); H.go(NV08_ROUTE, { ...params, per: t.value, page: '' }); } });
/* NV08 Manajemen Interview (daftar) · detail ?id= = Rubric Interview & Uji Praktik (existing, tidak berubah) */
function interview(params) {
  if (!params.id) return interviewList(params);
  const [a, top] = pick(params, 'hrd-rec-interview'); if (!a) return top;
  const rb = HR4.formOf(vac(a.vac).position).rubric, isT = vac(a.vac).position === 'POS-THR';
  const canScore = ['owner', 'hrd', 'hrd-ops', 'hg-lead', 'outlet-spv'].includes(role());
  return top + card(`Rubric ${isT ? 'Therapist: demonstrasi treatment & kebersihan' : vac(a.vac).position === 'POS-RCP' ? 'Receptionist: simulasi reservasi, tamu & transaksi' : 'posisi'}`, a.rubric ? table(['Kompetensi', 'Skor'], a.rubric.items.map(i => [esc(i.label), `${i.score} / 5`])) + `<p class="small">Rata-rata ${a.rubric.avg} · ${esc(a.rubric.by)} · ${a.rubric.at} · bukti: ${esc(a.rubric.evidence)} · catatan: ${esc(a.rubric.note)}</p>` : (a.interview && canScore && !HR4.ENDS.includes(a.stage) ? `<form class="workflow-form" data-submit="hr:iv-score"><input type="hidden" name="id" value="${a.id}">${rb.map((l, i) => `<label>${esc(l)}<select name="s${i}"><option value="">—</option>${[1, 2, 3, 4, 5].map(n => `<option>${n}</option>`).join('')}</select></label>`).join('')}<label>Bukti<input name="evidence" value="Video praktik (sintetis)"></label><label class="wide">Catatan penilai<input name="note" required minlength="5"></label><button class="btn">Simpan penilaian</button></form>` : '<p>Belum dinilai.</p>'));
}
/* NV09 Keputusan & Penawaran */
function offer(params) {
  if (!params.id) return stageList('hrd-rec-offer', 'Keputusan & penawaran', a => a.rubric || a.decision, [['Rubric', a => a.rubric ? String(a.rubric.avg) : '—'], ['Keputusan', a => a.decision ? chip(a.decision.value, a.decision.value === 'Diterima' ? 'ready' : 'bad') : chip('Menunggu', 'sandbox')], ['Penawaran', a => esc(a.offer?.status || '—')]], 'Belum ada kandidat dengan penilaian.')(params);
  const [a, top] = pick(params, 'hrd-rec-offer'); if (!a) return top;
  const mgr = ['owner', 'hrd'].includes(role()), d = a.decision, o = a.offer;
  return top + card('Keputusan', (a.rubric ? `<p>Bukti penilaian: rubric rata-rata <b>${a.rubric.avg}</b> (${esc(a.rubric.by)}) · ${link('hrd-rec-interview' + qs({ id: a.id }), 'lihat rubric')}</p>` : '<p>Belum ada penilaian.</p>') + (d ? table(['Keputusan', 'Alasan', 'Oleh', 'Waktu'], [[chip(d.value, d.value === 'Diterima' ? 'ready' : 'bad'), esc(d.reason), esc(d.by), d.at], ...d.history.slice().reverse().map(x => [`<s>${esc(x.value)}</s>`, esc(x.reason), esc(x.by), x.at])]) : '') +
    (mgr && a.rubric && !HR4.ENDS.includes(a.stage) && (!o || o.status !== 'Diterima kandidat') ? `<form class="workflow-form" data-submit="hr:rec-decide"><input type="hidden" name="id" value="${a.id}"><label>Keputusan<select name="value"><option>Diterima</option><option>Ditolak</option></select></label><label class="wide">Alasan<input name="reason" required minlength="5"></label><button class="btn">${d ? 'Ubah keputusan' : 'Simpan keputusan'}</button></form>` : (!mgr ? '<p class="muted small">Keputusan oleh Manager HRD.</p>' : ''))) +
    (d?.value === 'Diterima' ? card('Penawaran', (o ? table(['Offer ID', 'Status', 'Mulai', 'Dikirim'], [[o.id, chip(o.status, o.status === 'Diterima kandidat' ? 'ready' : o.status === 'Ditolak kandidat' ? 'bad' : 'sandbox'), o.start, o.sent]]) + table(['Waktu', 'Oleh', 'Catatan'], o.history.slice().reverse().map(x => [x.at, esc(x.by), esc(x.note)])) : '') +
      (mgr && (!o || o.status === 'Terkirim') && !HR4.ENDS.includes(a.stage) ? `<form class="workflow-form" data-submit="hr:offer-send"><input type="hidden" name="id" value="${a.id}"><label>Tanggal mulai<input type="date" name="start" value="${o?.start || HR4.addDays(HR.TODAY, 14)}" required></label><button class="btn ghost">${o ? 'Kirim ulang' : 'Kirim penawaran'}</button></form>` : '') +
      (o?.status === 'Terkirim' ? `<div class="actions"><button type="button" class="btn" data-action="hr:offer-respond" data-id="${a.id}" data-answer="accept" data-after="hrd-rec-contract?id=${a.id}">Kandidat menerima (simulasi)</button><button type="button" class="btn ghost" data-action="hr:offer-respond" data-id="${a.id}" data-answer="decline">Kandidat menolak</button></div>` : '') + '<p class="muted small">Status akhir terpisah: Ditolak (keputusan), Batal (HRD), Mengundurkan diri (kandidat).</p>') : '') +
    (staff() && !HR4.ENDS.includes(a.stage) && !a.emp ? `<form class="inline-form" data-submit="hr:app-stage"><input type="hidden" name="id" value="${a.id}"><select name="to" aria-label="Status akhir"><option>Batal</option><option>Mengundurkan diri</option></select><input name="reason" placeholder="Alasan" required minlength="5" aria-label="Alasan"><button class="btn ghost sm">Catat</button></form>` : '');
}
/* NV10 Kontrak & Verifikasi Dokumen */
function contract(params) {
  if (!HR4.canSeeDocs(role())) return denied(`Kontrak dan dokumen identitas hanya untuk HRD. ${esc(def().label)} di luar cakupan.`);
  if (!params.id) return stageList('hrd-rec-contract', 'Kontrak', a => a.contract, [['Contract ID', a => `${a.contract.id} v${a.contract.version}`], ['Tanda tangan', a => chip(a.contract.sign, a.contract.sign === 'Ditandatangani' ? 'ready' : 'sandbox')], ['Employee ID', a => a.emp ? link('hrd-roster' + qs({ emp: a.emp }), a.emp) : '—']], 'Belum ada penawaran yang diterima.')(params);
  const [a, top] = pick(params, 'hrd-rec-contract'); if (!a) return top; const c = a.contract;
  if (!c) return top + empty('Belum ada kontrak', 'Kontrak dibuat setelah kandidat menerima penawaran.', false);
  return top + card(`${c.id} · v${c.version} · ${esc(c.type)}`, table(['Field', 'Nilai'], [['Tanggal efektif', c.effective], ['Tanda tangan', chip(c.sign, c.sign === 'Ditandatangani' ? 'ready' : 'sandbox') + (c.signedAt ? ' · ' + c.signedAt : '')], ['Employee ID', a.emp ? link('hrd-roster' + qs({ emp: a.emp }), a.emp) : 'Dibuat setelah tanda tangan']]) +
    '<h3>Verifikasi dokumen</h3>' + table(['Dokumen', 'Status', 'Oleh', 'Aksi'], c.docs.map(d => [d.kind + ' (sintetis)', chip(d.status, d.status === 'Terverifikasi' ? 'ready' : 'sandbox'), esc(d.by || '—'), d.status !== 'Terverifikasi' ? `<button type="button" class="btn sm" data-action="hr:doc-verify" data-id="${a.id}" data-kind="${d.kind}">Verifikasi</button>` : '—'])) +
    (c.sign !== 'Ditandatangani' ? `<div class="actions"><button type="button" class="btn" data-action="hr:contract-sign" data-id="${a.id}">Tanda tangan (simulasi e-sign)</button><form class="inline-form" data-submit="hr:contract-revise"><input type="hidden" name="id" value="${a.id}"><input name="note" placeholder="Catatan revisi" aria-label="Catatan revisi"><button class="btn ghost sm">Revisi versi</button></form></div>` : '') +
    '<h3>Jejak kontrak</h3>' + table(['Waktu', 'Oleh', 'Catatan'], c.history.slice().reverse().map(x => [x.at, esc(x.by), esc(x.note)])) + '<p class="muted small">Penyimpanan dokumen & tanda tangan elektronik: NEW INTEGRATION REQUIRED.</p>');
}
/* NV11 Onboarding */
function onboard(params) {
  if (!params.id) return stageList('hrd-rec-onboard', 'Onboarding', a => a.emp, [['Employee ID', a => link('hrd-roster' + qs({ emp: a.emp }), a.emp)], ['Paket', a => a.onboarding ? link('hrd-task' + qs({ id: a.onboarding }), a.onboarding) : chip('Belum dibuat', 'sandbox')], ['Mulai', a => a.offer?.start || '—']], 'Belum ada kandidat yang dikonversi menjadi karyawan.')(params);
  const [a, top] = pick(params, 'hrd-rec-onboard'); if (!a) return top;
  const t = a.onboarding && hr().f3?.tasks.find(x => x.id === a.onboarding);
  const subs = t ? hr().f3.tasks.filter(x => x.parent === t.id) : [];
  return top + card('Paket onboarding HRD & Human Growth', t ? `<p>Kartu induk ${link('hrd-task' + qs({ id: t.id }), t.id)} · ${esc(t.source.label)} · tahap ${esc(t.stage)}</p>` + table(['Subtugas', 'Tim', 'PIC', 'Tenggat', 'Tahap'], subs.map(s => [link('hrd-task' + qs({ id: s.id }), s.id) + ' ' + esc(s.title), s.ws, esc(empName(s.pic)), s.due, chip(s.stage, s.stage === 'Selesai' ? 'ready' : 'planned')])) + '<p class="muted small">Tugas HRD (administrasi), HG (kompetensi & mentor) dan verifikasi Supervisor tampil di Planner F3.</p>'
    : a.emp && staff() ? `<button type="button" class="btn" data-action="hr:onboard-create" data-id="${a.id}">Buat paket onboarding</button><p class="muted small">Membuat kartu dari template Onboarding versi aktif. Mengulang membuka tugas yang sama.</p>` : '<p>Onboarding dibuat setelah kontrak ditandatangani.</p>');
}
/* NV12 Penempatan, Akun & Role */
function place(params) {
  if (!params.id) return stageList('hrd-rec-place', 'Penempatan', a => a.emp, [['Employee ID', a => link('hrd-roster' + qs({ emp: a.emp }), a.emp)], ['Status', a => a.placement ? chip(a.placement.status, a.placement.status === 'Aktif' ? 'ready' : 'planned') : chip('Menunggu persetujuan', 'sandbox')], ['Efektif', a => a.offer?.start || '—']], 'Belum ada karyawan baru dari rekrutmen.')(params);
  const [a, top] = pick(params, 'hrd-rec-place'); if (!a) return top;
  if (!a.emp) return top + empty('Belum ada profil', 'Penempatan setelah kontrak ditandatangani.', false);
  const h = hr(), pl = HR.placementOn(h, a.emp) || HR.upcomingOf(h, a.emp), sup = HR.supervisorOf(h, a.emp), acc = h.accounts.find(x => x.emp === a.emp);
  return top + card(`Penempatan ${a.emp}`, table(['Field', 'Nilai'], [['Outlet', esc(HR.locName(pl.location))], ['Posisi', esc(HR.pos(pl.position).name)], ['Shift', esc(HR2.scheduleOn(h, a.emp, pl.from)?.shift || '—')], ['Atasan', esc(empName(sup))], ['Tanggal efektif', pl.from], ['Tanggal bergabung aktual', a.placement?.joinedAt || (a.placement ? '—' : 'Menunggu persetujuan')], ['Assignment ID (F2)', pl.id], ['Akun', `${esc(acc?.role === 'ess' ? 'Karyawan (ESS)' : acc?.role || '—')} · workplace ESS + POS outlet`], ['Status', a.placement ? chip(a.placement.status, a.placement.status === 'Aktif' ? 'ready' : 'planned') + ` · disetujui ${esc(a.placement.approvedBy)}` : chip('Menunggu persetujuan', 'sandbox')]]) +
    (!a.placement && ['owner', 'hrd'].includes(role()) ? `<form class="workflow-form" data-submit="hr:place-approve"><input type="hidden" name="id" value="${a.id}"><label>Role akun<select name="accRole"><option value="ess">Karyawan (ESS)</option></select></label>${a.offer?.start && a.offer.start <= HR.TODAY ? `<label>Tanggal bergabung aktual<input type="date" name="joined" value="${esc(a.offer.start)}" min="${esc(a.offer.start)}" max="${esc(HR.TODAY)}" required></label>` : ''}<button class="btn">Setujui penempatan & akun</button></form>` : '') +
    `<p>${link('hrd-roster' + qs({ emp: a.emp }), 'Buka profil di Direktori')} · ${link('hrd-audit' + qs({ q: a.emp }), 'Audit')}</p><p class="muted small">Provisioning akun produksi: TO VERIFY (akun JAENS ERP). Preview mengubah role demo saja.</p>`);
}

/* ---------- sidebar & registrasi ---------- */
const items = H.PORTALS.HRD.items;
const set = (route, code, title) => { const it = items.find(i => i[0] === route); if (it) { it[2] = code; it[3] = 'ready'; it[4] = ''; if (title) it[1] = title; } };
set('hrd-recruit', 'F4-NV05'); set('hrd-rec-profile', 'F4-NV01', 'Profil · Karier'); set('hrd-rec-manage', 'F4-NV04'); set('hrd-rec-jobs', 'F4-NV04'); set('hrd-rec-candidates', 'F4-NV05');
/* NP-HAWK-HRD-F4-NV04-001 (3 Des 2026): Lowongan Pekerjaan disembunyikan dari sidebar (hide, bukan delete). Isinya sama dengan
   Manajemen Rekrutmen tab Lowongan; route #hrd-rec-jobs tetap aktif untuk tautan lama. */
items.find(i => i[0] === 'hrd-rec-jobs')[3] = 'hidden';
const ix = items.findIndex(i => i[0] === 'hrd-rec-candidates');
items.splice(ix + 1, 0, ['hrd-rec-schedule', 'Jadwal Interview', 'F4-NV07', 'ready', '', 'sub'], ['hrd-rec-interview', 'Manajemen Interview', 'F4-NV08', 'ready', '', 'sub'], ['hrd-rec-offer', 'Keputusan & Penawaran', 'F4-NV09', 'ready', '', 'sub'], ['hrd-rec-contract', 'Kontrak & Dokumen', 'F4-NV10', 'ready', '', 'sub'], ['hrd-rec-onboard', 'Onboarding', 'F4-NV11', 'ready', '', 'sub'], ['hrd-rec-place', 'Penempatan & Akun', 'F4-NV12', 'ready', '', 'sub'], ['hrd-career-job', 'Detail Lowongan', 'F4-NV02', 'hidden'], ['hrd-career-apply', 'Formulir Lamaran', 'F4-NV03', 'hidden']);
/* NP-HAWK-HRD-F4 Manajemen Interview v1.0 (9 Des 2026, PIC Harja): Jadwal Interview (F4-NV07) disembunyikan dari sidebar (hide, bukan delete).
   Route #hrd-rec-schedule tetap aktif lewat Kandidat ⋯ Undang/Lihat Jadwal Interview dan tab Jadwal di detail kandidat.
   Interview & Praktik (F4-NV08) berganti label sidebar menjadi Manajemen Interview; route, kode dan isi halaman tetap. */
items.find(i => i[0] === 'hrd-rec-schedule')[3] = 'hidden';
/* NP-HAWK-HRD-F4-Navigation-001 v1.0 (22 Des 2026, PIC Harja): sidebar Rekrutmen = 5 submenu. Kandidat berganti label menjadi
   Manajemen Kandidat (kode F4-NV05, route & judul tetap). Manajemen Interview (F4-NV08), Keputusan & Penawaran (F4-NV09) dan
   Kontrak & Dokumen (F4-NV10) disembunyikan dari sidebar (hide, bukan delete): route, halaman, data & histori tetap; fungsinya diakses
   per kandidat lewat Manajemen Kandidat ⋯ (NV05-004) dan tab Interview/Keputusan/Kontrak di Detail Kandidat. */
items.find(i => i[0] === 'hrd-rec-candidates')[1] = 'Manajemen Kandidat';
['hrd-rec-interview', 'hrd-rec-offer', 'hrd-rec-contract'].forEach(r => { items.find(i => i[0] === r)[3] = 'hidden'; });
Object.assign(H.PURPOSE, {
  'hrd-rec-profile': 'HRD: kelola profil & lowongan (Aktif/Tidak Aktif, tambah, edit). Role lain: pratinjau landing karier publik (karier.html).',
  'hrd-career-job': 'Tanggung jawab, kualifikasi, outlet, shift, tombol Lamar, tautan & kode kanal.',
  'hrd-career-apply': 'Formulir per posisi (Therapist/Receptionist berbeda), tinjau sebelum kirim, konfirmasi. Retry tidak membuat lamaran ganda.',
  'hrd-rec-manage': 'Kelola permintaan, pemenuhan kebutuhan tenaga kerja dan publikasi rekrutmen dalam satu halaman.',
  'hrd-rec-jobs': 'Daftar lowongan: status, versi kriteria, jumlah lamaran, tautan per kanal.',
  'hrd-recruit': 'Kelola rekap lamaran dan data kandidat mulai dari diundang interview hingga bergabung.',
  'hrd-rec-candidates': 'Kelola rekap lamaran dan data kandidat mulai dari diundang interview hingga bergabung.',
  'hrd-rec-schedule': 'Slot WITA, pewawancara, konfirmasi, Event ID kalender dan riwayat jadwal.',
  'hrd-rec-interview': 'Kelola jadwal dan kehadiran interview kandidat.',
  'hrd-rec-offer': 'Keputusan berbukti, penawaran, respons kandidat dan tanggal mulai.',
  'hrd-rec-contract': 'Versi kontrak, verifikasi KTP/foto, tanda tangan dan konversi ke Employee ID.',
  'hrd-rec-onboard': 'Paket onboarding HRD & HG sebagai kartu Planner F3.',
  'hrd-rec-place': 'Outlet, posisi, shift, atasan, tanggal efektif dan akun yang disetujui.'
});
H.SCREENS.push(...[['F4-NV01', 'Landing Karier', 'hrd-rec-profile'], ['F4-NV02', 'Detail Lowongan', 'hrd-career-job?id=VAC-2611-001'], ['F4-NV03', 'Formulir Lamaran', 'hrd-career-apply?id=VAC-2611-001'], ['F4-NV04', 'Manajemen Rekrutmen', 'hrd-rec-manage'], ['F4-NV05', 'Manajemen Kandidat', 'hrd-rec-candidates'], ['F4-NV06', 'Detail Kandidat & AI Screening', 'hrd-rec-candidates?id=APP-2611-0001'], ['F4-NV07', 'Jadwal Interview', 'hrd-rec-schedule'], ['F4-NV08', 'Manajemen Interview', 'hrd-rec-interview'], ['F4-NV09', 'Keputusan & Penawaran', 'hrd-rec-offer'], ['F4-NV10', 'Kontrak & Dokumen', 'hrd-rec-contract'], ['F4-NV11', 'Onboarding', 'hrd-rec-onboard'], ['F4-NV12', 'Penempatan & Akun', 'hrd-rec-place']].map(([c, t, r]) => [c, 'HRD · ' + t, 'HRD 4', r, 'ready', 'HRD, Recruiter, Supervisor, kandidat (publik)']));
const pipe = guard(pipeline);
register('hrd-recruit', pipe, () => 'Manajemen Kandidat');
register('hrd-rec-candidates', pipe, (p) => p.id ? 'Detail Kandidat & AI Screening' : 'Manajemen Kandidat'); H.REGISTRY['hrd-rec-candidates'].code = (p) => p.id ? 'F4-NV06' : 'F4-NV05';
register('hrd-rec-manage', guard(manage), (p) => p.tab === 'vac' ? 'Lowongan Pekerjaan' : 'Manajemen Rekrutmen');
register('hrd-rec-jobs', guard((p) => manage({ ...p, tab: 'vac' })), () => 'Lowongan Pekerjaan');
register('hrd-rec-schedule', guard(schedule), () => 'Jadwal Interview');
register('hrd-rec-interview', guard(interview), (p) => p.id ? 'Interview & Uji Praktik' : 'Manajemen Interview');
register('hrd-rec-offer', guard(offer), () => 'Keputusan & Penawaran');
register('hrd-rec-contract', guard(contract), () => 'Kontrak & Verifikasi Dokumen');
register('hrd-rec-onboard', guard(onboard), () => 'Onboarding HRD & Human Growth');
register('hrd-rec-place', guard(place), () => 'Penempatan, Akun & Role');
})();
