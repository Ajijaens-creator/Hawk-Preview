# NP F7-NV04 · Proses Payroll Periode (Mode Demo)

## Revisi v1.1 · Payroll per Legal Entity (2026-12-03)

Audit read-only: https://claude.ai/artifact/H6CmTwkvufi5Z7maE9L31M. Keputusan Owner: **Legal Entity simulasi di lapisan demo NV04 + T1**.

### Yang dibangun
- Dasar batch = Legal Entity (badan hukum pemberi kerja). Batch ID `PAY-<kode LE>-<YYMM>-01` (mis. `PAY-UBD-2611-01`). Satu batch utama per Legal Entity per periode; duplikasi ditolak.
- Legal Entity **simulasi** di `f7.nv04.le` (bukan Master Data; Master Legal Entity belum ada di HAWK-Preview maupun backend HAWK-RnD). Nama = placeholder: Jaens Spa Ubud/Shanti/Triloka/Bisma (Badan Hukum Ubud/Shanti/Triloka/Bisma), 1 LE simulasi untuk Jaens Academy, Care Estate, J Fresh, Jaens Production, Corporate.
- Pemetaan pemberi kerja per Employee ID (`f7.nv04.emp`), dibuat sekali dari lokasi kontrak awal (penempatan pertama). Pindah outlet sesudahnya tidak mengubah pemberi kerja (contoh EMP-0007: pemberi kerja Ubud, home outlet Shanti sejak 1 Okt 2026). Karyawan tanpa pemetaan ditampilkan sebagai "Perlu Verifikasi", tidak masuk batch mana pun.
- Halaman utama: subtitle "Pengelolaan penggajian berdasarkan Legal Entity dan periode payroll.", 4 kartu dinamis (Business Unit, Legal Entity, Payroll Dibuat, Payroll Locked), tabel "Payroll per Legal Entity – [Bulan Tahun]" dengan Expand/Collapse untuk BU yang punya >1 Legal Entity (progres "x/y Payroll Dibuat"), checkbox "Tampilkan Semua Business Unit" + info jumlah BU disembunyikan, histori batch v1.0 read-only.
- Auto hide (umum, tanpa aturan nama unit): Legal Entity tampil bila punya karyawan berhak payroll, batch/histori periode ini, atau kewajibannya belum bisa dipastikan (Perlu Verifikasi). Disembunyikan hanya bila terverifikasi tanpa kewajiban dan tanpa batch. Jaens Academy (status kewajiban "terverifikasi tanpa payroll", demo) hidden default dan otomatis tampil bila punya karyawan berhak payroll.
- Generate: hanya Legal Entity aktif, pemetaan terverifikasi, punya karyawan berhak, belum punya batch. Modal menampilkan Business Unit terkait.
- Detail per Legal Entity: header BU + LE + Batch ID + periode + status, switcher LE, kartu/rekap/sumber/anomali hanya batch LE tersebut. Dialog Approve/Lock memuat LE, BU, periode, Batch ID, jumlah karyawan, THP.
- Sumber data + "Master Legal Entity" (Simulasi) dan "Pemetaan Legal Entity". Anomali baru: Critical (pemetaan belum ada, LE karyawan tidak sesuai batch, pindah badan hukum dalam periode, identitas LE tidak valid, potensi duplikasi pembayaran lintas LE), Warning (kewajiban pada LE nonaktif, potensi duplikasi dengan batch v1.0). Critical memblokir validasi, approval, dan lock.
- Snapshot menyimpan Legal Entity (ID, nama, badan hukum) dan Business Unit saat lock.
- Batch v1.0 per Business Unit (tanpa field `le`) dipertahankan read-only; URL `?bu=` diarahkan ke penjelasan.

### Pending decision (default demo)
1 Nama resmi badan hukum (placeholder) · 2 LE untuk BU lain (simulasi, Care Estate/J Fresh/Jaens Production = Perlu Verifikasi) · 3 Master Legal Entity (tidak dibuat) · 4 Pemetaan LE di Master Karyawan (sintetis di overlay NV04) · 5 Kewajiban payroll Jaens Academy (demo: tanpa payroll) · 6 Pindah badan hukum dalam periode (tidak didukung; Critical) · 7–8 Pembebanan biaya & intercompany (di luar scope) · 9 Handoff Finance per LE (NV08 tetap batch lama) · 10 Batch v1.0 (histori read-only + Warning) · 11–13 Supplementary, Unlock, koreksi pascabayar (di luar scope) · 14 Override komponen otomatis (tidak) · 15 Klasifikasi anomali (default demo) · 16 Bulk/Import/Export/Comparison (di luar scope).

