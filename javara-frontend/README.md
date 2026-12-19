# Javara: prototype frontend
Jalankan: `npm install` lalu `npm run dev`.

## Panduan singkat
Cari produk, tambahkan ke keranjang, isi formulir simulasi. Lokasi toko ada di menu dan detail produk.

## Backend
Tanpa `VITE_API_URL`, aplikasi memakai data tiruan (`src/data.js`).
Untuk menyambungkan, salin `.env.example` ke `.env` dan isi `VITE_API_URL` (contoh: `https://javara-backend.vercel.app/api/v1`). Di Vercel, isi variabel yang sama di Settings > Environment Variables lalu redeploy (nilai dibaca saat build).

## Keterbatasan
Data contoh dari mockup, belum diverifikasi. Keranjang hilang saat halaman dimuat ulang. Belum ada foto produk.
