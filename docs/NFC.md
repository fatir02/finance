# NFC TirFinance 4.1 — dukungan awal untuk pengujian

Belum ada bukti pengujian kartu fisik atau Redmi Note 12. Build dan tes sintetis tidak membuktikan kompatibilitas kartu. UI dan laporan sengaja membedakan saldo scan dari rincian transaksi yang tidak tersedia.

## Adapter

| Kartu | Implementasi | Batas |
|---|---|---|
| BCA Flazz | SELECT AID, file 0200/info, permintaan saldo; respons wajib 9000, panjang minimum dan rentang saldo valid | Hanya applet/format yang didukung, belum diverifikasi pada kartu fisik |
| Mandiri e-money | SELECT AID standar/fallback, baca saldo 00B5, 4 byte little endian | Tidak membaca rincian log |
| KMT FeliCa | Poll system 90B7, baca tanpa enkripsi service1017 block0 | Cek system, IDm, panjang, status dan jumlah blok; KMT lama tidak didukung |
| BRIZZI, ATM/debit, lainnya | Tidak didukung | Tidak mencoba kunci autentikasi, menebak saldo, atau mengisi Rp0 |

Adapter ISO-DEP diadaptasi dari [OSP KUE Reader](https://github.com/muhakmal/osp-kue-reader/tree/894e46c959b6385d4a08bebe83d989a39e74c1a7), Apache-2.0, Copyright2026 Akmal dan kontributor. Lisensi/NOTICE berada di third-party/nfc dan ikut aset APK public/vendor/nfc. Tidak mengimpor SDK utuh, log payload kartu, dynamic loader, atau kunci autentikasi.

Format publik KMT dikonfirmasi terhadap [dokumentasi implementasi Metrodroid](https://github.com/metrodroid/metrodroid/blob/master/src/commonMain/kotlin/au/id/micolous/metrodroid/transit/kmt/KMTTransitData.kt): system90B7, service1017, saldo4byte little endian. Implementasi frame/validasi Java ditulis untuk TirFinance, tidak menyalin kode GPL Metrodroid. Parser contoh FeliCa yang menggunakan format Suica tidak digunakan sebagai parser KMT.

## Perilaku

1. User membuka dialog scan, NFC aktif maksimum30detik. Cancel, back, app pause/destroy menonaktifkan sesi. Hasil terlambat dibuang menggunakan generation di native dan JS.
2. Reader hanya SELECT/poll dan permintaan pembacaan saldo; tidak ada transaksi pembayaran, top-up, cloning, atau perubahan chip.
3. Identitas lokal berupa SHA256(issuer + UID). UID/nomor kartu utuh tidak ditampilkan/disimpan. Ini pencocokan lokal, bukan autentikasi kartu. Varian dengan UID berubah belum didukung secara andal.
4. Scan pertama membuat wallet terpisah dan saldo awal bertanggal; tidak menempelkan saldo baru ke history lama yang sumbernya belum diketahui.
5. Scan berikutnya membuat adjustment terhadap saldo ledger saat ini, termasuk transaksi manual, transfer dan scan sebelumnya. Saldo sama tidak menggandakan history. Jika ada transaksi bertanggal mendatang di wallet, scan ditolak sampai tanggal diperbaiki.
6. Penyesuaian mengubah saldo, tanpa masuk income/expense/kategori/insight. User tidak diberi detail merchant, perjalanan, tanggal transaksi atau asal kenaikan saldo yang tidak dibaca. Riwayat bertanggal waktu scan, bukan waktu belanja yang ditebak.
7. `scans` adalah store baru pada IndexedDBv3. Transaksi/settings/wallets/transfers lama tidak dihapus. Backupv3 memuat scan asli, bukan synthetic scanRows; restore divalidasi dan ditulis atomik, ID dideduplikasi. Backupv1/v2 tetap diterima.

## Pengujian

- `npm test`: unit laporan, suite offline/kartu lama, dan suite NFC simulasi. Memeriksa baseline/delta/nochange, rekonsiliasi manual, identitas terpisah, backupv3/restore/deduplikasi/rollback, UI browser tidak didukung dan dialog320–430px.
- `tests/CardProtocolsTest.java`: fixture respons sintetis untuk exact command, sukses/gagal/status/short response/endian serta KMT system/ID/status. Jalankan javac dengan CardProtocols.java lalu java id.tirfinance.app.CardProtocolsTest; tidak perlu Android untuk fixture ini.
- `npm run build:apk`: kompilasi plugin native dan aset lokal. Aset/signature diverifikasi saat packaging.

## Uji yang masih diperlukan

Cadangkan data lalu pasang APK update tanpa uninstall. Uji satu kartu Flazz/Mandiri/KMT di HP NFC. Bandingkan saldo pertama dengan pembaca resmi, scan ulang tanpa transaksi (tidak boleh duplikat), gunakan kartu sekali lalu scan lagi dan bandingkan selisih, tutup dialog saat scan serta uji NFC mati/kartu terlepas. Pastikan satu kartu tetap dikenali sebagai satu wallet. Jangan menyatakan dukungan produksi sebelum hasil ini tersedia.

File snapshot history lama146 transaksi tetap privat dan terpisah. Cadangan terbaru dari HP harus dibuat melalui Pengaturan; komputer ini tidak mengambil otomatis data privat aplikasi di HP.
