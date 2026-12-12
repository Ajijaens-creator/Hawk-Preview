# INTEGRATION CONTRACTS — HAWK Integration Adapter

_Dibuat otomatis oleh `node tools/gen-docs.js` dari `assets/js/core/contracts.js`. Jangan edit manual._

**Tidak ada endpoint produksi di dokumen ini.** Kolom "Operasi" adalah nama deskriptif untuk adapter, bukan URL. Kolom "Hook paket Owner" memetakan ke nama placeholder di DEVELOPER_INTEGRATION_NOTES.md (juga belum terkonfirmasi).

| Status | Jumlah | Arti |
|---|---|---|
| CONFIRMED EXISTING | 0 | Hanya dengan dokumentasi/verifikasi engine — belum ada |
| TO VERIFY | 64 | UI HAWK v2.11.6 menunjukkan kemampuan terkait (screenshot 7 Nov 2026), API belum terdokumentasi |
| NEW INTEGRATION REQUIRED | 89 | Tidak ada bukti di engine; butuh pekerjaan backend/konfigurasi |
| UI-ONLY SIMULATION | 9 | Hanya prototipe (AI/OCR/skenario); tidak boleh disajikan sebagai live |

Setiap operasi yang diimplementasikan wajib punya: endpoint/method terverifikasi, skema request/response, permission di server, state workflow, audit event, **idempotency key** untuk operasi tulis, error terstruktur (`code`, `message`, `retryable`), dan bukti tes.

## Modul B

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `org.upsertUnit` | `organization.manageUnit` | Settings / Locations (ikon ⚙) — lokasi muncul di dropdown Source/Request Location PR | **TO VERIFY** | System Administrator | `{ id?, type: BRANCH\|DIVISION\|BU, name, code, parent, location, createWarehouse? }` | OrgUnit { id, type, code, name, parent, status } | — → ACTIVE (otomatis buat cost center & gudang untuk cabang) | Kode unik; parent wajib & aktif; tanpa hierarki melingkar; nama wajib | ORG_UNIT_UPSERT (before/after) |
| `org.setStatus` | `organization.manageUnit` | Settings / Locations | **TO VERIFY** | System Administrator | `{ id, status: ACTIVE\|ARCHIVED }` | OrgUnit | ACTIVE ⇄ ARCHIVED | Tolak arsip bila ada MRF/PO terbuka atau sub-unit aktif; aktivasi butuh parent aktif; tanpa hard delete | ORG_UNIT_STATUS |
| `cc.updateAllocation` | — | Accounts (job/cost center — kolom JOB[+] di PR/PO) | **NEW INTEGRATION REQUIRED** | System Administrator, Finance / Accounting | `{ pool, basis, splits: {buId: ratio} }` | SharedAllocation | Formula alokasi baru berlaku periode berikutnya | Total = 100% | COST_ALLOC_RULE_CHANGE |
| `user.assignRole` | `permissions.canAccess` | User/Privilege (header menampilkan PRIVILEGE: Super Admin) | **TO VERIFY** | System Administrator | `{ id, role, scope[] }` | User | Role berubah, sesi aktif harus di-refresh | Role terdaftar; scope ≥ 1 unit | USER_ROLE_CHANGE (keamanan — wajib) |
| `approval.updateRule` | — | Approval di PR/PO (field APPROVE STATUS / APPROVED BY) | **TO VERIFY** | System Administrator | `{ id, min?, max?, chain?, active?, slaHours?, note? }` | ApprovalRule (+pending draft) | ACTIVE v(n) tetap berlaku → DRAFT revisi menunggu terbit | min ≥ 0; max > min; SLA > 0; rantai ≥ 1 role; harus ada perubahan | APPROVAL_RULE_DRAFT |
| `approval.publishRule` | — | Approval di PR/PO | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif | `{ id, decision: APPROVE\|REJECT }` | ApprovalRule v(n+1) | DRAFT → ACTIVE v(n+1) \| dibuang | Maker ≠ checker (SoD); dokumen berjalan tetap pakai rantai saat diajukan | APPROVAL_RULE_PUBLISH (before/after) |

## Modul B/H

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `cc.reviewAllocation` | — | — (alur review alokasi bersama belum terlihat di HAWK v2.11.6) | **NEW INTEGRATION REQUIRED** | BU Manager, Owner / Eksekutif | `{ pool, bu?, decision AGREE\|DISPUTE, note }` | SharedAllocation.reviews[bu] | Tiap BU memberi persetujuan / keberatan | BU Manager hanya untuk BU-nya; keberatan wajib alasan; tidak bisa setelah dikunci | COST_ALLOC_REVIEW |
| `cc.lockAllocation` | — | — (tutup periode alokasi — TO VERIFY dengan HAWK Finance) | **NEW INTEGRATION REQUIRED** | Finance / Accounting | `{ pool, period? }` | SharedAllocation.locked | REVIEWED → LOCKED (formula tidak bisa diubah lagi) | Semua BU sudah review, tidak ada keberatan | COST_ALLOC_LOCK |
| `autoOrder.update` | — | — (pengaturan aturan baru) | **NEW INTEGRATION REQUIRED** | Finance / Accounting, System Administrator, Owner / Eksekutif | `{ active?, max?, note }` | ApprovalRule AR-13 v(n+1) | Berlaku untuk pesanan BARU; pesanan berjalan tidak berubah | Role Finance / Super Admin / Owner; batas Rp0–25 jt; alasan wajib; harus ada perubahan | AUTO_ORDER_RULE_CHANGE (before/after, alasan) |

## Modul C

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `target.save` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager | `{ id, revenue, profit }` | Target | DRAFT (tetap) | profit < revenue; hanya draft | TARGET_EDIT |
| `target.submit` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager | `{ id }` | Target | DRAFT → SUBMITTED | — | TARGET_SUBMIT |
| `target.approve` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif | `{ id, decision }` | Target | SUBMITTED → APPROVED \| DRAFT | Hanya Owner | TARGET_DECISION |
| `project.propose` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division | `{ name, bu, type: OPERATIONAL\|INNOVATION, capex, opex, payback, irr }` | Project | — → PROPOSED | Nama & capex wajib | PROJECT_PROPOSE |
| `project.decide` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif | `{ id, decision }` | Project | PROPOSED → APPROVED \| REJECTED | Hanya Owner | PROJECT_DECISION |
| `project.milestone` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager | `{ id, index, progress }` | Project | APPROVED → IN_PROGRESS → COMPLETED | 0 ≤ progress ≤ 1 | PROJECT_PROGRESS |

