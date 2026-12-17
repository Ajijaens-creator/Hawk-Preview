/* HAWK Commercial · My Workspace & Work Management = Master UI V1.9 (W1b Layout First).
   Checks: headers + actions, 4 summary cards, 5+5 tabs (order, default), My Tasks / My Requests columns, monthly
   calendar (Mon–Sun, prev/next/Today, deadlines, unscheduled note), review queue (member vs manager text),
   My Performance (completion ≠ KPI, KPI N/A, View Reports), toolbar filters + Reset, 6-lane Kanban (count,
   cards, flags, empty lane, + New Task in Backlog, internal scroll), shared Work Details drawer (5 tabs, close
   by ×/Esc/backdrop, mutations disabled, no state change), New Task/New Request (fields, validation, nothing
   created), one shared record set for both pages, mobile 390 (no page overflow, board/calendar scroll inside). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
(async () => {
  const b = await chromium.launch(); const errors = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cartocdn/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + 'portal.html'); await p.evaluate(() => localStorage.clear());
  const go = async (h) => { await p.goto(BASE + 'portal.html#' + h); await p.waitForTimeout(300); };
  const texts = (sel) => p.locator(sel).allInnerTexts().then(a => a.map(s => s.trim()));
  const snapshot = () => p.evaluate(() => localStorage.getItem('hawk-integrated-demo-v1'));

  /* ---- My Workspace ---- */
  await go('com-my-workspace');
  const before = await snapshot();
  ok('My Workspace: judul + deskripsi memakai role aktif (bukan persona HTML)', (await p.locator('.page-head h1').innerText()) === 'My Workspace' && (await p.locator('.page-head p').innerText()) === 'Your work, requests and priorities · Commercial Manager');
  ok('My Workspace: aksi + New Request dan + New Task', (await texts('.page-head .actions a')).join('|') === '+ New Request|+ New Task');
  ok('My Workspace: 4 summary card V1.9', (await texts('.cvw-stats .cvw-stat-label')).join('|') === 'Open Work|Due Today|Awaiting Review|Overdue');
  ok('My Workspace: 5 tab urut, default My Tasks', (await texts('.cvw-tabs a')).join('|') === 'My Tasks|My Requests|My Calendar|My Approvals|My Performance' && (await texts('.cvw-tabs a.on')).join() === 'My Tasks');
  ok('Sidebar: My Workspace aktif, 14 menu tetap', (await p.locator('#nav a.cur').innerText()).trim() === 'My Workspace' && (await p.locator('#nav .nav-items a').count()) === 14);
  ok('My Tasks: kolom Work Item/Team/Assignee/Due Date/Priority/Status', (await texts('.cvw-body th')).join('|') === 'Work Item|Team|Assignee|Due Date|Priority|Status');
  ok('My Tasks: hanya pekerjaan milik role aktif', (await texts('.cvw-body tbody td:nth-child(3)')).every(s => s === 'Commercial Manager') && (await p.locator('.cvw-body tbody tr').count()) >= 2);
  ok('My Tasks: tautan ke tampilan tugas Content Creator existing', (await p.locator('.cvw-existing').getAttribute('href')) === '#studio?view=tasks');
  await go('com-my-workspace?cvtab=requests');
  ok('My Requests: kolom Request/Requested by/Assigned to/Request Status/Work Status', (await texts('.cvw-body th')).join('|') === 'Request|Requested by|Assigned to|Request Status|Work Status');
  ok('My Requests: request milik role aktif (record kerja yang sama)', (await texts('.cvw-body tbody td:nth-child(2)')).every(s => s === 'Commercial Manager') && (await p.locator('.cvw-body tbody tr').count()) >= 1);
  await go('com-my-workspace?cvtab=calendar');
  ok('My Calendar: bulan acuan demo August 2026, grid Mon–Sun', (await p.locator('.cvw-calbar b').innerText()) === 'August 2026' && (await texts('.cvw-dayhead')).join() === 'Mon,Tue,Wed,Thu,Fri,Sat,Sun');
  ok('My Calendar: hari ini (demo) ditandai + deadline tampil', (await p.locator('.cvw-today').count()) === 1 && (await p.locator('.cvw-today .cvw-caltask').count()) >= 1);
  ok('My Calendar: info unscheduled work', /unscheduled work item/.test(await p.locator('.cvw-calnote').innerText()));
  await p.locator('.cvw-calbar a[aria-label="Next Month"]').click(); await p.waitForTimeout(250);
  ok('Kalender: navigasi bulan berikutnya', (await p.locator('.cvw-calbar b').innerText()) === 'September 2026');
  await p.locator('.cvw-calbar a', { hasText: 'Today' }).click(); await p.waitForTimeout(250);
  ok('Kalender: Today kembali ke bulan acuan', (await p.locator('.cvw-calbar b').innerText()) === 'August 2026');
  await p.locator('.cvw-calbar a[aria-label="Previous Month"]').click(); await p.waitForTimeout(250);
  ok('Kalender: navigasi bulan sebelumnya', (await p.locator('.cvw-calbar b').innerText()) === 'July 2026');
  await go('com-my-workspace?cvtab=approvals');
  ok('My Approvals: review queue + Review Details + versi', (await p.locator('.cvw-body .cvw-item').count()) >= 1 && (await texts('.cvw-body .cvw-item a')).every(s => s === 'Review Details') && /Version V\d/.test(await p.locator('.cvw-body .cvw-item').first().innerText()));
  ok('My Approvals: teks manager view untuk Commercial Manager', /Manager view/.test(await p.locator('.cvw-lead').innerText()));
  await go('com-my-workspace?cvtab=performance');
  ok('My Performance: 3 card Assigned/Completed/KPI', (await texts('.cvw-body .cvw-stat-label')).join('|') === 'Assigned Work|Completed Work|KPI Achievement');
  ok('My Performance: KPI N/A + completed ≠ KPI + View Reports', (await p.locator('.cvw-body .cvw-stat strong').nth(2).innerText()) === 'N/A' && /not automatically scored/.test(await p.locator('.cvw-body .cvw-sub').innerText()) && (await p.locator('.cvw-body a', { hasText: 'View Reports' }).getAttribute('href')) === '#commercial');

  /* ---- Work Management ---- */
  await go('com-work-management');
  ok('Work Management: judul + deskripsi V1.9', (await p.locator('.page-head h1').innerText()) === 'Work Management' && (await p.locator('.page-head p').innerText()) === 'Manage shared work, requests and handoffs across Commercial.');
  ok('Work Management: 5 tab urut, default Board', (await texts('.cvw-tabs a')).join('|') === 'Board|List|Calendar|Requests|Review & Approval' && (await texts('.cvw-tabs a.on')).join() === 'Board');
  ok('Toolbar: Search + Teams/Members/Priorities/Work flags + Reset', (await p.locator('.cvw-filters input[name="q"]').getAttribute('placeholder')) === 'Search Work…' && (await p.locator('.cvw-filters select').evaluateAll(s => s.map(x => x.options[0].text).join('|'))) === 'All Teams|All Members|All Priorities|All Work' && (await p.locator('.cvw-filters select[name="flag"] option').allInnerTexts()).join('|') === 'All Work|Overdue|Blocked' && await p.locator('[data-cvw-reset]').isVisible());
  const lanes = await p.$$eval('.cvw-lane', ls => ls.map(l => [l.querySelector('.cvw-lanehead .cvw-tag').innerText.trim(), Number(l.querySelector('.cvw-lanehead > .cvw-small').innerText), l.querySelectorAll('.cvw-card').length]));
  ok('Kanban: 6 lane V1.9 berurutan', lanes.map(l => l[0]).join('|') === 'Backlog|To Do|In Progress|In Review|Revision|Done', JSON.stringify(lanes));
  ok('Kanban: jumlah per lane = kartu', lanes.every(l => l[1] === l[2]));
  ok('Kanban: + New Task hanya di Backlog', (await p.locator('.cvw-lane').first().locator('.cvw-lane-add').count()) === 1 && (await p.locator('.cvw-lane-add').count()) === 1);
  const card = p.locator('.cvw-card', { hasText: 'WRK-DEMO-06' });
  ok('Kartu: ID · Team, judul, Blocked + Overdue, avatar + nama, due', /WRK-DEMO-06 · Digital Growth/.test(await card.innerText()) && (await card.locator('.cvw-tag').allInnerTexts()).join() === 'Blocked,Overdue' && (await card.locator('.cvw-avatar').count()) === 1 && /\d+ Aug/.test(await card.locator('.cvw-cardfoot').innerText()));
  ok('Kartu: indikator High + Request', (await p.locator('.cvw-card', { hasText: 'WRK-DEMO-07' }).locator('.cvw-tag').allInnerTexts()).join() === 'High,Request');
  ok('Kartu: tidak bisa di-drag (status belum terhubung)', (await p.locator('.cvw-card[draggable="true"]').count()) === 0);
  ok('Record existing (state.cx.tasks) ikut di board yang sama', (await p.locator('.cvw-card', { hasText: 'TASK-C01' }).count()) === 1);
  await p.selectOption('.cvw-filters select[name="flag"]', 'Blocked'); await p.waitForTimeout(300);
  ok('Filter Work Flags = Blocked', (await p.locator('.cvw-card').count()) === 1 && (await p.locator('.cvw-lane-empty').count()) === 5 && (await hashOf(p)).includes('flag=Blocked'));
  await p.locator('[data-cvw-reset]').click(); await p.waitForTimeout(300);
  ok('Reset mengembalikan semua work', (await p.locator('.cvw-card').count()) === lanes.reduce((s, l) => s + l[2], 0) && !(await hashOf(p)).includes('flag='));
  await p.fill('.cvw-filters input[name="q"]', 'voucher'); await p.press('.cvw-filters input[name="q"]', 'Enter'); await p.waitForTimeout(300);
  ok('Search Work (Enter) menyaring tanpa reload', (await p.locator('.cvw-card').count()) === 1 && (await hashOf(p)).includes('q=voucher'));
  await go('com-work-management?team=Branding&cvtab=list');
  ok('List: kolom Work List + filter tim dibawa antar tab', (await p.locator('.cvw-panelhead h2').innerText()) === 'Work List' && (await texts('.cvw-body th')).join('|') === 'Work Item|Team|Assignee|Due Date|Priority|Status' && (await texts('.cvw-body tbody td:nth-child(2)')).every(s => s === 'Branding'));
  await go('com-work-management?cvtab=list&q=zzzz');
  ok('Empty state tabel', (await p.locator('.cvw-empty-row').innerText()) === 'No matching work items.');
  await go('com-work-management?cvtab=calendar');
  ok('Calendar: Work Calendar bulanan', (await p.locator('.cvw-panelhead h2').innerText()) === 'Work Calendar' && (await p.locator('.cvw-cell:not(.cvw-blank)').count()) === 31);
  await go('com-work-management?cvtab=requests');
  ok('Requests: tabel request (shared record)', (await texts('.cvw-body th')).join('|') === 'Request|Requested by|Assigned to|Request Status|Work Status' && (await p.locator('.cvw-body tbody tr').count()) >= 3);
  await go('com-work-management?cvtab=review');
  ok('Review & Approval: hanya versi Pending di In Review (termasuk konten CNT-003 dari Content Studio)', (await p.locator('.cvw-body .cvw-item').count()) === 3 && (await p.locator('.cvw-body').innerText()).includes('CNT-003'));

  /* ---- Work Details drawer ---- */
  await go('com-work-management');
  await p.locator('.cvw-card', { hasText: 'WRK-DEMO-07' }).click(); await p.waitForTimeout(350);
  const dr = p.locator('.cvw-drawer');
  ok('Drawer: terbuka dari kartu, header lengkap', await dr.isVisible() && (await dr.locator('.cvw-drawer-top .cvw-small').innerText()) === 'Work Details' && /WRK-DEMO-07 · Branding/.test(await dr.locator('.cvw-drid').innerText()) && (await dr.locator('h2').innerText()) === 'Promotion artwork set' && (await dr.locator('.cvw-tags .cvw-tag').first().innerText()) === 'In Review');
  ok('Drawer: lebar maks 640px', (await dr.evaluate(e => e.getBoundingClientRect().width)) <= 640);
  ok('Drawer: 5 tab V1.9', (await texts('.cvw-dtabs a')).join('|') === 'Details|Checklist|Output & Versions|Review & Approval|Activity');
  ok('Drawer: fokus ke tombol tutup', await p.evaluate(() => document.activeElement?.hasAttribute('data-cvw-closebtn')));
  const detTxt = await dr.innerText();
  ok('Details: Requested by/Assigned to/Due Date/Priority/Brief/Expected Output/Collaborators/Campaign/KPI/Status/Blocker', ['Requested by', 'Assigned to', 'Due Date', 'Priority', 'Brief', 'Expected Output', 'Collaborators', 'Edit Work Details', 'Campaign:', 'KPI:', 'Request: Accepted', 'Status', 'Blocker or Reason'].every(s => detTxt.includes(s)));
  ok('Details: aksi mutasi nonaktif', (await dr.locator('button:not([disabled])').count()) === 0 && (await dr.locator('select:not([disabled])').count()) === 0);
  for (const [k, must] of [['checklist', ['Checklist · 3/3', 'Checklist Item', 'Contributor', 'Add Item']], ['output', ['Evidence or Output Reference', 'Version History', 'Version V1', 'Version V2', 'New Version Reference', 'Submit for Review', 'Delivery']], ['review', ['Manager Approval', 'exact submitted version', 'Version V2', 'Review Note', 'Approve Version', 'Request Revision']], ['activity', ['Comments', 'Comment', 'Post Comment', 'Activity Log']]]) {
    await p.locator('.cvw-dtabs a', { hasText: { checklist: 'Checklist', output: 'Output & Versions', review: 'Review & Approval', activity: 'Activity' }[k] }).click(); await p.waitForTimeout(300);
    const t = await p.locator('.cvw-drawer').innerText();
    ok(`Drawer tab ${k}: struktur V1.9`, must.every(s => t.includes(s)) && (await p.locator('.cvw-dtabs a.on').count()) === 1, must.filter(s => !t.includes(s)).join(','));
    ok(`Drawer tab ${k}: tombol mutasi nonaktif`, (await p.locator('.cvw-drawer button:not([disabled])').count()) === 0);
  }
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('Drawer: Esc menutup', (await p.locator('.cvw-drawer').count()) === 0 && !(await hashOf(p)).includes('work='));
  await go('com-work-management?work=WRK-DEMO-01');
  await p.mouse.click(100, 500); await p.waitForTimeout(300);
  ok('Drawer: klik backdrop menutup', (await p.locator('.cvw-drawer').count()) === 0);
  await go('com-work-management?work=WRK-DEMO-01');
  await p.locator('[data-cvw-closebtn]').click(); await p.waitForTimeout(300);
  ok('Drawer: × menutup', (await p.locator('.cvw-drawer').count()) === 0);
  await go('com-work-management?work=WRK-DEMO-01');
  ok('Request Pending: Accept Request tampil nonaktif', (await p.locator('.cvw-drawer button', { hasText: 'Accept Request' }).isDisabled()));
  await go('com-work-management?work=WRK-DEMO-10');
  ok('Done: Reopen Work tampil nonaktif', (await p.locator('.cvw-drawer button', { hasText: 'Reopen Work' }).isDisabled()));
  await go('com-work-management?work=NOPE-1');
  ok('Work item tidak dikenal: empty state di drawer', /tidak ditemukan/.test(await p.locator('.cvw-drawer').innerText()));
  await go('com-my-workspace?work=WRK-DEMO-07&wtab=review');
  ok('Drawer yang sama dari My Workspace (shared component)', (await p.locator('.cvw-drawer h2').innerText()) === 'Promotion artwork set' && (await p.locator('.cvw-dtabs a.on').innerText()) === 'Review & Approval');

  /* ---- New Task / New Request ---- */
  await go('com-work-management');
  const cardsBefore = await p.locator('.cvw-card').count();
  await p.locator('.page-head .actions a', { hasText: '+ New Task' }).click(); await p.waitForTimeout(300);
  const labs = (await texts('.cvw-form label')).map(s => s.split('\n')[0].trim());
  ok('New Task: field V1.9', ['Title *', 'Team *', 'Assigned to', 'Work Type *', 'Priority', 'Due Date', 'Collaborator', 'Brief', 'Expected Output', 'Delivery Required'].every(x => labs.includes(x)), labs.join('|'));
  ok('New Task: Backlog + tombol Create Task', /New work starts in Backlog/.test(await p.locator('.cvw-drawer .cvw-sub').innerText()) && (await p.locator('.cvw-form button[type="submit"]').innerText()) === 'Create Task');
  await p.selectOption('.cvw-form select[name="team"]', 'Branding'); await p.waitForTimeout(100);
  ok('New Task: Assigned to mengikuti Team', (await p.locator('.cvw-form select[name="person"] option').allInnerTexts()).join() === 'Unassigned,Made');
  await p.locator('.cvw-form button[type="submit"]').click(); await p.waitForTimeout(150);
  ok('Validasi: Title wajib (pesan + aria-invalid)', (await p.locator('.cvw-error').innerText()) === 'Title is required.' && (await p.locator('.cvw-form input[name="title"]').getAttribute('aria-invalid')) === 'true');
  await p.fill('.cvw-form input[name="title"]', 'Uji layout'); await p.locator('.cvw-form button[type="submit"]').click(); await p.waitForTimeout(150);
  ok('Valid: tidak membuat task (W1c), pesan jujur', /tidak dibuat/.test(await p.locator('.cvw-form-msg').innerText()) && (await p.locator('.cvw-error').count()) === 0);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('Tidak ada work item baru setelah submit', (await p.locator('.cvw-card').count()) === cardsBefore);
  await p.locator('.page-head .actions a', { hasText: '+ New Request' }).click(); await p.waitForTimeout(300);
  ok('New Request: beda dari New Task (judul, Unassigned, Delivery Required tercentang, Create Request)', (await p.locator('.cvw-drawer h2').innerText()) === 'New Request' && (await p.locator('.cvw-form select[name="person"]').inputValue()) === 'Unassigned' && await p.locator('.cvw-form input[name="delivery"]').isChecked() && (await p.locator('.cvw-form button[type="submit"]').innerText()) === 'Create Request');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.locator('.cvw-lane-add').click(); await p.waitForTimeout(300);
  ok('+ New Task di Backlog membuka form New Task', (await p.locator('.cvw-drawer h2').innerText()) === 'New Task');
  ok('Tidak ada perubahan state demo selama interaksi', (await snapshot()) === before);

  /* ---- role, shared records, other pages ---- */
  const wsOpen = async () => { await go('com-my-workspace'); return Number(await p.locator('.cvw-stat strong').first().innerText()); };
  await go('com-my-workspace');
  await p.selectOption('#role', 'b2b-staff'); await p.waitForTimeout(300);
  ok('Ganti role demo (selector existing) mengubah identitas My Workspace', /· Sales B2B$/.test(await p.locator('.page-head p').innerText()) && (await texts('.cvw-body tbody td:nth-child(3)')).every(s => s === 'Dewa'));
  await p.evaluate(() => { HL.prefs.role = 'finance-manager'; HL.render(); }); await p.waitForTimeout(250);
  ok('Role tanpa work record: empty state jujur', (await p.locator('.cvw-notice').count()) === 1 && (await p.locator('.cvw-empty-row').count()) === 1);
  await p.selectOption('#role', 'commercial-manager'); await p.waitForTimeout(250);
  ok('My Workspace = subset record Work Management (shared)', await p.evaluate(() => { const all = HL.cvWork.records().map(r => r.work_id); return all.length === new Set(all).size; }) && (await wsOpen()) >= 1);
  await go('commercial');
  ok('Overview tetap: 11 laporan + KPI', (await p.locator('.cv-reports a').count()) === 11 && (await p.locator('.cv-kpis .kpi').count()) === 3);

  /* ---- mobile ---- */
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  m.on('pageerror', e => errors.push(e.message));
  for (const h of ['com-my-workspace', 'com-my-workspace?cvtab=calendar', 'com-work-management', 'com-work-management?cvtab=list', 'com-work-management?work=WRK-DEMO-07', 'com-work-management?new=task']) {
    await m.goto(BASE + 'portal.html#' + h); await m.waitForTimeout(350);
    ok(`390px ${h}: tanpa overflow horizontal halaman`, (await m.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  }
  await m.goto(BASE + 'portal.html#com-work-management'); await m.waitForTimeout(350);
  ok('390px: board scroll di dalam kontainer (lane 210px)', await m.evaluate(() => { const bd = document.querySelector('.cvw-board'); return bd.scrollWidth > bd.clientWidth && Math.round(document.querySelector('.cvw-lane').getBoundingClientRect().width) === 210; }));
  await m.goto(BASE + 'portal.html#com-work-management?cvtab=calendar'); await m.waitForTimeout(350);
  ok('390px: kalender scroll di dalam kontainer', await m.evaluate(() => { const c = document.querySelector('.cvw-calscroll'); return c.scrollWidth > c.clientWidth; }));
  await m.goto(BASE + 'portal.html#com-work-management?work=WRK-DEMO-07'); await m.waitForTimeout(350);
  ok('390px: drawer memakai lebar penuh', Math.round(await m.locator('.cvw-drawer').evaluate(e => e.getBoundingClientRect().width)) === 390);
  await m.goto(BASE + 'portal.html#com-work-management?new=task'); await m.waitForTimeout(350);
  ok('390px: form satu kolom', await m.evaluate(() => getComputedStyle(document.querySelector('.cvw-form .cvw-formrow')).gridTemplateColumns.split(' ').length === 1));
  ok('Tidak ada console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
async function hashOf(p) { return p.evaluate(() => decodeURIComponent(location.hash)); }
