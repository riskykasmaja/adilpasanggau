# Materi Promosi Video ADIL — Storyboard, Naskah VO, & Prompt Mix Nano Banana

**Aplikasi:** ADIL (Antrean Dinamis & Integrasi Lokasi) — Pengadilan Agama Sanggau  
**Durasi Target:** 60 detik (Utama 16:9 & Reels/TikTok 9:16)  
**Estetika Visual:** Deep Obsidian (`#0b120f`), Champagne Gold (`#c9a252`), Warm Alabaster (`#faf9f6`) — berwibawa, modern, bebas efek norak.

---

## 1. Storyboard & Naskah Voiceover (60 Detik)

| Adegan | Waktu | Visual & Sumber Aset | Teks Layar (Lower-Third) | Naskah Voiceover (Bahasa Indonesia) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Hook Gedung** | `00:00–00:08` | `hero-atrium.jpg` / klip Veo fasad pagi + transisi logo `adil-mark-banana.png` | **ADIL · PA SANGGAU** / *Antrean Dinamis & Integrasi Lokasi* | *"Menunggu sidang kini tidak perlu lagi berdesakan atau datang terlalu pagi."* |
| **2. Masalah & Solusi** | `00:08–00:18` | `hero-func-arrival.jpg` / klip Veo pihak cek ponsel di halaman | **1. Ambil Antrean dari Mana Saja** / *Verifikasi Nama + NIK Terintegrasi SIPP* | *"Cukup buka ADIL dari ponsel, masukkan nama dan NIK. Sistem mencocokkan jadwal sidang Anda secara otomatis."* |
| **3. Prioritas Dinamis** | `00:18–00:30` | Screen recording `/` (Boarding Pass + Papan Antrean) di-frame mockup | **2. Antrean Dinamis Real-Time** / *Tiba Lebih Awal, Terlayani Lebih Dahulu* | *"Posisi antrean bergerak dinamis. Yang hadir lebih dulu di pengadilan otomatis mendapat prioritas."* |
| **4. Anti-Fake GPS & QR** | `00:30–00:42` | `hero-func-qr.jpg` / klip Veo scan QR standee + `/display` | **3. Check-In QR Dinamis 45 Detik** / *Geofence Akurat & Anti-Manipulasi* | *"Setibanya di PA Sanggau, cukup pindai QR dinamis di ruang tunggu atau konfirmasi petugas—cepat, transparan, dan akurat."* |
| **5. Panel Petugas & ZI** | `00:42–00:52` | Screen recording `/petugas` (Antrean Live + Peta OTW + Eviden ZI) | **Terintegrasi Panel Petugas & Eviden ZI** / *SIPP 100% Read-Only & Patuh UU PDP* | *"Seluruh pergerakan terpantau aman di panel petugas dan langsung terekam sebagai eviden Zona Integritas."* |
| **6. Closing** | `00:52–01:00` | `hero-slide-3.jpg` (senja PA Sanggau) + lockup `adil-mark-banana.png` | **ADIL — Pengadilan Agama Sanggau** / *Melayani Tanpa Batas, Berkeadilan* | *"ADIL, wujud nyata inovasi pelayanan publik Pengadilan Agama Sanggau. Siap direplikasi untuk peradilan agama Indonesia."* |

---

## 2. Prompt Mix Nano Banana / Gemini Veo (Image-to-Video)

Gunakan gambar referensi yang sudah ada di folder `frontend/public/` untuk dihidupkan di **Nano Banana / Gemini Veo / Kling / Runway**, lalu masukkan hasil `.mp4`-nya ke sel upload pada **Google Colab** (`ADIL_Video_Promo_Colab.ipynb`):

1. **Klip 1 (dari `hero-atrium.jpg` — 6 detik):**
   > *"Slow cinematic drone push-in toward the cream and maroon Pengadilan Agama Sanggau courthouse facade at golden morning hour. Indonesian red-and-white flag gently waving in a soft breeze, palm leaves swaying subtly, warm sunlight gliding across the pillars. Keep building 100% faithful, steady luxury architectural camera movement, no text."*
2. **Klip 2 (dari `hero-func-arrival.jpg` — 6 detik):**
   > *"Subtle natural motion: the neatly dressed Indonesian visitor calmly glances at their smartphone screen and looks up toward the courthouse entrance with a composed expression. Tree shadows and leaves gently rustle in warm morning light, shallow depth of field, slow handheld-stabilized dolly right."*
3. **Klip 3 (dari `hero-func-qr.jpg` — 6 detik):**
   > *"Smooth close-up rack focus from the visitor's hand holding a smartphone framing the glowing dark-emerald QR standee toward the sunlit courthouse veranda behind it. Soft morning light shimmer, steady cinematic camera."*
4. **Klip 4 (dari `hero-slide-3.jpg` — 6 detik):**
   > *"Serene early twilight time-lapse feel: warm golden architectural uplights softly illuminate the four cream pillars of PA Sanggau as the deep blue dusk sky gently deepens and warm interior window lights glow steadily. Slow architectural tilt up."*

---

## 3. Cara Pakai Google Colab (`ADIL_Video_Promo_Colab.ipynb`)

1. Buka [Google Colab](https://colab.research.google.com/) → **File → Upload notebook** → pilih `docs/promosi/ADIL_Video_Promo_Colab.ipynb`.
2. Jalankan sel **1 & 2** untuk mengunduh aset resmi ADIL dari GitHub (`riskykasmaja/adilpasanggau`) dan membuat Voiceover Bahasa Indonesia otomatis (`edge-tts`).
3. *(Opsional)* Upload klip video hasil **Nano Banana / Veo** atau rekaman layar aplikasi (`screen_portal.mp4`, `screen_petugas.mp4`) ke folder `clips/` — jika tidak diupload, Colab otomatis memakai gambar resmi ADIL dengan animasi Ken Burns halus.
4. Jalankan sel **3 & 4** untuk merender dan mengunduh:
   - `ADIL_Promo_Landscape_1080p.mp4` (untuk YouTube, TV Ruang Tunggu, & lampiran SINOVA Badilag)
   - `ADIL_Promo_Reels_9x16.mp4` (untuk Instagram Reels & TikTok PA Sanggau)
