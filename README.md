# TirFinance — Android offline

Versi saat ini: **4.1.1** · Android 7.0+ · tanpa login atau server.

Aplikasi pencatat uang langsung di HP: **tanpa login, Render, alamat layanan, atau server**. UI lokal Capacitor 8 menggunakan Tabler MIT. Data tersimpan di IndexedDB privat aplikasi; bukan data contoh dan bukan fallback ke memori.

## Pakai di HP

Pasang APK offline versi 4.1 sebagai pembaruan aplikasi yang sama (`id.tirfinance.app`, versionCode 6), lalu langsung catat transaksi. Dashboard, kategori, anggaran, rekap bulanan dan insight hemat/boros bekerja offline. Navigasi bawah dan baris transaksi ringkas tidak memerlukan geser ke samping.

## Fitur

- Kartu bank, e-wallet dan tunai: nama, 9 warna, saldo awal bertanggal, saldo tercatat serta riwayat saldo setiap transaksi.
- Pilih sumber dana saat mencatat transaksi; edit/hapus otomatis menghitung ulang saldo.
- Pindah saldo antarkartu tanpa menggandakan pemasukan/pengeluaran, dengan pembatalan dan pemeriksaan saldo asal.
- Sembunyikan saldo kartu; pilihan tersimpan setelah aplikasi dibuka kembali.
- Kartu berwarna dan kontrol membulat terinspirasi Material 3 Expressive, navigasi kaca dengan fallback solid dan dukungan reduced motion/transparency.

- Dashboard berwarna: saldo biru, pemasukan hijau, pengeluaran merah, surplus/defisit ungu.
- Tambah, edit, dan hapus transaksi; menu titik tiga pada tiap baris transaksi.
- Filter history berdasarkan bulan, kategori, jenis, dan pencarian keterangan.
- Anggaran bulanan dengan status aman, mendekati batas, atau melewati batas.
- Rekap bulanan, saldo awal/akhir, dan perbandingan lebih hemat atau boros.
- Ekspor CSV hasil filter, cadangan semua data ke JSON, dan pemulihan tanpa duplikasi.
- Tema terang/gelap; tampilan HP diuji pada lebar 320–430 piksel.

History dari situs lama diimpor sekali melalui **Pengaturan → Impor history / pulihkan cadangan**. Pilih file JSON hasil ekspor. Transaksi dicocokkan dengan ID, sehingga impor ulang tidak menggandakan data. Transaksi yang ID-nya sudah ada tidak ditimpa. Semua isi file divalidasi sebelum penulisan, dan impor dijalankan atomik.

## Scan NFC (uji awal)

Di tab **Kartu**, pilih **Scan kartu NFC**, nyalakan NFC HP dan tempelkan satu kartu sampai hasil muncul. Adapter awal tersedia untuk Flazz dengan applet yang didukung, Mandiri e-money, dan KMT FeliCa system 90B7. **Belum diuji dengan kartu fisik / Redmi Note 12**: ini APK uji, bukan jaminan semua varian terbaca. BRIZZI, KMT lama, kartu ATM/debit dan kartu lain belum didukung. Kartu yang gagal tidak diberi saldo nol.

Scan pertama membuat kartu baru beserta saldo awal. Tap berikutnya otomatis mencatat selisih saldo terhadap catatan terkini; tap ulang dengan saldo yang sama tidak menggandakan catatan. Hasilnya **riwayat perubahan saldo saat scan**, bukan rincian transaksi chip, nama merchant, gerbang, waktu perjalanan, atau seluruh histori sebelum scan pertama. NFC hanya bekerja saat tombol scan aktif; selesai memakai kartu, buka aplikasi dan tap lagi.