### Pengujian v1.1
`tests/hawk-live/hrd-f7-process.e2e.js` (ditulis ulang untuk v1.1): **70/70 lulus** (TC-01–TC-51 + regresi v1.0: input tidak valid, Batal, rekap, sumber, histori, legacy, RBAC, mobile, console). Regresi: hrd-f7 47/47, hrd-f7-commission 49/49, hrd-f7-components 60/60, hrd-f7-model 58/58, hrd-journey 19/19 + 29/29, hrd-dx 27/27, hrd-accounts 32/32, hrd-mobile 40/40, hrd-payroll-search 28/28, hrd-nav 12/12, hrd-f8 54/54, hrd-f8-model 49/49, hrd-model 30/30, hrd-unpaid-leave 29/29, hrd-employee-dashboard 54/54, design-lock 17/17, portal-dx lulus, npm test lulus, build lulus.

**BLOCKED / tidak diuji:** nama & data badan hukum aktual, pemetaan pemberi kerja aktual, pindah badan hukum dalam periode (hanya dideteksi sebagai Critical), Slip & Pembayaran / Handoff Finance per Legal Entity (NP terpisah), backend HAWK-RnD.

Screenshot bukti: `/mnt/project-files/hrd/f7-nv04-v11/` (NV04-00 before v1.0, NV04-01–NV04-15 after; data sintetis).

---

## v1.0 · Payroll per Business Unit (catatan asli)

PIC: Made Gunarsa (Manager HRD) · Owner: Aji · Scope: HAWK-Preview saja, Mode Demo. Route `#hrd-pay-process`.

## Keputusan Owner (2026-12-03)
- **D1**: NV04 dibangun sebagai lapisan demo terpisah (`f7.nv04`, satu batch per Business Unit per periode). Batch lama `PAY-YYMM-01` (kalender), `slip()`, NV05 Slip & Pembayaran, NV07, NV08 Handoff Finance **tidak diubah**.
- **D2**: Periode **26 bulan sebelumnya s.d. 25 bulan berjalan** berlaku untuk NV04 Demo saja. Batch lama tetap bulan kalender (keputusan 2026-11-23 tetap berlaku untuk alur lama).
- T1 disetujui. Alur lama tetap bisa dibuka di `#hrd-pay-process?view=legacy` (Demo Center dan tes lama diarahkan ke sana).

## Yang dibangun
- **Halaman utama**: judul "Proses Payroll Periode", subtitle NP, indikator DEMO MODE / DATA DEMO / SIMULASI. Filter Bulan & Tahun dengan rentang 26–25 (termasuk pergantian tahun). Tiga kartu: Business Unit, Payroll Dibuat, Payroll Locked. Tabel Business Unit | Status Payroll | Aksi (Detail). Tidak ada tombol Tambah Business Unit.
- **Generate Payroll** (modal): Periode, Rentang (read-only), Business Unit, Batal, Generate Draf. Unit yang sudah punya batch di periode itu dinonaktifkan; model menolak batch ganda. Unit nonaktif tidak bisa di-generate.
- **Daftar BU mengikuti Master (ID-based)**: 6 unit demo (ENT-SPA, ENT-ACD, ENT-CARE, ENT-JFR, ENT-PRD, ENT-HQ), unit aktif tanpa karyawan tetap tampil, unit nonaktif hanya tampil bila punya histori di periode itu, ganti nama tidak mengubah identitas batch (`PAY-<BU ID>-<YYMM>`).
- **Detail "Proses Payroll – [BU]"**: switcher BU, header (BU, Batch ID, periode, rentang, status), 4 kartu (Total Karyawan, Total Bruto, Total Potongan, Take-home Pay), progres 5 langkah (langkah terakhir Approve dan Lock terpisah). Status: Belum Dibuat → Draft → Sumber Ditarik → Validated → Reviewed → Approved → Locked.
- **Sumber Data** (6): Master Karyawan, Master Business Unit, Komponen & Aturan Payroll, Kehadiran & Lembur, Rekonsiliasi Komisi POS (NV03), Kontrak & Penempatan. Status nyata: Belum Ditarik / Data Tersedia / Sebagian / Data Unavailable. Sumber yang tidak tersedia tidak dianggap nol.
- **Validasi Anomali** (Critical/Warning), Review, dialog Approve dan Lock dengan teks konfirmasi NP. Perubahan nominal setelah Validated/Reviewed menggugurkan status kembali ke Sumber Ditarik.
- **Lock** menyimpan snapshot (baris, total, sumber, anomali, approver, pelaksana lock). Setelah Locked semua komponen read-only; perubahan master/sumber tidak mengubah snapshot. Locked bukan Paid.
- **Rekap Payroll Karyawan**: search, filter All Status / Active / Resign, kolom Nama Karyawan, Jabatan, Outlet, Status, Bruto, Potongan, Take-home Pay + baris TOTAL yang mengikuti filter (kartu tetap seluruh batch).
- **Detail karyawan**: komponen pendapatan & potongan, prorata, catatan resign, input fleksibel (Tunjangan Transport, Tunjangan Makan, Incentive, Commission, Bonus Kerja, Cicilan Kasbon, Cicilan Koperasi, Denda Meeting) dengan Batal / Simpan Perubahan. Nominal harus bilangan bulat ≥ 0. Input read-only setelah Approved.
- Histori payroll dan snapshot tampil di halaman detail.

