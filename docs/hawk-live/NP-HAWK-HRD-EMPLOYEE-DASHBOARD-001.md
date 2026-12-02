# NP-HAWK-HRD-EMPLOYEE-DASHBOARD-001 · Employee Dashboard (Demo Implementation)

HAWK-Preview only · HRD F2-NV01 Direktori Karyawan (`hrd-roster`) · PIC Ayu (HRD Operations) · **SIMULASI · DATA DEMO**.
Acuan: NB/NV/NP v1.0 + Addendum v1.1 (C1–C7 disetujui PIC, 2026-12-01). T1 Demo Implementation disetujui Aji, 2026-12-01.
T2 Actual Data Integration: **BLOCKED / DEFERRED** (NP terpisah).

## Status penyelesaian
| Bagian | Status |
|---|---|
| Demo Implementation (8 komponen, arsip 158 orang sintetis) | Dibangun, menunggu review PIC/Owner dan izin merge |
| Actual Data Integration (214 record asli) | Tidak dikerjakan. Butuh sumber data resmi, API agregat, mapping, assessment privasi/RBAC, persetujuan Owner |

## Penempatan dan isolasi
- **Revisi Aji 2026-12-02 ("tampilan masih sama"):** Global Filter demo dan dashboard langsung tampil di Direktori Karyawan mengikuti pemilihan role, tanpa membuka arsip dan tanpa login HRD. Tabel arsip 158 orang tetap di balik "Tampilkan arsip demo". Ringkasan 214 data asli tetap di bagian sendiri, angka tidak dicampur.
- Saat login HRD aktif, Global Filter demo dan dashboard tampil di blok "Dashboard Demo" tersendiri di bawah data asli.
- Dashboard kini juga dimuat di `index.html` dan `portal.html` (halaman role picker), bukan hanya `hrd.html`.
- Mengikuti pemilihan role (role picker), tanpa login HRD. **Revisi Aji 2026-12-01:** saat login HRD (data asli) aktif, Global Filter demo dan dashboard tetap tersedia lewat "Tampilkan arsip demo". Keduanya dipindah ke dalam bagian Arsip Demo, di bawah dan terpisah dari direktori data asli beserta filternya (Outlet + Position). Saat arsip ditutup, halaman data asli tidak memuat data demo apa pun.
- Tidak dirender untuk role tanpa izin `people` atau dengan cakupan `self` (ESS).
- Cakupan memakai `HR.people(role)` existing. Status memakai overlay `SIM_STATUS` existing (baca saja). Tidak ada penulisan ke state, localStorage, API atau model. Gaji/THP tidak dibaca.
- Dashboard dipasang di `hrd.html`, `index.html` dan `portal.html`. Halaman portal Commercial, Finance, Operational dan Sales tidak diubah.

## Komponen
| # | Komponen | Implementasi demo |
|---|---|---|
| 1 | Global Filter | Komponen existing (BU, Outlet, Department, Position, Employee Status simulasi), AND, default All. Semua widget mengikuti. |
| 2 | Employee Summary | Active, Inactive (Resigned/Terminated/End of Contract), Total Records, Data Incomplete. Jumlah + %. Data Incomplete = Not Verified (lihat 8). |
| 3 | Employee by BU | 6 BU NV + Unassigned. Jaens Spa = ENT-SPA, Corporate / Office = ENT-HQ (label demo). Care Estate, Jaens Academy, J Fresh Laundry, Jaens Production = Data Unavailable (bukan 0). Tanpa master baru. |
| 4 | Employee by Outlet | Home Outlet ≈ lokasi penempatan aktif (khusus demo, ada keterangan). Supervisor di lokasi penempatannya, tanpa hitung ganda. |
| 5 | Employment Type | Donut PKWT, PKWTT, DW, Intern, Unassigned. Probation dan tipe tidak dikenal = Unassigned. DW/Intern = Data Unavailable. |
| 6 | Demographics | 6 kartu (kategori dominan, jumlah, %) + grafik detail. Usia (Estimated Age dari tahun lahir), Pendidikan, Lama Kerja = bar; Agama, Jenis Kelamin, Status Perkawinan = donut. Lama kerja record inactive = Data Unavailable. |
| 7 | Employee Trend | Hanya New Join (bar hijau) dari tanggal bergabung. Active, Exit, Net Growth = Data Unavailable tanpa garis/bar. Default tahun berjalan, bulan mendatang kosong. Filter status global tidak diterapkan (ada keterangan). |
| 8 | Data Completeness | Berbasis record. Employment Information dapat dihitung; Personal, Contact, Emergency Contact, Supporting Documents = Not Verified (NIK, tanggal lahir lengkap, alamat, kontak darurat, KTP tidak ada di sumber demo). Overall % tidak ditampilkan. Incomplete = record dengan field wajib yang terverifikasi kosong, sinkron dengan Summary. |

**Selector lokal** Active / Inactive / All Records per widget (default Active; Completeness default All). Bila Employee Status global dipilih, selector dikunci (disabled) mengikuti global.

**Perlindungan kelompok kecil (C7, simulasi):** pada Demographics, kelompok 1–2 orang tampil "< 3" tanpa persentase. Supresi pelengkap: bila hanya satu kelompok tersamar atau jumlah tersamar < 3, kelompok terkecil berikutnya ikut disamarkan. Tidak ada drill-down ke daftar orang.

**Nilai pengisi model:** record hasil Tambah karyawan/Impor (demo) diberi nilai pengisi oleh model (lahir 2000, P, "—", Probation). Dashboard membacanya sebagai Unassigned. Model tidak diubah.

## File
- `hawk-live/hrd-dashboard.js` (baru)
- `hawk-live/hrd-f2.js` (ekspor `H.SIM_STATUS`; sisip dashboard di arsip demo)
- `hawk-live/hrd.html`, `hawk-live/index.html`, `hawk-live/portal.html` (satu tag script masing-masing)
- `hawk-live/style.css` (kelas `.edb-*`)
- `tests/hawk-live/hrd-employee-dashboard.e2e.js` (baru)

**Tidak disentuh:** hrd.js, hrd-model.js, hrd-online.js, api/*, preview-*.html, Finance, Payroll, Recruitment, database, API, RBAC, autentikasi.

## Kesiapan backend Hawk-RnD
Tidak diperiksa (HAWK-RnD dilarang untuk NP ini). Integrasi aktual butuh field BU, Home Outlet, status + tanggal keluar, tipe kerja, demografi, kontak darurat, dokumen, histori headcount, serta API agregat dan RBAC.

## Rollback
Revert merge commit PR ini. Tidak ada data yang dimigrasi.
