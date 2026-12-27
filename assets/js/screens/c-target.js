/* Module C — Strategic Target & Ambidex (NV-10..14). DEMO targets for JAENS Spa & Essence only.
   The Rp125 B group valuation target is OUT of the operational Spa–Essence scope and is never summed here. */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const V = HAWK.views;
  const short = (v) => U.rp(v, { short: true });
  const scopeNote = () => `<div class="alert info">${ui.icon('alert', 16)}<span>Target grup & valuasi JAENS Enterprises (Rp125 M) berada <b>di luar</b> lingkup operasional Spa–Essence dan tidak dijumlahkan ke target, budget, atau AI di aplikasi ini. Semua angka target adalah DEMO.</span></div>`;

  /* ---------- NV-10 Annual Target Planning ----------
     NP-HAWK-FINANCE-ANNUAL-TARGET-010: satu template ringkas untuk FY Histori / Berjalan / Perencanaan.
     Profit = Net Profit (laba bersih). Data kosong = '—' (bukan 0), progress netral. FY dihitung dari tanggal sistem
     (DEMO: U.DEMO_TODAY), tanpa daftar tahun hardcode. Status approval tidak pernah diubah oleh pergantian FY. */
  const DASH = '—';
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const ratio = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null); // BL-21 pembagi 0/kosong → '—'; BL-25 target < 0 tetap dihitung & ditampilkan (Aji, 2026-12-09)
  const pctT = (r, d = 2) => (r === null ? DASH : U.pct(r, d).replace(/,0+%$/, '%')); // 82% · 77,78%
  const ppT = (g) => (g === null ? DASH : (g > 0 ? '+' : '') + U.num(g * 100, 2) + ' pp');
  const curFY = () => +String(U.DEMO_TODAY).slice(0, 4); // produksi: tahun sistem (Asia/Makassar) — TO VERIFY INT-04
  const fyCat = (y, cur) => (y < cur ? 'Histori' : y === cur ? 'Berjalan' : 'Perencanaan');
  let seedActuals = null;
  const actualsOf = (s) => s.targetActuals || (seedActuals = seedActuals || HAWK.seed().targetActuals || []); // state demo lama tanpa field ini
  const perf = (t, a) => {
    const R = t ? t.revenue : null, P = t ? t.profit : null;
    const aR = a && isNum(a.revenue) ? a.revenue : null, aP = a && isNum(a.netProfit) ? a.netProfit : null;
    const rem = (T, A) => (A === null || !isNum(T) ? null : Math.max(0, T - A)); // BL-08/09/20/22; BL-25 target ≤ 0 tetap ditampilkan
    const remR = rem(R, aR), remP = rem(P, aP);
    const tm = ratio(P, R), am = aR !== null && aP !== null ? ratio(aP, aR) : null; // BL-11/12/26
    return { R, P, aR, aP, achR: aR === null ? null : ratio(aR, R), achP: aP === null ? null : ratio(aP, P), remR, remP, remRp: remR === null ? null : ratio(remR, R), remPp: remP === null ? null : ratio(remP, P), tm, am, gap: tm !== null && am !== null ? am - tm : null };
  };
  const pbar = (r, expected) => (r === null
    ? `<div class="bar neutral" title="Data belum tersedia" aria-label="Data belum tersedia"></div>`
    : ui.bar(Math.max(0, r), r < 0 ? 'bad' : r >= expected ? 'ok' : 'warn')); // BL-23/24: maks 100%, tidak negatif
  const nomPct = (v, r) => (v === null ? DASH : `${short(v)} <span class="muted">·</span> ${pctT(r)}`);
  /* BUDGET7P-001 T3: Retail hanya dikirim bila diubah; jika tidak, porsi Service/Retail mengikuti total baru */
  const retailOf = (ctx, id) => {
    const el = document.getElementById('tg-t-' + id);
    const t = ctx.s.targets.find((x) => x.id === id);
    return el && t && +el.value !== t.retail ? { retail: +el.value } : {};
  };
  V[10] = {
    render(ctx) {
      const { s, L } = ctx;
      const cur = curFY();
      const acts = actualsOf(s);
      const years = U.uniq([...s.targets.map((t) => t.fy), ...acts.map((a) => a.fy), cur, cur + 1]).filter((y) => y >= cur || s.targets.some((t) => t.fy === y) || acts.some((a) => a.fy === y)).sort((x, y) => x - y);
      const fy = years.includes(+L.fy) ? +L.fy : cur;
      const bus = U.uniq(s.targets.map((t) => t.bu));
      const tg = (y, bu) => s.targets.find((t) => t.fy === y && t.bu === bu) || null;
      const ac = (bu) => acts.find((a) => a.fy === fy && a.bu === bu) || null;
      const editable = (t) => ['DRAFT', 'REVISION'].includes(t.status) && ctx.can('target.save');
      const months = (a) => { const m = /–(\w+)/.exec((a && a.period) || ''); const i = m ? U.BULAN.findIndex((x) => x.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 3))) : -1; return i >= 0 ? i + 1 : 12; };
      const cards = bus.map((bu) => {
        const t = tg(fy, bu), pv = tg(fy - 1, bu), a = ac(bu), k = perf(t, a);
        const grR = t && pv ? ratio(t.revenue - pv.revenue, pv.revenue) : null, grP = t && pv ? ratio(t.profit - pv.profit, pv.profit) : null; // BL-03
        const exp = months(a) / 12;
        const big = (v, id) => (t && editable(t) ? `<input class="inp" type="number" id="${id}" value="${v}" aria-label="${id.startsWith('tg-r') ? 'Target revenue' : 'Target net profit'}">` : `<b class="tg-big">${v === null ? DASH : short(v)}</b>`);
        const row = (lbl, r, p, cls = '') => `<tr class="${cls}"><th scope="row">${lbl}</th><td>${r}</td><td>${p}</td></tr>`;
        return `<div class="card tg-card" data-bu="${bu}"><div class="card-head"><h3>${esc(S.orgName(s, bu))} · FY${fy}</h3><span class="r">${t ? ui.status(t.status) : '<span class="badge">Belum ada target</span>'}</span></div>
          <table class="tg-tbl"><thead><tr><th>Keterangan</th><th>Revenue (Rp)</th><th>Net Profit (Rp)</th></tr></thead><tbody>
          ${row('Annual Target', big(k.R, 'tg-r-' + (t ? t.id : bu)), big(k.P, 'tg-p-' + (t ? t.id : bu)), 'tg-main')}
          ${t && isNum(t.retail) ? `${row('— Revenue Service', `<b>${short(t.revenue - t.retail)}</b>`, '', 'tg-split')}${row('— Revenue Retail', editable(t) ? `<input class="inp" type="number" min="0" id="tg-t-${t.id}" value="${t.retail}" aria-label="Target revenue retail">` : `<b>${short(t.retail)}</b>`, '', 'tg-split')}` : ''}
          ${row('Target Growth vs FY' + (fy - 1), pctT(grR, 1), pctT(grP, 1))}
          ${row('Realisasi YTD' + (a && a.period ? ' (' + esc(a.period) + ')' : ''), nomPct(k.aR, k.achR), nomPct(k.aP, k.achP))}
          ${row('Remaining Target', nomPct(k.remR, k.remRp), nomPct(k.remP, k.remPp))}
          ${row('Progress', pbar(k.aR === null ? null : k.achR, exp), pbar(k.aP === null ? null : k.achP, exp), 'tg-prog')}
          </tbody></table>
          <div class="tg-margin"><b>Net Profit Margin</b> <span>Target: <b>${pctT(k.tm)}</b></span> <span>Actual: <b>${pctT(k.am)}</b>${k.gap !== null ? ` <span class="${k.gap < 0 ? 'bad-t' : 'ok-t'}">(${ppT(k.gap)})</span>` : ''}</span></div>
          <dl class="kv" style="margin-top:6px"><dt>Budget terkait</dt><dd>${(s.budgets.filter((b) => b.fy === fy && b.bu === bu).map((b) => `<button class="link" data-nav="15" data-q='${esc(JSON.stringify({ b: b.id }))}'>${b.id}</button>`).join(' ')) || DASH}</dd></dl>
          ${t ? `<div class="row" style="justify-content:flex-end;margin-top:10px">${editable(t) ? `<button class="btn ghost sm" data-a="save" data-p="${t.id}">Simpan</button>` : ''}${t.status === 'DRAFT' && ctx.can('target.submit') ? `<button class="btn sm" data-a="submit" data-p="${t.id}">Ajukan ke Owner</button>` : ''}${t.status === 'SUBMITTED' && ctx.can('target.approve') ? `<button class="btn sm bad" data-a="rej" data-p="${t.id}">Kembalikan</button><button class="btn sm ok" data-a="ok" data-p="${t.id}">Setujui</button>` : ''}${t.status === 'SUBMITTED' && !ctx.can('target.approve') ? '<span class="badge warn">Menunggu Owner</span>' : ''}</div>` : ''}</div>`;
      });
      /* Summary: BL-14..19, BL-29 margin = total NP ÷ total revenue, BL-30 data parsial tetap ditampilkan + catatan (Aji, 2026-12-09) */
      const list = bus.map((bu) => tg(fy, bu));
      const allT = list.length && list.every(Boolean);
      const sumT = (f) => (allT ? U.sum(list, f) : null);
      const aList = bus.map(ac);
      const sameP = aList.every((a) => a && a.period === aList[0].period);
      const allA = aList.length && aList.every((a) => a && isNum(a.revenue) && isNum(a.netProfit)) && sameP;
      const tR = sumT((t) => t.revenue), tP = sumT((t) => t.profit);
      const avR = aList.filter((a) => a && isNum(a.revenue)), avP = aList.filter((a) => a && isNum(a.netProfit));
      const aR = avR.length ? U.sum(avR, (a) => a.revenue) : null, aP = avP.length ? U.sum(avP, (a) => a.netProfit) : null;
      const avM = aList.filter((a) => a && isNum(a.revenue) && isNum(a.netProfit));
      const tM = ratio(tP, tR), aM = avM.length ? ratio(U.sum(avM, (a) => a.netProfit), U.sum(avM, (a) => a.revenue)) : null, gM = tM !== null && aM !== null ? aM - tM : null;
      const partial = !allA && aList.some(Boolean);
      const incl = bus.map((bu, i) => `${esc(S.orgName(s, bu))} (${aList[i] ? esc(aList[i].period) : 'belum ada data'})`).join(', ');
      const sc = (cls, color, nm, tv, av) => `<div class="p7 ${cls}" style="--pc:${color}"><div class="nm">${nm}</div><div class="tg-sum"><span class="muted">Target</span><b>${tv}</b><span class="muted">Actual</span><b>${av}</b></div></div>`;
      return `<div class="stack">${scopeNote()}
        <div class="card"><div class="row"><label class="small muted" for="tg-fy">Financial Year</label><select class="inp" id="tg-fy" data-ch="fy" style="max-width:240px">${years.map((y) => `<option value="${y}" ${y === fy ? 'selected' : ''}>FY${y} (${fyCat(y, cur)})</option>`).join('')}</select><span class="tiny muted">Berlaku untuk kartu Spa, Essence & ringkasan · Data DEMO</span></div></div>
        <div class="grid g2">${cards.join('')}</div>
        <div class="card" id="tg-summary"><h3>Ringkasan Spa + Essence FY${fy}</h3><div class="grid g3">
          ${sc('tg-s-rev', '#0f9d8a', 'Revenue', tR === null ? DASH : short(tR), aR === null ? DASH : nomPct(aR, ratio(aR, tR)))}
          ${sc('tg-s-np', '#22a355', 'Net Profit (P7 — hasil)', tP === null ? DASH : short(tP), aP === null ? DASH : nomPct(aP, ratio(aP, tP)))}
          ${sc('tg-s-mg', '#c99a2e', 'Net Profit Margin', pctT(tM), aM === null ? DASH : `${pctT(aM)}${gM !== null ? ` <span class="${gM < 0 ? 'bad-t' : 'ok-t'}">(${ppT(gM)})</span>` : ''}`)}
        </div>${partial ? `<p class="tiny warn-t tg-partial" style="margin:8px 0 0">Actual sementara, data realisasi belum lengkap / periode berbeda: ${incl}.</p>` : ''}<p class="tiny muted" style="margin:8px 0 0">Target turun ke driver (NV-11) dan budget 7P (NV-15). Validasi: profit &lt; revenue; target yang disetujui hanya berubah lewat revisi. Realisasi Net Profit dari P&amp;L ${ui.intBadge('TO VERIFY')} · <span class="mono">target.*</span> ${ui.intBadge('NEW INTEGRATION REQUIRED')}</p></div></div>`;
    },
    actions: {
      save(el, ctx) {
        const id = el.dataset.p;
        ctx.act('target.save', { id, revenue: +ctx.val('tg-r-' + id), profit: +ctx.val('tg-p-' + id), ...retailOf(ctx, id) }, 'Target disimpan');
      },
      submit(el, ctx) {
        const id = el.dataset.p;
        const t = ctx.s.targets.find((x) => x.id === id);
        if (document.getElementById('tg-r-' + id)) {
          const r = HAWK.api.call('target.save', { id, revenue: +ctx.val('tg-r-' + id), profit: +ctx.val('tg-p-' + id), ...retailOf(ctx, id) }, ctx.user);
          if (!r.ok) return ui.toast(r.error.message, 'bad', 'target.save · ' + r.error.code);
        }
        ctx.act('target.submit', { id: t.id }, 'Target diajukan ke Owner');
      },
      ok(el, ctx) {
        ctx.act('target.approve', { id: el.dataset.p, decision: 'APPROVE' }, 'Target disetujui');
      },
      rej(el, ctx) {
        ctx.act('target.approve', { id: el.dataset.p, decision: 'REJECT' }, 'Target dikembalikan ke draft');
      },
      fy(el, ctx) {
        ctx.L.fy = +el.value;
        ctx.rerender();
      },
    },
  };

  /* ---------- NV-11 BU Business Driver Tree & KPI ---------- */
  V[11] = {
    render(ctx) {
      const { s, L } = ctx;
      const bu = L.bu || 'BU-SPA';
      const t = s.targets.find((x) => x.fy === 2026 && x.bu === bu);
      const d = s.drivers.filter((x) => x.bu === bu);
      const fmt = (x, v) => (x.unit === '%' ? U.pct(v) : x.unit === 'Rp' ? U.rp(v) : U.num(v, 1) + ' ' + x.unit);
      const ach = (x) => (x.lowerBetter ? x.target / x.actual : x.actual / x.target);
      const box = (x) => `<div class="p7" style="--pc:${ach(x) >= 1 ? '#22a355' : ach(x) >= 0.95 ? '#f08a24' : '#d14343'}"><div class="nm">${esc(x.name)}</div><div class="v" style="font-size:15px">${fmt(x, x.actual)}</div><div class="tiny muted">target ${fmt(x, x.target)} · ${U.pct(ach(x))}</div></div>`;
      const tree = bu === 'BU-SPA'
        ? `<div class="tree"><ul><li><span class="node"><b>Revenue Spa</b> ${short(t.revenue)} target</span><ul><li><span class="node">× Jumlah tamu</span><ul><li>${box(d[0])}</li><li>${box(d[2])}</li><li>${box(d[4])}</li></ul></li><li><span class="node">× Rata-rata nilai transaksi</span><ul><li>${box(d[1])}</li></ul></li></ul></li><li><span class="node"><b>Biaya Product (7P)</b></span><ul><li>${box(d[3])}</li></ul></li></ul></div>`
        : `<div class="tree"><ul><li><span class="node"><b>Revenue Essence</b> ${short(t.revenue)} target</span><ul><li>${box(d[0])}</li><li>${box(d[1])}</li></ul></li><li><span class="node"><b>Biaya Product (7P)</b></span><ul><li>${box(d[2])}</li></ul></li></ul></div>`;
      return `<div class="stack"><div class="card"><div class="row"><select class="inp" style="max-width:220px" data-ch="bu" aria-label="BU"><option value="BU-SPA" ${bu === 'BU-SPA' ? 'selected' : ''}>JAENS Spa</option><option value="BU-ESS" ${bu === 'BU-ESS' ? 'selected' : ''}>JAENS Essence</option></select><span class="small muted">Driver bulanan rata-rata 2026 · DEMO</span><button class="btn sm ghost" style="margin-left:auto" data-nav="59">Analitik 7P (NV-59)</button></div></div>
        <div class="grid g-2-1"><div class="card"><h3>Pohon driver</h3>${tree}</div><div class="card"><h3>KPI target</h3>${ui.table([{ h: 'Driver', f: (x) => esc(x.name) }, { h: 'Target', num: true, f: (x) => fmt(x, x.target) }, { h: 'Aktual', num: true, f: (x) => fmt(x, x.actual) }, { h: '', f: (x) => `<span class="badge ${ach(x) >= 1 ? 'ok' : ach(x) >= 0.95 ? 'warn' : 'bad'}">${U.pct(ach(x))}</span>` }], d)}<p class="tiny muted" style="margin:8px 0 0">Driver menghubungkan target revenue/profit ke perilaku operasional yang dapat dipengaruhi supervisor & head of division.</p></div></div></div>`;
    },
    actions: {
      bu(el, ctx) {
        ctx.L.bu = el.value;
        ctx.rerender();
      },
    },
  };

  /* ---------- NV-12 Operational vs Innovation Portfolio ---------- */
  V[12] = {
    render(ctx) {
      const { s } = ctx;
      const pr = s.projects.filter((p) => p.status !== 'REJECTED');
      const tot = (type) => U.sum(pr.filter((p) => p.type === type), (p) => p.capex + p.opex);
      const all = tot('OPERATIONAL') + tot('INNOVATION') || 1;
      const col = (type) => `<div class="card"><div class="card-head"><h3>${type === 'OPERATIONAL' ? 'Operational — exploit' : 'Innovation — explore'}</h3><span class="r"><span class="badge ${type === 'OPERATIONAL' ? 'info' : 'violet'}">${U.pct(tot(type) / all)}</span></span></div>${pr.filter((p) => p.type === type).map((p) => `<div class="itemcard" style="margin-bottom:8px"><div style="flex:1">${ui.id(p.id)} <b class="small">${esc(p.name)}</b><div class="tiny muted">${esc(S.orgName(s, p.bu))} · capex ${short(p.capex)} · opex ${short(p.opex)}${p.irr ? ' · IRR ' + U.pct(p.irr) : ''}${p.payback ? ' · payback ' + p.payback + ' bln' : ''}</div></div>${ui.status(p.status)}</div>`).join('') || ui.empty('—')}</div>`;
      return `<div class="stack"><div class="grid g4 keep2">${ui.kpi('Portofolio aktif', pr.length, 'proyek', 'g-gold', 'target')}${ui.kpi('Operational', short(tot('OPERATIONAL')), 'capex + opex', 'g-blue', 'home')}${ui.kpi('Innovation', short(tot('INNOVATION')), 'capex + opex', 'g-violet', 'ai')}${ui.kpi('Rasio Innovation', U.pct(tot('INNOVATION') / all), 'acuan DEMO 20–35%', '', 'budget')}</div>
        <div class="grid g2">${col('OPERATIONAL')}${col('INNOVATION')}</div>
        <div class="card"><h3>Keseimbangan ambidextrous</h3><div class="segbar" style="height:14px"><i style="width:${(tot('OPERATIONAL') / all) * 100}%;background:#2f6fde"></i><i style="width:${(tot('INNOVATION') / all) * 100}%;background:#8b5cf6"></i></div><p class="tiny muted" style="margin:8px 0 0">Stream Operational/Innovation juga dicatat per baris budget (NV-19). Klik ID proyek untuk detail; usulan baru di NV-13, keputusan di NV-14.</p></div></div>`;
    },
  };

  /* ---------- NV-13 Strategic Project & Investment Proposal ---------- */
  V[13] = {
    render(ctx) {
      const { s } = ctx;
      const mine = s.projects.filter((p) => p.status === 'PROPOSED' || p.owner === ctx.user.id);
      return `<div class="grid g-1-2"><div class="card"><h3>${ui.icon('plus', 16)} Usulan proyek / investasi</h3>${ctx.can('project.propose') ? `<div class="stack"><div class="field"><label>Nama proyek *</label><input class="inp" id="pj-name" placeholder="Contoh: Spa Canggu — cabang baru"></div>
        <div class="grid g2"><div class="field"><label>BU</label><select class="inp" id="pj-bu">${S.bus(s).filter((b) => b.type === 'BU').map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div><div class="field"><label>Tipe</label><select class="inp" id="pj-type"><option value="OPERATIONAL">Operational</option><option value="INNOVATION">Innovation</option></select></div></div>
        <div class="grid g2"><div class="field"><label>Capex (Rp) *</label><input class="inp" type="number" id="pj-capex" value="250000000"></div><div class="field"><label>Opex tahunan (Rp)</label><input class="inp" type="number" id="pj-opex" value="30000000"></div></div>
        <div class="grid g2"><div class="field"><label>Payback (bulan)</label><input class="inp" type="number" id="pj-pb" value="24"></div><div class="field"><label>IRR (mis. 0,2)</label><input class="inp" type="number" step="0.01" id="pj-irr" value="0.2"></div></div>
        <button class="btn block" data-a="propose">Ajukan ke Owner</button><p class="tiny muted">Rantai AR-12: BU Manager → Owner. Proyek disetujui → CAPEX masuk budget FY berikut & kapitalisasi di NV-56.</p></div>` : '<p class="small muted">Role ini tidak dapat mengajukan proyek.</p>'}</div>
        <div class="card"><h3>Usulan & proyek saya</h3>${ui.table([{ h: 'Proyek', f: (p) => `${ui.id(p.id)} <b class="small">${esc(p.name)}</b>` }, { h: 'Tipe', f: (p) => (p.type === 'INNOVATION' ? '<span class="badge violet">Innovation</span>' : '<span class="badge info">Operational</span>') }, { h: 'Capex', num: true, f: (p) => short(p.capex) }, { h: 'IRR', num: true, f: (p) => (p.irr ? U.pct(p.irr) : '—') }, { h: 'Status', f: (p) => ui.status(p.status) }], mine, { empty: 'Belum ada usulan.' })}<p class="tiny muted" style="margin:8px 0 0">IRR & payback adalah input pengusul (estimasi) — bukan hasil AI. <span class="mono">project.propose</span> ${ui.intBadge('NEW INTEGRATION REQUIRED')}</p></div></div>`;
    },
    actions: {
      propose(el, ctx) {
        ctx.act('project.propose', { name: ctx.val('pj-name').trim(), bu: ctx.val('pj-bu'), type: ctx.val('pj-type'), capex: +ctx.val('pj-capex'), opex: +ctx.val('pj-opex'), payback: +ctx.val('pj-pb'), irr: +ctx.val('pj-irr') }, (p) => `${p.id} diajukan — menunggu keputusan Owner (NV-14)`);
      },
    },
  };

  /* ---------- NV-14 Investment Approval, Milestone & Progress ---------- */
  V[14] = {
    render(ctx) {
      const { s, L } = ctx;
      const props = s.projects.filter((p) => p.status === 'PROPOSED');
      const run = s.projects.filter((p) => ['APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(p.status));
      L.pg = L.pg || {};
      return `<div class="stack"><div class="card"><h3>Menunggu keputusan investasi (${props.length})</h3>${ui.table([{ h: 'Proyek', f: (p) => `${ui.id(p.id)} <b class="small">${esc(p.name)}</b><div class="tiny muted">${esc(S.orgName(s, p.bu))} · diajukan ${esc(S.userName(s, p.owner))}</div>` }, { h: 'Capex', num: true, f: (p) => U.rp(p.capex) }, { h: 'Opex / thn', num: true, f: (p) => U.rp(p.opex) }, { h: 'Payback', num: true, f: (p) => (p.payback ? p.payback + ' bln' : '—') }, { h: 'IRR', num: true, f: (p) => (p.irr ? U.pct(p.irr) : '—') }, { h: '', f: (p) => (ctx.can('project.decide') ? `<button class="btn sm bad" data-a="no" data-p="${p.id}">Tolak</button> <button class="btn sm ok" data-a="yes" data-p="${p.id}">Setujui</button>` : '<span class="badge warn">Menunggu Owner</span>') }], props, { empty: 'Tidak ada usulan menunggu.' })}</div>
        ${run.map((p) => `<div class="card"><div class="card-head"><h3>${ui.id(p.id)} ${esc(p.name)}</h3><span class="r">${ui.status(p.status)}</span></div>${ui.stepper(['Diusulkan', 'Disetujui', 'Berjalan', 'Selesai'], { APPROVED: 1, IN_PROGRESS: 2, COMPLETED: 4 }[p.status])}
          ${ui.table([{ h: 'Milestone', f: (m) => esc(m.name) }, { h: 'Due', f: (m) => U.date(m.due) }, { h: 'Progres', f: (m, i) => (ctx.can('project.milestone') && p.status !== 'COMPLETED' ? `<div class="row" style="flex-wrap:nowrap"><input type="range" min="0" max="100" step="5" value="${Math.round(m.progress * 100)}" data-in="pg" data-k="${p.id}|${i}" aria-label="Progres"><span class="small" id="pgv-${p.id}-${i}">${Math.round(m.progress * 100)}%</span></div>` : `<div style="min-width:120px">${ui.bar(m.progress, m.status === 'AT_RISK' ? 'bad' : 'ok')}</div>`) }, { h: 'Status', f: (m) => ui.status(m.status) }, { h: '', f: (m, i) => (ctx.can('project.milestone') && p.status !== 'COMPLETED' ? `<button class="btn sm ghost" data-a="ms" data-p="${p.id}" data-i="${i}">Simpan</button>` : '') }], p.milestones)}
          <p class="tiny muted" style="margin:8px 0 0">Capex ${U.rp(p.capex)} → saat selesai dikapitalisasi sebagai aset (NV-56)${p.status === 'COMPLETED' ? ' · ' + s.assets.filter((a) => a.source === p.id).map((a) => ui.id(a.id)).join(' ') : ''}.</p></div>`).join('')}</div>`;
    },
    actions: {
      yes(el, ctx) {
        ctx.act('project.decide', { id: el.dataset.p, decision: 'APPROVE' }, 'Investasi disetujui — milestone awal dibuat');
      },
      no(el, ctx) {
        ctx.act('project.decide', { id: el.dataset.p, decision: 'REJECT' }, 'Investasi ditolak');
      },
      pg(el, ctx) {
        ctx.L.pg[el.dataset.k] = +el.value;
        const [pid, i] = el.dataset.k.split('|');
        const lab = document.getElementById(`pgv-${pid}-${i}`);
        if (lab) lab.textContent = el.value + '%';
      },
      ms(el, ctx) {
        const k = el.dataset.p + '|' + el.dataset.i;
        const p = ctx.s.projects.find((x) => x.id === el.dataset.p);
        const v = ctx.L.pg[k] !== undefined ? ctx.L.pg[k] : p.milestones[+el.dataset.i].progress * 100;
        ctx.act('project.milestone', { id: el.dataset.p, index: +el.dataset.i, progress: v / 100 }, 'Progres milestone diperbarui');
      },
    },
  };
})();
