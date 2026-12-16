# NP F7-NV05 · Slip Gaji & Status Pembayaran (Mode Demo)

## v1.0 · View & Download Payslip Enhancement (2026-12-15)

PIC: Made Gunarsa (Manager HRD). Audit read-only di `main` 5085f36: `/mnt/project-files/hrd/f7-nv05-payslip/AUDIT-NP-HAWK-HRD-F7-NV05-v1.0.md`.
Keputusan Owner (2026-12-15): **T1 + semua default** (N1–N4, D1–D10).

### Yang dibangun
- **Sumber data = batch NV04 per Legal Entity** (`PAY-<kode LE>-<YYMM>-01`, periode 26–25). Payroll tidak dihitung ulang: slip memakai baris batch NV04, dan **snapshot Locked** untuk slip final.
- Halaman lama (batch kalender `PAY-2610-01` / `PAY-2611-01`) tetap utuh dan dibuka lewat `#hrd-pay-slip?view=legacy`. Tautan lama `?period=…`, `?emp=…&period=…`, dan `?emp=…` tanpa `le` tetap membuka halaman lama. Reset di halaman lama tetap di halaman lama. NV01 Dashboard, NV07 Laporan, dan NV08 Handoff tidak diubah.
- Subtitle: "Pengelolaan slip gaji dan monitoring pembayaran karyawan."
- Filter `[Bulan] [Tahun] [Business Unit] [Legal Entity] [Status Bayar] [Search] [Reset]`:
  - Legal Entity bergantung pada Business Unit. Untuk BU Jaens Spa pilihannya: All Legal Entity, Ubud, Shanti, Triloka, Bisma.
  - Legal Entity atau BU tanpa relevansi payroll pada periode itu tidak ditawarkan, misalnya Jaens Academy (memakai aturan relevansi NV04).
- **4 Summary Card**: Total Slip, Belum Siap, Siap Bayar, Sudah Bayar.
  - Kartu mengikuti periode, BU, dan LE. Kartu tidak berubah karena Search atau Status Bayar.
  - Status Sebagian dan Gagal dihitung di kartu Siap Bayar dengan catatan "termasuk n Sebagian · n Gagal" (N3).
  - Slip dihitung satu kali per Employee ID per batch.
- **Daftar Slip Gaji**:
  - Kolom: Nama Karyawan (Employee ID di bawahnya, beserta penanda Resign), Legal Entity (Batch ID dan status payroll), Bruto, Potongan, Take-home Pay, Status Bayar (dengan referensi BANK-), dan Aksi ⋮.
  - Baris TOTAL ada di akhir tabel.
  - Field Outlet tidak dihapus dari model. Outlet tampil di detail dan di payslip.
- **Aksi ⋮** berisi Lihat Payslip (ikon mata) dan Download Payslip (ikon unduh). Tidak ada Edit, Delete, Approval, atau ubah status.
- **Klik nama** membuka Detail Administrasi Payroll (internal HRD):
  - Identitas, jabatan, outlet, LE pemberi kerja, BU, periode, Batch ID, dan hari aktif.
  - Status payroll dan status bayar.
  - Komponen beserta **sumber/bukti**, total, dan THP dengan cek rekonsiliasi.
  - Versi aturan ditampilkan sebagai "tidak tersimpan di snapshot NV04" (D9).
- **Lihat Payslip** (dialog):
  - Tata letak dokumen formal sama dengan PDF: putih, hitam, dan emas. Header memuat wordmark JAENS, LE, badan hukum (placeholder), SLIP GAJI/PAYSLIP, dan periode.
  - Bagian identitas, Pendapatan, Potongan, dan Take-home Pay ditonjolkan. Footer: Confidential · Human Growth Department · Generated electronically by HAWK ERP.
  - Tidak ada tanda tangan.
  - Sebelum Locked, dialog memakai watermark **"PREVIEW — BUKAN SLIP GAJI FINAL"**.
- **Download Payslip (PDF)**:
  - Hanya untuk payroll Locked yang memiliki snapshot. PDF 1.4, A4 portrait, font standar Helvetica (WinAnsi), **tanpa library baru**.
  - Nama file `Payslip_[Nama]_[EmployeeID]_[YYYY-MM].pdf`. Karakter tidak valid diganti `_`.
  - Sebelum Locked, tombol nonaktif dengan pesan "Payslip final dapat didownload setelah payroll dikunci oleh HR Manager."