## Modul D

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `budget.updateLine` | — | Finance (budget?) — tidak terlihat di screenshot | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Finance / Accounting | `{ id, index, amount }` | Budget | DRAFT (tetap) | Hanya DRAFT; nilai ≥ 0; LOCKED ditolak | BUDGET_LINE_EDIT |
| `budget.submit` | — | — | **NEW INTEGRATION REQUIRED** | BU Manager, Finance / Accounting, Owner / Eksekutif | `{ id }` | Budget | DRAFT → SUBMITTED | Belanja < target revenue | BUDGET_SUBMIT |
| `budget.approve` | — | — (ref. Modul D handoff: approval.review; budget.lock — TO VERIFY) | **NEW INTEGRATION REQUIRED** | Head of Division, BU Manager, Finance / Accounting, Owner / Eksekutif | `{ id, decision APPROVE\|REJECT, note }` | Budget | SUBMITTED: Head Review (Head Div / BU Manager) → Finance Review → Owner Review → LOCKED; REJECT → DRAFT | Urutan rantai AR-09; role tahap; alasan wajib saat dikembalikan | BUDGET_DECISION (actor, waktu, tahap, catatan) |
| `budget.upsertPlanLine` | `budget.getLines` | — (ref. Modul D handoff: budgetLine.upsert — TO VERIFY) | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Finance / Accounting | `{ id, line?, unit, p, name, item?, qty, price, kind OPEX\|INVENTORY\|CAPEX\|WORKING_CAPITAL\|DEPOSIT\|FIN_INVESTMENT\|PERFORMANCE, stream OPERATIONAL\|INNOVATION, routine, kpi }` | BudgetPlanLine (agregat 7P dihitung ulang) | DRAFT (tetap) | Hanya DRAFT; qty > 0; Profit ⇔ PERFORMANCE; unit milik BU; unit & 7P baris existing tidak dapat diubah | BUDGET_LINE_UPSERT (before/after) |
| `budget.setWeights` | — | — (ref. Modul D handoff: budget.periodAllocation.update — TO VERIFY) | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Finance / Accounting | `{ id, line, weights[12] }` | BudgetPlanLine | DRAFT (tetap) | Hanya DRAFT; 12 nilai ≥ 0; Σ = 100% (±0,1) | BUDGET_PERIOD_ALLOCATION |
| `nonroutine.create` | — | — (ref. Modul D handoff: budget.exception.create — TO VERIFY) | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Finance / Accounting, Supervisor Outlet | `{ unit, p, name, amount, kind, reason }` | NonRoutineBudget NRB-* | — → SUBMITTED | Nilai > 0; alasan wajib; bukan Profit; tidak mengubah baseline BHP rutin | NONROUTINE_CREATE |
| `nonroutine.decide` | — | — (ref. Modul D handoff: approval.request — TO VERIFY) | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Finance / Accounting | `{ id, decision, note }` | NonRoutineBudget | SUBMITTED → APPROVED \| REJECTED | Pengaju ≠ pemutus (SoD); alasan wajib saat tolak | NONROUTINE_DECISION |
| `budget.requestRevision` | `budget.submitRevision` | — | **NEW INTEGRATION REQUIRED** | BU Manager, Finance / Accounting, Head of Division | `{ id, quarter, reason, changes:[{p, delta}] \| [{line, newAmount}] }` | BudgetRevision | — → SUBMITTED | Budget LOCKED; alasan wajib; realokasi antar-7P net nol; usulan baris tidak mengubah Revised sebelum disetujui | BUDGET_REVISION_REQUEST |
| `budget.decideRevision` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif | `{ id, decision }` | BudgetRevision | SUBMITTED → APPROVED (Revised += delta, version+1) \| REJECTED | Original tidak pernah diubah | BUDGET_REVISION_DECISION |
| `budget.getBudgetLineLineage` (baca) | — | PR/PO/GRN/AP/GL/Payroll/Asset — TO VERIFY per dokumen | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Finance / Accounting | `{ id }` | { line, txns[] } | Read-only | Hanya baris dalam lingkup; payroll hanya agregat | EVIDENCE_VIEW (disarankan) |

