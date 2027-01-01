# Cosmic Orrery — Ensiklopedia 3D Interaktif Tata Surya (WebAR)

**Cosmic Orrery** adalah aplikasi **WebAR (Augmented Reality berbasis browser)** untuk menjelajahi Tata Surya dalam bentuk model 3D interaktif. Cukup buka tautan web di **webcam laptop, HP Android, atau iPhone (Safari)** lalu arahkan kamera ke 1 kartu marker cetak — **tanpa perlu install `.apk` dan tanpa butuh `.env`**.

---

## Fitur Utama

- **Tata Surya Lengkap (10 Benda Langit):** Matahari, Merkurius, Venus, Bumi, Mars, Jupiter, Saturnus, Uranus, Neptunus, hingga **Pluto** (planet kerdil di Sabuk Kuiper).
- **Bulan Mengorbit Bumi (Bisa Diklik):** Bulan berputar lembut mengelilingi Bumi dan dapat diklik (di Orbit View maupun saat fokus pada Bumi) untuk melihat kartu data lengkapnya.
- **Komet Halley & Bintang Jatuh:** Komet Halley dengan ekor ion biru dan ekor debu keemasan melintas di ruang latar luar, menghilang, lalu muncul kembali dari arah acak — **bisa diklik untuk membuka kartu data komet**. Dilengkapi pula 3 bintang jatuh di latar setiap 3–5 detik.
- **Mode AR Ruang Angkasa Gelap + Toggle Kamera:** Begitu kartu ter-scan, latar otomatis berubah menjadi ruang angkasa gelap berbintang agar planet terlihat kontras dan tajam. Tersedia tombol **`Angkasa` / `Kamera`** di kanan atas untuk beralih ke tampilan kamera asli kapan saja.
- **Focus Mode & Zoom In / Zoom Out:** Tap planet (atau pilih dari strip bawah) untuk memutar 360° dengan nyaman meski kartu digeser. Mendukung **zoom in/out** lewat *pinch* 2 jari, *scroll* mouse, maupun tombol `−` / `+`.
- **Exploded View (Struktur Internal):** Membelah planet secara halus untuk menampilkan lapisan dalam (inti, mantel, kerak/atmosfer) lengkap dengan garis anotasi ilmiah yang bisa diklik.
- **Perbandingan Skala (`vs Bumi` / `vs Bulan`):** Membandingkan ukuran planet terhadap Bumi secara langsung (otomatis menjadi `vs Bulan` saat melihat Bumi).
- **Narasi Suara Bahasa Indonesia & Soundscape:** 10 rekaman narasi Bahasa Indonesia lengkap dengan transkrip layar, ditambah suara *ambient* ruang angkasa dan efek klik halus berbasis Web Audio API (otomatis meredup saat narasi berjalan).
- **Kuis Interaktif 3D:** 5 soal acak dari bank 16 pertanyaan astronomi yang dijawab dengan **mengetuk langsung planetnya di model 3D**.
- **Mode 3D Preview (Tanpa Marker):** Alternatif langsung jika ingin melihat seluruh fitur tanpa kamera atau kartu fisik.

---

## Teknologi yang Digunakan

Seluruh aplikasi berjalan 100% di sisi browser (*static web app*), tanpa backend dan tanpa file `.env`:

- **Frontend:** React 19, TypeScript 7, Vite 8, Tailwind CSS v4, Framer Motion 15, Zustand 5
- **3D & WebAR:** Three.js 0.188 (custom GLSL shaders) + MindAR 1.2.5 (Image Tracking)
- **Audio:** Rekaman `.mp3` Bahasa Indonesia + Web Audio API (ambient & micro-SFX prosedural)
- **Testing:** Vitest 5 + Testing Library (`64` automated tests)

---

## Cara Menjalankan di Komputer Lokal

Pastikan **Node.js** sudah terpasang, lalu jalankan:

```powershell
npm install
npm run dev
```

Buka **`http://localhost:5173`** di Chrome atau Edge (webcam laptop langsung bisa dipakai di `localhost`).

### Menguji Kamera di HP (Satu Wi-Fi)

Kamera di HP mewajibkan koneksi **HTTPS**. Jalankan server dev dengan HTTPS lokal:

- **Windows PowerShell:**
  ```powershell
  $env:HTTPS='true'; npm run dev:https
  ```
- **Mac / Linux / Git Bash:**
  ```bash
  HTTPS=true npm run dev:https
  ```

Lalu buka alamat **`https://<IP-laptop>:5173`** yang tampil di terminal dari browser HP (setujui peringatan sertifikat lokal *Advanced → Proceed* sekali).

---

## Mencetak Kartu Marker Fisik

File Kartu Peta Bintang siap cetak tersedia di folder `public/targets/`:
- `public/targets/orrery-marker-print.pdf` — **A5 Landscape** (bisa diskalakan ke A4)
- `public/targets/orrery-marker-print.png` — Resolusi tinggi 300 DPI

**Tips cetak agar tracking stabil:**
- Cetak di kertas **HVS 100gsm, Art Carton, atau kertas *matte***.
- **Hindari laminasi *glossy*** karena pantulan cahaya lampu dapat mengganggu kamera.

---

## Perintah Penting

```powershell
npm test          # Menjalankan seluruh unit & component tests (Vitest)
npm run typecheck # Pengecekan tipe TypeScript
npm run build     # Build produksi ke folder dist/
```

### Regenerasi Aset (Opsional)

```powershell
node scripts/generate-assets.mjs      # Membuat ulang marker (PNG/PDF/.mind) & tekstur planet
node scripts/generate-voiceovers.mjs  # Membuat ulang audio narasi Bahasa Indonesia (.mp3)
```

---

## Struktur Folder Ringkas

```text
├── public/
│   ├── targets/       # Kartu marker cetak (PDF/PNG) & target MindAR (.mind)
│   ├── textures/      # Tekstur planet dua tingkat (orbit & detail)
│   └── audio/         # 10 narasi suara Bahasa Indonesia (.mp3)
├── scripts/           # Skrip generator marker, tekstur, dan voice-over
├── src/
│   ├── audio/         # AudioManager (narasi) & SoundscapeEngine (Web Audio SFX)
│   ├── components/    # Komponen antarmuka HUD (Observatory Editorial)
│   ├── data/          # Data 10 benda langit & bank 16 soal kuis
│   ├── engine/        # Engine 3D Three.js, MindAR, shaders, komet, & starfield
│   ├── store/         # State management aplikasi (Zustand)
│   └── styles/        # Token warna & styling Tailwind CSS v4
└── tests/             # Pengujian otomatis Vitest
```