## Aturan perhitungan (simulasi, TO VERIFY)
- Karyawan masuk batch berdasarkan penempatan (entity) di periode, join ≤ akhir periode dan resign ≥ awal periode. Daftar karyawan dibekukan saat generate.
- Prorata = hari aktif ÷ hari periode (RUL-PRO), untuk karyawan baru dan resign. Contoh: resign 13 Nov → 19/31 hari.
- Gaji Pokok = gaji dasar existing × prorata. Tunjangan Jabatan Rp500.000 × prorata untuk supervisor/manager (konstanta demo). Transport & Makan default ½ RUL-TUNJ × prorata.
- Komisi dari NV03 (`recon`), bertanda Data Unavailable bila tidak ada. Lembur dari antrian F2 yang disetujui × base/173 × RUL-LBR.
- BPJS TK 3% gaji pokok, BPJS KS 1% (maks dasar Rp12 jt), PPh 21 memakai `pphRate` existing. BPJS & PPh tetap otomatis (tidak bisa di-input).
- Data simulasi siklus karyawan: EMP-0016 resign 2026-11-13, EMP-0026 resign 2026-10-20, EMP-0130 join 2026-11-03.

## Pending Decision (default demo yang dipakai)
| Kode | Pertanyaan | Default demo |
|---|---|---|
| P-BU | Master Business Unit aktual | 6 unit demo; ENT-SPA & ENT-HQ dari master existing, 4 lainnya simulasi |
| P-PRO | Formula prorata resign/join | Hari aktif ÷ hari periode (RUL-PRO) |
| P-RES | Hak penggajian karyawan resign | Dibayar sampai tanggal resign pada periode berjalan |
| P-MUT | Mutasi antar Business Unit | BU dari penempatan di akhir periode |
| P-OVR | Override BPJS/PPh | Tidak; tetap otomatis |
| P-ANO | Klasifikasi anomali | Critical: gaji pokok/komisi belum tersedia. Warning: POS sebagian, lembur belum divalidasi, kehadiran sebagian, selisih > 20% vs THP roster, prorata |
| P-SUP | Supervisor/approver per BU | Manager HRD untuk semua BU |
| P-HO | Handoff Finance dari batch per BU | Belum; NV08 tetap membaca batch lama |
| P-ACC | Akses | Hanya role `hrd` (Manager HRD) |

## Di luar scope (tidak dibuat)
Payroll Comparison, Bulk Input, Import/Export Excel, Unlock, koreksi setelah pembayaran, status Paid.

## Tidak diubah
Batch lama `PAY-YYMM-01`, `batchOf()`/`batchLines()`, `slip()`, NV05, NV07, NV08, F8, RULES0, database, API, RBAC, HAWK-RnD, Production. Data disimpan di state demo `f7.nv04` (localStorage browser).

## Pengujian
`tests/hawk-live/hrd-f7-process.e2e.js`: **66/66 lulus** (TC-01 s.d. TC-54 plus RBAC halaman, alur lama `?view=legacy`, mobile 390 px, tanpa error console). Semua TC dijalankan di browser lokal (Playwright) terhadap Mode Demo.

Regresi: hrd-f7 47/47, hrd-f7-commission 49/49, hrd-f7-components 60/60, hrd-f7-model 58/58, hrd-journey e2e 19/19, hrd-journey model 29/29, hrd-dx 27/27, hrd-accounts 32/32, hrd-mobile 40/40, hrd-payroll-search 28/28, hrd-nav 12/12, hrd-f8 54/54, hrd-f8-model 49/49, hrd-model 30/30, hrd-unpaid-leave 29/29, hrd-employee-dashboard 54/54, design-lock 17/17, portal-dx lulus, `npm test` lulus, build lulus.

