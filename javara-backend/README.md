# Backend Javara
`npm install`, isi `.env`, `npm run seed` (sekali, membuat tabel dan mengisi produk/toko), lalu `npm run dev`. Data dummy: `npm run dummy`.

Express, diekspor sebagai function untuk Vercel (`server.js`). Tabel tidak lagi dibuat ulang saat server mulai.

| Method | Path (/api/v1) | Fungsi |
|---|---|---|
| GET | /products?q=&category=&maxPrice= | katalog, pencarian, filter |
| GET | /products/{id} | detail |
| GET | /locations | toko |
| GET/POST | /carts/{sessionId}, /carts | muat/simpan keranjang |
| POST | /orders | dummy checkout |
| POST | /interactions | catat interaksi |
| GET | /insights (?format=csv) | ringkasan |
| POST | /chat | diteruskan ke CHATBOT_URL (ditunda) |

Skema dan seeding: `schema.js` (dijalankan lewat `seed.js`). Sumber data: `data/sources.csv`. Harga dan alamat masih perlu verifikasi.
