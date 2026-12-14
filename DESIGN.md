---
name: TirFinance
description: Sistem antarmuka catatan keuangan pribadi dan rekap bulanan.
colors:
  primary: "#245f4c"
  primary-hover: "#194a39"
  ink: "#21322d"
  muted: "#64756e"
  background: "#edf2f8"
  surface: "#ffffff"
  border: "#d3deeb"
  income: "#17633e"
  expense: "#a6362b"
  dark-background: "#16211d"
  dark-surface: "#1d2c25"
  dark-ink: "#e0e9e4"
  dark-muted: "#a6b7af"
  dark-border: "#33483e"
  dark-accent: "#8cc7ab"
  dark-income: "#8bc9a9"
  dark-expense: "#e79a84"
typography:
  headline:
    fontFamily: "Segoe UI, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "28px"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.75px"
  title:
    fontFamily: "Segoe UI, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "16px"
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: "-0.15px"
  body:
    fontFamily: "Segoe UI, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "14px"
    lineHeight: 1.5
  label:
    fontFamily: "Segoe UI, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "12px"
rounded:
  control: "7px"
  panel: "12px"
  tag: "5px"
spacing:
  compact: "8px"
  control-gap: "12px"
  group: "16px"
  section: "24px"
  page: "38px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.surface}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "42px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
---

# Design System: TirFinance

## Overview

**Creative North Star: "Catatan bulanan yang terbaca"**

