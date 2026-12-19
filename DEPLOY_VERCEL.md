# Deploy ke Vercel (link tetap)

Satu repo GitHub, **tiga project Vercel**, masing-masing dengan Root Directory sendiri. Hasilnya tiga URL permanen (`*.vercel.app`); yang dibagikan ke pengguna hanya URL frontend.

| Project | Root Directory | Isi |
|---|---|---|
| javara-chatbot | `javara-chatbot` | FastAPI + RAG + Gemini |
| javara-backend | `javara-backend` | Express + Joi + PostgreSQL (Neon) |
| javara-web | `javara-frontend` | React + Vite |

Prasyarat: akun GitHub, akun Vercel (login dengan GitHub), database Neon, API key Gemini.

## 1. Siapkan database (sekali, dari laptop)

```bash
cd javara-backend
cp .env.example .env        # isi DATABASE_URL dengan connection string Neon
npm install
npm run seed                # membuat tabel + mengisi produk dan toko
npm run dummy               # opsional: data interaksi dummy untuk halaman Ringkasan
```

Tabel **tidak** dibuat ulang saat deploy atau cold start. Jalankan `npm run seed` lagi hanya bila CSV produk/toko berubah (tabel products dan locations dibuat ulang; pesanan dan riwayat chat tetap).

## 2. Push ke GitHub

Ganti isi repo dengan versi ini, lalu `git add . && git commit -m "Siap deploy Vercel" && git push`.

## 3. Project chatbot

Vercel > Add New > Project > pilih repo > **Root Directory: `javara-chatbot`**.

Environment variables:

| Nama | Nilai |
|---|---|
| `GEMINI_API_KEY` | API key dari https://aistudio.google.com/apikey |

Variabel lain (`GEMINI_MODEL`, `CHUNK_STRATEGY`, `TOP_K`, `MIN_SCORE`) sudah punya default yang sama dengan konfigurasi terpilih. Deploy, lalu cek:

- `https://<chatbot>.vercel.app/health` harus berisi `"status":"ok"` dan `"llm_ready":true`
- `https://<chatbot>.vercel.app/docs` untuk Swagger

Di Vercel, penyimpan vektor otomatis `numpy` (tanpa ChromaDB, karena batas ukuran function). Untuk memaksa ChromaDB di lingkungan lain: `VECTOR_STORE=chroma`.

## 4. Project backend

**Root Directory: `javara-backend`**. Environment variables:

| Nama | Nilai |
|---|---|
| `DATABASE_URL` | connection string Neon (pilih yang pooled, berakhiran `-pooler`) |
| `CHATBOT_URL` | `https://<chatbot>.vercel.app` (tanpa `/chat`, tanpa garis miring akhir) |
| `CORS_ORIGIN` | isi nanti di langkah 6 |

Deploy, lalu cek `https://<backend>.vercel.app/api/v1/products`.

## 5. Project frontend

**Root Directory: `javara-frontend`**, Framework Preset: Vite. Environment variable:

| Nama | Nilai |
|---|---|
| `VITE_API_URL` | `https://<backend>.vercel.app/api/v1` |

Deploy. Nilai ini dibaca **saat build**: bila diubah, lakukan Redeploy.

## 6. Hubungkan CORS

Di project backend, set `CORS_ORIGIN=https://<frontend>.vercel.app` (beberapa asal boleh, pisahkan dengan koma), lalu Redeploy backend.

## 7. Uji end-to-end

Buka URL frontend di ponsel dan desktop: cari produk > tambah ke keranjang > dummy checkout (coba telepon salah, harus ditolak) > Lokasi Toko > tanya chatbot ("di mana lokasi toko Kemang?", lalu pertanyaan di luar konteks). Buka halaman Ringkasan. Catat hasilnya sebagai bukti pengujian.

## Masalah umum

- **Muncul halaman login Vercel saat link dibuka:** pakai domain production `nama-project.vercel.app` (bukan URL panjang per-deployment), atau atur Settings > Deployment Protection.
- **Frontend menampilkan data contoh:** `VITE_API_URL` kosong saat build. Isi, lalu Redeploy.
- **Error CORS di browser:** `CORS_ORIGIN` belum sama persis dengan URL frontend (termasuk `https://`, tanpa garis miring akhir).
- **Chatbot 502 / lambat pada pertanyaan pertama:** function sedang cold start (indeks dibangun ulang, beberapa detik). Coba lagi; backend menunggu sampai 30 detik.
- **Build chatbot gagal karena ukuran:** tambahkan env `VERCEL_ANALYZE_BUILD_OUTPUT=1`, deploy ulang, dan lihat paket terbesar di log. Dependensi sekarang sekitar 340 MB dari batas 500 MB.
- **Neon tidur (free tier):** request pertama setelah lama diam bisa lambat beberapa detik.
