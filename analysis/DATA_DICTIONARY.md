# Kamus Data
**Catatan:** data interaksi berlabel dummy kecuali dihasilkan dari pemakaian prototype. Tidak ada data pribadi pelanggan.

## interactions.csv
| Kolom | Arti | Contoh |
|---|---|---|
| id | Urutan kejadian | 12 |
| type | Jenis: `search` cari, `view` buka produk, `direction` klik Google Maps, `chat` pertanyaan chatbot, `purchase` pesanan simulasi | search |
| value | Isi: kata kunci, ID produk, nama toko, pertanyaan, atau nomor pesanan | gula kelapa |
| session_id | Penanda satu pengunjung (anonim) | dummy-3 |
| dummy | true bila data buatan skrip `npm run dummy` | true |
| created_at | Waktu kejadian | 2026-12-10 20:00:00 |

## insights_hasil.csv
| Kolom | Arti |
|---|---|
| metrik | `pencarian`, `pertanyaan`, atau `rasio_petunjuk_arah_persen` |
| nama | Kata kunci atau pertanyaan |
| nilai | Jumlah kejadian atau persen |

## Aturan pembersihan
Baris tanpa `type`/`value` dibuang. Duplikat persis dibuang. Teks `search` dan `chat` diubah ke huruf kecil dan dirapikan spasinya. Tipe di luar lima nilai di atas dibuang.

## Keterbatasan
Data dummy tidak mewakili perilaku pelanggan sebenarnya. Hasil dipakai sebagai gambaran, bukan keputusan bisnis.
