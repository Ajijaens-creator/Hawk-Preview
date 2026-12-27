/* HAWK Operational · NP-HAWK-OP-HANDLING-COMPLAIN-003 Penyederhanaan Complaint Information & Guest Name (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-complaint-guest-name.e2e.js
   MAIN=<url hawk-live versi sebelum perubahan> (opsional) membandingkan bagian 02-04 dan model dashboard. Semua nama tamu sintetis. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/', MAIN = process.env.MAIN, SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${name}${info !== '' ? ' · ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MESSAGE = 'Guest Name wajib diisi. Gunakan Unknown Guest apabila nama tamu tidak diketahui.';
const helpers = () => {
  const A = OPX.analytics;
  window.iso = (min) => new Date(Date.now() + min * 6e4).toISOString();
  window.today = () => new Date(Date.now() + 288e5).toISOString().slice(0, 10);
  window.vals = (o = {}) => ({ caseRef: 'G-' + Math.random().toString(36).slice(2, 9), platform: 'Offline', category: 'Service', guestName: 'Sarah Miller', complaintLevel: 'Moderate', openedAt: iso(-10), respondedAt: '', state: 'Open', resolvedAt: '', resolution: 'Tindakan uji', ...o });
  window.add = (o = {}, status = 'submitted') => A.addRecord({ group: 'complaints', outlet: 'CTR', date: today(), evidence: 'Bukti uji e2e', status, values: vals(o) });
  window.find = (id) => A.ensure().records.find(r => r.id === id);
  window.user = (id) => { OPX.state.accountId = id; };
  window.tryIt = (f) => { try { const r = f(); return { ok: true, r: r && r.id ? JSON.parse(JSON.stringify(r)) : r }; } catch (e) { return { ok: false, m: e.message }; } };
  window.openForm = (record) => OPX.actions['analytics-entry']({ dataset: { id: 'complaints', group: 'complaints', record } });
};
/* Bagian 02-04 dan aksi form dibandingkan sebagai HTML; waktu bawaan dibuang karena bergantung jam. */
const sections = () => ['02', '03', '04'].map(n => document.querySelector(`.modal [data-ct-sec="${n}"]`).outerHTML.replace(/value="\d{4}-[^"]*"/g, '')).concat([...document.querySelectorAll('.modal [data-act], .modal [name=evidence]')].map(x => x.outerHTML));
const models = () => { const A = OPX.analytics; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; return JSON.stringify(A.definitions.map(d => { const m = A.model(d.id); if (d.id === 'grooming') { m.table = null; m.cards = null; /* NP-022: scorecard D13 diuji di op-shift-scorecards */ m.charts = m.charts.filter(c => c.id !== 'grooming-contribution' && !c.dualDonut && c.id !== 'grooming-outlet' && !c.outletExec && c.id !== 'grooming-trend' && !c.shiftTrend) /* NP-020/021 */; } /* NP-018/019 */ return m; })); };
(async () => {
  const browser = await chromium.launch(), errors = [];
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const openPage = async (base) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'Asia/Makassar' }), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
    await p.goto(base + 'portal.html#op-analytics-complaints'); await p.waitForTimeout(600); await p.evaluate(helpers); return p;
  };
  const p = await openPage(BASE), ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const modalShot = async (n) => { if (!SHOTS) return; await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.locator('.modal').screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const close = () => ev(() => OPX.closeModal());
  const wita = (m) => ev(x => new Date(Date.now() + x * 6e4 + 288e5).toISOString().slice(0, 16), m);
  await as('reception-CTR');

  /* UI */
  await ev(() => openForm()); await p.waitForTimeout(150);
  const f = p.locator('.modal form'), s1 = f.locator('[data-ct-sec="01"]'), guest = f.locator('[name=v_guestName]');
  const names = await s1.locator('input:not([type=hidden]),select,textarea').evaluateAll(a => a.filter(x => x.offsetParent).map(x => x.name));
  ok('UI-01 lima field terlihat sesuai urutan NV', same(names, ['v_caseRef', 'v_platform', 'v_category', 'v_category7P', 'v_guestName']), names);
  ok('UI-02/03 Employee ID dan referensi POS tidak ada di form', await f.locator('[name=v_employeeRef],[name=v_visitRef]').count() === 0 && !/Employee ID|kunjungan POS/i.test(await f.innerText()));
  const box = async (l) => l.evaluate(x => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; });
  const a = await box(f.locator('[name=v_caseRef]')), b = await box(f.locator('[name=v_platform]')), g = await box(guest);
  ok('UI-04/05 Guest Name terlihat dan selebar dua kolom', g[0] === a[0] && Math.abs(g[0] + g[1] - (b[0] + b[1])) <= 1, { a, b, g });
  ok('UI-06/07 label, placeholder, dan teks bantuan', await guest.getAttribute('placeholder') === 'Masukkan nama tamu' && /Guest Name \*/.test(await s1.innerText()) && /Gunakan Unknown Guest apabila nama tamu tidak diketahui\./.test(await s1.innerText()));
  const opts = (n) => f.locator(`[name=${n}] option`).allInnerTexts();
  ok('UI-11 pilihan Sumber, Kategori, dan 7P tetap', same([await opts('v_platform'), await opts('v_category'), await opts('v_category7P')], [['Offline', 'Google', 'Tripadvisor', 'WhatsApp'], ['Service', 'Waiting time', 'Cleanliness', 'Billing', 'Other'], ['Pilih', 'People', 'Product', 'Process', 'Place', 'Facility', 'Promotion', 'Price']]));
  const mine = await ev(sections); /* sebelum screenshot, karena Playwright menambah atribut style kosong pada input */
  await modalShot('01-section-01-baru');

  /* Kirim lewat form */
  await f.locator('[name=v_caseRef]').fill('UI-G1'); await f.locator('[name=v_complaintLevel]').selectOption('Moderate'); await f.locator('[name=v_openedAt]').fill(await wita(-10)); await f.locator('[name=v_resolution]').fill('Ruangan dipindahkan'); await f.locator('[name=evidence]').fill('Catatan reception'); await f.locator('[name=date]').fill(await ev(() => today()));
  const send = async () => { await p.click('.modal [data-act="analytics-submit-form"]'); await p.waitForTimeout(200); }, stored = (ref) => ev(r => { const x = OPX.analytics.ensure().records.find(y => y.values.caseRef === r); return x ? JSON.parse(JSON.stringify(x)) : null; }, ref);
  await send(); const m1 = await guest.evaluate(x => x.validationMessage); const s0 = await stored('UI-G1');
  await guest.fill('   '); await send(); const m2 = await guest.evaluate(x => x.validationMessage);
  ok('VAL-03/04 form kosong atau hanya spasi tertahan dengan pesan jelas', m1 === MESSAGE && m2 === MESSAGE && !s0 && !(await stored('UI-G1')), m1);
  await guest.fill('Sarah Miller'); ok('Pesan hilang setelah nama diisi', await guest.evaluate(x => x.checkValidity())); await s1.scrollIntoViewIfNeeded(); await modalShot('02-form-terisi');
  await send(); const saved = await stored('UI-G1');
  ok('VAL-01/07/08, DATA-01, FLOW-02/04/05 terkirim tanpa Employee ID dan referensi POS', saved && saved.status === 'submitted' && saved.values.guestName === 'Sarah Miller' && saved.values.employeeRef === '' && saved.values.visitRef === '' && saved.target.effective === 30);
  await ev(() => OPX.closeModal());

  /* Draft lewat form, lalu dibuka lagi */
  await ev(() => openForm()); await p.waitForTimeout(100); await f.locator('[name=v_caseRef]').fill('UI-G2'); await f.locator('[name=date]').fill(await ev(() => today())); await p.click('.modal [data-act="analytics-save-draft"]'); await p.waitForTimeout(200);
  const d0 = await stored('UI-G2'); ok('VAL-12/FLOW-01 draft belum lengkap tetap tersimpan', d0 && d0.status === 'draft' && d0.values.guestName === '');
  await p.reload(); await p.waitForTimeout(600); await ev(helpers); await ev(() => { OPX.ui.analyticsFrom = OPX.ui.analyticsTo = today(); });
  await ev(id => openForm(id), d0.id); await p.waitForTimeout(100); await guest.fill('Unknown Guest'); await modalShot('03-unknown-guest'); await p.click('.modal [data-act="analytics-save-draft"]'); await p.waitForTimeout(200); await ev(() => OPX.closeModal());
  await p.reload(); await p.waitForTimeout(600); await ev(helpers); await ev(() => { OPX.ui.analyticsFrom = OPX.ui.analyticsTo = today(); }); await ev(id => openForm(id), d0.id); await p.waitForTimeout(100);
  ok('DATA-02/03 nama tampil kembali setelah muat ulang; ID kasus tetap', await guest.inputValue() === 'Unknown Guest' && await f.locator('[name=v_caseRef]').inputValue() === 'UI-G2' && (await stored('UI-G2')).id === d0.id); await modalShot('04-dibuka-kembali'); await close();
  await ev(id => OPX.actions['analytics-record']({ dataset: { id: 'complaints', record: id } }), saved.id); await p.waitForTimeout(100); ok('Detail kasus menampilkan Guest Name', /Guest Name\s*Sarah Miller/.test(await p.locator('.modal').innerText())); await modalShot('05-detail-kasus'); await close();

  /* Fungsi data */
  const d = await ev((MESSAGE) => {
    const A = OPX.analytics, T = A.complaintTarget, r = {}; user('reception-CTR');
    r.accept = ['Unknown Guest', '山田 太郎', "Zoë O'Neill-Núñez, Jr.", 'Ñ', 'Дмитрий'].map(n => { const x = add({ guestName: '  ' + n + ' ' }); return x.values.guestName === n; });
    r.reject = ['', '   ', '\u00a0\t', '\u200b', undefined, null].map(n => tryIt(() => add({ guestName: n })).m === MESSAGE);
    r.channel = ['Offline', 'Google', 'Tripadvisor', 'WhatsApp'].map(x => tryIt(() => add({ platform: x, guestName: 'Unknown Guest' })).ok);
    const n0 = A.ensure().records.length, a = add(), b = add(); r.twins = a.id !== b.id && A.ensure().records.length === n0 + 2 && T.ach([a, b].map(x => ({ ...x }))).total === 2;
    r.dup = tryIt(() => add({ caseRef: a.values.caseRef, guestName: 'Tamu Lain' })).ok;
    /* nilai lama Employee ID dan POS */
    const dr = add({ employeeRef: 'EMP-DEMO-9', visitRef: 'VIS-DEMO-9' }, 'draft'), noRefs = o => { const v = vals({ caseRef: dr.values.caseRef, openedAt: dr.values.openedAt, ...o }); v.employeeRef = ''; delete v.visitRef; return v; }, refs = x => [x.values.employeeRef, x.values.visitRef].join();
    A.updateRecord(dr.id, { date: dr.date, evidence: 'Bukti uji e2e', status: 'draft', values: noRefs({ guestName: '' }) }); r.keepDraft = refs(find(dr.id));
    r.draftNoName = tryIt(() => A.submitRecord(dr.id)).m === MESSAGE;
    A.updateRecord(dr.id, { date: dr.date, evidence: 'Bukti uji e2e', status: 'submitted', values: noRefs() }); r.keepSubmit = refs(find(dr.id));
    user('mgr-eni'); A.reviewRecord(dr.id, 'verified'); r.verified = [find(dr.id).status, refs(find(dr.id)), find(dr.id).values.guestName];
    user('reception-CTR'); T.updateHandling(dr.id, { state: 'Resolved', resolvedAt: iso(-1), resolution: 'Selesai' }); user('mgr-eni'); T.reviewHandling(dr.id, 'verified'); r.handled = [find(dr.id).values.state, refs(find(dr.id)), find(dr.id).values.guestName, T.evaluate(find(dr.id).values, find(dr.id).target).status];
    /* kasus lama */
    const old = A.ensure().records.filter(x => x.group === 'complaints' && /^CASE-DEMO/.test(x.values.caseRef)); r.old = [old.length, old.every(x => x.status === 'verified' && !x.values.guestName)];
    const o = old.find(x => x.values.state !== 'Resolved' && x.outlet === 'CTR'); user('spv-CTR'); const h = tryIt(() => T.updateHandling(o.id, { state: 'In progress' })); r.oldHandling = [h.ok, h.m, find(o.id).status, find(o.id).values.guestName];
    user('spv-SHT'); r.scope = [A.records('complaints', false).some(x => x.outlet === 'CTR'), tryIt(() => T.updateHandling(a.id, { state: 'In progress' })).ok];
    r.log = [OPX.state.data.audit.length > 0, /Sarah Miller|Unknown Guest/.test(JSON.stringify(OPX.state.data.audit))];
    return r;
  }, MESSAGE);
  ok('VAL-02/05/06 Unknown Guest, karakter internasional, dan tanda baca diterima utuh', d.accept.every(Boolean), d.accept);
  ok('VAL-03/04 fungsi data menolak kosong, spasi, dan karakter tak terlihat', d.reject.every(Boolean), d.reject);
  ok('VAL-10/11 Unknown Guest untuk semua sumber online dan offline', d.channel.every(Boolean));
  ok('VAL-09/DATA-08 nama sama pada dua kasus tidak digabung; referensi ganda tetap ditolak', d.twins && !d.dup);
  ok('DATA-04/05 Employee ID dan POS lama tetap saat simpan draft, kirim, verifikasi, dan perbarui penanganan', d.keepDraft === 'EMP-DEMO-9,VIS-DEMO-9' && d.keepSubmit === d.keepDraft && d.verified[1] === d.keepDraft && d.handled[1] === d.keepDraft);
  ok('Draft tanpa nama tidak bisa dikirim lewat tombol kirim di daftar', d.draftNoName);
  ok('DATA-09/FLOW-03 verifikasi berjalan, nama tetap pada kasus yang benar', same([d.verified[0], d.verified[2], d.handled[0], d.handled[2], d.handled[3]], ['verified', 'Sarah Miller', 'Resolved', 'Sarah Miller', 'Achieved']), d.handled);
  ok('DATA-06/07 18 kasus lama tetap terverifikasi tanpa nama karangan', same(d.old, [18, true]), d.old);
  ok('Kasus lama tanpa Guest Name tetap bisa diperbarui penanganannya', d.oldHandling[0] && d.oldHandling[2] === 'verified' && !d.oldHandling[3], d.oldHandling);
  ok('FLOW-06 outlet lain tidak dapat melihat atau mengubah kasus', same(d.scope, [false, false])); ok('Nama tamu tidak masuk log audit', same(d.log, [true, false]));
  await as('mgr-eni'); await ev(helpers); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; });
  const o = await ev(() => { const r = OPX.analytics.records('complaints')[0]; OPX.actions['analytics-record']({ dataset: { id: 'complaints', record: r.id } }); return document.querySelector('.modal').innerText; }); ok('DATA-06 detail kasus lama tidak menampilkan nama karangan', /Guest Name\s*(—|-|Belum)/.test(o) && !/Unknown Guest/.test(o)); await close();

  if (SHOTS) { await ev(() => OPX.render()); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, '08-kartu-dashboard.png') }); }

  /* KPI: nama tamu tidak mengubah angka apa pun */
  const kpi = await ev((src) => { const run = eval('(' + src + ')'), x = run(); OPX.analytics.ensure().records.filter(r => r.group === 'complaints').forEach((r, i) => { r.values.guestName = i % 2 ? 'Unknown Guest' : 'Sarah Miller'; }); return x === run() && !/Sarah Miller|Unknown Guest/.test(run()); }, models.toString());
  ok('KPI, kartu, diagram, dan tabel semua dashboard sama dengan atau tanpa Guest Name', kpi);
  if (MAIN) {
    const q = await openPage(MAIN), q2 = await openPage(BASE);
    ok('MAIN: model seluruh dashboard identik pada data demo yang sama', await q.evaluate(models) === await q2.evaluate(models));
    await q.evaluate(() => OPX.actions['account-select']({ dataset: { id: 'reception-CTR' } })); await q.evaluate(() => openForm()); await q.waitForTimeout(150);
    const theirs = await q.evaluate(sections);
    ok('MAIN: bagian 02, 03, 04, bukti, dan tombol form identik', same(theirs, mine), theirs.map((x, i) => x === mine[i] ? '' : [x, mine[i]]).filter(Boolean));
  } else console.log('– MAIN tidak diisi: perbandingan dengan versi sebelumnya dilewati');

  /* responsif */
  const bad = []; await as('spv-CTR'); await ev(helpers);
  for (const w of [1440, 768, 390]) { await p.setViewportSize({ width: w, height: 900 }); await ev(() => openForm()); await p.waitForTimeout(150); const x = await ev(() => { const m = document.querySelector('.modal'), y = m.querySelector('.modal-body'), i = m.querySelector('[name=v_guestName]').getBoundingClientRect(), s = m.querySelector('[data-ct-sec="01"]').getBoundingClientRect(); return [document.documentElement.scrollWidth > innerWidth + 1, m.scrollWidth > m.clientWidth + 1, y.scrollWidth > y.clientWidth + 1, i.right > s.right]; }); if (x.some(Boolean)) bad.push([w, x]); await s1.scrollIntoViewIfNeeded(); if (w !== 1440) await modalShot('06-form-' + w); await close(); }
  ok('UI-08/09/10 desktop, tablet, mobile tanpa overflow', bad.length === 0, bad);
  if (SHOTS) { await p.setViewportSize({ width: 1440, height: 1000 }); await ev(() => openForm()); await p.waitForTimeout(100); for (const n of ['02', '03', '04']) { await f.locator(`[data-ct-sec="${n}"]`).screenshot({ path: path.join(SHOTS, '07-section-' + n + '.png') }); } await close(); }
  ok('Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3));
  await browser.close(); console.log(`\n${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); console.log(`\n${pass} lulus, ${fail + 1} gagal`); process.exit(1); });
