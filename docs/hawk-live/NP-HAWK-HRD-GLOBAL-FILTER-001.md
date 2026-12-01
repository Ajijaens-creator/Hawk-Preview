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

## NP-HAWK-HRD-F2-001 v1.2.1 + Addendum 1.2.2 · 5 Global Filter Mode Demo (PIC Ayu, persetujuan Aji 1 Des 2026)
Addendum 1.2.2 (dari audit lanjutan 1 Des 2026, disetujui PIC):
1. Business Unit memakai 2 unit demo existing (`HR.ENTITIES`: JAENS Spa, Office / HQ) untuk sementara.
2. Department memakai 7 divisi demo (`HR.DIVISIONS`) sebagai simulasi, bukan Master Department resmi.
3. Employee Status memakai lapisan sintetis terisolasi `SIM_STATUS` (hrd-f2.js): Active / Resigned / Terminated / End of Contract, ditetapkan deterministik dari nomor ID demo (Resigned = kelipatan 19, Terminated = kelipatan 23, End of Contract = kelipatan 13, sisanya Active). Tidak disimpan di data demo bersama dan tidak dibaca modul lain.
4. Kolom "Status (simulasi)" hanya di tabel arsip demo F2-NV01.
5. Satu hook opsional di `hrd.js` (filter roster): `H.HOOKS.rosterFilter(p, params)`. Tanpa parameter `status` hook mengembalikan true (perilaku identik).
6. Perbedaan status simulasi antarmodul diterima sementara (profil NV02, jadwal, payroll tetap "Aktif"), diberi label "simulasi".
7. Integration Ready: komponen `H.GF.render({ attr, fields, note })` menerima field dari adapter. Adapter saat ini `DEMO_GF`; sumber resmi (NP 1.3, termasuk 6 BU) cukup menambah adapter tanpa mengubah komponen.

Catatan: dokumen NB / NV / NP 1.2.1 tidak tersedia di repo/project files saat development; acuan = handover 1 Des 2026 + addendum di atas.

Uji: `hrd-roster-global-filter-demo.e2e.js` 30 cek (D-01–D-30), `hrd-roster-global-filter.e2e.js` 29 cek, regresi seluruh `hrd-*`, role-switcher, browser, portal-dx, mobile, i18n, fase2 lulus.