Deskripsi ini menangkap implementasi yang sudah dibangun, bukan pilihan metafora yang pernah disetujui pengguna. Basis komponen adalah [Tabler](https://github.com/tabler/tabler), MIT, sesuai permintaan memakai UI dari GitHub. Arah eksplorasi awal sudah digantikan permintaan tersebut. Tidak ada comp gambar yang disetujui.

Target akhir yang dikonfirmasi adalah APK Android offline yang langsung membuka dashboard, tanpa akun, login, server, Render, atau pengisian alamat layanan. UI web responsif dibundel lokal melalui Capacitor 8 menjadi aplikasi hybrid Android, bukan UI Kotlin native. Entry APK adalah `mobile/offline-entry.js`; transaksi dan anggaran disimpan di IndexedDB melalui `mobile/local-store.js`. Pindah HP memakai cadangan dan pemulihan manual, bukan sinkronisasi akun otomatis. Tidak ada deployment atau perubahan database production dalam pekerjaan ini.

Antarmuka mengutamakan pemindaian angka, tabel, dan formulir yang familiar. Hijau membawa identitas dan tindakan utama; warna data mendukung arti pemasukan dan pengeluaran. Bahasa antarmuka Indonesia.

**Key Characteristics:**
- Navigasi dan kontrol aplikasi yang familiar.
- Permukaan datar, garis pembagi tipis, ruang antarkelompok jelas.
- Angka tabular dan status yang tetap diberi teks.
- Tema terang dan gelap memakai pasangan token masing-masing.

## Colors

Primary adalah hijau untuk tindakan dan tautan. Income dan expense merupakan warna semantik data; jangan memakainya sebagai dekorasi acak. Ink, muted, background, surface, dan border membentuk lapisan netral. Token dark mengganti peran yang sama saat tema gelap aktif.

**The Meaning Rule.** Pembedaan pemasukan, pengeluaran, dan status harus tetap terbaca melalui label atau tanda, bukan warna saja.

## Typography

Seluruh aplikasi memakai tumpukan font sistem pada frontmatter. Judul halaman berbeda jelas dari judul panel; angka keuangan menggunakan `tabular-nums`. Teks tabel aktual berukuran 13 px, keterangan 12 px, dan header tabel 11 px. Judul halaman mengecil menjadi 25 px di ponsel; angka ringkasan menjadi 21 px. Angka besar dan keterangan yang panjang boleh membungkus agar tidak terpotong.

## Layout

Desktop memakai sidebar tetap selebar 230 px, area kerja dengan padding 38 px, dan lebar maksimum 1560 px. Panel menggunakan jarak 24 px. Di bawah 1150 px sidebar menjadi 205 px; di bawah 900 px berubah menjadi drawer. Di bawah 650 px padding halaman menjadi 18 px, ringkasan menjadi dua kolom, dan panel menjadi satu kolom. Pada layar ponsel, transaksi dan rekap berubah menjadi susunan vertikal; tidak ada scroll horizontal pada halaman atau komponen. Nominal dan deskripsi panjang membungkus ke bawah. Diuji pada lebar 320, 360, 390, dan 430 px.

Pada paket Android, sidebar dan tombol drawer disembunyikan. Empat tujuan utama memakai navigasi bawah tetap dengan ikon dan label 11 px; area bawah memperhitungkan safe area perangkat. Header menampilkan merek dan ganti tema. Footer dan notifikasi diberi ruang di atas navigasi bawah.

## Elevation & Depth

Panel dan kontrol memakai garis batas tanpa shadow. Dialog memakai shadow lembut `0 20px 70px #102b2530`; notifikasi memakai `0 8px 25px #00000020`. Keduanya menandai elemen yang sementara berada di atas ruang kerja.

## Shapes

Panel dan dialog mempunyai sudut 12 px; kontrol 7 px; tag 5 px. Ikon adalah SVG stroke konsisten dengan ujung dan sambungan membulat. Ikon tidak menggantikan label tindakan yang memerlukan penjelasan.

## Components

Tombol primer hijau memiliki tinggi minimum 40 px. Input/select setinggi minimum 42 px. Hover primer menggelapkan hijau, hover outline memakai latar netral. Fokus keyboard memakai outline 3 px berjarak 3 px; kontrol nonaktif menurunkan opacity dan tidak menerima tindakan ulang.

Navigasi aktif memakai bidang hijau muda dan teks lebih tebal; `aria-current` mengumumkan halaman aktif. Tag status memuat kata seperti Berjalan dan Selesai. Ringkasan dan tabel menampilkan data asli atau status kosong/gagal; grafik memiliki tabel rekap sebagai alternatif angka. Dialog transaksi menyediakan batal, tutup, pesan gagal, serta fokus terlindungi.

Panel perbandingan bulanan menampilkan bulan selesai yang dibandingkan dengan bulan sebelumnya: label lebih hemat/lebih boros, perubahan rupiah, persentase jika bermakna, dan kategori dengan perubahan terbesar. Label lebih hemat berwarna income dan lebih boros berwarna expense; kedua status tetap memiliki teks. Saat catatan belum cukup, panel menjelaskan keterbatasan dan memberi tautan rekap. Panel selebar area konten dengan padding 20 x 24 px; pada ponsel menjadi satu kolom dengan padding 19 x 18 px.

APK langsung membuka dashboard; tidak ada layar koneksi atau login. Panel Pengaturan menjelaskan Data tersimpan di HP ini dan menyediakan Cadangkan semua data serta Impor history / pulihkan cadangan. Status proses dan kegagalan muncul di dekat tombol; impor mempertahankan ID, menolak data tidak valid secara atomik, dan tidak menggandakan transaksi yang sama. Cadangan JSON berisi transaksi serta anggaran; pemindahan ke HP lain dilakukan manual. History pribadi lama tetap berada dalam file impor terpisah dan tidak dibundel ke source atau APK publik. Tombol kembali Android menutup dialog lebih dulu atau kembali ke dashboard.

Perilaku offline telah diperiksa lewat browser: CRUD tanpa jaringan, persistensi setelah reload, pemulihan ke profil baru, deduplikasi dan validasi impor, serta lebar 320/360/390/430 px tanpa geser samping. Ini bukan klaim pengujian runtime pada perangkat Android.

Peralihan tampilan singkat (0,2 detik) dan perubahan lebar anggaran (0,3 detik) tidak menghalangi konten. Preferensi reduced motion menonaktifkan animasi dan transisi.

## Do's and Don'ts

### Do:
- **Do** pertahankan label Indonesia yang menyebut tindakan dan keadaan data.
- **Do** gunakan angka tabular dan susunan vertikal tanpa geser samping pada layar sempit.
- **Do** pasangkan warna semantik dengan teks atau tanda yang jelas.

### Don't:
- **Don't** menambahkan gradient, emoji dekoratif, atau ornamen yang tidak membantu pembacaan.
- **Don't** menampilkan data contoh sebagai data pengguna atau keberhasilan palsu ketika penyimpanan gagal.
- **Don't** mengubah komposisi aplikasi menjadi poster atau menutupi navigasi dengan ekspresi visual.

## Warna informatif — versi 3.2

Sesuai koreksi pengguna, ringkasan menjadi kartu berwarna: saldo biru solid dengan teks putih, pemasukan hijau muda, pengeluaran merah muda, surplus/defisit ungu muda. Anggaran memakai status hijau/kuning/merah dengan label teks; grafik dan legendanya berbagi warna yang sama. History memakai header biru, garis pembatas dan baris selang-seling; kategori punya badge warna konsisten (makanan jingga, transportasi biru, belanja ungu, tagihan kuning). Tema gelap memakai permukaan tersendiri. Tidak ada perubahan penyimpanan/offline/history.

Referensi penyajian: https://github.com/educoppi/finance-dashboard (kartu ringkasan dan kategori berwarna); kode aplikasi tersebut tidak disalin. Komponen tetap Tabler MIT lokal.
## Transaksi ringkas — versi 3.2

Pada HP, setiap transaksi satu baris ringkas: keterangan dan label kategori di kiri, nominal serta tanggal di kanan, menu titik tiga untuk edit/hapus. Detail lengkap muncul dalam dialog tindakan, sehingga deskripsi panjang tetap dapat dibaca tanpa membuat semua baris panjang. Tetap tanpa geser horizontal. Kartu ringkasan dan label kategori berwarna tetap membawa label teks serta tanda plus/minus.