## Modul D/E

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `budget.checkItem` (baca) | `budget.validateRequest` | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ branch, item, period, qty }` | { budgetQty, budgetValue, actualQty, commitQty, projectedQty, ratio, status OK\|WARN\|OVER } | Read-only | — | — (read) |

## Modul E

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `item.search` (baca) | — | Inventory / Cards — kolom BARCODE & ITEM di PR entry | **TO VERIFY** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ q \| barcode, location }` | Item[] { id, barcode, name, unit, p7, routine, sourceSOH, requestSOH } | Read-only | — | — |
| `mrf.create` | `mrf.create` | Purchases › Transaction › DATA ENTRY \| PURCHASE REQUEST (ID PR20261100001) | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, BU Manager, Asset / Facility PIC, System Administrator | `{ branch (REQUEST LOCATION), type ROUTINE\|NON_ROUTINE, memo (MEMO), purpose, lines:[{item, qty (REQUEST), reason (REASON)}], draft? }  — EMPLOYEE & DATE diisi dari sesi` | MRF = PR { id PRyyyymm#####, status OPEN/SUBMITTED, chain[] } | — → DRAFT \| SUBMITTED | Qty bulat 1–9999; unit aktif; ≥1 item | PR_CREATE (source: MRF UI) |
| `mrf.submitDraft` | — | Purchase Request (STATUS OPEN) | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, BU Manager, Asset / Facility PIC | `{ id, lines? }` | MRF | DRAFT\|REVISION → SUBMITTED | — | PR_SUBMIT |
| `mrf.decide` | `mrf.approve` | Purchase Request — APPROVE STATUS / APPROVE BY | **TO VERIFY** | Supervisor Outlet, Head of Division, BU Manager, Owner / Eksekutif | `{ id, decision APPROVE\|REJECT\|REVISION\|ESCALATE, note }` | MRF | SUBMITTED → (rantai) → APPROVED → IN_FULFILLMENT \| REJECTED \| REVISION \| ESCALATED | Hanya approver langkah aktif; catatan wajib untuk non-approve; supervisor hanya unitnya | PR_APPROVAL_DECISION (with budget snapshot) |
| `mrf.confirmHandover` | — | — (serah terima barang gudang → pemohon belum terlihat di HAWK v2.11.6) | **NEW INTEGRATION REQUIRED** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, BU Manager, Asset / Facility PIC, System Administrator | `{ id, lines[{ item, qty }], condition: OK\|ISSUE, note?, photos?[] }` | Handover HO… { by (otomatis dari akun), lines, short, condition } | Barang yang sudah di-issue gudang/PIC → dikonfirmasi diterima pemohon (bukan GRN vendor) | Hanya pemohon / akun outlet; qty ≤ qty yang sudah diserahkan dan belum dikonfirmasi; catatan wajib bila kurang/rusak | MRF_HANDOVER_CONFIRM (tidak mengubah stok & tidak memposting jurnal) |
| `mrf.cancel` | — | Purchase Request — CANCEL | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, System Administrator | `{ id, note }` | MRF | DRAFT\|SUBMITTED\|REVISION → CANCELLED | Hanya pemohon | PR_CANCEL |

## Modul E/G

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `mrf.planFulfillment` | — | PO Request register — tombol TRANSFER dan PO, kolom TRANSFER ID / PO ID | **TO VERIFY** | Supervisor Outlet, Head of Division, BU Manager, Owner / Eksekutif, Gudang / Receiving | `{ id }` | MRF.lines[].alloc[] { path LOCAL\|TRANSFER\|PURCHASE, qty, ref } | APPROVED → IN_FULFILLMENT (+ reservasi stok, + Transfer REQUESTED) | Σ alloc.qty = qty diminta (invarian) | PR_FULFILLMENT_PLAN |
| `mrf.issue` | `mrf.getFulfillment / inventory.issue` | Inventory — pengeluaran stok (belum terlihat di screenshot) | **TO VERIFY** | Gudang / Receiving, Supervisor Outlet | `{ id }` | MRF + StockLedger ISSUE + Journal CONSUMPTION | IN_FULFILLMENT → FULFILLED saat issued = requested | onHand & reserved cukup | STOCK_ISSUE |
| `order.receive` | — | Receiving + Inventory issue (engine yang sama) | **NEW INTEGRATION REQUIRED** | Staff / Therapist / Housekeeping, Supervisor Outlet, Gudang / Receiving, Head of Division, BU Manager, Asset / Facility PIC, System Administrator | `{ id (MRF), lines?:[{item, received, damaged}], note? }` | MRF (+ GRN POSTED/STORED, transfer RECEIVED, tagihan otomatis, issue) | Transfer IN_TRANSIT → RECEIVED; PO SENT → PARTIAL\|RECEIVED; GRN RECEIVED → POSTED → STORED (SYS-RULE); tagihan APPROVED; MRF → FULFILLED bila lengkap | Hanya pemesan/staf unit; qty ≤ sisa; rusak ≤ diterima; harus ada barang yang ditunggu | GOODS_PHYSICAL_RECEIPT (manusia) + POST/PUTAWAY/AUTO_BILL/ISSUE (SYS-RULE) |

## Modul E/F

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `order.quick` | — | Purchase Request → Purchase Order (engine yang sama, dipicu aturan) | **NEW INTEGRATION REQUIRED** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, BU Manager, Asset / Facility PIC, System Administrator | `{ branch, lines:[{item, qty}], memo? }` | MRF { simple:true, autoCheck{ok, why[]}, status IN_FULFILLMENT \| SUBMITTED } | Lolos AR-13 → APPROVED (SYS-RULE) → fulfillment → transfer dikirim → PO DRAFT→APPROVED→SENT otomatis; tidak lolos → SUBMITTED ke rantai manual | Rutin; supplier default; budget item 7P tidak OVER/NO_BUDGET; nilai ≤ batas AR-13; validasi MRF biasa | PR_CREATE + AUTO_APPROVE / AUTO_CHECK (aktor SYS-RULE, bukan AI) |

## Modul H

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `order.pay` | — | Finance (pembayaran) — belum terverifikasi | **TO VERIFY** | Finance / Accounting | `{ po, confirm: true }` | PO (+ Payment, Journal) | Tagihan APPROVED → PAID; sisa PO belum diterima → uang muka (Dr 1160 / Cr 1110), dikompensasi otomatis saat barang diterima | Konfirmasi eksplisit manusia; PO sudah dikirim; tidak boleh lunas dua kali; AI/sistem tidak pernah memanggil operasi ini | PAYMENT_CONFIRMED |
| `doc.capture` | `invoice.extractDraft` | — | **UI-ONLY SIMULATION** | Finance / Accounting | `{ file \| photo }  (prototype: { sample })` | CapturedDoc { fields, lines, confidence } | — → EXTRACTED | Format gambar/PDF | DOC_CAPTURED (AI model id + version wajib di produksi) |
| `doc.match` | `finance.matchThreeWay` | Purchases › BILLS ITEM (tagihan) — logika matching belum terlihat | **NEW INTEGRATION REQUIRED** | Finance / Accounting | `{ id }` | Match { checks[supplier, po, grn, dup, qty, price], lines[] } | EXTRACTED → MATCHED \| MISMATCH | — | THREE_WAY_MATCH_RUN |
| `doc.verify` | `finance.verifyPayable` | Purchases › BILLS ITEM / BILLS SERVICE | **TO VERIFY** | Finance / Accounting | `{ id, decision, note }` | Bill { id BL…, status DRAFT } | MATCHED\|MISMATCH → VERIFIED (+AP draft) \| REJECTED | Duplikat ditolak; selisih butuh catatan ≥10 karakter; verifikasi oleh manusia | HUMAN_VERIFICATION |
| `bill.approve` | — | Purchases › BILLS / AGED PAYABLE; Journal | **TO VERIFY** | Finance / Accounting, BU Manager | `{ id }` | Bill APPROVED + Journal Dr GRNI, Dr PPN Masukan / Cr Utang Usaha | DRAFT → APPROVED | Pemisahan tugas verifikator ≠ penyetuju | AP_APPROVE |
| `bill.pay` | — | Finance (pembayaran) — belum terverifikasi | **TO VERIFY** | Finance / Accounting | `{ id, confirm: true }` | Payment + Journal Dr Utang / Cr Bank | APPROVED → PAID | Konfirmasi eksplisit manusia; AI tidak pernah memanggil operasi ini | PAYMENT_EXECUTED |
| `gl.post` | `finance.postApprovedJournal` | Purchases › JOURNAL tab / Accounts | **TO VERIFY** | Finance / Accounting | `{ id }` | Journal POSTED (oleh engine HAWK — bukan buku besar kedua) | PENDING_REVIEW → POSTED | Debit = kredit | GL_POST |
| `spend.capture` | — | Penyimpanan dokumen + OCR/AI — tidak ada di HAWK v2.11.6 yang terlihat | **UI-ONLY SIMULATION** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, BU Manager, Owner / Eksekutif | `{ branch, scenario \| upload{name,dataUrl} \| manual, pages, rotation }` | SpendMoney SM… (DRAFT) + Evidence EV… (file asli tidak diubah) | — → DRAFT | Outlet dalam cakupan; AI tidak mengisi angka yang tidak terbaca | RECEIPT_UPLOADED, AI_EXTRACTED |
| `spend.update` | — | Spend Money draft (TO VERIFY) | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, BU Manager, Owner / Eksekutif | `{ id, fields{}, lines[], confirm[], cls{p,type,routine,branch,asset,project}, emergency{reason}, draft }` | SpendMoney (koreksi disimpan terpisah dari hasil AI) | DRAFT\|RETURNED → sama | Hanya pengaju; 7P ∈ 6 kategori belanja (Profit bukan belanja) | EXTRACTION_CORRECTED |
| `spend.submit` | — | Spend Money / Bills / Purchases › Bills (TO VERIFY) | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, BU Manager, Owner / Eksekutif | `{ id }` | SpendMoney SUBMITTED + rute approval; flow PO → Document DC… ke three-way match | DRAFT → SUBMITTED \| IN_MATCHING | Field wajib, aritmetika cocok, field ragu dikonfirmasi, tidak duplikat, batas darurat AR-08, SKU untuk persediaan | SPEND_SUBMITTED (konfirmasi data ≠ persetujuan) |
| `spend.approve` | — | Approval engine HAWK (TO VERIFY) | **TO VERIFY** | Supervisor Outlet, Head of Division, BU Manager, Owner / Eksekutif | `{ id, decision APPROVE\|RETURN\|REJECT, note }` | SpendMoney | SUBMITTED → APPROVED \| RETURNED \| REJECTED | Pengaju ≠ penyetuju; Supervisor hanya outletnya; over budget → + BU Manager; darurat → approval susulan BU Manager | SPEND_APPROVAL |
| `spend.verify` | — | Purchases › Bills / tab JOURNAL (TO VERIFY) | **TO VERIFY** | Finance / Accounting | `{ id, decision?, cls{p,type}?, note }` | SpendMoney VERIFIED + Journal (PENDING_REVIEW, diposting via gl.post) | APPROVED\|GOODS_CONFIRMED → VERIFIED \| RETURNED \| REJECTED | Finance menetapkan OPEX/CAPEX/Persediaan; tidak mengubah persediaan ↔ beban setelah barang diterima | SPEND_FINANCE_VERIFIED |
| `spend.settle` | — | Payment / rekonsiliasi kas (TO VERIFY) | **TO VERIFY** | Finance / Accounting | `{ id, confirm: true }` | Payment PY… + Journal pembayaran | VERIFIED → SETTLED | Konfirmasi eksplisit; satu nota hanya sekali dibayar/direimburse | SPEND_SETTLED |
| `spend.cancel` | — | — | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Head of Division, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, BU Manager, Owner / Eksekutif | `{ id, note }` | SpendMoney CANCELLED | DRAFT\|RETURNED → CANCELLED | Hanya pengaju | SPEND_CANCELLED |

## Modul F

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `supplier.list` (baca) | — | Cards (master supplier/card — kolom CARD di PR) | **TO VERIFY** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ q, category }` | Supplier[] { id, name, term (TRADING TERM), priceLevel } | Read-only | — | — |
| `quotation.compare` (baca) | — | PRICE LEVEL di PO entry | **NEW INTEGRATION REQUIRED** | Purchasing, BU Manager, Owner / Eksekutif, Finance / Accounting | `{ item }` | Quotation[] { supplier, price, leadDays, validUntil, moq } | Read-only | — | — |
| `po.createFromMrf` | `purchasing.createPO` | Purchases › DATA ENTRY \| PURCHASE ORDER (ID PO20261100001) + tombol PO di PO Request register | **TO VERIFY** | Purchasing | `{ picks:[{mrf, line, alloc}], supplier, prices?, promised, freight, memo }` | PO { id, status DRAFT, lines[{item, qty, price, mrfRefs[]}] } | MRF purchase alloc.ref = PO; PO — → DRAFT | Satu Deliver To per PO; kebutuhan belum ber-PO | PO_CREATE (links PR IDs) |
| `po.update` | — | PO entry (PRICE, DISC, FREIGHT, PROMISED DATE, MEMO) | **TO VERIFY** | Purchasing | `{ id, lines[{price}], freight, promised, memo }` | PO | DRAFT | Hanya DRAFT | PO_EDIT |
| `po.submit` | — | PO STATUS / APPROVED BY | **TO VERIFY** | Purchasing | `{ id }` | PO | DRAFT → PENDING_APPROVAL | — | PO_SUBMIT |
| `po.decide` | `purchasing.approvePO` | PO APPROVED BY | **TO VERIFY** | Purchasing, BU Manager, Owner / Eksekutif | `{ id, decision, note }` | PO | PENDING_APPROVAL → APPROVED \| DRAFT | Rantai AR-06/07 berdasar total | PO_DECISION |
| `po.send` | `purchasing.getPO` | PO — kirim ke vendor (mekanisme belum diketahui) | **TO VERIFY** | Purchasing | `{ id }` | PO | APPROVED → SENT | — | PO_SENT |
| `po.emergency` | — | — | **NEW INTEGRATION REQUIRED** | Supervisor Outlet, Purchasing | `{ item, qty, supplier, wh, price, reason }` | PO (emergency=true, SENT, postApproval PENDING) | — → SENT, approval susulan ≤ 24 jam | Total ≤ batas AR-08; alasan ≥ 10 karakter | EMERGENCY_PURCHASE |
| `po.postApprove` | — | — | **NEW INTEGRATION REQUIRED** | BU Manager | `{ id, decision, note }` | PO | postApproval PENDING → APPROVED \| REJECTED | — | EMERGENCY_POST_APPROVAL |

## Modul G

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `stock.query` (baca) | `inventory.getStock` | Inventory + kolom SOURCE SOH / REQUEST SOH di PR entry | **TO VERIFY** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ wh?, item? }` | StockBalance[] { wh, item, onHand, reserved, available, min, max, bin } | Read-only | — | — |
| `transfer.create` | `inventory.transfer` | PO Request register — tombol TRANSFER & kolom TRANSFER ID | **TO VERIFY** | Gudang / Receiving, Supervisor Outlet | `{ from, to, lines[{item, qty}], memo }` | Transfer { id TR…, status REQUESTED } | — → REQUESTED (+reservasi asal) | Stok tersedia cukup; asal ≠ tujuan | TRANSFER_CREATE |
| `transfer.dispatch` | `inventory.transfer` | Inventory transfer | **TO VERIFY** | Gudang / Receiving | `{ id }` | Transfer | REQUESTED → IN_TRANSIT (stok asal −) | onHand cukup | TRANSFER_DISPATCH |
| `transfer.receive` | `inventory.transfer` | Inventory transfer | **TO VERIFY** | Gudang / Receiving, Supervisor Outlet, Staff / Therapist / Housekeeping | `{ id }` | Transfer | IN_TRANSIT → RECEIVED (stok tujuan +, reservasi MRF) | — | TRANSFER_RECEIVE |
| `grn.receive` | `inventory.receive` | PO entry kolom RECEIVED / BACKORDER, DELIVERY STATUS | **TO VERIFY** | Gudang / Receiving | `{ po, lines[{received, damaged, note}], docs[] }` | GRN { id GR…, status RECEIVED } | Penerimaan fisik saja — stok belum berubah | received ≤ sisa PO; damaged ≤ received | GOODS_PHYSICAL_RECEIPT |
| `grn.putaway` | — | — (bin/rak tidak terlihat di HAWK v2.11.6) | **NEW INTEGRATION REQUIRED** | Gudang / Receiving | `{ id, bins: {lineIndex: binCode} }` | GRN STORED; MRF purchase alloc.readyQty + | POSTED → STORED | Bin terdaftar di gudang tujuan (scan QR) | PUTAWAY_CONFIRMED |
| `bin.add` | — | — | **NEW INTEGRATION REQUIRED** | Gudang / Receiving, System Administrator | `{ wh, bin }` | Warehouse | — | Format KOD-R-NN unik | BIN_CREATE |
| `stock.issueDirect` | — | Inventory issue | **TO VERIFY** | Gudang / Receiving, Supervisor Outlet | `{ wh, item, qty, note }` | Ledger ISSUE + Journal CONSUMPTION | onHand − | Tersedia cukup | STOCK_ISSUE_DIRECT |
| `stock.return` | — | Inventory return | **TO VERIFY** | Gudang / Receiving, Supervisor Outlet | `{ wh, item, qty, note }` | Ledger RETURN + Journal | onHand + | qty > 0 | STOCK_RETURN |
| `opname.start` | — | Inventory (stock take — belum terverifikasi) | **TO VERIFY** | Gudang / Receiving | `{ wh }` | Opname COUNTING (snapshot sistem) | — → COUNTING | Satu opname aktif per gudang | OPNAME_START |
| `opname.submit` | `inventory.count` | Inventory stock take | **TO VERIFY** | Gudang / Receiving | `{ id, counts[], note }` | Opname SUBMITTED | COUNTING → SUBMITTED | Semua dihitung; selisih wajib dijelaskan | OPNAME_SUBMIT |
| `opname.approve` | `inventory.count` | Inventory adjustment | **TO VERIFY** | Finance / Accounting, BU Manager | `{ id }` | Ledger ADJUST + Journal selisih | SUBMITTED → APPROVED | Stok tidak boleh < reservasi | STOCK_ADJUSTMENT |
| `iac.create` | — | Inventory stock take (dokumen terencana) — belum terverifikasi | **TO VERIFY** | Asset / Facility PIC, Supervisor Outlet | `{ wh, type MONTHLY\|PARTIAL\|SPECIAL, date, cat?, items[]?, pic, note }` | Opname PLANNED | — → PLANNED (Not Started) | Gudang dalam scope; Outlet hanya gudang cabangnya; item sama tidak boleh dalam 2 opname terbuka | OPNAME_CREATE |
| `iac.start` | — | Inventory stock take | **TO VERIFY** | Asset / Facility PIC | `{ id }` | Opname COUNTING + snapshot | PLANNED → COUNTING (cut-off = waktu snapshot) | Status PLANNED | OPNAME_START |
| `iac.saveCount` | — | Inventory stock take | **TO VERIFY** | Asset / Facility PIC | `{ id, counts[] (null = belum dihitung) }` | Opname (draft hitung) | COUNTING (draft) | Bilangan bulat ≥ 0; kosong ≠ 0 | OPNAME_COUNT |
| `iac.submit` | — | Inventory stock take | **TO VERIFY** | Asset / Facility PIC | `{ id, counts[]? }` | Opname SUBMITTED | COUNTING → SUBMITTED | Semua item dihitung | OPNAME_SUBMIT |
| `iac.review` | — | Inventory stock take | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | Opname INVESTIGATION \| NO_ADJUSTMENT | SUBMITTED → INVESTIGATION (ada selisih) \| NO_ADJUSTMENT | Status SUBMITTED | OPNAME_REVIEW |
| `iac.cancel` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, reason }` | Opname CANCELLED | PLANNED/COUNTING → CANCELLED | Alasan wajib | OPNAME_CANCEL |
| `iac.requestReason` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, lines[], note }` | Baris selisih WAITING_OUTLET | Selisih → Waiting Outlet Response | Baris selisih terbuka; catatan wajib | DISCREPANCY_REQUEST_REASON |
| `iac.outletResponse` | — | — (Outlet Portal belum terhubung) | **NEW INTEGRATION REQUIRED** | Supervisor Outlet | `{ id, li, reason, expl, recount? }` | Respons Outlet (tidak dapat ditimpa) | WAITING_OUTLET → RESPONSE_RECEIVED \| RECOUNT_REQUIRED | Cabang sendiri; kategori alasan; Other wajib penjelasan; lampiran BLOCKED (belum ada storage) | DISCREPANCY_OUTLET_RESPONSE |
| `iac.requestRecount` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC, Supervisor Outlet | `{ id, li, reason }` | Baris RECOUNT_REQUIRED | Selisih → Recount Required | Scope; alasan wajib; tanpa adjustment aktif | DISCREPANCY_RECOUNT_REQUEST |
| `iac.recount` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, li, counted, reason }` | Baris (riwayat recount + snapshot baru) | RECOUNT_REQUIRED → UNDER_REVIEW | Bilangan bulat ≥ 0; hasil asli disimpan | DISCREPANCY_RECOUNT |
| `iac.resolve` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, li, action NO_ADJUSTMENT\|CORRECTION\|CORRECTED\|ADJUST\|REVIEW, note, ref? }` | Baris selisih (keputusan investigasi) | → NO_ADJUSTMENT \| CORRECTION_REQUIRED \| CORRECTED \| ADJUSTMENT_REQUIRED | Catatan wajib; tidak ada adjustment aktif | DISCREPANCY_RESOLVE |
| `iac.finalize` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | Opname COMPLETED \| NO_ADJUSTMENT | INVESTIGATION/ADJUSTMENT → final | Semua selisih selesai (adjustment POSTED / tanpa adjustment / koreksi terkonfirmasi) | OPNAME_FINALIZE |
| `adj.create` | — | Inventory adjustment (dokumen) — belum terverifikasi | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ opname, li, reason, notes }` | Adjustment DRAFT | — → DRAFT | Selisih ADJUSTMENT_REQUIRED; satu adjustment aktif per baris; qty = selisih terakhir | STOCK_ADJ_CREATE |
| `adj.update` | — | Inventory adjustment | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, reason?, notes? }` | Adjustment | DRAFT/RETURNED | Qty tidak dapat diubah | STOCK_ADJ_EDIT |
| `adj.submit` | — | Inventory adjustment | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | Adjustment PENDING_APPROVAL | DRAFT/RETURNED → PENDING_APPROVAL | Qty = selisih terakhir | STOCK_ADJ_SUBMIT |
| `adj.cancel` | — | Inventory adjustment | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, reason }` | Adjustment CANCELLED | DRAFT/RETURNED → CANCELLED | Alasan wajib | STOCK_ADJ_CANCEL |

## Modul G/H

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `grn.post` | `inventory.receive` | Purchases › RECEIVED REJECTED tab; Inventory posting | **TO VERIFY** | Gudang / Receiving, Finance / Accounting | `{ id }` | GRN POSTED + ledger RECEIPT + Journal Dr Persediaan / Cr GRNI | RECEIVED → POSTED; PO → PARTIAL \| RECEIVED | Sekali posting | GOODS_RECEIPT_POSTED |
| `adj.decide` | — | Inventory adjustment approval | **NEW INTEGRATION REQUIRED** | Finance / Accounting | `{ id, decision APPROVE\|RETURN\|REJECT, note }` | Adjustment APPROVED \| RETURNED \| REJECTED | PENDING_APPROVAL → … | Hanya Finance Manager (Asri) & GA Supervisor (Meli) — keputusan Owner; bukan pembuat/pengaju; catatan wajib untuk return/reject | STOCK_ADJ_APPROVAL |
| `adj.post` | — | Inventory adjustment posting | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | Ledger ADJUST + Journal STOCK_ADJUSTMENT (PENDING_REVIEW → NV-51) | APPROVED · NOT_POSTED → POSTED | Sudah approved; sekali posting; stok ≥ reservasi; qty = selisih terakhir | STOCK_ADJ_POSTED |
| `spend.receive` | — | Inventory receiving (TO VERIFY) | **TO VERIFY** | Gudang / Receiving | `{ id, qty[] }` | SpendMoney GOODS_CONFIRMED + StockLedger RECEIPT | APPROVED → GOODS_CONFIRMED | Hanya jenis Persediaan; qty fisik = nota | GOODS_CONFIRMED |

## Modul I

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `mt.create` | — | Asset Management (menu utama HAWK) | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Asset / Facility PIC | `{ asset? \| area, branch?, kind: DAMAGE\|FACILITY\|INSPECTION\|ROUTINE, issue, reason?, priority: LOW\|MEDIUM\|HIGH (Normal/High/Urgent), requiredDate?, photos?[], schedule? }` | MaintenanceRequest MT… | — → SUBMITTED (Pending Review) | Outlet (Staff/Supervisor) = Corrective & Inspection karena masalah, hanya outletnya; Asset PIC = Preventive / Scheduled Inspection dari jadwal aktif saja (POL-01); satu request aktif per occurrence jadwal; aset aktif; foto = bukti DEMO | MAINT_REQUEST |
| `mt.resubmit` | — | Asset Management | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Asset / Facility PIC | `{ id, issue?, reason?, photos? }` | MaintenanceRequest | RETURNED → SUBMITTED | Hanya pengaju | MAINT_RESUBMIT |
| `mt.cancel` | — | Asset Management | **TO VERIFY** | Staff / Therapist / Housekeeping, Supervisor Outlet, Asset / Facility PIC | `{ id, reason }` | MaintenanceRequest | SUBMITTED \| RETURNED \| ASSESSMENT → CANCELLED | Hanya pengaju, sebelum WO | MAINT_CANCEL |
| `mt.review` | — | Asset Management | **TO VERIFY** | Asset / Facility PIC | `{ id, decision: ACCEPT\|RETURN\|REJECT, costReq: REQUIRED\|NO_COST\|PENDING, estimate?, note }` | MaintenanceRequest | SUBMITTED \| ASSESSMENT → PENDING_APPROVAL (Cost Required) \| NO_APPROVAL (No Cost) \| ASSESSMENT (Pending Cost Assessment) \| RETURNED \| REJECTED | Review oleh Asset PIC (D6); Cost Required butuh estimasi > 0; No Cost butuh dasar klasifikasi; unknown ≠ no cost | MAINT_REVIEW |
| `mt.reassessCost` | — | Asset Management | **TO VERIFY** | Asset / Facility PIC | `{ id, estimate, note }` | MaintenanceRequest | IN_PROGRESS → PENDING_APPROVAL (WO ditahan) | WO berjalan; estimasi baru > estimasi disetujui; klasifikasi lama tetap di histori (D9) | MAINT_COST_REASSESS |
| `wo.create` | `asset.createWorkOrder` | Purchases register tab WORK ORDER | **TO VERIFY** | Asset / Facility PIC | `{ mt, desc?, target?, needs?, note? }` | WorkOrder WO… (OPEN) | APPROVED \| NO_APPROVAL MT → IN_PROGRESS (WO Created); WO OPEN | Review selesai; approval biaya bila Cost Required; satu WO per request; aset aktif | WO_CREATE |
| `wo.start` | — | Work Order | **TO VERIFY** | Asset / Facility PIC | `{ id }` | WorkOrder | ASSIGNED \| WAITING_PARTS → IN_PROGRESS | Proxy Maintenance PIC (D3); tidak saat menunggu approval biaya tambahan | WO_START |
| `wo.submitResult` | — | Work Order | **TO VERIFY** | Asset / Facility PIC | `{ id, start, finish, work, partsUsed?, service?, result, condition, photos?[], note?, serviceCost? }` | WorkOrder | IN_PROGRESS \| WAITING_PARTS → PENDING_VERIFICATION | Proxy Maintenance PIC (D3); tanggal aktual ≤ hari ini; hasil asli disimpan terpisah | WO_RESULT |
| `wo.verify` | — | Work Order | **TO VERIFY** | Asset / Facility PIC | `{ id, decision: OK\|REWORK, note }` | WorkOrder | PENDING_VERIFICATION → PENDING_CONFIRMATION \| IN_PROGRESS | Catatan wajib untuk rework | WO_VERIFY |
| `wo.confirm` | — | Outlet confirmation | **NEW INTEGRATION REQUIRED** | Supervisor Outlet | `{ id, result: FULL\|PARTIAL\|NOT\|INSPECTED, feedback? }` | WorkOrder | PENDING_CONFIRMATION → READY \| IN_PROGRESS (rework) | Supervisor outlet tempat aset (proxy Outlet, D2); INSPECTED hanya untuk inspeksi | WO_OUTLET_CONFIRM |
| `wo.complete` | — | Work Order | **TO VERIFY** | Asset / Facility PIC | `{ id, note? }` | WO COMPLETED + Asset.history (+ renewal jadwal terkait) | READY → COMPLETED; Cost Verification PENDING \| NO_COST | Hasil + verifikasi + konfirmasi outlet lengkap; tidak menulis kondisi master aset; tidak membuat jurnal (POL-03) | WO_COMPLETE |
| `wo.cancel` | — | Work Order | **TO VERIFY** | Asset / Facility PIC | `{ id, reason }` | WorkOrder | OPEN \| ASSIGNED → CANCELLED | Sebelum pekerjaan dimulai | WO_CANCEL |
| `wo.costInfo` | — | Work Order | **TO VERIFY** | Asset / Facility PIC | `{ id, amount, ref, note? }` | WorkOrder | Cost RETURNED \| PENDING → PENDING | WO selesai; nilai ≥ 0; referensi tagihan wajib | WO_COST_INFO |
| `ms.create` | — | Maintenance Schedule | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ asset, activity, freq, unit: DAYS\|MONTHS, method: ACTUAL\|FIXED, anchor, reminders?, note? }` | MaintenanceSchedule MS-… | — → ACTIVE | Aset aktif; frekuensi bilangan bulat positif; satu jadwal aktif per aset + aktivitas | MS_CREATE |
| `ms.update` | — | Maintenance Schedule | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, activity?, freq?, unit?, method?, next?, reason?, reminders?, note? }` | MaintenanceSchedule | Edit / reschedule (histori disimpan) | Reschedule wajib alasan | MS_UPDATE |
| `ms.setStatus` | — | Maintenance Schedule | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, status: ACTIVE\|INACTIVE\|CANCELLED, reason }` | MaintenanceSchedule | ACTIVE ⇄ INACTIVE → CANCELLED | Aktif hanya untuk aset aktif; alasan wajib | MS_STATUS |
| `asset.register` | — | Asset Management — registrasi pra-pengadaan (belum terverifikasi) | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ name, cat, org, plannedLocation, qty, unit, spec, regDate, aopRef? }` | Asset REGISTERED (kode AST-<ORG>-nnnn) | — → REGISTERED (tanpa nilai, jurnal, penyusutan; bukan aset fisik) | Scope; qty bulat 1–999; tidak duplikat nama Registered di lokasi yang sama | ASSET_REGISTER |
| `asset.complete` | — | Asset Management | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, brand, model, serial, location, condition, warranty, photos[] }` | Asset (info aktual) | REGISTERED (kode tetap) | Serial unik; kondisi dari daftar; foto = file gambar asli (DEMO) | ASSET_COMPLETE |
| `asset.updateMaster` | — | Asset Management — edit master | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, changes{ name\|spec\|brand\|model\|serial\|warranty\|photos\|plannedLocation } }` | Asset | — | Hanya field allow-list; lokasi/kondisi/qty/kategori lewat Transfer/Adjustment; nilai finansial lewat NV-56 | ASSET_MASTER_EDIT (before/after) |
| `aop.create` | — | — (Asset Opname belum ada di HAWK) | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC, Supervisor Outlet | `{ org, date, cat?, pic, note }` | AssetOpname PLANNED | — → PLANNED | Scope; Outlet hanya cabangnya; aset tidak boleh di 2 opname terbuka | ASSET_OPNAME_CREATE |
| `aop.start` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | AssetOpname COUNTING + baseline | PLANNED → COUNTING | Baseline register diambil saat mulai | ASSET_OPNAME_START |
| `aop.save` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, lines[{ physQty, actLocation, actCond }] }` | AssetOpname (draft) | COUNTING | Qty bulat ≥ 0; kosong ≠ 0; tidak ditemukan → lokasi/kondisi kosong | ASSET_OPNAME_COUNT |
| `aop.addUnregistered` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, name, location, qty, cond }` | Baris Unregistered Asset | COUNTING | Bukan registrasi — registrasi hanya setelah verifikasi | ASSET_OPNAME_UNREGISTERED |
| `aop.submit` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, lines? }` | AssetOpname SUBMITTED | COUNTING → SUBMITTED | Semua aset diperiksa lengkap | ASSET_OPNAME_SUBMIT |
| `aop.review` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | AssetOpname INVESTIGATION \| NO_ADJUSTMENT | SUBMITTED → … | — | ASSET_OPNAME_REVIEW |
| `aop.cancel` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, reason }` | AssetOpname CANCELLED | PLANNED/COUNTING → CANCELLED | Alasan wajib | ASSET_OPNAME_CANCEL |
| `aop.requestReason` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, li, note }` | Temuan WAITING_OUTLET | → WAITING_OUTLET | Catatan wajib | ASSET_OPNAME_REQUEST_REASON |
| `aop.outletResponse` | — | — (Outlet Portal belum terhubung) | **NEW INTEGRATION REQUIRED** | Supervisor Outlet | `{ id, li, reason, expl, photos[] }` | Respons Outlet (tidak dapat ditimpa) | WAITING_OUTLET → RESPONSE_RECEIVED | Cabang sendiri; alasan dari daftar; foto = file gambar asli (DEMO); dokumen PDF BLOCKED | ASSET_OPNAME_OUTLET_RESPONSE |
| `aop.recount` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, li, physQty, actLocation, actCond, reason }` | Baris (riwayat recount) | → UNDER_REVIEW | Hasil asli disimpan | ASSET_OPNAME_RECOUNT |
| `aop.resolve` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, li, action NO_ADJUSTMENT\|TRANSFER\|ADJUSTMENT\|REGISTER\|MAINTENANCE\|REVIEW, note, ref? }` | Keputusan review Asset PIC | → RESOLVED \| FOLLOW_UP \| UNDER_REVIEW | Catatan wajib; tidak membuat transaksi otomatis | ASSET_OPNAME_RESOLVE |
| `aop.finalize` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | AssetOpname COMPLETED \| NO_ADJUSTMENT | INVESTIGATION → final | Semua temuan selesai; tindak lanjut transfer/adjustment/registrasi sudah selesai | ASSET_OPNAME_FINALIZE |
| `atr.create` | — | — (Asset Transfer belum ada di HAWK) | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ asset, toOrg, toLocation, date, reason, photos[], aopRef? }` | AssetTransfer DRAFT | — → DRAFT | Aset Active; outlet → outlet; BU sama; satu transfer terbuka per aset; seluruh qty | ASSET_TRANSFER_CREATE |
| `atr.submit` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | AssetTransfer PENDING_APPROVAL | DRAFT/RETURNED → PENDING_APPROVAL | Data aset belum berubah | ASSET_TRANSFER_SUBMIT |
| `atr.cancel` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, reason }` | AssetTransfer CANCELLED | Sebelum barang keluar → CANCELLED | Alasan wajib | ASSET_TRANSFER_CANCEL |
| `atr.confirmOut` | — | — (Outlet Portal belum terhubung) | **NEW INTEGRATION REQUIRED** | Supervisor Outlet | `{ id, note }` | AssetTransfer IN_TRANSIT | APPROVED → IN_TRANSIT | Supervisor outlet asal | ASSET_TRANSFER_OUT |
| `atr.confirmIn` | — | — (Outlet Portal belum terhubung) | **NEW INTEGRATION REQUIRED** | Supervisor Outlet | `{ id, note, issue? }` | AssetTransfer RECEIVED → COMPLETED (lokasi master diperbarui sistem) | IN_TRANSIT → RECEIVED → COMPLETED | Supervisor outlet tujuan; lokasi diperbarui sekali, hanya jika data aset tidak berubah | ASSET_TRANSFER_RECEIVED + LOCATION_UPDATED |
| `aadj.create` | — | — (Asset Adjustment belum ada di HAWK) | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ asset, type IDENTITY\|CONDITION\|LOCATION\|QUANTITY\|CATEGORY, after, reason, notes, photos[], aopRef? }` | AssetAdjustment DRAFT (Before dari master) | — → DRAFT | After ≠ Before; alasan wajib; satu adjustment terbuka per jenis per aset; tidak mengubah nilai finansial | ASSET_ADJ_CREATE |
| `aadj.update` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, after?, reason?, notes?, photos? }` | AssetAdjustment | DRAFT/RETURNED | — | ASSET_ADJ_EDIT |
| `aadj.submit` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | AssetAdjustment PENDING_APPROVAL | DRAFT/RETURNED → PENDING_APPROVAL | Before = master saat ini | ASSET_ADJ_SUBMIT |
| `aadj.cancel` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id, reason }` | AssetAdjustment CANCELLED | DRAFT/RETURNED/APPROVED (belum diterapkan) → CANCELLED | Alasan wajib | ASSET_ADJ_CANCEL |
| `aadj.apply` | — | — | **NEW INTEGRATION REQUIRED** | Asset / Facility PIC | `{ id }` | AssetAdjustment APPLIED + Asset master | APPROVED · NOT_APPLIED → APPLIED | Sudah approved; sekali; master masih = Before (jika tidak → CONFLICT); tidak mengubah nilai finansial | ASSET_ADJ_APPLIED |

## Modul I/H

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `mt.approveCost` | — | Accounting approval | **NEW INTEGRATION REQUIRED** | Finance / Accounting | `{ id, decision: APPROVE\|RETURN\|REJECT, note }` | MaintenanceRequest | PENDING_APPROVAL → APPROVED \| ASSESSMENT (return) \| REJECTED | Hanya Asri (U-FIN) / Meli (U-GAS); bukan pengaju / reviewer; hanya Cost Required (POL-02) | MAINT_COST_APPROVAL |
| `wo.verifyCost` | — | Accounting | **NEW INTEGRATION REQUIRED** | Finance / Accounting | `{ id, decision: VERIFY\|NO_COST\|RETURN, serviceCost?, ref?, note? }` | WorkOrder (+ Journal MAINTENANCE_EXPENSE PENDING_REVIEW bila jasa > 0) | Cost PENDING → VERIFIED \| NO_COST \| RETURNED | Hanya Asri / Meli; setelah selesai fisik; suku cadang dari jurnal pemakaian MRF (tidak dijurnal ulang); tanggal selesai asli tidak berubah | WO_COST_VERIFY |
| `asset.capitalize` | `asset.register` | Asset Management | **TO VERIFY** | Finance / Accounting, Asset / Facility PIC | `{ name, cat, org, cost, life, source } \| { id (aset REGISTERED, NV53-001 D8), cost, life, source }` | Asset + Journal kapitalisasi | — → ACTIVE | Nilai > batas kapitalisasi (kebijakan) | ASSET_CAPITALIZE |
| `asset.dispose` | — | Asset Management | **TO VERIFY** | Asset / Facility PIC, Finance / Accounting, Owner / Eksekutif | `{ id, step REQUEST\|APPROVE, reason }` | Asset + Journal disposal | ACTIVE → PENDING_DISPOSAL → DISPOSED | Approve oleh Finance/Owner | ASSET_DISPOSAL |
| `atr.decide` | — | — (approval Accounting) | **NEW INTEGRATION REQUIRED** | Finance / Accounting | `{ id, decision APPROVE\|RETURN\|REJECT, note }` | AssetTransfer | PENDING_APPROVAL → APPROVED \| RETURNED \| REJECTED | Hanya Asri / Meli; bukan pembuat; catatan wajib return/reject | ASSET_TRANSFER_APPROVAL |
| `aadj.decide` | — | — (approval Accounting) | **NEW INTEGRATION REQUIRED** | Finance / Accounting | `{ id, decision APPROVE\|RETURN\|REJECT, note }` | AssetAdjustment | PENDING_APPROVAL → APPROVED \| RETURNED \| REJECTED | Hanya Asri / Meli; bukan pembuat; catatan wajib return/reject | ASSET_ADJ_APPROVAL |

## Modul I/F

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `wo.assign` | — | Purchasing | **NEW INTEGRATION REQUIRED** | Purchasing | `{ id, vendor: SUP-…\|INTERNAL, name?, plan?, note? }` | WorkOrder | OPEN \| ASSIGNED → ASSIGNED | Vendor dari master supplier aktif atau teknisi internal; tidak membuat supplier / user baru (D4) | WO_ASSIGN |

## Modul I/E

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `wo.requestPart` | — | Work Order → Purchase Request | **TO VERIFY** | Asset / Facility PIC | `{ id, item, qty }` | { wo, mrf } | WO → WAITING_PARTS; MRF NON_ROUTINE SUBMITTED | WO berjalan; request No Cost wajib reassessment dulu; fulfillment lewat rantai MRF / stock issue / PO yang ada | WO_PART_REQUEST |

## Modul J

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `ai.insights` (baca) | `intelligence.getSourceLinkedInsights` | Analytics (menu utama HAWK) — sumber data saja | **UI-ONLY SIMULATION** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ scope, role, asOf }` | Insight[] { kind FACT\|METRIC\|FORECAST\|HYPOTHESIS\|RECOMMENDATION, finding, evidence[], source, asOf, impact, recommendation, owner } | Read-only | — | AI_INSIGHT_VIEWED (opsional) |
| `ai.scenario` (baca) | — | — | **UI-ONLY SIMULATION** | Owner / Eksekutif, BU Manager, Finance / Accounting | `{ drivers{} }` | Forecast[] | Read-only | — | — |
| `insight.act` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC | `{ id, action ACKNOWLEDGE\|ASSIGN\|DONE\|DISMISS, note, owner }` | InsightState | OPEN → ACKNOWLEDGED → ASSIGNED → DONE \| DISMISSED | Alasan wajib untuk DISMISS; AI tidak mengeksekusi aksi | AI_RECOMMENDATION_ACTION |

