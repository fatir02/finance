# TirFinance
<!-- impeccable:product-schema 1 -->
## Platform
web
## Delivery
APK Android hybrid Capacitor 8. Fondasi UI web dibundel lokal.
## Users
Pemilik HP yang ingin langsung mencatat dan menghitung uang tanpa setup teknis.
## Product Purpose
Catatan transaksi, anggaran, rekap bulanan otomatis dan perbandingan hemat/boros yang mudah dibaca.
## Confirmed Direction
Pengguna membatalkan alur koneksi Render/server dan login karena terlalu rumit. Target APK 4.1 offline: langsung dashboard, data per HP, tanpa akun atau alamat HTTPS. Sinkronisasi akun dari rencana sebelumnya tidak menjadi syarat versi ini. Pengguna lain memakai data lokal HP masing-masing.
## Capabilities and Constraints
IndexedDB privat aplikasi untuk transaksi dan anggaran; cadangan JSON dan pemulihan manual untuk pindah HP. History lama boleh diimpor sekali, ID dipertahankan untuk deduplikasi. Tidak ada data pribadi dalam APK publik. Semua data lokal hilang jika aplikasi di-uninstall/hapus datanya tanpa cadangan. Tidak ada deployment atau perubahan database production. UI dari GitHub (Tabler MIT), bahasa Indonesia, tanpa AI slop, tidak ada geser samping di HP.
## Evidence
Repo fatir02/finance sebagai dasar. History lama dibaca tanpa mutasi, snapshot privat terpisah dari source/APK. Runtime Android belum diuji; pengujian browser offline dan build APK tersedia.

## Kartu dan dompet
Saldo manual per sumber dana, saldo awal bertanggal, transaksi terkait kartu dan riwayat saldo. Transfer internal tidak dihitung sebagai belanja/pemasukan. Pembaruan mempertahankan history lama, backup versi2 mencakup kartu dan transfer. User meminta kartu berwarna seperti video serta kontrol Material3 Expressive dan lapisan kaca di navigasi; tidak ada koneksi bank.

## NFC uji awal
User meminta tap kartu tanpa mengetik saldo. Adapter awal Flazz/Mandiri/KMT FeliCa, belum diuji kartu fisik. Scan pertama baseline, perubahan berikutnya penyesuaian saldo tanpa mengarang rincian atau kategori. BRIZZI/debit/KMT lama belum didukung. Backupv3 menyertakan hasil scan; oldhistory tetap utuh.
