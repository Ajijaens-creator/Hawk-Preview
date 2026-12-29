/* JAENS ERP · Portal HRD · model F4 Rekrutmen sampai Penempatan — DATA DEMO / SIMULASI.
   Permintaan tenaga → lowongan (publik) → lamaran → screening (simulasi AI, bukti per kriteria) → klarifikasi (kartu F3) →
   shortlist → interview (Event ID stabil) → uji praktik (rubric per posisi) → keputusan → penawaran → kontrak & dokumen →
   konversi profil (Employee ID F2, mulai efektif) → onboarding (template F3) → penempatan & akun (role F1).
   Memakai hr.vacancies F1 (ID sama). Memperluas HR.EXT. Deterministik, tanpa jaringan. */
const HR4 = (() => {
  const H = (typeof HR !== 'undefined') ? HR : require('./hrd-model.js');
  const TODAY = H.TODAY;
  const now = () => `${TODAY} ${new Date().toTimeString().slice(0, 5)}`;
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const STAGES = ['Lamaran Masuk', 'Screening', 'Klarifikasi', 'Shortlist', 'Interview', 'Uji Praktik', 'Keputusan', 'Penawaran & Kontrak', 'Onboarding', 'Penempatan Aktif'];
  const ENDS = ['Ditolak', 'Batal', 'Mengundurkan diri'];
  const CHANNELS = { WEB: 'Website karier', IG: 'Instagram', QR: 'QR di outlet', REF: 'Referensi karyawan', WA: 'WhatsApp' };
  /* F4-NV04-003: Platform Publikasi (Demo Mode). Diisi manual, terpisah dari CHANNELS (tautan berkode) dan sumber lamaran (app.channel). */
  /* NP-HAWK-HRD-F4-NV04-004: pilihan standar ditetapkan PIC = 6 (IG, FB, JobStreet, Indeed, Glints, Lainnya).
     Website Karier & WhatsApp = data historis (P07): tetap tersimpan & tampil, tidak menjadi pilihan baru, masuk filter Lainnya. */
  const PLATFORMS = { IG: 'Instagram', FB: 'Facebook', JS: 'JobStreet', IN: 'Indeed', GL: 'Glints', OTH: 'Lainnya' };
  const LEGACY_PLATFORMS = { WEB: 'Website Karier', WA: 'WhatsApp' };
  const PLATFORM_LABEL = { ...LEGACY_PLATFORMS, ...PLATFORMS };
  /* F4-NV05 (NP-HAWK-HRD-F4-NV05-001): Sumber Lamaran = sumber kandidat (app.channel), BUKAN Platform Publikasi.
     Kode kanal lama tetap; sumber eksternal ditambah untuk rekap & input manual (usulan K08). */
  const SOURCES = { ...CHANNELS, FB: 'Facebook', JS: 'JobStreet', GL: 'Glints', IN: 'Indeed', OTH: 'Lainnya' };
  /* sumber yang lamarannya otomatis tercatat lewat formulir karier → tidak boleh direkap manual (usulan K07, cegah hitung ganda) */
  const AUTO_ONLY = ['WEB'];
  /* NP-HAWK-HRD-F4-NV05-004 T07: Platform kandidat (sumber kandidat, BUKAN Platform Publikasi lowongan). 7 pilihan, satu per lamaran.
     Website Karier otomatis untuk formulir karier (P08). Kode historis QR/REF/WA tetap tersimpan, tampil & difilter sebagai Lainnya. */
  const CAND_PLATFORMS = { WEB: 'Website Karier', IG: 'Instagram', FB: 'Facebook', JS: 'JobStreet', IN: 'Indeed', GL: 'Glints', OTH: 'Lainnya' };
  const MANUAL_PLATFORMS = Object.keys(CAND_PLATFORMS).filter(k => !AUTO_ONLY.includes(k));
  const platformOf = (a) => CAND_PLATFORMS[a.channel] ? a.channel : 'OTH';
  const platformLabel = (a) => { const k = platformOf(a); if (k !== 'OTH') return CAND_PLATFORMS[k]; const n = a.channel === 'OTH' ? a.platformOther : SOURCES[a.channel] || a.channel; return n ? `Lainnya · ${n}` : 'Lainnya'; };
  const otherName = (input) => { const n = String(input.platformOther || '').trim(); if (n.length < 2) throw new Error('Isi nama platform untuk pilihan Lainnya (minimal 2 karakter).'); if (n.length > 60) throw new Error('Nama platform maksimal 60 karakter.'); return n; };
  const slotOf = (input) => String(input.slot || (input.date && input.time ? `${input.date} ${input.time}` : '')).trim();
  /* template formulir & kriteria per posisi (versi kriteria disimpan pada lowongan) */
  const FORMS = {
    'POS-THR': { name: 'Spa Therapist', q: [['techniques', 'Teknik treatment yang dikuasai', 'text'], ['years', 'Pengalaman (tahun) untuk teknik utama', 'number'], ['cert', 'Sertifikasi terapis (nama/nomor)', 'text'], ['sessions', 'Kapasitas sesi per shift', 'number'], ['lang', 'Bahasa', 'text'], ['outletPref', 'Preferensi outlet', 'text'], ['situational', 'Apa yang Anda lakukan bila tekanan pijat membuat tamu tidak nyaman?', 'textarea']],
      criteria: [['C1', 'Pengalaman ≥ 1 tahun teknik utama', (a) => a.years === '' || a.years === undefined ? null : Number(a.years) >= 1], ['C2', 'Sertifikasi terapis', (a) => a.cert ? true : null], ['C3', 'Kapasitas ≥ 4 sesi per shift', (a) => a.sessions === '' || a.sessions === undefined ? null : Number(a.sessions) >= 4], ['C4', 'Bahasa Inggris dasar', (a) => a.lang ? /inggris|english/i.test(a.lang) : null], ['C5', 'Siap shift Pagi/Sore', (a) => a.shiftReady ? a.shiftReady !== 'Tidak' : null], ['C6', 'Respons situasional berorientasi tamu', (a) => !a.situational ? null : /tanya|hentikan|kurangi|sesuaikan|nyaman/i.test(a.situational)]],
      rubric: ['Demonstrasi teknik (Balinese / hot stone)', 'Kebersihan & persiapan ruang', 'Komunikasi dengan tamu', 'Ketepatan durasi'] },
    'POS-RCP': { name: 'Spa Receptionist', q: [['frontdesk', 'Pengalaman front desk (tahun)', 'number'], ['volume', 'Volume reservasi per hari yang pernah ditangani', 'number'], ['pos', 'Sistem booking/POS yang pernah dipakai', 'text'], ['lang', 'Bahasa', 'text'], ['situational', 'Dua tamu memesan slot yang sama. Apa langkah Anda?', 'textarea']],
      criteria: [['C1', 'Pengalaman front desk ≥ 1 tahun', (a) => a.frontdesk === '' || a.frontdesk === undefined ? null : Number(a.frontdesk) >= 1], ['C2', 'Pernah memakai booking/POS', (a) => a.pos ? true : null], ['C3', 'Bahasa Inggris', (a) => a.lang ? /inggris|english/i.test(a.lang) : null], ['C4', 'Siap shift Pagi/Sore', (a) => a.shiftReady ? a.shiftReady !== 'Tidak' : null], ['C5', 'Respons situasional (slot ganda)', (a) => !a.situational ? null : /tawarkan|alternatif|maaf|jadwal ulang|cek/i.test(a.situational)]],
      rubric: ['Simulasi reservasi', 'Penanganan tamu', 'Pencatatan transaksi POS', 'Bahasa & sikap'] },
    GEN: { name: 'Posisi lain', q: [['exp', 'Pengalaman relevan (tahun)', 'number'], ['portfolio', 'Tautan portofolio / contoh kerja', 'text'], ['situational', 'Ceritakan satu hasil kerja terbaik Anda', 'textarea']],
      criteria: [['C1', 'Pengalaman relevan ≥ 1 tahun', (a) => a.exp === '' || a.exp === undefined ? null : Number(a.exp) >= 1], ['C2', 'Bukti kerja / portofolio', (a) => a.portfolio ? true : null], ['C3', 'Siap mulai ≤ 30 hari', (a) => a.startReady ? a.startReady <= addDays(TODAY, 30) : null]],
      rubric: ['Kompetensi teknis', 'Contoh kerja', 'Komunikasi', 'Kecocokan tim'] }
  };
  const formOf = (position) => FORMS[position] || FORMS.GEN;
  const EXCLUDED = ['Foto', 'KTP', 'Ciri tulisan tangan', 'Asesmen kepribadian'];

  function seed(hr) {
    const vac = (o) => ({ demo: true, criteriaVersion: 1, channels: ['WEB', 'IG', 'QR'], shift: 'Pagi/Sore', ...o });
    /* vacancies F1 diperkaya, ID tetap */
    const v1 = hr.vacancies.find(v => v.id === 'VAC-2611-001'), v2 = hr.vacancies.find(v => v.id === 'VAC-2611-002');
    if (v1) Object.assign(v1, vac({ position: 'POS-THR', req: 'REQ-HR-2611-001', status: 'Dipublikasikan', published: '2026-11-08', resp: 'Melayani 4–6 treatment per shift sesuai SOP JAENS; menjaga kebersihan ruang; mencatat layanan di POS.' }));
    if (v1 && !v1.platforms) v1.platforms = ['IG', 'FB', 'JS', 'IN'];
    if (v2 && !v2.platforms) Object.assign(v2, { platforms: ['GL', 'OTH'], platformOther: 'Komunitas Spa Bali' });
    if (v2) Object.assign(v2, vac({ position: 'POS-RCP', req: 'REQ-HR-2611-002', status: 'Dipublikasikan', published: '2026-11-05', resp: 'Reservasi, check-in tamu, pembayaran di POS, koordinasi jadwal therapist.' }));
    if (!hr.vacancies.some(v => v.id === 'VAC-2610-009')) hr.vacancies.push(vac({ id: 'VAC-2610-009', title: 'Therapist', position: 'POS-THR', location: 'OUT-SHT', count: 1, status: 'Ditutup', source: 'Pengganti resign Okt', published: '2026-10-01', closed: '2026-10-25', resp: 'Lowongan Oktober (sudah ditutup).' }));
    if (!hr.vacancies.some(v => v.id === 'VAC-2611-003')) hr.vacancies.push(vac({ id: 'VAC-2611-003', title: 'Content Creator', position: 'POS-CRT', location: 'LOC-HQ', count: 1, status: 'Draf', req: 'REQ-HR-2611-003', source: 'Rencana konten 2027', channels: ['WEB'], shift: 'Kantor', resp: 'Produksi konten foto/video treatment.' }));
    const reqs = [
      { id: 'REQ-HR-2611-001', outlet: 'OUT-UBD', position: 'POS-THR', count: 3, shift: 'Pagi/Sore', skills: 'Balinese massage, hot stone', pic: 'EMP-0145', status: 'Disetujui', source: 'Utility Spa Ubud 106% (F5)', task: null, approvals: [{ stage: 'Operational Manager', by: 'Eni Restini (Operational Manager)', at: '2026-11-07 10:00' }, { stage: 'Manager HRD', by: 'Made Gunarsa (Manager HRD)', at: '2026-11-07 14:00' }], vacancy: 'VAC-2611-001', criteriaVersion: 1, demo: true },
      { id: 'REQ-HR-2611-002', outlet: 'OUT-BSM', position: 'POS-RCP', count: 1, shift: 'Sore', skills: 'Front desk, POS', pic: 'EMP-0145', status: 'Disetujui', source: 'Pengganti resign', task: null, approvals: [{ stage: 'Operational Manager', by: 'Eni Restini (Operational Manager)', at: '2026-11-04 09:00' }, { stage: 'Manager HRD', by: 'Made Gunarsa (Manager HRD)', at: '2026-11-04 11:00' }], vacancy: 'VAC-2611-002', criteriaVersion: 1, demo: true },
      { id: 'REQ-HR-2611-003', outlet: 'LOC-HQ', position: 'POS-CRT', count: 1, shift: 'Kantor', skills: 'Video, editing', pic: 'EMP-0145', status: 'Disetujui', source: 'Rencana konten 2027', task: null, approvals: [{ stage: 'Manager divisi', by: 'Gede Arsana C (Marketing Manager)', at: '2026-11-10 09:00' }, { stage: 'Manager HRD', by: 'Made Gunarsa (Manager HRD)', at: '2026-11-10 15:00' }], vacancy: 'VAC-2611-003', criteriaVersion: 1, demo: true }
    ];
    const C = (id, name, email, phone) => ({ id, name, email, phone, demo: true });
    const candidates = [C('CAN-0001', 'Ni Kadek Sekar Arum', 'sekar.arum@example.invalid', '0812-1000-0001'), C('CAN-0002', 'I Made Bayu Pramana', 'bayu.p@example.invalid', '0812-1000-0002'), C('CAN-0003', 'Ni Putu Ayu Kirana', 'ayu.kirana@example.invalid', '0812-1000-0003'), C('CAN-0004', 'Ni Wayan Melati Sari', 'melati@example.invalid', '0812-1000-0004'), C('CAN-0005', 'I Komang Dharma Yasa', 'dharma@example.invalid', '0812-1000-0005'), C('CAN-0006', 'Ni Luh Gita Pertiwi', 'gita@example.invalid', '0812-1000-0006'), C('CAN-0007', 'Ni Nyoman Aprilioni', 'aprilioni@example.invalid', '0812-1000-0007')];
    const A = (id, cand, vac, stage, answers, extra = {}) => ({ id, cand, vac, channel: extra.channel || 'WEB', sourceAnswer: extra.sourceAnswer || 'Instagram JAENS', answers, docs: extra.docs || [{ id: `DOC-${id}-CV`, kind: 'CV', name: 'cv.pdf (sintetis)' }], submittedAt: extra.at || '2026-11-10 09:00', stage, history: [{ at: extra.at || '2026-11-10 09:00', by: 'Kandidat', from: null, to: 'Lamaran Masuk', reason: 'Dikirim dari formulir publik' }], screening: null, interview: null, rubric: null, decision: null, offer: null, contract: null, emp: null, onboarding: null, placement: null, clarify: [], submitKey: id, demo: true, ...(extra.more || {}) });
    const thrOk = { techniques: 'Balinese massage, hot stone, reflexology', years: '3', cert: 'LSP Spa Therapist 2023', sessions: '5', lang: 'Indonesia, Inggris', outletPref: 'Spa Ubud', shiftReady: 'Pagi/Sore', situational: 'Saya tanya kenyamanan tamu, kurangi tekanan dan sesuaikan teknik.', salary: '3000000', startReady: '2026-12-01', ivPref: '2026-11-17 10:00' };
    const apps = [
      A('APP-2611-0001', 'CAN-0001', 'VAC-2611-001', 'Shortlist', thrOk, { channel: 'IG', more: {} }),
      A('APP-2611-0002', 'CAN-0002', 'VAC-2611-001', 'Lamaran Masuk', { ...thrOk, years: '1', cert: '', sessions: '4', lang: 'Indonesia', situational: 'Lanjutkan saja sesuai SOP.' }, { channel: 'QR', sourceAnswer: 'Poster di outlet' }),
      A('APP-2611-0003', 'CAN-0003', 'VAC-2611-001', 'Interview', { ...thrOk, years: '2', sessions: '6' }, { channel: 'WEB' }),
      A('APP-2611-0004', 'CAN-0004', 'VAC-2611-002', 'Screening', { frontdesk: '2', volume: '40', pos: 'Moka POS', lang: 'Indonesia, Inggris', shiftReady: 'Sore', situational: 'Minta maaf, cek jadwal, tawarkan alternatif slot terdekat.', salary: '3200000', startReady: '2026-12-01' }, { channel: 'WEB' }),
      A('APP-2611-0005', 'CAN-0003', 'VAC-2611-002', 'Lamaran Masuk', { frontdesk: '', volume: '', pos: '', lang: 'Indonesia, Inggris', shiftReady: 'Pagi/Sore', situational: 'Cek jadwal lalu tawarkan alternatif.', startReady: '2026-12-01' }, { channel: 'WEB', at: '2026-11-11 08:00' }),
      A('APP-2611-0006', 'CAN-0005', 'VAC-2611-001', 'Ditolak', { ...thrOk, years: '0', cert: '', sessions: '2' }, { channel: 'WA' })
    ];
    /* F4-NV08 (NP-HAWK-HRD-F4-NV08-001, usulan C07): contoh kandidat input manual yang sudah diundang interview */
    apps.push(A('APP-2611-0007', 'CAN-0007', 'VAC-2611-002', 'Interview', {}, { channel: 'JS', sourceAnswer: 'Input manual Recruitment', docs: [], at: '2026-11-12 11:00', more: { manual: true } }));
    apps[6].history = [{ at: '2026-11-12 11:00', by: 'Harja (Koordinator Rekrutmen)', from: null, to: 'Shortlist', reason: 'Input manual: kandidat eksternal sudah diundang interview' }, { at: '2026-11-12 11:00', by: 'Harja (Koordinator Rekrutmen)', from: 'Shortlist', to: 'Interview', reason: 'IV-2611-0002 · 2026-11-20 10:00' }];
    apps[5].history.push({ at: '2026-11-11 10:00', by: 'Harja (Koordinator Rekrutmen)', from: 'Screening', to: 'Ditolak', reason: 'Belum memenuhi pengalaman minimum' });
    /* F4-NV05 rekap lamaran eksternal (DATA DEMO): satu baris per periode × lowongan × sumber */
    const RK = (id, period, vac, channel, count) => ({ id, period, vac, channel, count, by: 'Harja (Koordinator Rekrutmen)', at: '2026-11-12 16:00', revisions: [], demo: true });
    const intakes = [RK('RKP-2611-001', '2026-11', 'VAC-2611-001', 'IG', 35), RK('RKP-2611-002', '2026-11', 'VAC-2611-001', 'FB', 18), RK('RKP-2611-003', '2026-11', 'VAC-2611-002', 'JS', 12), RK('RKP-2611-004', '2026-11', 'VAC-2611-002', 'WA', 9)];
    return { seeded: true, reqs, candidates, apps, intakes, seq: { req: 10, vac: 10, app: 100, cand: 100, iv: 100, offer: 100, ctr: 100, evt: 1000, rkp: 100 } };
  }
  function ensure(hr) {
    if (hr.f2 && hr.f2.f4) { hr.f4 = hr.f2.f4; delete hr.f2.f4; }
    if (!hr.f4 || !hr.f4.seeded) {
      const keep = hr.f4; hr.f4 = seed(hr);
      hr.f4.apps.forEach(a => { if (!a.manual && ['Shortlist', 'Interview', 'Screening'].includes(a.stage) || a.stage === 'Ditolak') runScreen(hr, a, 'Seed fixture'); });
      const a3 = hr.f4.apps.find(a => a.id === 'APP-2611-0003'); if (a3) a3.interview = { id: 'IV-2611-0001', eventId: 'GCAL-EVT-0001', slot: '2026-11-16 10:00', interviewers: ['EMP-0145', 'EMP-0153'], status: 'Dikonfirmasi', sync: 'OK', meet: 'https://meet.example.invalid/abc-defg-hij', history: [{ at: '2026-11-12 09:00', by: 'Harja (Koordinator Rekrutmen)', slot: '2026-11-16 10:00', note: 'Dijadwalkan' }] };
      seedNv08(hr.f4);
      hr.f4.apps.forEach(a => { if (!a.screening) a.screening = { status: 'Menunggu', version: 1, runs: 0 }; });
      if (keep) for (const k of ['reqs', 'candidates', 'apps', 'intakes']) hr.f4[k].push(...(keep[k] || []));
    }
    if (!hr.f4.intakes) hr.f4.intakes = [];
    /* migrasi data demo lama (localStorage sebelum NV08): tambahkan contoh APP-2611-0007 sekali saja, hanya bila dataset demo masih ada */
    if (!hr.f4.nv08 && hr.f4.apps.some(a => a.demo && a.id === 'APP-2611-0003') && !hr.f4.apps.some(a => a.id === 'APP-2611-0007')) {
      const s = seed(hr); const c = s.candidates.find(x => x.id === 'CAN-0007'), a = s.apps.find(x => x.id === 'APP-2611-0007');
      if (!hr.f4.candidates.some(x => x.id === c.id)) hr.f4.candidates.push(c);
      a.screening = { status: 'Menunggu', version: 1, runs: 0 }; hr.f4.apps.push(a); seedNv08(hr.f4);
    }
    hr.f4.nv08 = true;
    if (!hr.f4.nv044) { const v1 = vacOf(hr, 'VAC-2611-001'), v2 = vacOf(hr, 'VAC-2611-002'); if (v1?.demo && !Array.isArray(v1.platforms)) v1.platforms = ['IG', 'FB', 'JS', 'IN']; if (v2?.demo && !Array.isArray(v2.platforms)) Object.assign(v2, { platforms: ['GL', 'OTH'], platformOther: 'Komunitas Spa Bali' }); hr.f4.nv044 = true; }
    if (!hr.f4.seq.rkp) hr.f4.seq.rkp = 100;
    return hr.f4;
  }
  function seedNv08(f4) { const a = f4.apps.find(x => x.id === 'APP-2611-0007'); if (a && !a.interview) a.interview = { id: 'IV-2611-0002', eventId: 'GCAL-EVT-0002', slot: '2026-11-20 10:00', interviewers: ['EMP-0143'], status: 'Menunggu konfirmasi', sync: 'OK', meet: 'https://meet.example.invalid/klm-nopq-rst', invites: 1, history: [{ at: '2026-11-12 11:00', by: 'Harja (Koordinator Rekrutmen)', slot: '2026-11-20 10:00', note: 'Dijadwalkan' }] }; }
  const vacOf = (hr, id) => hr.vacancies.find(v => v.id === id);
  /* NP-HAWK-HRD-F4-NV04-004 P01: Terpenuhi = kandidat Bergabung (Penempatan Aktif) pada lowongan permintaan itu,
     dihitung per Application ID, maks. sebanyak kebutuhan (carry-over/extra join tidak ditetapkan, P05). */
  const joinedApp = (a) => a.stage === 'Penempatan Aktif' || a.placement?.status === 'Aktif';
  const filledOf = (hr, r) => r.vacancy ? Math.min(r.count, (hr.f4?.apps || []).filter(a => a.vac === r.vacancy && joinedApp(a)).length) : 0;
  const reqOf = (hr, id) => ensure(hr).reqs.find(r => r.id === id);
  const appOf = (hr, id) => ensure(hr).apps.find(a => a.id === id);
  const candOf = (hr, id) => ensure(hr).candidates.find(c => c.id === id);
  const publicVacancies = (hr) => hr.vacancies.filter(v => v.status === 'Dipublikasikan');
  function runScreen(hr, a, by, fail) {
    const v = vacOf(hr, a.vac), f = formOf(v.position);
    if (fail) { a.screening = { status: 'Gagal', version: v.criteriaVersion, at: now(), by, error: 'Layanan screening (simulasi) tidak merespons', runs: (a.screening?.runs || 0) + 1 }; return a.screening; }
    const items = f.criteria.map(([id, label, fn]) => { const r = fn(a.answers); return { id, label, status: r === null ? 'Perlu Klarifikasi' : r ? 'Terpenuhi' : 'Tidak Sesuai', evidence: evidenceFor(id, f, a) }; });
    a.screening = { status: 'Selesai', version: v.criteriaVersion, at: now(), by, items, excluded: EXCLUDED, runs: (a.screening?.runs || 0) + 1, summary: { ok: items.filter(i => i.status === 'Terpenuhi').length, clar: items.filter(i => i.status === 'Perlu Klarifikasi').length, no: items.filter(i => i.status === 'Tidak Sesuai').length } };
    return a.screening;
  }
  const EVID = { C1: ['years', 'frontdesk', 'exp'], C2: ['cert', 'pos', 'portfolio'], C3: ['sessions', 'lang', 'startReady'], C4: ['lang', 'shiftReady'], C5: ['shiftReady', 'situational'], C6: ['situational'] };
  function evidenceFor(id, f, a) { const keys = (EVID[id] || []).filter(k => f.q.some(q => q[0] === k) || k === 'shiftReady' || k === 'startReady'); const k = keys.find(x => a.answers[x] !== undefined) || keys[0]; return k ? { field: k, value: a.answers[k] || '' } : null; }
  const move = (a, to, by, reason) => { a.history.push({ at: now(), by, from: a.stage, to, reason: reason || null }); a.stage = to; };
  const scopeApps = (hr, role) => { const f4 = ensure(hr), d = H.roleDef(role); if (['owner', 'hrd', 'hrd-ops', 'hg-lead'].includes(role)) return f4.apps; if (role === 'outlet-spv') return f4.apps.filter(a => vacOf(hr, a.vac)?.location === 'OUT-UBD' && (a.interview?.interviewers || []).includes(hr.roleEmp[role]) || ['Onboarding', 'Penempatan Aktif'].includes(a.stage) && vacOf(hr, a.vac)?.location === 'OUT-UBD'); if (role === 'ops-manager') return f4.apps.filter(a => /^OUT-/.test(vacOf(hr, a.vac)?.location || '')); return []; };
  const canSeeDocs = (role) => ['owner', 'hrd', 'hrd-ops'].includes(role);

  /* ---------- F4-NV05 Manajemen Kandidat (usulan K01–K15, Demo Mode) ----------
     Tahap kumulatif dibaca dari BUKTI pada lamaran (bukan status terakhir, bukan histori seed yang tidak lengkap):
     Diundang = punya jadwal interview · Diinterview = rubric terisi · Diterima = pernah diputuskan Diterima · Bergabung = Penempatan Aktif. */
  const everAccepted = (a) => a.decision?.value === 'Diterima' || (a.decision?.history || []).some(x => x.value === 'Diterima');
  const reached = (a) => ({ invited: !!a.interview, interviewed: !!a.rubric || !!a.interview?.attended, accepted: everAccepted(a), joined: a.stage === 'Penempatan Aktif' || a.placement?.status === 'Aktif' });
  /* status tampilan (K02). null = belum diundang (tidak tampil di tabel utama, tetap tersimpan) */
  const CAND_STATUS = ['Diundang', 'Tidak Hadir', 'Diinterview', 'Ditolak', 'Diterima', 'Menunggu Bergabung', 'Mengundurkan Diri', 'Bergabung'];
  function candStatus(a) {
    if (!a.interview) return null;
    if (a.stage === 'Mengundurkan diri') return 'Mengundurkan Diri';
    if (a.stage === 'Ditolak' || a.stage === 'Batal') return 'Ditolak';
    if (a.stage === 'Penempatan Aktif' || a.placement?.status === 'Aktif') return 'Bergabung';
    if (a.offer?.status === 'Diterima kandidat') return 'Menunggu Bergabung';
    if (a.decision?.value === 'Diterima') return 'Diterima';
    if (a.rubric || a.interview.attended) return 'Diinterview';
    if (a.interview.noShow) return 'Tidak Hadir';
    return 'Diundang';
  }
  const appPeriod = (a) => String(a.submittedAt || '').slice(0, 7);
  /* NP-HAWK-HRD-F4-NV05-005 T02: pilihan pop-up Update Status Kandidat. Status tetap dihitung dari data (candStatus); setiap pilihan
     menjalankan aksi existing sehingga syarat, urutan tahap & role tidak berubah (P01–P05). Satu sumber untuk view & validasi model. */
  const UPDATE_STATUS = ['Diundang', 'Diinterview', 'Tidak Hadir', 'Diterima', 'Ditolak', 'Menunggu Bergabung', 'Bergabung'];
  function statusOptions(a, role) {
    const cur = candStatus(a), staffR = ['owner', 'hrd', 'hrd-ops'].includes(role), mgr = ['owner', 'hrd'].includes(role);
    const END = ['Bergabung', 'Ditolak', 'Mengundurkan Diri'];
    return UPDATE_STATUS.map(s => {
      const o = (ok, why) => ({ s, ok: !!ok, why: why || '' });
      if (!cur) return o(false, 'Kandidat belum diundang interview.');
      if (s === cur) return o(false, 'Status saat ini.');
      if (END.includes(cur)) return o(false, `Status akhir (${cur}).`);
      if (!staffR) return o(false, 'Perubahan status khusus HRD.');
      switch (s) {
        case 'Diundang': return o(false, cur === 'Tidak Hadir' ? 'Gunakan Reschedule Interview untuk menjadwalkan ulang.' : 'Sudah melewati tahap undangan.');
        case 'Diinterview': return cur === 'Diundang' ? o(true, 'Kandidat sudah mengikuti interview.') : o(false, cur === 'Tidak Hadir' ? 'Jadwalkan ulang interview terlebih dahulu.' : 'Sudah melewati tahap interview.');
        case 'Tidak Hadir': return cur === 'Diundang' ? o(true, 'Kandidat tidak hadir pada jadwal interview.') : o(false, cur === 'Tidak Hadir' ? 'Status saat ini.' : 'Sudah melewati tahap interview.');
        case 'Diterima': case 'Ditolak':
          if (cur !== 'Diinterview') return o(false, ['Diundang', 'Tidak Hadir'].includes(cur) ? 'Kandidat belum diinterview & dinilai.' : 'Keputusan sudah dibuat.');
          if (!a.rubric) return o(false, 'Isi Penilaian Interview & Uji Praktik terlebih dahulu.');
          return mgr ? o(true, s === 'Diterima' ? 'Keputusan penerimaan oleh Manager HRD.' : 'Keputusan penolakan oleh Manager HRD.') : o(false, 'Keputusan oleh Manager HRD.');
        case 'Menunggu Bergabung':
          if (cur !== 'Diterima') return o(false, 'Setelah kandidat Diterima & menerima Penawaran Kerja.');
          return a.offer?.status === 'Terkirim' ? o(true, `Kandidat menerima Penawaran Kerja (mulai ${a.offer.start}).`) : o(false, 'Kirim Penawaran Kerja terlebih dahulu.');
        case 'Bergabung':
          if (cur !== 'Menunggu Bergabung') return o(false, 'Setelah kandidat menerima Penawaran Kerja.');
          if (!a.emp) return o(false, 'Kontrak belum ditandatangani (dokumen wajib terverifikasi).');
          if (!a.onboarding) return o(false, 'Buat paket Onboarding terlebih dahulu.');
          if (a.placement) return o(false, `Penempatan sudah ${a.placement.status}.`);
          if (a.offer.start > TODAY) return o(false, `Tanggal mulai ${a.offer.start} belum tiba.`);
          return mgr ? o(true, 'Persyaratan lengkap. Konfirmasi oleh Manager HRD.') : o(false, 'Konfirmasi Bergabung oleh Manager HRD.');
      }
      return o(false, '');
    });
  }
  /* ---------- F4-NV08 Manajemen Interview (NP-HAWK-HRD-F4-NV08-001, usulan C01–C08) ----------
     Status interview per Application ID (satu objek interview per lamaran, jadwal ulang tidak menggandakan):
     Diinterview = klik Diinterview (interview.attended) ATAU rubric terisi (C08, termasuk yang sudah lanjut ke Keputusan) ·
     Tidak Hadir = interview.noShow aktif · Menunggu Interview = sisanya. Rubric tetap syarat masuk Keputusan (C01, tanpa bypass). */
  const IV_STATUS = ['Menunggu Interview', 'Diinterview', 'Tidak Hadir'];
  function ivStatus(a) { if (!a.interview) return null; if (a.rubric || a.interview.attended) return 'Diinterview'; if (a.interview.noShow) return 'Tidak Hadir'; return 'Menunggu Interview'; }
  /* C03: Periode = bulan jadwal interview terakhir */
  const ivPeriod = (a) => String(a.interview?.slot || '').slice(0, 7);
  /* Summary mengikuti Periode, Lowongan, Outlet/Lokasi (bukan search, status, halaman) */
  function ivSummary(hr, role, f = {}) {
    const list = scopeApps(hr, role).filter(a => a.interview && (!f.vac || a.vac === f.vac) && (!f.outlet || vacOf(hr, a.vac)?.location === f.outlet) && (!f.period || ivPeriod(a) === f.period));
    const n = (s) => list.filter(a => ivStatus(a) === s).length;
    return { menunggu: n('Menunggu Interview'), diinterview: n('Diinterview'), tidakHadir: n('Tidak Hadir'), total: list.length };
  }
  /* cakupan rekap mengikuti cakupan lowongan per role (sama seperti scopeApps) */
  const scopeIntakes = (hr, role) => { const f4 = ensure(hr); if (['owner', 'hrd', 'hrd-ops', 'hg-lead'].includes(role)) return f4.intakes; if (role === 'outlet-spv') return f4.intakes.filter(r => vacOf(hr, r.vac)?.location === 'OUT-UBD'); if (role === 'ops-manager') return f4.intakes.filter(r => /^OUT-/.test(vacOf(hr, r.vac)?.location || '')); return []; };
  /* Lamaran Masuk = rekap manual + lamaran sistem (formulir karier). Kandidat input manual tidak dihitung lagi karena sudah termasuk rekap (K07). */
  function summary(hr, role, f = {}) {
    const inF = (vacId, period) => { const v = vacOf(hr, vacId); return (!f.vac || vacId === f.vac) && (!f.outlet || v?.location === f.outlet) && (!f.period || period === f.period); };
    const apps = scopeApps(hr, role).filter(a => inF(a.vac, appPeriod(a)));
    const rk = scopeIntakes(hr, role).filter(r => inF(r.vac, r.period));
    const rekap = rk.reduce((t, r) => t + r.count, 0), sys = apps.filter(a => !a.manual).length;
    const n = (k) => apps.filter(a => reached(a)[k]).length;
    return { masuk: rekap + sys, rekap, sys, diundang: n('invited'), diinterview: n('interviewed'), diterima: n('accepted'), bergabung: n('joined') };
  }
  const candInput = (input) => {
    const name = String(input.name || '').trim(), email = String(input.email || '').trim().toLowerCase(), phone = String(input.phone || '').trim();
    if (name.length < 3) throw new Error('Nama kandidat minimal 3 karakter.');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Email tidak valid.');
    if (!email && !phone) throw new Error('Isi email atau nomor HP kandidat.');
    if (phone && !/^[0-9+\-\s]{8,20}$/.test(phone)) throw new Error('Nomor HP tidak valid.');
    return { name, email, phone };
  };

  /* Profil Karier: validasi field form (master posisi & outlet existing, tanpa master baru) */
  function profileInput(input) {
    const title = String(input.title || '').trim(); if (title.length < 3) throw new Error('Nama posisi minimal 3 karakter.');
    const ps = H.pos(input.position); if (!ps) throw new Error('Pilih posisi dari master.');
    const loc = input.outlet; if (![...H.OUTLETS.map(o => o.id), H.HQ.id].includes(loc)) throw new Error('Outlet/lokasi tidak dikenal.');
    const count = Number(input.count); if (!(Number.isInteger(count) && count >= 1 && count <= 20)) throw new Error('Jumlah kebutuhan 1–20 orang.');
    const resp = String(input.resp || '').trim(); if (resp.length < 10) throw new Error('Deskripsi pekerjaan minimal 10 karakter.');
    return { title, position: ps.id, location: loc, count, resp, qual: String(input.qual || '').trim() };
  }
  /* posisi/outlet/jumlah dikunci bila lowongan sudah punya Permintaan Tenaga atau lamaran (nilai mengikuti approval & kapasitas shortlist) */
  const editLock = (hr, v) => v.req ? `sudah tertaut ${v.req}` : (hr.f4?.apps || []).some(a => a.vac === v.id) ? 'sudah ada lamaran' : '';
  function update(state, hr, action, input, ctx) {
    const f4 = ensure(hr), { audit, by, role } = ctx;
    const staff = () => { if (!['owner', 'hrd', 'hrd-ops'].includes(role)) throw new Error(`Akses ditolak: ${H.roleDef(role).label} tidak mengelola rekrutmen.`); };
    const getApp = (id) => { const a = appOf(hr, id); if (!a) throw new Error('Lamaran tidak ditemukan.'); if (action !== 'app-submit' && !scopeApps(hr, role).includes(a)) throw new Error(`Akses ditolak: lamaran ${id} di luar cakupan ${H.roleDef(role).label}.`); return a; };
    const open = (a) => { if (ENDS.includes(a.stage)) throw new Error(`${a.id} sudah berstatus ${a.stage}.`); };
    switch (action) {
      case 'req-create': {
        if (!['owner', 'hrd', 'hrd-ops', 'ops-manager', 'outlet-spv'].includes(role)) throw new Error('Akses ditolak: permintaan tenaga dari HRD, Operational Manager atau Supervisor.');
        const prof = input.profile ? vacOf(hr, input.profile) : null;
        if (input.profile) {
          if (!prof) throw new Error(`Profil ${input.profile} tidak ditemukan.`);
          if (prof.status !== 'Draf' || f4.reqs.some(x => x.vacancy === prof.id && x.status !== 'Ditolak')) throw new Error(`Profil ${prof.id} sudah punya Permintaan Tenaga atau tidak berstatus Draf.`);
          input = { ...input, position: prof.position };
        }
        const ps = H.pos(input.position); if (!ps) throw new Error('Pilih posisi.');
        const loc = input.outlet; if (![...H.OUTLETS.map(o => o.id), H.HQ.id].includes(loc)) throw new Error('Outlet/lokasi tidak dikenal.');
        if (role === 'outlet-spv' && loc !== 'OUT-UBD') throw new Error('Akses ditolak: Spa Supervisor — Center hanya untuk Jaens Spa Center.');
        const count = Number(input.count); if (!(count >= 1 && count <= 20)) throw new Error('Formasi 1–20 orang.');
        const r = { id: `REQ-HR-2611-${String(++f4.seq.req).padStart(3, '0')}`, outlet: loc, position: ps.id, count, shift: input.shift || 'Pagi/Sore', skills: input.skills || '', pic: 'EMP-0145', status: 'Menunggu Persetujuan', source: input.source || 'Manual (F4)', task: input.task || null, approvals: [], vacancy: null, criteriaVersion: 1, demo: true };
        r.history = [{ at: now(), by, note: 'Permintaan diajukan' }];
        if (prof) { r.vacancy = prof.id; prof.req = r.id; (prof.revisions ||= []).push({ at: now(), by, note: `Permintaan Tenaga ${r.id} diajukan untuk publikasi` }); }
        f4.reqs.push(r); audit(hr, by, 'Permintaan tenaga', `${r.id} · ${count} ${ps.name} · ${H.locName(loc)}${prof ? ` · profil ${prof.id}` : ''}`, { object: 'Rekrutmen', ref: r.id });
        return r.id;
      }
      case 'req-approve': {
        const r = reqOf(hr, input.id); if (!r) throw new Error('Permintaan tidak ditemukan.');
        if (r.status !== 'Menunggu Persetujuan') throw new Error(`${r.id} sudah ${r.status}.`);
        const stage = r.approvals.length === 0 ? (H.pos(r.position).division === 'DIV-OPS' ? 'Operational Manager' : 'Manager divisi') : 'Manager HRD';
        const allowed = stage === 'Manager HRD' ? ['hrd', 'owner'] : ['ops-manager', 'owner', 'hrd'];
        if (stage === 'Operational Manager' && role === 'hrd') throw new Error('Tahap aktif: Operational Manager. Manager HRD menyetujui pada tahap berikutnya.');
        if (!allowed.includes(role)) throw new Error(`Akses ditolak: tahap "${stage}" bukan wewenang ${H.roleDef(role).label}.`);
        if (input.decision === 'reject') { if (String(input.reason || '').length < 5) throw new Error('Alasan penolakan minimal 5 karakter.'); r.status = 'Ditolak'; r.approvals.push({ stage, by, at: now(), decision: 'Ditolak', reason: input.reason }); return r.id; }
        r.approvals.push({ stage, by, at: now(), decision: 'Disetujui' });
        if (stage === 'Manager HRD') r.status = 'Disetujui';
        audit(hr, by, 'Persetujuan permintaan tenaga', `${r.id} · tahap ${stage}`, { object: 'Rekrutmen', ref: r.id, after: r.status });
        return r.id;
      }
      case 'vac-publish': {
        staff(); const r = reqOf(hr, input.req); if (!r) throw new Error('Permintaan tidak ditemukan.');
        if (r.status !== 'Disetujui') throw new Error(`Lowongan hanya dari permintaan yang disetujui (${r.id}: ${r.status}).`);
        const mode = input.mode === 'Internal' ? 'Internal' : 'Dipublikasikan';
        let v = r.vacancy && vacOf(hr, r.vacancy);
        if (!v) { v = { id: `VAC-2611-${String(++f4.seq.vac).padStart(3, '0')}`, title: H.pos(r.position).name, position: r.position, location: r.outlet, count: r.count, shift: r.shift, req: r.id, source: r.source, criteriaVersion: r.criteriaVersion, channels: ['WEB', 'IG', 'QR'], resp: input.resp || `Bergabung sebagai ${H.pos(r.position).name} di ${H.locName(r.outlet)}.`, demo: true }; hr.vacancies.push(v); r.vacancy = v.id; }
        if (v.profile && !v.published) Object.assign(v, { location: r.outlet, count: r.count, shift: r.shift, criteriaVersion: r.criteriaVersion });
        const before = v.status || 'Draf'; v.status = mode; v.published = mode === 'Dipublikasikan' ? TODAY : v.published; v.closed = null;
        audit(hr, by, 'Publikasi lowongan', `${v.id} · ${v.title} · ${H.locName(v.location)} → ${mode}`, { object: 'Rekrutmen', ref: v.id, before, after: mode });
        return v.id;
      }
      /* F4-NV01 Profil Karier: profil = lowongan Draf tanpa Permintaan Tenaga. Publikasi tetap lewat permintaan + approval. */
      case 'profile-create': {
        staff();
        /* NP-HAWK-HRD-F4-NV04-005 P04: Tambah Lowongan dari Permintaan Tenaga Disetujui. Data permintaan (posisi, outlet, kebutuhan, shift) dari permintaan,
           disimpan Draf & tertaut dua arah (tanpa publikasi otomatis). Idempoten: simpan ulang mengembalikan lowongan tertaut, tidak membuat ganda. */
        if (input.req) {
          const r = reqOf(hr, input.req); if (!r) throw new Error('Permintaan tidak ditemukan.');
          if (r.vacancy) { const ex = vacOf(hr, r.vacancy); if (ex && ex.req === r.id) return ex.id; throw new Error(`Relasi ${r.id} → ${r.vacancy} tidak valid. Perlu konfirmasi, lowongan tidak dibuat.`); }
          if (r.status !== 'Disetujui') throw new Error(`Lowongan hanya dibuat dari permintaan yang disetujui (${r.id}: ${r.status}).`);
          const f = profileInput({ ...input, position: r.position, outlet: r.outlet, count: r.count });
          const v = { id: `VAC-2611-${String(++f4.seq.vac).padStart(3, '0')}`, ...f, shift: r.shift, req: r.id, source: r.source, criteriaVersion: r.criteriaVersion, channels: ['WEB', 'IG', 'QR'], status: 'Draf', profile: true, revisions: [{ at: now(), by, note: `Profil dibuat dari ${r.id} (Draf)` }], demo: true };
          hr.vacancies.push(v); r.vacancy = v.id;
          (r.history ||= []).push({ at: now(), by, note: `Lowongan ${v.id} dibuat di Profil Karier (Draf)` });
          audit(hr, by, 'Profil karier dibuat', `${v.id} · ${v.title} · ${H.locName(v.location)} · Draf · dari ${r.id}`, { object: 'Rekrutmen', ref: v.id, after: 'Draf' });
          return v.id;
        }
        const f = profileInput(input);
        const v = { id: `VAC-2611-${String(++f4.seq.vac).padStart(3, '0')}`, ...f, shift: f.location === H.HQ.id ? 'Kantor' : 'Pagi/Sore', req: null, source: 'Profil Karier', criteriaVersion: 1, channels: ['WEB', 'IG', 'QR'], status: 'Draf', profile: true, revisions: [{ at: now(), by, note: 'Profil dibuat (Draf)' }], demo: true };
        hr.vacancies.push(v); audit(hr, by, 'Profil karier dibuat', `${v.id} · ${v.title} · ${H.locName(v.location)} · Draf`, { object: 'Rekrutmen', ref: v.id, after: 'Draf' });
        return v.id;
      }
      case 'vac-edit': {
        staff(); const v = vacOf(hr, input.id); if (!v) throw new Error('Lowongan tidak ditemukan.');
        const lock = editLock(hr, v), f = profileInput({ position: v.position, outlet: v.location, count: v.count, ...input }, v);
        const keys = ['title', 'resp', 'qual', ...(lock ? [] : ['position', 'location', 'count'])];
        if (lock && (f.position !== v.position || f.location !== v.location || f.count !== v.count)) throw new Error(`Posisi, outlet dan jumlah dikunci: ${lock}.`);
        const changes = keys.filter(k => String(v[k] ?? '') !== String(f[k] ?? '')).map(k => ({ field: k, before: v[k] ?? '', after: f[k] }));
        if (!changes.length) throw new Error('Tidak ada perubahan.');
        changes.forEach(c => { v[c.field] = c.after; });
        (v.revisions ||= []).push({ at: now(), by, note: 'Edit: ' + changes.map(c => c.field).join(', '), changes });
        audit(hr, by, 'Edit lowongan', `${v.id} · ${changes.map(c => c.field).join(', ')}`, { object: 'Rekrutmen', ref: v.id });
        return v.id;
      }
      case 'vac-close': { staff(); const v = vacOf(hr, input.id); if (!v) throw new Error('Lowongan tidak ditemukan.'); const b = v.status; v.status = 'Ditutup'; v.closed = TODAY; audit(hr, by, 'Tutup lowongan', v.id, { object: 'Rekrutmen', ref: v.id, before: b, after: 'Ditutup' }); return v.id; }
      case 'vac-platforms': {
        staff(); const v = vacOf(hr, input.id); if (!v) throw new Error('Lowongan tidak ditemukan.');
        const raw = (Array.isArray(input.platforms) ? input.platforms : input.platforms != null ? String(input.platforms).split(',') : Object.keys(input).filter(k => /^pf_/.test(k) && input[k]).map(k => k.slice(3))).map(c => String(c).trim()).filter(Boolean);
        const bad = raw.filter(c => !PLATFORMS[c]);
        if (bad.length) throw new Error(`Kode platform tidak dikenal: ${bad.join(', ')}.`);
        /* P07: kode historis (Website Karier, WhatsApp) dipertahankan, tidak dihapus lewat checklist */
        const legacy = (v.platforms || []).filter(c => LEGACY_PLATFORMS[c]);
        const next = [...Object.keys(PLATFORMS).filter(c => raw.includes(c)), ...legacy];
        /* P06: Lainnya wajib Nama Platform (maks. 40 karakter) */
        const other = next.includes('OTH') ? String(input.other ?? v.platformOther ?? '').trim() : '';
        if (next.includes('OTH') && !other) throw new Error('Isi Nama Platform untuk pilihan Lainnya.');
        if (other.length > 40) throw new Error('Nama Platform maksimal 40 karakter.');
        const label = (list, o) => list.map(c => c === 'OTH' && o ? `Lainnya (${o})` : PLATFORM_LABEL[c]).join(', ');
        const before = label(v.platforms || [], v.platformOther || '');
        if (before === label(next, other) && (Array.isArray(v.platforms) || !next.length)) throw new Error('Tidak ada perubahan.');
        v.platforms = next; if (other) v.platformOther = other; else delete v.platformOther;
        (v.revisions ||= []).push({ at: now(), by, note: `Platform publikasi: ${label(next, other) || 'dikosongkan'}` });
        audit(hr, by, 'Kelola platform lowongan', `${v.id} · ${label(next, other) || '—'}`, { object: 'Rekrutmen', ref: v.id, before: before || '—', after: label(next, other) || '—' });
        return v.id;
      }
      /* NP-HAWK-HRD-F4-NV04-004 P08: edit permintaan hanya selama Menunggu Persetujuan (approval tidak di-bypass) */
      case 'req-edit': {
        const r = reqOf(hr, input.id); if (!r) throw new Error('Permintaan tidak ditemukan.');
        if (!['owner', 'hrd', 'hrd-ops', 'ops-manager', 'outlet-spv'].includes(role)) throw new Error('Akses ditolak: edit permintaan oleh HRD, Operational Manager atau Supervisor.');
        if (r.status !== 'Menunggu Persetujuan') throw new Error(`${r.id} sudah ${r.status}. Edit hanya selama Menunggu Persetujuan.`);
        if (role === 'outlet-spv' && r.outlet !== 'OUT-UBD') throw new Error('Akses ditolak: Spa Supervisor — Center hanya untuk Jaens Spa Center.');
        const ps = H.pos(input.position ?? r.position); if (!ps) throw new Error('Pilih posisi.');
        const loc = input.outlet ?? r.outlet; if (![...H.OUTLETS.map(o => o.id), H.HQ.id].includes(loc)) throw new Error('Outlet/lokasi tidak dikenal.');
        if (role === 'outlet-spv' && loc !== 'OUT-UBD') throw new Error('Akses ditolak: Spa Supervisor — Center hanya untuk Jaens Spa Center.');
        const count = Number(input.count ?? r.count); if (!(Number.isInteger(count) && count >= 1 && count <= 20)) throw new Error('Formasi 1–20 orang.');
        const nextR = { position: ps.id, outlet: loc, count, shift: String(input.shift ?? r.shift), skills: String(input.skills ?? r.skills ?? '').trim() };
        if (r.vacancy && nextR.position !== r.position) throw new Error(`Posisi dikunci: sudah tertaut profil ${r.vacancy}.`);
        const changes = Object.keys(nextR).filter(k => String(r[k] ?? '') !== String(nextR[k]));
        if (!changes.length) throw new Error('Tidak ada perubahan.');
        const before = changes.map(k => `${k}: ${r[k] ?? '—'}`).join(', ');
        changes.forEach(k => { r[k] = nextR[k]; });
        (r.history ||= []).push({ at: now(), by, note: `Edit: ${before} → ${changes.map(k => r[k]).join(', ')}` });
        audit(hr, by, 'Edit permintaan tenaga', `${r.id} · ${changes.join(', ')}`, { object: 'Rekrutmen', ref: r.id, before, after: changes.map(k => `${k}: ${r[k]}`).join(', ') });
        return r.id;
      }
      /* P09: Batalkan = status Dibatalkan (data & histori tetap; lowongan, kandidat, kontrak tidak diubah otomatis) */
      case 'req-cancel': {
        staff(); const r = reqOf(hr, input.id); if (!r) throw new Error('Permintaan tidak ditemukan.');
        if (!['Menunggu Persetujuan', 'Disetujui'].includes(r.status)) throw new Error(`${r.id} sudah ${r.status}, tidak bisa dibatalkan.`);
        if (r.status === 'Disetujui' && filledOf(hr, r) >= r.count) throw new Error(`${r.id} sudah terpenuhi, tidak bisa dibatalkan.`);
        const reason = String(input.reason || '').trim(); if (reason.length < 5) throw new Error('Alasan pembatalan minimal 5 karakter.');
        const before = r.status; r.status = 'Dibatalkan'; r.cancel = { at: now(), by, reason, from: before };
        (r.history ||= []).push({ at: now(), by, note: `Dibatalkan (dari ${before}): ${reason}` });
        audit(hr, by, 'Batalkan permintaan tenaga', `${r.id} · ${reason}`, { object: 'Rekrutmen', ref: r.id, before, after: 'Dibatalkan' });
        return r.id;
      }
      /* F4-NV05 T03: rekap jumlah lamaran eksternal. Kunci unik periode × lowongan × sumber; simpan ulang = koreksi dengan riwayat (K06). */
      case 'intake-save': {
        staff(); const period = String(input.period || '');
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('Pilih periode (bulan).');
        const idx = [...new Set(Object.keys(input).map(k => (k.match(/^(?:vac|ch|n)_(\d+)$/) || [])[1]).filter(Boolean))].sort((a, b) => a - b);
        const rows = idx.map(i => ({ vac: input['vac_' + i], ch: input['ch_' + i], n: input['n_' + i] })).filter(r => r.vac || r.ch || String(r.n ?? '') !== '');
        if (!rows.length) throw new Error('Isi minimal satu baris rekap.');
        const seen = new Set();
        const clean = rows.map((r, i) => {
          const v = vacOf(hr, r.vac); if (!v) throw new Error(`Baris ${i + 1}: pilih lowongan.`);
          if (v.status === 'Draf') throw new Error(`Baris ${i + 1}: ${v.id} masih Draf, belum menerima lamaran.`);
          if (!SOURCES[r.ch]) throw new Error(`Baris ${i + 1}: pilih sumber lamaran.`);
          if (AUTO_ONLY.includes(r.ch)) throw new Error(`Baris ${i + 1}: lamaran ${SOURCES[r.ch]} sudah tercatat otomatis, tidak perlu direkap.`);
          const s = String(r.n ?? '').trim(); if (!/^\d+$/.test(s)) throw new Error(`Baris ${i + 1}: jumlah lamaran harus bilangan bulat ≥ 0.`);
          const n = Number(s); if (n > 100000) throw new Error(`Baris ${i + 1}: jumlah terlalu besar.`);
          const key = `${r.vac}|${r.ch}`; if (seen.has(key)) throw new Error(`Baris ${i + 1}: ${v.id} · ${SOURCES[r.ch]} dobel dalam satu rekap.`); seen.add(key);
          return { vac: v.id, channel: r.ch, count: n };
        });
        const ids = [];
        clean.forEach(r => {
          const ex = f4.intakes.find(x => x.period === period && x.vac === r.vac && x.channel === r.channel);
          if (ex) { if (ex.count !== r.count) { ex.revisions.push({ at: now(), by, before: ex.count, after: r.count }); audit(hr, by, 'Koreksi rekap lamaran', `${ex.id} · ${r.vac} · ${SOURCES[r.channel]} · ${ex.count} → ${r.count}`, { object: 'Rekrutmen', ref: ex.id, before: String(ex.count), after: String(r.count) }); ex.count = r.count; ex.at = now(); ex.by = by; } ids.push(ex.id); return; }
          const id = `RKP-${period.slice(2, 4)}${period.slice(5, 7)}-${String(++f4.seq.rkp).padStart(3, '0')}`;
          f4.intakes.push({ id, period, vac: r.vac, channel: r.channel, count: r.count, by, at: now(), revisions: [] });
          audit(hr, by, 'Rekap lamaran masuk', `${id} · ${period} · ${r.vac} · ${SOURCES[r.channel]} · ${r.count}`, { object: 'Rekrutmen', ref: id, after: String(r.count) });
          ids.push(id);
        });
        return `Rekap tersimpan · ${clean.reduce((t, r) => t + r.count, 0)} lamaran · ${ids.length} baris`;
      }
      /* F4-NV05 T04: kandidat eksternal yang SUDAH diundang interview (K09/K10). Jalur: lamaran manual → Shortlist (kapasitas existing) → iv-schedule existing. */
      case 'cand-add': {
        staff(); const v = vacOf(hr, input.vac); if (!v) throw new Error('Pilih lowongan.');
        if (v.status === 'Draf') throw new Error(`${v.id} masih Draf, belum menerima lamaran.`);
        if (!MANUAL_PLATFORMS.includes(input.ch)) throw new Error(input.ch === 'WEB' ? 'Website Karier tercatat otomatis dari formulir karier. Pilih platform lain.' : 'Pilih platform.');
        const pOther = input.ch === 'OTH' ? otherName(input) : null;
        const ci = candInput(input);
        let c = f4.candidates.find(x => (ci.email && x.email === ci.email) || (ci.phone && x.phone === ci.phone));
        if (c && f4.apps.some(a => a.cand === c.id && a.vac === v.id)) throw new Error(`${c.name} sudah tercatat untuk ${v.id} (${f4.apps.find(a => a.cand === c.id && a.vac === v.id).id}). Gunakan data yang ada.`);
        const cap = v.count * 3, used = f4.apps.filter(x => x.vac === v.id && ['Shortlist', 'Interview', 'Uji Praktik'].includes(x.stage)).length;
        if (used >= cap) throw new Error(`Kapasitas interview ${v.id} penuh (${cap} kandidat untuk ${v.count} formasi).`);
        const newCand = !c; if (!c) { c = { id: `CAN-${String(++f4.seq.cand).padStart(4, '0')}`, ...ci }; f4.candidates.push(c); }
        const a = { id: `APP-2611-${String(++f4.seq.app).padStart(4, '0')}`, cand: c.id, vac: v.id, channel: input.ch, ...(pOther ? { platformOther: pOther } : {}), sourceAnswer: 'Input manual Recruitment', answers: {}, docs: input.cv ? [{ id: `DOC-${f4.seq.app}-1`, kind: 'CV', name: String(input.cv) + ' (sintetis)' }] : [], submittedAt: now(), stage: 'Shortlist', manual: true,
          history: [{ at: now(), by, from: null, to: 'Shortlist', reason: 'Input manual: kandidat eksternal sudah diundang interview (screening & shortlist tidak dijalankan, usulan K09)' }], screening: { status: 'Menunggu', version: v.criteriaVersion, runs: 0 }, interview: null, rubric: null, decision: null, offer: null, contract: null, emp: null, onboarding: null, placement: null, clarify: [] };
        f4.apps.push(a);
        try { update(state, hr, 'iv-schedule', { id: a.id, slot: slotOf(input), iv1: input.iv1, iv2: input.iv2 }, ctx); }
        catch (e) { f4.apps.splice(f4.apps.indexOf(a), 1); f4.seq.app--; if (newCand) { f4.candidates.splice(f4.candidates.indexOf(c), 1); f4.seq.cand--; } throw e; }
        audit(hr, by, 'Tambah kandidat (manual)', `${a.id} · ${c.name} · ${v.id} · ${platformLabel(a)} · interview ${a.interview.slot}`, { object: 'Rekrutmen', ref: a.id, after: 'Diundang' });
        return a.id;
      }
      /* F4-NV05 T07 Edit Data Kandidat (K12): nama, email, HP; tercatat di riwayat setiap lamaran kandidat */
      case 'cand-edit': {
        staff(); const a = getApp(input.id), c = candOf(hr, a.cand); const ci = candInput(input);
        const clash = f4.candidates.find(x => x !== c && ((ci.email && x.email === ci.email) || (ci.phone && x.phone === ci.phone)));
        if (clash) throw new Error(`Email/HP sudah dipakai ${clash.id} · ${clash.name}.`);
        const changes = ['name', 'email', 'phone'].filter(k => String(c[k] || '') !== ci[k]);
        /* NV05-004: platform hanya bisa diubah untuk kandidat input manual; formulir karier tetap Website Karier */
        let pfNote = null;
        if (input.ch !== undefined && input.ch !== '') {
          if (!a.manual) { if (input.ch !== a.channel) throw new Error('Platform lamaran dari formulir karier tidak bisa diubah.'); }
          else {
            if (!MANUAL_PLATFORMS.includes(input.ch)) throw new Error('Pilih platform.');
            const po = input.ch === 'OTH' ? otherName(input) : null;
            if (input.ch !== a.channel || (po || null) !== (a.platformOther || null)) { const before = platformLabel(a); a.channel = input.ch; if (po) a.platformOther = po; else delete a.platformOther; pfNote = `Platform: ${before} → ${platformLabel(a)}`; }
          }
        }
        if (!changes.length && !pfNote) throw new Error('Tidak ada perubahan.');
        if (!changes.length) { a.history.push({ at: now(), by, from: a.stage, to: a.stage, reason: pfNote }); audit(hr, by, 'Edit data kandidat', `${a.id} · ${pfNote}`, { object: 'Rekrutmen', ref: a.id, after: pfNote }); return c.id; }
        if (pfNote) a.history.push({ at: now(), by, from: a.stage, to: a.stage, reason: pfNote });
        const before = changes.map(k => `${k}: ${c[k] || '—'}`).join(', ');
        changes.forEach(k => { c[k] = ci[k]; });
        f4.apps.filter(x => x.cand === c.id).forEach(x => x.history.push({ at: now(), by, from: x.stage, to: x.stage, reason: `Edit data kandidat: ${before} → ${changes.map(k => c[k]).join(', ')}` }));
        audit(hr, by, 'Edit data kandidat', `${c.id} · ${changes.join(', ')}`, { object: 'Rekrutmen', ref: c.id, before, after: changes.map(k => `${k}: ${c[k]}`).join(', ') });
        return c.id;
      }
      /* F4-NV05 Tidak Hadir (K03): flag pada interview, bukan tahap baru; lamaran tetap tersimpan, bisa dijadwalkan ulang */
      /* NP-HAWK-HRD-F4-NV05-005: Update Status Kandidat = dispatcher ke aksi existing + satu entri riwayat status (P09) */
      case 'cand-status': {
        if (!['owner', 'hrd', 'hrd-ops'].includes(role)) throw new Error('Akses ditolak: perubahan status kandidat oleh HRD.');
        const a = getApp(input.id), target = String(input.status || '');
        if (!UPDATE_STATUS.includes(target)) throw new Error('Pilih status kandidat.');
        const opt = statusOptions(a, role).find(o => o.s === target);
        if (!opt.ok) throw new Error(`${target} belum bisa dipilih: ${opt.why}`);
        const prev = candStatus(a), stage0 = a.stage, note = String(input.note || '').trim(), joined = String(input.joined || '').trim();
        if (target === 'Bergabung' && !joined) throw new Error('Isi Tanggal Aktual Bergabung.');
        if (['Diterima', 'Ditolak'].includes(target) && note.length < 5) throw new Error('Catatan (alasan keputusan) minimal 5 karakter.');
        const sub = { 'Diinterview': ['iv-attend', {}], 'Tidak Hadir': ['iv-noshow', {}], 'Diterima': ['rec-decide', { value: 'Diterima', reason: note }], 'Ditolak': ['rec-decide', { value: 'Ditolak', reason: note }], 'Menunggu Bergabung': ['offer-respond', { answer: 'accept' }], 'Bergabung': ['place-approve', { joined, accRole: 'ess' }] }[target];
        update(state, hr, sub[0], { id: a.id, ...sub[1] }, ctx);
        const now2 = candStatus(a);
        a.history.push({ at: now(), by, from: stage0, to: a.stage, reason: note || `Update status: ${prev} → ${now2}`, kind: 'status', prevStatus: prev, newStatus: now2, note: note || null, ...(target === 'Bergabung' && a.placement?.joinedAt ? { joinedAt: a.placement.joinedAt } : {}) });
        audit(hr, by, 'Update status kandidat', `${a.id} · ${prev} → ${now2}`, { object: 'Rekrutmen', ref: a.id, before: prev, after: now2 });
        return a.id;
      }
      case 'iv-noshow': {
        staff(); const a = getApp(input.id); open(a);
        if (!a.interview) throw new Error('Belum ada jadwal interview.');
        if (a.rubric) throw new Error('Kandidat sudah dinilai, tidak bisa ditandai Tidak Hadir.');
        if (a.interview.attended) throw new Error(`${a.id} sudah berstatus Diinterview.`);
        if (a.interview.noShow) throw new Error(`${a.id} sudah ditandai Tidak Hadir.`);
        a.interview.noShow = { at: now(), by, reason: String(input.reason || '').trim() || 'Tidak hadir pada jadwal interview' };
        a.interview.history.push({ at: now(), by, slot: a.interview.slot, note: 'Kandidat tidak hadir' });
        a.history.push({ at: now(), by, from: a.stage, to: a.stage, reason: `Tidak hadir interview ${a.interview.slot}` });
        audit(hr, by, 'Kandidat tidak hadir', `${a.id} · ${a.interview.id} · ${a.interview.slot}`, { object: 'Rekrutmen', ref: a.id, after: 'Tidak Hadir' });
        return a.id;
      }
      /* F4-NV08 T07 Diinterview (C01/C04/C05): kandidat hadir & sudah diinterview. Flag pada interview, bukan tahap baru;
         tahap tetap Interview sampai rubric diisi (syarat Keputusan existing tidak di-bypass). */
      case 'iv-attend': {
        staff(); const a = getApp(input.id); open(a);
        if (!a.interview) throw new Error('Belum ada jadwal interview.');
        if (a.rubric || a.interview.attended) throw new Error(`${a.id} sudah berstatus Diinterview.`);
        if (a.interview.noShow) throw new Error(`${a.id} berstatus Tidak Hadir. Ubah jadwal interview terlebih dahulu.`);
        a.interview.attended = { at: now(), by, slot: a.interview.slot };
        a.interview.history.push({ at: now(), by, slot: a.interview.slot, note: 'Kandidat diinterview' });
        a.history.push({ at: now(), by, from: a.stage, to: a.stage, reason: `Diinterview ${a.interview.slot} · lanjut penilaian rubric sebelum Keputusan` });
        audit(hr, by, 'Kandidat diinterview', `${a.id} · ${a.interview.id} · ${a.interview.slot}`, { object: 'Rekrutmen', ref: a.id, before: 'Menunggu Interview', after: 'Diinterview' });
        return a.id;
      }
      case 'app-submit': {
        const v = vacOf(hr, input.vac); if (!v) throw new Error('Lowongan tidak ditemukan.');
        if (v.status !== 'Dipublikasikan') throw new Error(`Lowongan ${v.id} tidak menerima lamaran (${v.status}).`);
        const key = String(input.submitKey || ''); if (key) { const dup = f4.apps.find(a => a.submitKey === key); if (dup) return dup.id; }
        const name = String(input.name || '').trim(), email = String(input.email || '').trim().toLowerCase(), phone = String(input.phone || '').trim();
        if (name.length < 3) throw new Error('Isi nama lengkap.'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Email tidak valid.');
        if (!input.consent) throw new Error('Centang persetujuan pemrosesan data.');
        const docs = String(input.docs || 'cv.pdf').split(',').map(s => s.trim()).filter(Boolean);
        const bad = docs.find(d => !/\.(pdf|jpg|jpeg|png)$/i.test(d)); if (bad) throw new Error(`Lampiran "${bad}" ditolak: hanya PDF/JPG/PNG maks 5 MB.`);
        if (!docs.some(d => /cv/i.test(d))) throw new Error('Lampirkan CV.');
        let c = f4.candidates.find(x => x.email === email || (phone && x.phone === phone));
        if (c && f4.apps.some(a => a.cand === c.id && a.vac === v.id && !ENDS.includes(a.stage))) throw new Error(`Anda sudah melamar ${v.id}. Status lamaran dapat dicek melalui email konfirmasi.`);
        if (!c) { c = { id: `CAN-${String(++f4.seq.cand).padStart(4, '0')}`, name, email, phone, demo: true }; f4.candidates.push(c); }
        const ans = {}; formOf(v.position).q.forEach(([k]) => { ans[k] = input[k] ?? ''; }); ['shiftReady', 'location', 'salary', 'startReady', 'ivPref'].forEach(k => { ans[k] = input[k] ?? ''; });
        const a = { id: `APP-2611-${String(++f4.seq.app).padStart(4, '0')}`, cand: c.id, vac: v.id, channel: 'WEB', ...(CHANNELS[input.ch] && input.ch !== 'WEB' ? { refTag: input.ch } : {}), sourceAnswer: input.sourceAnswer || '', answers: ans, docs: docs.map((d, i) => ({ id: `DOC-${f4.seq.app}-${i + 1}`, kind: /cv/i.test(d) ? 'CV' : /sertif/i.test(d) ? 'Sertifikat' : 'Portofolio', name: d + ' (sintetis)' })), submittedAt: now(), stage: 'Lamaran Masuk', history: [{ at: now(), by: 'Kandidat', from: null, to: 'Lamaran Masuk', reason: `Formulir publik · kanal ${input.ch || 'WEB'}` }], screening: { status: 'Menunggu', version: v.criteriaVersion, runs: 0 }, interview: null, rubric: null, decision: null, offer: null, contract: null, emp: null, onboarding: null, placement: null, clarify: [], submitKey: key || null, demo: true };
        f4.apps.push(a);
        return a.id;
      }
      case 'screen-run': {
        staff(); const a = getApp(input.id); open(a);
        const s = runScreen(hr, a, by, input.fail === '1');
        if (s.status === 'Selesai' && a.stage === 'Lamaran Masuk') move(a, s.summary.clar ? 'Klarifikasi' : 'Screening', by, `Screening v${s.version}: ${s.summary.ok} terpenuhi, ${s.summary.clar} klarifikasi, ${s.summary.no} tidak sesuai`);
        return s.status === 'Gagal' ? 'screening gagal (simulasi), bisa dicoba lagi' : a.id;
      }
      case 'app-clarify': {
        staff(); const a = getApp(input.id); const item = a.screening?.items?.find(i => i.id === input.item); if (!item) throw new Error('Kriteria tidak ditemukan.');
        const tid = H.EXT.update(state, hr, 'task-create', { ws: 'HRD', stage: 'Issue', title: `Klarifikasi ${a.id}: ${item.label}`, scope: vacOf(hr, a.vac).location, sourceId: a.id, sourceType: 'Rekrutmen', sourceLabel: `Lamaran ${a.id} · ${candOf(hr, a.cand).name}`, sourceRoute: `hrd-rec-candidates?id=${a.id}`, finding: item.id, pic: 'EMP-0145' }, ctx);
        if (!a.clarify.includes(tid)) a.clarify.push(tid);
        if (a.stage === 'Lamaran Masuk' || a.stage === 'Screening') move(a, 'Klarifikasi', by, `Kartu ${tid}`);
        return tid;
      }
      case 'app-answer': {
        staff(); const a = getApp(input.id); open(a); const k = input.field; if (!k) throw new Error('Pilih jawaban.');
        const b = a.answers[k]; a.answers[k] = input.value || ''; a.history.push({ at: now(), by, from: a.stage, to: a.stage, reason: `Klarifikasi ${k}: "${b || '—'}" → "${a.answers[k]}"` });
        runScreen(hr, a, by); return a.id;
      }
      case 'app-stage': {
        const a = getApp(input.id); open(a);
        const to = input.to;
        if (to === 'Shortlist') { staff(); if (a.screening?.status !== 'Selesai') throw new Error('Selesaikan screening sebelum shortlist.'); const v = vacOf(hr, a.vac); const cap = v.count * 3; const n = f4.apps.filter(x => x.vac === v.id && ['Shortlist', 'Interview', 'Uji Praktik'].includes(x.stage)).length; if (n >= cap) throw new Error(`Kapasitas interview ${v.id} penuh (${cap} kandidat untuk ${v.count} formasi).`); }
        else if (['Ditolak', 'Batal', 'Mengundurkan diri'].includes(to)) { if (String(input.reason || '').trim().length < 5) throw new Error('Alasan wajib (minimal 5 karakter).'); if (to !== 'Mengundurkan diri') staff(); }
        else throw new Error('Transisi tidak dikenal.');
        move(a, to, by, input.reason || null);
        audit(hr, by, 'Tahap kandidat', `${a.id} → ${to}`, { object: 'Rekrutmen', ref: a.id, after: to });
        return a.id;
      }
      case 'iv-schedule': {
        if (!['owner', 'hrd', 'hrd-ops'].includes(role)) throw new Error('Akses ditolak: jadwal interview oleh HRD.');
        const a = getApp(input.id); open(a);
        if (!['Shortlist', 'Interview', 'Uji Praktik'].includes(a.stage)) throw new Error('Interview hanya untuk kandidat shortlist.');
        if (a.interview?.attended || (a.interview && a.rubric)) throw new Error(`${a.id} sudah diinterview, jadwal tidak bisa diubah.`);
        const slot = slotOf(input); if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(slot)) throw new Error('Isi tanggal dan jam interview (WITA).');
        if (a.interview && a.interview.slot === slot) throw new Error('Jadwal baru harus berbeda dari jadwal sebelumnya.');
        if (slot.slice(0, 10) <= TODAY) throw new Error('Slot minimal besok.');
        const ivs = [input.iv1 || 'EMP-0145', input.iv2].filter(Boolean);
        const clash = f4.apps.find(x => x !== a && x.interview && x.interview.slot === slot && x.interview.interviewers.some(e => ivs.includes(e)));
        if (clash) throw new Error(`Bentrok: pewawancara sudah ada interview ${clash.interview.id} pada ${slot}.`);
        const fail = input.fail === '1';
        if (!a.interview) a.interview = { id: `IV-2611-${String(++f4.seq.iv).padStart(4, '0')}`, eventId: `GCAL-EVT-${String(f4.seq.iv).padStart(4, '0')}`, slot, interviewers: ivs, status: 'Menunggu konfirmasi', sync: fail ? 'Gagal' : 'OK', meet: `https://meet.example.invalid/${f4.seq.iv}`, history: [{ at: now(), by, slot, note: 'Dijadwalkan' }], invites: fail ? 0 : 1 };
        else { const old = a.interview.slot; if (a.interview.noShow) { (a.interview.noShows ||= []).push(a.interview.noShow); delete a.interview.noShow; } Object.assign(a.interview, { slot, interviewers: ivs, status: 'Menunggu konfirmasi', sync: fail ? 'Gagal' : 'OK' }); a.interview.history.push({ at: now(), by, slot, from: old, to: slot, note: `Dijadwalkan ulang dari ${old}` }); a.history.push({ at: now(), by, from: a.stage, to: a.stage, reason: `Reschedule interview ${old} → ${slot} WITA`, kind: 'reschedule', prevSlot: old, newSlot: slot }); if (!fail) a.interview.invites = Math.max(1, a.interview.invites || 0); }
        if (a.stage === 'Shortlist') move(a, 'Interview', by, `${a.interview.id} · ${slot}`);
        return fail ? `Sinkron kalender gagal (simulasi) · ${a.interview.eventId}` : a.interview.eventId;
      }
      case 'iv-sync-retry': { staff(); const a = getApp(input.id); if (!a.interview) throw new Error('Belum ada interview.'); a.interview.sync = 'OK'; a.interview.invites = Math.max(1, a.interview.invites || 0); a.interview.history.push({ at: now(), by, slot: a.interview.slot, note: 'Sinkron ulang berhasil, Event ID sama' }); return a.interview.eventId; }
      case 'iv-confirm': { const a = getApp(input.id); if (!a.interview) throw new Error('Belum ada interview.'); a.interview.status = 'Dikonfirmasi'; a.interview.history.push({ at: now(), by, slot: a.interview.slot, note: 'Kandidat konfirmasi hadir' }); return a.id; }
      case 'iv-score': {
        const a = getApp(input.id); open(a);
        if (!a.interview) throw new Error('Jadwalkan interview sebelum menilai.');
        if (!['owner', 'hrd', 'hrd-ops', 'hg-lead', 'outlet-spv'].includes(role)) throw new Error('Akses ditolak: penilai interview.');
        const rb = formOf(vacOf(hr, a.vac).position).rubric;
        const scores = rb.map((_, i) => Number(input['s' + i])); if (scores.some(s => !(s >= 1 && s <= 5))) throw new Error('Isi semua skor 1–5.');
        if (String(input.note || '').trim().length < 5) throw new Error('Catatan penilai minimal 5 karakter.');
        a.rubric = { items: rb.map((l, i) => ({ label: l, score: scores[i] })), avg: Math.round(scores.reduce((s, x) => s + x, 0) / scores.length * 10) / 10, by, at: now(), note: input.note, evidence: input.evidence || 'Video praktik (sintetis)' };
        if (['Interview', 'Shortlist'].includes(a.stage)) move(a, 'Uji Praktik', by, 'Rubric interview & praktik terisi');
        move(a, 'Keputusan', by, `Rata-rata rubric ${a.rubric.avg}`);
        return a.id;
      }
      case 'rec-decide': {
        if (!['owner', 'hrd'].includes(role)) throw new Error('Akses ditolak: keputusan rekrutmen oleh Manager HRD.');
        const a = getApp(input.id); open(a);
        if (!a.rubric) throw new Error('Keputusan butuh bukti penilaian (rubric).');
        const value = input.value === 'Diterima' ? 'Diterima' : 'Ditolak'; const reason = String(input.reason || '').trim(); if (reason.length < 5) throw new Error('Alasan keputusan minimal 5 karakter.');
        const hist = a.decision?.history || []; if (a.decision) hist.push({ value: a.decision.value, reason: a.decision.reason, by: a.decision.by, at: a.decision.at });
        a.decision = { value, reason, by, at: now(), history: hist };
        if (value === 'Ditolak') move(a, 'Ditolak', by, reason);
        audit(hr, by, 'Keputusan rekrutmen', `${a.id} · ${value}`, { object: 'Rekrutmen', ref: a.id, before: hist.length ? hist[hist.length - 1].value : '—', after: value });
        return a.id;
      }
      case 'offer-send': {
        if (!['owner', 'hrd'].includes(role)) throw new Error('Akses ditolak: penawaran oleh Manager HRD.');
        const a = getApp(input.id); open(a); if (a.decision?.value !== 'Diterima') throw new Error('Penawaran hanya untuk keputusan Diterima.');
        const start = input.start; if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '') || start < TODAY) throw new Error('Tanggal mulai minimal hari ini.');
        a.offer = { id: a.offer?.id || `OFR-2611-${String(++f4.seq.offer).padStart(4, '0')}`, status: 'Terkirim', start, sent: now(), response: null, history: [...(a.offer?.history || []), { at: now(), by, note: `Penawaran dikirim, mulai ${start}` }] };
        return a.offer.id;
      }
      case 'offer-respond': {
        const a = getApp(input.id); if (!a.offer || a.offer.status !== 'Terkirim') throw new Error('Tidak ada penawaran terbuka.');
        if (input.answer === 'accept') { a.offer.status = 'Diterima kandidat'; a.offer.history.push({ at: now(), by: 'Kandidat (simulasi)', note: 'Menerima penawaran' }); move(a, 'Penawaran & Kontrak', by, `${a.offer.id} diterima`); a.contract = { id: `CTR-2611-${String(++f4.seq.ctr).padStart(4, '0')}`, version: 1, type: 'PKWT 12 bulan (Probation 3 bulan)', sign: 'Belum', docs: [{ kind: 'KTP', status: 'Belum diverifikasi' }, { kind: 'Foto', status: 'Belum diverifikasi' }], effective: a.offer.start, history: [{ at: now(), by, note: 'Draf kontrak v1 dibuat dari penawaran' }] }; return a.contract.id; }
        a.offer.status = 'Ditolak kandidat'; a.offer.history.push({ at: now(), by: 'Kandidat (simulasi)', note: input.reason || 'Menolak penawaran' }); move(a, 'Mengundurkan diri', by, 'Kandidat menolak penawaran'); return a.id;
      }
      case 'contract-revise': { staff(); const a = getApp(input.id); if (!a.contract || a.contract.sign === 'Ditandatangani') throw new Error('Kontrak tidak bisa direvisi.'); a.contract.version++; a.contract.history.push({ at: now(), by, note: `Revisi v${a.contract.version}: ${input.note || '—'}` }); return a.contract.id; }
      case 'doc-verify': { staff(); const a = getApp(input.id); const d = a.contract?.docs.find(x => x.kind === input.kind); if (!d) throw new Error('Dokumen tidak ditemukan.'); d.status = 'Terverifikasi'; d.by = by; d.at = now(); a.contract.history.push({ at: now(), by, note: `${d.kind} terverifikasi` }); return a.id; }
      case 'contract-sign': {
        staff(); const a = getApp(input.id); if (!a.contract) throw new Error('Belum ada kontrak.');
        if (a.contract.docs.some(d => d.status !== 'Terverifikasi')) throw new Error('Verifikasi KTP dan foto sebelum tanda tangan.');
        if (a.contract.sign === 'Ditandatangani') return a.emp;
        a.contract.sign = 'Ditandatangani'; a.contract.signedAt = now(); a.contract.history.push({ at: now(), by, note: `Ditandatangani v${a.contract.version} (e-sign simulasi)` });
        /* konversi profil → Employee ID F2 dengan penempatan efektif tanggal mulai */
        const c = candOf(hr, a.cand), v = vacOf(hr, a.vac);
        const emp = H.EXT.update(state, hr, 'employee-add', { name: c.name, position: v.position, location: v.location, shift: (v.shift || 'Pagi').split('/')[0], from: a.offer.start, phone: c.phone }, { ...ctx, role: 'hrd' });
        a.emp = emp; const p = hr.people.find(x => x.id === emp); if (p) { p.contract = 'PKWT'; p.source = a.id; }
        move(a, 'Onboarding', by, `Profil ${emp} dibuat dari ${a.id}`);
        audit(hr, by, 'Konversi kandidat', `${a.id} → ${emp} · kontrak ${a.contract.id} v${a.contract.version}`, { object: 'Karyawan', ref: emp, after: `${H.pos(v.position).name} · ${H.locName(v.location)} · mulai ${a.offer.start}` });
        return emp;
      }
      case 'onboard-create': {
        staff(); const a = getApp(input.id); if (!a.emp) throw new Error('Onboarding setelah kontrak ditandatangani dan profil dibuat.');
        const tpl = vacOf(hr, a.vac).position === 'POS-THR' ? 'TPL-ONB' : 'TPL-ONB';
        const t = H.EXT.update(state, hr, 'template-apply', { template: tpl, emp: a.emp, start: a.offer.start }, ctx);
        a.onboarding = t; return t;
      }
      case 'place-approve': {
        if (!['owner', 'hrd'].includes(role)) throw new Error('Akses ditolak: penempatan & akun disetujui Manager HRD.');
        const a = getApp(input.id); if (!a.emp) throw new Error('Belum ada profil karyawan.'); if (!a.onboarding) throw new Error('Buat paket onboarding terlebih dahulu.');
        const acc = hr.accounts.find(x => x.emp === a.emp); const reqRole = ['ess'].includes(input.accRole) ? input.accRole : 'ess';
        if (acc) acc.role = reqRole;
        /* NV05-004 T11/P05: tanggal bergabung aktual (default tanggal mulai penawaran; tidak sebelum tanggal mulai, tidak setelah hari ini) */
        const joined = String(input.joined || '').trim() || (a.offer.start <= TODAY ? a.offer.start : '');
        if (joined) { if (!/^\d{4}-\d{2}-\d{2}$/.test(joined)) throw new Error('Tanggal bergabung tidak valid.'); if (joined > TODAY) throw new Error('Tanggal bergabung aktual tidak boleh setelah hari ini.'); if (joined < a.offer.start) throw new Error(`Tanggal bergabung tidak boleh sebelum tanggal mulai penawaran (${a.offer.start}).`); }
        a.placement = { status: a.offer.start <= TODAY ? 'Aktif' : 'Terjadwal', effective: a.offer.start, ...(joined && a.offer.start <= TODAY ? { joinedAt: joined } : {}), account: reqRole, workplace: 'ESS + POS outlet', approvedBy: by, at: now() };
        if (a.offer.start <= TODAY) move(a, 'Penempatan Aktif', by, `Penempatan ${a.emp} efektif ${a.offer.start}`);
        audit(hr, by, 'Penempatan & akun', `${a.emp} · ${H.locName(vacOf(hr, a.vac).location)} · akun ${reqRole} · efektif ${a.offer.start}`, { object: 'Akses', ref: a.emp, after: `ESS · ${a.placement.status}` });
        return a.emp;
      }
      default: return undefined;
    }
  }
  const purge = (hr) => { if (!hr.f4) return; hr.f4.reqs = hr.f4.reqs.filter(x => !x.demo); hr.f4.apps = hr.f4.apps.filter(x => !x.demo); hr.f4.candidates = hr.f4.candidates.filter(x => !x.demo); hr.f4.intakes = (hr.f4.intakes || []).filter(x => !x.demo); };
  const keep = (hr) => hr.f4 ? { seeded: false, reqs: hr.f4.reqs.filter(x => !x.demo), apps: hr.f4.apps.filter(x => !x.demo), candidates: hr.f4.candidates.filter(x => !x.demo), intakes: (hr.f4.intakes || []).filter(x => !x.demo) } : null;
  const prev = { ...H.EXT };
  H.EXT.update = (state, hr, action, input, ctx) => { const r = update(state, hr, action, input, ctx); return r !== undefined ? r : prev.update(state, hr, action, input, ctx); };
  H.EXT.purge = (hr) => { prev.purge?.(hr); purge(hr); };
  H.EXT.keep = (hr) => { const k = prev.keep?.(hr) || {}; const k4 = keep(hr); if (k4) k.f4 = k4; return k; };
  H.EXT.ensure = (hr) => { if (hr.f2 && hr.f2.f4) { hr.f4 = hr.f2.f4; delete hr.f2.f4; } prev.ensure?.(hr); ensure(hr); };
  return { STAGES, ENDS, CHANNELS, PLATFORMS, FORMS, EXCLUDED, formOf, ensure, vacOf, reqOf, appOf, candOf, publicVacancies, scopeApps, canSeeDocs, addDays, editLock, SOURCES, AUTO_ONLY, CAND_STATUS, reached, candStatus, appPeriod, scopeIntakes, summary, IV_STATUS, ivStatus, ivPeriod, ivSummary, LEGACY_PLATFORMS, PLATFORM_LABEL, filledOf, joinedApp, UPDATE_STATUS, statusOptions, CAND_PLATFORMS, MANUAL_PLATFORMS, platformOf, platformLabel };
})();
if (typeof module !== 'undefined') module.exports = HR4;
