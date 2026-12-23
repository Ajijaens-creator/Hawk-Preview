/* HAWK Operational · NP-HAWK-OP-HANDLING-COMPLAIN-002 Flexible Target & ACH Resolved Time (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-complaint-target.e2e.js
   FLEX-13 diuji pada fungsi data di browser: prototipe belum memiliki API komplain. DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/', SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${name}${info !== '' ? ' · ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Makassar' }), errors = [];
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const watch = (q) => { q.on('pageerror', e => errors.push(e.message)); q.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); }); };
  const p = await ctx.newPage(); watch(p);
  const ev = (fn, arg) => p.evaluate(fn, arg), URL_ = BASE + 'portal.html#op-analytics-complaints';
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const shot = async (n) => { if (!SHOTS) return; await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const modalShot = async (n) => { if (SHOTS) await p.locator('.modal').screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const helpers = () => {
    const A = OPX.analytics, T = A.complaintTarget;
    window.iso = (min) => new Date(Date.now() + min * 6e4).toISOString();
    window.today = () => new Date(Date.now() + 288e5).toISOString().slice(0, 10);
    window.vals = (o = {}) => ({ caseRef: 'T-' + Math.random().toString(36).slice(2, 9), platform: 'Offline', category: 'Service', guestName: 'Tamu Uji', complaintLevel: 'Moderate', openedAt: iso(-10), respondedAt: '', state: 'Open', resolvedAt: '', resolution: 'Tindakan uji', ...o });
    window.add = (o = {}, x = {}) => A.addRecord({ group: 'complaints', outlet: x.outlet || 'CTR', date: x.date || today(), evidence: 'Bukti uji e2e', status: x.status || 'submitted', values: vals(o), target: x.target });
    window.tryIt = (f) => { try { const r = f(); return { ok: true, r: r && r.id ? JSON.parse(JSON.stringify(r)) : r }; } catch (e) { return { ok: false, m: e.message }; } };
  };
  await p.goto(URL_); await p.waitForTimeout(400); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await ev(helpers); await as('spv-CTR');

  /* STD */
  const std = await ev(() => Object.fromEntries(OPX.analytics.complaintTarget.LEVELS.map(l => { const r = add({ complaintLevel: l.value, openedAt: iso(-1) }); return [l.value, [r.target.standard, r.target.initial, r.target.effective]]; })));
  ok('STD-01..04 standar 15/30/120/1440 = target awal', same(std, { Minor: [15, 15, 15], Moderate: [30, 30, 30], Major: [120, 120, 120], Complex: [1440, 1440, 1440] }), std);

  /* FLEX */
  const flex = await ev(() => {
    const T = OPX.analytics.complaintTarget, u = i => { OPX.state.accountId = i; }, r = {};
    u('reception-CTR'); const c = add(); const opened = c.values.openedAt; u('spv-CTR');
    r.f2 = tryIt(() => T.adjust(c.id, 20, '')); r.f3 = tryIt(() => T.adjust(c.id, 0, 'alasan sah')); r.f4 = tryIt(() => T.adjust(c.id, -5, 'alasan sah')); r.f5 = tryIt(() => T.adjust(c.id, 1441, 'alasan sah'));
    r.nan = [NaN, Infinity, '', 'abc', null].map(x => tryIt(() => T.adjust(c.id, x, 'alasan sah')).ok);
    r.f1 = tryIt(() => T.adjust(c.id, 20, 'Tamu meminta selesai sebelum treatment')); r.f6 = tryIt(() => T.adjust(c.id, 1440, 'Perlu koordinasi')); r.back = tryIt(() => T.adjust(c.id, 30, '')); r.back2 = tryIt(() => T.adjust(c.id, 30, 'Kembali ke standar'));
    r.hist = JSON.parse(JSON.stringify(c.target)); r.opened = c.values.openedAt === opened;
    r.past = tryIt(() => T.adjust(c.id, 5, 'Mundur ke belakang'));
    r.f7 = ['reception-CTR', 'mgr-eni', 'asm-tika', 'hosp-jro-okta', 'head-reception-CTR'].map(i => { u(i); return tryIt(() => T.adjust(c.id, 25, 'alasan sah')).ok; });
    u('spv-SHT'); r.f8 = tryIt(() => T.adjust(c.id, 25, 'alasan sah'));
    u('reception-CTR'); r.f13 = tryIt(() => add({}, { target: { minutes: 25, reason: 'alasan sah' } }));
    u('spv-CTR'); const late = add({ openedAt: iso(-31) }); r.f9 = tryIt(() => T.adjust(late.id, 60, 'alasan sah'));
    const done = add({ state: 'Resolved', resolvedAt: iso(-2) }); r.f10 = tryIt(() => T.adjust(done.id, 60, 'alasan sah'));
    r.createLate = tryIt(() => add({ openedAt: iso(-31) }, { target: { minutes: 60, reason: 'alasan sah' } }));
    r.createOk = tryIt(() => add({}, { target: { minutes: 20, reason: 'Tamu menunggu' } })); r.createNoReason = tryIt(() => add({}, { target: { minutes: 20, reason: '' } }));
    return r;
  });
  ok('FLEX-01 SPV 30→20 dengan alasan diterima', flex.f1.ok);
  ok('FLEX-02..05 tanpa alasan / 0 / negatif / 1441 ditolak', !flex.f2.ok && !flex.f3.ok && !flex.f4.ok && !flex.f5.ok, [flex.f2.m, flex.f3.m, flex.f5.m]);
  ok('Target bukan angka hingga ditolak', flex.nan.every(x => !x));
  ok('FLEX-06 1440 diterima', flex.f6.ok);
  ok('Kembali ke standar tetap wajib alasan', !flex.back.ok && flex.back2.ok);
  ok('FLEX-07 peran selain SPV ditolak', flex.f7.every(x => !x)); ok('FLEX-08 SPV outlet lain ditolak', !flex.f8.ok, flex.f8.m);
  ok('FLEX-09 setelah tenggat ditolak', !flex.f9.ok && /tenggat/.test(flex.f9.m)); ok('FLEX-10 setelah selesai ditolak', !flex.f10.ok && /selesai/.test(flex.f10.m));
  const h = flex.hist.history;
  ok('FLEX-11 seluruh riwayat tersimpan, target awal utuh', h.length === 3 && same(h.map(x => [x.from, x.to]), [[30, 20], [20, 1440], [1440, 30]]) && flex.hist.initial === 30 && h.every(x => x.level === 'Moderate' && x.reason && x.by === 'spv-CTR' && x.at && x.deadlineFrom && x.deadlineTo));
  ok('FLEX-12 waktu diterima tidak berubah', flex.opened); ok('Target yang tenggatnya sudah lewat ditolak', !flex.past.ok, flex.past.m);
  ok('FLEX-13 (fungsi data, bukan API) pembuatan dengan target oleh non-SPV ditolak', !flex.f13.ok, flex.f13.m);
  ok('Target awal oleh SPV mengikuti aturan yang sama', !flex.createLate.ok && flex.createOk.ok && flex.createOk.r.target.history.length === 1 && !flex.createNoReason.ok);

  /* FLEX-14 jalur memutar */
  const by = await ev(() => {
    const A = OPX.analytics, T = A.complaintTarget, u = i => { OPX.state.accountId = i; }, r = {};
    u('reception-CTR'); const c = add({ openedAt: iso(-20) }); u('spv-CTR'); A.reviewRecord(c.id, 'rejected'); u('reception-CTR');
    const up = (o, x = {}) => tryIt(() => A.updateRecord(c.id, { date: c.date, evidence: 'Bukti uji e2e', status: 'submitted', values: { ...c.values, ...o }, ...x }));
    r.level = up({ complaintLevel: 'Complex' }); r.open = up({ openedAt: iso(-1) }); r.ref = up({ caseRef: 'LAIN' }); r.date = up({}, { date: '2026-10-01' }); r.draft = up({ complaintLevel: 'Complex' }, { status: 'draft' }); r.target = up({}, { target: { minutes: 90, reason: 'alasan sah' } });
    r.dup = tryIt(() => add({ caseRef: ' ' + c.values.caseRef.toUpperCase() }, { date: '2026-10-02' })); r.hand = tryIt(() => T.updateHandling(c.id, { openedAt: iso(-1), complaintLevel: 'Complex', state: 'In progress' }));
    r.same = up({}); r.level2 = c.values.complaintLevel; r.eff = c.target.effective;
    const h = tryIt(() => T.updateHandling(c.id, { openedAt: iso(-1), complaintLevel: 'Complex', state: 'In progress' })); r.hand2 = h.ok && c.values.complaintLevel === 'Moderate' && c.values.state === 'In progress';
    return r;
  });
  ok('FLEX-14 level, waktu diterima, referensi, tanggal, draft, dan target lewat edit ditolak', ['level', 'open', 'ref', 'date', 'draft', 'target', 'hand'].every(k => !by[k].ok), Object.fromEntries(Object.entries(by).filter(([, v]) => v && v.m).map(([k, v]) => [k, v.m.slice(0, 40)])));
  ok('FLEX-14 referensi sama (beda huruf/spasi/tanggal) ditolak; kirim ulang tanpa perubahan diterima', !by.dup.ok && by.same.ok && by.eff === 30);
  ok('FLEX-14 pembaruan penanganan tidak bisa menyelipkan level/waktu diterima', by.hand2);

  /* FLEX-15 bersamaan: form lama dan dua tab */
  const cid = await ev(() => { OPX.state.accountId = 'spv-CTR'; return add({ complaintLevel: 'Major' }).id; });
  const stale = await ev((id) => { const T = OPX.analytics.complaintTarget, r = OPX.analytics.ensure().records.find(x => x.id === id), rev = r.rev; T.adjust(id, 60, 'Perubahan pertama', rev); return { t: tryIt(() => T.adjust(id, 90, 'Perubahan kedua', rev)), eff: r.target.effective, n: r.target.history.length }; }, cid);
  ok('FLEX-15 form dengan revisi lama ditolak, tidak menimpa', !stale.t.ok && stale.eff === 60 && stale.n === 1, stale.t.m);
  const p2 = await ctx.newPage(); watch(p2); await p2.goto(URL_); await p2.waitForTimeout(500);
  const rev2 = await p2.evaluate(id => OPX.analytics.ensure().records.find(x => x.id === id).rev, cid);
  await ev((id) => OPX.analytics.complaintTarget.adjust(id, 50, 'Tab pertama'), cid);
  const t2 = await p2.evaluate(([id, rev]) => { let m = ''; try { OPX.analytics.complaintTarget.adjust(id, 80, 'Tab kedua', rev); } catch (e) { m = e.message; } const r = OPX.analytics.ensure().records.find(x => x.id === id); return { m, eff: r.target.effective, n: r.target.history.length }; }, [cid, rev2]);
  ok('FLEX-15 dua tab: perubahan tab kedua dengan data lama ditolak, riwayat tab pertama utuh', /diperbarui/.test(t2.m) && t2.eff === 50 && t2.n === 2, t2); await p2.close();
  await p.reload(); await p.waitForTimeout(500); await ev(helpers);
  ok('Riwayat tetap ada setelah muat ulang', await ev((id) => OPX.analytics.ensure().records.find(x => x.id === id).target.history.length === 2, cid));

  /* ACH, TIME, MAX, KPI pada fungsi hitung */
  const calc = await ev(() => {
    const T = OPX.analytics.complaintTarget, o = Date.parse('2026-12-23T10:00:00+08:00'), at = m => new Date(o + m * 6e4).toISOString();
    const res = (t, m, x = {}) => T.evaluate({ openedAt: at(0), state: 'Resolved', resolvedAt: at(m), ...x }, t && { effective: t }), op = (t, m) => T.evaluate({ openedAt: at(0), state: 'Open' }, { effective: t }, o + m * 6e4);
    let i = 0; const rec = (t, st, m, x = {}) => ({ id: 'K' + i, outlet: 'CTR', date: '2026-12-23', target: t && { effective: t }, values: { caseRef: 'K' + i++, openedAt: at(0), state: st, resolvedAt: st === 'Resolved' ? at(m) : '' }, ...x });
    const many = (n, f) => Array.from({ length: n }, f), A1 = () => rec(15, 'Resolved', 10), N1 = () => rec(15, 'Resolved', 30), O1 = () => rec(30, 'Open'), W1 = () => rec(1440, 'Open'), now = o + 45 * 6e4, k = rows => { const n = T.ach(rows, now); return [n.value === null ? null : Math.round(n.value * 100) / 100, n.achieved, n.evaluated]; };
    const dup = A1();
    return { ach: [res(15, 10), res(20, 20), res(15, 30), res(10, 5), op(30, 20), op(30, 30), op(30, 45), res(1440, 1440), res(1440, 1560), res(30, 30 + 1 / 60)].map(x => x.status),
      max: [res(15, 10), res(15, 30), res(1440, 1440), res(1440, 1560)].map(x => x.h24), openMax: [op(15, 1440).h24, op(15, 1441).h24],
      t1: res(30, 20, { respondedAt: at(3) }).responseMs, t2: res(30, 20).actualMs, t3: T.duration(T.evaluate({ openedAt: '2026-12-23T21:30:00+08:00', state: 'Resolved', resolvedAt: '2026-12-24T09:30:00+08:00' }, { effective: 1440 }).actualMs),
      t7: res(30, 0, { resolvedAt: '' }), t8: op(30, 5).actualMs, t9: T.duration(op(30, 5).responseMs), t12: res(30, 0, { resolvedAt: 'xx' }).status, t13: T.evaluate({ openedAt: '2026-12-23T02:00:00Z', state: 'Resolved', resolvedAt: '2026-12-23T10:20:00+08:00' }, { effective: 30 }).actualMs, neg: res(30, -5).status, noT: res(null, 5).status,
      kpi: [k([...many(15, A1), ...many(2, N1), O1(), W1(), W1()]), k([...many(4, A1), ...many(2, N1)]), k(many(10, A1)), k(many(3, N1)), k(many(2, O1)), k(many(5, W1)), k([]), k([A1()]), k([dup, { ...dup, id: 'dup', date: '2026-12-24' }])],
      noTarget: T.ach([rec(null, 'Resolved', 5), A1()], now), before: T.ach([rec(30, 'Open')], o + 30 * 6e4).value, after: T.ach([rec(30, 'Open')], o + 31 * 6e4).value, late: k([rec(30, 'Resolved', 40)]) };
  });
  ok('ACH-01..10', same(calc.ach, ['Achieved', 'Achieved', 'Not Achieved', 'Achieved', 'On Track', 'On Track', 'Overdue', 'Achieved', 'Not Achieved', 'Not Achieved']), calc.ach);
  ok('MAX-01..04 dan kasus terbuka 24 jam', same(calc.max, ['Achieved', 'Achieved', 'Achieved', 'Not Achieved']) && same(calc.openMax, ['On Track', 'Not Achieved']));
  ok('TIME-01/02/03/13 durasi respons, selesai, lintas hari, zona waktu', calc.t1 === 180000 && calc.t2 === 1200000 && calc.t3 === '12 jam' && calc.t13 === 1200000);
  ok('TIME-07/08/09/12 data tidak lengkap tidak menghasilkan pencapaian', calc.t7.status === null && calc.t7.actualMs === null && calc.t8 === null && calc.t9 === 'N/A' && calc.t12 === null && calc.neg === null && calc.noT === null);
  ok('KPI-01..09', same(calc.kpi, [[83.33, 15, 18], [66.67, 4, 6], [100, 10, 10], [0, 0, 3], [0, 0, 2], [null, 0, 0], [null, 0, 0], [100, 1, 1], [100, 1, 1]]), calc.kpi);
  ok('KPI-13 tanpa target tidak dinilai dan jumlahnya dilaporkan', calc.noTarget.noTarget === 1 && calc.noTarget.evaluated === 1);
  ok('KPI-14/15 terbuka lewat tenggat masuk pembagi; selesai terlambat tetap gagal', calc.before === null && calc.after === 0 && same(calc.late, [0, 0, 1]));
  const tv = await ev(() => { OPX.state.accountId = 'spv-CTR'; return [{ respondedAt: iso(-11) }, { state: 'Resolved', resolvedAt: iso(-11) }, { state: 'Resolved', respondedAt: iso(-3), resolvedAt: iso(-4) }, { state: 'Resolved' }, { openedAt: iso(5) }, { resolvedAt: iso(-1) }, { complaintLevel: '' }].map(o => tryIt(() => add(o)).ok); });
  ok('TIME-04..07 + masa depan + level kosong ditolak saat kirim', tv.every(x => !x), tv);

  /* Alur penanganan + KPI-10/11/12 */
  const flow = await ev(() => {
    const A = OPX.analytics, T = A.complaintTarget, u = i => { OPX.state.accountId = i; }, st = A.ensure(), r = {};
    st.records = st.records.filter(x => x.group !== 'complaints' || !x.target); OPX.ui.analyticsFrom = OPX.ui.analyticsTo = today(); OPX.state.outletId = 'all';
    const card = () => { const c = A.model('complaints').cards[3]; return [c.display, c.value === null ? null : Math.round(c.value * 100) / 100]; };
    u('reception-CTR'); const c = add({ complaintLevel: 'Major' }); const s = add({ state: 'Resolved', resolvedAt: iso(-1) }, {}); u('mgr-eni'); r.unverified = card();
    A.reviewRecord(c.id, 'verified'); A.reviewRecord(s.id, 'verified'); r.one = card();
    u('reception-CTR'); T.updateHandling(c.id, { respondedAt: iso(-8), state: 'Resolved', resolvedAt: iso(-2), resolution: 'Selesai ditangani' }); u('mgr-eni'); r.pending = [card(), A.complaintTarget.ach(A.records('complaints')).onTrack, c.values.state];
    u('reception-CTR'); r.self = tryIt(() => T.reviewHandling(c.id, 'verified')).ok; u('spv-CTR'); r.lock = T.lockReason(c); r.rejNo = tryIt(() => T.reviewHandling(c.id, 'rejected', '')).ok; T.reviewHandling(c.id, 'verified'); u('mgr-eni'); r.done = [A.complaintTarget.ach(A.records('complaints')).achieved, c.values.state, c.handlingLog.length];
    u('spv-CTR'); r.reopen = tryIt(() => T.updateHandling(c.id, { state: 'Open', resolvedAt: '' })); r.other = (u('reception-SHT'), tryIt(() => T.updateHandling(c.id, { state: 'Open' })).ok);
    u('reception-CTR'); const w = add(); u('spv-CTR'); T.updateHandling(w.id, { state: 'In progress' }); r.handler = A.canReview(w); u('asm-tika'); r.asst = A.canReview(w);
    u('spv-SHT'); const z = add({ state: 'Resolved', openedAt: iso(-60), resolvedAt: iso(-1) }, { outlet: 'SHT' }); u('mgr-eni'); A.reviewRecord(z.id, 'verified'); r.all = card(); OPX.state.outletId = 'CTR'; r.ctr = card(); OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; r.okt = [card(), A.model('complaints').cards[3].note];
    return r;
  });
  ok('KPI-10 kasus belum terverifikasi tidak dihitung', same(flow.unverified, ['N/A', null]) && same(flow.one, ['100%', 100]));
  ok('Pembaruan menunggu verifikasi: dashboard memakai versi terverifikasi terakhir', same(flow.pending, [['100%', 100], 1, 'Open']) && !flow.self && !flow.rejNo && /selesai/.test(flow.lock));
  ok('Setelah diverifikasi orang lain kasus menjadi Resolved', same(flow.done, [2, 'Resolved', 2])); ok('Buka kembali kasus dan akses outlet lain ditolak', !flow.reopen.ok && !flow.other, flow.reopen.m);
  ok('Pengubah penanganan tidak dapat memverifikasi sendiri', !flow.handler && flow.asst); ok('KPI-11/12 filter outlet dan tanggal', same(flow.all, ['66,67%', 66.67]) && same(flow.ctr, ['100%', 100]) && same(flow.okt[0], ['N/A', null]) && /18 kasus tanpa target/.test(flow.okt[1]), flow.okt[1]);

  /* UI: form */
  await as('spv-CTR'); await ev(() => { OPX.ui.analyticsFrom = OPX.ui.analyticsTo = today(); OPX.ui.analyticsTab = 'entry'; OPX.actions['analytics-entry']({ dataset: { id: 'complaints', group: 'complaints' } }); }); await p.waitForTimeout(200);
  const f = p.locator('.modal form'), out = (k) => f.locator(`[data-ct-out="${k}"] strong`).innerText();
  ok('UI empat bagian, empat level, tidak ada level terpilih otomatis', same(await f.locator('.ct-sec h3').allInnerTexts().then(a => a.map(x => x.replace(/\s+/g, ' '))), ['01 Complaint Information', '02 Resolution Time Management', '03 Complaint Handling', '04 Automatic Calculation']) && same(await f.locator('[name=v_complaintLevel] option').allInnerTexts(), ['Pilih level', 'Minor', 'Moderate', 'Major', 'Complex']) && await f.locator('[name=v_complaintLevel]').inputValue() === '');
  ok('UI seluruh field existing tersedia', (await Promise.all(['caseRef', 'platform', 'category', 'category7P', 'guestName', 'openedAt', 'respondedAt', 'state', 'resolvedAt', 'resolution'].map(k => f.locator(`[name=v_${k}]`).count()))).every(n => n === 1));
  const wita = (m) => ev(x => new Date(Date.now() + x * 6e4 + 288e5).toISOString().slice(0, 16), m);
  await f.locator('[name=v_caseRef]').fill('UI-01'); await f.locator('[name=v_guestName]').fill('Tamu Uji'); await f.locator('[name=v_openedAt]').fill(await wita(-10)); await f.locator('[name=v_resolution]').fill('Tamu dipindahkan ruangan'); await f.locator('[name=evidence]').fill('Catatan reception'); await f.locator('[name=date]').fill(await ev(() => today()));
  await f.locator('[name=v_complaintLevel]').selectOption('Moderate');
  ok('UI standar, target awal, tenggat, dan status terisi otomatis; alasan tersembunyi', await out('standard') === '30 menit' && await f.locator('[name=ct_target]').inputValue() === '30' && /WITA/.test(await out('deadline')) && /^on track$/i.test(await out('status')) && !(await f.locator('[data-ct-reason]').isVisible()));
  await modalShot('01-form-level-standar');
  await f.locator('[name=ct_target]').fill('20'); ok('UI alasan muncul dan wajib saat target berbeda', await f.locator('[data-ct-reason]').isVisible());
  await p.click('.modal [data-act="analytics-submit-form"]'); await p.waitForTimeout(150); ok('UI kirim tanpa alasan tertahan', await f.count() === 1 && !(await ev(() => OPX.analytics.ensure().records.some(r => r.values.caseRef === 'UI-01'))));
  await f.locator('[data-ct-sec="02"]').scrollIntoViewIfNeeded(); await modalShot('02-form-alasan-wajib');
  await f.locator('[name=ct_target]').fill('1441'); ok('UI target 1441 tidak valid', !(await f.locator('[name=ct_target]').evaluate(x => x.checkValidity()))); await f.locator('[name=ct_target]').fill('20');
  await f.locator('[name=ct_reason]').fill('Tamu meminta selesai sebelum treatment'); await p.click('.modal [data-act="analytics-submit-form"]'); await p.waitForTimeout(300);
  const uid = await ev(() => { const r = OPX.analytics.ensure().records.find(x => x.values.caseRef === 'UI-01'); return r && r.target.effective === 20 && r.target.history.length === 1 ? r.id : null; }); ok('UI kasus tersimpan dengan target 20 dan satu riwayat', !!uid);
  const act = (a, id) => p.click(`#opx-root [data-act="${a}"][data-record="${id}"]`);
  await act('ct-adjust', uid); await p.fill('.modal [name=minutes]', '25'); await p.fill('.modal [name=reason]', 'Koordinasi dengan Head'); await modalShot('03-spv-sesuaikan-target'); await p.click('.modal [type=submit]'); await p.waitForTimeout(200);
  await act('analytics-record', uid); await p.waitForTimeout(200); ok('UI detail menampilkan dua riwayat, hanya baca', await p.locator('.modal [data-ct-history] tbody tr').count() === 2 && await p.locator('.modal [data-ct-history] input').count() === 0); await p.locator('.modal [data-ct-detail]').scrollIntoViewIfNeeded(); await modalShot('04-detail-riwayat'); await ev(() => OPX.closeModal());
  await act('ct-handling', uid); await p.selectOption('.modal [name=state]', 'Resolved'); await p.fill('.modal [name=resolvedAt]', await wita(-1)); await modalShot('05-perbarui-penanganan'); await p.click('.modal [type=submit]'); await p.waitForTimeout(200);
  await act('analytics-record', uid); await p.waitForTimeout(200); ok('UI target terkunci setelah selesai', /Terkunci/.test(await p.locator('.modal [data-ct-lock]').innerText()) && await p.locator('.modal [data-act="ct-adjust"]').count() === 0); await p.locator('.modal [data-ct-detail]').scrollIntoViewIfNeeded(); await modalShot('06-target-terkunci-achieved'); await ev(() => OPX.closeModal());
  await as('reception-CTR'); await ev(() => OPX.actions['analytics-entry']({ dataset: { id: 'complaints', group: 'complaints' } })); await p.waitForTimeout(150); ok('UI Reception tidak dapat mengubah target', await p.locator('.modal [name=ct_target]').isDisabled()); await ev(() => OPX.closeModal());

  /* UI: kartu */
  await ev(() => { const A = OPX.analytics, st = A.ensure(), t = Date.now(); st.records = st.records.filter(x => x.group !== 'complaints' || !x.target); const o = Date.parse(today() + 'T00:00:00+08:00') - 2 * 864e5; const mk = (i, lvl, state, a, b) => st.records.push({ id: 'FX-' + i, group: 'complaints', outlet: 'CTR', date: today(), status: 'verified', authorId: 'reception-CTR', evidence: 'Fixture uji', values: { caseRef: 'FX-' + i, platform: 'Google', category: 'Service', complaintLevel: lvl, openedAt: new Date(a).toISOString(), respondedAt: '', state, resolvedAt: b ? new Date(b).toISOString() : '', resolution: 'Uji' }, target: { standard: A.complaintTarget.standardOf(lvl), initial: A.complaintTarget.standardOf(lvl), effective: A.complaintTarget.standardOf(lvl), history: [] }, rev: 1 }); for (let i = 0; i < 15; i++) mk(i, 'Minor', 'Resolved', o, o + 6e5); mk(15, 'Minor', 'Resolved', o, o + 18e5); mk(16, 'Complex', 'Resolved', o - 864e5, o + 72e5); mk(17, 'Minor', 'Open', t - 45 * 6e4); mk(18, 'Complex', 'Open', t - 6e5); mk(19, 'Complex', 'Open', t - 6e5); OPX.state.accountId = 'mgr-eni'; OPX.state.outletId = 'all'; OPX.ui.analyticsTab = 'dashboard'; OPX.ui.analyticsFrom = OPX.ui.analyticsTo = today(); OPX.save(); }); await p.evaluate(() => { location.hash = 'op-analytics-complaints'; }); await p.waitForTimeout(300); await ev(() => OPX.render()); await p.waitForTimeout(200);
  const cards = await ev(() => [...document.querySelectorAll('#opx-root .an-kpi')].map(x => x.innerText.replace(/\s+/g, ' ')));
  ok('UI tetap 4 kartu; ACH 83,33%, 15 dari 18, Standar 100%, Below Standard', cards.length === 4 && /ACH RESOLVED TIME/i.test(cards[3]) && /83,33%/.test(cards[3]) && /15 dari 18 kasus/.test(cards[3]) && /Standar: 100%/.test(cards[3]) && /Below Standard/i.test(cards[3]), cards[3]);
  ok('UI tetap 3 diagram', await p.locator('#opx-root .an-chart-card').count() === 3); await shot('07-kartu-ach-8333');
  await p.locator('#opx-root .an-kpi').nth(3).click(); await p.waitForTimeout(150); ok('UI Detail kartu memakai angka yang sama', /83,33%/.test(await p.locator('.modal').innerText())); await ev(() => OPX.closeModal());
  const stdM = await ev(() => { OPX.actions['analytics-standard']({ dataset: { id: 'complaints', widget: 'ach-resolved' } }); const r = [!!document.querySelector('.modal [data-fixed-standard]'), !!document.querySelector('.modal form')]; OPX.closeModal(); return r; }); ok('UI standar 100% tidak dapat diubah', same(stdM, [true, false]));
  for (const [id, n] of [['FX-15', '08-not-achieved'], ['FX-18', '09-on-track'], ['FX-17', '10-overdue'], ['FX-16', '11-lintas-hari']]) { await ev(i => OPX.actions['analytics-record']({ dataset: { id: 'complaints', record: i } }), id); await p.waitForTimeout(120); await p.locator('.modal [data-ct-detail]').scrollIntoViewIfNeeded(); await modalShot(n); await ev(() => OPX.closeModal()); }
  await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.render(); }); await p.waitForTimeout(200); const na = await p.locator('#opx-root .an-kpi').nth(3).innerText(); ok('UI N/A tanpa NaN/Infinity saat belum ada kasus bertarget', /N\/A/.test(na) && !/NaN|Infinity|undefined/.test(na)); await shot('12-kartu-na');
  await p.locator('#opx-root .an-chart-card').nth(2).scrollIntoViewIfNeeded(); await shot('13-diagram03-tetap');

  /* responsif */
  const bad = []; await as('spv-CTR');
  for (const w of [1280, 768, 390]) { await p.setViewportSize({ width: w, height: 844 }); await ev(() => OPX.actions['analytics-entry']({ dataset: { id: 'complaints', group: 'complaints' } })); await p.waitForTimeout(200); const o = await ev(() => { const m = document.querySelector('.modal'), b = m.querySelector('.modal-body'); return [document.documentElement.scrollWidth > innerWidth + 1, m.scrollWidth > m.clientWidth + 1, b.scrollWidth > b.clientWidth + 1]; }); if (o.some(Boolean)) bad.push([w, o]); await p.locator('.modal [data-ct-sec="02"]').scrollIntoViewIfNeeded(); if (w !== 1280) await modalShot('14-form-' + w); await p.locator('.modal [data-act="analytics-submit-form"]').scrollIntoViewIfNeeded(); if (!(await p.locator('.modal [data-act="analytics-submit-form"]').isVisible())) bad.push([w, 'submit']); await ev(() => OPX.closeModal()); }
  ok('UI desktop, tablet, mobile tanpa overflow horizontal', bad.length === 0, bad);
  ok('Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3));
  await browser.close(); console.log(`\n${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); console.log(`\n${pass} lulus, ${fail + 1} gagal`); process.exit(1); });