Selisih NFC menjadi penyesuaian saldo, bukan pemasukan/pengeluaran, sebab selisih tidak membuktikan apakah itu belanja, isi ulang, transfer atau gabungannya. Angka belanja/kategori/hemat-boros tetap berdasarkan transaksi yang diketahui. Scan tidak otomatis mengisi kategori. Untuk perangkat/kartu dengan UID berubah, identitas kartu belum bisa dijamin stabil; hentikan pemakaian otomatis bila satu kartu muncul sebagai beberapa kartu.

Data scan tersimpan lokal dan ikut backup. Tidak ada proses menulis/top-up kartu, mengambil PIN, atau mengakses rekening bank. Detail sumber, lisensi, batas dan pengujian: [docs/NFC.md](docs/NFC.md).

## Saldo kartu

Untuk kartu yang ditambahkan manual, saldo dicatat manual; NFC memakai alur scan di atas. Aplikasi tidak terhubung ke bank dan tidak meminta nomor kartu, PIN atau kredensial bank. Tambahkan kartu, isi saldo sebelum transaksi pertama yang akan dicatat, lalu pilih kartu itu pada transaksi. Saldo kartu di daftar mengikuti akhir bulan yang dipilih; riwayat dapat menampilkan semua bulan atau bulan dipilih dan saldo setelah tiap aktivitas. Saldo awal bukan pemasukan; transfer bukan belanja. Dashboard memasukkan saldo awal kartu dalam saldo total.

Pembaruan penyimpanan dari versi 1 berjalan otomatis tanpa menghapus catatan. Transaksi lama yang belum memiliki sumber dana masuk “Catatan lama”; edit transaksi untuk mengaitkannya ke kartu yang benar. Mengisi saldo saat ini lalu tetap menyertakan transaksi lama yang sudah tercermin pada saldo itu akan menghitungnya dua kali: gunakan tanggal/saldo sebelum transaksi pertama.

## Cadangkan sebelum ganti HP

Di Pengaturan, pilih **Cadangkan semua data**, lalu simpan file JSON di tempat pribadi. Cadangan versi 3 mencakup seluruh bulan, anggaran, kartu, saldo awal, transfer, dan hasil scan NFC. Cadangan versi 1 dan 2 tetap bisa diimpor. Di HP baru, pasang aplikasi dan impor file itu. File berisi informasi keuangan, jadi jangan dimasukkan ke repository publik.

Data tidak tersinkron otomatis antar-HP. Menghapus data aplikasi atau uninstall akan menghapus catatan lokal; ekspor cadangan terlebih dahulu. Pembaruan APK dengan appId/signing key yang sama mempertahankan data aplikasi.

## Rekap dan perbandingan bulanan

Zona Asia/Jakarta. Rekap dihitung dari transaksi asli, termasuk saldo awal/akhir dan bulan kosong. Koreksi transaksi lama memperbarui rekap setelahnya. Awal bulan membandingkan dua bulan penuh yang telah selesai; tampil lebih hemat/boros/sama, selisih rupiah, persentase jika basis tidak nol, dan kategori terbesar yang berubah. Catatan yang belum cukup tidak diberi kesimpulan. Ini ringkasan in-app, bukan notifikasi terjadwal ketika aplikasi tertutup.

Pergantian bulan tidak menghapus history. Pemasukan dan pengeluaran bulan baru dimulai dari nol sampai ada transaksi baru; saldo akhir bulan sebelumnya diteruskan menjadi saldo awal. Periode diperbarui saat aplikasi dibuka atau sedang aktif.

## Build dan pratinjau

Diperlukan Node.js 22+, JDK 21, Android SDK platform 36 dan build tools. Minimum Android 7/API 24, target API 36. Set JAVA_HOME, ANDROID_HOME, dan android/local.properties sesuai komputer.

```
npm ci
npm run build:apk
```

Hasil: `android/app/build/outputs/apk/debug/app-debug.apk`. Build debug untuk uji internal. Distribusi produksi memerlukan signing key pemilik dan pengujian perangkat. Jangan commit keystore.

Pratinjau browser tanpa database/server akun:

```
npm start
```

