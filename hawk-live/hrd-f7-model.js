/* JAENS ERP · Portal HRD · model F7 Payroll & People Budgeting — DATA DEMO / SIMULASI.
   Komponen diturunkan dari take-home pay dummy F1 (Oktober = kalibrasi: THP Oktober = THP roster).
   Komisi dari baris layanan POS F5 (Service Line ID), aturan berversi dengan periode efektif, batch payroll draf → review → kunci (snapshot),
   slip & status bayar (Siap Bayar ≠ Sudah Bayar), kasbon/reimburse dengan ledger, laporan 19 entri, handoff jurnal Finance (Batch ID stabil),
   anggaran tahunan, simulasi rekrutmen & kurva S. Tarif pajak/BPJS: versi aturan simulasi. Memperluas HR.EXT. Tanpa jaringan. */
const HR7 = (() => {
  const H = (typeof HR !== 'undefined') ? HR : require('./hrd-model.js');
  const P5 = () => (typeof HR5 !== 'undefined' ? HR5 : null);
  const P6 = () => (typeof HR6 !== 'undefined' ? HR6 : null);
  const P2 = () => (typeof HR2 !== 'undefined' ? HR2 : null);
  const TODAY = H.TODAY;
  const now = () => `${TODAY} ${new Date().toTimeString().slice(0, 5)}`;
  const R = (x) => Math.round(x);
  const PERIODS = { 2610: { label: 'Oktober 2026', from: '2026-10-01', to: '2026-10-31', days: 31 }, 2611: { label: 'November 2026', from: '2026-11-01', to: '2026-11-30', days: 30 } };
  const OUT_U = { 'OUT-UBD': 5512 / 5200, 'OUT-SHT': 0.66, 'OUT-TRL': 0.84, 'OUT-BSM': 0.78 };

  /* ---------- aturan payroll berversi ---------- */
  const RULES0 = [
    ['RUL-GAPOK', 'Gaji pokok', 'Pendapatan', 'Sesuai kontrak (kalibrasi dari THP roster)', null, '6101 Beban Gaji'],
    ['RUL-TUNJ', 'Tunjangan transport & makan', 'Pendapatan', 'Staf Rp700.000 · Supervisor/Manager Rp1.200.000 per bulan', 700000, '6102 Beban Tunjangan'],
    ['RUL-KOM', 'Komisi layanan therapist', 'Pendapatan', 'Rp per jam layanan selesai (dibayar), dibagi sesuai alokasi durasi Four Hands', 5000, '6103 Beban Komisi'],
    ['RUL-LBR', 'Lembur', 'Pendapatan', 'Jam lembur disetujui × (gaji pokok ÷ 173) × 1,5', 1.5, '6104 Beban Lembur'],
    ['RUL-THR', 'THR', 'Pendapatan', 'Prorata masa kerja ÷ 12 × (gaji pokok + tunjangan tetap); dibayar Maret', null, '6102 Beban Tunjangan'],
    ['RUL-PRO', 'Prorata', 'Pengali', 'Hari kalender aktif ÷ hari kalender periode', null, '—'],
    ['RUL-BPJS', 'BPJS karyawan & perusahaan', 'Potongan', 'Karyawan: Kes 1%, JHT 2%, JP 1% · Perusahaan: Kes 4%, JKK 0,24%, JKM 0,3%, JHT 3,7%, JP 2%', null, '2103 Utang BPJS / 6105 Beban BPJS'],
    ['RUL-PPH', 'PPh 21 (TER simulasi)', 'Potongan', 'Bruto ≤ Rp5,4 jt 0% · ≤ Rp6,2 jt 0,5% · ≤ Rp7,5 jt 1,5% · ≤ Rp9 jt 2,5% · di atas 3,5% (SIMULASI, bukan tarif resmi)', null, '2102 Utang PPh 21'],
    ['RUL-KSB', 'Cicilan kasbon', 'Potongan', 'Sesuai jadwal cicilan pada ledger kasbon', null, '1104 Piutang Karyawan'],
    ['RUL-RMB', 'Reimburse via payroll', 'Pendapatan', 'Reimburse disetujui yang belum diselesaikan di kanal lain', null, '6106 Beban Reimburse'],
    ['RUL-UNP', 'Potongan cuti tidak dibayar', 'Potongan', 'ROUND(Gaji pokok ÷ hari kerja terjadwal periode × hari unpaid disetujui, 0) · presisi penuh, dibulatkan sekali pada total · periode 1–akhir bulan', null, '6101 Beban Gaji (pengurang) · TO VERIFY Finance']
  ].map(([id, name, kind, formula, value, coa]) => ({ id, name, kind, coa, versions: [{ v: 1, from: '2610', formula, value, by: 'Manager HRD', at: '2026-01-05', note: 'Versi awal (simulasi)' }] }));
  const ruleAt = (f7, id, period) => { const r = f7.rules.find(x => x.id === id); const vs = r.versions.filter(v => v.from <= String(period)); return vs[vs.length - 1] || r.versions[0]; };
  const nextPeriod = (p) => { const y = +String(p).slice(0, 2), m = +String(p).slice(2, 4); return m === 12 ? `${y + 1}01` : `${y}${String(m + 1).padStart(2, '0')}`; };
  const periodRange = (p) => PERIODS[p] || (() => { const y = 2000 + +String(p).slice(0, 2), m = +String(p).slice(2, 4), last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: `${y}-${String(m).padStart(2, '0')}-${last}` }; })();
  /* NP-HRD-F2-001 · potongan unpaid leave: dasar gaji pokok kontrak (bukan prorata, bukan tunjangan), pembagi = hari kerja terjadwal
     karyawan dalam periode payroll (1–akhir bulan), jumlah hari = hari unpaid disetujui F2 dalam periode. Dibulatkan sekali. */
  function unpaidOf(hr, emp, period) {
    const p2 = P2(), P = periodRange(String(period)); if (!p2) return { days: 0, wd: 0, amount: 0, items: [] };
    const items = p2.unpaidDates(hr, emp, P.from, P.to); if (!items.length) return { days: 0, wd: 0, amount: 0, items };
    const wd = p2.workdays(hr, emp, P.from, P.to).length;
    const amount = wd ? R(baseOf(hr, emp) * items.length / wd) : 0;
    return { days: items.length, wd, amount, items, reqs: [...new Set(items.map(i => i.req))] };
  }
  const unpaidKeys = (hr, period) => hr.people.flatMap(p => unpaidOf(hr, p.id, period).items.map(i => `${i.req}:${i.date}`));
  const pphRate = (gross) => gross <= 5.4e6 ? 0 : gross <= 6.2e6 ? 0.005 : gross <= 7.5e6 ? 0.015 : gross <= 9e6 ? 0.025 : 0.035;

  /* ---------- aktivitas therapist per periode ---------- */
  function thrIdx(hr, emp) { const pl = H.placementOn(hr, emp, '2026-10-31') || H.placementOn(hr, emp); if (!pl || pl.position !== 'POS-THR') return -1; return hr.placements.filter(p => p.location === pl.location && p.position === 'POS-THR' && !p.to).map(p => p.emp).indexOf(emp); }
  /* baris komisi: Oktober = ringkasan bulan (fixture), November = baris POS F5 Minggu 46 */
  function commissionLines(hr, period) {
    const f7 = ensure(hr), rule = ruleAt(f7, 'RUL-KOM', period);
    if (String(period) === '2610') return [];
    const p5 = P5(); if (!p5) return [];
    return p5.lines(hr).map(l => {
      const eligible = l.status === 'Selesai' && l.pay !== 'Refund';
      return { id: `KOM-${l.line}`, line: l.line, tx: l.tx, emp: l.emp, outlet: l.outlet, home: l.home, date: l.date, dur: l.dur, svc: l.svc, four: !!l.alloc, rule: `RUL-KOM v${rule.v}`, rate: rule.value, amount: eligible ? R(l.dur / 60 * rule.value) : 0, status: l.status === 'Batal' ? 'Batal · tidak berkomisi' : l.pay === 'Refund' ? `Refund ${l.refund} · dibalik` : l.corrected ? `Dikoreksi ${l.corrected}` : 'Memenuhi syarat', refund: l.refund || null, corrected: l.corrected || null };
    });
  }
  function activity(hr, emp, period) {
    const pl = H.placementOn(hr, emp, PERIODS[period].to) || H.placementOn(hr, emp);
    if (!pl || pl.position !== 'POS-THR') return { hours: 0, comm: 0, ot: 0, src: null };
    const f7 = ensure(hr), rule = ruleAt(f7, 'RUL-KOM', period);
    if (String(period) === '2610') { const i = Math.max(0, thrIdx(hr, emp)), u = OUT_U[pl.location] + ((i % 5) - 2) * 0.03; const hours = Math.round(u * 208); return { hours, comm: R(hours * rule.value), ot: pl.location === 'OUT-UBD' && i % 5 === 0 ? 4 : 0, src: `Ringkasan POS Oktober (ditutup) · ${hours} jam`, lines: null }; }
    const ls = commissionLines(hr, period).filter(c => c.emp === emp);
    const otH = (P5()?.lines(hr) || []).filter(l => l.emp === emp && l.ot && l.status === 'Selesai').reduce((s, l) => s + l.dur / 60, 0);
    return { hours: ls.filter(c => c.amount > 0).reduce((s, c) => s + c.dur / 60, 0), comm: ls.reduce((s, c) => s + c.amount, 0), ot: otH, src: `POS F5 Minggu 46 (provisional) · ${ls.length} baris`, lines: ls.length };
  }
  /* kalibrasi gaji pokok dari THP Oktober */
  const baseCache = new Map();
  function baseOf(hr, emp) {
    const p = hr.people.find(x => x.id === emp); if (!p) return 0;
    const key = `${emp}:${p.thp}`; if (baseCache.has(key)) return baseCache.get(key);
    const allow = ['manager', 'supervisor'].includes(p.level) ? 1200000 : 700000;
    const f7 = ensure(hr), act = activity(hr, emp, '2610');
    let base = p.thp * 0.8;
    for (let k = 0; k < 8; k++) { const ot = act.ot * base / 173 * 1.5, gross = base + allow + act.comm + ot, ded = base * 0.03 + Math.min(base + allow, 12e6) * 0.01, pph = gross * pphRate(gross); base = p.thp - allow - act.comm - ot + ded + pph; }
    base = Math.round(base / 1000) * 1000; baseCache.set(key, base); return base;
  }

  /* ---------- perhitungan slip ---------- */
  function slip(hr, emp, period) {
    period = String(period); const f7 = ensure(hr), P = PERIODS[period]; const p = hr.people.find(x => x.id === emp); if (!p) return null;
    const pl = H.placementOn(hr, emp, P.to) || (H.placementOn(hr, emp, P.from)); if (!pl) { const up = H.upcomingOf(hr, emp, P.to); return up ? { emp, period, excluded: `Mulai ${up.from} (di luar periode)` } : null; }
    const start = pl.from > P.from && !hr.placements.some(x => x.emp === emp && x.from < pl.from) ? pl.from : P.from;
    const days = (new Date(P.to) - new Date(start)) / 864e5 + 1, pro = Math.min(1, days / P.days);
    const allowV = ruleAt(f7, 'RUL-TUNJ', period).value, allow = R((['manager', 'supervisor'].includes(p.level) ? allowV + 500000 : allowV) * pro);
    const base = R(baseOf(hr, emp) * pro), act = activity(hr, emp, period), otMult = ruleAt(f7, 'RUL-LBR', period).value;
    const ot = R(act.ot * baseOf(hr, emp) / 173 * otMult);
    const rmb = f7.reimburse.filter(r => r.emp === emp && r.status === 'Disetujui' && r.period === period && !r.settledOther).reduce((s, r) => s + r.amount, 0);
    const adjIn = adjustments(hr).filter(a => a.emp === emp && a.toPeriod === period).reduce((s, a) => s + a.amount, 0);
    const unp = unpaidOf(hr, emp, period);
    const earnings = [['Gaji pokok', base, 'RUL-GAPOK', pro < 1 ? `prorata ${days}/${P.days} hari` : 'kontrak F2'], ['Tunjangan', allow, 'RUL-TUNJ', ''], ['Komisi', act.comm, 'RUL-KOM', act.src || ''], ['Lembur', ot, 'RUL-LBR', act.ot ? `${Math.round(act.ot * 10) / 10} jam disetujui` : ''], ['Reimburse', rmb, 'RUL-RMB', rmb ? f7.reimburse.filter(r => r.emp === emp && r.period === period && r.status === 'Disetujui' && !r.settledOther).map(r => r.id).join(', ') : ''], ['Penyesuaian periode lalu', adjIn, 'ADJ', adjIn ? adjustments(hr).filter(a => a.emp === emp && a.toPeriod === period).map(a => a.id).join(', ') : ''], ['Potongan cuti tidak dibayar', -unp.amount, 'RUL-UNP', unp.days ? `${unp.days} hari ÷ ${unp.wd} hari kerja × gaji pokok ${baseOf(hr, emp)} · ${unp.reqs.join(', ')}` : '']].filter(e => e[1] !== 0 || ['Gaji pokok', 'Tunjangan'].includes(e[0]));
    const gross = earnings.reduce((s, e) => s + e[1], 0);
    const bpjsK = R(base * 0.03 + Math.min(base + allow, 12e6) * 0.01), pph = R(gross * pphRate(gross));
    const inst = f7.advances.flatMap(a => a.schedule.filter(s => s.period === period && a.emp === emp && a.status === 'Dicairkan').map(s => [s.id, s.amount]));
    const ded = [['BPJS karyawan (Kes 1%, JHT 2%, JP 1%)', bpjsK, 'RUL-BPJS', ''], ['PPh 21 (TER simulasi)', pph, 'RUL-PPH', `${(pphRate(gross) * 100).toFixed(1)}% × bruto`], ...inst.map(([id, a]) => [`Cicilan kasbon ${id}`, a, 'RUL-KSB', id])].filter(d => d[1] !== 0 || d[2] === 'RUL-BPJS');
    const dedT = ded.reduce((s, d) => s + d[1], 0);
    let thp = gross - dedT, round = 0;
    if (period === '2610' && pro === 1) { round = p.thp - thp; if (Math.abs(round) <= 2000 && round !== 0) { earnings.push(['Pembulatan', round, 'RUL-GAPOK', 'kalibrasi THP roster']); thp += round; } else round = 0; }
    const employer = R(base * (0.04 + 0.0024 + 0.003 + 0.037 + 0.02));
    return { emp, period, name: p.name, loc: pl.location, pos: pl.position, division: pl.division, entity: pl.entity, earnings, ded, gross: gross + round, dedT, thp, employer, cost: gross + round + employer, pro, unpaid: unp.days ? { days: unp.days, wd: unp.wd, amount: unp.amount, reqs: unp.reqs } : null, versions: Object.fromEntries(f7.rules.map(r => [r.id, ruleAt(f7, r.id, period).v])) };
  }
  /* ---------- batch ---------- */
  const batchId = (period) => `PAY-${period}-01`;
  function batchOf(hr, period) { return ensure(hr).batches.find(b => b.period === String(period)); }
  function batchLines(hr, period) { const b = batchOf(hr, period); if (b && b.snapshot) return b.snapshot.lines; return hr.people.map(p => slip(hr, p.id, period)).filter(s => s && !s.excluded); }
  function excluded(hr, period) { return hr.people.map(p => slip(hr, p.id, period)).filter(s => s && s.excluded); }
  function totals(lines) { const t = { n: lines.length, gross: 0, ded: 0, thp: 0, employer: 0, cost: 0, comm: 0, base: 0, allow: 0, ot: 0, bpjs: 0, pph: 0, ksb: 0, rmb: 0, adj: 0, unp: 0 }; for (const l of lines) { t.gross += l.gross; t.ded += l.dedT; t.thp += l.thp; t.employer += l.employer; t.cost += l.cost; for (const [n, v, r] of l.earnings) { if (r === 'RUL-KOM') t.comm += v; if (r === 'RUL-GAPOK' && n === 'Gaji pokok') t.base += v; if (r === 'RUL-TUNJ') t.allow += v; if (r === 'RUL-LBR') t.ot += v; if (r === 'RUL-RMB') t.rmb += v; if (r === 'ADJ') t.adj += v; if (r === 'RUL-UNP') t.unp += v; } for (const [, v, r] of l.ded) { if (r === 'RUL-BPJS') t.bpjs += v; if (r === 'RUL-PPH') t.pph += v; if (r === 'RUL-KSB') t.ksb += v; } } return t; }
  function anomalies(hr, period) {
    const ls = batchLines(hr, period), out = [];
    for (const l of ls) { const p = hr.people.find(x => x.id === l.emp); if (String(period) !== '2610' && p && Math.abs(l.thp - p.thp) / p.thp > 0.2) out.push({ emp: l.emp, kind: 'THP berubah > 20% vs Oktober', detail: `${H.locName(l.loc)} · ${Math.round((l.thp - p.thp) / p.thp * 100)}%` }); if (l.pro < 1) out.push({ emp: l.emp, kind: 'Prorata karyawan baru', detail: `${Math.round(l.pro * 100)}% periode` }); }
    const refunds = commissionLines(hr, period).filter(c => c.refund); for (const c of refunds) out.push({ emp: c.emp, kind: 'Komisi dibalik karena refund', detail: `${c.line} · ${c.refund}` });
    return out;
  }
  const sources = (hr, period) => String(period) === '2610' ? [['POS Oktober', 'Lengkap', 'ready'], ['Presensi & lembur F2', 'Disetujui', 'ready'], ['Kontrak & penempatan F2', 'Lengkap', 'ready'], ['Kasbon/Reimburse', 'Lengkap', 'ready']] : [['POS November', 'Sebagian · 7–13 Nov (provisional)', 'sandbox'], ['Presensi & lembur F2', 'Sampai 13 Nov', 'sandbox'], ['Kontrak & penempatan F2', 'Lengkap', 'ready'], ['Kasbon/Reimburse', `${ensure(hr).reimburse.filter(r => r.status === 'Diajukan').length} menunggu keputusan`, ensure(hr).reimburse.some(r => r.status === 'Diajukan') ? 'sandbox' : 'ready']];
  /* koreksi terlambat: refund/koreksi POS setelah kunci → adjustment ke periode berikut, merujuk baris asal */
  function adjustments(hr) {
    const f7 = ensure(hr), out = [], p5 = P5();
    /* NP-HRD-F2-001 · unpaid leave disetujui setelah batch dikunci → penyesuaian ke periode berikut; snapshot lama tidak diubah.
       Kunci anti-ganda: Request ID + tanggal yang sudah masuk snapshot (snapshot.unpaid). */
    for (const b of f7.batches.filter(x => x.snapshot)) {
      const done = new Set(b.snapshot.unpaid || []);
      for (const p of hr.people) {
        const u = unpaidOf(hr, p.id, b.period), fresh = u.items.filter(i => !done.has(`${i.req}:${i.date}`));
        if (!fresh.length || !u.wd) continue;
        for (const req of [...new Set(fresh.map(i => i.req))]) {
          const n = fresh.filter(i => i.req === req).length;
          out.push({ id: `ADJ-UNP-${req}-${b.period}`, emp: p.id, fromPeriod: b.period, toPeriod: nextPeriod(b.period), amount: -R(baseOf(hr, p.id) * n / u.wd), ref: req, tx: null, reason: `Cuti tidak dibayar ${n} hari disetujui setelah ${b.id} dikunci`, rule: `RUL-UNP v${ruleAt(f7, 'RUL-UNP', b.period).v}` });
        }
      }
    }
    if (!p5 || !hr.f5) return out;
    for (const b of f7.batches.filter(x => x.snapshot && x.period === '2611')) {
      const rate = ruleAt(f7, 'RUL-KOM', b.period).value;
      for (const r of hr.f5.refunds.filter(x => !(b.snapshot.refunds || []).includes(x.id))) { const l = p5.lines(hr).find(x => x.line === r.line); if (l) out.push({ id: `ADJ-${r.id}`, emp: l.emp, fromPeriod: b.period, toPeriod: '2612', amount: -R(l.dur / 60 * rate), ref: l.line, tx: l.tx, reason: `Refund ${r.id} setelah ${b.id} dikunci`, rule: `RUL-KOM v${ruleAt(f7, 'RUL-KOM', b.period).v}` }); }
    }
    return out;
  }
  /* ---------- kasbon & reimburse ---------- */
  function seedAdv() { return [{ id: 'KSB-2611-001', emp: 'EMP-0003', amount: 1500000, reason: 'Biaya sekolah anak', status: 'Dicairkan', approvedBy: 'Manager HRD', disbursed: '2026-11-02', schedule: [['2611', 500000], ['2612', 500000], ['2701', 500000]].map(([p, a], k) => ({ id: `KSB-2611-001-C${k + 1}`, period: p, amount: a })), demo: true }]; }
  function seedRmb() { return [{ id: 'RMB-2611-001', emp: 'EMP-0005', amount: 250000, kind: 'Transport pelatihan Hot Stone', period: '2611', status: 'Disetujui', settledOther: false, proof: 'struk-transport.pdf', demo: true }, { id: 'RMB-2611-002', emp: 'EMP-0026', amount: 180000, kind: 'Bahan praktik', period: '2611', status: 'Disetujui', settledOther: 'Kas kecil outlet KK-UBD-1107', proof: 'nota-bahan.jpg', demo: true }, { id: 'RMB-2611-003', emp: 'EMP-0031', amount: 120000, kind: 'Parkir kunjungan klien', period: '2611', status: 'Diajukan', settledOther: false, proof: 'parkir.jpg', demo: true }]; }
  function ledger(hr, emp) { const f7 = ensure(hr); const rows = []; for (const a of f7.advances.filter(x => !emp || x.emp === emp)) { if (a.status === 'Dicairkan') rows.push({ ref: a.id, emp: a.emp, date: a.disbursed, kind: 'Pencairan kasbon', debit: a.amount, credit: 0 }); for (const s of a.schedule) { const b = batchOf(hr, s.period); const used = b && b.snapshot && b.snapshot.lines.some(l => l.emp === a.emp && l.ded.some(d => d[3] === s.id)); if (used) rows.push({ ref: s.id, emp: a.emp, date: b.snapshot.at.slice(0, 10), kind: `Cicilan via ${b.id}`, debit: 0, credit: s.amount }); } } let bal = 0; return rows.map(r => ({ ...r, balance: (bal += r.debit - r.credit) })); }

  /* ---------- anggaran & people budgeting ---------- */
  const SEASON = [0.85, 0.8, 0.9, 0.95, 1, 1.1, 1.2, 1.25, 1.05, 1, 0.95, 1.15];
  const REV_OCT = { 'OUT-UBD': 850e6, 'OUT-SHT': 480e6, 'OUT-TRL': 650e6, 'OUT-BSM': 570e6 };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function costMonth(hr, m, scope) {
    /* biaya Oktober dari batch; bulan lain mengikuti komisi musiman (komisi ~ revenue), gaji tetap */
    const ls = batchLines(hr, '2610').filter(l => !scope || scope === 'all' || l.loc === scope || l.division === scope);
    const t = totals(ls), fixed = t.cost - t.comm - t.ot, varc = t.comm + t.ot;
    return fixed + varc * SEASON[m] / SEASON[9];
  }
  function budgetYear(hr, scope = 'all', year = 2026) {
    const f7 = ensure(hr), ratio = f7.budget.ratio;
    const outs = scope === 'all' ? Object.keys(REV_OCT) : REV_OCT[scope] ? [scope] : [];
    const yf = year === 2025 ? 0.92 : 1;
    const revPlan = (m) => outs.reduce((s, o) => s + REV_OCT[o] / SEASON[9] * SEASON[m], 0) * (year === 2025 ? 0.88 : 1);
    const revAct = (m) => m <= 9 || year === 2025 ? revPlan(m) * (1 + (((m * 7) % 5) - 2) * 0.02) : null;
    const share = scope === 'all' ? 1 : REV_OCT[scope] ? REV_OCT[scope] / Object.values(REV_OCT).reduce((a, b) => a + b, 0) : 0;
    const office = (m) => { const ls = batchLines(hr, '2610').filter(l => l.loc === H.HQ.id); return totals(ls).cost * share; };
    const direct = (m) => { const ls = batchLines(hr, '2610').filter(l => outs.includes(l.loc)); const t = totals(ls); return (t.cost - t.comm - t.ot + (t.comm + t.ot) * SEASON[m] / SEASON[9]) * yf; };
    const nov = batchOf(hr, '2611');
    const extra = (m) => f7.scenarios.filter(s => s.status === 'Disetujui' && (scope === 'all' || s.outlet === scope)).reduce((s, sc) => s + (sc.monthly[m] || 0), 0);
    return MONTHS.map((name, m) => {
      const plan = revPlan(m), act = revAct(m), cost = direct(m) + office(m) * yf;
      const closed = year === 2025 || m <= 9, prov = year === 2026 && m === 10;
      return { m, name, revPlan: plan, rev: closed ? act : prov ? plan * 0.97 : null, revForecast: closed ? act : plan, budget: plan * ratio, cost: closed ? cost : null, costProv: prov ? cost + extra(m) : null, forecast: closed ? cost : cost + extra(m), office: office(m) * yf, status: closed ? 'Aktual (ditutup)' : prov ? `Provisional · data sampai ${TODAY}` : 'Forecast' };
    });
  }
  function ratios(rows, hc) { const sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0); const rev = sum('revForecast'), cost = sum('forecast'); return { rev, cost, ratio: rev ? cost / rev : null, budget: sum('budget'), room: sum('budget') - cost, perEmp: hc ? cost / hc / rows.length : null, revPerEmp: hc ? rev / hc / rows.length : null }; }

  function seed(hr) {
    return { seeded: true, rules: JSON.parse(JSON.stringify(RULES0)), batches: [{ id: batchId('2610'), period: '2610', version: 3, status: 'Dikunci', reviewer: 'Manager HRD', approvedAt: '2026-10-29 15:00', snapshot: null, payments: {}, handoff: { id: 'JRN-PAY-2610-01', status: 'Diterima Finance', sent: '2026-10-30 09:00', ack: '2026-10-30 14:10', attempts: 1, variance: 0 }, history: [['2026-10-25 10:00', 'Draf dibuat'], ['2026-10-27 16:00', 'Regenerasi v2: lembur disetujui'], ['2026-10-28 11:00', 'Regenerasi v3: kasbon'], ['2026-10-29 15:00', 'Disetujui & dikunci Manager HRD']], demo: true }], advances: seedAdv(), reimburse: seedRmb(), budget: { id: 'BUD-2026-v1', ratio: 0.25, upper: 0.30, by: 'Manager HRD', at: '2026-01-10' }, scenarios: [], seq: { sim: 0, ksb: 1, rmb: 3, pay: 0 } };
  }
  /* ---------- NP-HAWK-HRD-F7-002 · F7-NV02 Master Komponen (DEMO MODE) ----------
     Lapisan tampilan di atas RULES0. Mesin slip, ruleAt() dan versi aturan existing TIDAK diubah:
     RUL-TUNJ dan RUL-BPJS tetap dihitung slip (dipecah hanya di daftar), RUL-RMB hanya disembunyikan (bukan dihapus/dinonaktifkan).
     Status Active/Inactive dan komponen tambahan adalah state demo (localStorage) dan tidak dibaca oleh slip(). */
  const FLEX = 'Nominal Fleksibel';
  const THR_PROPOSAL = 'Usulan simulasi: masa kerja 1 s/d < 12 bulan = masa kerja (bulan) ÷ 12 × Gaji Pokok · ≥ 12 bulan = 1 × Gaji Pokok. Dasar: Gaji Pokok saja.';
  const NV02_HIDDEN = ['RUL-TUNJ', 'RUL-BPJS', 'RUL-RMB'];
  const NV02_LOCKED = ['RUL-GAPOK', 'RUL-BPJSTK-D', 'RUL-BPJSKS-D', 'RUL-PPH'];
  const COA_TBD = 'TO VERIFY Finance';
  /* [id, nama tampilan, jenis, basis: rule|flex|thr|verify, rule existing yang dirujuk, catatan] */
  const NV02 = [
    ['RUL-GAPOK', 'Gaji Pokok', 'Pendapatan', 'rule'],
    ['RUL-JAB-D', 'Tunjangan Jabatan', 'Pendapatan', 'verify', null, 'Aturan existing belum ditemukan. Uplift Rp500.000 Supervisor/Manager ada di dalam RUL-TUNJ; perlu konfirmasi PIC.'],
    ['RUL-TRP-D', 'Tunjangan Transport', 'Pendapatan', 'flex', 'RUL-TUNJ', 'Pecahan tampilan RUL-TUNJ; slip simulasi tetap memakai RUL-TUNJ gabungan.'],
    ['RUL-MKN-D', 'Tunjangan Makan', 'Pendapatan', 'flex', 'RUL-TUNJ', 'Pecahan tampilan RUL-TUNJ; slip simulasi tetap memakai RUL-TUNJ gabungan.'],
    ['RUL-KOM', 'Komisi Therapist', 'Pendapatan', 'flex'],
    ['RUL-INC-D', 'Incentive', 'Pendapatan', 'flex', null, 'Sumber data perlu konfirmasi PIC terkait.'],
    ['RUL-COM-D', 'Commission', 'Pendapatan', 'flex', null, 'Terpisah dari Komisi Therapist; tidak menghitung transaksi yang sama. Sumber data perlu konfirmasi.'],
    ['RUL-BON-D', 'Bonus Kerja', 'Pendapatan', 'flex', null, 'Sumber data perlu konfirmasi PIC terkait.'],
    ['RUL-LBR', 'Lembur', 'Pendapatan', 'flex'],
    ['RUL-THR', 'THR', 'Pendapatan', 'thr'],
    ['RUL-BPJSTK-D', 'BPJS Ketenagakerjaan', 'Potongan', 'flex', 'RUL-BPJS', 'Pecahan tampilan RUL-BPJS; iuran perusahaan tidak memotong take-home pay.'],
    ['RUL-BPJSKS-D', 'BPJS Kesehatan', 'Potongan', 'flex', 'RUL-BPJS', 'Pecahan tampilan RUL-BPJS; iuran perusahaan tidak memotong take-home pay.'],
    ['RUL-PPH', 'PPh 21', 'Potongan', 'flex'],
    ['RUL-KSB', 'Cicilan Kasbon', 'Potongan', 'flex'],
    ['RUL-KOP-D', 'Cicilan Koperasi', 'Potongan', 'flex', null, 'Integrasi koperasi aktual belum ada.'],
    ['RUL-DND-D', 'Denda Meeting', 'Potongan', 'flex', null, 'Tidak dipotong pada payroll sebelum dasar kebijakan, legalitas dan mekanisme disetujui.'],
    ['RUL-UNP', 'Unpaid Leave', 'Potongan', 'rule'],
    ['RUL-PRO', 'Prorata', 'Pengali', 'flex', null, 'Tetap bertipe pengali; fungsi dan rumus existing tidak diubah.']
  ];
  function nv02State(f7) { if (!f7.nv02) f7.nv02 = { status: {}, added: [], seq: 0 }; return f7.nv02; }
  function components(hr) {
    const f7 = ensure(hr), st = nv02State(f7);
    const base = NV02.map(([id, name, kind, basis, ref, note]) => {
      const r = f7.rules.find(x => x.id === id), last = r && r.versions[r.versions.length - 1], src = ref && f7.rules.find(x => x.id === ref);
      const formula = basis === 'thr' ? THR_PROPOSAL : basis === 'verify' ? 'TO VERIFY · aturan existing belum ditemukan' : basis === 'rule' ? last.formula : id === 'RUL-PRO' ? `${FLEX} · tetap pengali` : FLEX;
      return { id, name, kind, basis, formula, existing: last ? last.formula : null, ref: ref || null, note: note || '', demo: !r,
        version: last ? `v${last.v}` : 'v1 (demo)', coa: r ? r.coa : src ? `${COA_TBD} · ref. ${src.coa}` : COA_TBD,
        status: st.status[id] || 'Active', locked: NV02_LOCKED.includes(id), renamed: r && r.name.toLowerCase() !== name.toLowerCase() ? r.name : null };
    });
    return base.concat(st.added.map(a => ({ id: a.id, name: a.name, kind: a.kind, basis: a.formula.trim() === FLEX ? 'flex' : 'custom', formula: a.formula, existing: null, ref: null, note: `Ditambahkan ${a.at} oleh ${a.by} · efektif ${a.from}`, demo: true, added: true, version: 'v1 (demo)', coa: a.coa || COA_TBD, status: st.status[a.id] || a.status, locked: false, renamed: null })));
  }
  function componentSummary(rows) {
    const n = (f) => rows.filter(f).length;
    return { total: rows.length, earn: n(r => r.kind === 'Pendapatan'), ded: n(r => r.kind === 'Potongan'), mult: n(r => r.kind === 'Pengali'), rule: n(r => ['rule', 'thr', 'verify'].includes(r.basis)), flex: n(r => r.basis === 'flex'), custom: n(r => r.basis === 'custom'), active: n(r => r.status === 'Active'), inactive: n(r => r.status === 'Inactive') };
  }
  const normName = (x) => String(x || '').trim().replace(/\s+/g, ' ').toLowerCase();
  function nextComponentId(f7) { const st = nv02State(f7), used = new Set([...f7.rules.map(r => r.id), ...NV02.map(r => r[0]), ...st.added.map(a => a.id)]); let k = st.seq; let id; do { k += 1; id = `RUL-USR-${String(k).padStart(2, '0')}`; } while (used.has(id)); return id; }
  /* THR usulan PIC (DEMO): dasar gaji pokok saja; bukan rumus payroll aktual, belum divalidasi regulasi. */
  const thrDemo = (base, months) => months < 1 ? 0 : months < 12 ? R(months / 12 * base) : R(base);

  /* ---------- NV03 Rekonsiliasi Komisi POS (DEMO · NP F7-NV03) ----------
     Simulasi khusus layar NV03: periode komisi 26 bulan sebelumnya s.d. 25 bulan berjalan (inklusif). Payroll lain tetap bulan kalender.
     Komisi = menit ÷ 60 × tarif grade. Four Hands: durasi penuh per therapist. Refund setelah treatment selesai: komisi tetap.
     Tidak mengubah commissionLines()/slip()/adjustments()/HR5 — slip & batch tetap memakai perhitungan lama sampai ada keputusan (P3).
     Grade & tarif B adalah asumsi demo (P2): grade diturunkan dari Employee ID, BUKAN histori grade aktual. */
  const NV03_RATE_B = 6000;
  const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const pad2 = (n) => String(n).padStart(2, '0');
  function commissionRange(month, year) {
    const m = Math.min(12, Math.max(1, +month || 11)), y = +year || 2026, pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y;
    return { month: m, year: y, key: `${String(y).slice(2)}${pad2(m)}`, from: `${py}-${pad2(pm)}-26`, to: `${y}-${pad2(m)}-25`, label: `${MONTHS_ID[m - 1]} ${y}`, text: `26 ${MONTHS_ID[pm - 1]} ${py} – 25 ${MONTHS_ID[m - 1]} ${y}` };
  }
  const gradeOf = (emp) => (+String(emp).replace(/\D/g, '') % 2 ? 'C' : 'B');
  const gradeRate = (f7, grade, key) => grade === 'B' ? NV03_RATE_B : ruleAt(f7, 'RUL-KOM', key).value;
  /* fixture uji NV03 (sintetis, hanya untuk layar ini; tidak masuk POS F5, slip atau batch) */
  const NV03_FX = [
    ['TRX-FX-251226-01', 'L1', 'OUT-TRL', 'EMP-0061', '2025-12-26', 90, 'Balinese Massage', 'Selesai'],
    ['TRX-FX-260125-01', 'L1', 'OUT-TRL', 'EMP-0062', '2026-01-25', 60, 'Foot Reflexology', 'Selesai'],
    ['TRX-FX-261025-01', 'L1', 'OUT-UBD', 'EMP-0001', '2026-10-25', 60, 'Balinese Massage', 'Selesai'],
    ['TRX-FX-261026-01', 'L1', 'OUT-UBD', 'EMP-0001', '2026-10-26', 60, 'Balinese Massage', 'Selesai'],
    ['TRX-FX-261120-4H', 'L1', 'OUT-BSM', 'EMP-0091', '2026-11-20', 90, 'Four Hands', 'Selesai', { four: true }],
    ['TRX-FX-261120-4H', 'L2', 'OUT-BSM', 'EMP-0092', '2026-11-20', 90, 'Four Hands', 'Selesai', { four: true }],
    ['TRX-FX-261121-01', 'L1', 'OUT-UBD', 'EMP-0002', '2026-11-21', 120, 'Hot Stone', 'Selesai', { refunds: [['RFD-FX-01', 'Penuh'], ['RFD-FX-01', 'Penuh']] }],
    ['TRX-FX-261122-01', 'L1', 'OUT-SHT', 'EMP-0032', '2026-11-22', 60, 'Foot Reflexology', 'Selesai', { refunds: [['RFD-FX-02', 'Sebagian']] }],
    ['TRX-FX-261123-01', 'L1', 'OUT-TRL', 'EMP-0063', '2026-11-23', 60, 'Balinese Massage', 'Batal'],
    ['TRX-FX-261125-01', 'L1', 'OUT-SHT', 'EMP-0031', '2026-11-25', 120, 'Hot Stone', 'Selesai'],
    ['TRX-FX-261126-01', 'L1', 'OUT-SHT', 'EMP-0031', '2026-11-26', 60, 'Balinese Massage', 'Selesai']
  ];
  function nv03State(f7) { if (!f7.nv03) f7.nv03 = { adj: [], seq: 0 }; return f7.nv03; }
  function nv03Lines(hr) {
    const p5 = P5(), out = [];
    if (p5 && hr.f5) for (const l of p5.lines(hr)) out.push({ tx: l.tx, line: l.line, outlet: l.outlet, emp: l.emp, home: l.home, date: l.date, dur: l.dur, svc: l.svc, status: l.status, four: !!l.alloc, refunds: l.refund ? [[l.refund, 'Penuh']] : [], src: 'POS F5' });
    for (const [tx, ln, outlet, emp, date, dur, svc, status, x = {}] of NV03_FX) {
      const pl = H.placementOn(hr, emp, date) || H.placementOn(hr, emp);
      out.push({ tx, line: `${tx}-${ln}`, outlet, emp, home: pl ? pl.location : outlet, date, dur, svc, status, four: !!x.four, refunds: x.refunds || [], src: 'Fixture NV03' });
    }
    return out;
  }
  /* rekap periode: outlet '' = All Outlet (satu baris per Employee ID); outlet X = baris layanan di outlet aktual X + penyesuaian therapist ber-Outlet Induk X */
  function recon(hr, q = {}) {
    const f7 = ensure(hr), P = commissionRange(q.month, q.year), outlet = q.outlet || '', st = nv03State(f7);
    const inRange = nv03Lines(hr).filter(l => l.date >= P.from && l.date <= P.to && (!outlet || l.outlet === outlet));
    const lines = inRange.map(l => {
      const grade = gradeOf(l.emp), rate = gradeRate(f7, grade, P.key), done = l.status === 'Selesai';
      const refundIds = [...new Set(l.refunds.map(r => r[0]))], refundKind = l.refunds.length ? l.refunds[0][1] : '';
      return { ...l, grade, rate, mins: done ? l.dur : 0, amount: done ? R(l.dur / 60 * rate) : 0, refundIds, refund: refundIds.length ? `${refundKind} · ${refundIds.join(', ')}` : '' };
    }).sort((a, b) => a.date.localeCompare(b.date) || a.line.localeCompare(b.line));
    const adj = st.adj.filter(a => a.key === P.key && (!outlet || a.home === outlet));
    const by = {};
    const row = (emp, home) => by[emp] || (by[emp] = { emp, home, grade: gradeOf(emp), rate: gradeRate(f7, gradeOf(emp), P.key), n: 0, mins: 0, refundTx: new Set(), outlets: new Set(), base: 0, plus: 0, minus: 0 });
    for (const l of lines) { const r = row(l.emp, l.home); r.outlets.add(l.outlet); if (l.status !== 'Selesai') continue; r.n++; r.mins += l.mins; r.base += l.amount; if (l.refundIds.length) r.refundTx.add(l.tx); }
    for (const a of adj) { const pl = H.placementOn(hr, a.emp); const r = row(a.emp, a.home || (pl && pl.location)); if (a.type === 'Penambahan') r.plus += a.amount; else r.minus += a.amount; }
    const rows = Object.values(by).map(r => ({ ...r, hours: r.mins / 60, refunds: r.refundTx.size, refundTx: [...r.refundTx], outlets: [...r.outlets], adj: r.plus - r.minus, total: r.base + r.plus - r.minus, help: [...r.outlets].some(o => o !== r.home) }));
    const done = lines.filter(l => l.status === 'Selesai');
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    const cards = {
      total: sum('total'), base: sum('base'), therapists: rows.length, treatments: sum('n'), mins: sum('mins'),
      fourTx: new Set(done.filter(l => l.four).map(l => l.tx)).size,
      refundTx: new Set(done.filter(l => l.refundIds.length).map(l => l.tx)).size,
      adjPlus: sum('plus'), adjMinus: sum('minus'), adj: sum('adj')
    };
    const b = batchOf(hr, P.key);
    return { period: P, outlet, lines, rows, adj, cards, available: lines.length > 0 || adj.length > 0, lock: b && b.status === 'Dikunci' ? b : null };
  }

  /* ---------- NV04 Proses Payroll per Legal Entity (DEMO · NP F7-NV04 v1.1, keputusan Owner 2026-12-03) ----------
     v1.1: dasar batch = Legal Entity (badan hukum pemberi kerja) SIMULASI di lapisan demo f7.nv04.le, bukan Master Data.
     Nama badan hukum = placeholder. Pemetaan pemberi kerja per Employee ID eksplisit (f7.nv04.emp), tidak diturunkan dari outlet saat ini.
     Batch v1.0 per Business Unit (tanpa field le) dipertahankan sebagai histori read-only.
     ---------- v1.0 (catatan asli) ----------
     Lapisan demo TERPISAH (state f7.nv04): batch per Business Unit ID × periode 26–25. Batch lama PAY-YYMM-01 (kalender),
     slip(), NV05 Slip, NV07 Laporan dan NV08 Handoff TIDAK diubah dan tidak membaca lapisan ini.
     Rumus komponen memakai aturan existing (RUL-GAPOK kalibrasi, RUL-TUNJ, RUL-LBR, RUL-BPJS, RUL-PPH, RUL-UNP, RUL-PRO) dengan rentang 26–25;
     komisi dari simulasi NV03 (recon). Master BU & siklus kerja (baru/resign) = simulasi demo, master F2 tidak diubah. */
  /* T1-d (NP-HAWK-HRD-F1-NV02-001): nama BU dari satu sumber H.BU; urutan & ID batch F7 tetap. LE overlay & employer map TIDAK diubah. */
  const NV04_BU0 = ['ENT-SPA', 'ENT-ACD', 'ENT-CARE', 'ENT-JFR', 'ENT-PRD', 'ENT-HQ'].map(id => [id, H.buName ? H.buName(id) : id]);
  /* siklus kerja simulasi (P-RES/P-PRO TO VERIFY): tidak mengubah master karyawan */
  const NV04_LIFE = { 'EMP-0016': { resign: '2026-11-13' }, 'EMP-0026': { resign: '2026-10-20' }, 'EMP-0130': { join: '2026-11-03' } };
  const NV04_FLEX = ['RUL-TRP-D', 'RUL-MKN-D', 'RUL-INC-D', 'RUL-COM-D', 'RUL-BON-D', 'RUL-KSB', 'RUL-KOP-D', 'RUL-DND-D'];
  const NV04_STATUS = ['Belum Dibuat', 'Draft', 'Sumber Ditarik', 'Validated', 'Reviewed', 'Approved', 'Locked'];
  /* Legal Entity simulasi (placeholder; nama resmi = pending decision #1). payroll: 'ok' terverifikasi berkewajiban/ada karyawan,
     'none' terverifikasi tanpa kewajiban payroll (demo), 'verify' pemetaan belum terverifikasi → Perlu Verifikasi, tidak bisa generate. */
  const NV04_LE0 = [
    { id: 'LE-UBD', code: 'UBD', name: 'Jaens Spa Ubud', legal: 'Badan Hukum Ubud', bu: 'ENT-SPA', outlet: 'OUT-UBD', payroll: 'ok' },
    { id: 'LE-SHT', code: 'SHT', name: 'Jaens Spa Shanti', legal: 'Badan Hukum Shanti', bu: 'ENT-SPA', outlet: 'OUT-SHT', payroll: 'ok' },
    { id: 'LE-TRL', code: 'TRL', name: 'Jaens Spa Triloka', legal: 'Badan Hukum Triloka', bu: 'ENT-SPA', outlet: 'OUT-TRL', payroll: 'ok' },
    { id: 'LE-BSM', code: 'BSM', name: 'Jaens Spa Bisma', legal: 'Badan Hukum Bisma', bu: 'ENT-SPA', outlet: 'OUT-BSM', payroll: 'ok' },
    { id: 'LE-ACD', code: 'ACD', name: 'Legal Entity Jaens Academy', legal: 'Badan Hukum Jaens Academy', bu: 'ENT-ACD', payroll: 'none' },
    { id: 'LE-CARE', code: 'CARE', name: 'Legal Entity Care Estate', legal: 'Badan Hukum Care Estate', bu: 'ENT-CARE', payroll: 'verify' },
    { id: 'LE-JFR', code: 'JFR', name: 'Legal Entity J Fresh', legal: 'Badan Hukum J Fresh', bu: 'ENT-JFR', payroll: 'verify' },
    { id: 'LE-PRD', code: 'PRD', name: 'Legal Entity Jaens Production', legal: 'Badan Hukum Jaens Production', bu: 'ENT-PRD', payroll: 'verify' },
    { id: 'LE-HQ', code: 'HQ', name: 'Legal Entity Corporate', legal: 'Badan Hukum Corporate', bu: 'ENT-HQ', outlet: 'LOC-HQ', payroll: 'ok' }
  ];
  const NV04_OPS = { 'ENT-ACD': 'Belum Beroperasi' };
  const dayDiff = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5) + 1;
  function nv04State(hr) {
    const f7 = ensure(hr);
    if (!f7.nv04) f7.nv04 = { bu: NV04_BU0.map(([id, name]) => ({ id, name, status: 'Aktif', master: H.ENTITIES.some(e => e.id === id) })), life: {}, batches: [], seq: 0 };
    for (const e of H.ENTITIES) if (!f7.nv04.bu.some(b => b.id === e.id)) f7.nv04.bu.push({ id: e.id, name: e.name, status: 'Aktif', master: true });
    const st = f7.nv04;
    if (H.buName) for (const b of st.bu) b.name = H.buName(b.id); /* label tampilan dari master; ID tetap */
    for (const b of st.bu) if (NV04_OPS[b.id] && !b.ops) b.ops = NV04_OPS[b.id];
    if (!st.le) st.le = NV04_LE0.map(x => ({ ...x, status: 'Aktif', sim: true }));
    /* pemetaan pemberi kerja sintetis, dibuat SEKALI: badan hukum = lokasi kontrak awal (penempatan pertama). Pindah outlet sesudahnya tidak mengubah pemberi kerja. */
    if (!st.emp) { st.emp = {}; for (const p of hr.people) { if (!p.demo) continue; const pl = hr.placements.filter(x => x.emp === p.id).sort((a, b) => a.from.localeCompare(b.from))[0]; const le = pl && st.le.find(l => l.outlet === pl.location); if (le) st.emp[p.id] = [{ le: le.id, from: p.joined || pl.from, to: null }]; } }
    return st;
  }
  const payrollRange = (m, y) => { const P = commissionRange(m, y); return { ...P, days: dayDiff(P.from, P.to) }; };
  const lifeOf = (hr, emp) => ({ ...(NV04_LIFE[emp] || {}), ...(nv04State(hr).life[emp] || {}) });
  function placementIn(hr, emp, from, to) { const ps = hr.placements.filter(x => x.emp === emp && x.from <= to && (!x.to || x.to >= from)).sort((a, b) => a.from.localeCompare(b.from)); return ps[ps.length - 1] || null; }
  /* karyawan yang berhak masuk batch: penempatan BU pada periode, join ≤ akhir periode, resign ≥ awal periode (resign di periode berjalan tetap masuk) */
  const inPeriod = (hr, p, P) => { const L = lifeOf(hr, p.id), join = L.join || p.joined; return join <= P.to && (!L.resign || L.resign >= P.from); };
  /* riwayat pemberi kerja karyawan yang beririsan dengan periode */
  const employersIn = (hr, emp, P) => (nv04State(hr).emp[emp] || []).filter(r => r.from <= P.to && (!r.to || r.to >= P.from));
  /* pemberi kerja pada akhir periode (atau record terakhir yang beririsan) */
  function employerOf(hr, emp, P) { const rs = employersIn(hr, emp, P).sort((a, b) => a.from.localeCompare(b.from)); return rs.length ? rs[rs.length - 1].le : null; }
  /* karyawan yang berhak masuk batch Legal Entity: pemberi kerja = LE pada periode, join ≤ akhir periode, resign ≥ awal periode */
  function nv04Eligible(hr, le, P) { return hr.people.filter(p => employerOf(hr, p.id, P) === le && inPeriod(hr, p, P)).map(p => p.id); }
  /* karyawan berhak payroll pada periode tetapi belum punya pemetaan Legal Entity (tidak disembunyikan diam-diam) */
  function nv04Unmapped(hr, P) { return hr.people.filter(p => p.status !== 'Dihapus' && inPeriod(hr, p, P) && !employerOf(hr, p.id, P)).map(p => p.id); }
  const nv04BatchId = (le, key) => `PAY-${le.replace(/^LE-/, '')}-${key}-01`;
  function nv04Batch(hr, le, m, y) { const P = payrollRange(m, y); return nv04State(hr).batches.find(b => b.le === le && b.key === P.key) || null; }
  const leOf = (hr, id) => nv04State(hr).le.find(l => l.id === id) || null;
  const reconCache = new WeakMap();
  function reconFor(hr, b) { let c = reconCache.get(b); if (!c || c.ver !== JSON.stringify(ensure(hr).nv03 || {}) + (hr.f5?.ver || 0)) { c = { ver: JSON.stringify(ensure(hr).nv03 || {}) + (hr.f5?.ver || 0), r: recon(hr, { month: b.month, year: b.year }) }; reconCache.set(b, c); } return c.r; }
  function nv04Line(hr, b, emp) {
    const f7 = ensure(hr), P = payrollRange(b.month, b.year), p = hr.people.find(x => x.id === emp); if (!p) return null;
    const L = lifeOf(hr, emp), pl = placementIn(hr, emp, P.from, P.to) || H.placementOn(hr, emp);
    const start = [P.from, L.join || p.joined].sort().pop(), end = L.resign && L.resign < P.to ? L.resign : P.to;
    const active = Math.max(0, dayDiff(start, end)), pro = Math.min(1, active / P.days);
    const baseFull = baseOf(hr, emp), base = R(baseFull * pro), allowV = ruleAt(f7, 'RUL-TUNJ', P.key).value, lead = ['manager', 'supervisor'].includes(p.level);
    const allow = R(allowV * pro), trp = R(allowV / 2 * pro), mkn = allow - trp, jab = lead ? R(500000 * pro) : 0;
    const thr = pl && pl.position === 'POS-THR', rc = thr ? reconFor(hr, b) : null, row = rc && rc.rows.find(r => r.emp === emp);
    const commState = !thr ? 'na' : !rc.available ? 'unavailable' : row ? 'ok' : 'none';
    const p2 = P2(), otQ = (hr.queue || []).filter(q => q.emp === emp && q.type === 'Lembur' && q.status === 'Disetujui' && q.payload && q.payload.date >= P.from && q.payload.date <= P.to);
    const otH = otQ.reduce((s, q) => s + (q.payload.minutes || 0) / 60, 0), ot = R(otH * baseFull / 173 * ruleAt(f7, 'RUL-LBR', P.key).value);
    const ksb = f7.advances.filter(a => a.emp === emp && a.status === 'Dicairkan').flatMap(a => a.schedule.filter(s => s.period === P.key)).reduce((s, x) => s + x.amount, 0);
    const inp = (b.inputs && b.inputs[emp]) || {}, val = (id, def) => Object.prototype.hasOwnProperty.call(inp, id) ? inp[id] : def;
    const earn = [
      { id: 'RUL-GAPOK', name: 'Gaji Pokok', amount: base, src: pro < 1 ? `RUL-GAPOK × prorata ${active}/${P.days} hari` : 'RUL-GAPOK (kalibrasi kontrak demo)' },
      { id: 'RUL-JAB-D', name: 'Tunjangan Jabatan', amount: jab, src: lead ? 'Uplift Supervisor/Manager di RUL-TUNJ · TO VERIFY' : 'Tidak ada aturan · TO VERIFY' },
      { id: 'RUL-TRP-D', name: 'Tunjangan Transport', amount: val('RUL-TRP-D', trp), flex: true, def: trp, src: 'Default ½ RUL-TUNJ × prorata' },
      { id: 'RUL-MKN-D', name: 'Tunjangan Makan', amount: val('RUL-MKN-D', mkn), flex: true, def: mkn, src: 'Default ½ RUL-TUNJ × prorata' },
      { id: 'RUL-KOM', name: 'Komisi Therapist', amount: row ? row.total : 0, src: commState === 'na' ? 'Bukan therapist' : commState === 'ok' ? `Rekonsiliasi Komisi POS NV03 · ${P.text}` : 'Data Unavailable (NV03)', unavailable: commState === 'unavailable' || commState === 'none' },
      { id: 'RUL-INC-D', name: 'Incentive', amount: val('RUL-INC-D', 0), flex: true, def: 0, src: 'Input' },
      { id: 'RUL-COM-D', name: 'Commission', amount: val('RUL-COM-D', 0), flex: true, def: 0, src: 'Input' },
      { id: 'RUL-BON-D', name: 'Bonus Kerja', amount: val('RUL-BON-D', 0), flex: true, def: 0, src: 'Input' },
      { id: 'RUL-LBR', name: 'Lembur', amount: ot, src: otQ.length ? `${Math.round(otH * 10) / 10} jam lembur disetujui F2 × (gaji pokok ÷ 173) × 1,5` : 'Tidak ada lembur disetujui' },
      { id: 'RUL-THR', name: 'THR', amount: 0, src: 'Dibayar Maret (aturan existing); bukan periode ini' }
    ];
    const gross = earn.reduce((s, e) => s + e.amount, 0);
    const tk = R(base * 0.03), ks = R(Math.min(base + allow, 12e6) * 0.01), pph = R(gross * pphRate(gross));
    let unp = 0, unpDays = 0, wd = 0;
    if (p2) { const ds = p2.unpaidDates(hr, emp, P.from, end); unpDays = ds.length; if (unpDays) { wd = p2.workdays(hr, emp, P.from, P.to).length; unp = wd ? R(baseFull * unpDays / wd) : 0; } }
    const ded = [
      { id: 'RUL-BPJSTK-D', name: 'BPJS Ketenagakerjaan', amount: tk, src: 'RUL-BPJS: JHT 2% + JP 1% × gaji pokok (otomatis)' },
      { id: 'RUL-BPJSKS-D', name: 'BPJS Kesehatan', amount: ks, src: 'RUL-BPJS: 1% × (gaji pokok + tunjangan), maks Rp12 jt (otomatis)' },
      { id: 'RUL-PPH', name: 'PPh 21', amount: pph, src: `RUL-PPH TER simulasi ${(pphRate(gross) * 100).toFixed(1)}% × bruto (otomatis)` },
      { id: 'RUL-KSB', name: 'Cicilan Kasbon', amount: val('RUL-KSB', ksb), flex: true, def: ksb, src: ksb ? 'Default jadwal ledger kasbon' : 'Input' },
      { id: 'RUL-KOP-D', name: 'Cicilan Koperasi', amount: val('RUL-KOP-D', 0), flex: true, def: 0, src: 'Input' },
      { id: 'RUL-DND-D', name: 'Denda Meeting', amount: val('RUL-DND-D', 0), flex: true, def: 0, src: 'Input' },
      { id: 'RUL-UNP', name: 'Unpaid Leave', amount: unp, src: unpDays ? `RUL-UNP: ${unpDays} hari ÷ ${wd} hari kerja` : 'Tidak ada cuti tidak dibayar' }
    ];
    const dedT = ded.reduce((s, d) => s + d.amount, 0);
    return { emp, name: p.name, pos: pl ? pl.position : p.position, loc: pl ? pl.location : null, bu: b.bu, status: L.resign && L.resign <= P.to ? 'Resign' : 'Active', join: L.join || p.joined, resign: L.resign || null, newHire: (L.join || p.joined) > P.from, active, days: P.days, pro, earn, ded, gross, dedT, thp: gross - dedT, commState, therapist: !!thr, manual: Object.keys(inp).length, ref: p.thp };
  }
  function nv04Lines(hr, b) { if (!b) return []; if (b.snapshot) return b.snapshot.lines; return b.emps.map(e => nv04Line(hr, b, e)).filter(Boolean); }
  const nv04Totals = (ls) => ({ n: ls.length, active: ls.filter(l => l.status === 'Active').length, resign: ls.filter(l => l.status === 'Resign').length, gross: ls.reduce((s, l) => s + l.gross, 0), ded: ls.reduce((s, l) => s + l.dedT, 0), thp: ls.reduce((s, l) => s + l.thp, 0), manual: ls.reduce((s, l) => s + l.manual, 0) });
  const nv04Sig = (ls) => { const t = nv04Totals(ls); return `${t.n}|${t.gross}|${t.ded}|${t.thp}`; };
  /* ---------- NV04 v1.2 · Payroll Export per Legal Entity (DEMO · NP F7-NV04 v1.2, T1 Owner 2026-12-07) ----------
     Dataset export dibentuk dari batch Legal Entity × periode × Batch ID yang sah (atau snapshot bila Locked), bukan dari tabel layar.
     Tidak menghitung ulang payroll: memakai nilai nv04Line()/snapshot. Tidak mengubah state (log export lewat aksi nv04-export). */
  const NV04_FILE_STATUS = { Draft: 'DRAFT', 'Sumber Ditarik': 'DRAFT', Validated: 'DRAFT', Reviewed: 'REVIEWED', Approved: 'APPROVED', Locked: 'LOCKED' };
  const nv04ExportName = (name, key, fst, ext) => `Payroll_${String(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Legal_Entity'}_20${key.slice(0, 2)}-${key.slice(2)}_${fst}.${ext}`;
  function nv04ExportData(hr, role, input = {}) {
    if (role !== 'hrd') throw new Error(`Akses ditolak: ${H.roleDef(role).label} tidak memiliki hak export payroll. Khusus Manager HRD.`);
    const le = leOf(hr, String(input.le || ''));
    if (!le) throw new Error('Legal Entity tidak valid. Export dibatalkan.');
    const m = +input.month, y = +input.year;
    if (!(m >= 1 && m <= 12) || !(y >= 2000 && y <= 2100)) throw new Error('Periode payroll tidak valid. Export dibatalkan.');
    const b = nv04Batch(hr, le.id, m, y), P = payrollRange(m, y);
    if (!b) throw new Error(`Payroll ${le.name} periode ${P.label} belum dibuat. Export tidak tersedia.`);
    if (input.batch !== undefined && String(input.batch) !== b.id) throw new Error('Batch payroll tidak ditemukan untuk Legal Entity dan periode ini. Export dibatalkan.');
    if (b.le !== le.id || b.key !== P.key) throw new Error('Identitas batch tidak sesuai dengan Legal Entity/periode. Export dibatalkan.');
    if (!NV04_FILE_STATUS[b.status]) throw new Error(`Status payroll ${b.status} belum dapat di-export.`);
    if (b.status === 'Locked' && !(b.snapshot && Array.isArray(b.snapshot.lines))) throw new Error('Snapshot payroll Locked tidak tersedia. Export tidak memakai data pengganti.');
    const snap = b.status === 'Locked' ? b.snapshot : null, ls = snap ? snap.lines : nv04Lines(hr, b);
    if (!ls.length) throw new Error('Data payroll belum tersedia pada batch ini.');
    const bad = (why) => { throw new Error(`Data export tidak konsisten: ${why}. Export dihentikan.`); };
    /* isolasi: hanya karyawan batch ini, tanpa duplikasi */
    const seen = new Set();
    for (const l of ls) { if (seen.has(l.emp)) bad(`karyawan ${l.emp} tercatat dua kali`); seen.add(l.emp); if (!snap && !b.emps.includes(l.emp)) bad(`karyawan ${l.emp} di luar batch`); if (snap ? l.bu && l.bu !== snap.bu.id : l.bu !== b.bu) bad(`karyawan ${l.emp} memakai Business Unit lain`); }
    if (snap && snap.batch !== b.id) bad('snapshot milik batch lain');
    /* komponen dinamis: urutan dari batch, dipisah pendapatan/potongan, per Payroll Component ID */
    const comps = { earn: [], ded: [] };
    for (const l of ls) for (const k of ['earn', 'ded']) for (const c of l[k]) if (!comps[k].some(x => x.id === c.id)) comps[k].push({ id: c.id, name: c.name });
    if (comps.earn.some(e => comps.ded.some(d => d.id === e.id))) bad('komponen tercatat sebagai pendapatan dan potongan sekaligus');
    const rows = ls.map((l, i) => {
      const amt = (k, id) => { const c = l[k].find(x => x.id === id); return c ? c.amount : null; };
      const earn = comps.earn.map(c => amt('earn', c.id)), ded = comps.ded.map(c => amt('ded', c.id));
      const g = earn.reduce((s, v) => s + (v || 0), 0), d = ded.reduce((s, v) => s + (v || 0), 0);
      if (g !== l.gross || d !== l.dedT || l.gross - l.dedT !== l.thp) bad(`rincian komponen ${l.emp} tidak sama dengan total payroll`);
      const notes = [...l.earn, ...l.ded].filter(c => c.unavailable).map(c => `${c.name}: Data Unavailable`);
      return { no: i + 1, emp: l.emp, name: l.name, pos: l.pos, loc: l.loc, status: l.status, active: l.active, days: l.days, earn, ded, gross: l.gross, dedT: l.dedT, thp: l.thp, notes };
    });
    const t = nv04Totals(ls);
    const sum = (k, j) => rows.reduce((s, r) => s + (r[k][j] || 0), 0);
    const totals = { n: t.n, active: t.active, resign: t.resign, earnBy: comps.earn.map((_, j) => sum('earn', j)), dedBy: comps.ded.map((_, j) => sum('ded', j)), gross: t.gross, ded: t.ded, thp: t.thp };
    if (totals.earnBy.reduce((s, v) => s + v, 0) !== t.gross || totals.dedBy.reduce((s, v) => s + v, 0) !== t.ded || t.gross - t.ded !== t.thp) bad('total komponen tidak sama dengan total batch');
    const sig = nv04Sig(ls);
    if (snap && (snap.totals.n !== t.n || snap.totals.gross !== t.gross || snap.totals.ded !== t.ded || snap.totals.thp !== t.thp)) bad('total snapshot berbeda dengan rincian snapshot');
    if (b.status === 'Approved' && b.approve && b.approve.sig !== sig) bad('nominal berubah setelah Approved');
    if (b.status === 'Reviewed' && b.review && b.review.sig !== sig) bad('nominal berubah setelah Review');
    const st = nv04State(hr), bu = st.bu.find(x => x.id === b.bu), fst = NV04_FILE_STATUS[b.status];
    const leName = snap ? snap.le.name : b.leName || le.name;
    return {
      le: { id: le.id, name: leName, legal: snap ? snap.le.legal : b.legal || le.legal }, bu: { id: b.bu, name: snap ? snap.bu.name : (bu ? bu.name : b.buName) },
      batch: b.id, key: b.key, month: b.month, year: b.year, from: b.from, to: b.to, label: P.label, range: P.text,
      status: b.status, fileStatus: fst, temporary: !['Approved', 'Locked'].includes(b.status), snapshot: !!snap, snapshotAt: snap ? snap.at : null,
      comps, rows, totals, sig, file: (ext) => nv04ExportName(leName, b.key, fst, ext)
    };
  }
  /* ---------- NV05 v1.0 · Slip Gaji per Legal Entity & Payslip (DEMO · NP F7-NV05 v1.0, T1 Owner 2026-12-15) ----------
     Sumber: batch NV04 (Legal Entity × periode 26–25 × Batch ID; snapshot bila Locked). Tidak menghitung ulang payroll.
     Status bayar batch NV04 memakai mekanisme pay-mark existing (Manager HRD, hanya Locked, referensi BANK-…), disimpan di b.payments.
     Batch lama kalender (PAY-YYMM-01) tetap utuh di #hrd-pay-slip?view=legacy. */
  const NV05_PAY = ['Belum Siap', 'Siap Bayar', 'Sudah Bayar', 'Sebagian', 'Gagal'];
  const nv05PayOf = (b, emp) => b.status !== 'Locked' ? 'Belum Siap' : ((b.payments || {})[emp]?.status || 'Siap Bayar');
  const nv05Need = (role) => { if (role !== 'hrd') throw new Error(`Akses ditolak: ${H.roleDef(role).label} tidak dapat membuka slip gaji karyawan. Khusus Manager HRD.`); };
  /* daftar slip dalam cakupan periode + Business Unit + Legal Entity (Status Bayar & Search diterapkan di tampilan) */
  function nv05List(hr, role, f = {}) {
    nv05Need(role);
    const st = nv04State(hr), m = +f.month, y = +f.year, P = payrollRange(m, y);
    const les = st.le.filter(l => (!f.bu || l.bu === f.bu) && (!f.le || l.id === f.le));
    const rows = [], scope = [];
    for (const le of les) {
      const r = nv04LeRow(hr, le, P), b = r.batch;
      scope.push({ le, status: r.status, relevant: r.relevant, batch: b ? b.id : null, bStatus: b ? b.status : null });
      if (!b) continue;
      const snap = b.status === 'Locked' ? b.snapshot : null;
      for (const l of nv04Lines(hr, b)) rows.push({ emp: l.emp, name: l.name, pos: l.pos, loc: l.loc, status: l.status, le: le.id, leName: snap ? snap.le.name : (b.leName || le.name), bu: b.bu, batch: b.id, bStatus: b.status, final: b.status === 'Locked' && !!snap, gross: l.gross, dedT: l.dedT, thp: l.thp, pay: nv05PayOf(b, l.emp), payInfo: (b.payments || {})[l.emp] || null });
    }
    const seen = new Set(); for (const r of rows) { const k = r.emp + '|' + r.batch; if (seen.has(k)) throw new Error(`Data slip ganda (${r.emp} di ${r.batch}).`); seen.add(k); }
    const count = (s) => rows.filter(r => r.pay === s).length;
    const cards = { total: rows.length, belum: count('Belum Siap'), siap: count('Siap Bayar') + count('Sebagian') + count('Gagal'), sudah: count('Sudah Bayar'), sebagian: count('Sebagian'), gagal: count('Gagal') };
    return { period: P, rows, scope, cards };
  }
  /* satu payslip: validasi akses, identitas (Employee ID, Legal Entity ID, periode, Batch ID), snapshot bila Locked, konsistensi */
  function nv05Payslip(hr, role, input = {}) {
    nv05Need(role);
    const le = leOf(hr, String(input.le || ''));
    if (!le) throw new Error('Legal Entity tidak valid.');
    const m = +input.month, y = +input.year;
    if (!(m >= 1 && m <= 12) || !(y >= 2000 && y <= 2100)) throw new Error('Periode payroll tidak valid.');
    const P = payrollRange(m, y), b = nv04Batch(hr, le.id, m, y);
    if (!b) throw new Error(`Payroll ${le.name} periode ${P.label} belum dibuat.`);
    if (input.batch !== undefined && String(input.batch) !== b.id) throw new Error('Batch payroll tidak ditemukan untuk Legal Entity dan periode ini.');
    if (b.le !== le.id || b.key !== P.key) throw new Error('Identitas batch tidak sesuai dengan Legal Entity/periode.');
    const emp = String(input.emp || '');
    if (!/^EMP-\d{4}$/.test(emp)) throw new Error('Employee ID tidak valid.');
    const final = b.status === 'Locked';
    if (final && !(b.snapshot && Array.isArray(b.snapshot.lines))) throw new Error('Snapshot payroll Locked tidak tersedia. Payslip final tidak diterbitkan.');
    if (input.final && !final) throw new Error('Payslip final dapat didownload setelah payroll dikunci oleh HR Manager.');
    const snap = final ? b.snapshot : null, ls = snap ? snap.lines : nv04Lines(hr, b);
    const l = ls.find(x => x.emp === emp);
    if (!l || (!snap && !b.emps.includes(emp))) throw new Error(`Slip ${emp} tidak ditemukan pada batch ${b.id}.`);
    const g = l.earn.reduce((s, c) => s + c.amount, 0), d = l.ded.reduce((s, c) => s + c.amount, 0);
    if (g !== l.gross || d !== l.dedT || l.gross - l.dedT !== l.thp) throw new Error(`Nominal payroll ${emp} tidak konsisten (komponen ≠ total). Penerbitan payslip dihentikan.`);
    const st = nv04State(hr), bu = st.bu.find(x => x.id === b.bu);
    const leName = snap ? snap.le.name : (b.leName || le.name);
    const clean = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    const ym = `20${b.key.slice(0, 2)}-${b.key.slice(2)}`;
    return {
      emp, name: l.name, pos: l.pos, loc: l.loc, status: l.status, active: l.active, days: l.days, pro: l.pro,
      le: { id: le.id, name: leName, legal: snap ? snap.le.legal : (b.legal || le.legal) }, bu: { id: b.bu, name: snap ? snap.bu.name : (bu ? bu.name : b.buName) },
      batch: b.id, key: b.key, label: P.label, range: P.text, payrollStatus: b.status, final, snapshotAt: snap ? snap.at : null,
      pay: nv05PayOf(b, emp), earn: l.earn.map(c => ({ id: c.id, name: c.name, amount: c.amount, unavailable: !!c.unavailable, src: c.src })), ded: l.ded.map(c => ({ id: c.id, name: c.name, amount: c.amount, unavailable: !!c.unavailable, src: c.src })),
      gross: l.gross, dedT: l.dedT, thp: l.thp,
      file: `Payslip_${clean(l.name) || 'Karyawan'}_${emp}_${ym}.pdf`, zip: `Payslip_${clean(leName) || 'Legal_Entity'}_${ym}.zip`
    };
  }
  /* Download Massal: seluruh slip final dalam batch LE terpilih (tidak mengikuti Search/Status Bayar) */
  function nv05Bulk(hr, role, input = {}) {
    nv05Need(role);
    if (!input.le) throw new Error('Pilih satu Legal Entity secara spesifik untuk Download Massal.');
    const le = leOf(hr, String(input.le)); if (!le) throw new Error('Legal Entity tidak valid.');
    const m = +input.month, y = +input.year, P = payrollRange(m, y), b = nv04Batch(hr, le.id, m, y);
    if (!b) throw new Error(`Payroll ${le.name} periode ${P.label} belum dibuat.`);
    if (input.batch !== undefined && String(input.batch) !== b.id) throw new Error('Batch payroll tidak ditemukan untuk Legal Entity dan periode ini.');
    const ls = nv04Lines(hr, b), final = b.status === 'Locked';
    const slips = final ? ls.map(l => nv05Payslip(hr, role, { emp: l.emp, le: le.id, month: m, year: y, batch: b.id, final: true })) : [];
    const names = new Set(slips.map(s => s.file)); if (names.size !== slips.length) throw new Error('Nama file payslip bertabrakan. Download Massal dihentikan.');
    return { le: { id: le.id, name: b.snapshot ? b.snapshot.le.name : (b.leName || le.name) }, batch: b.id, status: b.status, label: P.label, range: P.text, slips, pending: final ? 0 : ls.length, zip: slips[0] ? slips[0].zip : null };
  }
  function nv04Sources(hr, b) {
    const P = payrollRange(b.month, b.year), ls = nv04Lines(hr, b), bu = nv04State(hr).bu.find(x => x.id === b.bu), le = leOf(hr, b.le), T = H.TODAY;
    const bad = ls.filter(l => employerOf(hr, l.emp, P) !== b.le || employersIn(hr, l.emp, P).length > 1).length;
    const att = P.to <= T ? ['Data Tersedia', `Presensi & lembur disetujui F2 s.d. ${P.to}`] : P.from <= T ? ['Sebagian', `Data presensi baru s.d. ${T}; ${P.to} belum lewat`] : ['Data Unavailable', 'Periode belum berjalan'];
    const thr = ls.filter(l => l.therapist), rc = thr.length ? reconFor(hr, b) : null;
    const pos = !thr.length ? ['Tidak Dipakai', 'Tidak ada therapist di batch ini'] : !rc.available ? ['Data Unavailable', 'Tidak ada transaksi POS pada periode ini'] : rc.lines.some(l => l.src === 'POS F5') ? ['Sebagian', 'POS F5 hanya 7–13 Nov 2026 + fixture uji NV03'] : ['Sebagian', 'Hanya fixture uji NV03'];
    return [
      ['Master Karyawan', `${ls.length} karyawan (${ls.filter(l => l.status === 'Resign').length} resign) · Employee ID, nama, jabatan, status`, 'Data Tersedia'],
      ['Master Business Unit', `${b.bu} · ${bu ? bu.name : b.bu} (${bu ? bu.status : '—'})`, 'Data Tersedia'],
      ['Master Legal Entity', le ? `${le.id} · ${le.name} (${le.legal}, placeholder) · Master Legal Entity belum ada; struktur legal simulasi NV04` : `${b.le} tidak ditemukan`, le ? 'Simulasi' : 'Data Unavailable'],
      ['Pemetaan Legal Entity', bad ? `${bad} karyawan: pemberi kerja tidak sesuai batch / berpindah dalam periode` : `${ls.length} karyawan · pemberi kerja = ${b.le} sepanjang periode (pemetaan sintetis)`, bad ? 'Perlu Verifikasi' : 'Data Tersedia'],
      ['Komponen & Aturan Payroll', 'RUL-* existing + komponen NV02 (demo)', 'Data Tersedia'],
      ['Kehadiran & Lembur', att[1], att[0]],
      ['Rekonsiliasi Komisi POS', pos[1], pos[0]],
      ['Kontrak & Penempatan', 'Penempatan per tanggal periode (F2)', 'Data Tersedia']
    ];
  }
  /* klasifikasi DEMO (P-ANO pending PIC): Critical memblokir validasi/approval */
  function nv04Anomalies(hr, b) {
    const ls = nv04Lines(hr, b), P = payrollRange(b.month, b.year), src = b.sources || nv04Sources(hr, b), st = (n) => (src.find(s => s[0] === n) || [])[2];
    const out = [], add = (kind, cat, emps) => { if (emps.length) out.push({ kind, cat, n: emps.length, emps }); };
    add('Gaji pokok belum tersedia', 'Critical', ls.filter(l => l.earn[0].amount <= 0 && l.active > 0).map(l => l.emp));
    add('Komisi belum tersedia', 'Critical', ls.filter(l => l.therapist && l.commState !== 'ok').map(l => l.emp));
    add('Komisi dari sumber POS sebagian', 'Warning', st('Rekonsiliasi Komisi POS') === 'Sebagian' ? ls.filter(l => l.therapist && l.commState === 'ok').map(l => l.emp) : []);
    add('Lembur belum divalidasi', 'Warning', [...new Set((hr.queue || []).filter(q => q.type === 'Lembur' && !['Disetujui', 'Ditolak', 'Dibatalkan'].includes(q.status) && q.payload && q.payload.date >= P.from && q.payload.date <= P.to && b.emps.includes(q.emp)).map(q => q.emp))]);
    add('Kehadiran & lembur sebagian periode', 'Warning', st('Kehadiran & Lembur') === 'Sebagian' ? [b.bu] : []);
    add('Perubahan nominal gaji > 20% vs THP roster', 'Warning', ls.filter(l => l.pro === 1 && l.ref && Math.abs(l.thp - l.ref) / l.ref > 0.2).map(l => l.emp));
    add('Prorata karyawan baru/resign', 'Warning', ls.filter(l => l.pro < 1).map(l => l.emp));
    if (b.le) {
      const st = nv04State(hr), le = leOf(hr, b.le);
      add('Identitas Legal Entity tidak valid', 'Critical', le ? [] : [b.le]);
      add('Pemetaan Legal Entity pemberi kerja belum tersedia', 'Critical', ls.filter(l => !employerOf(hr, l.emp, P)).map(l => l.emp));
      add('Legal Entity karyawan tidak sesuai dengan batch', 'Critical', ls.filter(l => { const e = employerOf(hr, l.emp, P); return e && e !== b.le; }).map(l => l.emp));
      add('Hubungan kerja belum dapat dipastikan (pindah badan hukum dalam periode)', 'Critical', ls.filter(l => new Set(employersIn(hr, l.emp, P).map(r => r.le)).size > 1).map(l => l.emp));
      const other = st.batches.filter(x => x.le && x.le !== b.le && x.key === b.key).flatMap(x => x.emps);
      add('Potensi duplikasi pembayaran lintas Legal Entity', 'Critical', b.emps.filter(e => other.includes(e)));
      add('Kewajiban payroll pada Legal Entity nonaktif', 'Warning', le && le.status !== 'Aktif' ? [b.le] : []);
      const old = st.batches.find(x => !x.le && x.bu === b.bu && x.key === b.key);
      add('Potensi duplikasi batch (batch v1.0 per Business Unit periode sama)', 'Warning', old ? [old.id] : []);
    }
    return out;
  }
  /* status & relevansi payroll per Legal Entity. Auto hide = visibilitas saja; berlaku umum (tanpa aturan nama unit). */
  function nv04LeRow(hr, le, P) {
    const st = nv04State(hr), b = st.batches.find(x => x.le === le.id && x.key === P.key) || null, n = nv04Eligible(hr, le.id, P).length;
    const hist = !!b, verify = le.payroll === 'verify', obligated = n > 0;
    /* tampil bila: ada karyawan berhak / batch / histori periode ini, atau kewajiban belum bisa dipastikan (Perlu Verifikasi) */
    const relevant = obligated || hist || verify || (le.status !== 'Aktif' && obligated);
    let status, why;
    if (b) { status = b.status; why = 'Batch periode ini'; }
    else if (le.status !== 'Aktif') { status = obligated ? 'Perlu Verifikasi' : 'Nonaktif'; why = obligated ? `Nonaktif tetapi ${n} karyawan berhak payroll` : 'Legal Entity nonaktif'; }
    else if (verify) { status = 'Perlu Verifikasi'; why = 'Pemetaan Legal Entity belum terverifikasi · Data Unavailable'; }
    else if (obligated) { status = 'Belum Dibuat'; why = `${n} karyawan berhak payroll`; }
    else { status = 'Tidak Ada Payroll'; why = le.payroll === 'none' ? 'Terverifikasi tanpa kewajiban payroll (demo)' : 'Tidak ada karyawan berhak payroll'; }
    const canGen = !b && le.status === 'Aktif' && !verify && obligated;
    return { le, batch: b, status, why, n, relevant, canGen };
  }
  function nv04Summary(hr, m, y) {
    const st = nv04State(hr), P = payrollRange(m, y);
    const groups = st.bu.map(bu => {
      const les = st.le.filter(l => l.bu === bu.id).map(l => nv04LeRow(hr, l, P));
      const rel = les.filter(r => r.relevant);
      const label = bu.status !== 'Aktif' ? 'Nonaktif' : !les.length ? 'Perlu Verifikasi' : bu.ops && !rel.length ? bu.ops : null;
      return { bu, les, relevant: rel.length > 0 || !les.length, made: rel.filter(r => r.batch).length, total: rel.length, label };
    });
    const relLe = groups.flatMap(g => g.les.filter(r => r.relevant));
    const legacy = st.batches.filter(b => !b.le && b.key === P.key);
    return { period: P, groups, legacy, unmapped: nv04Unmapped(hr, P), hidden: groups.filter(g => !g.relevant).length,
      cards: { units: groups.filter(g => g.relevant).length, entities: relLe.length, made: relLe.filter(r => r.batch).length, locked: relLe.filter(r => r.status === 'Locked').length } };
  }

  let building = false;
  function ensure(hr) {
    if (hr.f2 && hr.f2.f7) { hr.f7 = hr.f2.f7; delete hr.f2.f7; }
    if (!hr.f7 || !hr.f7.seeded) { const k = hr.f7; hr.f7 = seed(hr); if (k) hr.f7.scenarios.push(...(k.scenarios || [])); }
    for (const r0 of RULES0) if (!hr.f7.rules.some(r => r.id === r0.id)) hr.f7.rules.push(JSON.parse(JSON.stringify(r0)));
    const b10 = hr.f7.batches.find(b => b.period === '2610');
    if (b10 && !b10.snapshot && hr.people.length && !building) { building = true; const lines = hr.people.map(p => slip(hr, p.id, '2610')).filter(s => s && !s.excluded); b10.snapshot = { at: '2026-10-29 15:00', by: 'Manager HRD', lines, unpaid: unpaidKeys(hr, '2610'), versions: lines[0]?.versions || {} }; const pays = {}; lines.forEach((l, k) => { pays[l.emp] = k === 17 ? { status: 'Gagal', ref: 'BANK-2610-RTN-01', note: 'Rekening tidak valid' } : k === 40 ? { status: 'Sebagian', ref: 'BANK-2610-0002', note: 'Transfer kedua menunggu' } : { status: 'Sudah Bayar', ref: 'BANK-2610-0001' }; }); b10.payments = pays; building = false; }
    return hr.f7;
  }

  function update(state, hr, action, input, ctx) {
    const f7 = ensure(hr), { audit, by, role } = ctx;
    const mgr = () => { if (role !== 'hrd') throw new Error(`Akses ditolak: ${H.roleDef(role).label} tidak membuka payroll. Khusus Manager HRD.`); };
    switch (action) {
      case 'rule-version': {
        mgr(); const r = f7.rules.find(x => x.id === input.id); if (!r) throw new Error('Aturan tidak dikenal.');
        const from = String(input.from || '2611'); const locked = f7.batches.find(b => b.period === from && b.status === 'Dikunci'); if (locked) throw new Error(`Periode ${from} sudah dikunci; pilih periode efektif berikutnya.`);
        const note = String(input.note || '').trim(); if (note.length < 5) throw new Error('Alasan perubahan minimal 5 karakter.');
        const v = r.versions[r.versions.length - 1].v + 1; r.versions.push({ v, from, formula: input.formula || r.versions[r.versions.length - 1].formula, value: input.value === '' || input.value === undefined ? r.versions[r.versions.length - 1].value : Number(input.value), by, at: now(), note });
        audit(hr, by, 'Versi aturan payroll', `${r.id} v${v} efektif ${from} · ${note}`, { object: 'Payroll', ref: r.id, before: `v${v - 1}`, after: `v${v}` });
        return `${r.id}-v${v}`;
      }
      case 'component-add': {
        mgr(); const st = nv02State(f7), rows = components(hr);
        const name = String(input.name || '').trim().replace(/\s+/g, ' ');
        if (name.length < 3) throw new Error('Nama Komponen wajib diisi (minimal 3 karakter).');
        if (name.length > 60) throw new Error('Nama Komponen maksimal 60 karakter.');
        if (rows.some(r => normName(r.name) === normName(name)) || f7.rules.some(r => normName(r.name) === normName(name))) throw new Error(`Komponen "${name}" sudah ada. Gunakan nama lain.`);
        const kind = String(input.kind || ''); if (!['Pendapatan', 'Potongan'].includes(kind)) throw new Error('Jenis Komponen wajib dipilih (Pendapatan atau Potongan).');
        const from = String(input.from || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error('Tanggal Efektif wajib diisi.');
        const formula = String(input.formula || '').trim() || FLEX; if (formula.length > 300) throw new Error('Rumus / Ketentuan maksimal 300 karakter.');
        const status = input.status === 'Inactive' ? 'Inactive' : 'Active';
        const id = nextComponentId(f7); if (rows.some(r => r.id === id)) throw new Error('Rule ID demo bentrok; muat ulang halaman.');
        st.seq = Number(id.slice(-2)); st.added.push({ id, name, kind, formula, from, coa: String(input.coa || '').trim().slice(0, 60) || COA_TBD, status, by, at: now() });
        audit(hr, by, 'Tambah komponen payroll (demo)', `${id} ${name} · ${kind} · ${status}`, { object: 'Payroll', ref: id, before: '—', after: status });
        return id;
      }
      case 'component-status': {
        mgr(); const st = nv02State(f7), row = components(hr).find(r => r.id === input.id);
        if (!row) throw new Error('Komponen tidak dikenal.');
        const to = input.status === 'Inactive' ? 'Inactive' : 'Active';
        if (to === 'Inactive' && row.locked) throw new Error(`${row.name} adalah komponen wajib dan tidak dapat dinonaktifkan.`);
        if (row.status === to) return row.id;
        st.status[row.id] = to;
        audit(hr, by, 'Status komponen payroll (demo)', `${row.id} ${row.name}: ${row.status} → ${to}`, { object: 'Payroll', ref: row.id, before: row.status, after: to });
        return row.id;
      }
      case 'commission-adjust': {
        mgr(); const st = nv03State(f7), P = commissionRange(input.month, input.year);
        const b = batchOf(hr, P.key); if (b && b.status === 'Dikunci') throw new Error(`Periode komisi ${P.label} terkunci (${b.id} Dikunci). Penyesuaian tidak dapat dicatat dan tidak dipindah otomatis ke periode lain.`);
        const emp = String(input.emp || ''); if (!emp) throw new Error('Therapist wajib dipilih.');
        const cur = recon(hr, { month: P.month, year: P.year }).rows.find(r => r.emp === emp);
        if (!cur) throw new Error(`Therapist ${emp} tidak punya transaksi komisi pada periode ${P.text}.`);
        const type = String(input.type || ''); if (!['Penambahan', 'Pengurangan'].includes(type)) throw new Error('Jenis Penyesuaian wajib dipilih (Penambahan atau Pengurangan).');
        const txt = String(input.amount ?? '').trim(), raw = /^\d{1,3}(\.\d{3})+$/.test(txt) ? txt.replace(/\./g, '') : txt; const amount = Number(raw);
        if (!/^\d+$/.test(raw) || !Number.isInteger(amount) || amount <= 0) throw new Error('Nominal wajib angka bulat lebih dari 0.');
        if (amount > 100000000) throw new Error('Nominal terlalu besar untuk penyesuaian komisi demo.');
        if (type === 'Pengurangan' && amount > cur.total) throw new Error(`Pengurangan ${amount.toLocaleString('id-ID')} melebihi komisi therapist saat ini (Rp${cur.total.toLocaleString('id-ID')}).`);
        const reason = String(input.reason || '').trim(); if (reason.length < 5) throw new Error('Alasan wajib diisi (minimal 5 karakter).');
        if (reason.length > 200) throw new Error('Alasan maksimal 200 karakter.');
        st.seq += 1; const id = `ADJ-KOM-${P.key}-${String(st.seq).padStart(3, '0')}`;
        st.adj.push({ id, key: P.key, month: P.month, year: P.year, emp, home: cur.home, type, amount, reason, by, at: now(), demo: true });
        audit(hr, by, 'Penyesuaian komisi (demo)', `${id} ${emp} · ${type} Rp${amount.toLocaleString('id-ID')} · periode ${P.text} · ${reason}`, { object: 'Payroll', ref: id, before: `Rp${cur.total}`, after: `Rp${cur.total + (type === 'Penambahan' ? amount : -amount)}` });
        return id;
      }
      /* ---------- NV04 (demo) ---------- */
      case 'nv04-generate': {
        mgr(); const st = nv04State(hr), P = payrollRange(input.month, input.year), le = st.le.find(x => x.id === String(input.le || ''));
        if (!le) throw new Error('Legal Entity wajib dipilih.');
        const ex = st.batches.find(x => x.le === le.id && x.key === P.key);
        if (ex) throw new Error(`Batch ${ex.id} untuk ${le.name} periode ${P.label} sudah ada (${ex.status}). Tidak dibuat ulang.`);
        const r = nv04LeRow(hr, le, P);
        if (le.status !== 'Aktif') throw new Error(`${le.name} nonaktif; tidak tersedia untuk generate payroll baru.`);
        if (le.payroll === 'verify') throw new Error(`${le.name}: pemetaan Legal Entity belum terverifikasi (Perlu Verifikasi). Batch tidak dibuat.`);
        if (!r.n) throw new Error(`${le.name} tidak memiliki karyawan yang berhak payroll pada periode ${P.label}. Generate tidak tersedia.`);
        const bu = st.bu.find(x => x.id === le.bu), emps = nv04Eligible(hr, le.id, P);
        const b = { id: nv04BatchId(le.id, P.key), le: le.id, leName: le.name, legal: le.legal, bu: le.bu, buName: bu ? bu.name : le.bu, key: P.key, month: P.month, year: P.year, from: P.from, to: P.to, emps, status: 'Draft', inputs: {}, sources: null, pulls: 0, validation: null, review: null, approve: null, lock: null, snapshot: null, created: now(), by, history: [[now(), `Draft dibuat ${by} · ${le.name} · ${emps.length} karyawan · ${P.text}`]], demo: true };
        st.batches.push(b);
        audit(hr, by, 'Generate draf payroll Legal Entity (demo)', `${b.id} · ${le.name} · ${P.text} · ${emps.length} karyawan`, { object: 'Payroll', ref: b.id });
        return b.id;
      }
      case 'nv04-pull': case 'nv04-input': case 'nv04-validate': case 'nv04-review': case 'nv04-approve': case 'nv04-lock': {
        mgr(); const b = nv04Batch(hr, String(input.le || ''), input.month, input.year); if (!b) throw new Error('Batch belum dibuat. Generate draf dulu.');
        const P = payrollRange(b.month, b.year), label = `${b.leName} (${b.buName}) periode ${P.label}`;
        if (b.status === 'Locked') throw new Error(`${b.id} sudah Locked; komponen read-only dan tidak dapat diubah atau ditarik ulang.`);
        const lines = () => nv04Lines(hr, b), anom = () => nv04Anomalies(hr, b), crit = () => anom().filter(a => a.cat === 'Critical');
        const invalidate = (why) => { if (['Validated', 'Reviewed'].includes(b.status)) { b.history.push([now(), `Status ${b.status} gugur: ${why}`]); b.status = 'Sumber Ditarik'; b.validation = null; b.review = null; } };
        if (action === 'nv04-pull') {
          if (b.status === 'Approved') throw new Error(`${b.id} sudah Approved; tarik ulang sumber tidak diizinkan.`);
          const before = b.sources ? nv04Sig(lines()) : null;
          b.sources = nv04Sources(hr, b); b.pulls += 1; b.pulledAt = now();
          if (b.status === 'Draft') b.status = 'Sumber Ditarik'; else if (before && before !== nv04Sig(lines())) invalidate('nilai sumber berubah saat tarik ulang');
          b.history.push([now(), `Tarik sumber #${b.pulls} · ${b.sources.map(s => `${s[0]}: ${s[2]}`).join(' · ')} · input manual dipertahankan`]);
          return b.id;
        }
        if (action === 'nv04-input') {
          if (b.status === 'Approved') throw new Error(`${b.id} sudah Approved; input komponen tidak dapat diubah.`);
          const emp = String(input.emp || ''); if (!b.emps.includes(emp)) throw new Error('Karyawan tidak ada di batch ini.');
          const vals = {};
          for (const id of NV04_FLEX) { if (input[id] === undefined) continue; const raw = String(input[id]).trim(); const txt = /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, '') : raw; if (!/^\d+$/.test(txt) || Number(txt) > 1e9) throw new Error('Nominal tidak valid: gunakan angka bulat ≥ 0 (tanpa huruf, minus, atau desimal).'); vals[id] = Number(txt); }
          if (!Object.keys(vals).length) throw new Error('Tidak ada komponen yang diubah.');
          const sig0 = nv04Sig(lines()); b.inputs[emp] = { ...(b.inputs[emp] || {}), ...vals };
          const changed = Object.entries(vals).map(([k, v]) => `${k}=${v}`).join(', ');
          b.history.push([now(), `Input komponen ${emp}: ${changed} (${by})`]);
          if (sig0 !== nv04Sig(lines())) invalidate('nominal payroll berubah');
          audit(hr, by, 'Input komponen payroll (demo)', `${b.id} · ${emp} · ${changed}`, { object: 'Payroll', ref: b.id });
          return b.id;
        }
        if (action === 'nv04-validate') {
          if (!b.sources) throw new Error('Tarik sumber dulu sebelum validasi.');
          const a = anom(), c = a.filter(x => x.cat === 'Critical').reduce((s, x) => s + x.n, 0), w = a.filter(x => x.cat === 'Warning').reduce((s, x) => s + x.n, 0);
          b.validation = { at: now(), by, critical: c, warning: w, ok: c === 0, sig: nv04Sig(lines()) };
          if (c === 0 && b.status === 'Sumber Ditarik') b.status = 'Validated';
          b.history.push([now(), `Validasi: ${c} Critical · ${w} Warning · ${c ? 'BELUM LOLOS' : 'lolos'}`]);
          return c ? `Validasi belum lolos: ${c} anomali Critical harus diselesaikan` : b.id;
        }
        if (action === 'nv04-review') {
          if (b.status !== 'Validated') throw new Error('Review hanya untuk batch berstatus Validated.');
          if (b.validation.sig !== nv04Sig(lines())) { invalidate('data berubah setelah validasi'); throw new Error('Data berubah setelah validasi. Validasi ulang dulu.'); }
          b.status = 'Reviewed'; b.review = { at: now(), by, sig: nv04Sig(lines()), totals: nv04Totals(lines()) }; b.history.push([now(), `Direview ${by}`]);
          return b.id;
        }
        if (action === 'nv04-approve') {
          if (b.status !== 'Reviewed') throw new Error(`Approve hanya untuk batch Reviewed (status sekarang ${b.status}).`);
          if (b.review.sig !== nv04Sig(lines())) { invalidate('data berubah setelah review'); throw new Error('Hasil payroll berubah setelah review. Validasi dan review ulang.'); }
          if (crit().length) throw new Error('Masih ada anomali Critical. Approval ditolak.');
          b.status = 'Approved'; b.approve = { at: now(), by, role, sig: nv04Sig(lines()), totals: nv04Totals(lines()) };
          b.history.push([now(), `Approved ${by} · ${label}`]);
          audit(hr, by, 'Approve payroll Legal Entity (demo)', `${b.id} · ${label}`, { object: 'Payroll', ref: b.id, before: 'Reviewed', after: 'Approved' });
          return b.id;
        }
        if (b.status !== 'Approved') throw new Error('Lock hanya setelah payroll Approved.');
        if (crit().length) throw new Error(`Masih ada anomali Critical (${crit().map(a => a.kind).join(', ')}). Lock ditolak.`);
        const ls = JSON.parse(JSON.stringify(lines())), f7v = ensure(hr);
        b.status = 'Locked'; b.lock = { at: now(), by, role };
        b.snapshot = { at: now(), by, batch: b.id, bu: { id: b.bu, name: b.buName }, le: { id: b.le, name: b.leName, legal: b.legal }, key: b.key, from: b.from, to: b.to, lines: ls, totals: nv04Totals(ls), sources: b.sources, anomalies: anom().map(a => [a.kind, a.cat, a.n]), approve: b.approve, lock: b.lock, versions: Object.fromEntries(f7v.rules.map(r => [r.id, ruleAt(f7v, r.id, b.key).v])) };
        b.history.push([now(), `Locked ${by} · snapshot ${ls.length} karyawan · bukan status Paid`]);
        audit(hr, by, 'Lock payroll Legal Entity (demo)', `${b.id} · ${label} · ${ls.length} karyawan`, { object: 'Payroll', ref: b.id, before: 'Approved', after: 'Locked' });
        return b.id;
      }
      /* v1.2: catat aktivitas export (tanpa isi file/nominal). Validasi ulang hak akses & identitas batch; status payroll tidak berubah. */
      case 'nv04-export': {
        mgr(); const fmt = String(input.format || ''); if (!['copy', 'csv', 'xlsx'].includes(fmt)) throw new Error('Format export tidak dikenal.');
        const x = nv04ExportData(hr, role, input);
        audit(hr, by, 'Export payroll Legal Entity (demo)', `${x.batch} · ${x.le.id} · periode ${x.key} · ${x.status} · ${fmt.toUpperCase()} · ${x.totals.n} karyawan`, { object: 'Payroll', ref: x.batch, format: fmt, le: x.le.id, period: x.key, payrollStatus: x.status });
        return x.batch;
      }
      /* NV05: catat aktivitas lihat/download payslip (tanpa nominal); validasi ulang akses & identitas; status payroll/bayar tidak berubah */
      case 'nv05-log': {
        mgr(); const fmt = String(input.format || ''); if (!['view', 'pdf', 'zip'].includes(fmt)) throw new Error('Format tidak dikenal.');
        if (fmt === 'zip') { const x = nv05Bulk(hr, role, input); audit(hr, by, 'Download massal payslip (demo)', `${x.batch} · ${x.le.id} · ${x.slips.length} slip · ZIP`, { object: 'Payroll', ref: x.batch, format: fmt }); return x.batch; }
        const x = nv05Payslip(hr, role, { ...input, final: fmt === 'pdf' });
        audit(hr, by, fmt === 'pdf' ? 'Download payslip (demo)' : 'Lihat payslip (demo)', `${x.emp} · ${x.batch} · ${x.le.id} · periode ${x.key} · ${x.payrollStatus}${fmt === 'pdf' ? ' · PDF' : ''}`, { object: 'Payroll', ref: x.batch, format: fmt });
        return x.batch;
      }
      /* simulasi perubahan Master BU & siklus kerja (hanya Demo Center/uji; tidak ada tombol di menu Payroll) */
      case 'nv04-bu-sim': {
        mgr(); const st = nv04State(hr), op = input.op, id = String(input.id || '').trim();
        if (op === 'add') { if (!/^ENT-[A-Z0-9-]{2,12}$/.test(id) || st.bu.some(x => x.id === id)) throw new Error('Business Unit ID tidak valid atau sudah ada.'); st.bu.push({ id, name: String(input.name || id), status: 'Aktif', master: false, sim: true }); return id; }
        const bu = st.bu.find(x => x.id === id); if (!bu) throw new Error('Business Unit tidak dikenal.');
        if (op === 'rename') { const n = String(input.name || '').trim(); if (n.length < 2) throw new Error('Nama baru wajib.'); bu.name = n; for (const b of st.batches.filter(x => x.bu === id && !x.snapshot)) b.buName = n; return id; }
        if (op === 'deactivate' || op === 'activate') { bu.status = op === 'activate' ? 'Aktif' : 'Nonaktif'; return id; }
        throw new Error('Operasi tidak dikenal.');
      }
      /* simulasi Legal Entity & pemetaan pemberi kerja (uji/Demo Center saja; tidak ada tombol di menu Payroll, tidak mengubah Master Data) */
      case 'nv04-le-sim': {
        mgr(); const st = nv04State(hr), op = input.op, id = String(input.id || '').trim();
        if (op === 'add') { if (!/^LE-[A-Z0-9]{2,8}$/.test(id) || st.le.some(x => x.id === id)) throw new Error('Legal Entity ID tidak valid atau sudah ada.'); if (!st.bu.some(x => x.id === input.bu)) throw new Error('Business Unit tidak dikenal.'); st.le.push({ id, code: id.slice(3), name: String(input.name || id), legal: String(input.legal || input.name || id), bu: input.bu, payroll: input.payroll || 'ok', status: 'Aktif', sim: true }); return id; }
        const le = st.le.find(x => x.id === id); if (!le) throw new Error('Legal Entity tidak dikenal.');
        if (op === 'rename') { const n = String(input.name || '').trim(); if (n.length < 2) throw new Error('Nama baru wajib.'); le.name = n; for (const b of st.batches.filter(x => x.le === id && !x.snapshot)) b.leName = n; return id; }
        if (op === 'deactivate' || op === 'activate') { le.status = op === 'activate' ? 'Aktif' : 'Nonaktif'; return id; }
        if (op === 'payroll') { if (!['ok', 'none', 'verify'].includes(input.payroll)) throw new Error('Status kewajiban tidak dikenal.'); le.payroll = input.payroll; return id; }
        throw new Error('Operasi tidak dikenal.');
      }
      case 'nv04-emp-sim': {
        mgr(); const st = nv04State(hr), emp = String(input.emp || ''); if (!hr.people.some(p => p.id === emp)) throw new Error('Karyawan tidak dikenal.');
        if (input.op === 'clear') { delete st.emp[emp]; return emp; }
        const from = String(input.from || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error('Tanggal efektif wajib.');
        const rs = st.emp[emp] || (st.emp[emp] = []); const prev = rs.filter(r => !r.to || r.to >= from).sort((a, b) => a.from.localeCompare(b.from)).pop();
        if (prev) prev.to = new Date(new Date(from) - 864e5).toISOString().slice(0, 10);
        rs.push({ le: String(input.le || ''), from, to: null }); return emp;
      }
      case 'nv04-life-sim': { mgr(); const st = nv04State(hr); st.life[input.emp] = { ...(st.life[input.emp] || {}), ...(input.resign ? { resign: input.resign } : {}), ...(input.join ? { join: input.join } : {}) }; return input.emp; }
      case 'pay-generate': {
        mgr(); const period = String(input.period || '2611'); let b = batchOf(hr, period);
        if (b && b.status === 'Dikunci') throw new Error(`${b.id} sudah dikunci. Koreksi dicatat sebagai penyesuaian.`);
        if (b && input.version && Number(input.version) !== b.version) throw new Error(`Versi batch berubah (v${b.version}). Muat ulang sebelum regenerasi.`);
        const t = totals(batchLines(hr, period));
        if (!b) { b = { id: batchId(period), period, version: 1, status: 'Draf', reviewer: null, snapshot: null, payments: {}, handoff: null, history: [], demo: true }; f7.batches.push(b); }
        else { b.version++; b.status = 'Draf'; }
        b.preview = { n: t.n, gross: t.gross, thp: t.thp, at: now() };
        b.history.push([now(), `${b.version === 1 ? 'Draf dibuat' : `Regenerasi v${b.version}`} · ${t.n} orang · THP ${t.thp}`]);
        audit(hr, by, 'Generate draf payroll', `${b.id} v${b.version} · ${t.n} orang`, { object: 'Payroll', ref: b.id });
        return b.id;
      }
      case 'pay-review': case 'pay-lock': {
        mgr(); const b = batchOf(hr, input.period || '2611'); if (!b) throw new Error('Generate draf dulu.');
        if (b.status === 'Dikunci') return b.id;
        if (input.version && Number(input.version) !== b.version) throw new Error(`Versi batch berubah (v${b.version}). Tinjau ulang sebelum mengunci.`);
        if (action === 'pay-review') { b.status = 'Direview'; b.reviewer = by; b.history.push([now(), `Direview ${by} · ${anomalies(hr, b.period).length} anomali dicatat`]); return b.id; }
        if (b.status !== 'Direview') throw new Error('Review batch sebelum mengunci.');
        const lines = hr.people.map(p => slip(hr, p.id, b.period)).filter(s => s && !s.excluded);
        b.status = 'Dikunci'; b.approvedAt = now(); b.snapshot = { at: now(), by, lines, unpaid: unpaidKeys(hr, b.period), versions: lines[0]?.versions || {}, sources: sources(hr, b.period).map(s => s.slice(0, 2)), refunds: (hr.f5?.refunds || []).map(r => r.id) };
        b.history.push([now(), `Disetujui & dikunci ${by} · snapshot ${lines.length} slip`]);
        audit(hr, by, 'Kunci payroll', `${b.id} · ${lines.length} slip · THP ${totals(lines).thp}`, { object: 'Payroll', ref: b.id });
        return b.id;
      }
      case 'pay-reset': {
        mgr(); const b = batchOf(hr, input.period || '2611'); if (!b) return null; if (b.status === 'Dikunci') throw new Error('Batch terkunci tidak bisa direset.');
        b.status = 'Draf'; b.version++; b.history.push([now(), `Reset draf v${b.version}`]); audit(hr, by, 'Reset draf payroll', b.id, { object: 'Payroll', ref: b.id }); return b.id;
      }
      case 'pay-mark': {
        /* NV05 v1.0: batch NV04 per Legal Entity memakai aturan pencatatan yang sama (Manager HRD, hanya Locked, bukti BANK-…) */
        if (input.le) {
          mgr(); const b = nv04Batch(hr, String(input.le), input.month, input.year); if (!b) throw new Error('Batch payroll tidak ditemukan.');
          if (b.status !== 'Locked' || !b.snapshot) throw new Error('Status pembayaran hanya untuk payroll Locked (Siap Bayar).');
          const st = { paid: 'Sudah Bayar', failed: 'Gagal', partial: 'Sebagian' }[input.status] || 'Sudah Bayar';
          const ref = String(input.ref || '').trim(); if (!/^BANK-/.test(ref)) throw new Error('Status pembayaran memerlukan referensi bukti bank (BANK-…).');
          const all = b.snapshot.lines.map(l => l.emp); if (input.emp && !all.includes(input.emp)) throw new Error('Karyawan tidak ada di batch ini.');
          b.payments = b.payments || {};
          const emps = input.emp ? [input.emp] : all.filter(e => !b.payments[e] || b.payments[e].status !== 'Sudah Bayar');
          for (const e of emps) b.payments[e] = { status: st, ref, note: input.note || '', at: now(), by };
          b.history.push([now(), `Status pembayaran ${emps.length} slip → ${st} · ${ref} (${by})`]);
          audit(hr, by, 'Status pembayaran', `${b.id} · ${emps.length} slip → ${st} · ${ref}`, { object: 'Payroll', ref: b.id });
          return `${emps.length}`;
        }
        mgr(); const b = batchOf(hr, input.period || '2611'); if (!b || b.status !== 'Dikunci') throw new Error('Status pembayaran hanya untuk batch terkunci (Siap Bayar).');
        const st = { paid: 'Sudah Bayar', failed: 'Gagal', partial: 'Sebagian' }[input.status] || 'Sudah Bayar';
        const ref = String(input.ref || '').trim(); if (!/^BANK-/.test(ref)) throw new Error('Status pembayaran memerlukan referensi bukti bank (BANK-…).');
        const emps = input.emp ? [input.emp] : b.snapshot.lines.map(l => l.emp).filter(e => !b.payments[e] || b.payments[e].status !== 'Sudah Bayar');
        for (const e of emps) b.payments[e] = { status: st, ref, note: input.note || '', at: now(), by };
        audit(hr, by, 'Status pembayaran', `${b.id} · ${emps.length} slip → ${st} · ${ref}`, { object: 'Payroll', ref: b.id });
        return `${emps.length}`;
      }
      case 'adv-request': {
        if (!['hrd', 'hrd-ops'].includes(role)) throw new Error('Akses ditolak.');
        const amount = Number(input.amount); if (!(amount >= 100000 && amount <= 5000000)) throw new Error('Kasbon Rp100.000–Rp5.000.000.');
        const n = Math.max(1, Math.min(6, Number(input.months || 3)));
        const id = `KSB-2611-${String(++f7.seq.ksb).padStart(3, '0')}`; const per = R(amount / n); const ps = ['2611', '2612', '2701', '2702', '2703', '2704'].slice(input.start === '2612' ? 1 : 0);
        f7.advances.push({ id, emp: input.emp, amount, reason: input.reason || 'Kebutuhan pribadi', status: 'Diajukan', schedule: ps.slice(0, n).map((p, k) => ({ id: `${id}-C${k + 1}`, period: p, amount: k === n - 1 ? amount - per * (n - 1) : per })), demo: true });
        return id;
      }
      case 'adv-approve': case 'adv-disburse': {
        mgr(); const a = f7.advances.find(x => x.id === input.id); if (!a) throw new Error('Kasbon tidak ditemukan.');
        if (action === 'adv-approve') { if (a.status === 'Diajukan') { a.status = 'Disetujui'; a.approvedBy = by; } return a.id; }
        if (a.status === 'Dicairkan') return a.id; if (a.status !== 'Disetujui') throw new Error('Setujui kasbon sebelum pencairan.');
        const locked = a.schedule.find(s => batchOf(hr, s.period)?.status === 'Dikunci'); if (locked) throw new Error(`Cicilan ${locked.id} jatuh pada periode terkunci.`);
        a.status = 'Dicairkan'; a.disbursed = TODAY; audit(hr, by, 'Cairkan kasbon', `${a.id} · ${a.schedule.length} cicilan`, { object: 'Payroll', ref: a.id }); return a.id;
      }
      case 'rmb-request': {
        if (!['hrd', 'hrd-ops'].includes(role)) throw new Error('Akses ditolak.');
        const amount = Number(input.amount); if (!(amount > 0 && amount <= 10000000)) throw new Error('Nominal reimburse tidak valid.');
        if (!/\.(pdf|jpe?g|png)$/i.test(String(input.proof || ''))) throw new Error('Bukti PDF/JPG/PNG wajib.');
        const id = `RMB-2611-${String(++f7.seq.rmb).padStart(3, '0')}`; f7.reimburse.push({ id, emp: input.emp, amount, kind: input.kind || 'Operasional', period: '2611', status: 'Diajukan', settledOther: false, proof: input.proof, demo: true }); return id;
      }
      case 'rmb-decide': {
        mgr(); const r = f7.reimburse.find(x => x.id === input.id); if (!r) throw new Error('Reimburse tidak ditemukan.');
        if (input.decision === 'other') { r.settledOther = input.ref || 'Kas kecil'; if (r.status === 'Diajukan') r.status = 'Disetujui'; return r.id; }
        if (r.status !== 'Diajukan') return r.id; r.status = input.decision === 'reject' ? 'Ditolak' : 'Disetujui'; r.by = by;
        if (batchOf(hr, r.period)?.status === 'Dikunci') r.period = '2612';
        return r.id;
      }
      case 'fin-handoff': {
        mgr(); const b = batchOf(hr, input.period || '2611'); if (!b || b.status !== 'Dikunci') throw new Error('Handoff Finance hanya untuk batch terkunci.');
        const key = `JRN-${b.id}`;
        if (b.handoff && ['Terkirim', 'Diterima Finance'].includes(b.handoff.status)) { b.handoff.attempts++; return key; }
        b.handoff = { id: key, status: input.fail === '1' ? 'Gagal kirim' : 'Terkirim', sent: now(), attempts: (b.handoff?.attempts || 0) + 1, ack: null, variance: null, error: input.fail === '1' ? 'Timeout endpoint Finance (simulasi)' : null };
        audit(hr, by, 'Handoff Finance', `${key} · ${b.handoff.status} · percobaan ${b.handoff.attempts}`, { object: 'Payroll', ref: key });
        return key;
      }
      case 'fin-ack': {
        if (!['finance-manager', 'owner'].includes(role)) throw new Error('Penerimaan jurnal oleh Finance Manager.');
        const b = batchOf(hr, input.period || '2611'); if (!b?.handoff || b.handoff.status !== 'Terkirim') throw new Error('Belum ada jurnal terkirim.');
        b.handoff.status = 'Diterima Finance'; b.handoff.ack = now(); b.handoff.variance = Number(input.variance || 0); b.handoff.note = input.note || '';
        audit(hr, by, 'Finance menerima jurnal', `${b.handoff.id} · selisih ${b.handoff.variance}`, { object: 'Payroll', ref: b.handoff.id });
        return b.handoff.id;
      }
      case 'bud-sim': {
        mgr(); const outlet = input.outlet || 'OUT-UBD', n = Math.max(1, Number(input.count || 2)), start = input.start || '2026-12-01', kind = input.kind || 'tambah';
        const sm = Number(start.slice(5, 7)) - 1;
        const thr = batchLines(hr, '2610').filter(l => l.pos === 'POS-THR'), avg = thr.length ? totals(thr).cost / thr.length : 4.2e6;
        const monthly = Array(12).fill(0).map((_, m) => m < sm ? 0 : m === sm ? n * (avg * 0.8 + 750000) : n * avg * (m === sm + 1 ? 0.9 : 1));
        const fullYear = n * avg * 12;
        const id = `SIMB-2611-${String(++f7.seq.sim).padStart(3, '0')}`;
        f7.scenarios.push({ id, outlet, n, start, kind, req: input.req || null, avg, monthly: kind === 'bantuan' ? monthly.map(v => v * 0.25) : monthly, ytd: monthly.reduce((a, b) => a + b, 0) * (kind === 'bantuan' ? 0.25 : 1), fullYear: kind === 'bantuan' ? fullYear * 0.25 : fullYear, assume: kind === 'bantuan' ? ['Bantuan antaroutlet: 25% biaya (transport + insentif) tanpa headcount baru'] : [`Mulai ${start}`, 'Bulan pertama: 80% gaji + Rp750.000 onboarding (seragam, pelatihan)', 'Bulan kedua: ramp-up komisi 90%', `Biaya rata-rata therapist Oktober ${R(avg)}`], status: 'Draf', by, at: now(), demo: true });
        return id;
      }
      case 'bud-sim-approve': {
        mgr(); const s = f7.scenarios.find(x => x.id === input.id); if (!s) throw new Error('Skenario tidak ditemukan.'); if (s.status !== 'Draf') return s.id;
        if (s.kind === 'tambah' && !s.req) throw new Error('Kebutuhan tambah orang perlu Requisition ID F4 sebelum disetujui.');
        s.status = 'Disetujui'; s.approvedBy = by; audit(hr, by, 'Setujui skenario anggaran', `${s.id}${s.req ? ' · ' + s.req : ''}`, { object: 'People Budget', ref: s.id }); return s.id;
      }
      default: return undefined;
    }
  }
  const prev = { ...H.EXT };
  H.EXT.update = (state, hr, action, input, ctx) => { const r = update(state, hr, action, input, ctx); return r !== undefined ? r : prev.update(state, hr, action, input, ctx); };
  H.EXT.purge = (hr) => { prev.purge?.(hr); delete hr.f7; baseCache.clear(); };
  H.EXT.keep = (hr) => { const k = prev.keep?.(hr) || {}; if (hr.f7) k.f7 = { seeded: false, scenarios: hr.f7.scenarios.filter(s => !s.demo) }; return k; };
  H.EXT.ensure = (hr) => { if (hr.f2 && hr.f2.f7) { hr.f7 = hr.f2.f7; delete hr.f2.f7; } prev.ensure?.(hr); ensure(hr); };
  H.EXT.people = (hr, period = '2610') => totals(batchLines(hr, period));
  const REPORTS = { 'Payroll': ['Ringkasan Gaji', 'Ringkasan Gaji per Organisasi', 'Ringkasan Gaji per Komponen', 'Ringkasan Gaji per Karyawan', 'Pembayaran Gaji', 'Payroll Tahun Berjalan (YTD)'], 'PPH 21/26': ['Referensi Data Pajak Pegawai Tetap', 'Bukti Potong Pajak Pegawai Tetap Tahunan', 'Bukti Potong Pajak Pegawai Lepas Tahunan', 'Pajak Bulanan Pegawai Tetap', 'Rekap Bukti Potong Bulanan', 'Rekap Bukti Potong Tahunan'], 'BPJS': ['BPJS Ketenagakerjaan', 'BPJS Kesehatan'], 'Coretax': ['Bukti Pemotongan Bulanan Pegawai Tetap (BPMP)', 'Bukti Pemotongan Final dan Tidak Final Selain Pegawai Tetap (BP21)', 'Bukti Pemotongan PPh Pasal 26 (BP26)', 'Bukti Pemotongan A1 (BPA1)', 'Bukti Pemotongan A2 (BPA2)'] };
  const COA = [['6101', 'Beban Gaji', 'D'], ['6102', 'Beban Tunjangan', 'D'], ['6103', 'Beban Komisi', 'D'], ['6104', 'Beban Lembur', 'D'], ['6105', 'Beban BPJS Perusahaan', 'D'], ['6106', 'Beban Reimburse', 'D'], ['2101', 'Utang Gaji', 'K'], ['2102', 'Utang PPh 21', 'K'], ['2103', 'Utang BPJS', 'K'], ['1104', 'Piutang Karyawan (kasbon)', 'K']];
  function journal(hr, period) {
    const ls = batchLines(hr, period), by = {};
    for (const l of ls) { const cc = l.loc === H.HQ.id ? `HQ-${l.division}` : l.loc; const t = totals([l]); by[cc] = by[cc] || { cc, '6101': 0, '6102': 0, '6103': 0, '6104': 0, '6105': 0, '6106': 0, adj: 0 }; by[cc]['6101'] += t.base + t.adj + t.unp; by[cc]['6102'] += t.allow; by[cc]['6103'] += t.comm; by[cc]['6104'] += t.ot; by[cc]['6105'] += t.employer; by[cc]['6106'] += t.rmb; by[cc].round = (by[cc].round || 0) + (t.gross - t.base - t.adj - t.unp - t.allow - t.comm - t.ot - t.rmb); }
    const t = totals(ls); const debit = t.gross + t.employer, credit = t.thp + t.pph + t.bpjs + t.employer + t.ksb;
    return { id: `JRN-${batchId(period)}`, centers: Object.values(by), debit, credit, lines: [['2101', 'Utang Gaji (THP)', t.thp], ['2102', 'Utang PPh 21', t.pph], ['2103', 'Utang BPJS (karyawan + perusahaan)', t.bpjs + t.employer], ['1104', 'Piutang Karyawan (cicilan kasbon)', t.ksb]], balanced: Math.abs(debit - credit) < 1 };
  }
  return { PERIODS, MONTHS, SEASON, REPORTS, COA, ensure, ruleAt, pphRate, slip, batchOf, batchLines, excluded, totals, anomalies, sources, adjustments, unpaidOf, nextPeriod, commissionLines, activity, baseOf, ledger, budgetYear, ratios, journal, batchId, components, componentSummary, nextComponentId, thrDemo, NV02_HIDDEN, NV02_LOCKED, FLEX, commissionRange, gradeOf, recon, nv03Lines, NV03_RATE_B, MONTHS_ID, payrollRange, nv04State, nv04Eligible, nv04Batch, nv04BatchId, nv04Line, nv04Lines, nv04Totals, nv04Sources, nv04Anomalies, nv04Summary, NV04_FLEX, NV04_STATUS, NV04_LIFE, nv04LeRow, nv04Unmapped, nv04ExportData, NV04_FILE_STATUS, nv05List, nv05Payslip, nv05Bulk, NV05_PAY, employerOf, employersIn };
})();
if (typeof module !== 'undefined') module.exports = HR7;
