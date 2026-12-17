/* JAENS ERP · Portal HRD · F1-NV02 Master Organisasi P2 — Organization Assignment & Reporting Line
   (NP-HAWK-HRD-F1-NV02-002). Dirender di tab Master Organisasi (hrd-org.js) lewat H.ORG_UI. Data: hrd-org-p2-model.js.
   Kelola = org.manage (Manager HRD, Owner); role lain yang punya izin `org` hanya melihat. Reporting Line dan Structural
   Slot TIDAK memberi Role Access atau kewenangan approval (Q1, N6). DEMO MODE · bukan validasi keamanan backend. */
(() => {
const H = window.HL;
if (!H || typeof HR === 'undefined' || !HR.ORG || !HR.ORG.P2) return;
const { esc, num, table, card, metrics, qs } = H;
const O = HR.ORG, P = HR.ORG.P2;
const hr = () => { const h = HR.ensure(H.state); HR.EXT.ensure?.(h); P.ensure(h); return h; };
const role = () => H.prefs.role;
const can = (p) => HR.can(role(), p);
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const TONE = { Active: 'ready', Inactive: 'bad', Terjadwal: 'sandbox', OK: 'ready', Vacant: 'sandbox', 'Need Review': 'bad', active: 'ready', legacy: 'sandbox', review: 'bad' };
const st = (s) => chip(s, TONE[s] || '');
const clsChip = (c) => chip(P.CLS[c] || c, TONE[c] || '');
const PER = 10;
const href = (p) => `#hrd-org${qs({ tab: 'master', ...p })}`;
const nm = (id) => id ? O.nameOf(hr(), id) : '—';
const loc = (id) => id ? HR.locName(id) : '—';
const emp = (id) => { const p = hr().people.find(x => x.id === id); return p ? `${esc(p.name)} <small class="muted">${esc(id)}</small>` : esc(id || '—'); };
const back = (cat) => `<a class="btn ghost" href="${href({ cat })}">‹ Kembali ke daftar</a>`;
const LBL = { asg: 'Organization Assignment', line: 'Reporting Line' };
const pager = (keep, pg, pages) => `<div class="row hr-pager">${pg > 1 ? `<a class="btn ghost sm" href="${href({ ...keep, page: pg - 1 })}">‹ Sebelumnya</a>` : ''}${pg < pages ? `<a class="btn ghost sm" href="${href({ ...keep, page: pg + 1 })}">Berikutnya ›</a>` : ''}</div>`;
const sel = (name, label, opts, cur, all = 'Semua') => `<label>${esc(label)}<select name="${name}"><option value="">${esc(all)}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const masterOpts = (type, cur, activeOnly = true) => O.list(hr(), type).filter(x => !activeOnly || x.status === 'Active' || x.id === cur).map(x => [x.id, x.name]);
const locOpts = () => [[HR.HQ.id, HR.HQ.name], ...O.list(hr(), 'outlet').filter(o => o.status === 'Active').map(o => [o.id, o.name])];
const menu = (cat, x, del = true) => {
  const m = can('org.manage');
  const a = (act, label, show = true) => show ? `<a role="menuitem" href="${href({ cat, act, id: x.id })}">${esc(label)}</a>` : '';
  return `<details class="org-menu"><summary aria-label="Aksi ${esc(x.id)}" title="Aksi">⋮</summary><div class="org-menu-list" role="menu">${a('view', 'Lihat Detail')}${a('edit', 'Edit', m)}${a('hist', 'Lihat Histori')}${a('status', x.status === 'Inactive' ? 'Aktifkan kembali' : 'Nonaktifkan', m && !x.notYet)}${a('delete', 'Hapus', m && del)}</div></details>`;
};
const denied = () => `<section class="card hr-denied" role="alert"><h2>Akses ditolak</h2><p>Role demo <b>${esc(HR.roleDef(role()).label)}</b> tidak punya izin <b>${esc(HR.PERM_LABEL['org.manage'])}</b>. Pengelolaan Organization Assignment dan Reporting Line oleh Manager HRD dan Owner.</p></section>`;
const viewOnly = () => can('org.manage') ? '' : ' Role Anda hanya dapat melihat. Pengelolaan oleh Manager HRD dan Owner.';
const NOTE = '<p class="muted small">DEMO MODE · overlay terisolasi. Validasi berjalan di browser, bukan validasi keamanan backend. Structural Slot dan Reporting Line tidak mengubah Employee Placement, headcount, Role Access maupun kewenangan approval (Approval tetap mengikuti kebijakan APR-* existing).';
const histView = (cat, id, title) => {
  const rows = P.history(hr(), id);
  return card(`Histori ${esc(title)} · ${esc(id)} <small class="muted">read-only</small>`, (rows.length ? table(['Jenis perubahan', 'Data sebelum', 'Data sesudah', 'Effective Date', 'Changed By', 'Changed At'], rows.map(e => [esc(e.kind), esc(e.before || '—'), esc(e.after || '—'), esc(e.eff), esc(e.by), esc(e.at)])) : '<p>Belum ada perubahan sejak P2 diaktifkan.</p>') +
    `<p class="muted small">Histori sebelum P2 tersedia: ${chip('Data Unavailable', 'sandbox')}. Seed dibentuk dari data existing tanpa rekonstruksi fiktif.</p><div class="actions">${back(cat)}</div>`);
};
const impactDlg = (formId, rows) => `<dialog class="pk-dialog org-impact" data-org-dlg="${formId}" aria-labelledby="${formId}-imp-t"><h2 id="${formId}-imp-t">Impact Validation</h2>${table(['Item', 'Nilai'], rows)}<div class="actions"><button type="button" class="btn ghost" data-org-cancel>Batal</button><button type="button" class="btn" data-org-confirm="${formId}">Konfirmasi</button></div></dialog>`;

/* =================== Organization Assignment =================== */
function asgRow(h, a) { const hs = P.holders(h, a); return { ...a, hs, n: hs.length }; }
function asg(params) {
  if (params.act === 'new' || params.act === 'edit') return asgForm(params);
  if (params.act === 'view') return asgDetail(params.id);
  if (params.act === 'hist') return histView('asg', params.id, 'Organization Assignment');
  if (params.act === 'status' || params.act === 'delete') return asgConfirm(params);
  const h = hr(), all = P.asgList(h).map(a => asgRow(h, a));
  const f = { q: String(params.q || '').trim().toLowerCase(), bu: params.bu || '', loc: params.loc || '', dept: params.dept || '', pos: params.pos || '', kind: params.kind || '', cls: params.cls || '', st: params.st || '' };
  const rows = all.filter(a => (!f.bu || a.bu === f.bu) && (!f.loc || a.loc === f.loc) && (!f.dept || a.dept === f.dept) && (!f.pos || a.pos === f.pos) && (!f.kind || a.kind === f.kind) && (!f.cls || a.cls === f.cls || (f.cls === 'vacant' && a.kind === 'structural' && !a.n)) && (!f.st || a.status === f.st) &&
    (!f.q || `${a.id} ${a.label} ${nm(a.bu)} ${loc(a.loc)} ${nm(a.dept)} ${nm(a.pos)}`.toLowerCase().includes(f.q)));
  const pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(pages, Math.max(1, Number(params.page) || 1));
  const keep = { cat: 'asg', ...Object.fromEntries(Object.entries(params).filter(([k]) => ['q', 'bu', 'loc', 'dept', 'pos', 'kind', 'cls', 'st'].includes(k))) };
  const pl = all.filter(a => a.kind === 'placement'), sl = all.filter(a => a.kind === 'structural');
  return metrics([['Valid Active', num(pl.filter(a => a.cls === 'active' && a.status === 'Active').length), 'Dapat dipakai penempatan baru'], ['Legacy Placement', num(pl.filter(a => a.cls === 'legacy').length), 'Hanya penempatan existing'], ['Need Review', num(pl.filter(a => a.cls === 'review').length), 'Tinjau sebelum dipakai'], ['Structural Slot', num(sl.length), `${num(sl.filter(a => !a.n).length)} Vacant · tidak menambah headcount`]]) +
    `<form id="filters" class="filters org-filters" aria-label="Filter Organization Assignment"><input type="hidden" name="tab" value="master"><input type="hidden" name="cat" value="asg">
      <label>Cari<input name="q" value="${esc(params.q || '')}" placeholder="mis. Therapist" autocomplete="off"></label>
      ${sel('bu', 'Business Unit', masterOpts('bu', f.bu, false), f.bu)}${sel('loc', 'Outlet / Lokasi', locOpts(), f.loc)}${sel('dept', 'Department', masterOpts('dept', f.dept, false), f.dept)}${sel('pos', 'Position', masterOpts('pos', f.pos, false), f.pos)}
      ${sel('kind', 'Jenis', Object.entries(P.KIND), f.kind)}${sel('cls', 'Klasifikasi', [...Object.entries(P.CLS), ['vacant', 'Slot Vacant']], f.cls)}${sel('st', 'Status', [['Active', 'Active'], ['Inactive', 'Inactive'], ['Terjadwal', 'Terjadwal']], f.st, 'Semua status')}
      <button type="button" class="btn ghost" data-action="filter-reset">Reset</button>
      ${can('org.manage') ? `<a class="btn org-add" href="${href({ cat: 'asg', act: 'new' })}">(+) Tambah Assignment</a>` : ''}</form>` +
    card(`Organization Assignment · ${num(rows.length)} data · halaman ${pg} dari ${pages}`, rows.length ? table(['ID', 'Jenis', 'Business Unit', 'Outlet / Lokasi', 'Department', 'Position / Slot', 'Klasifikasi', 'Karyawan / Pemegang', 'Status', 'Aksi'],
      rows.slice((pg - 1) * PER, pg * PER).map(a => [esc(a.id), esc(P.KIND[a.kind]), esc(nm(a.bu)), esc(loc(a.loc)), esc(nm(a.dept)), a.kind === 'structural' ? `<b>${esc(a.label)}</b><br><small class="muted">${esc(nm(a.pos))} · ${num(a.slots)} slot</small>` : esc(nm(a.pos)),
        a.kind === 'placement' ? clsChip(a.cls) : chip('Slot Struktur', ''), a.kind === 'structural' ? (a.n ? a.hs.map(emp).join(', ') : chip('Vacant', 'sandbox')) : num(a.n), st(a.status) + (a.scheduled ? ' ' + chip('Perubahan terjadwal', 'sandbox') : ''), menu('asg', a, !a.seed)]), 'org-table') + pager(keep, pg, pages)
      : `<div class="hr-empty"><p>Tidak ada Assignment untuk filter ini.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></div>`) +
    `${NOTE} Penempatan baru (perubahan penempatan, tambah karyawan, impor, konversi kandidat) hanya menerima Assignment <b>Valid Active</b>.${viewOnly()}</p>`;
}
function asgForm(params) {
  if (!can('org.manage')) return denied();
  const h = hr(), x = params.act === 'edit' ? P.asgList(h).find(a => a.id === params.id) : null;
  if (params.act === 'edit' && !x) return card('Assignment tidak ditemukan', back('asg'));
  const kind = x ? x.kind : (params.kind === 'structural' ? 'structural' : 'placement');
  const n = x ? P.holders(h, x).length : 0, lock = x && n;
  const opt = (name, label, opts, cur) => `<label>${esc(label)} <b aria-hidden="true">*</b><select name="${name}" required ${lock ? 'disabled' : ''}><option value="">Pilih ${esc(label)}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>${lock ? `<input type="hidden" name="${name}" value="${esc(cur)}">` : ''}`;
  const dlg = n ? impactDlg('org-asg-form', [['Assignment', esc(x.id)], ['Karyawan / pemegang terkait', num(n)], ['Dampak', 'Kombinasi tidak dapat diganti selama dipakai. Employee Placement, headcount, payroll dan histori tidak berubah.']]) : '';
  return card(x ? `Edit Organization Assignment · ${esc(x.id)}` : 'Tambah Organization Assignment',
    `${x ? '' : `<p class="row"><a class="btn ${kind === 'placement' ? '' : 'ghost'} sm" href="${href({ cat: 'asg', act: 'new', kind: 'placement' })}">Assignment Penempatan</a> <a class="btn ${kind === 'structural' ? '' : 'ghost'} sm" href="${href({ cat: 'asg', act: 'new', kind: 'structural' })}">Structural Slot</a></p>`}
    <form id="org-asg-form" class="workflow-form org-form" data-submit="hr:org-asg-save" data-after="${esc('hrd-org?tab=master&cat=asg&act=view&id={id}')}"${dlg ? ' data-org-impact="1"' : ''}>
      <input type="hidden" name="kind" value="${kind}">${x ? `<input type="hidden" name="id" value="${x.id}">` : ''}<input type="hidden" name="confirm" value="">
      ${opt('bu', 'Business Unit', masterOpts('bu', x && x.bu), x && x.bu)}${opt('loc', 'Outlet / Lokasi', locOpts(), x && x.loc)}${opt('dept', 'Department', masterOpts('dept', x && x.dept), x && x.dept)}${opt('pos', 'Position', masterOpts('pos', x && x.pos), x && x.pos)}
      ${kind === 'placement' ? `<label>Klasifikasi<select name="cls">${Object.entries(P.CLS).map(([k, l]) => `<option value="${k}" ${k === (x ? x.cls : 'active') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><small class="muted">Hanya Valid Active yang dapat dipakai penempatan baru.</small></label>`
        : `<label>Label slot <b aria-hidden="true">*</b><input name="label" value="${esc(x ? x.label : '')}" required minlength="2" maxlength="60" placeholder="mis. Spa Supervisor — Center"></label><label>Jumlah slot<input type="number" name="slots" min="1" max="50" value="${x ? x.slots : 1}"></label><p class="muted small">Structural Slot bukan Role Access dan tidak menambah headcount. Pemegang mengikuti Employee Placement${x && x.holder === 'leads' ? ' (field leads existing)' : ''}.</p>`}
      <label>Catatan<input name="note" value="${esc(x ? x.note || '' : '')}" maxlength="200" autocomplete="off"></label>
      <label>Effective Date <b aria-hidden="true">*</b><input type="date" name="eff" value="${HR.TODAY}" min="${HR.TODAY}" required></label>
      <p class="muted small">Business Unit wajib; Outlet harus sesuai Business Unit (Office hanya Corporate). Kombinasi aktif yang sama ditolak. ${x ? 'Perubahan disimpan sebagai versi baru.' : ''}</p>
      <div class="actions"><button class="btn">Simpan</button>${back('asg')}</div></form>${dlg}`);
}
function asgDetail(id) {
  const h = hr(), x = P.asgList(h).find(a => a.id === id); if (!x) return card('Assignment tidak ditemukan', back('asg'));
  const hs = P.holders(h, x), it = P.getAsg(h, id), vs = P.versions(it);
  return card(`${esc(x.label || nm(x.pos))} · ${esc(id)}`, table(['Field', 'Nilai'], [['ID (tetap)', esc(id)], ['Jenis', esc(P.KIND[x.kind])], ['Business Unit', esc(nm(x.bu))], ['Outlet / Lokasi', esc(loc(x.loc))], ['Department', esc(nm(x.dept))], ['Position', esc(nm(x.pos))],
    ...(x.kind === 'placement' ? [['Klasifikasi', clsChip(x.cls)], ['Karyawan (Employee Placement aktual)', num(hs.length)]] : [['Label slot', esc(x.label)], ['Jumlah slot', num(x.slots)], ['Pemegang', hs.length ? hs.map(emp).join(', ') : chip('Vacant', 'sandbox')], ['Aturan pemegang', x.holder === 'leads' ? 'Field leads existing (penempatan aktual tetap Corporate · Operations)' : 'Employee Placement pada Outlet/Lokasi ini']]),
    ['Catatan', esc(x.note || '—')], ['Status', st(x.status)], ['Effective Date versi aktif', x.eff === '2000-01-01' ? 'Data existing (sebelum histori tersedia)' : esc(x.eff)], ['Created By / At', `${esc(it.createdBy)} · ${esc(it.createdAt)}`], ['Updated By / At', `${esc(vs[vs.length - 1].by)} · ${esc(vs[vs.length - 1].at)}`]]) +
    `<div class="actions">${back('asg')}<a class="btn ghost" href="${href({ cat: 'asg', act: 'hist', id })}">Lihat Histori</a>${can('org.manage') ? `<a class="btn" href="${href({ cat: 'asg', act: 'edit', id })}">Edit</a>` : ''}</div>`);
}
function asgConfirm(params) {
  if (!can('org.manage')) return denied();
  const h = hr(), x = P.asgList(h).find(a => a.id === params.id); if (!x) return card('Assignment tidak ditemukan', back('asg'));
  const n = P.holders(h, x).length, del = params.act === 'delete', to = x.status === 'Inactive' ? 'Active' : 'Inactive';
  const lines = P.lineList(h).filter(l => l.status === 'Active' && l.to && l.to.t === 'slot' && l.to.ref === x.id).length;
  const reason = del ? (x.seed ? 'Assignment hasil klasifikasi data existing (P13). Gunakan Nonaktifkan bila tidak lagi dipakai.' : n || lines ? `Assignment dipakai ${n} karyawan${lines ? ` dan ${lines} Reporting Line` : ''} (P03).` : '') : to === 'Inactive' && (n || lines) ? `Masih dipakai ${n} karyawan${lines ? ` dan ${lines} Reporting Line` : ''} (P05).` : '';
  const title = del ? 'Hapus' : to === 'Inactive' ? 'Nonaktifkan' : 'Aktifkan kembali';
  const info = table(['Item', 'Nilai'], [['Assignment', `${esc(x.label || nm(x.pos))} · ${esc(x.id)}`], ['Karyawan / pemegang terkait', num(n)], ['Reporting Line terkait', num(lines)]]);
  if (reason) return `<section class="card hr-denied org-blocked" role="alert"><h2>${esc(title)} ditolak</h2><p>${reason}</p>${info}<div class="actions">${back('asg')}</div></section>`;
  return `<section class="card hr-confirm" role="alertdialog" aria-labelledby="org-cf-t"><h2 id="org-cf-t">${esc(title)} ${esc(x.id)}?</h2>${info}
    <form class="workflow-form" data-submit="hr:${del ? 'org-asg-delete' : 'org-asg-status'}" data-after="${esc('hrd-org?tab=master&cat=asg')}"><input type="hidden" name="id" value="${x.id}">${del ? '' : `<input type="hidden" name="to" value="${to}"><label>Effective Date<input type="date" name="eff" value="${HR.TODAY}" min="${HR.TODAY}" required></label>`}
    <div class="actions"><a class="btn ghost" href="${href({ cat: 'asg' })}">Batal</a><button class="btn">Konfirmasi ${esc(title)}</button></div></form></section>`;
}

/* =================== Reporting Line =================== */
const targetTxt = (to) => P.toTxt(hr(), to);
const srcTxt = (l) => l.emp ? emp(l.emp) : esc(nm(l.pos));
function line(params) {
  if (params.act === 'new' || params.act === 'edit') return lineForm(params);
  if (params.act === 'view') return lineDetail(params.id);
  if (params.act === 'hist') return histView('line', params.id, 'Reporting Line');
  if (params.act === 'status' || params.act === 'delete') return lineConfirm(params);
  const h = hr(), res = P.summaryAll(h), v = params.v === 'emp' ? 'emp' : 'cfg';
  const cfg = P.lineList(h);
  const used = (l) => res.filter(r => r.line === l.id).length;
  const fn = cfg.filter(l => l.kind === 'functional' && l.status === 'Active');
  const tabs = `<p class="row org-subtabs"><a class="btn ${v === 'cfg' ? '' : 'ghost'} sm" href="${href({ cat: 'line' })}" ${v === 'cfg' ? 'aria-current="page"' : ''}>Konfigurasi</a> <a class="btn ${v === 'emp' ? '' : 'ghost'} sm" href="${href({ cat: 'line', v: 'emp' })}" ${v === 'emp' ? 'aria-current="page"' : ''}>Hasil per karyawan</a></p>`;
  const top = metrics([['Direct OK', num(res.filter(r => r.status === 'OK').length), 'karyawan dengan atasan valid / posisi tertinggi'], ['Vacant', num(res.filter(r => r.status === 'Vacant').length), 'slot atasan belum terisi'], ['Need Review', num(res.filter(r => r.status === 'Need Review').length), 'konfigurasi tidak valid / ambigu / self'], ['Override & Functional', `${num(cfg.filter(l => l.kind === 'override' && l.status === 'Active').length)} · ${num(fn.length)}`, 'Manual Override · Functional aktif']]);
  const q = String(params.q || '').trim().toLowerCase();
  if (v === 'emp') {
    const P0 = (e) => HR.placementOn(h, e) || HR.upcomingOf(h, e) || {};
    const rows = res.map(r => ({ ...r, pl: P0(r.emp), p: h.people.find(x => x.id === r.emp) })).filter(r => (!params.bu || r.pl.entity === params.bu) && (!params.loc || r.pl.location === params.loc) && (!params.mode || r.mode === params.mode) && (!params.rs || r.status === params.rs) &&
      (!q || `${r.emp} ${r.p.name} ${nm(r.pl.position)}`.toLowerCase().includes(q)));
    const pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(pages, Math.max(1, Number(params.page) || 1));
    const keep = { cat: 'line', v: 'emp', ...Object.fromEntries(Object.entries(params).filter(([k]) => ['q', 'bu', 'loc', 'mode', 'rs'].includes(k))) };
    return tabs + top + `<form id="filters" class="filters org-filters" aria-label="Filter hasil Reporting Line"><input type="hidden" name="tab" value="master"><input type="hidden" name="cat" value="line"><input type="hidden" name="v" value="emp">
      <label>Cari karyawan<input name="q" value="${esc(params.q || '')}" placeholder="nama / Employee ID / posisi" autocomplete="off"></label>
      ${sel('bu', 'Business Unit', masterOpts('bu', params.bu, false), params.bu || '')}${sel('loc', 'Outlet / Lokasi', locOpts(), params.loc || '')}${sel('mode', 'Mode', [['Automatic', 'Automatic'], ['Manual', 'Manual Override'], ['Legacy', 'Legacy fallback']], params.mode || '')}${sel('rs', 'Status', [['OK', 'OK'], ['Vacant', 'Vacant'], ['Need Review', 'Need Review']], params.rs || '')}
      <button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>` +
      card(`Hasil Reporting Line · ${num(rows.length)} karyawan · halaman ${pg} dari ${pages}`, rows.length ? table(['Karyawan', 'Position', 'Outlet / Lokasi', 'Direct Reporting', 'Mode', 'Status', 'Functional Reporting'], rows.slice((pg - 1) * PER, pg * PER).map(r => [emp(r.emp), esc(nm(r.pl.position)), esc(loc(r.pl.location)), r.boss ? emp(r.boss) : r.top ? '<span class="muted">Posisi tertinggi</span>' : `<span class="muted">${esc(r.why || '—')}</span>`, esc(r.mode), st(r.status), r.functional.length ? r.functional.map(f => emp(f.boss)).join(', ') : '—']), 'org-table') + pager(keep, pg, pages)
        : `<div class="hr-empty"><p>Tidak ada karyawan untuk filter ini.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></div>`) + `${NOTE}${viewOnly()}</p>`;
  }
  const rows = cfg.map(l => ({ ...l, n: used(l) })).filter(l => (!params.kind || l.kind === params.kind) && (!params.st || l.status === params.st) && (!q || `${l.id} ${nm(l.pos)} ${l.emp} ${(h.people.find(p => p.id === l.emp) || {}).name || ''} ${targetTxt(l.to)}`.toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(pages, Math.max(1, Number(params.page) || 1));
  const keep = { cat: 'line', ...Object.fromEntries(Object.entries(params).filter(([k]) => ['q', 'kind', 'st'].includes(k))) };
  const lstat = (l) => { const rs = res.filter(r => r.line === l.id); const nv = rs.filter(r => r.status === 'Vacant').length, nr = rs.filter(r => r.status === 'Need Review').length; return nr ? st('Need Review') : nv ? st('Vacant') : rs.length || l.kind === 'functional' ? st('OK') : chip('Belum dipakai', ''); };
  return tabs + top + `<form id="filters" class="filters org-filters" aria-label="Filter Reporting Line"><input type="hidden" name="tab" value="master"><input type="hidden" name="cat" value="line">
      <label>Cari<input name="q" value="${esc(params.q || '')}" placeholder="posisi / karyawan / atasan" autocomplete="off"></label>
      ${sel('kind', 'Jenis', Object.entries(P.LKIND), params.kind || '')}${sel('st', 'Status', [['Active', 'Active'], ['Inactive', 'Inactive'], ['Terjadwal', 'Terjadwal']], params.st || '', 'Semua status')}
      <button type="button" class="btn ghost" data-action="filter-reset">Reset</button>
      ${can('org.manage') ? `<a class="btn org-add" href="${href({ cat: 'line', act: 'new' })}">(+) Tambah Reporting Line</a>` : ''}</form>` +
    card(`Konfigurasi Reporting Line · ${num(rows.length)} data · halaman ${pg} dari ${pages}`, rows.length ? table(['ID', 'Jenis', 'Position / Karyawan', 'Atasan', 'Karyawan terkait', 'Hasil', 'Effective Date', 'Status', 'Aksi'],
      rows.slice((pg - 1) * PER, pg * PER).map(l => [esc(l.id), esc(P.LKIND[l.kind]), srcTxt(l), esc(targetTxt(l.to)), l.kind === 'functional' ? '—' : num(l.n), lstat(l), l.eff === '2000-01-01' ? '<span class="muted">existing</span>' : esc(l.eff), st(l.status) + (l.scheduled ? ' ' + chip('Perubahan terjadwal', 'sandbox') : ''), menu('line', l, !l.seed)]), 'org-table') + pager(keep, pg, pages)
      : `<div class="hr-empty"><p>Tidak ada Reporting Line untuk filter ini.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></div>`) +
    `${NOTE} Default Position (Automatic) mengikuti pemegang jabatan yang sah pada tanggal efektif; Manual Individual Override hanya untuk karyawan tertentu; Functional tidak menggantikan Direct dan tidak memberi akses/approval.${viewOnly()}</p>`;
}
function lineForm(params) {
  if (!can('org.manage')) return denied();
  const h = hr(), x = params.act === 'edit' ? P.lineList(h).find(l => l.id === params.id) : null;
  if (params.act === 'edit' && !x) return card('Reporting Line tidak ditemukan', back('line'));
  const kind = x ? x.kind : (P.LKIND[params.kind] ? params.kind : 'override');
  const to = x ? x.to : { t: kind === 'functional' ? 'emp' : 'pos' };
  const people = h.people.filter(p => HR.placementOn(h, p.id) || HR.upcomingOf(h, p.id)).map(p => { const pl = HR.placementOn(h, p.id) || HR.upcomingOf(h, p.id); return [p.id, `${p.name} · ${p.id} · ${nm(pl.position)} · ${loc(pl.location)}`]; });
  const posO = masterOpts('pos', x && x.pos), slots = P.asgList(h).filter(a => a.kind === 'structural' && a.status === 'Active').map(a => [a.id, a.label]);
  const s = (name, opts, cur, ph) => `<select name="${name}"><option value="">${esc(ph)}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const src = kind === 'default' ? `<label>Position <b aria-hidden="true">*</b>${x ? `<input type="hidden" name="pos" value="${esc(x.pos)}"><b>${esc(nm(x.pos))}</b>` : s('pos', posO, '', 'Pilih Position')}</label>`
    : kind === 'override' ? `<label>Karyawan <b aria-hidden="true">*</b>${x ? `<input type="hidden" name="emp" value="${esc(x.emp)}"><b>${emp(x.emp)}</b>` : s('emp', people, '', 'Pilih karyawan')}</label>`
    : `<label>Position (opsional)${s('pos', posO, x && x.pos, '— tidak per Position —')}</label><label>atau Karyawan (opsional)${s('emp', people, x && x.emp, '— tidak per karyawan —')}</label>`;
  return card(x ? `Edit Reporting Line · ${esc(x.id)}` : 'Tambah Reporting Line',
    `${x ? '' : `<p class="row">${Object.entries(P.LKIND).map(([k, l]) => `<a class="btn ${k === kind ? '' : 'ghost'} sm" href="${href({ cat: 'line', act: 'new', kind: k })}">${esc(l)}</a>`).join(' ')}</p>`}
    <form id="org-line-form" class="workflow-form org-form" data-submit="hr:org-line-save" data-after="${esc('hrd-org?tab=master&cat=line&act=view&id={id}')}">
      <input type="hidden" name="kind" value="${kind}">${x ? `<input type="hidden" name="id" value="${x.id}">` : ''}
      ${src}
      <fieldset class="org-target"><legend>${kind === 'functional' ? 'Atasan fungsional' : 'Direct Reporting ke'}</legend>
        <label>Jenis atasan<select name="toT">${[...(kind === 'functional' ? [] : [['top', 'Posisi tertinggi (tanpa atasan)']]), ['pos', 'Pemegang Position'], ['slot', 'Structural Slot'], ['emp', 'Karyawan tertentu']].map(([v, l]) => `<option value="${v}" ${v === to.t ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label>Position atasan${s('toPos', masterOpts('pos', to.t === 'pos' ? to.ref : ''), to.t === 'pos' ? to.ref : '', 'Pilih Position')}</label>
        <label>Cakupan pemegang${s('toMatch', [['outlet', 'Outlet yang sama'], ['dept', 'Department yang sama'], ['any', 'Siapa pun (satu pemegang)']], to.match || 'any', 'Pilih cakupan')}</label>
        <label>Structural Slot${s('toSlot', slots, to.t === 'slot' ? to.ref : '', 'Pilih slot')}</label>
        <label>Karyawan atasan${s('toEmp', people, to.t === 'emp' ? to.ref : '', 'Pilih karyawan')}</label>
        <small class="muted">Isi field sesuai Jenis atasan. Atasan dipilih dari pemegang jabatan yang sah pada tanggal efektif, bukan dari kesamaan nama.</small></fieldset>
      <label>Catatan<input name="note" value="${esc(x ? x.note || '' : '')}" maxlength="200" autocomplete="off"></label>
      <label>Effective Date <b aria-hidden="true">*</b><input type="date" name="eff" value="${HR.TODAY}" min="${HR.TODAY}" required></label>
      ${kind === 'functional' ? '' : '<label class="check"><input type="checkbox" name="confirm" value="1"> Saya sudah meninjau Impact Validation (jumlah karyawan yang berganti atasan ditampilkan bila belum dicentang)</label>'}
      <p class="muted small">Self Reporting, Circular Reporting dan periode efektif yang bertentangan ditolak. Perubahan Reporting Line tidak mengubah kewenangan approval (APR-* tetap).</p>
      <div class="actions"><button class="btn">Simpan</button>${back('line')}</div></form>`);
}
function lineDetail(id) {
  const h = hr(), x = P.lineList(h).find(l => l.id === id); if (!x) return card('Reporting Line tidak ditemukan', back('line'));
  const it = P.getLine(h, id), vs = P.versions(it), rs = P.summaryAll(h).filter(r => r.line === id || (x.kind === 'functional' && r.functional.some(f => f.id === id)));
  return card(`${esc(P.LKIND[x.kind])} · ${esc(id)}`, table(['Field', 'Nilai'], [['ID (tetap)', esc(id)], ['Jenis', esc(P.LKIND[x.kind])], [x.emp ? 'Karyawan' : 'Position', srcTxt(x)], ['Atasan', esc(targetTxt(x.to))], ['Catatan', esc(x.note || '—')], ['Status', st(x.status)], ['Effective Date versi aktif', x.eff === '2000-01-01' ? 'Konfigurasi existing (meniru aturan legacy)' : esc(x.eff)], ['Created By / At', `${esc(it.createdBy)} · ${esc(it.createdAt)}`], ['Updated By / At', `${esc(vs[vs.length - 1].by)} · ${esc(vs[vs.length - 1].at)}`]]) +
    `<h3>Karyawan terkait · ${num(rs.length)}</h3>${rs.length ? table(['Karyawan', 'Atasan', 'Status'], rs.slice(0, 20).map(r => { const f = x.kind === 'functional' ? r.functional.find(y => y.id === id) : r; return [emp(r.emp), f && f.boss ? emp(f.boss) : f && f.top ? 'Posisi tertinggi' : esc((f && f.why) || '—'), st(x.kind === 'functional' ? 'OK' : r.status)]; })) + (rs.length > 20 ? `<p class="muted small">+${num(rs.length - 20)} karyawan lain · lihat Hasil per karyawan.</p>` : '') : '<p class="muted">Belum ada karyawan yang memakai konfigurasi ini pada tanggal hari ini.</p>'}` +
    `<div class="actions">${back('line')}<a class="btn ghost" href="${href({ cat: 'line', act: 'hist', id })}">Lihat Histori</a>${can('org.manage') ? `<a class="btn" href="${href({ cat: 'line', act: 'edit', id })}">Edit</a>` : ''}</div>`);
}
function lineConfirm(params) {
  if (!can('org.manage')) return denied();
  const h = hr(), x = P.lineList(h).find(l => l.id === params.id); if (!x) return card('Reporting Line tidak ditemukan', back('line'));
  const del = params.act === 'delete', to = x.status === 'Inactive' ? 'Active' : 'Inactive', title = del ? 'Hapus' : to === 'Inactive' ? 'Nonaktifkan' : 'Aktifkan kembali';
  const it = P.getLine(h, x.id), n = P.summaryAll(h).filter(r => r.line === x.id).length;
  const reason = del ? (x.seed ? 'Konfigurasi default existing (P13). Gunakan Nonaktifkan atau Edit.' : it.v.some(c => c.eff <= HR.TODAY && c.status === 'Active') ? 'Reporting Line sudah pernah berlaku (P03). Gunakan Nonaktifkan agar histori tetap ada.' : '') : '';
  const info = table(['Item', 'Nilai'], [['Reporting Line', `${esc(P.LKIND[x.kind])} · ${esc(x.id)}`], ['Atasan', esc(targetTxt(x.to))], ['Karyawan terkait', num(n)]]);
  if (reason) return `<section class="card hr-denied org-blocked" role="alert"><h2>${esc(title)} ditolak</h2><p>${reason}</p>${info}<div class="actions">${back('line')}</div></section>`;
  return `<section class="card hr-confirm" role="alertdialog" aria-labelledby="org-cf-t"><h2 id="org-cf-t">${esc(title)} ${esc(x.id)}?</h2>${info}
    <form class="workflow-form" data-submit="hr:${del ? 'org-line-delete' : 'org-line-status'}" data-after="${esc('hrd-org?tab=master&cat=line')}"><input type="hidden" name="id" value="${x.id}">${del ? '' : `<input type="hidden" name="to" value="${to}"><label>Effective Date<input type="date" name="eff" value="${HR.TODAY}" min="${HR.TODAY}" required></label>${n && x.kind !== 'functional' ? `<label class="check"><input type="checkbox" name="confirm" value="1"> Konfirmasi Impact Validation: ${num(n)} karyawan memakai konfigurasi ini</label>` : ''}`}
    <p class="muted small">${to === 'Inactive' && x.kind !== 'functional' ? 'Karyawan terkait kembali ke konfigurasi default / fallback legacy dan ditandai sesuai statusnya. Approval tidak berubah.' : ''}</p>
    <div class="actions"><a class="btn ghost" href="${href({ cat: 'line' })}">Batal</a><button class="btn">Konfirmasi ${esc(title)}</button></div></form></section>`;
}

H.ORG_UI = { asg, line };
})();