Browser hanya menyajikan aset lokal. Data pratinjau tersimpan di profil browser tersebut, terpisah dari HP.

## Tes

- `npm test`: unit perhitungan lalu tes offline melalui browser.
- `npm run test:offline` / `npm run test:mobile`: langsung membuka dashboard tanpa akun/API, CRUD saat browser offline, persistensi setelah reload, anggaran, cadangan/pemulihan profil baru, deduplikasi, penolakan impor invalid, kategori dan tanpa scroll horizontal di 320/360/390/430 px.
- `npm run vendor`: salin aset lokal Tabler/Chart.js beserta lisensinya.

Tes browser memakai Edge lokal atau Playwright Chromium. Ini belum membuktikan runtime Android/Keystore di perangkat nyata; emulator lokal belum dapat boot karena system image tidak lengkap. Kode Android berhasil dikompilasi menjadi APK.

Hasil verifikasi versi 4.1: 5 tes unit perhitungan dan suite browser offline lulus; build Android `assembleDebug` berhasil. Tes mencakup CRUD tanpa jaringan, data bertahan setelah reload, impor atomik, deduplikasi, pemulihan cadangan ke profil baru, filter, menu edit/hapus, dan kontras teks kartu dashboard pada tema terang/gelap. Tes kartu tambahan mencakup migrasi IndexedDB v1, saldo berjalan, transfer, backup v2, rollback referensi kartu invalid, dan formulir pada 320–430 px.

## Privasi dan publikasi repository

Repository ini berisi kode, aset UI berlisensi, serta contoh konfigurasi kosong. History pribadi, file cadangan pengguna, `.env`, signing key, dan APK hasil build tidak dimasukkan ke Git. File cadangan lama milik pemilik diberikan secara terpisah dan bukan data bawaan aplikasi.

`vercel.json` menonaktifkan deployment otomatis dari Git untuk repo APK ini. Push kode tidak ditujukan untuk mengganti situs FinanceTracker lama. Tidak ada deployment Render atau perubahan data production dalam pembaruan ini.

## Kode layanan lama

`server.js`, `lib/http.cjs`, `lib/auth.cjs`, `mobile/entry.js` dan tes legacy dipertahankan sebagai referensi pekerjaan sebelumnya; **bukan jalur APK offline**. Entrypoint APK sekarang `mobile/offline-entry.js` dan penyimpanan `mobile/local-store.js`; perhitungan bersama ada di `lib/reports.cjs`. Tidak ada deployment Render atau perubahan MongoDB production yang dilakukan. Snapshot history asli diberikan terpisah kepada pemilik, tidak dibundel ke APK atau source publik.

## Pemulihan otomatis pada APK pribadi

Build umum tetap tanpa history pengguna. Build khusus pemilik dapat memakai `node scripts/build-mobile.cjs --history <file-json-pribadi>`, lalu `npx cap sync android` dan Gradle assembleDebug tanpa menjalankan ulang build umum. **APK/bundle hasil perintah ini berisi data keuangan pribadi dan tidak boleh dipublikasikan.** Source Git hanya berisi mekanisme impor, bukan payload.

Saat pertama dibuka, build pribadi menyimpan snapshot ledger sebelumnya di settings lokal, mengimpor berdasarkan ID tanpa menimpa catatan yang sudah diedit, menandai migrasi selesai, lalu membuka tab Transaksi pada bulan terbaru dari history. Membuka aplikasi lagi tidak mengimpor ulang catatan yang sengaja dihapus. Ekspor cadangan di Pengaturan untuk mendapatkan gabungan data lama dan catatan HP terbaru.

4.1.1 memperbaiki jalur membawa history, bukan dukungan NFC. BRIZZI termasuk edisi Asian Games2018 belum didukung; memakai BRIZZI untuk KRL tidak mengubahnya menjadi kartu KMT. Jangan menyatakan fitur NFC bekerja untuk varian ini tanpa decoder dan uji fisik.
