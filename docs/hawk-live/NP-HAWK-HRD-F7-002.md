# NP-HAWK-HRD-F7-002 · Master Komponen & Aturan Payroll (F7-NV02) · DEMO MODE

HAWK-Preview only · HRD F7 Payroll · `#hrd-pay-rules` · PIC Made Gunarsa (Manager HRD).
Acuan: NP v1.0 (Aji, 2026-12-02), NV F7-NV02 Rev 1.3. T1 disetujui Aji 2026-12-02. Audit: https://claude.ai/artifact/EoQHoV9fExMJu6Q4W1UMHM

## Yang dibangun
- 18 komponen awal (10 Pendapatan, 7 Potongan, 1 Pengali; 4 berbasis aturan, 14 Nominal Fleksibel), urutan sesuai NV.
- 8 Rule ID existing dipertahankan. Nama tampilan baru: RUL-KOM = Komisi Therapist, RUL-UNP = Unpaid Leave (nama asli tetap di data aturan).
- 10 identitas demo baru berakhiran `-D`: JAB, TRP, MKN, INC, COM, BON, BPJSTK, BPJSKS, KOP, DND.
- RUL-TUNJ, RUL-BPJS (dipecah di tampilan) dan RUL-RMB disembunyikan dari daftar saja. Ketiganya tetap dihitung slip simulasi, tetap aktif, dan detailnya tetap bisa dibuka.
- Kolom Status (toggle hijau/abu) dengan dialog konfirmasi; Batal tidak mengubah apa pun. Tidak ada tombol Delete.
- Komponen wajib dikunci dari Inactive: Gaji Pokok, BPJS Ketenagakerjaan, BPJS Kesehatan, PPh 21 (default K7).
- + Tambah Komponen: Rule ID otomatis `RUL-USR-NN`, nama wajib + unik (tanpa beda huruf/spasi, termasuk nama aturan tersembunyi), jenis Pendapatan/Potongan, rumus default "Nominal Fleksibel" (teks, di-escape, tidak dieksekusi), tanggal efektif wajib, versi v1, COA opsional (default TO VERIFY Finance), status. Simpan nonaktif sampai data wajib lengkap; model juga memvalidasi.
- Ringkasan di bawah tabel mengikuti penambahan dan perubahan status.
- Detail RUL-THR: usulan THR dasar Gaji Pokok saja + contoh Rp3.600.000 (1/6/11/12/24 bulan), berlabel USULAN SIMULASI.

## Batas Demo Mode
- `slip()`, `ruleAt()`, `RULES0` dan aksi `rule-version` tidak diubah. Status dan komponen tambahan tidak dibaca slip; THP batch Oktober/November tidak berubah (diuji).
- Status/komponen disimpan di state demo existing (`hr.f7.nv02`, localStorage) dan audit log. Tidak ada request API.
- Tunjangan Jabatan: TO VERIFY (aturan existing tidak ditemukan; uplift Rp500.000 Supervisor/Manager ada di RUL-TUNJ).
- THR: rumus existing (gaji pokok + tunjangan tetap) tetap di riwayat versi. Usulan bisa bertentangan dengan PP 36/2021 bila ada tunjangan tetap.
- COA komponen baru dan pecahan: TO VERIFY Finance (COA induk ditulis sebagai referensi).
- Denda Meeting tidak masuk slip.
- Default K1–K8 dari audit dipakai sampai PIC menjawab.

## File
`hawk-live/hrd-f7-model.js`, `hawk-live/hrd-f7.js`, `hawk-live/style.css` (kelas `.pay-*`), `tests/hawk-live/hrd-f7-components.e2e.js` (baru), `tests/hawk-live/hrd-f7-model.test.js`.
Tidak disentuh: database, API, RBAC, autentikasi, Finance, People Budgeting, HAWK-RnD, production.

## Rollback
Revert merge commit PR ini. Data demo baru hanya berada di localStorage browser (`hr.f7.nv02`) dan hilang dengan Reset Demo Data.
