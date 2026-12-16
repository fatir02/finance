# Kartu dan dompet — TirFinance 4.0

Ekstensi antarmuka offline, memakai fondasi DESIGN.md yang sudah ada. Identitas dashboard tetap memakai warna berdasarkan fungsi; kartu memakai warna pilihan pengguna. Referensi perilaku adalah video pemilik, bukan salinan logo atau aset bank.

## Tampilan

- Kartu bertumpuk vertikal, nama kiri dan saldo kanan, klik menuju riwayat.
- Sembilan tema di `public/css/wallets.css`; kartu biru `#136ae0 → #153aa2`, cyan `#00728e → #005375`, tunai krem `#f3d797 → #edc879` dengan teks gelap.
- Radius kartu 25px, sheet 28px, kontrol utama kapsul minimal 44px. Animasi tekan singkat, dimatikan ketika reduced motion aktif.
- Navigasi bawah mengambang dengan blur 24px dan permukaan terang 88%/gelap 90%. Permintaan reduced transparency atau browser tanpa backdrop-filter memakai permukaan solid.
- Riwayat dua kolom: keterangan/kategori kiri, nominal/saldo sesudahnya kanan. Teks panjang dapat membungkus. Semua kartu tetap vertikal tanpa carousel.
- Gaya ini interpretasi CSS Material 3 Expressive dan Liquid Glass, bukan komponen native Apple.

## Perhitungan dan penyimpanan

`mobile/db.js` menaikkan IndexedDB `tirfinance-local` ke versi2 tanpa menghapus transactions/settings. Store wallets/transfers ditambahkan. Catatan tanpa walletId dihitung ke sumber `legacy`, bukan dipindah sembarang ke bank.

Saldo = saldo awal bertanggal + pemasukan − pengeluaran + transfer masuk − transfer keluar. Transfer tidak masuk statistik pengeluaran/kategori atau pendapatan. Saldo awal kartu masuk penyesuaian saldo laporan, bukan pemasukan. Saldo kartu mengikuti akhir periode terpilih; riwayat seluruh bulan tetap memperlihatkan aktivitas dan saldo berjalan masing-masing tanggal.

Backup v2 menyertakan keempat store. Import mendukung backup v1 dan history lama, memvalidasi referensi, lalu menulis dalam satu transaksi atomik. ID yang sama tidak digandakan. Kartu yang sudah dipakai lokal tidak ditimpa oleh impor. Tidak ada koneksi atau sinkronisasi bank.

## Validasi

`tests/wallets.test.cjs` menguji saldo, konservasi transfer, laporan dan batas tanggal. `tests/wallets.cjs` menguji migrasi v1, UI penambahan kartu, CRUD saldo, transfer invalid, backup/restore/rollback/deduplikasi, penyembunyian saldo persisten, serta kartu/dialog 320–430px. Pengujian browser dan kompilasi APK tidak menggantikan pengujian perangkat Android nyata.