## Modul K

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `flow.sync` | — | Riwayat status dokumen PR/PO/Transfer/Receiving (TO VERIFY — perlu event/timestamp per tahap) | **TO VERIFY** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ }` | FlowIssue[] (SLA dievaluasi ulang) | Otomatis setelah setiap operasi | Satu isu per masalah (kunci MRF\|dokumen\|tahap); jatuh tempo asli tidak pernah ditimpa | FLOW_ISSUE_OPENED / AUTO_RESOLVE |
| `flow.review` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ id, note? }` | FlowIssue | Status tetap; tercatat ditinjau | — | FLOW_REVIEW |
| `flow.assign` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Purchasing, Gudang / Receiving, Finance / Accounting, Supervisor Outlet, Asset / Facility PIC | `{ id, user }` | FlowIssue | OPEN → IN_PROGRESS | Manajer atau PIC tahap | FLOW_ASSIGN |
| `flow.requestUpdate` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Purchasing, Gudang / Receiving, Finance / Accounting | `{ id, note }` | FlowIssue | → IN_PROGRESS | Pesan wajib | FLOW_REQUEST_UPDATE |
| `flow.escalate` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Purchasing, Gudang / Receiving, Finance / Accounting | `{ id, note }` | FlowIssue | → ESCALATED (tingkat +1 sesuai kebijakan SLA) | Alasan wajib; maksimum tingkat kebijakan | FLOW_ESCALATE |
| `flow.recordReason` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ id, code, note, evidence? }` | FlowIssue | Alasan tercatat (bukan penilaian individu) | Kategori dari daftar; penjelasan ≥ 5 karakter; PIC atau manajer | FLOW_DELAY_REASON |
| `flow.changeEta` | — | Purchase Order — field tanggal kirim (TO VERIFY apakah HAWK menyimpan riwayat revisi) | **TO VERIFY** | Purchasing, Owner / Eksekutif, BU Manager, Head of Division | `{ po, eta, reason, code? }` | PO (eta + etaHistory; promised tetap) | Isu terkait → MONITORING | PO SENT/PARTIAL; ETA ≥ hari ini; alasan wajib; tanggal janji asli tidak diubah | PO_ETA_REVISED |
| `flow.resolve` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ id, note }` | FlowIssue RESOLVED | → RESOLVED (riwayat SLA tetap) | Alasan wajib bila tidak otomatis; catatan penyelesaian | FLOW_RESOLVE |
| `flow.updateSla` | — | — | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, System Administrator, BU Manager | `{ id, hours?, warn?, active?, note }` | SlaPolicy v(n+1) | Versi baru berlaku untuk evaluasi berikutnya; jatuh tempo isu lama tidak ditimpa | Jam 1–720; ambang 0–1; alasan wajib | SLA_POLICY_CHANGE (before/after) |
| `flow.setWeights` | — | — | **UI-ONLY SIMULATION** | Owner / Eksekutif, System Administrator | `{ weights{onTime,activeSla,p90,data}, note }` | FlowConfig v(n+1) | — | Total 100%; alasan wajib | PFHI_WEIGHTS_CHANGE |
| `demo.advanceClock` | — | — (hanya demo) | **UI-ONLY SIMULATION** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ hours }` | { now } | Jam demo maju | 1–240 jam | DEMO_CLOCK |

## Modul DX

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `dx.start` | — | — (Demo Experience Center — hanya sandbox demo) | **UI-ONLY SIMULATION** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ scenario }` | state.dx | Mulai skenario terpandu pada data demo yang baru di-reset | ID skenario terdaftar | DX_START |
| `dx.step` | — | — (hasil uji demo, bukan transaksi HAWK) | **UI-ONLY SIMULATION** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ step, result DONE\|REVIEWED\|BLOCKED, note? }` | state.dx.steps[step] | Catat hasil langkah tutorial | Langkah ada di skenario aktif | DX_STEP |
| `dx.verdict` | — | — (laporan UAT demo) | **UI-ONLY SIMULATION** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ verdict PASS\|FAIL\|BLOCKED, note }` | state.dx.verdict | Catat hasil uji skenario | FAIL/BLOCKED wajib catatan | DX_VERDICT |

