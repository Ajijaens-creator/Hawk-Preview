/* HAWK Operational · NP-HAWK-OP-HANDLING-COMPLAIN-002 — Flexible Target with Standard & ACH Resolved Time. DATA DEMO / SIMULASI.
   Satu sumber aturan untuk form, detail, verifikasi, dan kartu KPI (D1–D8 disetujui Aji 23 Des 2026).
   Mode demo: catatan dan riwayat ada di penyimpanan browser, jam memakai jam perangkat, dan peran memakai akun demo.
   Penegakan di server (API, database, jam server, RBAC) belum ada dan harus dibangun ulang di backend. */
(function () {
  'use strict';
  const H = window.OPX, A = H.analytics, e = H.escape;
  const LEVELS = [
    { value: 'Minor', minutes: 15, label: '15 menit', help: 'Keluhan ringan, selesai dengan tindakan langsung. Contoh: suhu ruangan, musik, amenities.' },
    { value: 'Moderate', minutes: 30, label: '30 menit', help: 'Perlu penyesuaian pelayanan langsung. Contoh: tekanan massage, layanan tidak sesuai preferensi.' },
    { value: 'Major', minutes: 120, label: '2 jam', help: 'Perlu koordinasi atau keputusan SPV. Contoh: ketidakpuasan treatment, kesalahan pelayanan, permintaan kompensasi.' },
    { value: 'Complex', minutes: 1440, label: '24 jam', help: 'Perlu investigasi atau keputusan Management. Contoh: permintaan refund.' }
  ];
  const MAX = 1440, MIN_REASON = 5, HANDLING = ['respondedAt', 'state', 'resolvedAt', 'resolution'];
  const TONES = { 'On Track': 'blue', Overdue: 'red', Achieved: 'green', 'Not Achieved': 'red' };
  const T = A.complaintTarget = { LEVELS, MAX, TONES };
  const isCase = (r) => !!r && r.group === 'complaints';
  const ms = (v) => { const x = v ? Date.parse(v) : NaN; return Number.isFinite(x) ? x : null; };
  const standardOf = (level) => { const l = LEVELS.find((x) => x.value === level); return l ? l.minutes : null; };
  const caseKey = (r) => { const ref = String(r.values?.caseRef ?? '').trim().toLowerCase(); return ref ? r.outlet + '|' + ref : 'rec:' + r.id; };
  T.standardOf = standardOf;

  /* ---------- Hitungan (milidetik penuh, tanpa pembulatan sebelum dibandingkan) ---------- */
  T.evaluate = (values, target, at = Date.now()) => {
    const opened = ms(values?.openedAt), responded = ms(values?.respondedAt), done = ms(values?.resolvedAt), resolved = values?.state === 'Resolved';
    const effective = Number.isFinite(target?.effective) && target.effective > 0 ? target.effective : null;
    const out = { resolved, effective, responseMs: null, actualMs: null, elapsedMs: null, deadline: null, status: null, h24: null, issue: '' };
    if (opened === null) return { ...out, issue: 'Waktu diterima belum lengkap' };
    if (effective !== null) out.deadline = opened + effective * 60000;
    if (values.respondedAt) { if (responded === null || responded < opened) return { ...out, issue: 'Waktu respons pertama tidak valid' }; out.responseMs = responded - opened; }
    let spent;
    if (resolved) {
      if (done === null) return { ...out, issue: 'Waktu selesai belum lengkap' };
      if (done < opened || (responded !== null && done < responded)) return { ...out, issue: 'Waktu selesai tidak valid' };
      spent = out.actualMs = done - opened;
      out.h24 = spent <= MAX * 60000 ? 'Achieved' : 'Not Achieved';
    } else {
      if (at < opened) return { ...out, issue: 'Waktu diterima berada di masa depan' };
      spent = out.elapsedMs = at - opened;
      out.h24 = spent <= MAX * 60000 ? 'On Track' : 'Not Achieved';
    }
    if (effective === null) return { ...out, issue: 'Target belum tersedia' };
    const within = spent <= effective * 60000;
    out.status = resolved ? (within ? 'Achieved' : 'Not Achieved') : (within ? 'On Track' : 'Overdue');
    return out;
  };
  /* KPI: satu kasus dihitung sekali; On Track di luar pembagi; kasus tanpa target/waktu valid dilaporkan, tidak disembunyikan. */
  T.ach = (rows, at = Date.now()) => {
    const byCase = new Map();
    rows.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))).forEach((r) => byCase.set(caseKey(r), r));
    const n = { total: byCase.size, achieved: 0, notAchieved: 0, overdue: 0, onTrack: 0, noTarget: 0, invalid: 0 };
    byCase.forEach((r) => {
      if (!r.target) { n.noTarget++; return; }
      const s = T.evaluate(r.values, r.target, at).status;
      if (s === 'Achieved') n.achieved++; else if (s === 'Not Achieved') n.notAchieved++; else if (s === 'Overdue') n.overdue++; else if (s === 'On Track') n.onTrack++; else n.invalid++;
    });
    n.evaluated = n.achieved + n.notAchieved + n.overdue;
    n.value = n.evaluated ? n.achieved / n.evaluated * 100 : null;
    return n;
  };
  T.card = (rows) => {
    const n = T.ach(rows), extra = [];
    if (n.onTrack) extra.push(n.onTrack + ' kasus masih On Track');
    if (n.noTarget) extra.push(n.noTarget + ' kasus tanpa target belum dievaluasi');
    if (n.invalid) extra.push(n.invalid + ' kasus dengan waktu tidak valid belum dievaluasi');
    const main = n.evaluated ? `${n.achieved} dari ${n.evaluated} kasus sesuai target penyelesaian.` : 'Belum ada kasus yang dapat dievaluasi.';
    const state = n.value === null ? ['N/A', 'gray'] : n.achieved === n.evaluated ? ['Achieved', 'green'] : ['Below Standard', 'red'];
    return { key: 'ach-resolved', label: 'ACH Resolved Time', value: n.value, unit: 'percent', direction: 'higher', target: 100, standardStatus: 'fixed',
      display: n.value === null ? 'N/A' : n.achieved === n.evaluated ? '100%' : A.format(n.value, 'pct2'), note: main + (extra.length ? ' ' + extra.join('; ') + '.' : ''),
      fixedStandard: { target: 100, label: state[0], tone: state[1], meaning: `${main} Standar tetap 100%. ACH = kasus Achieved ÷ (Achieved + Not Achieved + Overdue) × 100%.${extra.length ? ' ' + extra.join('; ') + '.' : ''} Kasus terbuka dinilai pada waktu dashboard dibuka (WITA).` } };
  };

  /* ---------- Sinkron antartab: catatan komplain memakai nomor revisi agar perubahan bersamaan tidak saling menimpa ---------- */
  const merge = (raw) => {
    let list; try { list = JSON.parse(raw)?.data?.analytics?.records; } catch (err) { return false; }
    if (!Array.isArray(list)) return false;
    const mine = A.ensure().records, idx = new Map(mine.filter(isCase).map((r) => [r.id, r])); let changed = false;
    list.filter((r) => isCase(r) && r.rev).forEach((s) => {
      const r = idx.get(s.id);
      if (!r) { mine.push(s); changed = true; } else if ((r.rev || 0) < s.rev) { Object.keys(r).forEach((k) => delete r[k]); Object.assign(r, s); changed = true; }
    });
    return changed;
  };
  T.sync = () => { try { return merge(localStorage.getItem(H.storeKey)); } catch (err) { return false; } };
  T.touch = (r) => { if (isCase(r)) r.rev = (r.rev || 0) + 1; };
  const current = (id, rev) => {
    T.sync();
    const r = A.ensure().records.find((x) => x.id === id);
    if (!isCase(r) || !A.inScope([r]).length) throw Error('Kasus berada di luar lingkup akun ini.');
    if (rev !== undefined && rev !== null && Number(rev) !== (r.rev || 0)) throw Error('Kasus sudah diperbarui pengguna lain. Buka kembali kasus ini lalu ulangi.');
    return r;
  };

  /* ---------- Validasi yang dipanggil normalize/add/update di ops-analytics-data.js ---------- */
  /* NP-COMPLAIN-003: Guest Name hanya keterangan kasus. Wajib saat kirim verifikasi; draft, penanganan, dan kasus terverifikasi lama tidak terpengaruh. */
  const GUEST_MESSAGE = 'Guest Name wajib diisi. Gunakan Unknown Guest apabila nama tamu tidak diketahui.';
  const hasGuest = (v) => String(v ?? '').replace(/[\s\u200B-\u200D\u2060]/g, '') !== '';
  T.checkGuest = (values) => { if (!hasGuest(values.guestName)) throw Error(GUEST_MESSAGE); };
  T.checkTimes = (v, at = Date.now()) => {
    const o = ms(v.openedAt), p = ms(v.respondedAt), d = ms(v.resolvedAt);
    if (p !== null && d !== null && d < p) throw Error('Waktu selesai tidak boleh mendahului waktu respons pertama.');
    if (v.state !== 'Resolved' && d !== null) throw Error('Waktu selesai hanya diisi untuk status Resolved.');
    if ([o, p, d].some((x) => x !== null && x > at)) throw Error('Waktu diterima, respons, dan selesai tidak boleh di masa depan.');
  };
  T.rejectDuplicate = (outlet, values, exceptId) => {
    const key = caseKey({ id: '', outlet, values });
    if (A.ensure().records.some((r) => isCase(r) && r.id !== exceptId && caseKey(r) === key)) throw Error('Referensi kasus sudah tercatat di outlet ini. Perbarui kasus yang ada.');
  };
  const minutesOf = (raw) => {
    const m = typeof raw === 'number' ? raw : String(raw ?? '').trim() === '' ? NaN : Number(raw);
    if (!Number.isFinite(m)) throw Error('Target penyelesaian harus berupa angka.');
    if (m <= 0) throw Error('Target penyelesaian harus lebih dari 0 menit.');
    if (m > MAX) throw Error('Target penyelesaian maksimal 1.440 menit (24 jam).');
    return m;
  };
  const isSpv = (r) => H.user().role === 'supervisor' && (!r.outlet || r.outlet === H.user().outlet);
  /* Alasan target tidak dapat diubah; '' bila boleh. */
  T.lockReason = (r, at = Date.now()) => {
    if (!isSpv(r)) return 'Hanya SPV outlet ini yang dapat menyesuaikan target.';
    if (!r.target) return 'Kasus lama ini tidak memiliki target.';
    if (!['submitted', 'verified'].includes(r.status)) return 'Kirim ulang kasus ini sebelum menyesuaikan target.';
    if (r.values.state === 'Resolved' || r.pendingHandling?.values.state === 'Resolved') return 'Target terkunci karena kasus sudah selesai.';
    const d = T.evaluate(r.values, r.target, at).deadline;
    if (d === null) return 'Target terkunci karena waktu diterima tidak valid.';
    return at > d ? 'Target terkunci karena tenggat sudah lewat.' : '';
  };
  const change = (values, target, minutes, reason, at) => {
    const why = String(reason ?? '').trim().slice(0, 700), opened = ms(values.openedAt), to = minutesOf(minutes);
    if (why.length < MIN_REASON) throw Error('Isi alasan penyesuaian target, minimal 5 karakter.');
    if (to === target.effective) throw Error('Target baru sama dengan target yang berlaku.');
    if (opened + to * 60000 < at) throw Error('Tenggat dengan target baru sudah lewat. Pilih target yang masih berlaku.');
    target.history.push({ level: values.complaintLevel, standard: target.standard, initial: target.initial, from: target.effective, to, reason: why,
      deadlineFrom: new Date(opened + target.effective * 60000).toISOString(), deadlineTo: new Date(opened + to * 60000).toISOString(), by: H.user().id, at: new Date(at).toISOString() });
    target.effective = to;
  };
  /* Target dibuat sekali saat kasus pertama dikirim. Penyesuaian awal hanya oleh SPV dan mengikuti kunci yang sama. */
  T.build = (outlet, values, asked, at = Date.now()) => {
    const standard = standardOf(values.complaintLevel);
    if (standard === null) throw Error('Pilih Complaint Level.');
    const target = { standard, initial: standard, effective: standard, history: [] };
    if (!asked || asked.minutes === null || asked.minutes === undefined || asked.minutes === '') return target;
    const m = minutesOf(asked.minutes);
    if (m === standard) return target;
    if (!isSpv({ outlet })) throw Error('Hanya SPV outlet ini yang dapat menyesuaikan target.');
    if (values.state === 'Resolved') throw Error('Target terkunci karena kasus sudah selesai.');
    if (at > ms(values.openedAt) + standard * 60000) throw Error('Target terkunci karena tenggat standar sudah lewat.');
    change(values, target, m, asked.reason, at);
    return target;
  };
  /* Siapkan dulu (boleh gagal), baru terapkan, agar catatan tidak berubah separuh. */
  T.prepare = (r, next, asked) => {
    let target = r.target, draft = null;
    if (!target && next.status === 'submitted') target = T.build(next.outlet, next.values, asked);
    else if (target) { if (asked && asked.minutes !== '' && asked.minutes !== null && asked.minutes !== undefined && Number(asked.minutes) !== target.effective) throw Error('Gunakan Sesuaikan target untuk kasus yang sudah dikirim.'); }
    else if (asked && String(asked.minutes ?? '') !== '' && H.user().role === 'supervisor') draft = { minutes: asked.minutes, reason: asked.reason };
    return () => { if (target) r.target = target; if (draft) r.draftTarget = draft; else delete r.draftTarget; T.touch(r); };
  };
  T.onSave = (r, asked) => T.prepare(r, r, asked)();
  /* Setelah pertama dikirim: level, waktu diterima, referensi, dan tanggal kejadian tidak dapat diubah lewat jalur mana pun. */
  /* Input form berpresisi menit: waktu yang tidak diubah tetap memakai nilai tersimpan (termasuk detik). */
  /* NP-COMPLAIN-003: referensi karyawan dan POS tidak lagi tampil di form, jadi nilai tersimpan tidak boleh terhapus oleh form. */
  const HIDDEN_REFS = ['employeeRef', 'visitRef'];
  T.keepStored = (r, values) => { const v = { ...values }; ['openedAt', 'respondedAt', 'resolvedAt'].forEach((k) => { if (r.values[k] && v[k] && String(v[k]).length === 16 && local(r.values[k]) === v[k]) v[k] = r.values[k]; });
    HIDDEN_REFS.forEach((k) => { if (r.values[k] && !String(v[k] ?? '').trim()) v[k] = r.values[k]; }); return v; };
  T.guardLocked = (r, values, date) => {
    if (!r.target) return;
    const same = values.complaintLevel === r.values.complaintLevel && ms(values.openedAt) === ms(r.values.openedAt) && String(values.caseRef) === String(r.values.caseRef) && date === r.date;
    if (!same) throw Error('Level, waktu diterima, referensi, dan tanggal kasus terkunci setelah dikirim.');
  };

  T.adjust = (id, minutes, reason, rev) => {
    const r = current(id, rev), at = Date.now(), lock = T.lockReason(r, at);
    if (lock) throw Error(lock);
    change(r.values, r.target, minutes, reason, at); T.touch(r);
    const h = r.target.history[r.target.history.length - 1];
    H.log('COMPLAINT_TARGET_ADJUSTED', r.id, `Target ${h.from} → ${h.to} menit. Alasan: ${h.reason}`, r.outlet); H.save(); return r;
  };

  /* ---------- Perbarui penanganan (D4) ---------- */
  T.handlingBlock = (r) => {
    const u = H.user();
    if (!(r.authorId === u.id || isSpv(r)) || !A.canEnter('complaints')) return 'Hanya pembuat kasus atau SPV outlet ini yang dapat memperbarui penanganan.';
    if (!['submitted', 'verified'].includes(r.status)) return 'Gunakan Perbaiki / kirim untuk catatan ini.';
    if (r.values.state === 'Resolved') return 'Kasus sudah selesai. Membuka kembali kasus memerlukan kebijakan PIC.';
    if (r.pendingHandling && r.pendingHandling.by !== u.id) return 'Pembaruan sebelumnya masih menunggu verifikasi.';
    return '';
  };
  T.updateHandling = (id, input, rev) => {
    const r = current(id, rev), block = T.handlingBlock(r);
    if (block) throw Error(block);
    const merged = { ...r.values }; HANDLING.forEach((k) => { if (input[k] !== undefined) merged[k] = input[k]; });
    const legacy = !r.target, clean = A.normalizeComplaint(merged, legacy), at = new Date().toISOString(), next = {};
    HANDLING.forEach((k) => { next[k] = clean[k]; });
    r.handlingLog = r.handlingLog || [];
    r.handlingLog.push({ by: H.user().id, at, from: Object.fromEntries(HANDLING.map((k) => [k, r.values[k]])), to: next, status: r.status === 'verified' ? 'pending' : 'submitted' });
    if (r.status === 'verified') r.pendingHandling = { values: next, by: H.user().id, at };
    else { Object.assign(r.values, next); r.handledBy = H.user().id; r.headReviewedBy = null; r.headReviewedAt = null; r.updatedAt = at; }
    T.touch(r); H.log('COMPLAINT_HANDLING_UPDATED', r.id, 'Penanganan diperbarui; menunggu verifikasi.', r.outlet); H.save(); return r;
  };
  T.canReviewHandling = (r) => !!r?.pendingHandling && r.pendingHandling.by !== H.user().id && ['manager', 'assistant', 'supervisor'].includes(H.user().role) && A.inScope([r]).length > 0;
  T.reviewHandling = (id, decision, note, rev) => {
    const r = current(id, rev), p = r.pendingHandling, why = String(note || '').trim().slice(0, 700);
    if (!T.canReviewHandling(r)) throw Error('Pembaruan ini tidak dapat diverifikasi oleh akun Anda.');
    if (!['verified', 'rejected'].includes(decision)) throw Error('Keputusan review tidak valid.');
    if (decision === 'rejected' && why.length < 5) throw Error('Tuliskan alasan perbaikan minimal 5 karakter.');
    const at = new Date().toISOString();
    if (decision === 'verified') { Object.assign(r.values, p.values); r.verifiedBy = H.user().id; r.verifiedAt = at; r.handledBy = p.by; }
    r.handlingLog.push({ by: H.user().id, at, status: decision, note: why });
    delete r.pendingHandling; T.touch(r);
    H.log('COMPLAINT_HANDLING_' + decision.toUpperCase(), r.id, decision === 'verified' ? 'Pembaruan penanganan terverifikasi.' : 'Pembaruan penanganan dikembalikan: ' + why, r.outlet); H.save(); return r;
  };
  T.needsAction = (r) => isCase(r) && r.status === 'verified' && (!!r.pendingHandling || r.values.state !== 'Resolved');

  /* ---------- Tampilan ---------- */
  T.duration = (x) => {
    if (x === null || x === undefined) return 'N/A';
    const s = Math.floor(x / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), q = s % 60;
    return [d && d + ' hari', h && h + ' jam', m && m + ' menit', q && q + ' detik'].filter(Boolean).join(' ') || '0 menit';
  };
  const minutes = (m) => m === null || m === undefined ? 'N/A' : Number.isInteger(m) ? T.duration(m * 60000).replace(/^1 hari$/, '24 jam') : m.toLocaleString('id-ID', { maximumFractionDigits: 4 }) + ' menit';
  const stamp = (v) => { const x = typeof v === 'number' ? v : ms(v); return x === null ? 'N/A' : new Date(x).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WITA'; };
  const badge = (s, fallback) => s ? H.badge(s, TONES[s]) : H.badge(fallback || 'N/A', 'gray');
  const fact = (k, label, body) => `<div class="ai-fact" data-ct-out="${k}"><small>${label}</small><strong>${body}</strong></div>`;
  const facts = (values, target) => {
    const x = T.evaluate(values, target);
    return `${fact('response', 'First Response Time', e(T.duration(x.responseMs)))}${x.resolved ? fact('actual', 'Actual Resolution Time', e(T.duration(x.actualMs))) : fact('elapsed', 'Elapsed Time', e(T.duration(x.elapsedMs)))}${fact('status', 'Achievement Status', badge(x.status, x.issue || 'N/A'))}${fact('h24', '24H Compliance', badge(x.h24))}`;
  };
  const sec = (no, title, body, cls = '') => `<section class="ct-sec ${cls}" data-ct-sec="${no}"><h3><span>${no}</span>${title}</h3>${body}</section>`;
  const local = (v) => v ? new Date(ms(v) + 288e5).toISOString().slice(0, 16) : '';

  T.formHTML = (r, schema, fieldHTML) => {
    const v = r?.values || {}, f = (k) => { const x = schema.fields.find((y) => y.key === k); return x ? fieldHTML(x, v[k]) : ''; }, locked = !!r?.target, spv = H.user().role === 'supervisor', draft = r?.draftTarget;
    const lockedField = (k) => { const x = schema.fields.find((y) => y.key === k); return locked ? fieldHTML(x, v[k], true) : f(k); };
    const known = ['caseRef', 'platform', 'category', 'category7P', 'guestName', ...HIDDEN_REFS, 'complaintLevel', 'openedAt', ...HANDLING];
    const extra = schema.fields.filter((x) => !known.includes(x.key)).map((x) => f(x.key)).join('');
    const level = `<label class="field">Complaint Level<select name="v_complaintLevel" required ${locked ? 'disabled' : ''}><option value="">Pilih level</option>${LEVELS.map((l) => `<option value="${l.value}" ${v.complaintLevel === l.value ? 'selected' : ''}>${l.value}</option>`).join('')}</select>${locked ? `<input type="hidden" name="v_complaintLevel" value="${e(v.complaintLevel)}">` : ''}<small class="muted" data-ct-help>Pilih level untuk melihat target standar.</small></label>`;
    const guest = `<label class="field ct-full">Guest Name *<input type="text" name="v_guestName" required maxlength="180" autocomplete="off" placeholder="Masukkan nama tamu" value="${e(v.guestName || '')}"><small class="muted">Gunakan Unknown Guest apabila nama tamu tidak diketahui.</small></label>`;
    const canAdjust = spv && !locked;
    const eff = locked ? r.target.effective : draft?.minutes ?? '';
    return `<div class="ct-form" data-ct-form data-ct-locked="${locked ? 1 : 0}">` +
      sec('01', 'Complaint Information', `<div class="grid-2 ai-field-grid">${lockedField('caseRef')}${['platform', 'category', 'category7P'].map(f).join('')}${guest}${extra}</div>`) +
      sec('02', 'Resolution Time Management', `<div class="grid-2 ai-field-grid">${level}${fact('standard', 'Standard Resolution Time', 'N/A')}<label class="field">Adjusted Target Time (menit)<input type="number" name="ct_target" step="any" inputmode="decimal" value="${e(eff)}" ${canAdjust ? '' : 'disabled'} data-ct-touched="${draft?.minutes ? 1 : 0}"><small class="muted">${locked ? 'Gunakan Sesuaikan target pada detail kasus.' : canAdjust ? 'Lebih dari 0 sampai 1.440 menit.' : 'Hanya SPV yang dapat menyesuaikan target.'}</small></label>${fact('max', 'Maximum Resolution Time', '24 jam')}${fact('deadline', 'Resolution Deadline', 'N/A')}</div><label class="field" data-ct-reason hidden>Adjustment Reason<textarea name="ct_reason" maxlength="700" placeholder="Alasan target berbeda dari standar">${e(draft?.reason || '')}</textarea></label>`, 'ct-gold') +
      sec('03', 'Complaint Handling', `<div class="grid-2 ai-field-grid">${lockedField('openedAt')}${HANDLING.map(f).join('')}</div>`) +
      sec('04', 'Automatic Calculation', `<div class="ct-facts" data-ct-calc></div>`) + '</div>';
  };
  T.readForm = (fd) => fd.has('ct_target') ? { minutes: String(fd.get('ct_target') ?? '').trim(), reason: String(fd.get('ct_reason') || '').trim() } : null;
  T.refreshForm = (root, source) => {
    const form = root.closest('form'), val = (n) => { const x = form.querySelector(`[name="${n}"]:not([type=hidden])`) || form.querySelector(`[name="${n}"]`); return x ? x.value : ''; };
    const lv = LEVELS.find((l) => l.value === val('v_complaintLevel')), input = form.querySelector('[name=ct_target]'), locked = root.dataset.ctLocked === '1';
    if (source === input) input.dataset.ctTouched = input.value === '' ? '0' : '1';
    if (!locked && input.dataset.ctTouched !== '1') input.value = lv ? lv.minutes : '';
    form.querySelector('[name=v_guestName]').setCustomValidity(hasGuest(val('v_guestName')) ? '' : GUEST_MESSAGE);
    const raw = input.value.trim(), m = raw === '' ? null : Number(raw), ok = m !== null && Number.isFinite(m) && m > 0 && m <= MAX;
    const iso = (x) => x ? x + (x.length === 16 ? ':00' : '') + '+08:00' : '', values = { openedAt: iso(val('v_openedAt')), respondedAt: iso(val('v_respondedAt')), state: val('v_state'), resolvedAt: iso(val('v_resolvedAt')) };
    const target = lv && ok ? { effective: m } : null, x = T.evaluate(values, target), set = (k, html) => { root.querySelector(`[data-ct-out="${k}"] strong`).innerHTML = html; };
    root.querySelector('[data-ct-help]').textContent = lv ? lv.help : 'Pilih level untuk melihat target standar.';
    set('standard', lv ? lv.label : 'N/A'); set('deadline', x.deadline === null ? 'N/A' : e(stamp(x.deadline)));
    const differs = !locked && lv && m !== lv.minutes && !input.disabled, box = root.querySelector('[data-ct-reason]');
    box.hidden = !differs; box.querySelector('textarea').required = !!differs;
    input.setCustomValidity(input.disabled || raw === '' || ok ? '' : 'Isi lebih dari 0 sampai 1.440 menit.');
    root.querySelector('[data-ct-calc]').innerHTML = facts(values, target);
  };
  ['input', 'change'].forEach((t) => document.addEventListener(t, (ev) => { const form = ev.target.closest && ev.target.closest('form[data-form="analyticsEntry"]'), root = form && form.querySelector('[data-ct-form]'); if (root) T.refreshForm(root, ev.target); }));
  T.mountForm = () => { const root = document.querySelector('.modal [data-ct-form]'); if (root) T.refreshForm(root); };

  T.historyHTML = (r) => {
    const h = r.target?.history || [];
    if (!r.target) return '<p class="small muted">Kasus ini dicatat sebelum target per level berlaku, sehingga tidak memiliki target.</p>';
    return `<p class="small muted">Level ${e(r.values.complaintLevel)} · standar ${e(minutes(r.target.standard))} · target awal ${e(minutes(r.target.initial))}</p>` + (h.length ? `<div class="table-wrap"><table data-ct-history><thead><tr><th>Waktu perubahan</th><th>Oleh</th><th>Target</th><th>Tenggat</th><th>Alasan</th></tr></thead><tbody>${h.map((x) => `<tr><td>${e(stamp(x.at))}</td><td>${e(H.accountName(x.by))}</td><td>${e(minutes(x.from))} → ${e(minutes(x.to))}</td><td>${e(stamp(x.deadlineFrom))} → ${e(stamp(x.deadlineTo))}</td><td>${e(x.reason)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted">Belum ada penyesuaian target.</p>');
  };
  const pendingHTML = (p) => `<div class="notice" data-ct-pending><div><strong>Pembaruan menunggu verifikasi</strong><p>Status ${e(p.values.state)}${p.values.resolvedAt ? ' · selesai ' + e(stamp(p.values.resolvedAt)) : ''} · respons ${e(stamp(p.values.respondedAt))}<br>${e(p.values.resolution)}<br>Diajukan ${e(H.accountName(p.by))}, ${e(stamp(p.at))}. Dashboard memakai data terverifikasi terakhir.</p></div></div>`;
  T.actions = (r, dashboardId) => {
    if (!isCase(r)) return '';
    const btn = (act, text, cls = '') => `<button class="btn btn-sm ${cls}" data-act="${act}" data-record="${e(r.id)}" data-id="${e(dashboardId)}">${text}</button>`;
    return (T.canReviewHandling(r) ? btn('ct-review', 'Verifikasi pembaruan', 'btn-primary') : '') + (T.handlingBlock(r) ? '' : btn('ct-handling', 'Perbarui penanganan')) + (T.lockReason(r) ? '' : btn('ct-adjust', 'Sesuaikan target'));
  };
  T.detailHTML = (r, dashboardId) => {
    if (!isCase(r)) return '';
    const x = T.evaluate(r.values, r.target), lock = r.target && H.user().role === 'supervisor' ? T.lockReason(r) : '', acts = T.actions(r, dashboardId);
    return `<div class="stack" data-ct-detail>${sec('A', 'Target penyelesaian', `<div class="ct-facts">${fact('effective', 'Target berlaku', e(minutes(x.effective)))}${fact('deadline', 'Resolution Deadline', x.deadline === null ? 'N/A' : e(stamp(x.deadline)))}${facts(r.values, r.target)}</div>${lock ? `<p class="small" data-ct-lock>${H.badge('Terkunci', 'gray')} ${e(lock)}</p>` : ''}`, 'ct-gold')}${r.pendingHandling ? pendingHTML(r.pendingHandling) : ''}${sec('B', 'Riwayat penyesuaian target', T.historyHTML(r))}<p class="small muted">Riwayat demo tersimpan di browser ini saja.</p>${acts ? `<div class="row wrap">${acts}</div>` : ''}</div>`;
  };

  T.summaryHTML = (r) => isCase(r) ? `<div class="ct-facts">${facts(r.values, r.target)}</div>${T.historyHTML(r)}` : '';

  const fail = (error) => H.toast(error?.message || 'Data belum tersimpan.');
  const open = (el) => { if (!H.has('analytics') || !A.canViewDashboard('complaints')) throw Error('Dashboard berada di luar kewenangan akun Anda.'); return current(el.dataset.record); };
  const done = (text) => { H.closeModal(); H.render(); H.toast(text); };
  const head = (r) => `<input type="hidden" name="recordId" value="${e(r.id)}"><input type="hidden" name="rev" value="${r.rev || 0}"><p><strong>${e(r.values.caseRef)}</strong> · ${e(H.outletName(r.outlet))} · diterima ${e(stamp(r.values.openedAt))}</p>`;
  H.actions['ct-adjust'] = (el) => { try {
    const r = open(el), lock = T.lockReason(r); if (lock) throw Error(lock);
    H.modal('Sesuaikan target penyelesaian', `<form data-form="complaintAdjust" class="stack">${head(r)}<div class="ct-facts">${fact('standard', 'Standard Resolution Time', e(minutes(r.target.standard)))}${fact('effective', 'Target berlaku', e(minutes(r.target.effective)))}${fact('deadline', 'Tenggat berlaku', e(stamp(T.evaluate(r.values, r.target).deadline)))}</div><label class="field">Target baru (menit)<input type="number" name="minutes" step="any" required value="${e(r.target.effective)}"><small class="muted">Lebih dari 0 sampai 1.440 menit, dihitung sejak waktu diterima.</small></label><label class="field">Alasan penyesuaian<textarea name="reason" required minlength="${MIN_REASON}" maxlength="700"></textarea></label><button class="btn btn-primary" type="submit">Simpan target</button></form>`);
  } catch (error) { fail(error); } };
  H.forms.complaintAdjust = (fd) => { try { const r = T.adjust(String(fd.get('recordId')), String(fd.get('minutes') ?? ''), fd.get('reason'), fd.get('rev')); done('Target menjadi ' + minutes(r.target.effective) + '.'); } catch (error) { fail(error); } };
  H.actions['ct-handling'] = (el) => { try {
    const r = open(el), block = T.handlingBlock(r); if (block) throw Error(block);
    const v = r.pendingHandling?.values || r.values;
    H.modal('Perbarui penanganan', `<form data-form="complaintHandling" class="stack">${head(r)}<div class="grid-2 ai-field-grid"><label class="field">Waktu respons pertama<input type="datetime-local" name="respondedAt" value="${e(local(v.respondedAt))}"></label><label class="field">Status kasus<select name="state">${A.schemas.complaints.fields.find((f) => f.key === 'state').options.map((o) => `<option ${v.state === o ? 'selected' : ''}>${e(o)}</option>`).join('')}</select></label><label class="field">Waktu selesai<input type="datetime-local" name="resolvedAt" value="${e(local(v.resolvedAt))}"><small class="muted">Wajib untuk status Resolved.</small></label></div><label class="field">Tindakan / hasil<textarea name="resolution" required maxlength="1500">${e(v.resolution)}</textarea></label><p class="small muted">Pembaruan diverifikasi oleh orang lain sebelum masuk dashboard.</p><button class="btn btn-primary" type="submit">Kirim pembaruan</button></form>`);
  } catch (error) { fail(error); } };
  H.forms.complaintHandling = (fd) => { try {
    const r = A.ensure().records.find((x) => x.id === fd.get('recordId')), input = Object.fromEntries(HANDLING.map((k) => [k, String(fd.get(k) ?? '').trim()]));
    T.updateHandling(String(fd.get('recordId')), r ? T.keepStored({ values: { ...r.values, ...(r.pendingHandling?.values || {}) } }, input) : input, fd.get('rev')); done('Pembaruan dikirim untuk verifikasi.');
  } catch (error) { fail(error); } };
  H.actions['ct-review'] = (el) => { try {
    const r = open(el); if (!T.canReviewHandling(r)) throw Error('Pembaruan ini tidak dapat diverifikasi oleh akun Anda.');
    H.modal('Verifikasi pembaruan penanganan', `<form data-form="complaintHandlingReview" class="stack">${head(r)}${pendingHTML(r.pendingHandling)}<div class="ct-facts">${facts({ ...r.values, ...r.pendingHandling.values }, r.target)}</div><label class="field">Keputusan<select name="decision"><option value="verified">Terima pembaruan</option><option value="rejected">Kembalikan</option></select></label><label class="field">Catatan reviewer<textarea name="note" maxlength="700" placeholder="Wajib bila dikembalikan"></textarea></label><button class="btn btn-primary" type="submit">Simpan keputusan</button></form>`);
  } catch (error) { fail(error); } };
  H.forms.complaintHandlingReview = (fd) => { try { const d = String(fd.get('decision')); T.reviewHandling(String(fd.get('recordId')), d, fd.get('note'), fd.get('rev')); done(d === 'verified' ? 'Pembaruan terverifikasi.' : 'Pembaruan dikembalikan.'); } catch (error) { fail(error); } };
})();
