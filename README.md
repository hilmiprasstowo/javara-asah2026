# javara-asah2026
# Javara: One-Stop Online Shopping & Store Discovery Assistant

Prototype website one-stop untuk **Javara** (bisnis pangan natural, organik, dan artisan). Customer dapat menjelajah produk, mensimulasikan pembelian, menemukan toko, dan bertanya ke chatbot dalam satu tempat.

Capstone Project **Asah 2026** (led by Dicoding, supported by GoTo), Tim **A26-CS306**.

> **Prototype demonstrasi.** Ini pilot terpisah, bukan pengganti, salinan resmi, atau website produksi Javara. Tidak ada payment gateway, inventori aktual, marketplace, WhatsApp Business API, maupun transaksi nyata.

## Fitur

- Katalog produk dengan pencarian, filter kategori dan harga, serta detail produk
- Keranjang dan dummy checkout (pesanan simulasi tersimpan di database)
- Halaman Lokasi Toko dengan tautan Google Maps, dapat dibuka dari menu dan dari detail produk
- Ringkasan analisis interaksi dari data simulasi
- Widget chatbot produk dan lokasi berbasis RAG (**dalam pengerjaan**)

## Teknologi

| Bagian | Teknologi |
|---|---|
| Frontend | React, Vite, Tailwind CSS, Axios |
| Backend | Node.js, Express, Joi |
| Database | PostgreSQL (Neon free tier) |
| Chatbot | FastAPI, ChromaDB (lokal) / cosine numpy (Vercel), Gemini API |
| Analisis | Python, pandas, Jupyter Notebook |

## Struktur Repository

```
javara-frontend/   Antarmuka website
javara-backend/    REST API /api/v1, skema database, data CSV
analysis/          Notebook analisis, kamus data, data interaksi
```

## Menjalankan di Komputer Sendiri

Prasyarat: Node.js LTS dan akun Neon (PostgreSQL gratis).

**Backend**
```bash
cd javara-backend
cp .env.example .env      # isi DATABASE_URL dengan connection string Neon
npm install
npm run seed              # sekali saja: membuat tabel + isi produk/toko
npm run dummy             # membuat data interaksi dummy
npm run dev               # http://localhost:3000/api/v1/products
```

**Frontend**
```bash
cd javara-frontend
echo VITE_API_URL=http://localhost:3000/api/v1 > .env
npm install
npm run dev               # http://localhost:5173
```

Tanpa `VITE_API_URL`, frontend memakai data contoh bawaan.

## Deploy ke Vercel (link tetap)

Langkah lengkap ada di [`DEPLOY_VERCEL.md`](DEPLOY_VERCEL.md): tiga project Vercel (chatbot, backend, frontend) dari satu repo.

## Endpoint Utama

| Method | Path (`/api/v1`) | Fungsi |
|---|---|---|
| GET | `/products?q=&category=&maxPrice=` | Katalog, pencarian, filter |
| GET | `/products/{id}` | Detail produk |
| GET | `/locations` | Informasi toko |
| GET, POST | `/carts/{sessionId}`, `/carts` | Muat dan simpan keranjang |
| POST | `/orders` | Dummy checkout |
| POST | `/interactions` | Catat interaksi pengguna |
| GET | `/insights` (`?format=csv`) | Ringkasan analisis |
| POST | `/chat` | Diteruskan ke layanan chatbot |

## Sumber Data, Asumsi, dan Keterbatasan

- Data produk dan lokasi toko berasal dari **informasi publik Javara**. Sumber tiap data dicatat di `javara-backend/data/sources.csv`.
- Harga, stok, dan deskripsi tidak berasal dari data internal Javara. Sebagian produk belum memiliki harga dan tidak ditampilkan. Sebagian deskripsi merupakan ringkasan dari nama produk.
- **Alamat dan tautan Google Maps perlu diverifikasi Javara** sebelum dipakai di produksi. Toko Bekasi dan Semarang belum terverifikasi.
- Data pencarian, klik, pembelian, klik petunjuk arah, dan pertanyaan chatbot adalah **data dummy/synthetic** (kolom `dummy`). Tidak ada data pribadi pelanggan.
- Hasil analisis hanya gambaran awal, bukan dasar keputusan bisnis. Lihat `analysis/DATA_DICTIONARY.md`.
- Hosting free tier dapat lambat saat pertama diakses (cold start).
- Di Vercel, chatbot memakai pencarian cosine numpy sebagai pengganti ChromaDB (bundle function terbatas 500 MB). Hasil pencarian diuji identik dengan ChromaDB pada 70 pertanyaan uji.

## Status

- [x] Katalog, detail produk, keranjang, dummy checkout
- [x] Lokasi Toko
- [x] Backend, database, dan data dummy interaksi
- [x] Notebook analisis dan kamus data (hasil dan temuan perlu dilengkapi)
- [ ] Chatbot RAG dan basis pengetahuan (FAQ)
- [ ] Evaluasi 40 pertanyaan uji dan perbandingan model
- [ ] Deployment publik
- [ ] Dokumentasi teknis dan catatan hasil pengujian

## Tim

| Nama | Peran |
|---|---|
| I Made Dipa Rama Artike | AI Full-stack Developer |
| Faustine Christabell Indy Listyanto Lestiono | Next-Gen AI Engineer |
| Muhammad Hilmi Prastowo | AI Full-stack Developer |
