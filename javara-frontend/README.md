# Javara: prototype frontend
Jalankan: `npm install` lalu `npm run dev`.

## Panduan singkat
Cari produk, tambahkan ke keranjang, isi formulir simulasi. Lokasi toko ada di menu dan detail produk.

## Backend
Tanpa `VITE_API_URL`, aplikasi memakai data tiruan (`src/data.js`).
Untuk menyambungkan, salin `.env.example` ke `.env`, isi URL, lalu sesuaikan `src/api.js` dengan kontrak API.

## Keterbatasan
Data contoh dari mockup, belum diverifikasi. Keranjang hilang saat halaman dimuat ulang. Belum ada foto produk.