## Modul D/J

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `budget.getPerformanceCube` (baca) | — | Budget 7P + GL/AP + MRF/PO + Inventory (agregasi baca) — belum ada di HAWK v2.11.6 | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Finance / Accounting | `{ fy, per, bu?, loc?, div?, dept?, p?, sub?, cls?, stream?, view? }` | { asOf, totals{original,revised,actual,commitment,available,forecast}, rows[] } | Read-only | Lingkup data difilter server per akun (BU / divisi / outlet / stewardship) | — (baca) |
| `report.export7P` | — | — (export server dengan logging) | **NEW INTEGRATION REQUIRED** | Owner / Eksekutif, BU Manager, Head of Division, Finance / Accounting | `{ filters, format: xlsx\|pdf }` | { rows, total, format } | File dibuat untuk lingkup & filter aktif | Hanya data dalam lingkup akun; payroll tidak per individu; Supervisor/Staff tidak boleh export | EXPORT_7P (user, role, lingkup, periode, filter, jumlah baris) |

## Modul H/J

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `finance.getAuthorizedRevenueProfit` (baca) | — | GL pendapatan & laba — TO VERIFY | **TO VERIFY** | Owner / Eksekutif, BU Manager, Finance / Accounting | `{ fy, per, bu?, loc? }` | { revenue, profit } atau N/A + alasan | Read-only | Konsolidasi mengeliminasi transaksi antar-BU; Office tanpa pendapatan langsung = N/A | — |

## Modul A/B

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `audit.list` (baca) | — | Riwayat (ikon jam di toolbar HAWK) | **TO VERIFY** | System Administrator, Owner / Eksekutif, Finance / Accounting | `{ ref?, user?, from?, to? }` | AuditEvent[] | Read-only | — | — |

## Modul A

| Operasi | Hook paket Owner | Modul HAWK existing | Status | Role | Input | Output | Transisi | Validasi | Audit |
|---|---|---|---|---|---|---|---|---|---|
| `search.global` (baca) | — | Purchases › FIND tab | **TO VERIFY** | Owner / Eksekutif, BU Manager, Head of Division, Supervisor Outlet, Staff / Therapist / Housekeeping, Purchasing, Gudang / Receiving, Finance / Accounting, Asset / Facility PIC, System Administrator | `{ q }` | SearchHit[] { type, id, title, status } | Read-only | Hasil difilter hak akses di server | — |

