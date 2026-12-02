# NP F7-NV03 · Rekonsiliasi Komisi POS (Mode Demo)

PIC: Made Gunarsa (Manager HRD) · Owner: Aji · Scope: HAWK-Preview saja, Mode Demo. Route `#hrd-pay-commission`.

## Keputusan Owner (2026-12-02)
- Periode komisi **26 bulan sebelumnya s.d. 25 bulan berjalan (inklusif)** berlaku **khusus NV03**. Payroll lain (NV04/NV05, batch, slip) tetap bulan kalender.
- T1 disetujui.

## Yang dibangun
- Header: subtitle NP + indikator DEMO. Filter global Bulan, Tahun, Outlet (All Outlet, Spa Ubud, Spa Shanti, Spa Triloka, Spa Bisma) dan Reset. Rentang periode dihitung otomatis, termasuk pergantian tahun (Januari 2026 = 26 Desember 2025 – 25 Januari 2026).
- Empat kartu yang mengikuti filter: Total Komisi Outlet (therapist & treatment), Transaksi Four Hands (transaksi unik, "Durasi penuh per therapist"), Transaksi Refund (Transaction ID unik, "Komisi tetap jika treatment selesai"), Penyesuaian Komisi (penambahan − pengurangan, "Koreksi sebelum pembayaran").
- Rekap Per Therapist: Search nama, dropdown outlet yang tersinkron dengan filter global, tombol "+ Penyesuaian". Tepat 7 kolom (Nama Therapist, Outlet Induk, Grade, Jumlah Treatment, Jam Treatment, Refund, Komisi) dan baris TOTAL. Tidak ada filter Grade, kolom Tarif/Jam, atau kolom Rincian.
- Rincian (klik nama): header dengan Komisi Awal, Penyesuaian, Total; transaksi (tanggal, POS Ref, outlet aktual, treatment, durasi, durasi berkomisi, grade, tarif, status, Four Hands, status refund, komisi); riwayat penyesuaian; Data Unavailable bila tidak ada data.
- Form penyesuaian: therapist, periode terpilih (read-only), jenis, nominal > 0, alasan wajib; tombol Batal / Simpan Demo. Simpan memperbarui total dan kartu, dan dicatat di audit trail.

## Aturan perhitungan (simulasi)
- Komisi = menit ÷ 60 × tarif grade. Grade C = nilai RUL-KOM (Rp5.000), Grade B = Rp6.000 (konstanta demo). RUL-KOM tidak diduplikasi.
- Four Hands: setiap therapist mendapat durasi penuh (90 mnt C + B = Rp7.500 + Rp9.000 = Rp16.500).
- Refund penuh atau sebagian setelah treatment selesai: komisi tetap. Refund yang tercatat dua kali dihitung sekali.
- Lintas outlet: dihitung di outlet aktual. All Outlet menampilkan satu baris per Employee ID.

## Pending Decision (default demo yang dipakai)
| Kode | Pertanyaan | Default demo |
|---|---|---|
| P2 | Tarif & histori grade aktual | Grade dari Employee ID (ganjil C, genap B), bukan data aktual |
| P3 | Apakah slip/batch payroll memakai perhitungan NV03 | Belum. Slip & batch tidak diubah |
| P4 | Kewenangan penyesuaian | Manager HRD langsung |
| P5 | Batas pengurangan | Maksimal sebesar komisi therapist saat ini |
| P6 | Alokasi outlet penyesuaian | Outlet Induk |
| P7 | Treatment tidak selesai | Batal tidak berkomisi |
| P8 | Payroll terkunci / koreksi setelah pembayaran | Ditolak bila batch periode Dikunci; tidak dipindah otomatis ke periode lain |

## Data
- Transaksi POS F5 minggu 46 (7–13 Nov 2026) ditambah fixture sintetis `TRX-FX-*` khusus NV03 untuk tanggal batas (25/26 Okt, 25/26 Nov, 26 Des 2025, 25 Jan 2026), Four Hands C+B, refund penuh tercatat ganda, refund sebagian, dan Batal. Fixture tidak masuk POS F5, slip, atau batch.
- Penyesuaian disimpan di state demo `f7.nv03` (localStorage browser).

## Tidak diubah
`commissionLines()`, `slip()`, `adjustments()`, `RULES0`, HR5/POS, database, API, RBAC, HAWK-RnD, Production.

## Pengujian
`tests/hawk-live/hrd-f7-commission.e2e.js`: 49 cek (TC-01–TC-36 plus keamanan, RBAC, tanpa API, mobile 390 px). Regresi: hrd-f7 47/47, hrd-f7-components 60/60, hrd-f7-model 58/58, hrd-journey 19/19, hrd-accounts 32/32, hrd-dx 27/27, hrd-mobile 40/40, hrd-payroll-search 28/28, hrd-f5 45/45, portal-dx lulus, npm test lulus.
Belum diuji: data POS aktual, tarif/grade aktual, integrasi slip (menunggu P2/P3).
