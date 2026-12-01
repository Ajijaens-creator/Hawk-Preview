/* NP-OP-ROOM-001 · Room Master Data (F-OP06 Room & Facility). Disetujui Aji 1 Des 2026 (D1–D13).
   - Satu Room Master: record H.state.data.rooms yang sudah ada (id = Room Code). Tidak ada master kedua.
   - Master status (active) terpisah dari status operasional (ready/occupied/cleaning/maintenance/closed).
   - Kelola: capability 'rooms.manage' (Manager & Assistant semua outlet, Supervisor outlet sendiri). Role lain read-only.
   - Room baru mulai Closed + menunggu verifikasi kesiapan; Ready lewat form readiness yang ada.
   - Tidak ada hapus. Deaktivasi diblokir bila ada treatment berjalan atau booking Booked/Check-in.
   DATA DEMO / SIMULASI: tersimpan di sandbox browser (mock adapter), tanpa API / database. */
(function () {
  'use strict';
  const H = window.OPX; if (!H || !H.pages.rooms) return;
  const E = H.escape;
  const ui = () => (H.ui.rm = H.ui.rm || { q: '', outlet: 'all', type: 'all', status: 'all' });
  const canManage = () => H.has('rooms') && H.has('rooms.manage');
  const writeOutlets = () => !canManage() ? [] : H.isManager() ? H.outlets.map(o => o.id) : [H.user().outlet].filter(Boolean);
  const canWrite = r => canManage() && writeOutlets().includes(r.outlet);
  const scopeRows = () => H.state.data.rooms.filter(r => H.isManager() ? true : r.outlet === H.user().outlet);
  const BLOCKING = ['in_progress', 'booked', 'checked_in'];
  const blockers = r => H.state.data.bookings.filter(b => b.roomId === r.id && BLOCKING.includes(b.status));
  const nextCode = o => { const n = H.state.data.rooms.filter(r => r.outlet === o).map(r => parseInt(String(r.code || r.id).split('-R')[1], 10) || 0); return `${o}-R${String(Math.max(0, ...n) + 1).padStart(2, '0')}`; };
  const masterBadge = r => H.roomActive(r) ? H.badge('Active', 'green') : H.badge('Inactive', 'gray');
  const fac = r => (r.facilities || []).length ? r.facilities.map(f => `<span class="rm-chip">${E(f)}</span>`).join('') : '<span class="muted small">Belum diisi</span>';
  const fail = msg => { H.toast(msg); return false; };

  /* ---------- Halaman: tombol kanan atas + tampilan Manage Rooms ---------- */
  const page = H.pages.rooms, baseRender = page.render;
  page.actions = () => (canManage() ? `<button class="btn btn-primary btn-sm" data-act="rm-add" data-rm="add">${H.icon('plus', 14)} Add Room</button>` : '') +
    (H.ui.roomView === 'manage'
      ? `<button class="btn btn-sm" data-act="rm-view" data-id="monitor" data-rm="monitor">${H.icon('grid', 14)} Room monitoring</button>`
      : `<button class="btn btn-sm" data-act="rm-view" data-id="manage" data-rm="manage">${H.icon('settings', 14)} Manage Rooms</button>`);
  page.render = () => H.ui.roomView === 'manage' ? manageView() : baseRender();

  function filtered() {
    const f = ui(), q = f.q.trim().toLowerCase();
    return H.scope(scopeRows()).filter(r => (f.outlet === 'all' || r.outlet === f.outlet) && (f.type === 'all' || r.roomType === f.type) &&
      (f.status === 'all' || (f.status === 'active') === H.roomActive(r)) && (!q || `${r.code} ${r.name}`.toLowerCase().includes(q)))
      .sort((a, b) => a.outlet.localeCompare(b.outlet) || String(a.code).localeCompare(String(b.code)));
  }
  function manageView() {
    const f = ui(), rows = filtered(), outlets = [...new Set(H.scope(scopeRows()).map(r => r.outlet))];
    const opt = (v, cur, label) => `<option value="${E(v)}" ${v === cur ? 'selected' : ''}>${E(label)}</option>`;
    return `<div class="card rm-manage"><div class="card-head"><div><h2 class="card-title">Manage Rooms</h2><p class="desc">Master data ruangan per outlet. Status master (Active / Inactive) terpisah dari status operasional.${canManage() ? '' : ' Akun ini read-only.'}</p></div>${H.badge(rows.length + ' room', 'gray')}</div>
      <div class="filter-bar rm-filters"><input aria-label="Search Room" placeholder="Search room code / name…" value="${E(f.q)}" data-change="rm-q" id="rm-q"><button class="btn btn-sm" data-act="rm-search">${H.icon('search', 14)} Search</button>
      <select aria-label="Filter Outlet" data-change="rm-outlet">${opt('all', f.outlet, 'Semua outlet')}${outlets.map(o => opt(o, f.outlet, H.outletName(o))).join('')}</select>
      <select aria-label="Filter Room Type" data-change="rm-type">${opt('all', f.type, 'Semua tipe')}${H.ROOM_TYPES.map(t => opt(t, f.type, t)).join('')}</select>
      <select aria-label="Filter Active / Inactive" data-change="rm-status">${opt('all', f.status, 'Active & Inactive')}${opt('active', f.status, 'Active')}${opt('inactive', f.status, 'Inactive')}</select></div>
      <div class="table-wrap"><table class="rm-table"><thead><tr><th>Room Code</th><th>Room Name</th><th>Outlet</th><th>Room Type</th><th>Capacity</th><th>Number of Beds</th><th>Facilities</th><th>Status</th><th>Action</th></tr></thead><tbody>
      ${rows.map(r => `<tr data-room="${E(r.id)}"><td><b>${E(r.code)}</b></td><td>${E(r.name)}${r.readinessVerified === false ? '<small>Menunggu verifikasi kesiapan</small>' : ''}</td><td>${E(H.outletName(r.outlet))}</td><td>${E(r.roomType)}</td><td>${r.capacity} pax</td><td>${r.beds}</td><td><div class="rm-chips">${fac(r)}</div></td><td>${masterBadge(r)}<small>Operasional: ${H.status(r.status)}</small></td>
        <td class="rm-act">${canWrite(r) ? `<button class="btn btn-sm" data-act="rm-edit" data-id="${E(r.id)}">Edit</button>${H.roomActive(r) ? `<button class="btn btn-sm" data-act="rm-deactivate" data-id="${E(r.id)}">Deactivate</button>` : `<button class="btn btn-sm" data-act="rm-activate" data-id="${E(r.id)}">Activate</button>`}` : `<button class="btn btn-sm" data-act="rm-edit" data-id="${E(r.id)}">Detail</button>`}</td></tr>`).join('') ||
      '<tr><td colspan="9"><div class="empty">Tidak ada room pada filter ini.</div></td></tr>'}</tbody></table></div></div>`;
  }
  H.actions['rm-view'] = el => { H.ui.roomView = el.dataset.id === 'manage' ? 'manage' : ''; H.render(); };
  H.actions['rm-q'] = el => { ui().q = String(el.value || '').slice(0, 60); H.render(); };
  H.actions['rm-search'] = () => { const i = document.getElementById('rm-q'); ui().q = String(i?.value || '').slice(0, 60); H.render(); };
  H.actions['rm-outlet'] = el => { ui().outlet = el.value; H.render(); };
  H.actions['rm-type'] = el => { ui().type = el.value; H.render(); };
  H.actions['rm-status'] = el => { ui().status = el.value; H.render(); };

  /* ---------- Add / Edit Room ---------- */
  function form(r) {
    const add = !r, ro = !add && !canWrite(r), outs = add ? writeOutlets() : [r.outlet];
    const o0 = add ? (outs.includes(H.state.outletId) ? H.state.outletId : outs[0]) : r.outlet, v = r || { roomType: 'Single', capacity: 1, beds: 1, facilities: [], active: true, floor: '', description: '', photo: '' };
    return `<form data-form="rm-save" class="rm-form" novalidate><input type="hidden" name="id" value="${E(r?.id || '')}"><input type="hidden" name="photo" value="${E(v.photo || '')}"><fieldset ${ro ? 'disabled' : ''} style="border:0;padding:0;margin:0">
      <div class="grid-2"><div class="field"><label for="rm-outlet">Outlet *</label><select id="rm-outlet" name="outlet" aria-required="true" ${add ? 'data-change="rm-form-outlet"' : 'disabled'}>${outs.map(o => `<option value="${o}" ${o === o0 ? 'selected' : ''}>${E(H.outlets.find(x => x.id === o).name)}</option>`).join('')}</select></div>
      <div class="field"><label for="rm-code">Room Code</label><input id="rm-code" name="code" value="${E(add ? nextCode(o0) : r.code)}" readonly><small class="muted">Otomatis, unik per outlet</small></div>
      <div class="field"><label for="rm-name">Room Name *</label><input id="rm-name" name="name" aria-required="true" maxlength="40" value="${E(add ? 'Room ' + nextCode(o0).split('-R')[1] : r.name)}"></div>
      <div class="field"><label for="rm-type">Room Type *</label><select id="rm-type" name="roomType" aria-required="true">${H.ROOM_TYPES.map(t => `<option ${t === v.roomType ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label for="rm-cap">Guest Capacity *</label><input id="rm-cap" name="capacity" type="number" step="any" inputmode="numeric" aria-required="true" value="${v.capacity}"></div>
      <div class="field"><label for="rm-beds">Number of Beds *</label><input id="rm-beds" name="beds" type="number" step="any" inputmode="numeric" aria-required="true" value="${v.beds}"></div>
      <div class="field"><label for="rm-floor">Floor / Location</label><input id="rm-floor" name="floor" maxlength="60" value="${E(v.floor)}" placeholder="Contoh: Lantai 1 · sayap taman"></div>
      <div class="field"><label for="rm-active">Active / Inactive</label><select id="rm-active" name="active" ${add ? '' : 'disabled'}><option value="1" ${H.roomActive(v) ? 'selected' : ''}>Active</option><option value="0" ${H.roomActive(v) ? '' : 'selected'}>Inactive</option></select>${add ? '' : '<small class="muted">Ubah lewat Activate / Deactivate di Manage Rooms</small>'}</div></div>
      <div class="field"><span class="rm-label">Facilities</span><div class="rm-facilities">${H.ROOM_FACILITIES.map(f => `<label class="rm-check"><input type="checkbox" name="facilities" value="${E(f)}" ${(v.facilities || []).includes(f) ? 'checked' : ''}> ${E(f)}</label>`).join('')}</div></div>
      <div class="field"><label for="rm-photo">Room Photo</label><div class="rm-photo"><img alt="Foto room" id="rm-photo-preview" ${v.photo ? `src="${E(v.photo)}"` : 'hidden'}><div><input id="rm-photo" type="file" accept="image/*" data-change="rm-photo"><small class="muted">JPG / PNG, maks. 5 MB. Disimpan sebagai thumbnail di sandbox demo.</small>${v.photo ? '<button type="button" class="btn btn-sm" data-act="rm-photo-clear">Hapus foto</button>' : ''}</div></div></div>
      <div class="field"><label for="rm-desc">Description</label><textarea id="rm-desc" name="description" maxlength="500" rows="3">${E(v.description)}</textarea></div>
      ${add ? '<div class="notice">Room baru berstatus operasional <b>Closed · menunggu verifikasi kesiapan</b>. Supervisor / Manager menandai Ready lewat Detail & readiness sebelum room dapat dipakai appointment.</div>' : ''}</fieldset>
      <div class="rm-error" role="alert" hidden></div>
      <div class="row mt" style="justify-content:flex-end;gap:8px"><button type="button" class="btn" data-act="close-modal">${ro ? 'Tutup' : 'Batal'}</button>${ro ? '' : `<button class="btn btn-primary" type="submit">${add ? 'Save room' : 'Save changes'}</button>`}</div></form>`;
  }
  H.actions['rm-add'] = () => { if (!canManage() || !writeOutlets().length) return fail('Akun ini tidak dapat menambah room.'); H.modal('Add Room', form(null)); document.querySelector('.opx .modal')?.classList.add('modal-wide'); };
  H.actions['rm-edit'] = el => { const r = H.getRoom(el.dataset.id); if (!r || !scopeRows().includes(r)) return fail('Room di luar cakupan akun ini.'); H.modal((canWrite(r) ? 'Edit Room · ' : 'Room · ') + r.code, form(r)); document.querySelector('.opx .modal')?.classList.add('modal-wide'); };
  H.actions['rm-form-outlet'] = el => { const f = el.closest('form'), c = nextCode(el.value); f.querySelector('[name=code]').value = c; const n = f.querySelector('[name=name]'); if (/^Room \d+$/.test(n.value)) n.value = 'Room ' + c.split('-R')[1]; };
  H.actions['rm-photo-clear'] = el => { const f = el.closest('form'); f.querySelector('[name=photo]').value = ''; const p = f.querySelector('#rm-photo-preview'); p.removeAttribute('src'); p.hidden = true; el.remove(); };
  H.actions['rm-photo'] = el => {
    const file = el.files && el.files[0], f = el.closest('form'); if (!file) return;
    if (!/^image\//.test(file.type)) { el.value = ''; return fail('Room Photo harus berupa gambar (JPG / PNG).'); }
    if (file.size > 5 * 1024 * 1024) { el.value = ''; return fail('Room Photo maksimal 5 MB.'); }
    const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); const url = c.toDataURL('image/jpeg', 0.8); f.querySelector('[name=photo]').value = url; const p = f.querySelector('#rm-photo-preview'); p.src = url; p.hidden = false; }; img.onerror = () => fail('Gambar tidak dapat dibaca.'); img.src = rd.result; }; rd.readAsDataURL(file);
  };
  const intOk = v => /^\d+$/.test(String(v).trim()) && +v > 0 && +v <= 20;
  H.forms['rm-save'] = fd => {
    const box = document.querySelector('.rm-error'), err = m => { if (box) { box.textContent = m; box.hidden = false; } return fail(m); };
    const id = String(fd.get('id') || ''), old = id ? H.getRoom(id) : null;
    if (id && !old) return err('Room tidak ditemukan.');
    const outlet = old ? old.outlet : String(fd.get('outlet') || '');
    if (!H.outlets.some(o => o.id === outlet)) return err('Outlet wajib valid.');
    if (old ? !canWrite(old) : !(canManage() && writeOutlets().includes(outlet))) return err('Outlet di luar cakupan akun ini.');
    const name = String(fd.get('name') || '').trim().replace(/\s+/g, ' '), roomType = String(fd.get('roomType') || ''), cap = String(fd.get('capacity') || ''), beds = String(fd.get('beds') || '');
    const facilities = fd.getAll('facilities').map(String).filter(x => H.ROOM_FACILITIES.includes(x)), photo = String(fd.get('photo') || '');
    if (name.length < 2) return err('Room Name wajib diisi.');
    if (!H.ROOM_TYPES.includes(roomType)) return err('Room Type wajib dipilih dari daftar.');
    if (!intOk(cap)) return err('Guest Capacity harus bilangan bulat lebih besar dari nol.');
    if (!intOk(beds)) return err('Number of Beds harus bilangan bulat lebih besar dari nol.');
    if (photo && !/^data:image\/(jpeg|png|webp);base64,/.test(photo)) return err('Room Photo tidak valid.');
    const same = H.state.data.rooms.filter(r => r.outlet === outlet && r !== old);
    if (same.some(r => r.name.trim().toLowerCase() === name.toLowerCase())) return err(`Room Name "${name}" sudah dipakai di ${H.outletName(outlet)}.`);
    const code = old ? old.code : nextCode(outlet);
    if (same.some(r => String(r.code || r.id).toLowerCase() === code.toLowerCase()) || !old && H.getRoom(code)) return err('Room Code sudah dipakai di outlet ini.');
    const vals = { name, roomType, capacity: +cap, beds: +beds, floor: String(fd.get('floor') || '').trim().slice(0, 60), facilities, photo, description: String(fd.get('description') || '').trim().slice(0, 500) };
    if (old) {
      const changed = Object.keys(vals).filter(k => JSON.stringify(old[k]) !== JSON.stringify(vals[k]));
      Object.assign(old, vals, { type: H.roomTypeLabel(vals), updatedAt: new Date().toISOString(), updatedBy: H.user().name });
      H.log('ROOM_MASTER_UPDATED_DEMO', old.id, changed.length ? 'Field: ' + changed.join(', ') : 'Tanpa perubahan', outlet);
      H.closeModal(); H.render(); H.toast(`Room ${old.code} diperbarui.`); return;
    }
    const active = String(fd.get('active') || '1') !== '0';
    const r = Object.assign({ id: code, code, outlet, status: 'closed', readinessVerified: false, active, cleanedAt: '—', nextBooking: '—', note: 'Room baru · menunggu verifikasi kesiapan sebelum dapat dipakai appointment.', lastBy: H.user().name, createdAt: new Date().toISOString(), createdBy: H.user().name }, vals);
    r.type = H.roomTypeLabel(r);
    H.state.data.rooms.push(r);
    H.log('ROOM_MASTER_CREATED_DEMO', r.id, `${r.name} · ${r.type} · ${active ? 'Active' : 'Inactive'}`, outlet);
    H.closeModal(); H.render(); H.toast(`Room ${r.code} ditambahkan. Status: Closed · menunggu verifikasi kesiapan.`);
  };

  /* ---------- Activate / Deactivate (tanpa hapus) ---------- */
  H.actions['rm-deactivate'] = el => {
    const r = H.getRoom(el.dataset.id); if (!r || !canWrite(r)) return fail('Akun ini tidak dapat mengubah status room.');
    const b = blockers(r);
    if (b.length) return H.modal('Deactivate diblokir', `<div class="notice">Room <b>${E(r.code)} · ${E(r.name)}</b> masih memiliki treatment berjalan atau booking yang belum diselesaikan / dipindahkan:</div><ul class="rm-block">${b.map(x => `<li><b>${E(x.id)}</b> · ${E(x.time)} · ${E((x.status && ({ in_progress: 'In treatment', booked: 'Booked', checked_in: 'Check-in' })[x.status]) || x.status)}</li>`).join('')}</ul><p class="small muted">Selesaikan atau pindahkan booking di POS & Receptionist, lalu coba lagi.</p>`, '<button class="btn" data-act="close-modal">Tutup</button>');
    H.modal('Deactivate room?', `<p>Room <b>${E(r.code)} · ${E(r.name)}</b> (${E(H.outletName(r.outlet))}) tidak akan menerima appointment, assignment, atau issue baru dan tidak tampil di monitoring. Histori booking, issue dan audit tetap tersimpan. Room dapat diaktifkan kembali.</p>`, `<button class="btn" data-act="close-modal">Batal</button><button class="btn btn-primary" data-act="rm-deactivate-confirm" data-id="${E(r.id)}">Deactivate</button>`);
  };
  H.actions['rm-deactivate-confirm'] = el => {
    const r = H.getRoom(el.dataset.id); if (!r || !canWrite(r)) return fail('Akun ini tidak dapat mengubah status room.');
    if (blockers(r).length) { H.closeModal(); return fail('Room masih memiliki booking aktif. Deactivate dibatalkan.'); }
    r.active = false; r.updatedAt = new Date().toISOString(); r.updatedBy = H.user().name;
    H.log('ROOM_MASTER_DEACTIVATED_DEMO', r.id, r.name, r.outlet); H.closeModal(); H.render(); H.toast(`Room ${r.code} dinonaktifkan. Histori tetap tersimpan.`);
  };
  H.actions['rm-activate'] = el => {
    const r = H.getRoom(el.dataset.id); if (!r || !canWrite(r)) return fail('Akun ini tidak dapat mengubah status room.');
    r.active = true; r.updatedAt = new Date().toISOString(); r.updatedBy = H.user().name;
    H.log('ROOM_MASTER_ACTIVATED_DEMO', r.id, r.name, r.outlet); H.save(); H.render(); H.toast(`Room ${r.code} diaktifkan kembali.`);
  };

  /* ---------- Verifikasi kesiapan room baru: lewat form readiness yang ada ---------- */
  const baseState = H.forms['room-state'];
  if (baseState) H.forms['room-state'] = (f, e) => {
    const r = H.getRoom(f.get('id')), was = r && r.readinessVerified === false;
    baseState(f, e);
    if (was && r.status === 'ready') { r.readinessVerified = true; H.log('ROOM_READINESS_VERIFIED_DEMO', r.id, 'Room baru diverifikasi siap dipakai', r.outlet); H.render(); }
  };
})();
