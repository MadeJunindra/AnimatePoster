# Poster ke Video

Ubah poster story (1080×1920) jadi video animasi MP4 untuk IG Story, langsung di browser. Tanpa server, tanpa build step. Bisa di-install sebagai PWA.

## Cara pakai
1. Buka web-nya, drag poster ke preview (atau pilih / tempel gambar).
2. Pilih efek animasi, efek latar, dan durasi.
3. Klik **Buat video MP4**, lalu **Simpan video** atau **Bagikan ke IG** (di HP).

Paling bagus untuk poster berlatar polos. Poster berlatar foto/gradasi dapat efek zoom pelan.

## Struktur
```
index.html                 halaman utama
manifest.webmanifest, sw.js  PWA (install + offline)
src/app.js                 UI, playback, simpan/bagikan
src/segment.js             deteksi latar + potong poster jadi elemen + tebak perannya
src/render.js              timeline + menggambar satu frame
src/export.js              encode MP4 (WebCodecs + mp4-muxer), fallback MediaRecorder
src/effects/backgrounds.js EFEK LATAR  (hujan, kilau, bokeh, konfeti, gelembung, grid…)
src/effects/animations.js  EFEK ANIMASI (masuk, loop, extra) + preset
vendor/mp4-muxer.js        mp4-muxer 5.2.1 (MIT)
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
