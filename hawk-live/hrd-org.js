/* JAENS ERP · Portal HRD · F1-NV02 Struktur Organisasi — tab & Master Organisasi (NP-HAWK-HRD-F1-NV02-001 · P1).
   Satu submenu (Pengaturan → Struktur Organisasi) dengan tab: Hierarki Organisasi (drill-down existing dipertahankan),
   Organization Chart (dibangun P4) dan Master Organisasi (P1: Business Unit, Outlet, Department, Position;
   Organization Assignment & Reporting Line dibangun P2). Data: hrd-org-model.js (HR.ORG, overlay hr.org). DEMO MODE. */
(() => {
const H = window.HL;
if (!H || typeof HR === 'undefined' || !HR.ORG) return;
const { esc, num, table, card, metrics, qs } = H;
const O = HR.ORG;
const hr = () => { const h = HR.ensure(H.state); HR.EXT.ensure?.(h); O.ensure(h); return h; };
const role = () => H.prefs.role;
const can = (p) => HR.can(role(), p);
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const STATUS = { Active: ['Active', 'ready'], Inactive: ['Inactive', 'bad'], Terjadwal: ['Terjadwal', 'sandbox'] };
const st = (s) => chip(...(STATUS[s] || [s]));
const NA = chip('Data Unavailable', 'sandbox');
/* P2 (NP-HAWK-HRD-F1-NV02-002): Organization Assignment & Reporting Line aktif bila hrd-org-p2.js dimuat (H.ORG_UI) */
const CATS = [['bu', 'Business Unit'], ['outlet', 'Outlet'], ['dept', 'Department'], ['pos', 'Position'], ['asg', 'Organization Assignment', 'P2'], ['line', 'Reporting Line', 'P2']];
const phase = (c) => c[2] && !(H.ORG_UI && H.ORG_UI[c[0]]) ? c[2] : '';
const TABS = [['hier', 'Hierarki Organisasi'], ['chart', 'Organization Chart', 'P4'], ['master', 'Master Organisasi']];
const PER = 10;
const href = (p) => `#hrd-org${qs(p)}`;
const prev = H.REGISTRY['hrd-org'];

/* ---------- tab ---------- */
function tabBar(cur) {
  return `<nav class="tabs org-tabs" aria-label="Struktur Organisasi">${TABS.map(([k, l, ph]) => ph ? `<span class="tab disabled" aria-disabled="true" title="Dibangun pada fase ${ph}">${esc(l)} <small>(${ph})</small></span>` : `<a class="tab${k === cur ? ' on' : ''}" href="${href({ tab: k })}" ${k === cur ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>`;
}
function page(params) {
  const tab = params.tab === 'master' ? 'master' : 'hier';
  if (tab === 'hier') { const p = { ...params }; delete p.tab; return tabBar('hier') + prev(p); }
  return tabBar('master') + master(params);
}

/* ---------- Master Organisasi ---------- */
const nameOf = (id) => id ? O.nameOf(hr(), id) : '—';
function cols(cat) {
  const h = hr();
  const r = (x) => O.refs(h, x.id);
  const outlets = (x) => O.list(h, 'outlet').filter(o => (o.rel || {}).bu === x.id && o.status === 'Active').length;
  return {
    bu: [['Kode', x => esc(x.code)], ['Nama Business Unit', x => esc(x.name)], ['Jumlah Outlet', x => num(outlets(x))], ['Jumlah Karyawan', x => { const k = r(x); return k.dataUnavailable ? NA : num(k.employees); }]],
    outlet: [['Kode', x => esc(x.code)], ['Nama Outlet', x => esc(x.name)], ['Business Unit', x => esc(nameOf((x.rel || {}).bu))], ['Jumlah Karyawan', x => num(r(x).employees)]],
    dept: [['Kode', x => esc(x.code)], ['Nama Department', x => esc(x.name)], ['Jumlah Assignment', x => num(r(x).assignments)]],
    pos: [['Kode', x => esc(x.code)], ['Nama Position', x => esc(x.name)], ['Jumlah Assignment', x => { const k = r(x); return k.employees ? num(k.assignments) : `${num(k.assignments)} ${chip('Vacant', 'sandbox')}`; }]]
  }[cat];
}
function menu(cat, x) {
  const m = can('org.manage');
  const a = (act, label, show = true) => show ? `<a role="menuitem" href="${href({ tab: 'master', cat, act, id: x.id })}">${esc(label)}</a>` : '';
  return `<details class="org-menu"><summary aria-label="Aksi ${esc(x.name)}" title="Aksi">⋮</summary><div class="org-menu-list" role="menu">${a('view', 'Lihat Detail')}${a('edit', 'Edit', m)}${a('hist', 'Lihat Histori')}${a('status', x.status === 'Inactive' ? 'Aktifkan kembali' : 'Nonaktifkan', m && !x.notYet)}${a('delete', 'Hapus', m)}</div></details>`;
}
function catBar(cur) {
  return `<nav class="tabs org-cats" aria-label="Kategori Master Organisasi">${CATS.map(c => [c[0], c[1], phase(c)]).map(([k, l, ph]) => ph ? `<span class="tab disabled" aria-disabled="true" title="Dibangun pada fase ${ph}">${esc(l)} <small>(${ph})</small></span>` : `<a class="tab${k === cur ? ' on' : ''}" href="${href({ tab: 'master', cat: k })}" ${k === cur ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>`;
}
function master(params) {
  const cat = CATS.some(c => c[0] === params.cat && !phase(c)) ? params.cat : 'bu';
  const label = CATS.find(c => c[0] === cat)[1];
  if (H.ORG_UI && H.ORG_UI[cat]) return catBar(cat) + H.ORG_UI[cat](params);
  if (params.act === 'new' || params.act === 'edit') return catBar(cat) + form(cat, params);
  if (params.act === 'view') return catBar(cat) + detail(cat, params.id);
  if (params.act === 'hist') return catBar(cat) + hist(cat, params.id);
  if (params.act === 'status' || params.act === 'delete') return catBar(cat) + confirmBox(cat, params);
  const h = hr(), all = O.list(h, cat);
  const q = String(params.q || '').trim().toLowerCase(), sf = ['Active', 'Inactive', 'Terjadwal'].includes(params.st) ? params.st : '';
  const rows = all.filter(x => (!sf || x.status === sf) && (!q || `${x.code} ${x.name} ${x.id}`.toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(pages, Math.max(1, Number(params.page) || 1));
  const c = cols(cat);
  const keep = { tab: 'master', cat, q: params.q, st: params.st };
  return catBar(cat) +
    metrics([[`Total ${label}`, num(all.length), 'Master Global'], ['Active', num(all.filter(x => x.status === 'Active').length), 'Dapat dipakai penempatan baru'], ['Inactive', num(all.filter(x => x.status === 'Inactive').length), 'Tetap tampil di histori'], ['Terjadwal', num(all.filter(x => x.notYet || x.scheduled).length), 'Berlaku sesuai Effective Date']]) +
    `<form id="filters" class="filters org-filters" aria-label="Filter ${esc(label)}"><input type="hidden" name="tab" value="master"><input type="hidden" name="cat" value="${cat}">
      <label>Cari kode / nama<input name="q" value="${esc(params.q || '')}" placeholder="mis. Corporate" autocomplete="off"></label>
      <label>Status<select name="st"><option value="">Semua status</option>${['Active', 'Inactive', 'Terjadwal'].map(s => `<option value="${s}" ${s === sf ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <button type="button" class="btn ghost" data-action="filter-reset">Reset</button>
      ${can('org.manage') ? `<a class="btn org-add" href="${href({ tab: 'master', cat, act: 'new' })}">(+) Tambah ${esc(label)}</a>` : ''}</form>` +
    card(`${esc(label)} · ${num(rows.length)} data · halaman ${pg} dari ${pages}`, rows.length ? table([...c.map(x => x[0]), 'Status', 'Aksi'], rows.slice((pg - 1) * PER, pg * PER).map(x => [...c.map(k => k[1](x)), st(x.status) + (x.scheduled ? ' ' + chip('Perubahan terjadwal', 'sandbox') : ''), menu(cat, x)]), 'org-table') +
      `<div class="row hr-pager">${pg > 1 ? `<a class="btn ghost sm" href="${href({ ...keep, page: pg - 1 })}">‹ Sebelumnya</a>` : ''}${pg < pages ? `<a class="btn ghost sm" href="${href({ ...keep, page: pg + 1 })}">Berikutnya ›</a>` : ''}</div>`
      : `<div class="hr-empty"><p>Tidak ada ${esc(label)} untuk filter ini.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></div>`) +
    `<p class="muted small">Sumber tunggal Master Organisasi (DEMO MODE · overlay terisolasi). Jumlah karyawan dihitung dari Employee Placement aktual per ${HR.TODAY}; Spa Supervisor tidak dihitung ganda di Outlet. ${can('org.manage') ? '' : 'Role Anda hanya dapat melihat. Pengelolaan oleh Manager HRD dan Owner.'}</p>`;
}
const back = (cat) => `<a class="btn ghost" href="${href({ tab: 'master', cat })}">‹ Kembali ke daftar</a>`;
const relField = (cat, cur) => {
  const h = hr();
  if (cat === 'outlet') return `<label>Business Unit <b aria-hidden="true">*</b><select name="bu" required><option value="">Pilih Business Unit</option>${O.list(h, 'bu').filter(b => b.status === 'Active' || b.id === (cur || {}).bu).map(b => `<option value="${b.id}" ${b.id === (cur || {}).bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`;
  if (cat === 'pos') return `<label>Department default (opsional)<select name="dept"><option value="">Global · tanpa Department tetap</option>${O.list(h, 'dept').filter(d => d.status === 'Active' || d.id === (cur || {}).dept).map(d => `<option value="${d.id}" ${d.id === (cur || {}).dept ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select><small class="muted">Position adalah Master Global; penugasan per BU/Outlet melalui Organization Assignment (P2).</small></label>`;
  return '';
};
function form(cat, params) {
  if (!can('org.manage')) return denied();
  const h = hr(), label = CATS.find(c => c[0] === cat)[1];
  const x = params.act === 'edit' ? O.list(h, cat).find(i => i.id === params.id) : null;
  if (params.act === 'edit' && !x) return card('Master tidak ditemukan', back(cat));
  const imp = x ? O.impact(h, x.id) : null;
  const dlg = imp && imp.needsConfirm ? impactDialog(imp, 'org-form') : '';
  return card(x ? `Edit ${esc(label)} · ${esc(x.id)}` : `Tambah ${esc(label)}`,
    `<form id="org-form" class="workflow-form org-form" data-submit="hr:org-save" data-after="${esc(`hrd-org?tab=master&cat=${cat}&act=view&id={id}`)}"${dlg ? ' data-org-impact="1"' : ''}>
      <input type="hidden" name="type" value="${cat}">${x ? `<input type="hidden" name="id" value="${x.id}">` : ''}<input type="hidden" name="confirm" value="">
      <label>Kode<input name="code" value="${esc(x ? x.code : '')}" maxlength="12" placeholder="${x ? '' : 'Kosongkan untuk dibuat otomatis'}" autocomplete="off"></label>
      <label>Nama <b aria-hidden="true">*</b><input name="name" value="${esc(x ? x.name : '')}" required minlength="2" maxlength="80" autocomplete="off"></label>
      <label>Deskripsi (opsional)<input name="desc" value="${esc(x ? x.desc || '' : '')}" maxlength="160" autocomplete="off"></label>
      ${relField(cat, x ? x.rel : null)}
      ${x ? `<p class="muted small">Status saat ini: ${st(x.status)} · ubah melalui menu Aksi (Nonaktifkan / Aktifkan kembali).</p>` : `<label>Status<select name="status"><option value="Active" selected>Active</option><option value="Inactive">Inactive</option></select></label>`}
      <label>Effective Date <b aria-hidden="true">*</b><input type="date" name="eff" value="${HR.TODAY}" min="${HR.TODAY}" required></label>
      <p class="muted small">Created/Updated By & At diisi sistem. Nama dinormalisasi untuk cek duplikat per jenis${cat === 'outlet' ? ' dan Business Unit' : ''}.${x ? ' Perubahan disimpan sebagai versi baru; histori sebelumnya tidak hilang.' : ''}</p>
      <div class="actions"><button class="btn">Simpan</button>${back(cat)}</div></form>${dlg}`);
}
function impactDialog(imp, formId) {
  return `<dialog class="pk-dialog org-impact" data-org-dlg="${formId}" aria-labelledby="${formId}-imp-t"><h2 id="${formId}-imp-t">Impact Validation</h2>
    ${table(['Item', 'Nilai'], [['Master yang akan diubah', esc(imp.master)], ['Jumlah Assignment terkait', num(imp.assignments)], ['Jumlah karyawan terkait', num(imp.employees)], ['Jumlah Reporting Line terkait', HR.ORG.P2 ? num(imp.reportingLines) : `${num(imp.reportingLines)} <small class="muted">(Reporting Line dibangun P2)</small>`], ['Referensi aktif', `${num(imp.activeRefs)}${imp.children.length ? ` · master turunan: ${imp.children.map(esc).join(', ')}` : ''}${imp.other ? ` · referensi modul lain: ${num(imp.other)}` : ''}`], ['Dampak perubahan', 'Nama/kode tampil di semua layar HRD yang membaca master ini. ID, penempatan, payroll, Legal Entity dan histori transaksi tidak berubah.']])}
    <div class="actions"><button type="button" class="btn ghost" data-org-cancel>Batal</button><button type="button" class="btn" data-org-confirm="${formId}">Konfirmasi</button></div></dialog>`;
}
function detail(cat, id) {
  const h = hr(), x = O.list(h, cat).find(i => i.id === id);
  if (!x) return card('Master tidak ditemukan', back(cat));
  const it = O.get(h, id), r = O.refs(h, id);
  const vers = O.versions(it);
  return card(`${esc(x.name)} · ${esc(x.id)}`, table(['Field', 'Nilai'], [
    ['ID (tetap)', esc(x.id)], ['Kode', esc(x.code)], ['Nama', esc(x.name)], ['Deskripsi', esc(x.desc || '—')], ['Status', st(x.status)],
    ...(cat === 'outlet' ? [['Business Unit', esc(nameOf((x.rel || {}).bu))]] : []),
    ...(cat === 'pos' ? [['Department default', (x.rel || {}).dept ? `${esc(nameOf(x.rel.dept))} <small class="muted">(legacy, penugasan lintas unit via Organization Assignment P2)</small>` : 'Global · tanpa Department tetap']] : []),
    ['Effective Date versi aktif', x.eff === '2000-01-01' ? 'Master existing (sebelum histori tersedia)' : esc(x.eff)],
    ['Jumlah karyawan (placement aktual)', r.dataUnavailable ? NA : num(r.employees)], ...(r.leads && r.leads.length ? [['Dipimpin (Spa Supervisor, penempatan aktual Corporate · Operations)', r.leads.map(e => esc(e)).join(', ')]] : []),
    ['Jumlah Organization Assignment aktif', num(r.assignments)], ['Jumlah Reporting Line terkait', num(r.reportingLines)], ['Referensi aktif', num(r.activeRefs)],
    ['Created By / At', `${esc(it.createdBy)} · ${esc(it.createdAt)}`], ['Updated By / At', `${esc(vers[vers.length - 1].by)} · ${esc(vers[vers.length - 1].at)}`]
  ]) + (x.scheduled ? `<h3>Perubahan terjadwal</h3>${table(['Effective Date', 'Kode', 'Nama', 'Status'], vers.filter(v => v.eff > HR.TODAY).map(v => [esc(v.eff), esc(v.code), esc(v.name), st(v.status)]))}` : '') +
    `<div class="actions">${back(cat)}<a class="btn ghost" href="${href({ tab: 'master', cat, act: 'hist', id })}">Lihat Histori</a>${can('org.manage') ? `<a class="btn" href="${href({ tab: 'master', cat, act: 'edit', id })}">Edit</a>` : ''}</div>`);
}
function hist(cat, id) {
  const h = hr(), x = O.list(h, cat).find(i => i.id === id);
  if (!x) return card('Master tidak ditemukan', back(cat));
  const s = (v) => v ? `${esc(v.code)} · ${esc(v.name)} · ${esc(v.status)}${v.rel && v.rel.bu ? ' · BU ' + esc(nameOf(v.rel.bu)) : ''}${v.rel && v.rel.dept ? ' · Dept ' + esc(nameOf(v.rel.dept)) : ''}` : '—';
  const rows = O.history(h, id);
  return card(`Histori ${esc(x.name)} · ${esc(id)} <small class="muted">read-only</small>`, (rows.length ? table(['Jenis perubahan', 'Data sebelum', 'Data sesudah', 'Effective Date', 'Changed By', 'Changed At'], rows.map(e => [esc(e.kind), s(e.before), s(e.after), esc(e.eff), esc(e.by), esc(e.at)])) : '<p>Belum ada perubahan sejak Master Organisasi diaktifkan.</p>') +
    `<p class="muted small">Histori sebelum Master Organisasi tersedia: ${NA}. Histori tidak direkonstruksi dengan data fiktif.</p><div class="actions">${back(cat)}</div>`);
}
function confirmBox(cat, params) {
  if (!can('org.manage')) return denied();
  const h = hr(), x = O.list(h, cat).find(i => i.id === params.id);
  if (!x) return card('Master tidak ditemukan', back(cat));
  const r = O.refs(h, x.id), del = params.act === 'delete', to = x.status === 'Inactive' ? 'Active' : 'Inactive';
  const reason = del ? (x.seed ? 'Master existing dipakai modul HRD (P13). Gunakan Nonaktifkan bila tidak lagi dipakai.' : r.everUsed ? `Master pernah dipakai (${r.employees} karyawan aktif, referensi lain ${r.other}) (P03).` : r.children.length ? `Masih ada ${r.children.length} master turunan.` : '')
    : to === 'Inactive' && r.activeRefs > 0 ? `Masih ada ${r.activeRefs} referensi aktif: ${r.employees} karyawan${r.children.length ? `, master turunan aktif ${r.children.map(esc).join(', ')}` : ''} (P05).` : '';
  const title = del ? 'Hapus' : to === 'Inactive' ? 'Nonaktifkan' : 'Aktifkan kembali';
  const info = table(['Item', 'Nilai'], [['Master', `${esc(x.name)} · ${esc(x.id)}`], ['Jumlah karyawan terkait', r.dataUnavailable ? NA : num(r.employees)], ['Jumlah Assignment terkait', num(r.assignments)], ['Referensi aktif', num(r.activeRefs)]]);
  if (reason) return `<section class="card hr-denied org-blocked" role="alert"><h2>${esc(title)} ditolak</h2><p>${reason}</p>${info}<div class="actions">${back(cat)}</div></section>`;
  return `<section class="card hr-confirm" role="alertdialog" aria-labelledby="org-cf-t"><h2 id="org-cf-t">${esc(title)} ${esc(x.name)}?</h2>${info}
    <form class="workflow-form" data-submit="hr:${del ? 'org-delete' : 'org-status'}" data-after="${esc(`hrd-org?tab=master&cat=${cat}`)}"><input type="hidden" name="id" value="${x.id}">${del ? '' : `<input type="hidden" name="to" value="${to}"><label>Effective Date<input type="date" name="eff" value="${HR.TODAY}" min="${HR.TODAY}" required></label>`}
    <p class="muted small">${del ? 'Master yang belum pernah dipakai dihapus permanen dan dicatat di histori.' : 'Perubahan status dicatat sebagai versi baru dengan histori.'}</p>
    <div class="actions"><a class="btn ghost" href="${href({ tab: 'master', cat })}">Batal</a><button class="btn">Konfirmasi ${esc(title)}</button></div></form></section>`;
}
function denied() {
  return `<section class="card hr-denied" role="alert"><h2>Akses ditolak</h2><p>Role demo <b>${esc(HR.roleDef(role()).label)}</b> tidak punya izin <b>${esc(HR.PERM_LABEL['org.manage'])}</b>. Pengelolaan Master Organisasi oleh Manager HRD dan Owner.</p></section>`;
}

/* Impact Validation pop-up sebelum menyimpan perubahan master yang punya referensi (P11) */
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (!f.matches || !f.matches('form[data-org-impact]') || f.elements.confirm.value === '1') return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!f.reportValidity()) return;
  const d = document.querySelector(`dialog[data-org-dlg="${f.getAttribute('id')}"]`); if (d && d.showModal) d.showModal();
}, true);
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-org-confirm]'), x = e.target.closest('[data-org-cancel]');
  if (x) { x.closest('dialog').close(); return; }
  if (!c) return;
  const f = document.getElementById(c.dataset.orgConfirm); c.closest('dialog').close();
  f.elements.confirm.value = '1'; f.requestSubmit();
});
/* sinkron nama master (overlay) ke konstanta sebelum render pertama */
(H.HOOKS.boot = H.HOOKS.boot || []).push(() => { try { if (H.state.hr && H.state.hr.org) O.sync(H.state.hr); } catch (e) { /* data demo rusak: master kode tetap dipakai */ } });

const fn = (params) => HR.can(role(), 'org') ? page(params) : prev(params);
fn.title = prev.title;
H.REGISTRY['hrd-org'] = fn;
})();
