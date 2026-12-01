# NP-HAWK-HRD-F4-NV01-001 · Profil Karier Enhancement (Opsi A)

HAWK-Preview only · HRD / Recruitment (F4) · F4-NV01 · PIC I Nyoman Harja · DATA DEMO / SIMULASI.

## Keputusan PIC (2026-12-01)
- Profil Karier mengelola informasi posisi, deskripsi pekerjaan dan kualifikasi. Lowongan Pekerjaan tetap mengikuti Permintaan Tenaga dan Approval existing.
- Opsi A dipilih: **profil disimpan sebagai lowongan berstatus Draf tanpa Permintaan Tenaga**. Tidak ada koleksi data atau master data baru.
- Pemetaan status: **Aktif = Dipublikasikan**. **Tidak Aktif = Draf, Internal, Ditutup**. Status asli tetap disimpan dan ditampilkan.
- Fitur kelola hanya ada di portal untuk Owner, Manager HRD dan Staf HRD (`staff()` existing). karier.html dan role lain tidak berubah.

## Perubahan
| ID | Fitur | Implementasi |
|---|---|---|
| C01 | + Tambah Lowongan | Form berisi Nama Posisi, Divisi · Posisi (master existing), Outlet/Lokasi, Jumlah, Deskripsi, Kualifikasi. Disimpan sebagai Draf (`profile-create`). |
| C02 | Filter Status Lowongan | Pilihan Semua / Aktif / Tidak Aktif, ditempatkan setelah Outlet dan sebelum Reset. Bekerja AND dengan Divisi, Posisi dan Outlet. |
| C03 | Summary | Kartu Total, Aktif (hijau) dan Tidak Aktif (abu-abu), dihitung dari jumlah record. Tidak ikut filter. |
| C04 | Menu ⋮ | **Edit:** `vac-edit` dengan riwayat revisi. **Nonaktifkan:** `vac-close` existing. **Aktifkan:** `vac-publish` existing bila permintaan sudah disetujui; untuk Draf tanpa permintaan, membuka form Permintaan Tenaga yang tertaut. Ada dialog konfirmasi di halaman. Tidak ada Hapus. |

**Aturan model demo (`hrd-f4-model.js`):**
- `profile-create`: hanya staff HRD. Validasi: judul minimal 3 karakter, posisi dan outlet dari master existing, jumlah 1–20, deskripsi minimal 10 karakter.
- `vac-edit`: judul, deskripsi dan kualifikasi selalu bisa diedit. Posisi, outlet dan jumlah dikunci bila lowongan sudah punya Permintaan Tenaga atau lamaran. Setiap perubahan dicatat di `revisions` (sebelum/sesudah) dan audit log.
- `req-create` menerima `profile` (opsional) untuk menautkan permintaan ke profil Draf. Saat profil pertama kali dipublikasikan, outlet, formasi dan shift diambil dari permintaan yang disetujui.
- Kualifikasi berupa teks per lowongan (`qual`). Teks ini tampil di detail lowongan, di atas kriteria screening. **Kriteria AI Screening (`HR4.FORMS`) tidak berubah.** Hasil screening lama tersimpan di setiap lamaran.

## File
- `hawk-live/hrd-f4-model.js`
- `hawk-live/hrd-f4.js`
- `hawk-live/hrd-f4-career.js` (ekspor `hero`, tampilan `qual`)
- `hawk-live/style.css`
- `tests/hawk-live/hrd-f4-profil-karier.e2e.js`

**Tidak disentuh:** karier.js, bundle preview-*.html, Finance Portal, HAWK-RnD, production. Tidak ada perubahan database, API, schema atau RBAC.

## Pengujian (lokal, Playwright)
| Suite | Hasil |
|---|---|
| hrd-f4-profil-karier.e2e.js (T01–T24) | 50/50 lulus |
| Regresi HRD: 10 model test + 21 e2e HRD (termasuk hrd-f4.e2e.js 50/50) | Semua lulus |
| Regresi bersama: role-switcher, portal-dx, mobile, i18n | Semua lulus |

Screenshot bukti: `/mnt/project-files/hrd/profil-karier/` (PK-00 before … PK-09 mobile).

## Kesiapan backend Hawk-RnD
Belum diperiksa, karena HAWK-RnD dilarang untuk NP ini. Backend nyata butuh tabel/kolom untuk profil, kualifikasi dan riwayat revisi lowongan, serta API dan RBAC. Ini perlu NP terpisah dan persetujuan Owner.

## Rollback
Revert merge commit PR ini di main. Data demo lama tetap valid karena field baru bersifat opsional.
