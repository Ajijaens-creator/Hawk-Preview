/* HAWK Operational · module "analytics" — diadaptasi dari paket Owner A02 v1.2 (tools/ops-from-prototype.py). DATA DEMO / SIMULASI. */
(function () {
  'use strict';
  const H = window.OPX;
  const A = H.analytics;
  const E = H.escape;
  const palette = ['#075322', '#e4a250', '#b84442', '#b3c567', '#80a862', '#ab6407', '#5d8e99', '#a78ab8'];
  const icons = {revenue:'chart',pnl:'wallet',capacity:'bed',waste:'box',reviews:'chat',satisfaction:'star',retention:'users',complaints:'alert',tripadvisor:'star',maintenance:'settings',grading:'checklist',competency:'users',grooming:'shield',process:'file'};
  const names = {
    revenue:'Revenue Overview',pnl:'Profit & Loss',capacity:'Capacity & Productivity',waste:'Waste & Accuracy',reviews:'Customer Review',satisfaction:'Customer Satisfaction',retention:'Rebooking Customer',complaints:'Handling Complain',tripadvisor:'Tripadvisor Performance',maintenance:'Maintenance Performance',grading:'Grading FO',competency:'Team Competency',grooming:'Grooming Karyawan',process:'Bisnis Proses'
  };
  function def(id) { return (A.definitions || []).find(d=>d.id===id) || (A.definitions || [])[0]; }
  function visibleDefs() { return A.visibleDefinitions?A.visibleDefinitions():(A.definitions||[]); }
  function idNow() { const ds=visibleDefs();return ds.find(d=>d.id===H.ui.analyticsId)?.id || ds[0]?.id || 'revenue'; }
  function attr(id,widget,extra='') { return `data-id="${E(id)}" data-widget="${E(widget||'')}" ${extra}`; }
  function format(v,u) { return v===null || v===undefined || !Number.isFinite(Number(v))?'—':A.format(v,u); }
  function short(v,u) {
    if(v===null || v===undefined || !Number.isFinite(Number(v))) return '—';
    const n=Number(v), abs=Math.abs(n), sign=n<0?'−':'';
    if(u==='currency') return abs>=1e9?`${sign}${(abs/1e9).toLocaleString('id-ID',{maximumFractionDigits:1})} M`:abs>=1e6?`${sign}${(abs/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})} jt`:abs>=1e3?`${sign}${(abs/1e3).toLocaleString('id-ID',{maximumFractionDigits:1})} rb`:format(v,u);
    if(abs>=1000 && u!=='percent')return `${sign}${(abs/1000).toLocaleString('id-ID',{maximumFractionDigits:1})}k`;
    return format(v,u);
  }
  function axisLabel(text){const t=String(text??'');return /^\d{4}-\d{2}-\d{2}$/.test(t)?dateLabel(t).replace(' 2026',''):t;}
  function label(text,len=22) {const t=String(text??'');return t.length>len?t.slice(0,len-1)+'…':t;}
  function colour(series,i){return /^#[0-9a-f]{3,8}$/i.test(series.color||'')?series.color:palette[i%palette.length];}
  function valid(v){return v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));}
  function num(v){return valid(v)?Number(v):0;}
  function outlineAction(action,text,id,widget,icon='arrow'){return `<button class="an-text-action" data-act="${action}" ${attr(id,widget)}>${H.icon(icon,14)} ${E(text)}</button>`;}
  function schemaTag(d) {
    if(d.sourceMode==='integrated')return 'Sumber engine · demo';
    if(d.sourceMode==='mixed')return 'Integrasi + input tim';
    return 'Input tim + verifikasi';
  }
  function dateLabel(date) { if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return date||'—';return new Date(date+'T12:00:00+08:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Makassar'}); }
  function directionNote(card) {
    return card.direction==='lower'?'Nilai lebih kecil lebih baik':card.direction==='higher'?'Nilai lebih tinggi lebih baik':card.direction==='range'?'Dinilai dalam rentang sehat':'Metrik konteks / komposisi';
  }
  function cardHTML(card,id,index) {
    if(card.shiftExec)return shiftCardHTML(card,id);/* NP-022 */
    const isMoney=card.unit==='currency';
    const custom=A.classifyMetric?A.classifyMetric(card,id):null;
    const target=card.fixedStandard?`Standar: ${card.fixedStandard.target}%`:card.target===null || card.target===undefined?'Standar belum ditetapkan':`Acuan demo ${format(card.target,card.unit)}`;
    return `<button type="button" class="an-kpi" data-act="analytics-detail" ${attr(id,card.key)} aria-label="Detail ${E(card.label)}">
      <span class="an-kpi-label">${E(card.label)}</span><span class="an-kpi-main"><span class="an-kpi-icon ${(card.iconWarm??index%2)?'warm':''}">${H.icon(isMoney?'wallet':card.unit==='percent'?'target':icons[id],24)}</span><span><strong>${isMoney?'<small>Rp</small> ':''}${E(isMoney?short(card.value,card.unit):card.display||format(card.value,card.unit))}</strong>${H.kpiChange?H.kpiChange(card):''}<span class="an-kpi-sub">${E(card.note||directionNote(card))}</span></span></span>
      <span class="an-kpi-foot">${card.fixedStandard?`<span>${E(target)}</span>${H.badge(card.fixedStandard.label,card.fixedStandard.tone)}`:`<span>${E(custom?.label||target)}</span>`}${H.icon('arrow',13)}</span>
    </button>`;
  }
  /* NP-HAWK-OP-DASHBOARD-022: scorecard OPENING / CLOSING SHIFT EXECUTION (opt-in card.shiftExec). Urutan: judul, persentase (paling
     menonjol), perubahan pp vs periode lalu (▲ hijau / ▼ merah / ■ netral 0,0 / N/A netral), "x dari y shift tereksekusi", Target: 100%.
     Warna aksen (hijau/emas) hanya penanda jenis shift, bukan status capaian. */
  function shiftCardHTML(card,id){
    const x=card.shiftExec,ch=card.change,na=card.value===null||card.value===undefined;
    const pct=na?'N/A':Number(card.value).toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
    const cmp=!na&&ch?(()=>{const d=ch.delta,cls=d>0?'good':d<0?'bad':'flat',num=Math.abs(d).toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1});return `<span class="an-kpi-change an-sc-change ${cls}" data-delta="${E(String(d))}">${d>0?'▲ +':d<0?'▼ −':'■ '}${num} pp vs periode lalu</span>`;})():`<span class="an-kpi-change an-sc-change flat na" data-delta="">N/A vs periode lalu</span>`;
    const cnt=na?'N/A':`${x.executed.toLocaleString('id-ID')} dari ${x.eligible.toLocaleString('id-ID')} shift tereksekusi`;
    return `<button type="button" class="an-kpi an-sc-card" data-act="analytics-detail" ${attr(id,card.key)} data-shift="${E(x.shift)}" style="--an-sc-accent:${E(x.accent)}" aria-label="Detail ${E(card.label)}">
      <span class="an-kpi-label">${E(card.label)}</span><span class="an-kpi-main"><span class="an-kpi-icon an-sc-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="an-sc-clipboard"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4"/><path d="m8.5 13 2.5 2.5 4.5-5"/></svg></span><span><strong class="an-sc-value">${E(pct)}</strong>${cmp}<span class="an-kpi-sub an-sc-count">${E(cnt)}</span></span></span>
      <span class="an-kpi-foot"><span class="an-sc-target">Target: 100%</span>${H.icon('arrow',13)}</span>
    </button>`;
  }
  /* NP-HAWK-OP-CUSTOMER-REVIEW-001: kartu berkelompok, opt-in lewat model.cardGroups (saat ini hanya Customer Review).
     Dashboard tanpa cardGroups tetap memakai cardHTML/.an-kpis di atas. Drill-down Detail tetap lewat analytics-detail. */
  const groupIcons={'':'chat','-rating':'star','-satisfied':'check','-dissatisfied':'alert','-target':'target'};
  function groupCardHTML(card,id,group) {
    const suffix=card.key.slice(group.length),isTarget=suffix==='-target';
    const status=isTarget?(card.achieved===true?'achieved':card.achieved===false?'not-achieved':'na'):'';
    const main=card.display!==undefined?card.display:card.value===null||card.value===undefined?'N/A':format(card.value,card.unit);
    const foot=isTarget?'Maximum '+card.display:card.direction==='lower'?'Lower is better':'Higher is better';
    return `<button type="button" class="an-kpi an-kpi-review${card.tone==='good'?' an-kpi-good':''}${isTarget?' an-kpi-target '+status:''}" data-act="analytics-detail" ${attr(id,card.key)} aria-label="Detail ${E(card.label)} ${E(group)}">
      <span class="an-kpi-label">${E(card.label)}</span><span class="an-kpi-main"><span class="an-kpi-icon ${suffix==='-dissatisfied'?'warm':''}">${H.icon(groupIcons[suffix]||'chart',22)}</span><span><strong>${E(main)}</strong>${isTarget?`<span class="an-kpi-status ${status}">${E(card.note)}</span>`:`<span class="an-kpi-sub">${E(card.note||'')}</span>`}</span></span>
      <span class="an-kpi-foot"><span>${E(foot)}</span>${H.icon('arrow',13)}</span>
    </button>`;
  }
  function groupedCardsHTML(model,id) {
    return `<div class="an-kpi-groups">${model.cardGroups.map(g=>`<section class="an-kpi-group" data-group="${E(g.id)}" aria-label="${E(g.title)}"><h3 class="an-kpi-group-title">${E(g.title)}</h3><div class="an-kpi-row">${model.cards.filter(c=>c.group===g.id).map(c=>groupCardHTML(c,id,g.id)).join('')}</div></section>`).join('')}</div>`;
  }
  function emptyChart() {return '<div class="an-empty-chart"><span class="an-empty-icon">'+H.icon('chart',28)+'</span><strong>Belum ada data terverifikasi</strong><p>Ubah periode atau tinjau sumber data. Data kosong tidak dihitung sebagai nol.</p></div>';}
  function chartHasValues(c){return c.categories?.length && c.series?.some(s=>s.values?.some(v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))));}
  function legend(c,id) {
    if(c.type==='donut') return '';
    return `<div class="an-chart-legend">${(c.series||[]).map((s,i)=>`<button class="an-legend-item" data-act="analytics-detail" ${attr(id,c.id,`data-series="${E(s.name)}"`)}><i style="background:${colour(s,i)}"></i>${E(s.name)}</button>`).join('')}</div>`;
  }
  /* NP-HAWK-OP-REVENUE-001 · varian opt-in (c.variant==='category'), hanya dipakai Diagram 02 Revenue Category.
     Donut lain tetap memakai jalur bawaan di bawah. Nilai negatif tidak di-clamp diam-diam: tampil apa adanya + peringatan. */
  function categoryDonut(c,id){
    const raw=(c.series?.[0]?.values||[]).map(v=>valid(v)?num(v):null),total=raw.reduce((a,b)=>a+(b===null?0:b),0);
    const negatives=raw.map((v,i)=>v!==null&&v<0?c.categories[i]:null).filter(Boolean),drawTotal=raw.reduce((a,b)=>a+(b>0?b:0),0);
    const color=i=>c.colors?.[i]||palette[i%palette.length],share=v=>v===null||!(total>0)?'—':(v/total*100).toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
    let offset=0;const ring=2*Math.PI*74;
    const segments=drawTotal>0?raw.map((v,i)=>{if(!(v>0))return '';const l=v/drawTotal*ring;const out=`<circle cx="116" cy="116" r="74" fill="none" stroke="${color(i)}" stroke-width="45" stroke-dasharray="${l.toFixed(3)} ${(ring-l).toFixed(3)}" stroke-dashoffset="${(-offset).toFixed(3)}" transform="rotate(-90 116 116)"><title>${E(c.categories[i])}: ${E(format(v,c.unit))} (${E(share(v))})</title></circle>`;offset+=l;return out;}).join(''):'';
    const warn=[negatives.length?`Nilai negatif pada ${negatives.join(', ')} (refund melebihi penjualan) ditampilkan apa adanya dan tidak digambar pada lingkaran.`:'',total>0?'':'Total revenue nol atau negatif pada filter ini, sehingga persentase tidak dihitung.'].filter(Boolean);
    return `<div class="an-donut-layout an-donut-category"><button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-donut" viewBox="0 0 232 232" role="img" aria-label="${E(c.title)}"><circle cx="116" cy="116" r="74" fill="none" stroke="#f1f0e9" stroke-width="45"/>${segments}<text x="116" y="109" class="an-svg-center">${E(short(total,c.unit))}</text><text x="116" y="130" class="an-svg-caption">${E(c.centerLabel||'Total')}</text></svg></button><div class="an-donut-legend an-donut-legend-2">${raw.map((v,i)=>`<button class="an-donut-row" data-act="analytics-detail" ${attr(id,c.id,`data-category="${E(c.categories[i])}"`)}><i style="background:${color(i)}"></i><span>${E(c.categories[i])}</span><strong>${E(share(v))}</strong><small>${E(v===null?'—':format(v,c.unit))}</small></button>`).join('')}</div></div>${warn.length?`<p class="an-donut-warn" role="status">${E(warn.join(' '))}</p>`:''}${c.simulated?'<p class="an-donut-sim"><b>SIMULASI</b> Package, Gift Card (redeem) dan Member belum tersedia di sumber POS; pembagian kategori dibuat dari transaksi demo. Total sama dengan kartu Total revenue.</p>':''}`;
  }
  /* NP-HAWK-OP-DASHBOARD-010 · varian opt-in (c.variant==='margin'), hanya Diagram 05 P&L "Net Profit Margin & Achievement".
     Donut 2 segmen (Expense + Net Profit) dengan Revenue sebagai basis 100% — Revenue bukan segmen. Donut hanya digambar bila
     komposisi valid (mg.donut); selain itu tampil keterangan, nilai tetap apa adanya. Tanpa persentase pencapaian / progress bar. */
  const MINUS='−';
  function pct2(v){if(v===null||v===undefined||!Number.isFinite(Number(v)))return 'N/A';const n=Number(v),r=Math.round(n*100)/100;return (r<0?MINUS:'')+Math.abs(r).toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';}
  function ppAbs(v){const a=Math.abs(Number(v));let d=2;while(d<6&&a>0&&Math.round(a*10**d)===0)d++;return a.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});}
  function ppText(v){if(v===null||v===undefined||!Number.isFinite(Number(v)))return 'N/A';const n=Number(v);return (n>0?'+':n<0?MINUS:'')+ppAbs(n)+' pp';}
  function moneyShort(v){if(v===null||v===undefined||!Number.isFinite(Number(v)))return '—';const n=Number(v),t=A.format(Math.abs(n),'currency');return n<0?t.replace(/^Rp\s?/,'Rp '+MINUS):t;}
  const MARGIN_STATUS={above:['Melampaui target','yes'],achieved:['Target tercapai','yes'],below:['Target belum tercapai','no']};
  A.marginText=mg=>{ /* kalimat insight deterministik, dipakai kartu & modal */
    if(mg.reason==='missing')return 'Data Revenue, Expense atau Net Profit belum lengkap pada filter ini, sehingga margin dan status target tidak ditampilkan.';
    if(mg.reason==='revenue')return 'Revenue nol atau negatif pada filter ini, sehingga persentase, margin dan status target tidak dapat dihitung (N/A).';
    if(mg.status==='above')return `Melampaui target. Net Profit Margin telah melampaui target sebesar ${ppAbs(mg.gap)} poin persentase.`;
    if(mg.status==='achieved')return 'Target tercapai. Net Profit Margin telah mencapai target sebesar 35%.';
    const rounded=pct2(mg.margin)===pct2(mg.target)?` (tampil ${pct2(mg.margin)} karena pembulatan)`:'';
    return `Target belum tercapai. Net Profit Margin masih kurang ${ppAbs(mg.gap)} poin persentase untuk mencapai target ${mg.target}%${rounded}.`;
  };
  function marginInfo(mg){
    if(mg.reason==='loss')return `<strong>${E(pct2(mg.margin))}</strong>Rugi: Expense melebihi Revenue, sehingga komposisi tidak dapat ditampilkan sebagai donut. Nilai ditampilkan apa adanya.`;
    if(mg.reason==='revenue')return '<strong>N/A</strong>Revenue nol atau negatif, sehingga komposisi dan margin tidak dapat dihitung. Nilai ditampilkan apa adanya.';
    if(mg.reason==='negative-expense')return '<strong>Komposisi tidak valid</strong>Expense bernilai negatif, sehingga komposisi revenue tidak dapat digambarkan. Periksa data sumber Finance.';
    if(mg.reason==='mismatch')return `<strong>Komposisi tidak valid</strong>Expense + Net Profit (${E(H.money(mg.expense+mg.netProfit))}) tidak sama dengan Revenue (${E(H.money(mg.revenue))}). Donut tidak dipaksakan menjadi 100%; periksa data sumber Finance.`;
    return '<strong>N/A</strong>Data belum lengkap, sehingga komposisi tidak dapat ditampilkan.';
  }
  function marginDonut(c,id){
    const mg=c.margin,col=c.colors||['#dfa24d','#065b2b'],ring=2*Math.PI*74;
    let visual;
    if(mg.donut){
      const l1=mg.revenue>0?mg.expense/mg.revenue*ring:0,l2=ring-l1,seg=(len,off,color,name,v,pc)=>len>0?`<circle class="an-margin-seg" data-seg="${E(name)}" cx="116" cy="116" r="74" fill="none" stroke="${color}" stroke-width="45" stroke-dasharray="${len.toFixed(3)} ${(ring-len).toFixed(3)}" stroke-dashoffset="${(-off).toFixed(3)}" transform="rotate(-90 116 116)"><title>${E(name)}: ${E(H.money(v))} (${E(pct2(pc))} dari Revenue)</title></circle>`:'';
      visual=`<button class="an-visual-button an-margin-donut" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-donut" viewBox="0 0 232 232" role="img" aria-label="${E(c.title)}: Net Profit Margin ${E(pct2(mg.margin))}"><circle cx="116" cy="116" r="74" fill="none" stroke="#f1f0e9" stroke-width="45"/>${seg(l1,0,col[0],'Expense',mg.expense,mg.expensePct)}${seg(l2,l1,col[1],'Net Profit',mg.netProfit,mg.margin)}<text x="116" y="114" class="an-margin-c1">${E(pct2(mg.margin))}</text><text x="116" y="132" class="an-margin-c2">Net Profit</text><text x="116" y="145" class="an-margin-c2">Margin</text></svg></button>`;
    }else visual=`<div class="an-margin-info" role="status" data-reason="${E(mg.reason||'')}">${marginInfo(mg)}</div>`;
    const row=(key,name,color,v,pc,extra='')=>`<div class="an-margin-row${extra}" data-row="${key}"><span><i style="background:${color}"></i>${E(name)}${key==='revenue'?' <small>(basis 100%)</small>':''}</span><b${v!==null&&v<0?' class="neg"':''} title="${E(v===null?'Belum tersedia':H.money(v))}">${E(moneyShort(v))}</b><em>${E(key==='revenue'?(mg.revenuePct===null?'N/A':'100%'):pct2(pc))}</em></div>`;
    const rows=`<div class="an-margin-rows">${row('revenue','Revenue','#c9c3b6',mg.revenue,null,' base')}${row('expense','Expense',col[0],mg.expense,mg.expensePct)}${row('profit','Net Profit',col[1],mg.netProfit,mg.margin)}</div>`;
    const gapCls=mg.gap===null?'':mg.gap<0?' neg':' pos',st=MARGIN_STATUS[mg.status];
    const target=`<div class="an-margin-target"><div data-k="actual"><small>Actual Margin</small><strong>${E(pct2(mg.margin))}</strong></div><div data-k="target"><small>Target Margin</small><strong>${E(mg.target)}%</strong></div><div data-k="gap" class="${gapCls.trim()}"><small>Gap to Target</small><strong>${E(ppText(mg.gap))}</strong></div></div>`;
    const status=st?`<span class="an-margin-status ${st[1]}" data-status="${E(mg.status)}">${st[1]==='yes'?'✓':'!'} ${E(st[0])}</span>`:'<span class="an-margin-status na" data-status="na">Status target tidak tersedia</span>';
    return `<div class="an-margin" data-margin-reason="${E(mg.reason||'valid')}">${visual}${rows}<div class="an-margin-bottom">${target}${status}</div></div>`;
  }
  function donut(c,id){
    if(c.variant==='category')return categoryDonut(c,id);
    if(c.variant==='margin')return marginDonut(c,id);
    const vals=(c.series?.[0]?.values||[]).map(v=>valid(v)?Math.max(0,num(v)):null),total=vals.reduce((a,b)=>a+num(b),0);
    if(!total)return '<div class="an-empty-chart"><strong>Total nol pada periode ini</strong><p>Komposisi tidak dapat dihitung saat penyebut nol. Nilai nol tetap berbeda dari data yang belum tersedia.</p></div>';
    let offset=0; const ring=2*Math.PI*74;
    const col=i=>c.colors?.[i]||palette[i%palette.length],pf=x=>x.toLocaleString('id-ID',{minimumFractionDigits:c.pctDigits||0,maximumFractionDigits:c.pctDigits||1}); /* NP-HAWK-OP-HANDLING-COMPLAIN-001: opsi warna & desimal, hanya diagram yang memakainya */
    const segments=vals.map((v,i)=>{if(v===null)return '';const p=v/total,l=p*ring;const out=`<circle cx="116" cy="116" r="74" fill="none" stroke="${col(i)}" stroke-width="45" stroke-dasharray="${l.toFixed(3)} ${(ring-l).toFixed(3)}" stroke-dashoffset="${(-offset).toFixed(3)}" transform="rotate(-90 116 116)"><title>${E(c.categories[i])}: ${E(format(v,c.unit))} (${pf(p*100)}%)</title></circle>`;offset+=l;return out;}).join('');
    return `<div class="an-donut-layout"><button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-donut" viewBox="0 0 232 232" role="img" aria-label="${E(c.title)}"><circle cx="116" cy="116" r="74" fill="none" stroke="#f1f0e9" stroke-width="45"/>${segments}${c.centerFull?`<text x="116" y="98" class="an-svg-caption an-svg-head">${E(c.centerHead||'')}</text><text x="116" y="120" class="an-svg-center an-svg-center-full"${H.money(total).length>12?' style="font-size:13px"':''}>${E(H.money(total))}</text><text x="116" y="139" class="an-svg-caption">${E(c.centerCaption||'')}</text>`:`<text x="116" y="109" class="an-svg-center">${E(c.unit==='percent'?'Porsi':short(total,c.unit))}</text><text x="116" y="130" class="an-svg-caption">${E(c.unit==='percent'?'distribusi':'total demo')}</text>`}</svg></button><div class="an-donut-legend">${vals.map((v,i)=>`<button class="an-donut-row" data-act="analytics-detail" ${attr(id,c.id,`data-category="${E(c.categories[i])}"`)}><i style="background:${col(i)}"></i><span>${E(c.categories[i])}</span><strong>${v===null?'—':pf(v/total*100)+'%'}</strong><small>${E(format(v,c.unit))}</small></button>`).join('')}</div></div>${c.sourceWarning?`<p class="an-donut-warn" role="status">${E(c.sourceWarning)}</p>`:''}`;
  }
  function horizontalBars(c,id){
    const cats=c.categories||[],series=c.series||[];const totals=cats.map((_,j)=>series.reduce((s,x)=>s+Math.max(0,num(x.values[j])),0));
    const stacked=c.type==='stacked';const max=Math.max(1,...(stacked?totals:series.flatMap(s=>s.values.map(num)))), min=Math.min(0,...series.flatMap(s=>s.values.map(num)));
    const w=660,left=132,right=72,top=14,rowH=54,plot=w-left-right,height=top+cats.length*rowH+35,range=max-min;
    let grid='';for(let i=0;i<=4;i++){const val=min+range*i/4,x=left+plot*i/4;grid+=`<line x1="${x}" y1="${top}" x2="${x}" y2="${height-30}" class="an-grid-line"/><text x="${x}" y="${height-9}" text-anchor="middle" class="an-axis-label">${E(short(val,c.unit))}</text>`;}
    let bars='';cats.forEach((cat,j)=>{const y=top+j*rowH+7,bh=stacked?28:Math.min(24,34/Math.max(1,series.length));bars+=`<text x="${left-12}" y="${y+17}" text-anchor="end" class="an-category-label"><title>${E(cat)}</title>${E(label(cat,20))}</text>`;let acc=0;series.forEach((s,i)=>{if(!valid(s.values[j])){bars+=`<text x="${left+6}" y="${y+Math.max(10,bh-7)+i*bh}" class="an-value-label">—</text>`;return;}const v=num(s.values[j]),x0=left+((stacked?acc:Math.min(0,v))-min)/range*plot,width=Math.abs(v)/range*plot,by=y+(stacked?0:i*bh);bars+=`<rect x="${x0.toFixed(2)}" y="${by}" width="${Math.max(0,width).toFixed(2)}" height="${Math.max(5,bh-3)}" rx="2" fill="${colour(s,i)}"><title>${E(cat)} · ${E(s.name)}: ${E(format(v,c.unit))}</title></rect>`;if((!stacked||series.length===1)&&cats.length<=8)bars+=`<text x="${(left+(Math.max(0,v)-min)/range*plot+6).toFixed(2)}" y="${by+Math.max(10,bh-7)}" class="an-value-label">${E(short(v,c.unit))}</text>`;acc+=v;});});
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot an-horizontal-plot" viewBox="0 0 ${w} ${height}" role="img" aria-label="${E(c.title)}">${grid}${bars}</svg></button>`;
  }
  /* NP-HAWK-OP-DASHBOARD-008: opt-in data labels (c.dataLabels) — dipakai hanya oleh Diagram 02 "Profit by outlet".
     Label horizontal satu per batang, nilai & format sama dengan batang/tooltip (short()), warna = warna seri.
     Label yang bertabrakan dengan label lain dinaikkan (positif) / diturunkan (negatif). Skala & tinggi plot tidak berubah;
     ruang label ditambahkan sebagai margin atas/bawah. Grafik lain tetap memakai verticalBars() apa adanya. */
  function labelledBars(c,id){
    const cats=c.categories||[],series=c.series||[];
    const all=series.flatMap(s=>s.values.filter(valid).map(Number)),max=Math.max(1,...all),min=Math.min(0,...all),range=max-min;
    const w=660,left=58,right=18,plotW=w-left-right,plotH=203,fs=11,gap=5,lineH=fs+3;
    const py=v=>(max-v)/range*plotH; /* posisi relatif terhadap tepi atas plot */
    const step=plotW/Math.max(1,cats.length),groupW=Math.min(step*.75,100),barW=groupW/Math.max(1,series.length);
    const textW=t=>String(t).length*fs*.58+4;
    const items=[];
    cats.forEach((cat,j)=>{const x=left+j*step+(step-groupW)/2;series.forEach((s,i)=>{const cx=x+i*barW+barW/2,raw=s.values[j];
      if(!valid(raw)){items.push({j,i,cx,missing:true,text:'—',dir:-1,base:py(0)-gap});return;}
      const v=Number(raw),text=short(v,c.unit),neg=v<0;
      items.push({j,i,cx,v,text,dir:neg?1:-1,base:neg?py(v)+gap+fs:py(Math.max(0,v))-gap});});});
    /* hindari tabrakan: geser label menjauh dari batang sampai tidak menimpa label lain */
    /* label lebih lebar dari batang: mulai di atas (positif) / di bawah (negatif) setiap batang yang dilintasinya */
    const barBoxes=[];cats.forEach((_,j)=>{const x=left+j*step+(step-groupW)/2;series.forEach((s,i)=>{if(!valid(s.values[j]))return;const v=Number(s.values[j]);barBoxes.push({l:x+i*barW,r:x+i*barW+Math.max(2,barW-2),t:py(Math.max(0,v)),b:py(Math.min(0,v))});});});
    const placed=[];
    items.forEach(it=>{const hw=textW(it.text)/2;let yb=it.base;
      /* batang tetangga yang lebih tinggi: geser label sedikit ke samping (tetap di atas batangnya sendiri); bila tidak cukup, naikkan */
      const own={l:it.cx-barW/2+1,r:it.cx+barW/2-1},hits=()=>barBoxes.filter(b=>b.l<it.cx+it.dx+hw&&b.r>it.cx+it.dx-hw&&(it.dir<0?b.t<yb:b.b>yb-fs)&&!(b.l>=own.l-1.5&&b.r<=own.r+1.5));it.dx=0;
      const blk=hits(),L=blk.filter(b=>b.r<=own.l+1),R=blk.filter(b=>b.l>=own.r-1),lim=barW/2-2;
      if(L.length&&!R.length)it.dx=Math.min(lim,Math.max(...L.map(b=>b.r))+1-(it.cx-hw));
      else if(R.length&&!L.length)it.dx=-Math.min(lim,(it.cx+hw)-Math.min(...R.map(b=>b.l))+1);
      hits().forEach(b=>{if(it.dir<0)yb=Math.min(yb,b.t-gap);else yb=Math.max(yb,b.b+gap+fs);});it.base=yb;
      for(let guard=0;guard<40;guard++){const hit=placed.find(p=>Math.abs(p.cx+p.dx-it.cx-it.dx)<(p.hw+hw)&&Math.abs(p.yb-yb)<lineH);if(!hit)break;yb=it.dir<0?Math.min(yb,hit.yb-lineH):Math.max(yb,hit.yb+lineH);}
      it.yb=yb;it.hw=hw;it.shifted=yb!==it.base;placed.push(it);});
    const minTop=Math.min(0,...items.map(it=>it.yb-fs)),maxBottom=Math.max(plotH,...items.map(it=>it.yb+3));
    const top=Math.max(20,Math.ceil(-minTop)+8),extraBottom=Math.max(0,Math.ceil(maxBottom-plotH));
    const bottom=57+extraBottom,h=top+plotH+bottom,y=v=>top+py(v);
    let grid='';for(let i=0;i<=4;i++){const v=min+range*i/4,yy=y(v);grid+=`<line x1="${left}" y1="${yy}" x2="${w-right}" y2="${yy}" class="an-grid-line"/><text x="${left-10}" y="${yy+4}" text-anchor="end" class="an-axis-label">${E(short(v,c.unit))}</text>`;}
    let bars='';
    cats.forEach((cat,j)=>{const x=left+j*step+(step-groupW)/2;series.forEach((s,i)=>{if(!valid(s.values[j]))return;const v=Number(s.values[j]),yy=y(v),base=y(0),bh=Math.abs(base-yy);bars+=`<rect x="${(x+i*barW).toFixed(2)}" y="${Math.min(yy,base).toFixed(2)}" width="${Math.max(2,barW-2).toFixed(2)}" height="${bh.toFixed(2)}" rx="2" fill="${colour(s,i)}" data-series="${E(s.name)}" data-cat="${E(cat)}"><title>${E(cat)} · ${E(s.name)}: ${E(format(v,c.unit))}</title></rect>`;});
      if(j%Math.max(1,Math.ceil(cats.length/8))===0||j===cats.length-1)bars+=`<text x="${left+j*step+step/2}" y="${top+plotH+22+extraBottom}" text-anchor="middle" class="an-category-label"><title>${E(cat)}</title>${E(label(axisLabel(cat),cats.length<=5?18:11))}</text>`;});
    const labels=items.map(it=>{const s=series[it.i];
      if(it.missing)return `<text x="${(it.cx+it.dx).toFixed(2)}" y="${(top+it.yb).toFixed(2)}" text-anchor="middle" class="an-value-label an-data-label-missing" data-series="${E(s.name)}" data-cat="${E(cats[it.j])}">—</text>`;
      return `<text x="${(it.cx+it.dx).toFixed(2)}" y="${(top+it.yb).toFixed(2)}" text-anchor="middle" class="an-data-label" fill="${colour(s,it.i)}" data-series="${E(s.name)}" data-cat="${E(cats[it.j])}" data-value="${E(String(it.v))}"${it.shifted?' data-shifted="1"':''}>${E(it.text)}</text>`;}).join('');
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot an-labelled-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(c.title)}">${grid}<line x1="${left}" y1="${y(0)}" x2="${w-right}" y2="${y(0)}" class="an-baseline"/>${bars}${labels}</svg></button>`;
  }
  function verticalBars(c,id){
    const cats=c.categories||[],series=c.series||[],stacked=c.type==='stacked';
    if(c.dataLabels&&!stacked) return labelledBars(c,id);
    const max=Math.max(1,...(stacked?cats.map((_,i)=>series.reduce((a,s)=>a+Math.max(0,num(s.values[i])),0)):series.flatMap(s=>s.values.map(num)))),min=Math.min(0,...series.flatMap(s=>s.values.map(num)));
    const w=660,h=280,left=58,right=18,top=20,bottom=57,plotW=w-left-right,plotH=h-top-bottom,range=max-min;
    const y=v=>top+(max-v)/range*plotH;let grid='';for(let i=0;i<=4;i++){const v=min+range*i/4,yy=y(v);grid+=`<line x1="${left}" y1="${yy}" x2="${w-right}" y2="${yy}" class="an-grid-line"/><text x="${left-10}" y="${yy+4}" text-anchor="end" class="an-axis-label">${E(short(v,c.unit))}</text>`;}
    const step=plotW/Math.max(1,cats.length),groupW=Math.min(step*.75,100),barW=stacked?groupW:groupW/Math.max(1,series.length);let bars='';
    cats.forEach((cat,j)=>{let acc=0;const x=left+j*step+(step-groupW)/2;series.forEach((s,i)=>{if(!valid(s.values[j])){bars+=`<text x="${x+(stacked?0:i*barW)+barW/2}" y="${y(0)-6}" text-anchor="middle" class="an-value-label">—</text>`;return;}const v=num(s.values[j]),start=stacked?acc:0,yy=y(v+start),base=y(start),bh=Math.abs(base-yy);bars+=`<rect x="${(x+(stacked?0:i*barW)).toFixed(2)}" y="${Math.min(yy,base).toFixed(2)}" width="${Math.max(2,barW-2).toFixed(2)}" height="${bh.toFixed(2)}" rx="2" fill="${colour(s,i)}"><title>${E(cat)} · ${E(s.name)}: ${E(format(v,c.unit))}</title></rect>`;if(cats.length<=5&&series.length<=2)bars+=`<text x="${x+(stacked?0:i*barW)+barW/2}" y="${Math.min(yy,base)-6}" text-anchor="middle" class="an-value-label">${E(short(v,c.unit))}</text>`;acc+=v;});if(j%Math.max(1,Math.ceil(cats.length/8))===0||j===cats.length-1)bars+=`<text x="${left+j*step+step/2}" y="${h-bottom+22}" text-anchor="middle" class="an-category-label"><title>${E(cat)}</title>${E(label(axisLabel(cat),cats.length<=5?18:11))}</text>`;});
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(c.title)}">${grid}<line x1="${left}" y1="${y(0)}" x2="${w-right}" y2="${y(0)}" class="an-baseline"/>${bars}</svg></button>`;
  }
  function line(c,id){
    const cats=c.categories||[],series=c.series||[],w=920,h=260,left=58,right=28,top=24,bottom=42,pw=w-left-right,ph=h-top-bottom;
    const vals=series.flatMap(s=>s.values.map(num)),min=Math.min(0,...vals),max=Math.max(1,...vals),range=max-min,x=i=>left+(cats.length<=1?pw/2:pw*i/(cats.length-1)),y=v=>top+(max-v)/range*ph;
    let grid='';for(let i=0;i<=4;i++){const v=min+range*i/4,yy=y(v);grid+=`<line x1="${left}" y1="${yy}" x2="${w-right}" y2="${yy}" class="an-grid-line"/><text x="${left-10}" y="${yy+4}" text-anchor="end" class="an-axis-label">${E(short(v,c.unit))}</text>`;}
    const lines=series.map((s,i)=>{const segments=[];let current=[];s.values.forEach((v,j)=>{if(valid(v))current.push({j,point:`${x(j)},${y(num(v))}`});else if(current.length){segments.push(current);current=[];}});if(current.length)segments.push(current);return segments.map(segment=>{const points=segment.map(p=>p.point).join(' ');const area=i===0&&segment.length>1?`<polygon points="${x(segment[0].j)},${y(min)} ${points} ${x(segment[segment.length-1].j)},${y(min)}" fill="${colour(s,i)}" opacity=".055"/>`:'';return `${area}<polyline points="${points}" fill="none" stroke="${colour(s,i)}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>`;}).join('')+s.values.map((v,j)=>valid(v)?`<circle cx="${x(j)}" cy="${y(num(v))}" r="${cats.length>15?2.3:3.5}" fill="${colour(s,i)}"><title>${E(cats[j])} · ${E(s.name)}: ${E(format(v,c.unit))}</title></circle>`:'').join('');}).join('');
    const stride=Math.max(1,Math.ceil((cats.length-1)/8)),ticks=cats.map((cat,i)=>i%stride===0||i===cats.length-1?`<text x="${x(i)}" y="${h-12}" text-anchor="middle" class="an-axis-label">${E(label(axisLabel(cat),12))}</text>`:'').join('');
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot an-line-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(c.title)}">${grid}${lines}${ticks}</svg></button>`;
  }
  /* NP-HAWK-OP-DASHBOARD-009: varian opt-in (c.ytd) hanya untuk Diagram 03 P&L "Net Profit Trend – YTD".
     Satu garis per outlet (nilai bulanan, bukan kumulatif), label hanya pada titik terakhir yang tersedia (D4) dan
     disusun di kanan agar tidak bertumpuk; nilai lain lewat tooltip, baris bulan laporan dan Detail. Grafik garis lain tetap memakai line(). */
  function ytdLine(c,id){
    const y=c.ytd,cats=c.categories||[],series=c.series||[],w=920,left=62,right=96,top=22,bottom=40,h=272,pw=w-left-right,ph=h-top-bottom;
    const vals=series.flatMap(s=>s.values.filter(valid).map(Number)),min=Math.min(0,...vals),max=Math.max(1,...vals),range=max-min;
    const x=i=>left+(cats.length<=1?pw/2:pw*i/(cats.length-1)),yy=v=>top+(max-v)/range*ph;
    let grid='';for(let i=0;i<=4;i++){const v=min+range*i/4,gy=yy(v);grid+=`<line x1="${left}" y1="${gy}" x2="${w-right}" y2="${gy}" class="an-grid-line"/><text x="${left-10}" y="${gy+4}" text-anchor="end" class="an-axis-label">${E(short(v,c.unit))}</text>`;}
    const zero=min<0?`<line x1="${left}" y1="${yy(0)}" x2="${w-right}" y2="${yy(0)}" class="an-baseline"/>`:'';
    const lines=series.map((s,i)=>{const col=colour(s,i),segs=[];let cur=[];s.values.forEach((v,j)=>{if(valid(v))cur.push(`${x(j).toFixed(2)},${yy(Number(v)).toFixed(2)}`);else if(cur.length){segs.push(cur);cur=[];}});if(cur.length)segs.push(cur);
      return `<g class="an-ytd-series" data-outlet="${E(s.name)}">`+segs.map(sg=>sg.length>1?`<polyline points="${sg.join(' ')}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`:'').join('')+
        s.values.map((v,j)=>valid(v)?`<circle class="an-ytd-point" cx="${x(j).toFixed(2)}" cy="${yy(Number(v)).toFixed(2)}" r="3.6" fill="${col}" data-outlet="${E(s.name)}" data-month="${E(y.months[j].key)}" data-value="${E(String(v))}"><title>${E(y.months[j].long)} · ${E(s.name)}: ${E(format(v,c.unit))}</title></circle>`:'').join('')+'</g>';}).join('');
    /* label titik terakhir per outlet, disusun vertikal tanpa tumpang tindih */
    const fs=11,gapY=fs+3,lab=series.map((s,i)=>{let j=-1;s.values.forEach((v,k)=>{if(valid(v))j=k;});return j<0?null:{s,i,j,v:Number(s.values[j]),py:yy(Number(s.values[j]))};}).filter(Boolean).sort((a,b)=>a.py-b.py);
    lab.forEach((l,k)=>{l.ly=l.py+4;if(k&&l.ly<lab[k-1].ly+gapY)l.ly=lab[k-1].ly+gapY;});
    const over=lab.length?lab[lab.length-1].ly-(h-bottom+4):0;if(over>0)lab.forEach(l=>{l.ly-=over;});
    for(let k=lab.length-2;k>=0;k--)if(lab[k].ly>lab[k+1].ly-gapY)lab[k].ly=lab[k+1].ly-gapY;
    const labels=lab.map(l=>{const lx=x(l.j)+10;return `<line x1="${(x(l.j)+4).toFixed(2)}" y1="${l.py.toFixed(2)}" x2="${(lx-2).toFixed(2)}" y2="${(l.ly-4).toFixed(2)}" stroke="${colour(l.s,l.i)}" stroke-width="1" opacity=".55"/><text x="${lx.toFixed(2)}" y="${l.ly.toFixed(2)}" class="an-ytd-label" fill="${colour(l.s,l.i)}" data-outlet="${E(l.s.name)}" data-month="${E(y.months[l.j].key)}" data-value="${E(String(l.v))}">${E(short(l.v,c.unit))}</text>`;}).join('');
    const ticks=cats.map((cat,i)=>`<text x="${x(i).toFixed(2)}" y="${h-14}" text-anchor="middle" class="an-axis-label an-ytd-month">${E(cat)}</text>`).join('');
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot an-line-plot an-ytd-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(c.title)}">${grid}${zero}${lines}${labels}${ticks}</svg></button>`;
  }
  function ytdPeriod(c){const y=c.ytd;return `<p class="an-ytd-period">${H.icon('calendar',13)} <span>${E(y.periodLabel)}</span>${y.partial?` <b class="an-ytd-flag">Cutoff ${E(y.to)}</b>`:''}</p>`;}
  function ytdSections(c,id){
    const y=c.ytd,last=y.months[y.months.length-1],li=y.months.length-1;
    const monthVals=y.outlets.map(o=>o.values[li]),monthOk=monthVals.filter(v=>v!==null),monthTotal=monthOk.length?monthOk.reduce((a,b)=>a+b,0):null;
    const strip=`<div class="an-ytd-month" aria-label="Net profit bulanan ${E(last.long)}"><div class="an-ytd-head"><span>NET PROFIT BULANAN · ${E(last.long.toUpperCase())}</span><small>Nilai bulan laporan, bukan akumulasi</small></div><div class="an-ytd-chips">${y.outlets.map(o=>{const v=o.values[li];return `<span class="an-ytd-chip" data-outlet="${E(o.label)}"><i style="background:${o.color}"></i>${E(o.label)} <b>${v===null?'Belum tersedia':E(format(v,'currency'))}</b></span>`;}).join('')}<span class="an-ytd-chip an-ytd-chip-total">Total bulan ini <b>${monthTotal===null?'Belum tersedia':E(format(monthTotal,'currency'))}</b>${monthOk.length&&monthOk.length<monthVals.length?' <em>(belum lengkap)</em>':''}</span></div>${y.partial&&monthTotal===null?`<p class="an-ytd-note">Ledger Finance dicatat di akhir bulan; ${E(last.long)} belum tutup buku per ${E(y.to)}. Nilai tidak diperkirakan.</p>`:''}</div>`;
    const desc=o=>o.available===0?'Belum ada data pada periode ini':o.complete?`${y.months[0].short}–${last.short} ${y.year} · ${o.available} bulan`:`Belum lengkap · ${o.available} dari ${y.months.length} bulan`;
    const items=y.outlets.map(o=>`<div class="an-ytd-item${o.complete?'':' is-incomplete'}" data-outlet="${E(o.label)}"><span class="an-ytd-name"><i style="background:${o.color}"></i>${E(o.label)}</span><strong>${o.ytd===null?'—':E(H.money(o.ytd))}</strong><small>${E(desc(o))}</small></div>`).join('');
    return `${strip}<div class="an-ytd-summary"><div class="an-ytd-head"><span>NET PROFIT YTD SUMMARY</span><small>Akumulasi per outlet dari ledger terverifikasi</small></div><div class="an-ytd-grid">${items}</div></div>`; /* total YTD tidak ditampilkan di diagram (permintaan Aji, 2 Des 2026); total tetap di Detail & Insight */
  }
  /* NP-HAWK-OP-DASHBOARD-017: Diagram 05/06 (c.trend) — multi-series line per outlet, pemilih metrik lokal, garis Official Target
     putus-putus (bila ada), label hanya di titik terakhir tiap outlet (disusun agar tidak bertumpuk), tooltip per titik,
     Latest Month Summary dan insight deterministik. Bentuk marker berbeda per outlet agar tidak hanya mengandalkan warna. */
  const TREND_SHAPES=['circle','square','triangle','diamond'];
  function trendMarker(shape,x,y,r,fill,extra){
    const X=x.toFixed(2),Y=y.toFixed(2);
    if(shape==='square')return `<rect x="${(x-r).toFixed(2)}" y="${(y-r).toFixed(2)}" width="${(2*r).toFixed(2)}" height="${(2*r).toFixed(2)}" fill="${fill}" ${extra}`;
    if(shape==='triangle')return `<polygon points="${X},${(y-r-1).toFixed(2)} ${(x+r+.5).toFixed(2)},${(y+r).toFixed(2)} ${(x-r-.5).toFixed(2)},${(y+r).toFixed(2)}" fill="${fill}" ${extra}`;
    if(shape==='diamond')return `<polygon points="${X},${(y-r-1).toFixed(2)} ${(x+r+1).toFixed(2)},${Y} ${X},${(y+r+1).toFixed(2)} ${(x-r-1).toFixed(2)},${Y}" fill="${fill}" ${extra}`;
    return `<circle cx="${X}" cy="${Y}" r="${r}" fill="${fill}" ${extra}`;
  }
  function trendNice(max){if(!(max>0))return 1;const raw=max/4,p=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].map(k=>k*p).find(s=>s>=raw);return st*4;}
  function trendVal(t,v,full){if(v===null||v===undefined)return 'N/A';return t.unit==='idr'?(full?H.money(v):short(v,'currency')):A.format(v,'pct2');}
  function trendChange(t,o){
    if(o.change===null)return {cls:'na',arrow:'',text:'N/A'};
    const good=t.direction==='higher'?o.changeSign>0:o.changeSign<0,bad=t.direction==='higher'?o.changeSign<0:o.changeSign>0;
    const text=t.unit==='idr'?(o.changeSign>0?'+':o.changeSign<0?'\u2212':'')+H.money(Math.abs(Math.round(o.change))):A.format(o.change,'pp');
    return {cls:good?'good':bad?'bad':'neutral',arrow:o.changeSign>0?'▲':o.changeSign<0?'▼':'•',text};
  }
  function trendLegend(c,id){
    return `<div class="an-chart-legend an-trend-legend">${c.trend.outlets.map(o=>`<button class="an-legend-item" data-act="analytics-detail" ${attr(id,c.id,`data-series="${E(o.label)}"`)}><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">${trendMarker(TREND_SHAPES[o.shape],6,6,4,o.color,'/>')}</svg>${E(o.label)}</button>`).join('')}${c.trend.targetAvailable?`<span class="an-legend-item an-trend-target-key"><i></i>Official Target</span>`:''}</div>`;
  }
  function trendPlot(c,id){
    const t=c.trend,months=t.months,w=640,h=292,left=58,right=94,top=18,bottom=40,pw=w-left-right,ph=h-top-bottom;
    const vals=t.outlets.flatMap(o=>o.values.filter(v=>v!==null)),tv=t.target.filter(v=>v!==null),all=vals.concat(tv);
    let lo=0,hi;
    if(t.kind==='accuracy'){const mn=Math.min(...all),mx=Math.max(...all);lo=Math.max(0,Math.floor((mn-5)/10)*10);hi=mx<=100?100:Math.ceil(mx/10)*10;if(hi-lo<10)lo=Math.max(0,hi-10);}
    else{const mx=Math.max(0,...all);hi=trendNice(mx*1.12);lo=Math.min(0,...all);}
    const range=hi-lo||1,x=j=>left+(months.length<=1?pw/2:pw*j/(months.length-1)),y=v=>top+(hi-v)/range*ph;
    const axis=v=>t.unit==='idr'?(v===0?'0':short(v,'currency')):v.toLocaleString('id-ID',{maximumFractionDigits:2})+'%';
    let grid='';for(let i=0;i<=4;i++){const v=lo+range*i/4,gy=y(v);grid+=`<line x1="${left}" y1="${gy.toFixed(2)}" x2="${w-right}" y2="${gy.toFixed(2)}" class="an-grid-line"/><text x="${left-8}" y="${(gy+4).toFixed(2)}" text-anchor="end" class="an-axis-label">${E(axis(v))}</text>`;}
    /* garis target resmi: putus-putus netral, mengikuti target per bulan (tanpa nilai rekaan) */
    let target='';const segs=[];let cur=[];t.target.forEach((v,j)=>{if(v!==null)cur.push(j);else if(cur.length){segs.push(cur);cur=[];}});if(cur.length)segs.push(cur);
    segs.forEach(sg=>{const pts=sg.length===1?[[x(sg[0])-8,y(t.target[sg[0]])],[x(sg[0])+8,y(t.target[sg[0]])]]:sg.map(j=>[x(j),y(t.target[j])]);target+=`<polyline class="an-trend-target" points="${pts.map(p=>p[0].toFixed(2)+','+p[1].toFixed(2)).join(' ')}" fill="none" data-months="${E(sg.map(j=>months[j].key).join(','))}"/>`;});
    /* label pada titik target terakhir, rata kanan di kiri titik (di atas garis) agar tidak bertabrakan dengan label data di kanan */
    const lastSeg=segs[segs.length-1];
    if(lastSeg){const jl=lastSeg[lastSeg.length-1],xl=lastSeg.length===1?x(jl)+8:x(jl);target+=`<text x="${(Math.max(left+150,xl-4)).toFixed(2)}" y="${(y(t.target[jl])-6).toFixed(2)}" text-anchor="end" class="an-trend-target-label">Official Target: ${E(t.target[jl].toLocaleString('id-ID',{maximumFractionDigits:2}))}%</text>`;}
    const tip=(o,j)=>{const v=o.values[j],L=[`Outlet: ${o.label}`,`Period: ${months[j].long}`];
      if(t.kind==='accuracy'){L.push(`Metric: ${t.modeLabel} Accuracy`,`Actual Accuracy: ${A.format(v,'pct2')}`);if(o.targets[j]!==null)L.push(`Official Target: ${A.format(o.targets[j],'pct2')}`);L.push(`GAP: ${o.gaps[j]===null?'N/A':A.format(o.gaps[j],'pp')}`);}
      else if(t.mode==='value')L.push(`Actual Total Waste Value: ${H.money(v)}`);else L.push(`Actual Waste Percentage: ${A.format(v,'pct2')}`);
      return L.join('\n');};
    const lines=t.outlets.map(o=>{const sg=[];let c2=[];o.values.forEach((v,j)=>{if(v!==null)c2.push(`${x(j).toFixed(2)},${y(v).toFixed(2)}`);else if(c2.length){sg.push(c2);c2=[];}});if(c2.length)sg.push(c2);
      return `<g class="an-trend-series" data-outlet="${E(o.label)}">`+sg.map(s=>s.length>1?`<polyline points="${s.join(' ')}" fill="none" stroke="${o.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`:'').join('')+
        o.values.map((v,j)=>v===null?'':trendMarker(TREND_SHAPES[o.shape],x(j),y(v),3.6,o.color,`class="an-trend-point" data-outlet="${E(o.label)}" data-month="${E(months[j].key)}" data-value="${E(String(v))}"><title>${E(tip(o,j))}</title></${TREND_SHAPES[o.shape]==='circle'?'circle':TREND_SHAPES[o.shape]==='square'?'rect':'polygon'}>`)).join('')+'</g>';}).join('');
    /* label data: titik terakhir yang tersedia per outlet, disusun vertikal tanpa tumpang tindih */
    const fs=11,gapY=fs+3,lab=t.outlets.map(o=>{let j=-1;o.values.forEach((v,k)=>{if(v!==null)j=k;});return j<0?null:{o,j,v:o.values[j],py:y(o.values[j])};}).filter(Boolean).sort((a,b)=>a.py-b.py);
    lab.forEach((l,k)=>{l.ly=l.py+4;if(k&&l.ly<lab[k-1].ly+gapY)l.ly=lab[k-1].ly+gapY;});
    const over=lab.length?lab[lab.length-1].ly-(h-bottom+4):0;if(over>0)lab.forEach(l=>{l.ly-=over;});
    for(let k=lab.length-2;k>=0;k--)if(lab[k].ly>lab[k+1].ly-gapY)lab[k].ly=lab[k+1].ly-gapY;
    const lx=x(months.length-1)+12;
    const labels=lab.map(l=>`<line x1="${(x(l.j)+5).toFixed(2)}" y1="${l.py.toFixed(2)}" x2="${(lx-2).toFixed(2)}" y2="${(l.ly-4).toFixed(2)}" stroke="${l.o.color}" stroke-width="1" opacity=".5"/><text x="${lx.toFixed(2)}" y="${l.ly.toFixed(2)}" class="an-trend-label" fill="${l.o.color}" data-outlet="${E(l.o.label)}" data-month="${E(months[l.j].key)}" data-value="${E(String(l.v))}">${E(trendVal(t,l.v,false))}</text>`).join('');
    const stride=Math.max(1,Math.ceil(months.length/12)),ticks=months.map((m,j)=>j%stride===0||j===months.length-1?`<text x="${x(j).toFixed(2)}" y="${h-14}" text-anchor="middle" class="an-axis-label an-trend-month">${E(m.short)}</text>`:'').join('');
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot an-trend-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(c.title)} · ${E(t.modeLabel)}">${grid}${target}${lines}${labels}${ticks}</svg></button>`;
  }
  function trendSummaryHTML(t){
    const last=t.months[t.months.length-1],first=t.months[0];
    const items=t.outlets.map(o=>{const ch=trendChange(t,o);
      return `<div class="an-trend-item" data-outlet="${E(o.label)}"><span class="an-trend-name"><svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">${trendMarker(TREND_SHAPES[o.shape],6,6,4.5,o.color,'/>')}</svg>${E(o.label)}</span><strong>${E(trendVal(t,o.latest,true))}</strong><span class="an-trend-change ${ch.cls}" data-change="${E(o.change===null?'':String(o.change))}">${ch.arrow?`<b aria-hidden="true">${ch.arrow}</b> `:''}${E(ch.text)}</span><small>vs ${E(first.long)}</small>${t.kind==='accuracy'&&o.latestGap!==null?`<small class="an-trend-gap">GAP vs target: ${E(A.format(o.latestGap,'pp'))}</small>`:''}</div>`;}).join('');
    return `<div class="an-trend-summary"><div class="an-ytd-head"><span>LATEST MONTH SUMMARY · ${E(last.long.toUpperCase())}</span><small>${t.months.length===1?'Periode satu bulan: bulan pertama = bulan terakhir':`Perubahan ${t.unit==='idr'?'(Rp)':'(pp)'} = ${E(last.long)} − ${E(first.long)}`}</small></div><div class="an-trend-grid">${items}</div></div>`;
  }
  function trendModes(c,id){
    const t=c.trend,key=t.kind==='accuracy'?'acc':'waste';
    return `<div class="an-trend-modes" role="group" aria-label="Metric ${E(c.title)}">${t.modes.map(m=>`<button type="button" class="${m.key===t.mode?'active':''}" aria-pressed="${m.key===t.mode}" data-act="waste-trend-mode" data-id="${E(id)}" data-chart="${E(c.id)}" data-trend="${key}" data-mode="${E(m.key)}">${E(m.label)}</button>`).join('')}</div>`;
  }
  function trendHead(c,id){const t=c.trend;return `${trendModes(c,id)}<p class="an-ytd-period an-trend-period">${H.icon('calendar',13)} <span>${E(t.period.label)}</span>${t.period.partialNote?` <b class="an-ytd-flag" title="${E(t.period.partialNote)}">Parsial</b>`:''}${t.conflict.length?` <b class="an-ytd-flag">Target berbeda antar outlet</b>`:''}</p>`;}
  function trendVisual(c,id){
    const t=c.trend;
    if(!t.hasData)return `<div class="an-empty-chart an-trend-empty"><span class="an-empty-icon">${H.icon('chart',28)}</span><strong>${E(A.TREND_EMPTY_TEXT)}</strong><p>${E(t.kind==='accuracy'&&t.mode==='retail'?'Accuracy Retail: N/A. Data kosong tidak dihitung sebagai nol.':'Data kosong tidak dihitung sebagai nol.')}</p></div>`;
    return trendPlot(c,id)+trendSummaryHTML(t);
  }
  H.actions['waste-trend-mode']=el=>{
    const key=el.dataset.trend,mode=el.dataset.mode,list=key==='acc'?A.TREND_ACC_MODES:key==='waste'?A.TREND_WASTE_MODES:null;
    if(!list||!list.some(x=>x.key===mode))return;
    if(key==='acc')H.ui.wasteTrendAcc=mode;else H.ui.wasteTrendWaste=mode;
    const id=el.dataset.id||'waste',chartId=el.dataset.chart,model=A.model(id),idx=(model.charts||[]).findIndex(c=>c.id===chartId),sec=document.querySelector(`.an-chart-card[data-chart-id="${chartId}"]`);
    if(idx<0||!sec)return H.render();
    sec.outerHTML=chartHTML(model.charts[idx],id,idx);
    const btn=document.querySelector(`.an-chart-card[data-chart-id="${chartId}"] [data-act="waste-trend-mode"][data-mode="${mode}"]`);if(btn)btn.focus();
  };
  /* NP-HAWK-OP-DASHBOARD-019: Diagram 03 D13 = dua donut setara (Opening / Closing Shift). Hanya persentase di tengah + nama shift.
     Tanpa target, GAP, jumlah shift, legenda, ringkasan, insight atau info tambahan. Abu-abu = sisa yang belum terlaksana / N/A. */
  function dualDonutVisual(c,id){
    const R=54,ring=2*Math.PI*R,pf=v=>Number(v).toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
    const one=s=>{const ok=s.rate!==null&&Number.isFinite(Number(s.rate)),v=ok?Number(s.rate):null,l=ok?Math.max(0,Math.min(v,100))/100*ring:0;
      return `<figure class="an-dd-item" data-shift="${E(s.key)}" data-state="${ok?(v>=100?'full':v>0?'partial':'zero'):'na'}"><svg class="an-dd-svg" viewBox="0 0 140 140" role="img" aria-label="${E(s.label)}: ${E(ok?pf(v):'N/A')}"><circle cx="70" cy="70" r="${R}" fill="none" stroke="#e6e7e2" stroke-width="18"/>${ok&&l>0?`<circle class="an-dd-arc" cx="70" cy="70" r="${R}" fill="none" stroke="${E(s.color)}" stroke-width="18" stroke-dasharray="${l.toFixed(3)} ${(ring-l).toFixed(3)}" transform="rotate(-90 70 70)"${v>=100?'':' stroke-linecap="butt"'}/>`:''}<text x="70" y="77" text-anchor="middle" class="an-dd-value${ok?'':' an-dd-na'}">${E(ok?pf(v):'N/A')}</text></svg><figcaption>${E(s.label)}</figcaption></figure>`;};
    return `<button type="button" class="an-visual-button an-dd" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}">${c.dualDonut.shifts.map(one).join('')}</button>`;
  }
  /* NP-HAWK-OP-DASHBOARD-020: Diagram 02 D13 = grouped bar Executed (hijau) / Not Executed (merah) per outlet, label bilangan bulat di atas
     tiap batang, sumbu Y mulai 0 dengan interval bulat dinamis + ruang label. Outlet tanpa data terverifikasi → "N/A" (bukan 0/0). */
  function outletExecVisual(c,id){
    const outs=c.outletExec.outlets,ser=c.series,vals=outs.flatMap(o=>o.state==='ok'?[o.executed,o.notExecuted]:[]),top0=Math.max(0,...vals);
    const steps=[1,2,5,10,20,25,50,100,200,250,500,1000,2000,5000],step=steps.find(s=>top0*1.12/s<=5)||Math.ceil(top0*1.12/5/1000)*1000,max=Math.max(step,Math.ceil(top0*1.12/step)*step);
    const w=640,h=300,left=46,right=14,top=26,bottom=48,pw=w-left-right,ph=h-top-bottom,y=v=>top+ph-(v/max)*ph;
    let grid='';for(let v=0;v<=max;v+=step)grid+=`<line x1="${left}" y1="${y(v).toFixed(2)}" x2="${w-right}" y2="${y(v).toFixed(2)}" class="an-grid-line"/><text x="${left-8}" y="${(y(v)+4).toFixed(2)}" text-anchor="end" class="an-axis-label">${v.toLocaleString('id-ID')}</text>`;
    const n=Math.max(1,outs.length),slot=pw/n,bw=Math.min(44,slot*0.3),gap=Math.min(8,slot*0.05);let bars='';
    outs.forEach((o,j)=>{const cx=left+slot*j+slot/2;
      if(o.state!=='ok')bars+=`<g class="an-oe-na" data-outlet="${E(o.id)}"><text x="${cx}" y="${(y(0)-10).toFixed(2)}" text-anchor="middle" class="an-oe-na-label">N/A<title>${E(o.label)}: N/A</title></text></g>`;
      else [o.executed,o.notExecuted].forEach((v,i)=>{const x=cx+(i===0?-(bw+gap/2):gap/2),yy=y(v),hh=y(0)-yy;bars+=`<g class="an-oe-bar" data-outlet="${E(o.id)}" data-series="${E(ser[i].name)}"><rect x="${x.toFixed(2)}" y="${yy.toFixed(2)}" width="${bw.toFixed(2)}" height="${Math.max(0,hh).toFixed(2)}" rx="2" fill="${E(ser[i].color)}"><title>${E(o.label)}
${E(ser[i].name)}: ${E(String(v))}</title></rect><text x="${(x+bw/2).toFixed(2)}" y="${(yy-6).toFixed(2)}" text-anchor="middle" class="an-oe-label">${E(String(v))}</text></g>`;});
      bars+=`<text x="${cx}" y="${h-bottom+22}" text-anchor="middle" class="an-category-label">${E(o.label)}</text>`;});
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot an-oe-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(c.title)}" data-ymax="${max}" data-ystep="${step}">${grid}<line x1="${left}" y1="${y(0)}" x2="${w-right}" y2="${y(0)}" class="an-baseline"/>${bars}</svg></button>`;
  }
  /* NP-HAWK-OP-DASHBOARD-021: Diagram 01 D13 = multi-series line per outlet, sumbu Y tetap 0–100%, marker per titik, garis putus di
     titik N/A (tidak diinterpolasi, tidak jadi 0), tanpa label permanen/target/insight. Tooltip: interval + semua outlet dalam lingkup. */
  function shiftTrendVisual(c,id){
    const t=c.shiftTrend,iv=t.intervals,n=iv.length,w=920,h=260,left=58,right=28,top=16,bottom=42,pw=w-left-right,ph=h-top-bottom;
    const x=j=>left+(n<=1?pw/2:pw*j/(n-1)),y=v=>top+(100-v)/100*ph,pv=v=>v===null?'N/A':A.shiftPct(v);
    let grid='';for(let v=0;v<=100;v+=25)grid+=`<line x1="${left}" y1="${y(v).toFixed(2)}" x2="${w-right}" y2="${y(v).toFixed(2)}" class="an-grid-line"/><text x="${left-8}" y="${(y(v)+4).toFixed(2)}" text-anchor="end" class="an-axis-label">${v}%</text>`;
    const tip=j=>[iv[j].long,...t.outlets.map(o=>`${o.label}: ${pv(o.values[j])}`)].join('\n');
    const lines=t.outlets.map(o=>{const sg=[];let cur=[];o.values.forEach((v,j)=>{if(v!==null)cur.push(`${x(j).toFixed(2)},${y(v).toFixed(2)}`);else if(cur.length){sg.push(cur);cur=[];}});if(cur.length)sg.push(cur);
      const sh=TREND_SHAPES[o.shape],tag=sh==='circle'?'circle':sh==='square'?'rect':'polygon';
      return `<g class="an-st-series" data-outlet="${E(o.id)}">`+sg.map(q=>q.length>1?`<polyline class="an-st-line" points="${q.join(' ')}" fill="none" stroke="${o.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`:'').join('')+
        o.values.map((v,j)=>v===null?'':trendMarker(sh,x(j),y(v),3.8,o.color,`class="an-st-point" data-outlet="${E(o.id)}" data-interval="${E(iv[j].key)}" data-value="${E(String(v))}"><title>${E(tip(j))}</title></${tag}>`)).join('')+'</g>';}).join('');
    const stride=Math.max(1,Math.ceil(n/(w<700?8:12))),ticks=iv.map((m,j)=>j%stride===0||j===n-1?`<text x="${x(j).toFixed(2)}" y="${h-18}" text-anchor="middle" class="an-axis-label an-st-tick" data-interval="${E(m.key)}">${E(m.short)}</text>`:'').join('');
    const empty=!t.hasData?`<text x="${(left+pw/2).toFixed(2)}" y="${(top+ph/2).toFixed(2)}" text-anchor="middle" class="an-st-na">N/A</text>`:'';
    return `<button class="an-visual-button" data-act="analytics-detail" ${attr(id,c.id)} aria-label="Buka detail ${E(c.title)}"><svg class="an-plot an-st-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(c.title)}" data-mode="${E(t.mode||'')}">${grid}${empty}${lines}${ticks}</svg></button>`;
  }
  function shiftTrendLegend(c){return `<div class="an-chart-legend an-st-legend">${c.shiftTrend.outlets.map(o=>`<span class="an-legend-item" data-outlet="${E(o.id)}"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">${trendMarker(TREND_SHAPES[o.shape],6,6,4,o.color,'/>')}</svg>${E(o.label)}</span>`).join('')}</div>`;}
  function chartHTML(c,id,index){
    if(c.shiftTrend)return `<section class="an-chart-card an-wide an-st-card" data-chart-id="${E(c.id)}"><div class="an-chart-head"><div><span class="an-widget-index">DIAGRAM ${String(index+1).padStart(2,'0')}</span><h3>${E(c.title)}</h3></div>${outlineAction('analytics-detail','Detail',id,c.id)}</div>${shiftTrendLegend(c)}${shiftTrendVisual(c,id)}</section>`;
    if(c.outletExec)return `<section class="an-chart-card an-oe-card" data-chart-id="${E(c.id)}"><div class="an-chart-head"><div><span class="an-widget-index">DIAGRAM ${String(index+1).padStart(2,'0')}</span><h3>${E(c.title)}</h3></div>${outlineAction('analytics-detail','Detail',id,c.id)}</div>${legend(c,id)}${outletExecVisual(c,id)}</section>`;
    if(c.dualDonut)return `<section class="an-chart-card an-dd-card" data-chart-id="${E(c.id)}"><div class="an-chart-head"><div><span class="an-widget-index">DIAGRAM ${String(index+1).padStart(2,'0')}</span><h3>${E(c.title)}</h3></div>${outlineAction('analytics-detail','Detail',id,c.id)}</div>${dualDonutVisual(c,id)}</section>`;
    const has=chartHasValues(c);
    const visual=c.trend?trendVisual(c,id):!has?emptyChart():c.type==='line'&&c.ytd?ytdLine(c,id)+ytdSections(c,id):c.type==='donut'?donut(c,id):c.type==='line'?line(c,id):c.orientation==='horizontal'?horizontalBars(c,id):verticalBars(c,id);
    const full=c.width==='full'||c.type==='line';
    return `<section class="an-chart-card ${full?'an-wide':''}${c.trend?' an-trend-card':''}" data-chart-id="${E(c.id)}"><div class="an-chart-head"><div><span class="an-widget-index">DIAGRAM ${String(index+1).padStart(2,'0')}</span><h3>${E(c.title)}</h3>${c.info?`<p class="an-chart-info">${E(c.info)}</p>`:''}${c.sourceLabel?`<span class="an-chart-source">${E(c.sourceLabel)}</span>`:''}</div>${outlineAction('analytics-detail','Detail',id,c.id)}</div>${c.ytd?ytdPeriod(c):''}${c.trend?trendHead(c,id)+trendLegend(c,id):legend(c,id)}${visual}<div class="an-insight-slot">${A.insightSummary?A.insightSummary(c,id):`<span>${H.icon('star',14)} Insight AI · simulasi</span>${outlineAction('analytics-insight','Baca insight',id,c.id,'star')}`}</div><div class="an-chart-meta"><span>${c.direction==='neutral'?'Komposisi · tanpa penilaian baik/buruk':E(c.direction==='lower'?'Arah nilai: lebih kecil lebih baik':c.direction==='range'?'Arah nilai: rentang sehat':'Arah nilai: lebih tinggi lebih baik')}</span>${outlineAction('analytics-standard','Lihat standar',id,c.id,'target')}</div></section>`;
  }
  function outletCardsHTML(items,id){
    if(!items?.length)return '';
    return `<div class="an-outlet-cards">${items.map(item=>{const actual=item.actual,target=item.target,ratio=target>0&&actual!==null?actual/target*100:null;return `<button class="an-outlet-card" data-act="analytics-detail" ${attr(id,'outlet-target',`data-category="${E(item.outlet||item.label)}"`)}><span>${E(item.label||H.outletName(item.outlet))}</span><strong>${E(format(actual,item.unit||'currency'))}</strong><div class="an-outlet-progress"><i style="width:${Math.max(0,Math.min(100,ratio||0))}%"></i></div><small>${ratio===null?'Target belum ditetapkan':E(format(ratio,'percent'))+' dari target demo '+E(format(target,item.unit||'currency'))}</small></button>`;}).join('')}</div>`;
  }
  function tableHTML(table,id,tableKey='table0'){
    if(!table?.columns?.length)return '';
    const cols=table.columns,rows=table.rows||[];const q=(H.ui.analyticsQuery||'').toLowerCase();
    const sKeys=[...cols.map(c=>c.key),...(table.searchKeys||[])];/* NP-013: searchKeys opt-in = kolom tersembunyi yang tetap bisa dicari */
    const found=q?rows.filter(r=>sKeys.some(k=>String(r[k]??'').toLowerCase().includes(q))):rows;
    const pageKey=id+':'+tableKey,page=Math.min(Math.max(0,Number(H.ui.analyticsTablePages?.[pageKey]||0)),Math.max(0,Math.ceil(found.length/8)-1)),start=page*8,shown=found.slice(start,start+8);
    /* NP-HAWK-OP-DASHBOARD-012: opsi khusus tabel lebar (variant 'pnl-wide'): kolom beku, label sumber Finance, N/A, baris GRAND TOTAL
       (cakupan filter penuh: tidak ikut pencarian/pagination) dan catatan. Tabel dashboard lain tidak memakai opsi ini → tampilan tetap. */
    const wide=table.variant==='pnl-wide',frozen=wide?Number(table.frozen||0):0,na=table.naText||'—';
    /* NP-HAWK-OP-DASHBOARD-014: variant 'daily' (hanya Revenue Overview): kolom Date beku, Rupiah penuh, "—"/N/A per kolom, Achievement berwarna */
    const daily=table.variant==='daily';
    const cellText=(v,c)=>c.unit?(v===null||v===undefined||!Number.isFinite(Number(v))?(daily&&c.na?c.na:na):format(v,c.unit)):(v??'—');
    /* NP-HAWK-OP-DASHBOARD-013: variant 'doclist' (hanya tabel Bisnis Proses): perataan per kolom, nama dokumen terbungkus, status berwarna + teks */
    const doc=table.variant==='doclist';
    const dFrz=daily?Math.max(1,Number(table.frozenCols||1)):0;/* NP-015: kolom beku 1 (Revenue) atau 2 (Capacity: Date + Outlet) */
    const cellCls=(c,ci,v)=>{if(daily){const k=[];if(ci<dFrz)k.push('an-dfrz','an-dfrz-'+ci);if(ci===dFrz-1)k.push('an-dfrz-last');if(c.unit)k.push('an-num');if(c.strong)k.push('an-dstrong');if(c.align==='center')k.push('an-center');/* NP-018 */if(c.achievement&&v!==undefined)k.push(v===null||!Number.isFinite(Number(v))?'an-ach-na':Number(v)>=100?'an-ach-ok':'an-ach-low');if(c.gap&&v!==undefined)k.push(v===null||!Number.isFinite(Number(v))?'an-gap-na':Number(v)<0?'an-gap-neg':'an-gap-pos');/* NP-016: warna GAP hanya pada sel GAP */return k.length?` class="${k.join(' ')}"`:'';}if(doc){const k=['an-al-'+(c.align||'left')];if(c.wrap)k.push('an-wrap');if(c.status&&v)k.push('an-st an-st-'+String(v).toLowerCase());return ` class="${k.join(' ')}"`;}if(!wide)return '';const k=[];if(ci<frozen)k.push('an-frz an-frz-'+ci);if(ci===frozen-1)k.push('an-frz-last');if(c.unit)k.push('an-num');if(c.finance)k.push('an-fin');if(c.unit&&Number.isFinite(Number(v))&&v!==null&&Number(v)<0)k.push('an-neg');return k.length?` class="${k.join(' ')}"`:'';};
    /* NP-012 v1.1 (E7): tombol Download Excel tepat di kanan CSV, hanya untuk tabel PNL; status proses mencegah klik ganda */
    const busyX=!!H.ui.pnlXlsxBusy,xlsxBtn=wide&&id==='pnl'&&H.pnlExcel?`<button type="button" class="an-xlsx-btn${busyX?' is-busy':''}" data-act="pnl-xlsx" ${busyX?'disabled aria-busy="true"':''}>${busyX?'<span class="an-xlsx-spin" aria-hidden="true"></span>Preparing Excel…':`${H.icon('download',14)} Download Excel`}</button>`:'';
    const busyD=!!H.ui.bpDocXlsxBusy,docBtn=doc&&id==='process'&&H.bpDocExcel?`<button type="button" class="an-xlsx-btn${busyD?' is-busy':''}" data-act="bp-doc-xlsx" ${busyD?'disabled aria-busy="true"':''}>${busyD?'<span class="an-xlsx-spin" aria-hidden="true"></span>Preparing Excel...':`${H.icon('download',14)} Download Excel`}</button>`:'';
    /* NP-014/015: tombol Excel tabel 'daily' dari table.xlsxAct/xlsxBusy/xlsxApi (Revenue: daily-rev-xlsx, Capacity: cap-xlsx) */
    const busyR=daily&&!!H.ui[table.xlsxBusy],emptyR=daily&&!rows.length,dayBtn=daily&&table.xlsxAct&&H[table.xlsxApi]?`<button type="button" class="an-xlsx-btn${busyR?' is-busy':''}${emptyR?' is-empty':''}" data-act="${E(table.xlsxAct)}" ${busyR?'disabled aria-busy="true"':emptyR?'aria-disabled="true"':''}>${busyR?'<span class="an-xlsx-spin" aria-hidden="true"></span>Preparing Excel...':`${H.icon('download',14)} Download Excel`}</button>`:'';
    const xBtn=xlsxBtn||docBtn||dayBtn;
    const tot=wide&&table.totalRow&&rows.length?table.totalRow:null,inc=table.totalIncomplete||[];
    const totalHTML=tot?`<tfoot><tr class="an-total-row">${cols.map((c,ci)=>`<td${cellCls(c,ci,tot[c.key])}>${ci===0?'GRAND TOTAL':E(cellText(tot[c.key],c))}${inc.includes(c.key)?'<small class="an-incomplete">data belum lengkap</small>':''}</td>`).join('')}<td class="an-pnl-act"></td></tr></tfoot>`:'';
    const noteHTML=wide&&table.note?`<p class="an-table-note">${E(table.note)}${inc.length?' Sebagian outlet belum memiliki data pada kolom bertanda "data belum lengkap"; Grand Total kolom tersebut ditampilkan N/A.':''}</p>`:'';
    /* NP-HAWK-OP-DASHBOARD-018: sel status shift (teks + ikon) dan Execution (%) (angka + bar) — hanya kolom opt-in c.shift / c.exec */
    const SX={'Executed':['executed','<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16.2 9.5"/>'],'In Progress':['progress','<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'],'Not Executed':['not','<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>'],'Pending':['pending','<circle cx="12" cy="12" r="9" stroke-dasharray="3 2.6"/><circle cx="8.2" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="15.8" cy="12" r=".9" fill="currentColor"/>']};
    const shiftCell=(v,c)=>{const s=SX[v];if(!s)return `<span class="an-sx an-sx-na">${E(c.na||'N/A')}</span>`;return `<span class="an-sx an-sx-${s[0]}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s[1]}</svg><span>${E(v)}</span></span>`;};
    const execCell=r=>{const v=r.execution;if(v===null||v===undefined||!Number.isFinite(Number(v)))return '<span class="an-exec an-exec-na">N/A</span>';const n=Number(v),tone=n>=100?'full':n>=50?'half':'zero';return `<span class="an-exec an-exec-${tone}"><b>${E(n+'%')}</b><span class="an-exec-bar" role="img" aria-label="Execution ${E(n+'%')}">${n>0?`<i style="width:${Math.min(100,n)}%"></i>`:''}</span>${r.provisional?'<em class="an-exec-tmp">Sementara</em>':''}</span>`;};
    const cellHTML=(r,c)=>daily&&c.shift?shiftCell(r[c.key],c):daily&&c.exec?execCell(r):E(cellText(r[c.key],c));
    const csvBtn=`<button class="an-text-action" data-act="analytics-export" data-id="${E(id)}"${table.csvOwn?` data-table="${E(tableKey)}"`:''}>${H.icon('download',14)} CSV demo</button>`;
    const exportsHTML=xBtn&&table.xlsxFirst?`<div class="an-table-exports">${xBtn}<span class="an-exp-sep" aria-hidden="true">|</span>${csvBtn}</div>`:xBtn?`<div class="an-table-exports">${csvBtn}${xBtn}</div>`:csvBtn;
    const captions={revenue:'Revenue by outlet · detail',pnl:'PNL summary table',capacity:'Capacity & productivity summary',waste:'Tracking waste & stock opname',reviews:'Review source register',satisfaction:'Customer satisfaction by outlet',retention:'Outlet rebooking summary',complaints:'Detail complaint by outlet',tripadvisor:'Outlet ranking & performance',maintenance:'Maintenance detail register',grading:'Tabel progress grading FO',competency:'Profile kompetensi karyawan',grooming:'Shift checklist execution summary',process:'List of business process'};
    return `<section class="an-detail-table${wide?' an-pnl-wide':''}${doc?' an-doclist':''}${daily?' an-daily':''}${daily&&dFrz>1?' an-daily-f2':''}${daily&&table.cls?' '+E(table.cls):''}" data-table-id="${E(id)}"><div class="an-chart-head"><div><span class="an-widget-index">DATA PENDUKUNG</span><h3>${E(table.title||captions[id]||'Detail data')}</h3></div>${exportsHTML}</div><div class="an-table-tools"><label>${H.icon('search',15)}<input id="analytics-table-query" value="${E(H.ui.analyticsQuery||'')}" placeholder="Cari dalam ringkasan…" aria-label="Cari ringkasan dashboard"></label><button class="btn btn-sm" data-act="analytics-search">Cari</button><span${doc?' class="an-doc-count"':''}>${found.length} ${E(table.countLabel||'baris')}${doc?' unik · data demo':daily?E(table.countNote||' · data demo'):' · angka sintetis'}</span></div><div class="table-wrap${wide?' an-pnl-scroll':''}${daily?' an-daily-scroll':''}"><table${wide?' class="an-pnl-table"':doc?' class="an-doc-table"':daily?' class="an-daily-table"':''}><thead><tr>${cols.map((c,ci)=>`<th${cellCls(c,ci)}>${E(c.header||c.label)}${c.sub?`<small class="an-th-sub">${E(c.sub)}</small>`:''}</th>`).join('')}<th${wide?' class="an-pnl-act"':daily?' class="an-daily-act"':''}><span class="sr-only">Detail</span></th></tr></thead><tbody>${shown.map((r,i)=>`<tr>${cols.map((c,ci)=>`<td${cellCls(c,ci,r[c.key])}>${cellHTML(r,c)}</td>`).join('')}<td${wide?' class="an-pnl-act"':''}><button class="an-row-open" data-act="analytics-detail" ${attr(id,'table',`data-category="${E(r[cols[0].key]??String(i+1))}" data-row-key="${E(JSON.stringify(r))}"`)} aria-label="Detail baris ${E(r[cols[0].key]??String(i+1))}">${H.icon('arrow',15)}</button></td></tr>`).join('')||`<tr><td colspan="${cols.length+1}"><div class="empty">${E(daily&&(!rows.length?table.emptyText:table.searchEmptyText)||'Tidak ada data pada periode dan pencarian ini.')}</div></td></tr>`}</tbody>${totalHTML}</table></div>${noteHTML}<div class="an-table-foot"><span>${found.length?start+1:0}–${Math.min(start+8,found.length)} dari ${found.length} · data terverifikasi</span><div class="an-table-pagination"><button class="an-row-open" data-act="analytics-table-page" data-key="${E(pageKey)}" data-next="${page-1}" aria-label="Halaman sebelumnya" ${page===0?'disabled':''}>‹</button><button class="an-row-open" data-act="analytics-table-page" data-key="${E(pageKey)}" data-next="${page+1}" aria-label="Halaman berikutnya" ${start+8>=found.length?'disabled':''}>›</button></div><button class="an-text-action" data-act="analytics-source" data-id="${E(id)}">Lihat sumber & riwayat ${H.icon('arrow',14)}</button></div></section>`;
  }
  function filtersHTML(id){
    const from=H.ui.analyticsFrom||'2026-10-01',to=H.ui.analyticsTo||'2026-10-31';
    return `<form class="an-filters" data-form="analytics-filter"><div class="an-scope"><span class="an-filter-caption">LINGKUP AKTIF</span><b>${H.icon(H.isManager()?'building':'lock',15)} ${E(H.state.outletId==='all'?'Seluruh outlet':H.outletName(H.state.outletId))}</b><small>${H.isManager()?'Ubah melalui pemilih outlet di header':'Terkunci pada penugasan akun'}</small></div><label class="an-date"><span>Dari tanggal</span><input type="date" name="from" value="${E(from)}" required aria-label="Tanggal mulai laporan"></label><label class="an-date"><span>Sampai tanggal</span><input type="date" name="to" value="${E(to)}" required aria-label="Tanggal akhir laporan"></label><button type="submit" class="btn btn-primary">Terapkan</button><button type="button" class="an-text-action" data-act="analytics-reset-dates">Reset</button><div class="an-period-presets" aria-label="Periode cepat"><span>Periode cepat</span><button type="button" data-act="analytics-period" data-from="2026-10-01" data-to="2026-10-31" aria-pressed="${from==='2026-10-01'&&to==='2026-10-31'}" class="${from==='2026-10-01'&&to==='2026-10-31'?'active':''}">Oktober 2026</button><button type="button" data-act="analytics-period" data-from="2026-01-01" data-to="2026-10-31" aria-pressed="${from==='2026-01-01'&&to==='2026-10-31'}" class="${from==='2026-01-01'&&to==='2026-10-31'?'active':''}">Jan–Okt 2026</button></div></form>`;
  }
  H.pages.analytics={
    title:'Dashboard Kinerja Operational',
    subtitle:()=>['manager','assistant','hospitality','supervisor'].includes(H.user().role)?'14 dashboard familiar. Satu sumber data, verifikasi tim, dan insight untuk tindak lanjut.':'Input sumber data sesuai tugas Anda. Hasil terverifikasi mengisi dashboard tim.',
    phase:'F-OP02 / F-OP08 / F-OP10',
    contract:'Cakupan 14 halaman Looker telah diinventarisasi. Data sintetis berasal dari shared records lokal; sumber engine read-only. Rumus, widget-level parity, threshold resmi, RBAC server, integrasi AI dan API tetap harus divalidasi. Tidak mengganti POS existing.',
    actions:()=>`<button class="btn btn-sm" data-act="analytics-source" data-id="${E(idNow())}">${H.icon('link',14)} Sumber data</button>`,
    render(){
      A.ensure();const definitions=visibleDefs();if(!definitions.length)return '<div class="empty">Belum ada dashboard sesuai akses akun ini. Gunakan tugas operasional untuk mengirim bukti.</div>';const id=idNow(),d=def(id);H.ui.analyticsId=id;const model=A.model(id);const tab=H.ui.analyticsTab||(['manager','assistant','hospitality','supervisor'].includes(H.user().role)?'dashboard':'entry');
      const cards=model.cardGroups?'':(model.cards||[]).map((c,i)=>cardHTML(c,id,i)).join('');
      const charts=(model.charts||[]).map((c,i)=>chartHTML(c,id,i)).join('');
      const tables=(model.tables?.length?model.tables:[model.table]).filter(Boolean);
      const extraTablesHTML=tables.map((t,i)=>tableHTML(t,id,'table'+i)).join('');
      return `<section class="an-workspace"><div class="an-report-main"><header class="an-report-heading"><div><div class="an-breadcrumb">DASHBOARD <span>/</span> ${(()=>{const nav=A.navDefinitions?A.navDefinitions():definitions,i=nav.findIndex(x=>x.id===id);return i<0?'TIDAK DITAMPILKAN DI MENU':String(i+1).padStart(2,'0')+' DARI '+nav.length;})()}</div><h2>${E(d.title)}</h2><p>${E(d.description||'Operational standards & performance')}</p></div><span class="an-demo-label">DEMO DATA</span></header>${filtersHTML(id)}<div class="an-tabbar" role="tablist" aria-label="Tampilan dashboard"><button class="${tab==='dashboard'?'active':''}" role="tab" aria-selected="${tab==='dashboard'}" data-act="analytics-tab" data-id="dashboard">${H.icon('chart',15)} Dashboard</button><button class="${tab==='entry'?'active':''}" role="tab" aria-selected="${tab==='entry'}" data-act="analytics-tab" data-id="entry">${H.icon('checklist',15)} Data & verifikasi</button><span class="an-source-pill">${E(schemaTag(d))}</span></div><div class="an-period-meta"><span>${H.icon('calendar',14)} ${E(dateLabel(H.ui.analyticsFrom||'2026-10-01'))} — ${E(dateLabel(H.ui.analyticsTo||'2026-10-31'))}</span><span>${E(d.sourceOwner||'Operational')} · ${Number(model.verifiedCount||0).toLocaleString('id-ID')} data terverifikasi</span></div>${tab==='entry'?(A.entryPanel?A.entryPanel(id):'<div class="empty">Form sumber data sedang disiapkan.</div>'):`<div class="an-toolbar"><p>Klik kartu atau diagram untuk menelusuri sumber dan tindak lanjut.</p><div>${id==='process'&&H.bpExport&&H.bpExport.canExport()?`<button class="btn btn-sm an-export-btn" data-act="bp-export-open">${H.icon('download',14)} Export</button>`:''}<button class="btn btn-sm" data-act="analytics-standard" data-id="${E(id)}">${H.icon('target',14)} Standar</button><button class="btn btn-primary btn-sm" data-act="analytics-entry" data-id="${E(id)}" data-group="${E(d.group)}">${H.icon(d.sourceMode==='integrated'?'link':'plus',14)} ${d.sourceMode==='integrated'?'Buka sumber data':'Input data tim'}</button></div></div>${id==='competency'?`<div class="an-competency-layout"><div class="an-kpis an-kpis-vertical">${cards}</div><div>${tableHTML(model.table,id)}</div></div><div class="an-charts">${charts}</div>`:`${model.cardGroups?groupedCardsHTML(model,id):`<div class="an-kpis ${(model.cards||[]).some(c=>c.shiftExec)?'an-kpis-shift':(model.cards?.length||0)<=2?'an-kpis-compact':''}" style="--an-card-count:${Math.min(4,model.cards?.length||4)}">${cards}</div>`}<div class="an-charts">${charts}</div>${outletCardsHTML(model.outletCards,id)}${extraTablesHTML}`}<div class="an-decision-path"><span>${H.icon('chart',18)} Baca dashboard</span><b>→</b><span>${H.icon('star',18)} Tinjau insight</span><b>→</b><span>${H.icon('checklist',18)} Buat tindak lanjut</span><b>→</b><span>${H.icon('target',18)} Review di RACE</span><button class="an-text-action" data-page="race">Buka RACE ${H.icon('arrow',14)}</button></div>`}<footer class="an-report-footer"><span>Operational Report · versi demo 19 Nov 2026</span><span>Entri → verifikasi → dashboard → keputusan</span></footer></div></section>`;
    }
  };
  H.actions['analytics-open']=el=>{if(!H.has('analytics'))return; if(!visibleDefs().some(d=>d.id===el.dataset.id))return H.toast('Dashboard tidak termasuk lingkup akun ini.');H.ui.analyticsId=el.dataset.id;H.ui.analyticsTab='dashboard';H.ui.analyticsQuery='';H.render();document.querySelector('.an-report-heading')?.scrollIntoView({block:'start',behavior:'smooth'});};
  H.actions['analytics-tab']=el=>{H.ui.analyticsTab=el.dataset.id==='entry'?'entry':'dashboard';H.render();};
  H.forms['analytics-filter']=fd=>{const from=String(fd.get('from')||''),to=String(fd.get('to')||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to)return H.toast('Tanggal mulai harus sebelum atau sama dengan tanggal akhir.');H.ui.analyticsFrom=from;H.ui.analyticsTo=to;H.render();H.toast('Periode laporan diperbarui.');};
  H.actions['analytics-period']=el=>{const from=el.dataset.from,to=el.dataset.to;if(!['2026-10-01','2026-01-01'].includes(from)||to!=='2026-10-31')return;H.ui.analyticsFrom=from;H.ui.analyticsTo=to;H.ui.analyticsTablePages={};H.render();H.toast('Periode '+(from==='2026-01-01'?'Jan–Okt 2026':'Oktober 2026')+' diterapkan.');};
  H.actions['analytics-reset-dates']=()=>{H.ui.analyticsFrom='2026-10-01';H.ui.analyticsTo='2026-10-31';H.render();};
  H.actions['analytics-table-page']=el=>{H.ui.analyticsTablePages??={};H.ui.analyticsTablePages[el.dataset.key]=Math.max(0,Number(el.dataset.next)||0);H.render();};
  H.actions['analytics-search']=()=>{H.ui.analyticsTablePages={};H.ui.analyticsQuery=document.getElementById('analytics-table-query')?.value||'';H.render();};
  H.actions['analytics-export']=el=>{
    if(!H.has('analytics'))return;const id=el.dataset.id;if(A.canViewDashboard&&!A.canViewDashboard(id))return H.toast('Ekspor di luar lingkup akun ini.');const mdl=A.model(id),own=/^table\d+$/.test(el.dataset.table||'')?(mdl.tables||[])[Number(el.dataset.table.slice(5))]:null;/* NP-016: tabel dengan csvOwn mengekspor dirinya sendiri */const table=own&&own.csvOwn?own:mdl.table;if(!table?.columns?.length)return H.toast('Belum ada data untuk diekspor.');
    const safe=v=>{let text=String(v??'');if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
    /* NP-012: tabel 'pnl-wide' → nilai tidak tersedia ditulis N/A (beda dari 0) dan baris GRAND TOTAL di akhir; tabel lain tetap. */
    /* NP-014: tabel 'daily' → 10 kolom, angka mentah, Achievement 1 desimal, nilai tanpa sumber "—" / rasio N/A (sesuai kolom). */
    if(table.variant==='daily'&&table.csvEmptyMsg&&!(table.rows||[]).length)return H.toast(table.csvEmptyMsg);/* NP-018: sumber belum tersedia / tidak ada data → tidak membuat file kosong */
    if(table.variant==='daily'){const miss=v=>v===null||v===undefined||!Number.isFinite(Number(v));const cell=(row,c)=>{if(c.csvKey)return safe(row[c.csvKey]);/* NP-018 */const v=row[c.key];if(!c.unit)return safe(c.na&&(v===null||v===undefined)?c.na:v);if(miss(v))return safe(c.na||'—');if(c.csvFull)return String(Number(v));/* NP-015: presisi penuh */return c.unit==='pct1'?String(Math.round(Number(v)*10)/10):c.unit==='int'?String(Math.round(Number(v))):String(Math.round(Number(v)));};
      const csvD=[table.columns.map(c=>safe(c.label)).join(','),...table.rows.map(row=>table.columns.map(c=>cell(row,c)).join(','))].join('\r\n');H.download(`HAWK-${id}${table.csvName?'-'+table.csvName:''}-demo-${H.state.outletId}.csv`,'\uFEFF'+csvD);return H.toast('Ekspor hanya data demo dalam lingkup Anda.');}
    const naCsv=table.variant==='pnl-wide'?(table.naText||'N/A'):null,cellCsv=(row,c)=>naCsv&&c.unit&&(row[c.key]===null||row[c.key]===undefined||!Number.isFinite(Number(row[c.key])))?naCsv:row[c.key];
    const bodyRows=[...table.rows,...(naCsv&&table.totalRow&&table.rows.length?[table.totalRow]:[])];
    const csv=[table.columns.map(c=>safe(c.label)).join(','),...bodyRows.map(row=>table.columns.map(c=>{const v=cellCsv(row,c);return naCsv&&typeof v==='number'&&Number.isFinite(v)?String(v):safe(v);}).join(','))].join('\r\n');H.download(`HAWK-${id}-demo-${H.state.outletId}.csv`,'\uFEFF'+csv);H.toast('Ekspor hanya data demo dalam lingkup Anda.');
  };
})();