**Tidak diuji / BLOCKED**: data payroll aktual, tarif & formula aktual (P-PRO, P-OVR), mutasi antar BU aktual (P-MUT), integrasi Handoff Finance per BU (P-HO), backend HAWK-RnD (tidak ada BU/lock/snapshot di `HrdPayrollCreateSalary`). Deployment preview belum diverifikasi sebelum merge.

## Keterbatasan diketahui
- Banyak Warning "selisih > 20% vs THP roster" dan "Komisi POS sebagian" karena data POS demo hanya 7–13 Nov 2026. Ini sengaja ditampilkan apa adanya.
- Periode Desember 2026 menghasilkan anomali Critical (komisi belum tersedia), sehingga tidak bisa direview/approve. Ini perilaku yang diharapkan.
- Simulasi tambah/ganti nama/nonaktif BU hanya ada di model dan tes (aksi `nv04-bu-sim`), tidak ada tombolnya di UI.

Bukti screenshot: `NV04-01` s.d. `NV04-14` (data sintetis).

## Revisi v1.2 – Payroll Export per Legal Entity (DEMO MODE · T1 Owner 2026-12-07)

Audit read-only: main `313087c`. Keputusan D1–D10 memakai default usulan (dipilih Owner bersama T1); jawaban PIC Made Gunarsa dapat mengubahnya.

- **Lokasi:** HRD → Payroll → Proses Payroll → Detail Legal Entity → kartu *Rekap Payroll Karyawan*, kanan atas: **[Copy] [CSV] [Export Excel]**. Tidak ada export global (D1, D2).
- **Sumber data:** `HR7.nv04ExportData(hr, role, { le, month, year, batch })` di `hrd-f7-model.js`. Membaca batch Legal Entity ID × periode × Batch ID (snapshot bila Locked), bukan baris tabel layar, sehingga search/filter tidak membatasi export (D6). Tidak menghitung ulang payroll.
- **Validasi sebelum file dibentuk:** role `hrd` saja (D7, tanpa izin baru); Legal Entity, periode, dan Batch ID harus cocok; status Locked wajib punya snapshot; isolasi (tanpa karyawan di luar batch / ganda); konsistensi (rincian komponen = Bruto/Potongan/THP per baris dan total; signature Reviewed/Approved). Gagal → export dihentikan dengan pesan.
- **Komponen dinamis:** kolom dari Payroll Component ID yang ada di batch/snapshot, pendapatan dan potongan terpisah (D3). Prorata = kolom informasi "Hari Aktif / Hari Periode (Prorata)" (D9).
- **CSV:** satu tabel, UTF-8 BOM, kolom identitas (Legal Entity ID, Legal Entity, Payroll Batch ID, Periode Payroll, Status Payroll) di setiap baris, baris TOTAL, angka numerik, teks berisiko formula diawali `'`.
- **Copy:** TSV yang sama dengan CSV ke clipboard (fallback `execCommand`), pesan berhasil/gagal.
- **Excel:** workbook .xlsx asli (ZIP + SpreadsheetML, `HLX.zip`/`HLX.download` dari `export.js`; `export.js` tidak diubah, tanpa library baru). Sheet *Payroll Detail* (header laporan, pita Identitas/Pendapatan/Potongan, header hitam font putih + garis gold, Rupiah, Employee ID teks, freeze pane, auto filter, TOTAL tebal) dan *Payroll Summary* (D4).
- **Status (D5, D10):** tersedia Draft s/d Locked; Belum Dibuat = tombol nonaktif + info. Nama file `Payroll_<LE>_<YYYY-MM>_<STATUS>`: Draft/Sumber Ditarik/Validated → `DRAFT`, lalu `REVIEWED`, `APPROVED`, `LOCKED`. Export tidak mengubah status.
- **Input belum disimpan:** dialog peringatan; export memakai data tersimpan.
- **Log (D8):** aksi `nv04-export` menulis audit log demo (user, LE ID, Batch ID, periode, status, format, waktu, jumlah karyawan) tanpa nominal.
- **Uji:** `tests/hawk-live/hrd-f7-export.e2e.js` (51 cek; .xlsx dibaca ulang dengan openpyxl via `tests/hawk-live/fixtures/xlsx-inspect.py`).
- **Batasan:** nama badan hukum masih placeholder (keputusan v1.1 #1). Validasi akses berjalan di model browser (Demo Mode); backend nyata butuh endpoint dan izin export sendiri.
