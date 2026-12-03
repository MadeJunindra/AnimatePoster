# Poster ke Video

Ubah poster story (1080×1920) jadi video animasi MP4 untuk IG Story, langsung di browser. Tanpa server, tanpa build step. Bisa di-install sebagai PWA.

## Cara pakai
1. Buka web-nya, drag poster ke preview (atau pilih / tempel gambar).
2. Pilih preset animasi, efek latar, dan durasi.
3. (Opsional) Klik elemen di preview untuk mengatur animasinya sendiri: peran, efek masuk, gerak setelahnya, tambahan, geser waktu, atau sembunyikan. Klik lagi di tempat yang sama untuk memilih kartu yang membungkusnya.
4. Pilih format (MP4 / GIF) dan rasio (9:16, 4:5, 1:1). Centang *Elemen keluar di akhir* untuk video yang di-loop.
5. Klik **Buat video**, lalu **Simpan** atau **Bagikan** (di HP).

Latar polos dan latar bertekstur halus (pola, grain) dideteksi otomatis; teksturnya tetap dipertahankan di video. Elemen yang saling menempel/tumpang-tindih (kartu di atas ilustrasi, tombol di atas gambar) bisa dipisah dengan **Tandai elemen manual**: tarik kotak di sekelilingnya. Poster berlatar foto penuh tanpa tanda manual dapat efek zoom pelan.

**Layer (hasil paling bersih):** ekspor poster dasar tanpa elemen tertentu (mis. tombol DM), lalu ekspor elemen itu sebagai PNG transparan berukuran sama dengan poster (1080×1920) di posisi aslinya. Klik **Tambah layer** atau drag poster + semua PNG sekaligus: gambar tanpa transparansi jadi poster dasar, PNG transparan jadi layer di atasnya. Bagian transparan dianggap latar, jadi elemen di layer terpotong rapi tanpa perlu menebak isi di belakangnya.

PNG yang bukan seukuran poster (mis. vector tombol saja) ditaruh di tengah dan langsung masuk mode **Atur posisi**: geser di preview, tarik kotak kuning di sudut untuk ubah ukuran (atau slider), tombol panah untuk geser halus, lalu **Selesai**. Posisi layer bisa diatur ulang kapan saja lewat tombol **Atur** di daftar layer.

## Struktur
```
index.html                 halaman utama
manifest.webmanifest, sw.js  PWA (install + offline)
src/app.js                 UI, playback, simpan/bagikan
src/segment.js             deteksi latar + potong poster jadi elemen + tebak perannya
src/render.js              timeline + menggambar satu frame
src/export.js              encode MP4 (WebCodecs + mp4-muxer), fallback MediaRecorder
src/effects/backgrounds.js EFEK LATAR  (hujan, salju, kilau, bokeh, konfeti, gelembung, debu, garis cahaya, gradasi, grain, grid)
src/effects/animations.js  EFEK ANIMASI: ENTRANCES (masuk), LOOPS (setelah masuk), EXTRAS (kilau, cincin, garis bawah, bintang) + PRESETS
vendor/mp4-muxer.js        mp4-muxer 5.2.1 (MIT)
vendor/gifenc.esm.js       gifenc 1.0.3 (MIT) untuk ekspor GIF
```

## Menambah efek
**Efek latar** — tambah entri di `BACKGROUNDS` (`src/effects/backgrounds.js`):
```js
salju: { name: 'Salju', draw(g, t, e) { /* gambar di canvas g pada detik t */ } },
```
Otomatis muncul di UI.

**Efek animasi** — tambah entri di `ENTRANCES` (cara elemen masuk) atau `LOOPS` (gerak setelah masuk) di `src/effects/animations.js`, lalu pakai id-nya di salah satu `PRESETS`.
Peran elemen yang dideteksi: `panel` (kartu), `panelNested` (kartu di dalam kartu), `image` (foto), `reveal` (judul besar), `hero` (harga/angka), `badge` (logo), `hline`/`vline` (garis), `cta` (tombol), `text`.

Setiap rilis: naikkan `VERSION` di `sw.js` supaya PWA di HP ikut update.

## Deploy
Static site — di Vercel cukup **Import Project** dari repo ini, Framework Preset: **Other**, tanpa build command.
