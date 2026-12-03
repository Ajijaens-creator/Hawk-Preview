# NP F7-NV04 · Proses Payroll Periode per Business Unit (Mode Demo)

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
