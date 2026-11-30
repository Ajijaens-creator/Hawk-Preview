# NP-HAWK-HRD-GLOBAL-FILTER-001 · Global Filter Direktori Karyawan (F2-NV01) · parsial

Keputusan PIC (Aji, 30 Nov 2026): implementasi **parsial Outlet + Position**. Business Unit, Home Outlet, Department dan Employee Status ditunda karena sumber datanya belum ada.

## Lokasi
- Route `/hawk-live/portal#hrd-roster` (juga `hrd.html#hrd-roster`), daftar karyawan asli setelah login HRD (`hawk-live/hrd-online.js`).
- Sebelum login / offline: tidak berubah (ringkasan, 4 kartu, tabel usulan fungsi, form login). Filter tidak tampil karena pilihannya berasal dari data asli.

## Perilaku
- Dua dropdown independen, paling atas di direktori: **Outlet** (default "All Outlets") dan **Position** (default "All Positions").
- Outlet = lokasi penempatan yang ditetapkan HRD; pilihan = daftar `LOCATIONS` dari server (`api/_lib/hr-core.js`). Karyawan yang belum ditempatkan tidak masuk hasil bila Outlet dipilih.
- Position = jabatan pada sumber (`job`); pilihan = nilai unik yang tidak kosong.
- Kombinasi AND, termasuk dengan filter lama (Cari, Usulan fungsi, Penetapan). Tidak bertingkat, tanpa Reset, langsung berlaku saat dipilih, halaman kembali ke 1.
- Kombinasi kosong: "No Data".
- Kartu statistik dan riwayat penempatan tidak ikut filter (formula server tetap).

## Data availability (audit 30 Nov 2026)
| Filter | Status | Alasan |
|---|---|---|
| Business Unit | BLOCKED | tidak ada field di data asli |
| Outlet | Dipakai | `placement.location` (diisi HRD) |
| Home Outlet | BLOCKED | tidak ada field; yang ada lokasi penempatan |
| Department | BLOCKED | tidak ada master; divisi = teks bebas |
| Position | Dipakai | `job` dari sumber |
| Employee Status | BLOCKED | hanya status penetapan |

## Uji
`tests/hawk-live/hrd-roster-global-filter.e2e.js`: 29 cek (TC-01–TC-28 + persiapan) memakai `hr-core.js` asli dengan penyimpanan memori dan karyawan fiktif.

## Kesiapan backend
Tidak ada perubahan API/skema. Menambah Business Unit, Home Outlet atau Employee Status butuh field baru di `api/hr` plus pengisian oleh HRD, dengan persetujuan Owner terpisah. Hawk-RnD tidak disentuh.

## Mode demo lewat pemilihan role (Aji, 30 Nov 2026)
Permintaan: filter tampil tanpa login HRD, lewat pemilihan role.
- `hrd-f2.js` `demoGlobalFilter()`: Outlet + Position tampil paling atas untuk role demo yang punya akses roster (`HR.people` tidak kosong). Pilihan dan hasil berasal dari **arsip demo sintetis** sesuai cakupan RBAC role, bukan data karyawan asli.
- Memakai parameter `outlet`/`position` filter arsip demo yang sudah ada, sehingga arsip terbuka otomatis dan tersaring. "No Data" untuk kombinasi kosong. Kartu dan tabel ringkasan tidak berubah.
- Setelah login HRD, filter mode demo disembunyikan dan yang tampil adalah Global Filter data asli.
- Uji: `hrd-roster-global-filter-demo.e2e.js` (18 cek).
