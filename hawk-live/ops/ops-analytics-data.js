/* HAWK Operational · module "analytics-data" — diadaptasi dari paket Owner A02 v1.2 (tools/ops-from-prototype.py). DATA DEMO / SIMULASI. */
(function () {
  'use strict';
  const H = window.OPX;
  const A = H.analytics = H.analytics || {};
  const colors = ['#065b2b','#dfa24d','#b64445','#afc45e','#2aa6b0','#8664aa'];
  const management = ['manager','assistant','hospitality','supervisor'];
  const qualityGroups = ['feedback','complaints','tripadvisor','grading','competency','grooming','process'];
  const criticalGroups = ['waste','complaints','maintenance','process'];
  const n = x => Number.isFinite(Number(x)) ? Number(x) : 0;
  const sum = (rows, fn) => rows.reduce((s,r) => s + n(fn(r)), 0);
  const avg = (rows, fn) => rows.length ? sum(rows,fn) / rows.length : null;
  const pct = (num, den) => den > 0 ? num / den * 100 : null;
  const round = x => Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
  const short = id => H.outlets.find(o=>o.id===id)?.short || id;
  const safeDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  const mins = (a,b) => { const x=Date.parse(a),y=Date.parse(b); return Number.isFinite(x)&&Number.isFinite(y)&&y>=x?(y-x)/60000:null; };
  A.definitions = [
    ['revenue','Revenue Overview','Revenue Overview','revenue','POS','integrated','Pendapatan service dan retail, tren harian, kontribusi outlet, serta target periode.'],
    ['pnl','Profit & Loss','Profit & Loss','finance','Finance / Accounting','integrated','Revenue, biaya, laba bersih dan selisih terhadap rencana dari pembukuan Finance.'],
    ['capacity','Capacity & Productivity','Capacity & Productivity','capacity','POS + HRD','integrated','Pemanfaatan ruang, produktivitas terapis dan presensi dengan satuan yang eksplisit.'],
    ['waste','Waste & Accuracy','Waste & Accuracy','waste','Operational → Inventory','manual','Catatan waste dan pemeriksaan fisik stok; posting persediaan tetap di Inventory.'],
    ['reviews','Customer Review & Satisfaction','Customer Review','feedback','Operational / Hospitality','manual','Review online dan offline dari catatan feedback yang sama.'],
    ['satisfaction','Customer Satisfaction & Complaints','Customer Satisfaction','feedback','Operational / Hospitality','manual','Kepuasan, distribusi bintang dan feedback tidak puas; kasus komplain ditangani terpisah.'],
    ['retention','Rebooking & Customer Retention','Rebooking Customer','customer','POS + Sales / CRM','integrated','Tamu unik baru dan kembali. Repeat customer dibedakan dari booking kunjungan berikutnya.'],
    ['complaints','Complain Handling Performance','Handling Complain','complaints','Operational / Hospitality','manual','Kasus, waktu respons, resolusi dan status penanganan komplain.'],
    ['tripadvisor','Tripadvisor Performance','Tripadvisor Performance','tripadvisor','Hospitality / Commercial','manual','Snapshot rank dan rating per outlet, dengan tanggal serta bukti sumber.'],
    ['maintenance','Maintenance Performance','Maintenance Performance','maintenance','Operational / Maintenance','manual','Insiden fasilitas, respons, kategori dan status penyelesaian.'],
    ['grading','Grading Front Office Project','Grading FO','grading','Hospitality + HRD','manual','Tahapan program grading, bobot, progress dan bukti hasil.'],
    ['competency','Team Competency & Readiness','Team Competency','competency','HRD + Operational','manual','Penilaian kompetensi terapis, reception dan attendant sesuai instrumen.'],
    ['grooming','Operational Control','Operational Control','grooming','Operational / Hospitality','manual','Pelaksanaan pemeriksaan grooming dan hasil kepatuhan per outlet.'],
    ['process','Business Process Document','Bisnis Proses','process','Operational / Hospitality','manual','Dokumen bisnis proses, status persetujuan, versi dan pemilik proses.']
  ].map(([id,title,navLabel,group,sourceOwner,sourceMode,description])=>({id,title,navLabel,group,sourceOwner,sourceMode,description}));
  const text = (key,label,extra={})=>({key,label,type:'text',required:true,...extra});
  const number = (key,label,extra={})=>({key,label,type:'number',required:true,min:0,step:'any',...extra});
  const select = (key,label,options,extra={})=>({key,label,type:'select',required:true,options,...extra});
  const when = (key,label,extra={})=>({key,label,type:'datetime-local',required:true,...extra});
  const teamRoles=['manager','assistant','supervisor','head'];
  /* NP-HAWK-OP-BISNIS-PROSES-001: Pemilik Proses (multi) untuk dokumen Divisi Operasional. Bukan role akun dan tidak memberi akses.
     PROCESS_OWNER_HEAD hanya dipakai agar Head tetap melihat/meninjau dokumen bagiannya sendiri (D5, disetujui Aji 9 Des 2026). */
  const PROCESS_OWNERS=[{value:'receptionist',label:'Receptionist'},{value:'reservasi',label:'Reservasi'},{value:'spa-therapist',label:'Spa Therapist'},{value:'spa-attendant',label:'Spa Attendant'},{value:'spv',label:'SPV'}];
  const PROCESS_OWNER_HEAD={receptionist:'reception','spa-therapist':'therapist','spa-attendant':'attendant'};
  A.PROCESS_OWNERS=PROCESS_OWNERS;A.PROCESS_OWNER_HEAD=PROCESS_OWNER_HEAD;
  /* NP-HAWK-OP-DASHBOARD-012 (PIC Tika, D1–D3 disetujui Aji 15 Des 2026): 13 kategori biaya operasional tambahan dan
     Net Profit resmi Finance sebagai field DEMO pada ledger Finance. Porsi terhadap Total expense hanya fixture sintetis;
     jumlah 17 kategori sengaja lebih kecil dari Total expense (kategori lain Finance tidak ditampilkan ke Operational).
     netProfit = angka Finance demo (pada fixture = revenue − expense); Operational tidak menghitung ulang. */
  const PNL_DEMO_FIELDS=[['laundry','Laundry',.03],['foodBeverage','Food & beverage',.02],['bodyCare','Body care',.04],['hairCare','Hair care',.015],['facialCare','Facial care',.025],['supplies','Supplies',.035],['flowerBath','Flower bath',.015],['decoration','Decoration',.01],['water','Water',.02],['internet','Internet',.008],['retailCost','Retail cost',.04],['shippingDiscount','Shipping & discount',.012],['depreciation','Depreciation costs',.045]];
  const pnlDemoValues=(values,oi)=>{const ex=Number(values.expense)||0,out={};PNL_DEMO_FIELDS.forEach(([k,,share],i)=>{out[k]=Math.round(ex*share*(1+(((oi+i)%3)-1)*.08));});out.netProfit=(Number(values.revenue)||0)-ex;return out;};
  A.PNL_DEMO_FIELDS=PNL_DEMO_FIELDS;
  /* Urutan 17 kategori sesuai NP-012 04.1 (kolom 03–19); 4 field existing dipakai ulang sebagai padanan demo (D2). */
  A.PNL_COLUMNS=[['laundry','Laundry'],['advertising','Promotion'],['foodBeverage','Food & Beverage'],['bodyCare','Body Care'],['hairCare','Hair Care'],['facialCare','Facial Care'],['supplies','Supplies'],['flowerBath','Flower Bath'],['decoration','Decoration'],['cleaning','Cleanliness'],['maintenance','Maintenance'],['electricity','Electricity'],['water','Water'],['internet','Internet'],['retailCost','Retail Cost'],['shippingDiscount','Shipping & Discount'],['depreciation','Depreciation Costs']];
  A.schemas = {
    revenue:{label:'Transaksi service & retail',owner:'POS existing',mode:'integrated',roles:[],departments:[],fields:[text('invoiceRef','Invoice ID'),select('category','Jenis penjualan',['Service','Retail']),number('amount','Revenue net demo',{unit:'currency'}),text('roomType','Kategori ruang')]},
    finance:{label:'Rekap pembukuan outlet',owner:'Finance / Accounting',mode:'integrated',roles:[],departments:[],fields:[text('ledgerRef','Referensi ledger'),number('revenue','Revenue',{unit:'currency'}),number('expense','Total expense',{unit:'currency'}),number('profitTarget','Target profit demo',{unit:'currency'}),number('advertising','Advertising & promotion',{unit:'currency'}),number('cleaning','Kebersihan',{unit:'currency'}),number('electricity','Listrik',{unit:'currency'}),number('maintenance','Repair & maintenance',{unit:'currency'}),number('peopleUsagePercent','People budget usage (persen saja)',{unit:'percent'}),...PNL_DEMO_FIELDS.map(([k,l])=>number(k,l,{unit:'currency',required:false})),number('netProfit','Net profit (Finance)',{unit:'currency',min:-1e15,required:false})]},
    capacity:{label:'Kapasitas & presensi',owner:'POS / HRD',mode:'integrated',roles:[],departments:[],fields:[number('roomMinutes','Menit ruang terpakai'),number('availableRoomMinutes','Menit ruang tersedia'),number('therapistMinutes','Menit layanan terapis'),number('therapistCount','Terapis terjadwal',{step:1}),number('absenceCount','Kejadian tidak hadir',{step:1})]},
    waste:{label:'Waste & pemeriksaan stok',owner:'Attendant / Reception → Supervisor → Inventory',mode:'manual',roles:[...teamRoles,'attendant','reception'],departments:['attendant','reception'],fields:[select('kind','Jenis catatan',['Waste','Stock opname']),select('category','Kelompok',['BHP','Retail']),text('item','Nama item'),number('quantity','Jumlah waste',{required:false,default:0}),number('unitCost','Nilai satuan referensi',{unit:'currency',required:false,default:0}),number('systemQty','Jumlah menurut stok',{required:false,default:0}),number('countedQty','Jumlah fisik',{required:false,default:0}),text('unit','Satuan',{default:'pcs'}),text('reason','Alasan / catatan pemeriksaan')]},
    feedback:{label:'Review & feedback tamu',owner:'Reception / Hospitality',mode:'manual',roles:[...teamRoles,'hospitality','reception'],departments:['reception'],fields:[text('visitRef','Referensi kunjungan (demo)'),select('channel','Channel',['Online','Offline']),select('platform','Sumber',['Google','Tripadvisor','Form outlet']),number('rating','Rating 1–5',{min:1,max:5,step:1}),select('satisfaction','Pernyataan tamu',['Puas','Tidak puas']),text('comment','Catatan feedback',{type:'textarea',required:false})]},
    customer:{label:'Riwayat kunjungan tamu',owner:'POS / Sales CRM',mode:'integrated',roles:[],departments:[],fields:[text('customerRef','Customer ID'),text('visitRef','Visit ID'),select('segment','Segmen',['New','Repeat']),text('firstVisitDate','Tanggal kunjungan pertama')]},
    complaints:{label:'Kasus komplain & service recovery',owner:'Reception / Hospitality → Supervisor',mode:'manual',roles:[...teamRoles,'hospitality','reception'],departments:['reception'],fields:[text('caseRef','Referensi kasus'),select('platform','Sumber',['Offline','Google','Tripadvisor','WhatsApp']),select('category','Kategori',['Service','Waiting time','Cleanliness','Billing','Other']),/* NP-COMPLAIN-003: wajib hanya saat kirim verifikasi (checkGuest) */text('guestName','Guest Name',{required:false}),/* NP-COMPLAIN-002 */select('complaintLevel','Complaint Level',['Minor','Moderate','Major','Complex']),when('openedAt','Waktu diterima'),when('respondedAt','Waktu respons pertama',{required:false}),select('state','Status kasus',['Open','In progress','Resolved']),when('resolvedAt','Waktu selesai',{required:false}),text('resolution','Tindakan / hasil',{type:'textarea'})]},
    tripadvisor:{label:'Snapshot Tripadvisor',owner:'Hospitality / Commercial',mode:'manual',roles:[...teamRoles,'hospitality','reception'],departments:['reception'],fields:[number('rank','Peringkat',{min:1,step:1}),number('rating','Rating 1–5',{min:1,max:5,step:0.1}),number('reviewCount','Jumlah review saat snapshot',{step:1}),text('sourceRef','URL / referensi halaman outlet')]},
    maintenance:{label:'Insiden & pekerjaan maintenance',owner:'Attendant / Maintenance → Supervisor',mode:'manual',roles:[...teamRoles,'attendant','security'],departments:['attendant','security'],fields:[text('ticketRef','Ticket / asset reference'),select('category','Kategori',['Cleanliness / Hygiene','Electrical','Equipment / Tools','Furniture','HVAC','Building']),when('openedAt','Waktu dilaporkan'),when('respondedAt','Respons pertama',{required:false}),select('state','Status',['Open','In progress','Reschedule','Done']),when('resolvedAt','Waktu selesai',{required:false}),text('description','Temuan / tindakan',{type:'textarea'})]},
    grading:{label:'Tahapan program grading FO',owner:'Hospitality / HRD',mode:'manual',roles:[...teamRoles,'hospitality','reception'],departments:['reception'],fields:[text('programRef','Program ID'),text('milestone','Tahapan kerja'),select('grade','Grade fokus',['Grade A','Grade B','Grade C']),select('phase','Tahap',['Penyusunan materi','Pelatihan','Evaluasi','Validasi']),number('weight','Bobot relatif',{min:0.01,max:100}),number('progress','Progress',{unit:'percent',max:100}),text('pic','PIC (nama demo)')]},
    competency:{label:'Assessment kompetensi',owner:'Assessor HRD / Head / Hospitality',mode:'manual',roles:[...teamRoles,'hospitality'],departments:['reception','therapist','attendant'],fields:[text('employeeRef','Employee ID (demo)'),select('department','Departemen',['reception','therapist','attendant']),text('instrument','Instrumen / versi'),number('achieved','Poin diperoleh'),number('possible','Poin maksimum',{min:1}),text('note','Catatan assessor',{type:'textarea',required:false})]},
    grooming:{label:'Pemeriksaan grooming',owner:'Head departemen / Supervisor',mode:'manual',roles:[...teamRoles,'hospitality','reception','therapist','attendant','security'],departments:['reception','therapist','attendant','security'],fields:[text('employeeRef','Employee ID (demo)'),select('department','Departemen',['reception','therapist','attendant','security']),select('checkStatus','Hasil pemeriksaan',['Sesuai','Perlu perbaikan','Belum diperiksa']),text('checklistVersion','Versi checklist',{default:'GROOM-DEMO-01'}),text('note','Catatan perbaikan',{type:'textarea',required:false})]},
    process:{label:'Dokumen bisnis proses',owner:'Process owner → Supervisor / Manager',mode:'manual',roles:[...teamRoles,'hospitality'],departments:['reception','therapist','attendant','security'],division:{key:'operasional',label:'Operasional',display:'Operasional (divisi)'},dateLabel:'Tanggal Pengesahan',dateHelp:'Tanggal dokumen disahkan. Untuk status Processed isi tanggal pengajuan, lalu perbarui saat Approved.',fields:[text('documentRef','Document ID'),text('title','Judul bisnis proses'),number('createdYear','Tahun Pembuatan',{min:2000,max:2100,step:1,format:'year',default:()=>new Date().getFullYear(),help:'Tahun dokumen dibuat (YYYY); boleh berbeda dengan tahun pengesahan.'}),text('version','Versi'),{key:'processOwners',label:'Pemilik Proses',type:'multiselect',required:true,placeholder:'Pilih Pemilik Proses',unitLabel:'bagian',options:PROCESS_OWNERS},select('state','Status dokumen',['Processed','Approved']),text('note','Ringkasan perubahan',{type:'textarea',required:false})],legacyFields:[number('year','Tahun berlaku (data lama)',{required:false,format:'year'}),select('department','Pemilik proses (data lama)',['reception','therapist','attendant','security','management'],{required:false})]}
  };
  A.format=(value,unit='number')=>{
    if(value===null||value===undefined||!Number.isFinite(Number(value)))return '—';
    const v=Number(value);
    if(unit==='currency')return H.compact(v);
    if(unit==='percent')return v.toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
    if(unit==='idr')return H.money(v);/* NP-014: Rupiah penuh */
    if(unit==='pct1')return v.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';/* NP-014: 1 desimal */
    if(unit==='int')return Math.round(v).toLocaleString('id-ID');
    if(unit==='pct2')return v.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';/* NP-016: 2 desimal */
    if(unit==='pp'){const r=Math.round(v*100)/100,z=r===0||Object.is(r,-0);return (z?'':r>0?'+':'\u2212')+Math.abs(z?0:r).toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2})+' pp';}/* NP-016: GAP poin persen, tanpa −0 */
    if(unit==='rating')return v.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:2})+' / 5';
    if(unit==='hours')return v.toLocaleString('id-ID',{maximumFractionDigits:2})+' jam';
    return v.toLocaleString('id-ID',{maximumFractionDigits:2});
  };
  const withPnl=(oi,values)=>({...values,...pnlDemoValues(values,oi)});
  const makeSeed=()=>{
    const records=[];let seq=0;
    const add=(group,outlet,date,values,extra={})=>records.push({id:'SRC-DEMO-'+String(++seq).padStart(5,'0'),group,outlet,date,status:'verified',authorId:'seed-demo',values,evidence:'Fixture sintetis untuk pengujian interface; bukan data JAENS.',verifiedBy:'seed-reviewer',createdAt:date+'T09:00:00+08:00',...extra});
    H.outlets.forEach((o,oi)=>{
      let monthRevenue=0;
      for(let day=1;day<=31;day++){
        const date='2026-10-'+String(day).padStart(2,'0');
        const service=2400000+oi*360000+((day*7+oi*3)%11)*110000;
        const retail=150000+((day+oi)%6)*45000;
        monthRevenue+=service+retail;
        add('revenue',o.id,date,{invoiceRef:'INV-DEMO-'+o.id+'-'+day+'-S',category:'Service',amount:service,roomType:['Couple Room','Single Room','Foot Massage Room','Salon Room','Beauty Room'][(day+oi)%5]});
        add('revenue',o.id,date,{invoiceRef:'INV-DEMO-'+o.id+'-'+day+'-R',category:'Retail',amount:retail,roomType:'Retail'});
        add('capacity',o.id,date,{roomMinutes:650+((day*17+oi*63)%700),availableRoomMinutes:6*8*60,therapistMinutes:870+((day*13+oi*57)%650),therapistCount:6+oi,absenceCount:(day+oi)%13===0?1:0});
      }
      const expense=Math.round(monthRevenue*(0.63+oi*.015));
      add('finance',o.id,'2026-10-31',withPnl(oi,{ledgerRef:'GL-DEMO-'+o.id+'-202610',revenue:monthRevenue,expense,profitTarget:Math.round(monthRevenue*.35),advertising:Math.round(expense*.08),cleaning:Math.round(expense*.055),electricity:Math.round(expense*.095),maintenance:Math.round(expense*.065),peopleUsagePercent:88+oi*3,revenueTarget:Math.round(monthRevenue*(1.08-oi*.045)),note:'Ringkasan demo Finance; payroll individual tidak disertakan. People menunjukkan pemakaian budget pada snapshot terakhir.'}));
      [4,11,18,25].forEach((day,di)=>{
        const date='2026-10-'+String(day).padStart(2,'0');
        add('waste',o.id,date,{kind:'Waste',category:'BHP',item:'Massage oil (demo)',quantity:1+(oi+di)%4,unitCost:45000,systemQty:0,countedQty:0,unit:'botol',reason:'Catatan fisik kerusakan kemasan demo'});
        if(di%2===0)add('waste',o.id,date,{kind:'Waste',category:'Retail',item:'Retail sample (demo)',quantity:oi===2?0:1,unitCost:75000,systemQty:0,countedQty:0,unit:'pcs',reason:'Produk rusak demo'});
        add('waste',o.id,date,{kind:'Stock opname',category:'BHP',item:'Hand towel (demo)',quantity:0,unitCost:0,systemQty:50,countedQty:((oi+di)%4===0)?49:50,unit:'pcs',reason:'Pemeriksaan fisik; menunggu aturan posting Inventory'});
        for(let j=0;j<8;j++){
          const dissatisfied=(oi+di+j)%13===0;
          add('feedback',o.id,date,{visitRef:'VIS-DEMO-'+o.id+'-'+day+'-'+j,channel:j%3===0?'Online':'Offline',platform:j%3===0?(j%2?'Tripadvisor':'Google'):'Form outlet',rating:dissatisfied?2:(j%4?5:4),satisfaction:dissatisfied?'Tidak puas':'Puas',comment:'Feedback sintetis '+(j+1)});
        }
        add('tripadvisor',o.id,date,{rank:35-oi*6-di*2,rating:4.5+((oi+di)%4)*.1,reviewCount:180+oi*70+di*15,sourceRef:'Referensi snapshot demo (tidak diambil dari Tripadvisor)'});
        const opened=date+'T10:00:00+08:00';
        add('maintenance',o.id,date,{ticketRef:'MT-DEMO-'+o.id+'-'+day,category:['Electrical','HVAC','Furniture','Equipment / Tools'][di],openedAt:opened,respondedAt:date+'T10:'+String(10+oi*4+di*2).padStart(2,'0')+':00+08:00',state:di===3?'Reschedule':'Done',resolvedAt:di===3?'':date+'T12:30:00+08:00',description:'Perawatan fasilitas demo'});
        ['reception','therapist','attendant','security'].forEach((department,pi)=>add('grooming',o.id,date,{employeeRef:'EMP-DEMO-'+o.id+'-'+department,department,checkStatus:(oi+di+pi)%17===0?'Belum diperiksa':(oi+di+pi)%11===0?'Perlu perbaikan':'Sesuai',checklistVersion:'GROOM-DEMO-01',note:'Pemeriksaan demo'}));
      });
      for(let j=0;j<20;j++){
        const date='2026-10-'+String(2+j).padStart(2,'0');
        add('customer',o.id,date,{customerRef:'CUS-DEMO-'+o.id+'-'+j,visitRef:'VIS-DEMO-'+o.id+'-'+j,segment:j%(5-oi)===0?'Repeat':'New',firstVisitDate:j%(5-oi)===0?'2026-08-10':date});
      }
      for(let j=0;j<3+oi;j++){
        const day=5+j*3,date='2026-10-'+String(day).padStart(2,'0');
        const next='2026-10-'+String(day+1).padStart(2,'0');
        add('complaints',o.id,date,{caseRef:'CASE-DEMO-'+o.id+'-'+j,platform:['Offline','Google','WhatsApp','Tripadvisor'][j%4],category:['Service','Waiting time','Cleanliness'][j%3],openedAt:date+'T09:00:00+08:00',respondedAt:date+'T09:15:00+08:00',state:j===2?'Open':'Resolved',resolvedAt:j===2?'':(j%3===0?next+'T13:00:00+08:00':date+'T12:00:00+08:00'),resolution:'Tindak lanjut sintetis untuk demo alur'});
      }
      ['Modul service excellence','Pelatihan handling complaint','Evaluasi payment handling','Validasi FO system knowledge'].forEach((milestone,j)=>add('grading',o.id,'2026-10-'+String(7+j*6).padStart(2,'0'),{programRef:'FO-DEMO-'+o.id,milestone,grade:j%2?'Grade B':'Grade C',phase:['Penyusunan materi','Pelatihan','Evaluasi','Validasi'][j],weight:25,progress:j<2?100:Math.max(20,85-oi*7-j*5),pic:'PIC demo '+o.short}));
      ['therapist','reception','attendant'].forEach((department,j)=>{for(let k=1;k<=3;k++)add('competency',o.id,'2026-10-20',{employeeRef:'EMP-DEMO-'+o.id+'-'+department+'-'+k,department,instrument:'COMP-DEMO-v1',achieved:65+((oi*8+j*6+k*7)%31),possible:100,note:'Assessment sintetis; bukan hasil penilaian karyawan'});});
      ['Penerimaan pelanggan','Monitoring grooming','Pengelolaan linen','Handling complaint','Persiapan beverage','Pemeriksaan keamanan'].forEach((title,j)=>add('process',o.id,'2026-10-'+String(3+j*4).padStart(2,'0'),{documentRef:'DOC-DEMO-'+o.id+'-'+j,title,year:2026,version:'1.'+j,department:['reception','management','attendant','reception','attendant','security'][j],state:j===4&&oi%2===0?'Processed':'Approved',note:'Dokumen contoh'}));
    });
    // Historical fixtures are source events, never independently fabricated chart points.
    // October remains unchanged; previous months use documented synthetic seasonality.
    const october=records.slice();
    const seasonality=[.73,.81,.76,.86,.89,.93,1.04,.98,.94];
    for(let month=1;month<=9;month++){
      const ym='2026-'+String(month).padStart(2,'0');
      const daysInMonth=new Date(Date.UTC(2026,month,0)).getUTCDate();
      const factor=seasonality[month-1];
      october.filter(r=>['revenue','capacity','waste','maintenance','grooming'].includes(r.group)).forEach(original=>{
        const day=Number(original.date.slice(8));if(day>daysInMonth)return;
        const date=ym+'-'+String(day).padStart(2,'0'),values={...original.values};
        const seedNumber=Number(original.id.slice(-5));
        if(original.group==='revenue'){
          values.amount=Math.round(values.amount*factor);
          values.invoiceRef=values.invoiceRef+'-'+ym;
        }else if(original.group==='capacity'){
          values.roomMinutes=Math.round(values.roomMinutes*factor);
          values.therapistMinutes=Math.round(values.therapistMinutes*factor);
          values.absenceCount=(day+month+seedNumber)%19===0?1:0;
        }else if(original.group==='waste'){
          if(values.kind==='Waste')values.unitCost=Math.round(values.unitCost*(.87+month*.012));
          else values.countedQty=values.systemQty-((seedNumber+month)%7===0?1:0);
        }else if(original.group==='maintenance'){
          ['openedAt','respondedAt','resolvedAt'].forEach(key=>{if(values[key])values[key]=values[key].replace('2026-10',ym);});
          values.ticketRef=values.ticketRef+'-'+ym;
          if(values.state==='Reschedule'&&month<8){values.state='Done';values.resolvedAt=date+'T16:00:00+08:00';}
        }else if(original.group==='grooming'){
          values.checkStatus=(seedNumber+month)%23===0?'Belum diperiksa':(seedNumber+month)%11===0?'Perlu perbaikan':'Sesuai';
        }
        add(original.group,original.outlet,date,values);
      });
      H.outlets.forEach((o,oi)=>{
        const rr=records.filter(r=>r.group==='revenue'&&r.outlet===o.id&&r.date.startsWith(ym));
        const revenue=sum(rr,r=>r.values.amount),expense=Math.round(revenue*(.63+oi*.015));
        add('finance',o.id,ym+'-'+String(daysInMonth).padStart(2,'0'),withPnl(oi,{ledgerRef:'GL-DEMO-'+o.id+'-'+ym.replace('-',''),revenue,expense,profitTarget:Math.round(revenue*.35),advertising:Math.round(expense*.08),cleaning:Math.round(expense*.055),electricity:Math.round(expense*.095),maintenance:Math.round(expense*.065),peopleUsagePercent:82+oi*3+month*.6,revenueTarget:Math.round(revenue*(1.08-oi*.045)),note:'Rekap Finance sintetis direkonsiliasi dengan transaksi demo pada bulan yang sama. People hanya snapshot persentase pemakaian budget.'}));
      });
    }
    return {schemaVersion:'analytics-demo-v2',pnlDemo012:true,records,standards:{},sourceAudit:{workbook:'10. Oktober 2026.xlsx',verifiedTabs:4,vegenIndicators:23,beaconCycleRows:[19,19,19,20],rsfDimensions:17,rsfItems:209,officialFormulaPending:true},fixtureCoverage:{revenue:'2026-01-01 / 2026-10-31',finance:'2026-01-01 / 2026-10-31',capacity:'2026-01-01 / 2026-10-31',waste:'2026-01-01 / 2026-10-31',maintenance:'2026-01-01 / 2026-10-31',grooming:'2026-01-01 / 2026-10-31',feedback:'2026-10-01 / 2026-10-31',customer:'2026-10-01 / 2026-10-31',complaints:'2026-10-01 / 2026-10-31',tripadvisor:'2026-10-01 / 2026-10-31',grading:'2026-10-01 / 2026-10-31',competency:'2026-10-01 / 2026-10-31',process:'2026-10-01 / 2026-10-31'}};
  };
  A.ensure=()=>{
    if(!H.state.data.analytics||H.state.data.analytics.schemaVersion!=='analytics-demo-v2')H.state.data.analytics=makeSeed();
    /* NP-012: data demo lama di browser dilengkapi field demo PNL tanpa reset; hanya ledger seed, hanya field yang belum ada. */
    const st=H.state.data.analytics;if(!st.pnlDemo012){st.pnlDemo012=true;st.records.forEach(r=>{if(r.group!=='finance'||r.authorId!=='seed-demo'||!r.values||r.values.netProfit!==undefined)return;const oi=Math.max(0,H.outlets.findIndex(o=>o.id===r.outlet)),add=pnlDemoValues(r.values,oi);Object.keys(add).forEach(k=>{if(r.values[k]===undefined)r.values[k]=add[k];});});}
    return H.state.data.analytics;
  };
  A.canViewDashboard=id=>{
    const d=A.definitions.find(x=>x.id===id);if(!d)return false;
    if(management.includes(H.user().role))return true;
    const s=A.schemas[d.group];
    return s.roles.includes(H.user().role) && (H.user().role!=='head'||s.departments.includes(H.user().dept));
  };
  A.visibleDefinitions=()=>A.definitions.filter(d=>A.canViewDashboard(d.id));
  /* NP-HAWK-OP-DASHBOARD-002 (Aji 28 Nov 2026): dashboard yang disembunyikan dari SEMUA navigasi Operational (sidebar,
     penghitung, shortcut). Hanya visibilitas menu: definisi, rute, data, entry/verifikasi, RBAC dan akses URL langsung tetap.
     Reaktivasi: kosongkan daftar ini ([]) → dashboard kembali ke posisi semula. */
  A.NAV_HIDDEN=['tripadvisor','maintenance','satisfaction']; /* NP-HAWK-OP-CUSTOMER-SATISFACTION-001: menu Customer Satisfaction disembunyikan, halaman & rute tetap */
  A.isNavHidden=id=>A.NAV_HIDDEN.includes(id);
  A.navDefinitions=()=>A.visibleDefinitions().filter(d=>!A.isNavHidden(d.id));
  /* NP-HAWK-OP-BISNIS-PROSES-001 (D1): dokumen tingkat Divisi Operasional tidak terikat outlet, berlaku untuk semua outlet.
     Catatan per outlet tetap memakai H.scope seperti sebelumnya. */
  const isDivisionDoc=r=>{const d=r&&A.schemas[r.group]?.division;return !!(d&&!r.outlet&&r.values?.division===d.key);};
  const inScope=rows=>(rows||[]).filter(r=>isDivisionDoc(r)||H.scope([r]).length);
  const headMatch=(r,u)=>r.group==='process'&&Array.isArray(r.values?.processOwners)?r.values.processOwners.some(o=>PROCESS_OWNER_HEAD[o]===u.dept):(!r.values.department||r.values.department===u.dept);
  A.isDivisionDoc=isDivisionDoc;A.inScope=inScope;
  A.records=(group,approvedOnly=true,range=null)=>{
    const state=A.ensure(),from=range?.from||H.ui.analyticsFrom||'2026-10-01',to=range?.to||H.ui.analyticsTo||'2026-10-31',u=H.user();
    if(!A.schemas[group]||(!management.includes(u.role)&&!A.definitions.some(d=>d.group===group&&A.canViewDashboard(d.id))))return [];
    return inScope(state.records).filter(r=>r.group===group&&r.date>=from&&r.date<=to&&(!approvedOnly||r.status==='verified')).filter(r=>{
      if(management.includes(u.role))return true;
      if(u.role==='head')return A.schemas[group]?.departments.includes(u.dept) && headMatch(r,u);
      return r.authorId===u.id || r.values.employeeRef===u.id;
    });
  };
  A.canEnter=group=>{
    const s=A.schemas[group],u=H.user();
    return !!s&&s.mode!=='integrated'&&s.roles.includes(u.role)&&(u.role!=='head'||s.departments.includes(u.dept));
  };
  const visibleRecord=id=>{
    const r=A.ensure().records.find(x=>x.id===id);
    return r&&inScope([r]).length?r:null;
  };
  A.canReview=r=>{
    if(!r||r.status!=='submitted'||r.authorId===H.user().id||(r.group==='complaints'&&r.handledBy===H.user().id)||!inScope([r]).length||A.schemas[r.group]?.mode==='integrated')return false;
    const u=H.user();
    if(['manager','assistant','supervisor'].includes(u.role))return true;
    if(u.role==='hospitality')return qualityGroups.includes(r.group)&&r.headReviewedBy!==u.id;
    if(u.role==='head')return A.schemas[r.group]?.departments.includes(u.dept)&&headMatch(r,u)&&r.headReviewedBy!==u.id;
    return false;
  };
  function normalize(group,values,strict){
    const schema=A.schemas[group],out={};
    if(!schema)throw Error('Jenis sumber tidak ditemukan.');
    schema.fields.forEach(f=>{
      let value=values?.[f.key];
      if(f.type==='multiselect'){
        const allowed=f.options.map(o=>o.value),list=[...new Set((Array.isArray(value)?value:String(value??'').split(',')).map(v=>String(v).trim()).filter(Boolean))];
        if(list.some(v=>!allowed.includes(v)))throw Error('Pilih nilai '+f.label+' yang tersedia.');
        if(strict&&f.required&&!list.length)throw Error('Lengkapi '+f.label+' (minimal 1).');
        out[f.key]=allowed.filter(v=>list.includes(v));return;
      }
      if(value===undefined||value===null||value===''){
        if(strict&&f.required)throw Error('Lengkapi '+f.label+'.');
        if(f.default!==undefined)value=typeof f.default==='function'?f.default():f.default;else{out[f.key]='';return;}
      }
      if(f.type==='number'){
        value=Number(value);if(!Number.isFinite(value))throw Error(f.label+' harus berupa angka.');
        if(f.min!==undefined&&value<f.min||f.max!==undefined&&value>f.max)throw Error(f.label+' di luar rentang yang diizinkan.');
        if(f.step===1&&!Number.isInteger(value))throw Error(f.label+' harus bilangan bulat.');
      }else{
        value=String(value).trim().slice(0,2000);
        if(f.type==='select'&&!f.options.includes(value))throw Error('Pilih nilai '+f.label+' yang tersedia.');
        if(f.type==='datetime-local'&&!Number.isFinite(Date.parse(value)))throw Error('Waktu '+f.label+' tidak valid.');
        if(f.type==='datetime-local'&&!/([+-]\d\d:\d\d|Z)$/.test(value))value+=(/T\d\d:\d\d$/.test(value)?':00':'')+'+08:00';
      }
      out[f.key]=value;
    });
    (schema.legacyFields||[]).forEach(f=>{const v=values?.[f.key];if(v!==undefined&&v!==null&&v!=='')out[f.key]=v;});/* NP-BISNIS-PROSES-001: nilai lama tidak dibuang */
    if(strict&&group==='competency'&&n(out.achieved)>n(out.possible))throw Error('Poin diperoleh tidak boleh melebihi poin maksimum.');
    if(strict&&['complaints','maintenance'].includes(group)){
      if(['Resolved','Done'].includes(out.state)&&!out.resolvedAt)throw Error('Waktu selesai diperlukan untuk status selesai.');
      ['respondedAt','resolvedAt'].forEach(k=>{if(out[k]&&mins(out.openedAt,out[k])===null)throw Error('Urutan waktu diterima, respons dan selesai harus valid.');});
      if(group==='complaints')A.complaintTarget.checkTimes(out);
    }
    return out;
  }
  /* NP-COMPLAIN-002: validasi penanganan; kasus lama tanpa level tetap boleh diselesaikan tanpa diberi level/target. */
  A.normalizeComplaint=(values,legacy)=>{const out=normalize('complaints',legacy?{...values,complaintLevel:values.complaintLevel||'Minor'}:values,true);if(legacy&&!values.complaintLevel)delete out.complaintLevel;return out;};
  function validateInput(input,strict){
    if(!A.canEnter(input.group))throw Error('Sumber ini mengikuti kewenangan portal pemiliknya; tidak dapat diedit oleh akun ini.');
    const division=A.schemas[input.group]?.division&&!input.outlet?A.schemas[input.group].division:null;
    if(division){if((input.division||input.values?.division)!==division.key)throw Error('Divisi tidak valid. Pilih '+division.label+'.');}
    else if(!H.outlets.some(o=>o.id===input.outlet)||!H.scope([{outlet:input.outlet}]).length)throw Error('Outlet berada di luar lingkup akun.');
    if(!safeDate(input.date))throw Error((A.schemas[input.group]?.dateLabel||'Tanggal pencatatan')+' tidak valid.');
    const evidence=String(input.evidence||'').trim().slice(0,3000);
    if(strict&&!evidence)throw Error('Catatan bukti / referensi sumber wajib diisi sebelum dikirim.');
    const values=normalize(input.group,input.values,strict);
    if(division)values.division=division.key;
    if(strict&&input.group==='complaints')A.complaintTarget.checkGuest(values);
    if(values.createdYear!==undefined&&values.createdYear!==''&&Number(values.createdYear)>Number(String(input.date).slice(0,4)))throw Error('Tahun Pembuatan tidak boleh setelah tahun Tanggal Pengesahan.');
    if(input.group==='grooming'&&!management.includes(H.user().role)&&H.user().role!=='head'){
      if(values.employeeRef&&values.employeeRef!==H.user().id)throw Error('Staff hanya dapat mencatat pemeriksaan dirinya sendiri.');
      if(values.department&&values.department!==H.user().dept)throw Error('Departemen tidak sesuai penugasan akun.');
      values.employeeRef=H.user().id;values.department=H.user().dept;
    }
    return {values,evidence};
  }
  const sourceKey=(group,values)=>{
    const fields={feedback:['visitRef','platform','channel'],complaints:['caseRef'],maintenance:['ticketRef'],grading:['programRef','milestone'],competency:['employeeRef','instrument'],grooming:['employeeRef'],process:['documentRef','version']}[group];
    return fields&&fields.every(k=>values[k]!==undefined&&values[k]!=='')?fields.map(k=>String(values[k])).join('|'):null;
  };
  function rejectDuplicate(input,values,exceptId){
    if(input.group==='complaints')return A.complaintTarget.rejectDuplicate(input.outlet,values,exceptId);
    const key=sourceKey(input.group,values);
    if(key&&A.ensure().records.some(r=>r.id!==exceptId&&r.group===input.group&&r.outlet===input.outlet&&r.date===input.date&&sourceKey(r.group,r.values)===key&&r.status!=='rejected'))throw Error('Referensi sumber pada tanggal ini sudah tercatat. Buka catatan existing untuk menghindari input ganda.');
  }
  A.addRecord=input=>{
    if(input.group==='complaints')A.complaintTarget.sync();
    const status=input.status==='draft'?'draft':'submitted';
    const cleaned=validateInput(input,status==='submitted');
    if(status==='submitted')rejectDuplicate(input,cleaned.values);
    const r={id:'ENTRY-DEMO-'+Date.now()+'-'+Math.random().toString(36).slice(2,6),group:input.group,outlet:input.outlet,date:input.date,status,authorId:H.user().id,values:cleaned.values,evidence:cleaned.evidence,verifiedBy:null,createdAt:new Date().toISOString(),version:1};
    if(r.group==='complaints')A.complaintTarget.onSave(r,input.target);
    A.ensure().records.push(r);H.log('ANALYTICS_ENTRY_'+status.toUpperCase(),r.id,'Pencatatan sumber '+r.group+'; belum menjadi actual terverifikasi.',r.outlet);H.save();return r;
  };
  A.updateRecord=(id,input)=>{
    const r=visibleRecord(id);if(!r||r.authorId!==H.user().id||!['draft','rejected'].includes(r.status))throw Error('Hanya pembuat dapat memperbaiki draft atau catatan yang dikembalikan.');
    const status=input.status==='submitted'?'submitted':'draft';
    if(r.group==='complaints')input={...input,values:A.complaintTarget.keepStored(r,input.values)};
    const cleaned=validateInput({...input,group:r.group,outlet:r.outlet},status==='submitted');
    if(r.group==='complaints')A.complaintTarget.guardLocked(r,cleaned.values,input.date);
    if(status==='submitted')rejectDuplicate({...input,group:r.group,outlet:r.outlet},cleaned.values,r.id);
    const ctSave=r.group==='complaints'?A.complaintTarget.prepare(r,{...r,status,values:cleaned.values},input.target):null;
    r.revisions=r.revisions||[];r.revisions.push({version:r.version||1,date:r.date,values:{...r.values},evidence:r.evidence,status:r.status});
    Object.assign(r,{date:input.date,values:cleaned.values,evidence:cleaned.evidence,status,version:(r.version||1)+1,headReviewedBy:null,reviewedBy:null,updatedAt:new Date().toISOString()});if(ctSave)ctSave();
    H.log('ANALYTICS_ENTRY_UPDATED',r.id,'Revisi catatan sumber; versi '+r.version+'.',r.outlet);H.save();return r;
  };
  A.submitRecord=id=>{
    const r=visibleRecord(id);if(!r||r.authorId!==H.user().id||r.status!=='draft')throw Error('Hanya pembuat dapat mengirim draft miliknya.');
    const clean=validateInput(r,true);rejectDuplicate(r,clean.values,r.id);const ctSave=r.group==='complaints'?A.complaintTarget.prepare(r,{...r,status:'submitted',values:clean.values},r.draftTarget):null;if(ctSave)ctSave();r.values=clean.values;r.evidence=clean.evidence;r.status='submitted';r.submittedAt=new Date().toISOString();H.log('ANALYTICS_ENTRY_SUBMITTED',r.id,'Dikirim untuk verifikasi.',r.outlet);H.save();return r;
  };
  A.reviewRecord=(id,decision)=>{
    const r=visibleRecord(id);if(!A.canReview(r))throw Error('Tidak berwenang memverifikasi catatan ini atau catatan dibuat oleh akun sendiri.');
    if(!['verified','rejected'].includes(decision))throw Error('Keputusan review tidak valid.');
    const u=H.user();let final=true,message='Catatan terverifikasi; dashboard menggunakan sumber yang sama.';
    if(decision==='rejected'){r.status='rejected';r.reviewedBy=u.id;message='Dikembalikan kepada pembuat untuk diperbaiki.';}
    else if(criticalGroups.includes(r.group)&&!['manager','assistant','supervisor'].includes(u.role)){
      r.headReviewedBy=u.id;r.headReviewedAt=new Date().toISOString();final=false;message='Review awal tersimpan. Verifikasi akhir menunggu Supervisor / Manager.';
    }else{r.status='verified';r.verifiedBy=u.id;r.verifiedAt=new Date().toISOString();}
    A.complaintTarget.touch(r);
    H.log(final?'ANALYTICS_'+decision.toUpperCase():'ANALYTICS_PRELIMINARY_REVIEW',r.id,message,r.outlet);H.save();return {record:r,final,message};
  };
  /* NP-HAWK-OP-CUSTOMER-REVIEW-001: perhitungan scorecard Customer Review (hanya dipakai dashboard reviews). */
  A.REVIEW_DISSATISFIED_MAX=2;
  A.reviewRatingValid=v=>v!==''&&v!==null&&v!==undefined&&Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=5;
  A.reviewTargetAchieved=dissatisfiedPct=>dissatisfiedPct===null||dissatisfiedPct===undefined||!Number.isFinite(dissatisfiedPct)?null:dissatisfiedPct<=A.REVIEW_DISSATISFIED_MAX;
  A.reviewStats=rows=>{
    const valid=rows.filter(x=>A.reviewRatingValid(x.values?.rating)),satisfied=valid.filter(x=>Number(x.values.rating)>=4).length,dissatisfied=valid.length-satisfied;
    const dissatisfiedPct=pct(dissatisfied,valid.length);
    return {total:rows.length,valid:valid.length,satisfied,dissatisfied,rate:valid.length?sum(valid,x=>Number(x.values.rating))/valid.length:null,satisfiedPct:pct(satisfied,valid.length),dissatisfiedPct,achieved:A.reviewTargetAchieved(dissatisfiedPct)};
  };
  A.reviewFormat=(v,unit,digits=1)=>v===null||v===undefined||!Number.isFinite(Number(v))?'N/A':Number(v).toLocaleString('id-ID',{minimumFractionDigits:digits,maximumFractionDigits:digits})+(unit==='percent'?'%':'');
  /* NP-HAWK-OP-DASHBOARD-006 (Bisnis Proses D14). Aturan sementara sampai data sumber dikorelasikan (NP terpisah):
     identitas BP = documentRef; tanggal approval = tanggal catatan Approved pertama; dihitung sekali pada periode approval
     pertama; tidak dihitung bila catatan terakhir s.d. akhir periode bukan Approved. Tata kelola = SIMULASI. */
  A.processApprovals=(rows,from,to)=>{
    const byRef=new Map();
    rows.slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.createdAt||'').localeCompare(String(b.createdAt||''))).forEach(x=>{const ref=x.values?.documentRef;if(!ref)return;if(!byRef.has(ref))byRef.set(ref,[]);byRef.get(ref).push(x);});
    const ids=[];
    byRef.forEach((list,ref)=>{const first=list.find(x=>x.values.state==='Approved');if(!first||first.date<from||first.date>to)return;const upto=list.filter(x=>x.date<=to);if(upto[upto.length-1].values.state!=='Approved')return;ids.push(ref);});
    return {count:ids.length,ids};
  };
  /* NP-HAWK-OP-BISNIS-PROSES-001 (D3/D7): tampilan saja; data lama tidak diberi makna baru. */
  A.processOwnerText=v=>Array.isArray(v?.processOwners)?v.processOwners.map(o=>PROCESS_OWNERS.find(x=>x.value===o)?.label||o).join(', '):v?.department;
  /* NP-HAWK-OP-DASHBOARD-013 (keputusan Aji 17 Des 2026 18:59 WITA: susun sesuai NP, sumber data dilengkapi belakangan).
     Read-only, tidak menulis data. Field opsional values.submittedAt / approvedAt / category dibaca bila kelak diisi;
     bila tidak ada: Pengajuan = catatan Processed paling awal (documentRef + versi tampil), Pengesahan = catatan Approved pertama
     (documentRef + versi tampil; Processed selalu —), Kategori = Bisnis Proses (dataset resmi "Business Process Document"),
     Divisi = Pemilik Proses (data lama: nilai lama + "(data lama)"). Tidak ada tanggal perkiraan. */
  const MON3=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const isoOk=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v||''));if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?String(v):null;};
  A.docDate=iso=>{const v=isoOk(iso);return v?v.slice(8,10)+' '+MON3[+v.slice(5,7)-1]+' '+v.slice(0,4):'—';};
  A.PROCESS_DOC_CATEGORIES=['Bisnis Proses','Tata Kelola'];
  A.PROCESS_DOC_COLUMNS=[{key:'name',label:'Nama Dokumen',align:'left',wrap:true},{key:'submitted',label:'Tanggal Pengajuan',align:'center'},{key:'approved',label:'Tanggal Pengesahan',align:'center'},{key:'division',label:'Divisi',align:'left'},{key:'category',label:'Kategori',align:'left'},{key:'state',label:'Status',align:'center',status:true}];
  A.PROCESS_DOC_DETAIL=[...A.PROCESS_DOC_COLUMNS,{key:'document',label:'Document ID'},{key:'outlet',label:'Outlet'},{key:'version',label:'Versi'},{key:'year',label:'Tahun'},{key:'owner',label:'Pemilik'}];
  A.processDocDivision=v=>{const own=Array.isArray(v?.processOwners)?[...new Set(v.processOwners)]:[];if(own.length)return own.map(o=>PROCESS_OWNERS.find(x=>x.value===o)?.label||o).join(', ');return v?.department?v.department+' (data lama)':'—';};
  A.processDocRow=(x,hist)=>{
    const v=x.values||{},ref=v.documentRef,same=(hist||[]).filter(r=>r.values?.documentRef===ref&&String(r.values?.version??'')===String(v.version??'')).sort((a,b)=>a.date.localeCompare(b.date)||String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
    const sub=isoOk(v.submittedAt)||isoOk(same.find(r=>r.values.state==='Processed')?.date);
    const appr=v.state==='Approved'?(isoOk(v.approvedAt)||isoOk(same.find(r=>r.values.state==='Approved')?.date)):null;
    return {name:v.title,submitted:A.docDate(sub),approved:A.docDate(appr),division:A.processDocDivision(v),category:A.PROCESS_DOC_CATEGORIES.includes(v.category)?v.category:'Bisnis Proses',state:v.state,
      document:ref,outlet:isDivisionDoc(x)?A.schemas.process.division.display:short(x.outlet),version:v.version,year:A.processYearText(v),owner:A.processOwnerText(v),submittedIso:sub,approvedIso:appr};
  };
  A.processYearText=v=>v?.createdYear!==undefined&&v.createdYear!==''?v.createdYear:(v?.year!==undefined&&v.year!==''?v.year+' (berlaku)':'');
  /* NP-HAWK-OP-BISNIS-PROSES-002 (D2/D3): kontribusi per Pemilik Proses dari dokumen yang sama dengan Approved rate/Processed.
     Satu dokumen = satu kontribusi per Pemilik Proses unik. Pemilik proses lama (department) TIDAK dipetakan. */
  A.processOwnerContributions=docs=>{
    const keys=PROCESS_OWNERS.map(o=>o.value),approved=keys.map(()=>0),processed=keys.map(()=>0);let unassigned=0;
    (docs||[]).forEach(x=>{const list=[...new Set(Array.isArray(x.values?.processOwners)?x.values.processOwners:[])].filter(o=>keys.includes(o));if(!list.length){unassigned++;return;}const bucket=x.values.state==='Approved'?approved:x.values.state==='Processed'?processed:null;if(bucket)list.forEach(o=>bucket[keys.indexOf(o)]++);});
    const sumA=approved.reduce((a,b)=>a+b,0),sumP=processed.reduce((a,b)=>a+b,0);
    return {categories:PROCESS_OWNERS.map(o=>o.label),approved,processed,approvedTotal:sumA,processedTotal:sumP,total:sumA+sumP,documents:(docs||[]).length,unassigned};
  };
  A.GOVERNANCE_SIMULATION=[{id:'TK-SIM-01',name:'Tata Kelola Pelayanan Tamu (simulasi)',state:'Approved',approvedAt:'2026-10-24'}];
  A.governanceApprovedCount=(list,from,to)=>new Set(list.filter(g=>g.state==='Approved'&&g.approvedAt&&g.approvedAt>=from&&g.approvedAt<=to).map(g=>g.id)).size;
  /* NP-HAWK-OP-HANDLING-COMPLAIN-001: Diagram 03 Complaint by source → Online / Offline (sumber awal kasus).
     Hanya dipakai Diagram 03. Sumber kosong/tidak dikenal tidak ditebak: masuk "Belum terklasifikasi". */
  A.COMPLAINT_SOURCE_CHANNEL={Google:'Online',Tripadvisor:'Online',WhatsApp:'Online',Instagram:'Online',Facebook:'Online',Offline:'Offline'};
  A.COMPLAINT_UNCLASSIFIED='Belum terklasifikasi';
  A.complaintSourceSplit=rows=>{
    const byCase=new Map();
    rows.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.createdAt||'').localeCompare(String(b.createdAt||''))).forEach(x=>{const ref=x.values?.caseRef;byCase.set(ref?'case:'+x.outlet+'|'+ref:'rec:'+x.id,x);});
    const groups={Online:{count:0,platforms:{}},Offline:{count:0,platforms:{}},[A.COMPLAINT_UNCLASSIFIED]:{count:0,platforms:{}}};
    byCase.forEach(x=>{const src=String(x.values?.platform??'').trim(),cat=A.COMPLAINT_SOURCE_CHANNEL[src]||A.COMPLAINT_UNCLASSIFIED,g=groups[cat],key=src||'(kosong)';g.count++;g.platforms[key]=(g.platforms[key]||0)+1;});
    const total=byCase.size,cats=['Online','Offline'].concat(groups[A.COMPLAINT_UNCLASSIFIED].count?[A.COMPLAINT_UNCLASSIFIED]:[]);
    return {total,categories:total?cats:[],values:total?cats.map(c=>groups[c].count):[],breakdown:Object.fromEntries(cats.map(c=>[c,groups[c].platforms])),unclassified:groups[A.COMPLAINT_UNCLASSIFIED].count};
  };
  const card=(key,label,value,unit='number',direction='neutral',note='')=>({key,label,value:round(value),unit,direction,target:null,standardStatus:'pending',note});
  const chart=(id,title,type,unit,categories,series,extra={})=>({id,title,type,unit,categories,series:series.map((s,i)=>({...s,color:s.color||colors[i%colors.length],values:s.values.map(v=>v===null||v===undefined?null:round(v))})),direction:'neutral',width:'half',...extra});
  /* NP-HAWK-OP-DASHBOARD-005: `header` (opsional) = teks header tabel yang tampil saja; `label` tetap dipakai CSV & Detail baris. */
  const col=(key,label,unit)=>({key,label,...(unit?{unit}:{})});
  function outletSeries(rows,fn){return H.outlets.filter(o=>H.scope([{outlet:o.id}]).length).map(o=>({id:o.id,label:o.short,value:fn(rows.filter(r=>r.outlet===o.id))}));}
  /* NP-HAWK-OP-DASHBOARD-009 · Diagram 03 Net Profit Trend – YTD (hanya P&L).
     Periode lokal diagram: 1 Jan tahun "Sampai tanggal" → "Sampai tanggal". Filter global TIDAK diubah; A.records(range) memakai
     role & lingkup outlet yang sama. Net profit bulanan = Σ revenue − Σ expense ledger Finance terverifikasi (rumus existing).
     Bulan tanpa ledger = null (bukan 0). Ledger Finance bertanggal akhir bulan, jadi bulan cutoff yang belum tutup buku = belum tersedia.
     Warna terikat ke outlet (urutan master) = palet Diagram 01 untuk "Semua outlet". */
  /* NP-HAWK-OP-DASHBOARD-010: Diagram 05 Net Profit Margin & Achievement (presentasi saja).
     Input = Revenue, Expense, Net Profit yang sudah dihitung dashboard (Net profit = Revenue − Expense, tidak diubah).
     Target margin tetap 35% (D2; sama dengan profitTarget ledger = revenue × 35%). Semua hitungan presisi penuh,
     pembulatan hanya di tampilan. Status dari nilai mentah (np×100 vs 35×revenue), bukan dari angka yang dibulatkan. */
  A.PNL_MARGIN_TARGET=35;
  A.profitMargin=(revenue,expense,netProfit)=>{
    const ok=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
    const rev=ok(revenue)?Number(revenue):null,exp=ok(expense)?Number(expense):null,np=ok(netProfit)?Number(netProfit):null,target=A.PNL_MARGIN_TARGET;
    const revValid=rev!==null&&rev>0;
    const expensePct=revValid&&exp!==null?exp/rev*100:null,margin=revValid&&np!==null?np/rev*100:null;
    const gap=margin===null?null:margin-target;
    const cmp=margin===null?null:np*100-target*rev; /* tanda selisih tanpa pembulatan */
    const status=cmp===null?null:cmp>0?'above':cmp===0?'achieved':'below';
    const reason=rev===null||exp===null||np===null?'missing':rev<=0?'revenue':np<0?'loss':exp<0?'negative-expense':exp+np!==rev?'mismatch':null;
    return {revenue:rev,expense:exp,netProfit:np,revenuePct:revValid?100:null,expensePct,margin,target,gap,status,donut:reason===null,reason};
  };
  A.YTD_OUTLET_COLORS=['#075322','#e4a250','#b84442','#b3c567','#80a862','#ab6407','#5d8e99','#a78ab8'];
  A.profitYtd=(cutoff)=>{
    const to=/^\d{4}-\d{2}-\d{2}$/.test(cutoff||'')?cutoff:(H.ui.analyticsTo||'2026-10-31'),year=to.slice(0,4),from=year+'-01-01',lastM=Number(to.slice(5,7));
    const rows=A.records('finance',true,{from,to}),val=(r,k)=>{const x=Number(r.values?.[k]);return Number.isFinite(x)?x:0;};
    const monthDate=m=>new Date(Date.UTC(Number(year),m-1,15));
    const months=Array.from({length:lastM},(_,i)=>{const m=i+1,key=year+'-'+String(m).padStart(2,'0');return {key,short:monthDate(m).toLocaleDateString('id-ID',{month:'short',timeZone:'UTC'}),long:monthDate(m).toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'UTC'})};});
    const lastDay=new Date(Date.UTC(Number(year),lastM,0)).getUTCDate(),partial=Number(to.slice(8,10))<lastDay;
    const outlets=H.outlets.map((o,oi)=>({o,oi})).filter(({o})=>H.scope([{outlet:o.id}]).length).map(({o,oi})=>{
      const values=months.map(mo=>{const rr=rows.filter(r=>r.outlet===o.id&&r.date.slice(0,7)===mo.key);return rr.length?rr.reduce((a,r)=>a+val(r,'revenue')-val(r,'expense'),0):null;});
      const available=values.filter(x=>x!==null).length;
      return {id:o.id,label:o.short,color:A.YTD_OUTLET_COLORS[oi%A.YTD_OUTLET_COLORS.length],values,ytd:available?values.reduce((a,x)=>a+(x??0),0):null,available,complete:available===months.length};
    });
    const withData=outlets.filter(x=>x.available),total=withData.length?withData.reduce((a,x)=>a+x.ytd,0):null;
    const fmtD=d=>new Date(d+'T12:00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
    const monthName=m=>monthDate(m).toLocaleDateString('id-ID',{month:'long',timeZone:'UTC'});
    const range=partial?`${fmtD(from)}–${fmtD(to)}`:lastM===1?`${monthName(1)} ${year}`:`${monthName(1)}–${monthName(lastM)} ${year}`;
    const all=H.state.outletId==='all',scopeLabel=all?'All Outlet':outlets.length===1?outlets[0].label:outlets.map(x=>x.label).join(', ');
    const missing=[];outlets.forEach(x=>x.values.forEach((v,i)=>{if(v===null)missing.push({outlet:x.label,month:months[i].long});}));
    return {year,from,to,partial,months,outlets,total,complete:outlets.length>0&&outlets.every(x=>x.complete),missing,recordCount:rows.length,scopeAll:all,scopeLabel,rangeLabel:range,periodLabel:`${range} | ${all?'Semua outlet':scopeLabel}`};
  };
  function ytdInsight(y){
    const f=v=>H.money(v),pts=[];y.outlets.forEach(o=>o.values.forEach((v,i)=>{if(v!==null)pts.push({o:o.label,m:y.months[i].long,v});}));
    if(!pts.length)return 'Belum ada ledger Finance terverifikasi pada periode YTD ini; tidak ada nilai yang dihitung sebagai nol.';
    const hi=pts.reduce((a,b)=>b.v>a.v?b:a),lo=pts.reduce((a,b)=>b.v<a.v?b:a);
    const moves=y.outlets.map(o=>{const idx=o.values.map((v,i)=>v===null?-1:i).filter(i=>i>=0);if(idx.length<2)return null;const a=o.values[idx[idx.length-2]],b=o.values[idx[idx.length-1]];return {o:o.label,d:b-a,m:y.months[idx[idx.length-1]].long};}).filter(Boolean);
    const up=moves.filter(x=>x.d>0).map(x=>x.o),down=moves.filter(x=>x.d<0).map(x=>x.o);
    const ytdTop=y.outlets.filter(o=>o.ytd!==null).sort((a,b)=>b.ytd-a.ytd)[0];
    return [`Periode ${y.rangeLabel}: net profit bulanan tertinggi ${hi.o} pada ${hi.m} (${f(hi.v)}), terendah ${lo.o} pada ${lo.m} (${f(lo.v)}).`,
      moves.length?`Dibanding bulan sebelumnya pada titik terakhir: naik di ${up.length?up.join(', '):'—'}${down.length?'; turun di '+down.join(', '):''}.`:'',
      ytdTop?`Net Profit YTD terbesar ${ytdTop.label} (${f(ytdTop.ytd)}); total ${y.scopeAll?'semua outlet':y.scopeLabel} ${f(y.total)}.`:'',
      y.complete?'':`Cakupan belum lengkap (${y.missing.length} titik outlet-bulan belum tersedia); total YTD hanya dari data yang tersedia.`].filter(Boolean).join(' ');
  }
  const makeOutletChart=(id,title,type,unit,rows,fn,extra={})=>{const os=outletSeries(rows,fn);return chart(id,title,type,unit,os.map(x=>x.label),[{name:title,values:os.map(x=>x.value)}],extra);};
  /* NP-HAWK-OP-DASHBOARD-007 · Diagram 04 Waste Contribution by Outlet: nilai waste BHP + Retail terverifikasi per outlet,
     memakai valuasi yang sama dengan kartu Total waste (quantity × unitCost). Hanya nilai gabungan; tanpa rincian BHP/Retail. */
  function wasteContribution(waste,value){
    const os=outletSeries(waste,value),total=os.reduce((a,x)=>a+x.value,0),fmt=x=>H.money(x),p=x=>(x/total*100).toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
    const pos=os.filter(x=>x.value>0),scope=H.outlets.some(o=>o.id===H.state.outletId)?H.outletName(H.state.outletId):'semua outlet dalam akses Anda';
    const hi=pos.length?Math.max(...pos.map(x=>x.value)):0,lo=pos.length?Math.min(...pos.map(x=>x.value)):0,names=val=>pos.filter(x=>x.value===val).map(x=>x.label).join(', ');
    const zero=os.filter(x=>!(x.value>0)).map(x=>x.label);
    const focus=!(total>0)?'Belum ada nilai waste BHP + Retail terverifikasi pada filter ini.':pos.length===1?`Total waste BHP + Retail ${fmt(total)} untuk ${scope}, seluruhnya berasal dari ${pos[0].label}.`:hi===lo?`Total waste BHP + Retail ${fmt(total)} untuk ${scope}. Kontribusi ${names(hi)} sama besar (${fmt(hi)}, ${p(hi)} masing-masing).`:`Total waste BHP + Retail ${fmt(total)} untuk ${scope}. Kontribusi terbesar ${names(hi)} (${fmt(hi)}, ${p(hi)}${pos.filter(x=>x.value===hi).length>1?' masing-masing':''}); terkecil ${names(lo)} (${fmt(lo)}, ${p(lo)}${pos.filter(x=>x.value===lo).length>1?' masing-masing':''}).`;
    const tail=total>0&&zero.length?` Tanpa waste terverifikasi: ${zero.join(', ')}.`:'';
    return makeOutletChart('waste-contribution','Waste Contribution by Outlet','donut','currency',waste,value,{centerHead:'TOTAL WASTE',centerFull:true,centerCaption:'BHP + Retail',insight:{focus:focus+tail+(total>0?' Porsi menunjukkan komposisi, bukan penilaian kinerja outlet.':'')}});
  }
  function grouped(rows,key,fn){const keys=[...new Set(rows.map(key))].sort();return {keys,values:keys.map(k=>fn(rows.filter(r=>key(r)===k)))};}
  const latestByOutlet=rows=>H.outlets.map(o=>rows.filter(r=>r.outlet===o.id).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt))[0]).filter(Boolean);
  const table=(columns,rows)=>({columns,rows});
  /* NP-HAWK-OP-REVENUE-001 · Diagram 02 Revenue Category (khusus widget revenue-composition).
     Pakai values.revenueCategory bila sumber sudah memetakannya; selain itu Retail→Product (D2) dan record Service
     dibagi deterministik ke Service/Package/Gift Card/Member sebagai SIMULASI. Total = Total revenue (tanpa transaksi tambahan). */
  const REVENUE_CATEGORIES=[['Service','#095B32'],['Package','#E5A34B'],['Product','#B53F3E'],['Gift Card','#AEC363'],['Member','#65839E']];
  const hashRef=s=>{let h=0;for(const ch of String(s))h=(h*31+ch.charCodeAt(0))>>>0;return h;};
  A.revenueCategory=row=>{
    const given=row?.values?.revenueCategory;
    if(REVENUE_CATEGORIES.some(c=>c[0]===given))return {category:given,simulated:false};
    if(row?.values?.category==='Retail')return {category:'Product',simulated:false};
    const b=hashRef(row?.values?.invoiceRef||row?.id)%20;
    return {category:b<12?'Service':b<16?'Package':b<19?'Gift Card':'Member',simulated:true};
  };
  function revenueCategoryChart(rows){
    const amt=x=>n(x.values.amount),tagged=rows.map(x=>({row:x,...A.revenueCategory(x)}));
    const names=REVENUE_CATEGORIES.map(c=>c[0]);
    const values=names.map(cat=>rows.length?tagged.filter(t=>t.category===cat).reduce((a,t)=>a+amt(t.row),0):null);
    const counts=names.map(cat=>tagged.filter(t=>t.category===cat).length);
    return chart('revenue-composition','Revenue Category','donut','currency',names,[{name:'Revenue category',values}],{variant:'category',colors:REVENUE_CATEGORIES.map(c=>c[1]),centerLabel:'Total Revenue',counts,simulated:tagged.some(t=>t.simulated)});
  }
  /* NP-HAWK-OP-DASHBOARD-014 v1.0 · DAILY REVENUE PERFORMANCE (PIC Tika; Aji 18 Des 2026 "oke" G1–G11). DATA DEMO.
     G1 Service/Retail = Σ amount (net demo) per kategori; field opsional values.grossAmount + values.discount dibaca bila ada
        (record tanpa grossAmount → amount, tanpa diskon). Diskon tanpa sumber → "—". Total = (Service − Disc) + (Retail − Disc).
     G2 Total Bill = invoice unik (outlet + invoiceRef) dari record terverifikasi. G3 Target harian = revenueTarget bulanan ledger
        Finance ÷ jumlah hari kalender bulan tsb (kabisat aman), dicari per bulan baris, tidak bergantung panjang filter.
     G4 All Outlet: target = Σ outlet berwenang; jika ada outlet tanpa target bulan itu → "—" dan Achievement N/A. */
  const daysIn=ym=>new Date(Date.UTC(+ym.slice(0,4),+ym.slice(5,7),0)).getUTCDate();
  A.daysInMonth=daysIn;
  A.DAILY_REVENUE_COLUMNS=[
    {key:'date',label:'Date',align:'left'},
    {key:'service',label:'Service',unit:'idr'},
    {key:'serviceDiscount',label:'Service Discount',unit:'idr',na:'—'},
    {key:'retail',label:'Retail',unit:'idr'},
    {key:'retailDiscount',label:'Retail Discount',unit:'idr',na:'—'},
    {key:'total',label:'Total Revenue',unit:'idr',strong:true},
    {key:'target',label:'Revenue Target',unit:'idr',na:'—'},
    {key:'achievement',label:'Achievement',unit:'pct1',na:'N/A',achievement:true},
    {key:'bills',label:'Total Bill',unit:'int'},
    {key:'avgBill',label:'Avg/Bill',unit:'idr',na:'N/A'}
  ];
  A.dailyRevenueTarget=(ledgers,outletIds,iso)=>{
    if(!outletIds.length)return null;const ym=String(iso).slice(0,7),days=daysIn(ym);let t=0;
    for(const id of outletIds){const l=ledgers.find(x=>x.outlet===id&&String(x.date).slice(0,7)===ym),v=Number(l?.values?.revenueTarget);if(!l||!Number.isFinite(v)||v<=0)return null;t+=v/days;}
    return t;
  };
  A.dailyRevenueTable=(rows,outletIds)=>{
    const fin=(x,k)=>{const v=x?.values?.[k];return v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);};
    const ledgers=A.records('finance',true,{from:'0000-01-01',to:'9999-12-31'});
    const byDate=new Map();rows.forEach(x=>{if(!byDate.has(x.date))byDate.set(x.date,[]);byDate.get(x.date).push(x);});
    const part=list=>{let gross=0,disc=null;list.forEach(x=>{const g=fin(x,'grossAmount');if(g!==null){gross+=g;const d=fin(x,'discount');if(d!==null)disc=(disc||0)+d;}else gross+=fin(x,'amount')||0;});return {gross,disc};};
    const out=[...byDate.keys()].sort().map(iso=>{
      const list=byDate.get(iso),s=part(list.filter(x=>x.values.category==='Service')),rt=part(list.filter(x=>x.values.category==='Retail'));
      const total=(s.gross-(s.disc||0))+(rt.gross-(rt.disc||0));
      const bills=new Set(list.filter(x=>String(x.values.invoiceRef||'').trim()).map(x=>x.outlet+'|'+String(x.values.invoiceRef).trim())).size;
      const target=A.dailyRevenueTarget(ledgers,outletIds,iso);
      return {date:A.docDate(iso),dateIso:iso,service:s.gross,serviceDiscount:s.disc,retail:rt.gross,retailDiscount:rt.disc,total,target,achievement:target>0?total/target*100:null,bills,avgBill:bills>0?total/bills:null};
    });
    return {columns:A.DAILY_REVENUE_COLUMNS,rows:out,variant:'daily',xlsxAct:'daily-rev-xlsx',xlsxBusy:'dailyRevXlsxBusy',xlsxApi:'dailyRevExcel',title:'DAILY REVENUE PERFORMANCE',countLabel:'hari',searchKeys:['dateIso'],detailNote:'Basis demo: Service/Retail = revenue net demo per kategori (diskon belum memiliki sumber → "—"). Total Bill = invoice unik (outlet + Invoice ID) terverifikasi. Target harian = target bulanan ledger Finance ÷ jumlah hari kalender bulan tersebut. All Outlet = gabungan outlet dalam lingkup akun.',emptyText:'Belum ada data revenue pada periode ini.'};
  };
  /* NP-HAWK-OP-DASHBOARD-015 v1.0 · CAPACITY & PRODUCTIVITY SUMMARY harian per outlet (PIC Tika; Aji 18 Des 2026 "sesuai NP").
     Revenue area = Service terverifikasi, net demo (amount; bila ada grossAmount → gross − discount, tanpa potong diskon ganda).
     Mapping area (H1, berbasis roomType record revenue; belum ada master resmi): Massage Room = Couple Room + Single Room,
     Foot Massage = Foot Massage Room, Salon = Salon Room, Beauty Room = Beauty Room. Room type lain/kosong → tidak terklasifikasi →
     Total "—" (tidak lengkap). Tanpa record Service pada tanggal+outlet → 4 area & Total "—". Paket/alokasi: tidak ada di sumber.
     Occupancy Room = rumus existing Σ roomMinutes ÷ Σ availableRoomMinutes × 100 dari record kapasitas tanggal+outlet itu; N/A bila tidak ada/0. */
  A.CAPACITY_AREAS=[['massage','Revenue Massage Room',['Couple Room','Single Room']],['foot','Revenue Foot Massage',['Foot Massage Room']],['salon','Revenue Salon',['Salon Room']],['beauty','Revenue Beauty Room',['Beauty Room']]];
  A.capacityArea=roomType=>{const t=String(roomType||'').trim();const a=A.CAPACITY_AREAS.find(x=>x[2].includes(t));return a?a[0]:null;};
  A.CAPACITY_DAILY_COLUMNS=[
    {key:'date',label:'Date',align:'left'},
    {key:'outlet',label:'Outlet',align:'left'},
    ...A.CAPACITY_AREAS.map(a=>({key:a[0],label:a[1],unit:'idr',na:'—',csvFull:true})),
    {key:'total',label:'Total Revenue',unit:'idr',na:'—',strong:true,csvFull:true},
    {key:'occupancy',label:'Occupancy Room',unit:'pct1',na:'N/A',csvFull:true}
  ];
  A.capacityDailyTable=(capRows,serviceRows,outletIds)=>{
    const num=(x,k)=>{const v=x?.values?.[k];return v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);};
    const order=H.outlets.map(o=>o.id),allowed=new Set(outletIds),key=x=>x.date+'|'+x.outlet,cap=new Map(),svc=new Map();
    capRows.filter(x=>allowed.has(x.outlet)).forEach(x=>{if(!cap.has(key(x)))cap.set(key(x),[]);cap.get(key(x)).push(x);});
    serviceRows.filter(x=>allowed.has(x.outlet)).forEach(x=>{if(!svc.has(key(x)))svc.set(key(x),[]);svc.get(key(x)).push(x);});
    const keys=[...new Set([...cap.keys(),...svc.keys()])].map(k=>{const [date,outlet]=k.split('|');return {k,date,outlet};}).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:order.indexOf(a.outlet)-order.indexOf(b.outlet));
    const rows=keys.map(({k,date,outlet})=>{
      const list=svc.get(k)||[],c=cap.get(k)||[],row={date:A.docDate(date),dateIso:date,outlet:H.outlets.find(o=>o.id===outlet)?.short||outlet,outletId:outlet};
      if(list.length){const a={massage:0,foot:0,salon:0,beauty:0};let unclassified=0;
        list.forEach(x=>{const g=num(x,'grossAmount'),net=g!==null?g-(num(x,'discount')||0):(num(x,'amount')||0),area=A.capacityArea(x.values.roomType);if(area)a[area]+=net;else unclassified++;});
        Object.assign(row,a,{total:unclassified?null:a.massage+a.foot+a.salon+a.beauty,unclassified});}
      else Object.assign(row,{massage:null,foot:null,salon:null,beauty:null,total:null,unclassified:0});
      const den=c.reduce((s,x)=>s+(num(x,'availableRoomMinutes')||0),0),use=c.reduce((s,x)=>s+(num(x,'roomMinutes')||0),0);
      row.occupancy=c.length&&den>0?use/den*100:null;
      return row;
    });
    return {columns:A.CAPACITY_DAILY_COLUMNS,rows,variant:'daily',frozenCols:2,xlsxAct:'cap-xlsx',xlsxBusy:'capXlsxBusy',xlsxApi:'capacityExcel',countLabel:'baris',searchKeys:['dateIso'],emptyText:'Tidak ada data yang ditemukan.',
      detailNote:'Basis demo: revenue Service terverifikasi (net demo, tanpa potong diskon ganda) per area dari jenis ruang pada transaksi: Massage Room = Couple + Single Room; Foot Massage, Salon, Beauty Room sesuai nama ruang. Total = 4 area ("—" bila ada transaksi belum terklasifikasi). Occupancy Room = menit ruang terpakai ÷ menit ruang tersedia (rumus existing) pada tanggal & outlet ini.'};
  };
  /* NP-HAWK-OP-DASHBOARD-016 v1.0 · Waste & Accuracy (PIC Tika): dua tabel pendukung menjadi 1 outlet + 1 bulan = 1 baris.
     Tracking Waste (10 kolom): Revenue Service/Retail = record revenue terverifikasi kategori Service/Retail (field amount, definisi existing),
     Waste BHP/Retail = valuasi existing quantity × unitCost dari record waste kind 'Waste' per kategori. Outlet-bulan tanpa record Waste → waste N/A
     (bukan 0); ada record Waste tetapi kategori kosong → Rp 0 (nol sah). % BHP = Waste BHP ÷ Revenue Service; % Retail = Waste Retail ÷ Revenue Retail;
     Total Waste = BHP + Retail; % Total = Total Waste ÷ (Service + Retail) — dari nilai sumber, bukan rata-rata/penjumlahan persen. Penyebut ≤ 0 → N/A.
     Accuracy Stock Opname (7 kolom): rumus existing (baris systemQty = countedQty ÷ baris diperiksa × 100) diterapkan terpisah per kategori BHP/Retail;
     kategori tanpa baris → N/A. Target Accuracy: TIDAK ADA sumber resmi di HAWK-Preview → A.stockAccuracyTarget() mengembalikan null (N/A),
     tidak ada target default/hardcode. GAP = Accuracy − Target (pp), N/A bila salah satu kosong. Bulan parsial: perilaku existing (hanya record dalam rentang). */
  A.stockAccuracyTarget=(outletId,month)=>null;/* sumber target resmi belum tersedia (NP-016 K1) */
  const mKey=x=>x.date.slice(0,7)+'|'+x.outlet,outletOrder=()=>H.outlets.map(o=>o.id);
  const sortOM=keys=>keys.map(k=>{const [month,outlet]=k.split('|');return {k,month,outlet};}).sort((a,b)=>a.month<b.month?-1:a.month>b.month?1:outletOrder().indexOf(a.outlet)-outletOrder().indexOf(b.outlet));
  const groupOM=rows=>{const g=new Map();rows.forEach(x=>{const k=mKey(x);if(!g.has(k))g.set(k,[]);g.get(k).push(x);});return g;};
  const numV=(x,k)=>{const v=x?.values?.[k];return v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);};
  const cleanPct=x=>x===null||!Number.isFinite(x)?null:(Object.is(x,-0)?0:x);/* presisi penuh; hanya −0 → 0 */
  const ratio=(n,d)=>n===null||d===null||!(d>0)?null:n/d*100;
  A.WASTE_TRACKING_COLUMNS=[
    {key:'outlet',label:'Outlet',align:'left'},
    {key:'month',label:'Month',align:'left'},
    {key:'service',label:'Revenue Service',unit:'idr',na:'N/A',csvFull:true},
    {key:'bhp',label:'Waste BHP',unit:'idr',na:'N/A',csvFull:true},
    {key:'bhpPct',label:'% BHP',unit:'pct2',na:'N/A',csvFull:true},
    {key:'retail',label:'Revenue Retail',unit:'idr',na:'N/A',csvFull:true},
    {key:'retailWaste',label:'Waste Retail',unit:'idr',na:'N/A',csvFull:true},
    {key:'retailPct',label:'% Retail',unit:'pct2',na:'N/A',csvFull:true},
    {key:'total',label:'Total Waste',unit:'idr',na:'N/A',strong:true,csvFull:true},
    {key:'totalPct',label:'% Total',unit:'pct2',na:'N/A',strong:true,csvFull:true}
  ];
  A.ACCURACY_COLUMNS=[
    {key:'outlet',label:'Outlet',align:'left'},
    {key:'month',label:'Month',align:'left'},
    {key:'target',label:'Target Accuracy',unit:'pct2',na:'N/A',csvFull:true},
    {key:'accBhp',label:'Accuracy BHP',unit:'pct2',na:'N/A',csvFull:true},
    {key:'accRetail',label:'Accuracy Retail',unit:'pct2',na:'N/A',csvFull:true},
    {key:'gapBhp',label:'GAP BHP',unit:'pp',na:'N/A',gap:true,strong:true,csvFull:true},
    {key:'gapRetail',label:'GAP Retail',unit:'pp',na:'N/A',gap:true,strong:true,csvFull:true}
  ];
  A.wasteValue=rr=>rr.reduce((s,x)=>s+(numV(x,'quantity')||0)*(numV(x,'unitCost')||0),0);/* valuasi existing quantity × unitCost */
  A.stockAccuracy=rr=>rr.length?rr.filter(x=>numV(x,'systemQty')===numV(x,'countedQty')).length/rr.length*100:null;/* rumus existing */
  A.wasteTrackingTable=(wasteRows,salesRows,outletIds)=>{
    const allowed=new Set(outletIds),w=groupOM(wasteRows.filter(x=>allowed.has(x.outlet)&&x.values.kind==='Waste')),s=groupOM(salesRows.filter(x=>allowed.has(x.outlet)));
    const rows=sortOM([...new Set([...w.keys(),...s.keys()])]).map(({k,month,outlet})=>{
      const ww=w.get(k),ss=s.get(k)||[],sum=cat=>{const rr=ss.filter(x=>x.values.category===cat);return rr.length?rr.reduce((a,x)=>a+(numV(x,'amount')||0),0):null;};
      const service=sum('Service'),retail=sum('Retail'),bhp=ww?A.wasteValue(ww.filter(x=>x.values.category==='BHP')):null,retailWaste=ww?A.wasteValue(ww.filter(x=>x.values.category==='Retail')):null;
      const total=bhp!==null&&retailWaste!==null?bhp+retailWaste:null,den=service!==null&&retail!==null&&service>=0&&retail>=0?service+retail:null;
      return {outlet:short(outlet),outletId:outlet,month,service,bhp,bhpPct:cleanPct(ratio(bhp,service)),retail,retailWaste,retailPct:cleanPct(ratio(retailWaste,retail)),total,totalPct:cleanPct(ratio(total,den))};
    });
    return {title:'Tracking waste table',columns:A.WASTE_TRACKING_COLUMNS,rows,variant:'daily',frozenCols:2,csvOwn:true,csvName:'tracking-waste',cls:'an-waste10',xlsxAct:'waste-xlsx',xlsxBusy:'wasteXlsxBusy',xlsxApi:'wasteExcel',countLabel:'baris',
      detailNote:'Basis demo per outlet & bulan: Revenue Service/Retail = transaksi revenue terverifikasi (definisi existing). Waste = jumlah × nilai satuan referensi (valuasi existing). % BHP = Waste BHP ÷ Revenue Service; % Retail = Waste Retail ÷ Revenue Retail; % Total = Total Waste ÷ (Revenue Service + Revenue Retail). N/A = data tidak tersedia atau penyebut 0.'};
  };
  A.accuracyTable=(stockRows,outletIds)=>{
    const allowed=new Set(outletIds),g=groupOM(stockRows.filter(x=>allowed.has(x.outlet)&&x.values.kind==='Stock opname'));
    const rows=sortOM([...g.keys()]).map(({k,month,outlet})=>{
      const rr=g.get(k),cat=c=>{const x=rr.filter(r=>r.values.category===c);return x.length?A.stockAccuracy(x):null;};
      const t=A.stockAccuracyTarget(outlet,month),target=t===null||t===undefined||!Number.isFinite(Number(t))?null:Number(t),accBhp=cat('BHP'),accRetail=cat('Retail');
      const gap=a=>a===null||target===null?null:cleanPct(a-target);
      return {outlet:short(outlet),outletId:outlet,month,target,accBhp,accRetail,gapBhp:gap(accBhp),gapRetail:gap(accRetail)};
    });
    return {title:'Accuracy stock opname table',columns:A.ACCURACY_COLUMNS,rows,variant:'daily',frozenCols:2,csvOwn:true,csvName:'accuracy-stock-opname',cls:'an-acc7',xlsxAct:'accuracy-xlsx',xlsxBusy:'accuracyXlsxBusy',xlsxApi:'accuracyExcel',countLabel:'baris',
      detailNote:'Basis demo per outlet & bulan: Accuracy = baris stock opname dengan jumlah fisik = jumlah sistem ÷ baris diperiksa (rumus existing), dihitung terpisah untuk BHP dan Retail. Target Accuracy resmi belum tersedia → N/A. GAP = Accuracy − Target dalam poin persen (pp).'};
  };
  /* NP-HAWK-OP-DASHBOARD-017 v1.0 (PIC Tika) · Diagram 05 STOCK ACCURACY TREND YTD & Diagram 06 WASTE TREND YTD BY OUTLET.
     Presentasi saja: memakai rumus existing NP-016 (A.stockAccuracy, A.wasteTrackingTable) per outlet + bulan pada filter global.
     1 outlet + 1 bulan = 1 titik (nilai bulan itu, bukan kumulatif). Bulan tanpa data = null (garis terputus, N/A), bukan 0.
     Overall = rumus existing pada gabungan baris BHP + Retail (bukan rata-rata BHP & Retail). Target resmi dari A.stockAccuracyTarget
     (null = tidak ada garis, GAP N/A). Mode metrik lokal per diagram (H.ui.wasteTrendAcc / H.ui.wasteTrendWaste), filter global tidak diubah. */
  A.TREND_ACC_MODES=[{key:'overall',label:'Overall'},{key:'bhp',label:'BHP'},{key:'retail',label:'Retail'}];
  A.TREND_WASTE_MODES=[{key:'pct',label:'Waste Percentage (%)'},{key:'value',label:'Waste Value (Rp)'}];
  A.TREND_EMPTY_TEXT='No verified data available for the selected period.';
  const trendMonths=(from,to)=>{
    const out=[];let y=Number(from.slice(0,4)),m=Number(from.slice(5,7));const ey=Number(to.slice(0,4)),em=Number(to.slice(5,7));
    while(y<ey||(y===ey&&m<=em)){const key=y+'-'+String(m).padStart(2,'0'),d=new Date(Date.UTC(y,m-1,15));
      out.push({key,short:d.toLocaleDateString('id-ID',{month:'short',timeZone:'UTC'}),long:d.toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'UTC'})});
      m++;if(m>12){m=1;y++;}if(out.length>240)break;}
    if(new Set(out.map(x=>x.key.slice(0,4))).size>1)out.forEach(x=>{x.short=x.short+' '+x.key.slice(2,4);});
    return out;
  };
  const trendPeriod=()=>{
    const from=/^\d{4}-\d{2}-\d{2}$/.test(H.ui.analyticsFrom||'')?H.ui.analyticsFrom:'2026-10-01',to=/^\d{4}-\d{2}-\d{2}$/.test(H.ui.analyticsTo||'')?H.ui.analyticsTo:'2026-10-31';
    const months=trendMonths(from,to),lastDay=k=>new Date(Date.UTC(Number(k.slice(0,4)),Number(k.slice(5,7)),0)).getUTCDate();
    const firstPartial=Number(from.slice(8,10))>1,lastPartial=Number(to.slice(8,10))<lastDay(to.slice(0,7));
    const ytd=from.slice(5)==='01-01'&&from.slice(0,4)===to.slice(0,4);
    const f=months[0],l=months[months.length-1],mName=x=>x.long.replace(/ \d{4}$/,'');
    const range=months.length===1?f.long:f.key.slice(0,4)===l.key.slice(0,4)?`${mName(f)}–${l.long}`:`${f.long}–${l.long}`;
    const fmtD=d=>new Date(d+'T12:00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
    return {from,to,months,ytd,firstPartial,lastPartial,label:(ytd?'YTD':'Selected period')+' · '+range,partialNote:firstPartial||lastPartial?`Data dihitung hanya dari ${fmtD(from)} s.d. ${fmtD(to)} (bulan parsial mengikuti filter existing).`:''};
  };
  const trendRound=(v,unit)=>v===null?null:unit==='idr'?Math.round(v):Math.round(v*100)/100;
  const trendSummary=(outlets,months,unit)=>outlets.forEach(o=>{
    const first=o.values[0],latest=o.values[months.length-1],change=first!==null&&latest!==null?latest-first:null;
    o.first=first;o.latest=latest;o.change=change===null?null:(Object.is(change,-0)?0:change);
    const r=trendRound(o.change,unit);o.changeSign=r===null?null:r>0?1:r<0?-1:0;
  });
  const namesOf=list=>list.map(o=>o.label).join(', ');
  const bestBy=(list,key,unit,dir)=>{const vals=list.filter(o=>o[key]!==null);if(!vals.length)return [];const target=dir>0?Math.max(...vals.map(o=>trendRound(o[key],unit))):Math.min(...vals.map(o=>trendRound(o[key],unit)));return vals.filter(o=>trendRound(o[key],unit)===target);};
  A.accuracyTrend=(stockRows,outletIds,mode)=>{
    const P=trendPeriod(),months=P.months,keyM=months.map(m=>m.key),allowed=new Set(outletIds),idx=new Map(H.outlets.map((o,i)=>[o.id,i]));
    const stock=stockRows.filter(x=>allowed.has(x.outlet)&&x.values.kind==='Stock opname');
    const cleanT=t=>t===null||t===undefined||t===''||!Number.isFinite(Number(t))?null:Number(t);
    const outlets=H.outlets.filter(o=>allowed.has(o.id)).map(o=>{
      const per=keyM.map(k=>stock.filter(x=>x.outlet===o.id&&x.date.slice(0,7)===k));
      const calc=rr=>rr.length?cleanPct(A.stockAccuracy(rr)):null;
      const overall=per.map(calc),bhp=per.map(rr=>calc(rr.filter(x=>x.values.category==='BHP'))),retail=per.map(rr=>calc(rr.filter(x=>x.values.category==='Retail')));
      const targets=keyM.map(k=>cleanT(A.stockAccuracyTarget(o.id,k))),values={overall,bhp,retail}[mode]||overall;
      return {id:o.id,label:o.short,color:A.YTD_OUTLET_COLORS[idx.get(o.id)%A.YTD_OUTLET_COLORS.length],shape:idx.get(o.id)%4,values,overall,bhp,retail,targets,
        gaps:values.map((v,j)=>v===null||targets[j]===null?null:cleanPct(v-targets[j])),counts:per.map(rr=>rr.length)};
    });
    /* garis target bersama: satu nilai per bulan bila semua target outlet yang tersedia sama; berbeda antar outlet = konflik (tanpa garis) */
    const target=keyM.map((k,j)=>{const ts=[...new Set(outlets.map(o=>o.targets[j]).filter(t=>t!==null))];return ts.length===1?ts[0]:null;});
    const conflict=keyM.filter((k,j)=>new Set(outlets.map(o=>o.targets[j]).filter(t=>t!==null)).size>1);
    trendSummary(outlets,months,'pct2');
    outlets.forEach(o=>{const j=months.length-1;o.latestTarget=o.targets[j];o.latestGap=o.gaps[j];});
    const hasData=outlets.some(o=>o.values.some(v=>v!==null));
    const modeLabel=(A.TREND_ACC_MODES.find(x=>x.key===mode)||A.TREND_ACC_MODES[0]).label;
    const t={kind:'accuracy',mode,modeLabel,modes:A.TREND_ACC_MODES,unit:'pct2',direction:'higher',period:P,months,outlets,target,conflict,hasData,
      targetAvailable:target.some(x=>x!==null),recordCount:stock.length};
    t.insightText=accuracyInsight(t);
    return t;
  };
  function accuracyInsight(t){
    if(!t.hasData)return t.mode==='retail'?'Belum ada stock opname Retail terverifikasi pada periode ini; Accuracy Retail N/A (bukan 0%).':'Belum ada stock opname terverifikasi pada periode ini.';
    const f=v=>A.format(v,'pct2'),pp=v=>A.format(v,'pp'),last=t.months[t.months.length-1],first=t.months[0],o=t.outlets,out=[];
    const top=bestBy(o,'latest','pct2',1);
    out.push(top.length?`Accuracy ${t.modeLabel} tertinggi pada ${last.long}: ${namesOf(top)} (${f(top[0].latest)}).`:`Belum ada data Accuracy ${t.modeLabel} pada ${last.long}.`);
    if(t.months.length===1)out.push('Periode hanya satu bulan, jadi tidak ada perbandingan antar bulan.');
    else{const cmp=o.filter(x=>x.change!==null);
      if(!cmp.length)out.push(`Perubahan belum bisa dihitung karena data ${first.long} atau ${last.long} belum tersedia.`);
      else{const up=bestBy(cmp.filter(x=>x.changeSign>0),'change','pct2',1),down=cmp.filter(x=>x.changeSign<0),flat=cmp.filter(x=>x.changeSign===0);
        out.push(up.length?`Kenaikan terbesar dibanding ${first.long}: ${namesOf(up)} (${pp(up[0].change)}).`:`Tidak ada outlet yang akurasinya naik dibanding ${first.long}.`);
        const upMore=cmp.filter(x=>x.changeSign>0&&!up.includes(x));if(upMore.length)out.push(`Juga naik: ${upMore.map(x=>`${x.label} (${pp(x.change)})`).join(', ')}.`);
        if(down.length)out.push(`Turun: ${down.map(x=>`${x.label} (${pp(x.change)})`).join(', ')}.`);
        if(flat.length&&!up.length&&!down.length)out.push(`Tidak berubah: ${namesOf(flat)}.`);
        const na=o.filter(x=>x.change===null);if(na.length)out.push(`Perubahan N/A untuk ${namesOf(na)} (data bulan pembanding tidak lengkap).`);}}
    const withT=o.filter(x=>x.latest!==null&&x.latestGap!==null);
    if(withT.length){const ok=withT.filter(x=>trendRound(x.latestGap,'pct2')>=0),below=withT.filter(x=>trendRound(x.latestGap,'pct2')<0);
      out.push(`Terhadap Official Target ${last.long}: ${ok.length?'memenuhi '+namesOf(ok):'belum ada yang memenuhi'}${below.length?'; di bawah target '+namesOf(below):''}.`);}
    else out.push(t.conflict.length?'Target resmi berbeda antar outlet; perlu klarifikasi, pencapaian target tidak dinilai.':'Official Target belum tersedia, jadi pencapaian target tidak dinilai.');
    return out.join(' ');
  }
  A.wasteTrend=(wasteRows,salesRows,outletIds,mode)=>{
    const P=trendPeriod(),months=P.months,keyM=months.map(m=>m.key),allowed=new Set(outletIds),idx=new Map(H.outlets.map((o,i)=>[o.id,i]));
    const rows=A.wasteTrackingTable(wasteRows,salesRows,outletIds).rows,byKey=new Map(rows.map(r=>[r.outletId+'|'+r.month,r]));
    const unit=mode==='value'?'idr':'pct2';
    const outlets=H.outlets.filter(o=>allowed.has(o.id)).map(o=>{
      const src=keyM.map(k=>byKey.get(o.id+'|'+k)||null);
      const pct=src.map(r=>r?r.totalPct:null),value=src.map(r=>r?r.total:null);
      return {id:o.id,label:o.short,color:A.YTD_OUTLET_COLORS[idx.get(o.id)%A.YTD_OUTLET_COLORS.length],shape:idx.get(o.id)%4,values:mode==='value'?value:pct,pct,value,
        bhp:src.map(r=>r?r.bhp:null),retailWaste:src.map(r=>r?r.retailWaste:null),service:src.map(r=>r?r.service:null),retail:src.map(r=>r?r.retail:null)};
    });
    trendSummary(outlets,months,unit);
    const hasData=outlets.some(o=>o.values.some(v=>v!==null));
    const modeLabel=(A.TREND_WASTE_MODES.find(x=>x.key===mode)||A.TREND_WASTE_MODES[0]).label;
    const t={kind:'waste',mode,modeLabel,modes:A.TREND_WASTE_MODES,unit,direction:'lower',period:P,months,outlets,target:keyM.map(()=>null),conflict:[],hasData,targetAvailable:false,
      recordCount:wasteRows.filter(x=>allowed.has(x.outlet)&&x.values.kind==='Waste').length};
    t.insightText=wasteInsight(t);
    return t;
  };
  function wasteInsight(t){
    if(!t.hasData)return t.mode==='pct'?'Belum ada waste terverifikasi dengan revenue valid pada periode ini; Waste % N/A (bukan 0%).':'Belum ada waste terverifikasi pada periode ini.';
    const u=t.unit,f=v=>A.format(v,u),ch=v=>u==='idr'?(trendRound(v,u)>0?'+':trendRound(v,u)<0?'\u2212':'')+H.money(Math.abs(v)):A.format(v,'pp');
    const last=t.months[t.months.length-1],first=t.months[0],o=t.outlets,out=[],name=t.mode==='value'?'Nilai waste':'Waste %';
    const hi=bestBy(o,'latest',u,1),lo=bestBy(o,'latest',u,-1),valid=o.filter(x=>x.latest!==null);
    if(!valid.length)out.push(`Belum ada data ${name} pada ${last.long}.`);
    else if(valid.length===1)out.push(`${name} ${last.long}: ${valid[0].label} ${f(valid[0].latest)}.`);
    else if(trendRound(hi[0].latest,u)===trendRound(lo[0].latest,u))out.push(`${name} ${last.long} sama untuk ${namesOf(hi)} (${f(hi[0].latest)}).`);
    else out.push(`${name} tertinggi pada ${last.long}: ${namesOf(hi)} (${f(hi[0].latest)}); terendah ${namesOf(lo)} (${f(lo[0].latest)}).`);
    if(t.months.length===1)out.push('Periode hanya satu bulan, jadi tidak ada perbandingan antar bulan.');
    else{const cmp=o.filter(x=>x.change!==null);
      if(!cmp.length)out.push(`Perubahan belum bisa dihitung karena data ${first.long} atau ${last.long} belum tersedia.`);
      else{const down=bestBy(cmp.filter(x=>x.changeSign<0),'change',u,-1),up=cmp.filter(x=>x.changeSign>0),flat=cmp.filter(x=>x.changeSign===0);
        out.push(down.length?`Penurunan terbesar dibanding ${first.long}: ${namesOf(down)} (${ch(down[0].change)}).`:`Tidak ada outlet yang waste-nya turun dibanding ${first.long}.`);
        const downMore=cmp.filter(x=>x.changeSign<0&&!down.includes(x));if(downMore.length)out.push(`Juga turun: ${downMore.map(x=>`${x.label} (${ch(x.change)})`).join(', ')}.`);
        if(up.length)out.push(`Naik: ${up.map(x=>`${x.label} (${ch(x.change)})`).join(', ')}.`);
        if(flat.length&&!up.length&&!down.length)out.push(`Tidak berubah: ${namesOf(flat)}.`);
        const na=o.filter(x=>x.change===null);if(na.length)out.push(`Perubahan N/A untuk ${namesOf(na)} (data bulan pembanding tidak lengkap).`);}}
    if(t.mode==='value')out.push('Penurunan nilai waste belum tentu berarti lebih efisien; gunakan Waste % untuk membandingkan outlet.');
    return out.join(' ');
  }
  A.trendChart=(id,title,t)=>({id,title,type:'trend',unit:t.unit,width:'half',keepCategories:true,direction:t.direction,trend:t,
    categories:t.months.map(m=>m.short),series:t.outlets.map(o=>({name:o.label,color:o.color,values:o.values})),
    valueBasis:`${t.modeLabel} per outlet per bulan`,
    insight:{focus:t.insightText,
      cause:t.kind==='accuracy'?'Perubahan akurasi dapat terkait jumlah item yang dihitung, disiplin pencatatan pemakaian, atau selisih penerimaan barang. Periksa baris stock opname yang tidak cocok pada bulan terkait.':'Perubahan waste dapat terkait kerusakan kemasan, penyimpanan, kedaluwarsa, atau perubahan volume layanan. Bandingkan Waste % dengan nilai waste dan revenue bulan yang sama.',
      action:t.kind==='accuracy'?'Telusuri bulan dengan akurasi turun lewat Detail atau tabel Accuracy Stock Opname, lalu buat tindak lanjut di outlet terkait.':'Telusuri bulan dengan kenaikan waste lewat Detail atau Tracking Waste Table, lalu buat tindak lanjut di outlet terkait.'}});
  /* NP-HAWK-OP-DASHBOARD-018 v1.0 · SHIFT CHECKLIST EXECUTION SUMMARY (D13 Operational Control, PIC Tika).
     Pengganti tabel "Grooming compliance register". Execution ≠ compliance: tabel ini TIDAK membaca record grooming.
     Sumber: A.shiftChecklistSource(range) = hook sumber checklist operasional per shift. Audit 25 Des 2026: sumber resmi BELUM ADA
     (NOT READY) → hook mengembalikan null dan tabel menampilkan status "sumber belum tersedia". Tidak ada data checklist yang dibuat-buat.
     Kontrak record sumber (untuk integrasi): {date:'YYYY-MM-DD', outlet:<id outlet master>, shift:'morning'|'afternoon',
     status:'Executed'|'In Progress'|'Not Executed'|'Pending', submissionId?}. Status ditentukan sumber (jadwal/deadline tidak diasumsikan).
     Baris = 1 tanggal + 1 outlet (outlet dari master H.outlets dalam lingkup akun). Submission ganda pada shift yang sama tidak menambah
     baris/bobot; bila statusnya berbeda, status shift = tidak diketahui (N/A) karena submission terakhir tidak dianggap otoritatif.
     Execution (%) = (shift Executed ÷ 2) × 100, maks. 100. Status tidak diketahui pada salah satu shift → Execution N/A (tanpa bar). */
  A.SHIFT_STATUSES=['Executed','In Progress','Not Executed','Pending'];
  A.SHIFT_SOURCE_UNAVAILABLE='Sumber data checklist operasional belum tersedia atau belum terintegrasi.';
  A.SHIFT_NO_DATA='Tidak ada data checklist yang sesuai dengan filter yang dipilih.';
  A.SHIFT_CHECKLIST_COLUMNS=[
    {key:'date',label:'Date',header:'DATE'},
    {key:'outlet',label:'Outlet',header:'OUTLET'},
    {key:'morning',label:'Morning Shift',header:'MORNING SHIFT',shift:true,align:'center',na:'N/A'},
    {key:'afternoon',label:'Afternoon Shift',header:'AFTERNOON SHIFT',shift:true,align:'center',na:'N/A'},
    {key:'execution',label:'Execution (%)',header:'EXECUTION (%)',exec:true,align:'center',csvKey:'executionText'}
  ];
  /* Hook sumber: null = belum tersedia/terintegrasi. Integrasi resmi mengganti fungsi ini (bukan dari grooming). */
  A.shiftChecklistSource=()=>null;
  A.shiftStatus=v=>{const t=String(v??'').trim().toLowerCase();return A.SHIFT_STATUSES.find(s=>s.toLowerCase()===t)||null;};
  A.shiftExecution=(morning,afternoon)=>{
    if(!morning||!afternoon)return null;
    return Math.min(100,([morning,afternoon].filter(s=>s==='Executed').length/2)*100);
  };
  A.shiftChecklistTable=(outletIds,range)=>{
    const base={title:'SHIFT CHECKLIST EXECUTION SUMMARY',columns:A.SHIFT_CHECKLIST_COLUMNS,variant:'daily',frozenCols:2,cls:'an-shift5',xlsxFirst:true,sourceIndependent:true,
      xlsxAct:'shift-xlsx',xlsxBusy:'shiftXlsxBusy',xlsxApi:'shiftExcel',countLabel:'baris',searchKeys:['dateIso'],csvName:'shift-checklist-execution',searchEmptyText:A.SHIFT_NO_DATA,
      detailColumns:[{key:'date',label:'Date'},{key:'outlet',label:'Outlet'},{key:'morningText',label:'Morning Shift'},{key:'afternoonText',label:'Afternoon Shift'},{key:'executionText',label:'Execution (%)'}],
      detailNote:'Execution (%) = (jumlah shift Executed ÷ 2) × 100. Executed = seluruh item wajib checklist shift selesai (50% per shift). In Progress, Not Executed dan Pending = 0%. Pending/In Progress → hasil sementara. Execution mengukur pelaksanaan checklist, bukan hasil kepatuhan grooming.'};
    let src=null;try{src=A.shiftChecklistSource(range);}catch(e){src=null;}
    if(!Array.isArray(src))return {...base,rows:[],sourceState:'unavailable',countNote:' · sumber belum terintegrasi',emptyText:A.SHIFT_SOURCE_UNAVAILABLE,csvEmptyMsg:A.SHIFT_SOURCE_UNAVAILABLE};
    const allowed=new Set(outletIds),from=range?.from||'0000-01-01',to=range?.to||'9999-12-31',groups=new Map();
    src.forEach(x=>{
      const date=String(x?.date||'').slice(0,10),outlet=x?.outlet,shift=String(x?.shift||'').toLowerCase();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<from||date>to||!allowed.has(outlet)||!['morning','afternoon'].includes(shift))return;
      const k=date+'|'+outlet;if(!groups.has(k))groups.set(k,{date,outlet,morning:new Set(),afternoon:new Set(),n:{morning:0,afternoon:0}});
      const g=groups.get(k);g[shift].add(A.shiftStatus(x.status)||'?');g.n[shift]++;
    });
    const order=new Map(H.outlets.map((o,i)=>[o.id,i]));
    const resolve=set=>set.size===1&&!set.has('?')?[...set][0]:null;/* kosong, tak dikenal atau bertentangan → N/A */
    const rows=[...groups.values()].sort((a,b)=>a.date.localeCompare(b.date)||(order.get(a.outlet)??99)-(order.get(b.outlet)??99)).map(g=>{
      const morning=resolve(g.morning),afternoon=resolve(g.afternoon),execution=A.shiftExecution(morning,afternoon);
      const provisional=execution!==null&&[morning,afternoon].some(s=>s==='Pending'||s==='In Progress');
      return {date:A.docDate(g.date),dateIso:g.date,outlet:short(g.outlet),outletId:g.outlet,morning,afternoon,execution,provisional,
        morningText:morning||'N/A',afternoonText:afternoon||'N/A',executionText:execution===null?'N/A':execution+'%'+(provisional?' (Sementara)':''),
        conflict:['morning','afternoon'].filter(s=>g[s].size>1)};
    });
    return {...base,rows,sourceState:'ok',emptyText:A.SHIFT_NO_DATA,csvEmptyMsg:A.SHIFT_NO_DATA};
  };
  /* NP-HAWK-OP-DASHBOARD-019 v1.1 · Diagram 03 SHIFT CHECKLIST EXECUTION RATE (D13, PIC Tika). Dual donut Opening / Closing Shift.
     Sumber SAMA dengan NP-018 (A.shiftChecklistSource). Mapping tampilan saja: morning → Opening Shift, afternoon → Closing Shift.
     Kelayakan (khusus Diagram 03; tabel NP-018 tidak berubah), per kombinasi unik Tanggal + Outlet + Shift (duplikat dihitung sekali):
       Executed → pembilang & penyebut (bila mandatoryComplete === false → tidak terverifikasi, dikecualikan).
       Not Executed (dikonfirmasi sumber setelah deadline) → penyebut.
       In Progress → sebelum deadline dikecualikan; setelah deadline masuk penyebut.
       Pending → sebelum deadline dikecualikan; setelah deadline masuk penyebut hanya bila obligationVerified === true.
       Deadline wajib dari sumber (ISO dengan zona waktu, mis. 2026-10-01T11:00:00+08:00); tidak ada/tanpa zona → tidak terverifikasi.
       Status tak dikenal / duplikat bertentangan → tidak terverifikasi (tidak diasumsikan, dikecualikan).
     Rate = Executed ÷ Eligible × 100 (presisi penuh). Eligible 0 atau sumber tidak tersedia → N/A. All Outlet = Σ executed ÷ Σ eligible.
     Target 100% & GAP = Rate − 100 dihitung (tidak ditampilkan di diagram). */
  A.SHIFT_RATE_SHIFTS=[['morning','opening','Opening Shift','#0b5527'],['afternoon','closing','Closing Shift','#d08a12']];
  A.shiftNow=()=>Date.now();
  A.shiftDeadline=v=>{const t=String(v??'').trim();if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(t))return null;const ms=Date.parse(t);return Number.isFinite(ms)?ms:null;};
  /* Klasifikasi satu kewajiban shift unik (semua submission Tanggal+Outlet+Shift yang sama) — dipakai Diagram 03 (NP-019) & Diagram 02 (NP-020).
     executed | not (eligible, belum terlaksana) | notDue (dikecualikan) | unverified (dikecualikan, tidak diasumsikan). */
  A.shiftClassify=(list,now)=>{
    const st=new Set(list.map(x=>A.shiftStatus(x.status)||'?'));
    if(st.size!==1||st.has('?'))return 'unverified';
    const status=[...st][0],dl=list.map(x=>A.shiftDeadline(x.deadline)).filter(v=>v!==null),deadline=dl.length?Math.min(...dl):null;
    if(status==='Executed')return list.some(x=>x.mandatoryComplete===false)?'unverified':'executed';
    if(status==='Not Executed')return 'not';
    if(deadline===null)return 'unverified';
    if(now<deadline)return 'notDue';
    if(status==='In Progress')return 'not';
    return list.some(x=>x.obligationVerified===true)?'not':'unverified';/* Pending lewat deadline */
  };
  /* NP-HAWK-OP-DASHBOARD-020 v1.0 · Diagram 02 SHIFT CHECKLIST EXECUTION BY OUTLET (D13, PIC Tika). Grouped bar Executed / Not Executed
     per outlet, Opening (morning) + Closing (afternoon) digabung. Sumber & aturan kelayakan SAMA dengan Diagram 03 (A.shiftClassify).
     Executed = shift executed; Not Executed = shift eligible yang belum terlaksana (In Progress/Pending lewat deadline, Not Executed).
     Status asli NP-018 tidak diubah. Outlet N/A bila: sumber tidak tersedia, salah satu shift (Opening/Closing) tidak punya data
     pada periode (cakupan tidak lengkap), atau tidak ada shift eligible. Outlet dari master H.outlets dalam lingkup akun. */
  A.shiftExecutionByOutlet=(outletIds,range,now=A.shiftNow())=>{
    let src=null;try{src=A.shiftChecklistSource(range);}catch(e){src=null;}
    const scope=H.outlets.filter(o=>outletIds.includes(o.id));
    const row=(o,state,reason)=>({id:o.id,label:o.short||o.id,state,reason,executed:null,notExecuted:null,eligible:null});
    if(!Array.isArray(src))return {state:'unavailable',outlets:scope.map(o=>row(o,'na','source'))};
    const from=range?.from||'0000-01-01',to=range?.to||'9999-12-31',groups=new Map();
    src.forEach(x=>{
      const date=String(x?.date||'').slice(0,10),outlet=x?.outlet,shift=String(x?.shift||'').toLowerCase();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<from||date>to||!outletIds.includes(outlet)||!['morning','afternoon'].includes(shift))return;
      const k=date+'|'+outlet+'|'+shift;if(!groups.has(k))groups.set(k,{outlet,shift,list:[]});groups.get(k).list.push(x);
    });
    const outlets=scope.map(o=>{
      const gs=[...groups.values()].filter(g=>g.outlet===o.id),has=sh=>gs.some(g=>g.shift===sh);
      if(!has('morning')||!has('afternoon'))return row(o,'na','coverage');
      let ex=0,ne=0;gs.forEach(g=>{const c=A.shiftClassify(g.list,now);if(c==='executed')ex++;else if(c==='not')ne++;});
      if(ex+ne===0)return row(o,'na','none');
      return {id:o.id,label:o.short||o.id,state:'ok',reason:'',executed:ex,notExecuted:ne,eligible:ex+ne};
    });
    return {state:'ok',outlets};
  };
  A.shiftOutletChart=(outletIds,range)=>{const r=A.shiftExecutionByOutlet(outletIds,range);return {id:'shift-execution-outlet',title:'SHIFT CHECKLIST EXECUTION BY OUTLET',type:'bar',unit:'int',outletExec:r,categories:r.outlets.map(o=>o.label),series:[{name:'Executed',color:'#105630',values:r.outlets.map(o=>o.executed)},{name:'Not Executed',color:'#B33E3E',values:r.outlets.map(o=>o.notExecuted)}],keepCategories:true,direction:'neutral',width:'half'};};
  /* NP-HAWK-OP-DASHBOARD-021 v1.0 · Diagram 01 SHIFT CHECKLIST EXECUTION TREND BY OUTLET (D13, PIC Tika). Multi-series line, satu garis
     per outlet berwenang, Opening (morning) + Closing (afternoon) digabung. Rate interval = Σ executed ÷ Σ eligible × 100 (hitungan
     asli, bukan rata-rata persentase, tidak kumulatif). Aturan kelayakan = A.shiftClassify (NP-019/020). Interval otomatis dari rentang
     tanggal global (inklusif): 1–7 hari harian, 8–31 mingguan, >31 bulanan. Minggu kalender: hook A.shiftWeekStart (0 = Minggu) karena
     belum ada kalender pelaporan mingguan HAWK yang terverifikasi; nilai bawaan cocok dengan contoh NP/NV (15–21 Nov 2026).
     Interval terpotong mengikuti rentang. Titik N/A bila sumber tidak ada, cakupan Opening/Closing interval tidak lengkap, atau tidak
     ada shift eligible; garis diputus di titik N/A. Warna outlet tetap per ID (A.SHIFT_OUTLET_COLORS, referensi NV-021). */
  A.SHIFT_OUTLET_COLORS={CTR:'#105630',SHT:'#DFA34B',TRL:'#437CB5',BSM:'#9165B5'};
  A.SHIFT_OUTLET_FALLBACK=['#5d8e99','#ab6407','#a78ab8','#80a862'];
  A.shiftWeekStart=0;
  A.shiftPct=v=>v===null||v===undefined||!Number.isFinite(Number(v))?'N/A':Number(v).toLocaleString('id-ID',{maximumFractionDigits:2})+'%';/* hingga 2 desimal, tanpa nol berlebih (92,86% · 100%) */
  const SHM=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'],LHM=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const dUTC=k=>{const [y,m,d]=k.split('-').map(Number);return Date.UTC(y,m-1,d);},kUTC=t=>new Date(t).toISOString().slice(0,10);
  A.shiftIntervals=range=>{
    const from=range?.from,to=range?.to;if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||'')||from>to)return {mode:null,days:0,intervals:[]};
    const days=Math.round((dUTC(to)-dUTC(from))/864e5)+1,mode=days<=7?'daily':days<=31?'weekly':'monthly',out=[];
    const pd=k=>{const [y,m,d]=k.split('-').map(Number);return {y,m,d};};
    const lab=(a,b)=>{const A1=pd(a),B1=pd(b);if(a===b)return {short:`${A1.d} ${SHM[A1.m-1]}`,long:`${A1.d} ${LHM[A1.m-1]} ${A1.y}`};
      if(A1.y===B1.y&&A1.m===B1.m)return {short:`${A1.d}–${B1.d} ${SHM[A1.m-1]}`,long:`${A1.d}–${B1.d} ${LHM[A1.m-1]} ${A1.y}`};
      if(A1.y===B1.y)return {short:`${A1.d} ${SHM[A1.m-1]}–${B1.d} ${SHM[B1.m-1]}`,long:`${A1.d} ${LHM[A1.m-1]} – ${B1.d} ${LHM[B1.m-1]} ${A1.y}`};
      return {short:`${A1.d} ${SHM[A1.m-1]} ${String(A1.y).slice(2)}–${B1.d} ${SHM[B1.m-1]} ${String(B1.y).slice(2)}`,long:`${A1.d} ${LHM[A1.m-1]} ${A1.y} – ${B1.d} ${LHM[B1.m-1]} ${B1.y}`};};
    if(mode==='daily')for(let t=dUTC(from);t<=dUTC(to);t+=864e5){const k=kUTC(t);out.push({key:k,from:k,to:k,...lab(k,k)});}
    else if(mode==='weekly'){let t=dUTC(from);while(t<=dUTC(to)){const dow=new Date(t).getUTCDay(),end=Math.min(dUTC(to),t+((A.shiftWeekStart+6-dow+7)%7)*864e5),a=kUTC(t),b=kUTC(end);out.push({key:a,from:a,to:b,...lab(a,b)});t=end+864e5;}}
    else{let {y,m}=pd(from);while(true){const ms=`${y}-${String(m).padStart(2,'0')}-01`,me=kUTC(Date.UTC(y,m,0)),a=ms<from?from:ms,b=me>to?to:me;if(a>to)break;
      const multiYear=pd(from).y!==pd(to).y;out.push({key:ms.slice(0,7),from:a,to:b,short:multiYear?`${SHM[m-1]} ${String(y).slice(2)}`:SHM[m-1],long:`${LHM[m-1]} ${y}`+(a!==ms||b!==me?` (${pd(a).d}–${pd(b).d})`:''),partial:a!==ms||b!==me});m++;if(m>12){m=1;y++;}}}
    return {mode,days,intervals:out};
  };
  A.shiftExecutionTrend=(outletIds,range,now=A.shiftNow())=>{
    let src=null;try{src=A.shiftChecklistSource(range);}catch(e){src=null;}
    const P=A.shiftIntervals(range),scope=H.outlets.filter(o=>outletIds.includes(o.id)),allIdx=new Map(H.outlets.map((o,i)=>[o.id,i]));
    const color=o=>A.SHIFT_OUTLET_COLORS[o.id]||A.SHIFT_OUTLET_FALLBACK[allIdx.get(o.id)%A.SHIFT_OUTLET_FALLBACK.length];
    const na=reason=>({state:'na',reason,executed:null,eligible:null,rate:null});
    const available=Array.isArray(src),groups=new Map();
    if(available)src.forEach(x=>{
      const date=String(x?.date||'').slice(0,10),outlet=x?.outlet,shift=String(x?.shift||'').toLowerCase();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<range.from||date>range.to||!outletIds.includes(outlet)||!['morning','afternoon'].includes(shift))return;
      const k=date+'|'+outlet+'|'+shift;if(!groups.has(k))groups.set(k,{date,outlet,shift,list:[]});groups.get(k).list.push(x);
    });
    const gl=[...groups.values()];
    const outlets=scope.map(o=>{const mine=gl.filter(g=>g.outlet===o.id);
      const points=P.intervals.map(iv=>{if(!available)return na('source');
        const gs=mine.filter(g=>g.date>=iv.from&&g.date<=iv.to),has=sh=>gs.some(g=>g.shift===sh);
        if(!gs.length)return na('none');if(!has('morning')||!has('afternoon'))return na('coverage');
        let ex=0,el=0;gs.forEach(g=>{const c=A.shiftClassify(g.list,now);if(c==='executed'){ex++;el++;}else if(c==='not')el++;});
        return el?{state:'ok',reason:'',executed:ex,eligible:el,rate:ex/el*100}:na('none');});
      return {id:o.id,label:o.short||o.id,color:color(o),shape:allIdx.get(o.id)%4,points,values:points.map(p=>p.rate)};});
    return {state:available?'ok':'unavailable',mode:P.mode,days:P.days,intervals:P.intervals,outlets,hasData:outlets.some(o=>o.points.some(p=>p.state==='ok'))};
  };
  A.shiftTrendChart=(outletIds,range)=>{const r=A.shiftExecutionTrend(outletIds,range);return {id:'shift-execution-trend',title:'SHIFT CHECKLIST EXECUTION TREND BY OUTLET',type:'line',unit:'percent',shiftTrend:r,categories:r.intervals.map(i=>i.short),series:r.outlets.map(o=>({name:o.label,color:o.color,values:o.values})),keepCategories:true,direction:'higher',width:'full'};};
  A.shiftExecutionRate=(outletIds,range,now=A.shiftNow())=>{
    let src=null;try{src=A.shiftChecklistSource(range);}catch(e){src=null;}
    const blank=(k,label,color,state)=>({key:k,label,color,state,executed:0,eligible:0,notDue:0,unverified:0,duplicates:0,rate:null,target:100,gap:null});
    if(!Array.isArray(src))return {state:'unavailable',shifts:A.SHIFT_RATE_SHIFTS.map(([,k,l,c])=>blank(k,l,c,'unavailable'))};
    const allowed=new Set(outletIds),from=range?.from||'0000-01-01',to=range?.to||'9999-12-31',groups=new Map();
    src.forEach(x=>{
      const date=String(x?.date||'').slice(0,10),outlet=x?.outlet,shift=String(x?.shift||'').toLowerCase();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<from||date>to||!allowed.has(outlet)||!['morning','afternoon'].includes(shift))return;
      const k=date+'|'+outlet+'|'+shift;if(!groups.has(k))groups.set(k,{shift,list:[]});groups.get(k).list.push(x);
    });
    const shifts=A.SHIFT_RATE_SHIFTS.map(([src0,k,l,c])=>{
      const s=blank(k,l,c,'ok');let seen=0;
      groups.forEach(g=>{if(g.shift!==src0)return;seen++;if(g.list.length>1)s.duplicates+=g.list.length-1;
        const cls=A.shiftClassify(g.list,now);
        if(cls==='executed'){s.executed++;s.eligible++;}else if(cls==='not')s.eligible++;else if(cls==='notDue')s.notDue++;else s.unverified++;
      });
      if(!seen)s.state='nodata';
      s.rate=s.eligible>0?s.executed/s.eligible*100:null;s.gap=s.rate===null?null:s.rate-100;
      return s;
    });
    return {state:'ok',shifts};
  };
  /* NP-HAWK-OP-DASHBOARD-022 v1.0 · Scorecard D13 (PIC Tika): dua kartu OPENING / CLOSING SHIFT EXECUTION menggantikan 4 kartu grooming
     (record grooming tetap). Nilai = A.shiftExecutionRate (sumber & kelayakan sama dengan Diagram 03, agregasi berbobot hitungan asli,
     presisi penuh). Perbandingan periode lalu memakai mekanisme yang sudah ada (H.prevPeriod + pembungkus A.model di ops-shell.js →
     card.change dalam pp dari nilai tak dibulatkan). Target 100% tampil di kartu; tanpa GAP/rasio. N/A bila tidak ada shift eligible. */
  A.shiftCards=(outletIds,range)=>{const r=A.shiftExecutionRate(outletIds,range);
    return r.shifts.map((s,i)=>({key:s.key+'-execution',label:(s.key==='opening'?'OPENING':'CLOSING')+' SHIFT EXECUTION',value:s.rate,unit:'percent',direction:'higher',target:100,standardStatus:'pending',note:'',
      shiftExec:{shift:s.key,label:s.label,accent:i===0?'#105630':'#b58a32',state:r.state==='ok'?s.state:'unavailable',executed:s.rate===null?null:s.executed,eligible:s.rate===null?null:s.eligible,target:100}}));};
  A.shiftRateChart=(outletIds,range)=>{const r=A.shiftExecutionRate(outletIds,range);return {id:'shift-execution-rate',title:'SHIFT CHECKLIST EXECUTION RATE',type:'donut',unit:'percent',dualDonut:r,categories:r.shifts.map(s=>s.label),series:[{name:'Execution rate',values:r.shifts.map(s=>s.rate)}],keepCategories:true,direction:'higher',width:'half'};};
  A.model=id=>{
    const d=A.definitions.find(x=>x.id===id);if(!d)return {cards:[],charts:[],table:table([],[]),sourceCount:0,verifiedCount:0};
    if(!A.canViewDashboard(id))return {id,title:d.title,cards:[],charts:[],table:table([],[]),sourceCount:0,verifiedCount:0,accessDenied:true};
    const all=A.records(d.group,false),r=A.records(d.group,true),m={id,title:d.title,cards:[],charts:[],table:table([],[]),sourceCount:all.length,verifiedCount:r.length,sourceOwner:d.sourceOwner,sourceMode:d.sourceMode,definitionNote:'Rumus demo untuk uji alur. Kontrak metrik dan standar resmi belum ditetapkan.'};
    const v=(row,k)=>n(row.values[k]);
    const total=k=>sum(r,x=>v(x,k));
    if(id==='revenue'){
      const service=r.filter(x=>x.values.category==='Service'),retail=r.filter(x=>x.values.category==='Retail'),dates=new Set(r.map(x=>x.date)).size;
      m.cards=[card('total','Total revenue',r.length?total('amount'):null,'currency','higher'),card('service','Revenue service',r.length?sum(service,x=>v(x,'amount')):null,'currency','higher'),card('retail','Revenue retail',r.length?sum(retail,x=>v(x,'amount')):null,'currency','higher'),card('daily','Avg/day service',dates?sum(service,x=>v(x,'amount'))/dates:null,'currency','higher','Rerata hari dengan data demo; definisi hari operasional perlu kontrak.')];
      const trend=grouped(service,x=>x.date,rr=>sum(rr,x=>v(x,'amount')));
      m.charts=[chart('service-trend','Revenue service trend','line','currency',trend.keys,[{name:'Revenue service',values:trend.values}],{width:'full',direction:'higher',metricKey:'service'}),revenueCategoryChart(r),chart('revenue-outlet','Revenue by outlet','stacked','currency',outletSeries(r,()=>0).map(x=>x.label),['Service','Retail'].map(cat=>({name:cat,values:outletSeries(r,rr=>sum(rr.filter(x=>x.values.category===cat),x=>v(x,'amount'))).map(x=>x.value)})),{orientation:'horizontal',metricKey:'total',direction:'higher'})];
      const finance=A.records('finance');const outletTable=table([col('outlet','Outlet'),col('service','Service','currency'),col('retail','Retail','currency'),col('total','Total','currency'),col('target','Target demo','currency'),col('achievement','Pencapaian demo','percent')],outletSeries(r,rr=>rr).map(o=>{const amount=sum(o.value,x=>v(x,'amount')),target=sum(finance.filter(x=>x.outlet===o.id),x=>v(x,'revenueTarget'));return {outlet:o.label,service:sum(o.value.filter(x=>x.values.category==='Service'),x=>v(x,'amount')),retail:sum(o.value.filter(x=>x.values.category==='Retail'),x=>v(x,'amount')),total:amount,target:target||null,achievement:pct(amount,target)};}));
      /* NP-HAWK-OP-DASHBOARD-014: Data Pendukung = DAILY REVENUE PERFORMANCE (1 tanggal = 1 baris). Ringkasan per outlet lama tetap
         dihitung untuk outletCards (tidak berubah). */
      m.outletCards=outletTable.rows.map(row=>({outlet:row.outlet,label:row.outlet,actual:row.total,target:row.target,unit:'currency',achievement:row.achievement}));
      m.table=A.dailyRevenueTable(r,outletSeries(r,()=>0).map(o=>o.id));
    }else if(id==='pnl'){
      const rev=total('revenue'),expense=total('expense'),profit=rev-expense,target=total('profitTarget');
      m.cards=[card('revenue','Total revenue',r.length?rev:null,'currency','higher'),card('expense','Total expense',r.length?expense:null,'currency','range','Biaya lebih rendah tidak selalu lebih baik; bandingkan budget dan mutu layanan.'),card('profit','Net profit',r.length?profit:null,'currency','higher'),card('variance','Variance to target',r.length?profit-target:null,'currency','higher','Selisih laba aktual demo terhadap target laba demo.')];
      const os=outletSeries(r,rr=>sum(rr,x=>v(x,'revenue')-v(x,'expense')));
      m.charts=[chart('profit-contribution','Profit contribution','donut','currency',os.map(x=>x.label),[{name:'Net profit',values:os.map(x=>Math.max(0,x.value))}],{note:'Laba negatif tidak direpresentasikan sebagai luas donut; lihat tabel.'}),chart('profit-outlet','Profit by outlet','bar','currency',os.map(x=>x.label),['revenue','expense','profit'].map(k=>({name:{revenue:'Revenue',expense:'Expense',profit:'Net profit'}[k],values:outletSeries(r,rr=>sum(rr,x=>k==='profit'?v(x,'revenue')-v(x,'expense'):v(x,k))).map(x=>x.value)})),{metricKey:'profit',direction:'higher',dataLabels:true}),(()=>{const y=A.profitYtd();return chart('profit-trend','Net Profit Trend – YTD','line','currency',y.months.map(m=>m.short),y.outlets.map(o=>({name:o.label,color:o.color,values:o.values})),{width:'full',direction:'higher',value:y.total,label:'Total Net Profit YTD',valueBasis:'Total Net Profit YTD ('+y.rangeLabel+')',ytd:y,insight:{focus:ytdInsight(y)}});})(),makeOutletChart('expense-outlet','Expense by outlet','donut','currency',r,rr=>sum(rr,x=>v(x,'expense'))),(()=>{const mg=A.profitMargin(r.length?rev:null,r.length?expense:null,r.length?profit:null);mg.outlets=outletSeries(r,rr=>rr).map(o=>{const a=sum(o.value,x=>v(x,'revenue')),b=sum(o.value,x=>v(x,'expense'));return {id:o.id,label:o.label,...A.profitMargin(o.value.length?a:null,o.value.length?b:null,o.value.length?a-b:null)};});return chart('profit-margin','Net Profit Margin & Achievement','donut','currency',['Expense','Net Profit'],[{name:'Komposisi revenue',values:[mg.expense,mg.netProfit]}],{variant:'margin',margin:mg,colors:['#dfa24d','#065b2b'],direction:'higher',label:'Net Profit Margin',valueBasis:'Net Profit Margin aktual vs target 35%',insight:{focus:A.marginText?A.marginText(mg):'',cause:'Margin dipengaruhi perbandingan Expense terhadap Revenue: kenaikan biaya, penurunan revenue, atau campuran layanan antar outlet. Margin gabungan dibobot oleh revenue tiap outlet.',action:'Bandingkan margin per outlet di Detail, lalu telusuri pos biaya terbesar di tabel PNL summary dan Diagram 04. Target 35% tetap; tidak ada estimasi untuk data yang belum tersedia.'}});})()];/* NP-HAWK-OP-DASHBOARD-010: Diagram 05 */
      /* NP-HAWK-OP-DASHBOARD-012 (D1–D8, Aji 15 Des 2026): PNL Summary Table 21 kolom. Revenue = Σ revenue ledger Finance (sumber existing).
         17 kategori dibaca per field; Total Expenses = field expense Finance; Net Profit = field netProfit Finance (tanpa rumus cadangan).
         Nilai tidak tersedia = null (N/A), bukan 0. People usage tidak lagi di tabel/CSV ini (data & fungsi lain tetap). */
      const pnlCols=[col('outlet','Outlet'),col('revenue','Revenue','currency'),...A.PNL_COLUMNS.map(([k,l])=>col(k,l,'currency')),{...col('expense','Total Expenses','currency'),sub:'Sumber: Finance',finance:true},{...col('netProfit','Net Profit','currency'),sub:'Sumber: Finance',finance:true}];
      const pnlSum=(rr,k)=>{if(!rr.length)return null;let t=0;for(const x of rr){const raw=x.values?.[k];if(raw===undefined||raw===null||raw===''||!Number.isFinite(Number(raw)))return null;t+=Number(raw);}return t;};
      const pnlRows=outletSeries(r,rr=>rr).map(o=>{const row={outlet:o.label};pnlCols.slice(1).forEach(c=>{row[c.key]=pnlSum(o.value,c.key);});return row;});
      const pnlTotal={outlet:'GRAND TOTAL'},pnlIncomplete=[];pnlCols.slice(1).forEach(c=>{const vals=pnlRows.map(x=>x[c.key]);if(!vals.length||vals.some(x=>x===null)){pnlTotal[c.key]=null;if(vals.length)pnlIncomplete.push(c.key);}else pnlTotal[c.key]=vals.reduce((a,b)=>a+b,0);});
      m.table={...table(pnlCols,pnlRows),variant:'pnl-wide',frozen:2,naText:'N/A',totalRow:pnlTotal,totalIncomplete:pnlIncomplete,note:'Rincian pengeluaran menampilkan kategori biaya dalam lingkup kontrol operasional. Total Expenses dan Net Profit bersumber dari data resmi Finance.'};
    }else if(id==='capacity'){
      const revenue=A.records('revenue').filter(x=>x.values.category==='Service'),days=new Set(r.map(x=>x.date)).size;
      m.cards=[card('room-revenue','Room revenue',r.length?sum(revenue,x=>v(x,'amount')):null,'currency','higher'),card('daily-utility','Avg utility/day',days?total('therapistMinutes')/60/days:null,'hours','range','Total jam layanan per hari dengan data; bukan persentase okupansi.'),card('person-utility','Avg utility/person',total('therapistCount')?total('therapistMinutes')/60/total('therapistCount'):null,'hours','range','Jam layanan per therapist-shift.'),card('absence','Absensi karyawan',r.length?total('absenceCount'):null,'number','lower','Kejadian tidak hadir demo; definisi izin/sakit/cuti menunggu kontrak HRD.')];
      const categories=grouped(revenue,x=>x.values.roomType,rr=>sum(rr,x=>v(x,'amount')));
      m.charts=[chart('room-category','Room revenue by category','bar','currency',categories.keys,[{name:'Revenue',values:categories.values}],{orientation:'horizontal'}),makeOutletChart('utility-composition','Utility composition','donut','hours',r,rr=>sum(rr,x=>v(x,'therapistMinutes'))/60),makeOutletChart('absence-composition','Absensi composition','donut','number',r,rr=>sum(rr,x=>v(x,'absenceCount'))),makeOutletChart('room-outlet','Room revenue by outlet','bar','currency',revenue,rr=>sum(rr,x=>v(x,'amount')),{direction:'higher'})];
      /* NP-HAWK-OP-DASHBOARD-015: CAPACITY & PRODUCTIVITY SUMMARY = 1 tanggal + 1 outlet = 1 baris (8 kolom). Jam layanan & Absensi
         hanya dihapus dari tabel ini; data & kartu/diagram lain tetap. */
      m.table=A.capacityDailyTable(r,revenue,outletSeries(r,()=>0).map(o=>o.id));
    }else if(id==='waste'){
      const waste=r.filter(x=>x.values.kind==='Waste'),stock=r.filter(x=>x.values.kind==='Stock opname'),value=rr=>sum(rr,x=>v(x,'quantity')*v(x,'unitCost')),accuracy=pct(stock.filter(x=>v(x,'systemQty')===v(x,'countedQty')).length,stock.length);
      m.cards=[card('total-waste','Total waste',r.length?value(waste):null,'currency','lower'),card('bhp','Waste BHP',r.length?value(waste.filter(x=>x.values.category==='BHP')):null,'currency','lower'),card('retail','Waste retail',r.length?value(waste.filter(x=>x.values.category==='Retail')):null,'currency','lower'),card('accuracy','Stock accuracy',accuracy,'percent','higher','Proporsi baris stock opname yang tepat. Rumus resmi harus disepakati Inventory.')];
      const months=[...new Set(waste.map(x=>x.date.slice(0,7)))].sort(),byMonth=months.length>1;
      const dates=[...new Set(waste.map(x=>byMonth?x.date.slice(0,7):x.date))].sort();
      m.charts=[chart('waste-trend','Waste trend','bar','currency',dates,['BHP','Retail'].map(cat=>({name:'Waste '+cat,values:dates.map(date=>value(waste.filter(x=>(byMonth?x.date.slice(0,7):x.date)===date&&x.values.category===cat)))})),{direction:'lower',metricKey:'total-waste'}),chart('waste-ytd','Waste percentage · selected months','donut','currency',months,[{name:'Waste',values:months.map(month=>value(waste.filter(x=>x.date.startsWith(month))))}],{note:'Distribusi nilai waste per bulan pada periode terpilih; YTD jika filter dimulai 1 Januari.'}),makeOutletChart('accuracy-outlet','Stock accuracy by outlet','bar','percent',stock,rr=>pct(rr.filter(x=>v(x,'systemQty')===v(x,'countedQty')).length,rr.length),{direction:'higher',metricKey:'accuracy'}),wasteContribution(waste,value)];
      m.table=table([col('date','Tanggal'),col('outlet','Outlet'),col('kind','Jenis'),col('item','Item'),col('waste','Nilai waste','currency'),col('system','Qty sistem','number'),col('physical','Qty fisik','number'),col('reference','Source ID')],r.map(x=>({date:x.date,outlet:short(x.outlet),kind:x.values.kind,item:x.values.item,waste:x.values.kind==='Waste'?v(x,'quantity')*v(x,'unitCost'):null,system:x.values.kind==='Stock opname'?v(x,'systemQty'):null,physical:x.values.kind==='Stock opname'?v(x,'countedQty'):null,reference:x.id})));
      const sales=A.records('revenue');
      /* NP-016: dua tabel pendukung per outlet + bulan (lihat A.wasteTrackingTable / A.accuracyTable). Scorecard & diagram di atas tidak diubah. */
      const outletsInScope=outletSeries(r,()=>0).map(o=>o.id);
      m.tables=[A.wasteTrackingTable(r,sales,outletsInScope),A.accuracyTable(r,outletsInScope)];
      /* NP-017: Diagram 05 & 06 setelah Diagram 04; Diagram 01–04 tidak diubah. */
      const accMode=A.TREND_ACC_MODES.some(x=>x.key===H.ui.wasteTrendAcc)?H.ui.wasteTrendAcc:'overall',wasteMode=A.TREND_WASTE_MODES.some(x=>x.key===H.ui.wasteTrendWaste)?H.ui.wasteTrendWaste:'pct';
      m.charts.push(A.trendChart('accuracy-trend','STOCK ACCURACY TREND YTD',A.accuracyTrend(r,outletsInScope,accMode)),A.trendChart('waste-outlet-trend','WASTE TREND YTD BY OUTLET',A.wasteTrend(r,sales,outletsInScope,wasteMode)));
    }else if(id==='reviews'||id==='satisfaction'){
      const online=r.filter(x=>x.values.channel==='Online'),offline=r.filter(x=>x.values.channel==='Offline'),happy=r.filter(x=>x.values.satisfaction==='Puas'),unhappy=r.filter(x=>x.values.satisfaction==='Tidak puas');
      if(id==='reviews'){
        /* NP-HAWK-OP-CUSTOMER-REVIEW-001 (PIC Okta, disetujui Aji 29 Nov 2026): 10 scorecard, Online di baris 1 dan Offline di baris 2.
           Klasifikasi dari rating 1–5 (4–5 puas, 1–3 tidak puas); rating kosong/tidak valid tidak diklasifikasikan. Target tidak puas maks. 2%. */
        const groupCards=(prefix,title,rows,unitLabel)=>{
          const s=A.reviewStats(rows),none=!r.length,na=v=>none?null:v;
          const of=(n)=>s.valid?`${n} dari ${s.valid} ${unitLabel}`:'Tidak ada rating valid';
          const extra=(o)=>Object.assign(o,{group:prefix});
          return [
            extra(card(prefix,title,none?null:s.total,'number','higher','Total '+prefix+' review')),
            extra(Object.assign(card(prefix+'-rating','Satisfaction Rate',na(s.rate),'rating','higher','Maximum: 5'),{display:A.reviewFormat(na(s.rate),'rating')})),
            extra(Object.assign(card(prefix+'-satisfied','Satisfied Feedback',na(s.satisfiedPct),'percent','higher',of(s.satisfied)),{display:A.reviewFormat(na(s.satisfiedPct),'percent'),tone:'good'})),
            extra(Object.assign(card(prefix+'-dissatisfied','Dissatisfied Feedback',na(s.dissatisfiedPct),'percent','lower',of(s.dissatisfied)),{display:A.reviewFormat(na(s.dissatisfiedPct),'percent')})),
            extra(Object.assign(card(prefix+'-target','Dissatisfied Target',A.REVIEW_DISSATISFIED_MAX,'percent','lower',''),{display:A.reviewFormat(A.REVIEW_DISSATISFIED_MAX,'percent',0),target:A.REVIEW_DISSATISFIED_MAX,achieved:none?null:s.achieved,note:none||s.achieved===null?'N/A':s.achieved?'Achieved':'Not Achieved'}))
          ];
        };
        m.cards=[...groupCards('online','Online Review',online,'review'),...groupCards('offline','Offline Review',offline,'feedback')];
        m.cardGroups=[{id:'online',title:'Online Review Performance'},{id:'offline',title:'Offline Review Performance'}];
        const trend=grouped(r,x=>x.date,rr=>rr.length),sources=grouped(online,x=>x.values.platform,rr=>rr.length);
        m.charts=[chart('feedback-trend','Feedback received trend','line','number',trend.keys,[{name:'Feedback',values:trend.values}],{width:'full'}),makeOutletChart('online-outlet','Percentage feedback online','donut','number',online,rr=>rr.length),chart('rating-distribution','Rating (all reviews)','bar','number',['5 star','4 star','3 star','2 star','1 star'],[{name:'Reviews',values:[5,4,3,2,1].map(star=>r.filter(x=>v(x,'rating')===star).length)}]),makeOutletChart('offline-outlet','Percentage feedback offline','donut','number',offline,rr=>rr.length),chart('review-source','Source of review','donut','number',sources.keys,[{name:'Reviews',values:sources.values}])];
      }else{
        m.cards=[card('satisfaction','Customer satisfaction',pct(happy.length,r.length),'percent','higher'),card('complaint','Percentage complaint',pct(unhappy.length,r.length),'percent','lower','Demo: feedback Tidak puas / seluruh feedback. Berbeda dengan rate kasus komplain; '+unhappy.length+' feedback tidak puas.'),card('rating','Satisfaction rate',avg(r,x=>v(x,'rating')),'rating','higher','Demo: rata-rata bintang dari feedback; skala 1–5.'),card('complaint-rate','Complaint rate',null,'number','lower','Blok sumber dipertahankan. Rumus dan satuan field Complaint rate pada Looker belum terverifikasi; tidak disamakan dengan hitungan kasus atau selisih bintang.')];
        const os=outletSeries(r,rr=>rr);
        m.charts=[chart('stars-outlet','Star achievement by outlet','bar','number',os.map(x=>x.label),[5,4,3,2,1].map(star=>({name:star+' star',values:os.map(o=>o.value.filter(x=>v(x,'rating')===star).length)})),{width:'full'}),chart('satisfy-complain','Satisfy vs dissatisfied feedback','bar','percent',os.map(x=>x.label),['Puas','Tidak puas'].map(s=>({name:s,values:os.map(o=>pct(o.value.filter(x=>x.values.satisfaction===s).length,o.value.length))})),{direction:'higher',metricKey:'satisfaction'}),makeOutletChart('satisfaction-contribution','Outlet contribution','donut','number',r,rr=>rr.length)];
      }
      m.table=table([col('date','Tanggal'),col('outlet','Outlet'),col('channel','Channel'),col('source','Sumber'),col('rating','Rating','rating'),col('satisfaction','Hasil'),col('reference','Source ID')],r.map(x=>({date:x.date,outlet:short(x.outlet),channel:x.values.channel,source:x.values.platform,rating:v(x,'rating'),satisfaction:x.values.satisfaction,reference:x.id})));
    }else if(id==='retention'){
      const ids=[...new Set(r.map(x=>x.values.customerRef))],repeats=new Set(r.filter(x=>x.values.segment==='Repeat').map(x=>x.values.customerRef)),totalCustomers=ids.length;
      m.cards=[card('total','Total customer',r.length?totalCustomers:null),card('new','New customer',r.length?ids.filter(x=>!repeats.has(x)).length:null),card('repeat','Repeat customer',r.length?repeats.size:null,'number','higher'),card('rate','Customer repeat rate',pct(repeats.size,totalCustomers),'percent','higher','Repeat customer / unique customer. Tidak sama dengan rebooking conversion.')];
      m.charts=[makeOutletChart('customer-outlet','Customer count by outlet','bar','number',r,rr=>new Set(rr.map(x=>x.values.customerRef)).size),makeOutletChart('repeat-contribution','Contribution repeat customer','donut','number',r,rr=>new Set(rr.filter(x=>x.values.segment==='Repeat').map(x=>x.values.customerRef)).size)];
      m.table=table([col('outlet','Outlet'),col('month','Periode'),col('guests','Guest count','number'),col('new','New guest','number'),col('repeat','Repeater','number'),col('rate','Repeat rate','percent')],outletSeries(r,rr=>rr).map(o=>{const ids=new Set(o.value.map(x=>x.values.customerRef)),repeat=new Set(o.value.filter(x=>x.values.segment==='Repeat').map(x=>x.values.customerRef));return {outlet:o.label,month:(H.ui.analyticsFrom||'2026-10-01').slice(0,7),guests:ids.size,new:ids.size-repeat.size,repeat:repeat.size,rate:pct(repeat.size,ids.size)};}));
    }else if(id==='complaints'){
      const resolved=r.filter(x=>x.values.state==='Resolved'&&mins(x.values.openedAt,x.values.resolvedAt)!==null),fast=resolved.filter(x=>mins(x.values.openedAt,x.values.resolvedAt)<=1440),late=resolved.filter(x=>mins(x.values.openedAt,x.values.resolvedAt)>1440);
      m.cards=[card('total','Total complaints',r.length?r.length:null,'number','lower'),card('within','Resolved ≤24 hours',r.length?fast.length:null,'number','higher','Batas demo menggunakan ≤24; sumber menulis <24. Kontrak batas perlu konfirmasi.'),card('over','Resolved >24 hours',r.length?late.length:null,'number','lower'),/* NP-COMPLAIN-002 (D2): menggantikan kartu Avg resolved time */A.complaintTarget.card(r)];
      const os=outletSeries(r,rr=>rr),src=A.complaintSourceSplit(r);
      m.charts=[chart('handling-outlet','Complaint handling by outlet','stacked','number',os.map(x=>x.label),[{name:'Resolved ≤24 h',values:os.map(o=>o.value.filter(x=>fast.includes(x)).length)},{name:'Resolved >24 h',values:os.map(o=>o.value.filter(x=>late.includes(x)).length)},{name:'Open / in progress',values:os.map(o=>o.value.filter(x=>!resolved.includes(x)).length)}],{orientation:'horizontal'}),makeOutletChart('complaint-contribution','Complaint contribution','donut','number',r,rr=>rr.length),chart('complaint-source','Complaint by source','donut','number',src.categories,[{name:'Cases',values:src.values}],{colors:src.categories.map(c=>({Online:'#075322',Offline:'#e4a250'})[c]||'#9b9a92'),pctDigits:1,breakdown:src.breakdown,sourceWarning:src.unclassified?src.unclassified+' kasus dengan sumber kosong/tidak dikenal ditampilkan sebagai "'+A.COMPLAINT_UNCLASSIFIED+'" dan tidak dipetakan otomatis. Laporkan ke PIC.':'',insight:{focus:'Distribusi kasus komplain berdasarkan sumber Online dan Offline. Besarnya kontribusi tidak otomatis menentukan baik atau buruknya performa.'}})];
      m.table=table([col('case','Case ID'),col('outlet','Outlet'),col('platform','Sumber'),col('state','Status'),col('hours','Waktu resolusi','hours'),col('result','SLA demo')],r.map(x=>{const h=mins(x.values.openedAt,x.values.resolvedAt);return {case:x.values.caseRef,outlet:short(x.outlet),platform:x.values.platform,state:x.values.state,hours:h===null?null:h/60,result:x.values.state!=='Resolved'?'Belum selesai':h<=1440?'≤24 jam':'>24 jam'};}));
    }else if(id==='tripadvisor'){
      const latest=latestByOutlet(r);m.cards=[card('rank','Avg Tripadvisor rank',avg(latest,x=>v(x,'rank')),'number','lower','Peringkat lebih kecil lebih baik; snapshot terakhir tiap outlet dalam periode.'),card('rating','Average rating',avg(latest,x=>v(x,'rating')),'rating','higher','Rerata rating outlet pada snapshot terakhir; bukan rerata semua review individual.')];
      m.charts=[makeOutletChart('review-contribution','Review count contribution','donut','number',latest,rr=>sum(rr,x=>v(x,'reviewCount'))),chart('rank-outlet','Tripadvisor rank by outlet','bar','number',latest.map(x=>short(x.outlet)),[{name:'Rank (lower is better)',values:latest.map(x=>v(x,'rank'))}],{orientation:'horizontal',width:'full',direction:'lower',metricKey:'rank'}),chart('rating-outlet','Tripadvisor rating by outlet','bar','rating',latest.map(x=>short(x.outlet)),[{name:'Rating',values:latest.map(x=>v(x,'rating'))}],{direction:'higher',metricKey:'rating'})];
      m.table=table([col('outlet','Outlet'),col('date','Snapshot'),col('rank','Peringkat','number'),col('rating','Star rate','rating'),col('reviews','Jumlah review','number')],latest.map(x=>({outlet:short(x.outlet),date:x.date,rank:v(x,'rank'),rating:v(x,'rating'),reviews:v(x,'reviewCount')})));
    }else if(id==='maintenance'){
      const responded=r.filter(x=>mins(x.values.openedAt,x.values.respondedAt)!==null),states=grouped(r,x=>x.values.state,rr=>rr.length),categories=grouped(r,x=>x.values.category,rr=>rr.length),months=[...new Set(r.map(x=>x.date.slice(0,7)))].sort();
      m.cards=[card('total','Total maintenance',r.length?r.length:null),card('response','Response time',avg(responded,x=>mins(x.values.openedAt,x.values.respondedAt)/60),'hours','lower','Waktu laporan ke respons pertama. Bukan waktu penyelesaian.'),card('open','Open / reschedule',r.length?r.filter(x=>x.values.state!=='Done').length:null,'number','lower'),card('completed','Completion rate',pct(r.filter(x=>x.values.state==='Done').length,r.length),'percent','higher')];
      m.charts=[chart('maintenance-status','Report status contribution','donut','number',states.keys,[{name:'Tickets',values:states.values}]),makeOutletChart('maintenance-outlet','Report contribution by outlet','donut','number',r,rr=>rr.length),chart('maintenance-category','Maintenance issue by category and month','bar','number',months,categories.keys.map(category=>({name:category,values:months.map(month=>r.filter(x=>x.date.startsWith(month)&&x.values.category===category).length)})),{width:'full'})];
      m.table=table([col('ticket','Ticket ID'),col('outlet','Outlet'),col('category','Kategori'),col('state','Status'),col('response','Response time','hours')],r.map(x=>({ticket:x.values.ticketRef,outlet:short(x.outlet),category:x.values.category,state:x.values.state,response:mins(x.values.openedAt,x.values.respondedAt)===null?null:mins(x.values.openedAt,x.values.respondedAt)/60})));
    }else if(id==='grading'){
      const weighted=total('weight')?sum(r,x=>v(x,'progress')*v(x,'weight'))/total('weight'):null,phases=grouped(r,x=>x.values.phase,rr=>sum(rr,x=>v(x,'progress')*v(x,'weight'))/sum(rr,x=>v(x,'weight')));
      m.cards=[card('progress','Progress program',weighted,'percent','higher','Rerata progress berbobot dari tahapan terverifikasi.'),card('done','Tahapan selesai',r.length?r.filter(x=>v(x,'progress')===100).length:null),card('ongoing','Tahapan berjalan',r.length?r.filter(x=>v(x,'progress')<100).length:null)];
      m.charts=[chart('grading-status','Status program','donut','number',['Selesai','Proses'],[{name:'Tahapan',values:[r.filter(x=>v(x,'progress')===100).length,r.filter(x=>v(x,'progress')<100).length]}]),chart('grading-phase','Progress per tahapan','bar','percent',phases.keys,[{name:'Progress',values:phases.values}],{orientation:'horizontal',direction:'higher',metricKey:'progress'})];
      m.table=table([col('milestone','Tahapan kerja'),col('outlet','Outlet'),col('grade','Grade fokus'),col('pic','PIC'),col('weight','Bobot relatif','number'),col('progress','Progress','percent'),col('phase','Tahap')],r.map(x=>({milestone:x.values.milestone,outlet:short(x.outlet),grade:x.values.grade,pic:x.values.pic,weight:v(x,'weight'),progress:v(x,'progress'),phase:x.values.phase})));
    }else if(id==='competency'){
      const latest=[...new Map(r.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(x=>[x.values.employeeRef+'|'+x.values.instrument,x])).values()];
      const score=rr=>pct(sum(rr,x=>v(x,'achieved')),sum(rr,x=>v(x,'possible')));
      m.cards=[card('employees','Total karyawan dinilai',latest.length?new Set(latest.map(x=>x.values.employeeRef)).size:null),card('capability','Indeks kapabilitas',score(latest),'percent','higher'),...['therapist','reception','attendant'].map(dept=>card('score-'+dept,'Score '+{therapist:'therapist',reception:'front office',attendant:'attendant'}[dept],score(latest.filter(x=>x.values.department===dept)),'percent','higher'))];
      m.charts=[makeOutletChart('competency-outlet','Indeks kapabilitas by outlet','bar','percent',latest,score,{direction:'higher',metricKey:'capability'}),chart('competency-team','Competency by department','bar','percent',['Therapist','Front Office','Attendant'],[{name:'Score',values:['therapist','reception','attendant'].map(dept=>score(latest.filter(x=>x.values.department===dept)))}],{direction:'higher',metricKey:'capability'})];
      m.table=table([col('employee','Employee ID demo'),col('outlet','Outlet'),col('dept','Departemen'),col('instrument','Instrumen'),col('score','Score','percent')],latest.map(x=>({employee:x.values.employeeRef,outlet:short(x.outlet),dept:x.values.department,instrument:x.values.instrument,score:pct(v(x,'achieved'),v(x,'possible'))})));
    }else if(id==='grooming'){
      const checked=r.filter(x=>x.values.checkStatus!=='Belum diperiksa'),passed=r.filter(x=>x.values.checkStatus==='Sesuai');
      m.cards=A.shiftCards(H.outlets.filter(o=>H.scope([{outlet:o.id}]).length).map(o=>o.id),{from:H.ui.analyticsFrom||'2026-10-01',to:H.ui.analyticsTo||'2026-10-31'});/* NP-022: 4 kartu grooming lama (Grooming check, Not executed, Grooming compliance, Check coverage) disembunyikan; record grooming tidak dihapus */
      const dates=[...new Set(r.map(x=>x.date))].sort(),os=outletSeries(r,rr=>rr);
      m.charts=[A.shiftTrendChart(H.outlets.filter(o=>H.scope([{outlet:o.id}]).length).map(o=>o.id),{from:H.ui.analyticsFrom||'2026-10-01',to:H.ui.analyticsTo||'2026-10-31'}),/* NP-021: Diagram 01 lama (Daily grooming compliance trend) diganti; record grooming tidak dihapus */A.shiftOutletChart(H.outlets.filter(o=>H.scope([{outlet:o.id}]).length).map(o=>o.id),{from:H.ui.analyticsFrom||'2026-10-01',to:H.ui.analyticsTo||'2026-10-31'}),/* NP-020: Diagram 02 lama (Grooming compliance by outlet) diganti; record grooming tidak dihapus */A.shiftRateChart(H.outlets.filter(o=>H.scope([{outlet:o.id}]).length).map(o=>o.id),{from:H.ui.analyticsFrom||'2026-10-01',to:H.ui.analyticsTo||'2026-10-31'})];/* NP-019: Diagram 03 lama (Compliant checks contribution by outlet) diganti; record grooming tidak dihapus */
      /* NP-HAWK-OP-DASHBOARD-018: Grooming compliance register diganti SHIFT CHECKLIST EXECUTION SUMMARY (sumber checklist terpisah, bukan grooming). */
      m.table=A.shiftChecklistTable(H.outlets.filter(o=>H.scope([{outlet:o.id}]).length).map(o=>o.id),{from:H.ui.analyticsFrom||'2026-10-01',to:H.ui.analyticsTo||'2026-10-31'});
    }else if(id==='process'){
      const latest=[...new Map(r.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(x=>[x.values.documentRef,x])).values()],approved=latest.filter(x=>x.values.state==='Approved');
      /* NP-HAWK-OP-DASHBOARD-006: Total document tetap dihitung (latest) untuk Approved rate, Processed, diagram & tabel;
         kartunya diganti Total Bisnis Proses + Total Tata Kelola (SIMULASI, sumber belum terhubung). */
      const pFrom=H.ui.analyticsFrom||'2026-10-01',pTo=H.ui.analyticsTo||'2026-10-31';
      const bp=A.processApprovals(A.records('process',true,{from:'0000-01-01',to:pTo}),pFrom,pTo);
      m.cards=[card('bp-total','Total Bisnis Proses',bp.count,'number','neutral','Jumlah bisnis proses Approved dalam periode terpilih.'),
        /* NP-HAWK-OP-BISNIS-PROSES-002 (D1): kartu Total Tata Kelola disembunyikan dari dashboard ini; A.GOVERNANCE_SIMULATION & A.governanceApprovedCount tetap ada. */
        {...card('approved','Approved rate',pct(approved.length,latest.length),'percent','higher',approved.length+' dokumen approved dari '+latest.length+' dokumen terverifikasi.'),iconWarm:true},{...card('processed','Processed',latest.length?latest.length-approved.length:null,'number','lower'),iconWarm:false}];
      const docs=grouped(latest,x=>x.values.title,rr=>rr.length),own=A.processOwnerContributions(latest);
      m.charts=[chart('document-contribution','Document contribution','donut','number',docs.keys,[{name:'Dokumen',values:docs.values}]),chart('process-role','Business Process Completion by Process Owner','bar','number',own.categories,[{name:'Approved',values:own.approved},{name:'Processed',values:own.processed}],{keepCategories:true,info:'Jumlah bisnis proses pada masing-masing Pemilik Proses. Satu dokumen dapat memberikan kontribusi kepada beberapa bagian.',sourceLabel:'Sumber: Input Data Tim',contribution:own,insight:{focus:'Setiap dokumen terverifikasi dihitung sekali untuk setiap Pemilik Proses yang dicantumkan; total kontribusi ('+own.total+') dapat lebih besar dari jumlah dokumen unik ('+own.documents+').'+(own.unassigned?' '+own.unassigned+' dokumen belum memiliki Pemilik Proses sehingga belum masuk diagram ini.':''),cause:'Jumlah dokumen per bagian menunjukkan cakupan bisnis proses, bukan kinerja. Bagian dengan dokumen terbanyak tidak otomatis memiliki kinerja terbaik; periksa dokumen yang masih Processed dan versi yang belum disahkan.',action:'Gunakan Detail untuk melihat Approved dan Processed per Pemilik Proses, lalu lengkapi Pemilik Proses pada dokumen yang belum terklasifikasi melalui Input Data Tim.'}})];
      /* NP-HAWK-OP-DASHBOARD-013: LIST OF BUSINESS PROCESS & GOVERNANCE — 6 kolom data, 1 dokumen (documentRef) = 1 baris.
         Kolom lama (Document ID, Outlet, Tahun, Versi, Pemilik) disembunyikan dari tabel tetapi tetap ada di baris & modal Detail. */
      const hist=A.records('process',true,{from:'0000-01-01',to:pTo});
      m.table={...table(A.PROCESS_DOC_COLUMNS,latest.map(x=>A.processDocRow(x,hist))),variant:'doclist',title:'LIST OF BUSINESS PROCESS & GOVERNANCE',countLabel:'dokumen',searchKeys:['document'],detailColumns:A.PROCESS_DOC_DETAIL};
      /* NP-HAWK-OP-BISNIS-PROSES-003: dokumen yang sama (latest, terverifikasi, filter & lingkup terapan) untuk Export; non-enumerable agar model/baseline tidak berubah. */
      Object.defineProperty(m,'exportDocs',{value:latest,enumerable:false});
    }
    if(!r.length){m.cards=m.cards.map(c=>c.shiftExec?c:({...c,value:null}));/* NP-022: scorecard shift bersumber checklist, bukan record grooming */m.charts=m.charts.map(c=>c.ytd||c.keepCategories?c:({...c,categories:[],series:c.series.map(s=>({...s,values:[]}))}));/* NP-009: Diagram 03 YTD memakai periode lokalnya sendiri */if(!m.table.sourceIndependent)m.table.rows=[];/* NP-018: tabel checklist shift bersumber terpisah dari record grooming */if(m.tables)m.tables.forEach(t=>t.rows=[]);if(m.outletCards)m.outletCards=[];}
    return m;
  };
  A.ensure();
})();