- **Download Massal (ZIP)**:
  - Wajib memilih satu Legal Entity. Isinya seluruh slip final dalam batch itu dan tidak mengikuti Search atau Status Bayar (D6).
  - Dialog konfirmasi menampilkan LE, periode, Batch ID, status, jumlah payslip, jumlah yang tidak memenuhi syarat, dan nama file.
  - ZIP dibuat dengan `HLX.zip` (export.js tidak diubah). Contoh nama file: `Payslip_Jaens_Spa_Shanti_2026-11.zip`.
- **Status bayar NV04** (N2) memakai `pay-mark` yang sudah ada dengan aturan yang sama: Manager HRD, hanya payroll Locked, dan referensi `BANK-…`. Pencatatan dilakukan di Detail Administrasi.
  - Lihat dan Download tidak pernah mengubah status payroll maupun status bayar.
  - Locked tidak otomatis berarti Sudah Bayar.
- **Validasi di model** (bukan hanya tombol): `HR7.nv05List`, `HR7.nv05Payslip`, `HR7.nv05Bulk` memeriksa:
  - role Manager HRD,
  - Legal Entity, periode, dan Batch ID,
  - format Employee ID dan keanggotaan di batch,
  - snapshot wajib ada untuk payroll Locked (tanpa fallback ke data terkini),
  - konsistensi nominal (Σ komponen = total, THP = Bruto − Potongan; bila tidak konsisten, penerbitan dihentikan),
  - nama file ZIP tidak boleh duplikat.
- **Log aktivitas** (`nv05-log`, audit existing) mencatat lihat, PDF, dan ZIP beserta user, Employee ID, Batch ID, LE ID, periode, dan format. Log **tidak menyimpan nominal**.
- **Komponen Rp0** disembunyikan di payslip kecuali Gaji Pokok. Komponen "Data tidak tersedia" tetap tampil (D5).
- BPJS porsi perusahaan tidak masuk payslip. Prorata tampil sebagai "hari aktif x/y", bukan pendapatan.
- Slip tidak tetap (Insentif pelatih Hot Stone · SLP-NT-2611-01) tetap sebagai label yang sudah ada dan tidak masuk payslip reguler atau ZIP (D8).
- **Demo Center (N4)**: skenario opsional "Slip gaji & payslip November 2026". Isinya: Shanti Locked dengan 6 Sudah Bayar, 1 Sebagian, dan 1 Gagal (referensi BANK-DEMO), Bisma Approved, dan Triloka Draft. Data default tidak berubah.

### File
- `hawk-live/hrd-f7-model.js`: `nv05List`, `nv05Payslip`, `nv05Bulk`, `NV05_PAY`, perluasan `pay-mark` untuk batch NV04 (`input.le`), dan aksi `nv05-log`.
- `hawk-live/hrd-f7.js`: `slips()` baru (NV05 v1.0), `legacySlips()` (halaman lama), `slpDetail`, `slpDoc`, penulis PDF `slpPdfBytes`, ZIP, dialog, dan subtitle.
- `hawk-live/hrd-dx.js`: skenario N4. `hawk-live/style.css`: blok `.slp-*`.
- `tests/hawk-live/hrd-f7-payslip.e2e.js` (baru). `tests/hawk-live/hrd-dx.e2e.js`: 6 skenario + cek N4.

### Pengujian
`tests/hawk-live/hrd-f7-payslip.e2e.js` mencakup TC-01–TC-50 beserta cek tambahan (log, N2, responsif, console).
- PDF diperiksa dengan parser independen poppler (`pdfinfo`, `pdftotext`).
- ZIP diperiksa dengan `zipfile` Python: testzip dan isi tiap PDF.
- TC-48 (JAENS Mobile) dan TC-50 (environment) diverifikasi dengan dua cara: diff file (tidak ada file mobile) dan tidak adanya request jaringan non-GET atau eksternal.

### Pending decision (default demo; jawaban PIC belum ada)
- D1: nama resmi badan hukum (placeholder).
- D2: logo resmi (wordmark teks).
- D3: role (Manager HRD saja).
- D4: A4 portrait.
- D5: Rp0 disembunyikan.
- D6: cakupan ZIP.
- D7: multi-batch (tidak terjadi di NV04).
- D8: slip tidak tetap.
- D9: versi aturan tidak ada di snapshot.
- D10: PDF tanpa library.
- N2: kewenangan pencatatan status bayar tetap Manager HRD. Konfirmasi mekanisme Finance (Handoff NV08 masih memakai batch kalender).

### Batasan
- Validasi akses berjalan di model browser (Demo Mode).
- HAWK-RnD belum memiliki payroll engine, Master Legal Entity, maupun penyimpanan payslip.
- Karakter di luar WinAnsi pada PDF diganti `?`.
- JAENS Mobile, email, dan WhatsApp berada di luar scope.
