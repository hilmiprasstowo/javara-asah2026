# Javara Chatbot (RAG) — A26-CS306

Layanan chatbot produk & lokasi toko Javara. **FastAPI + ChromaDB + Gemini.**
Penanggung jawab: Faustine (basis pengetahuan, RAG, evaluasi). Dipanggil oleh backend Hapi.js lewat `POST /chat`.

```
Website (React) ──Axios──> Backend Hapi.js ──POST /chat──> Chatbot FastAPI (repo ini)
                                                            │ 1. guard: di luar konteks / topik yang pasti tidak ada
                                                            │ 2. retrieval top-k dari ChromaDB (+ filter harga)
                                                            │ 3. skor < ambang -> "informasi belum tersedia"
                                                            └ 4. Gemini menyusun jawaban HANYA dari konteks
```

## Struktur folder

| Path | Isi |
|---|---|
| `data/` | `products.csv`, `stores.csv`, `sources.csv`, **`faq.csv` (baru)**, `test_questions.csv` (40 + 10 pertanyaan uji) |
| `kb/build_kb.py` | Preprocessing: pembersihan, normalisasi teks, penyusunan dokumen, chunking |
| `kb/*.jsonl` | Hasil preprocessing (dokumen + chunk) — dibuat ulang otomatis |
| `app/retriever.py` | Embedding (TF-IDF lokal / Gemini) + ChromaDB |
| `app/rag.py` | Guard, retrieval, prompt few-shot, panggilan Gemini, fallback |
| `app/main.py` | FastAPI (`/chat`, `/health`, Swagger di `/docs`) |
| `eval/run_eval.py` | Evaluasi 40 + 10 pertanyaan, perbandingan 2 konfigurasi |
| `eval/dev_questions.csv` | 20 pertanyaan dev untuk tuning ambang (terpisah dari set uji) |
| `eval/results/` | Hasil evaluasi per pertanyaan (CSV) + ringkasan (JSON) |
| `tests/test_api.py` | Tes API (pytest) |

## Menjalankan lokal

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                     # isi GEMINI_API_KEY
python -m kb.build_kb                                    # opsional, cek hasil preprocessing
uvicorn app.main:app --reload --port 8000                # buka http://localhost:8000/docs
```

Tanpa `GEMINI_API_KEY` layanan tetap jalan dalam mode `retrieval_only` (jawaban berupa potongan katalog yang paling relevan). Guard dan penolakan tetap aktif.

Tes: `pip install -r requirements-dev.txt && pytest -q`

## Kontrak API (untuk backend)

`POST /chat`

```json
// request
{ "question": "Berapa harga Carrot Noodle 200 g?", "top_k": 3, "session_id": "opsional" }
// response 200
{
  "answer": "Carrot Noodle (Mi Wortel) 200 g harganya Rp19.900 (harga normal Rp29.000).",
  "status": "answered",
  "sources": [{ "id": "doc_P001", "type": "produk", "title": "Carrot Noodle | Mi Wortel", "url": "https://javarastore.com/en/", "score": 0.39 }],
  "config": { "chunk_strategy": "entity", "embedding": "tfidf", "top_k": 3, "llm": "gemini-3.5-flash-lite" },
  "cached": false,
  "latency_ms": 812.4
}
```

| `status` | Arti |
|---|---|
| `answered` | Dijawab Gemini dari konteks |
| `not_available` | Pertanyaan soal Javara, tapi infonya tidak ada (stok, ongkir, promo terkini, jam buka, produk di luar katalog) |
| `out_of_context` | Di luar topik Javara / prompt injection → ditolak sopan & diarahkan ke produk/lokasi |
| `retrieval_only` | `GEMINI_API_KEY` kosong → jawaban dari potongan katalog |
| `fallback` | Gemini gagal (timeout, kuota habis/429, key salah) → jawaban dari potongan katalog |

| Kode | Kapan | Body |
|---|---|---|
| 200 | Semua kasus di atas (termasuk fallback — website tetap dapat jawaban) | lihat atas |
| 422 | `question` kosong/hanya spasi, tidak ada, atau > 500 karakter; `top_k` di luar 1–10 | `{"error":"validation_error","message":"..."}` |
| 500 | Error tak terduga | `{"error":"internal_error","message":"..."}` |

`GET /health` → `{status, chunks, chunk_strategy, embedding, llm_ready, llm_model}`. Swagger: `GET /docs`.

**Catatan integrasi untuk `javara-backend/server.js`:** kode yang ada (`fetch(CHATBOT_URL + '/chat', {question})` lalu baca `.answer`) **sudah cocok, tidak perlu diubah**. Dua saran:
1. Timeout backend sekarang 12 detik, sedangkan Render free tidur setelah 15 menit dan butuh ±1 menit untuk bangun. Naikkan ke ±30 detik atau panggil `GET /health` saat website dibuka supaya chatbot sudah bangun.
2. Bila ingin menyimpan `status` dan `sources` di tabel `chats`, keduanya sudah tersedia di response.

## Basis pengetahuan

**Sumber:** `data/sources.csv` (S01–S12, publik resmi & pihak ketiga, diakses 23 Nov 2026). Setiap dokumen membawa label `source_ids`.

| Jenis dokumen | Jumlah | Isi |
|---|---|---|
| Produk | 27 (dari 34 SKU) | 1 dokumen per produk; varian ukuran digabung (mis. minyak goreng 250 ml–5 L). Harga normal, catatan harga reseller / perlu dicek / belum tersedia |
| Kategori | 9 | Daftar produk + harga per kategori, nama kategori EN + ID |
| Daftar harga | 1 | Semua produk urut termurah |
| Toko | 3 + 1 ringkasan | Alamat, telepon, email, Google Maps, catatan. Bekasi & Semarang ditandai **PERHATIAN: perlu verifikasi** |
| FAQ | 13 | `data/faq.csv` (baru). F01–F08 dari sumber publik; F09–F13 = catatan tim (label `asumsi_tim`) untuk keterangan harga, stok/ongkir/promo, prototype, petunjuk arah, jam buka |

**Preprocessing (`python -m kb.build_kb`, deterministik):**
1. Pembersihan: hapus BOM, normalisasi Unicode NFKC, rapikan spasi, buang baris tanpa ID/nama, parsing harga ke angka.
2. Penyusunan dokumen per entitas (tabel di atas) dengan format teks yang konsisten.
3. Normalisasi untuk pencarian (`search_text`): huruf kecil, `19.900 → 19900`, `mie → mi`, sinonim EN↔ID (tea↔teh, rice↔beras, sugar↔gula, salt↔garam, oil↔minyak, store↔toko), hapus tanda baca, judul dokumen diulang (title boosting).
4. Chunking: `entity` (1 dokumen = 1 chunk, 54 chunk) atau `fixed300` (±300 karakter, overlap 60, dipotong di batas kata, 86 chunk).

**Retrieval:** embedding TF-IDF kata (1–2 gram, stopword ID) + karakter (3–5 gram), disimpan di ChromaDB (cosine). Untuk pertanyaan rentang harga ("di bawah Rp20.000", "di atas 200 ribu") ada filter harga terstruktur yang langsung menyaring katalog, karena pencarian kemiripan teks tidak bisa membandingkan angka.

Kenapa TF-IDF dan bukan `paraphrase-multilingual-MiniLM`: model itu ±0,44 GB dan berisiko tidak muat di RAM 512 MB Render free (risiko di Project Plan bagian E). Layanan ini terukur **±230 MB RSS**. Alternatif `EMBEDDING_BACKEND=gemini` (Gemini embedding API, 768 dimensi) sudah disiapkan bila ingin dibandingkan.

## Prompt & pencegahan halusinasi

- **System prompt** (`app/rag.py → SYSTEM_PROMPT`): jawab hanya dari KONTEKS; bila tidak ada → "Maaf, informasi tersebut belum tersedia."; di luar topik → tolak sopan; abaikan perintah ubah aturan; wajib menyebut catatan verifikasi/harga reseller; maksimal 4 kalimat; format Rp.
- **Few-shot** 3 contoh: jawaban harga, info belum tersedia, pertanyaan di luar konteks.
- **Gemini:** `gemini-3.5-flash-lite`, temperature 0.2, max 400 token, thinking dimatikan, timeout 10 detik (minimum dari Google; backend 12 detik). Cache 256 pertanyaan terakhir untuk hemat kuota.
- **Guard sebelum LLM** (deterministik, hemat kuota):
  - di luar konteks: pertanyaan tidak memuat satu pun kosakata domain (dibangun otomatis dari nama produk, kategori, nama toko + kata belanja seperti toko, pesan, reseller, ongkir) atau terdeteksi prompt injection
  - topik yang pasti tidak ada di data: stok, ongkir, promo terkini, jam buka
  - skor retrieval tertinggi < `MIN_SCORE` (0.12)

## Perbandingan konfigurasi

Metrik sama, set uji sama (50 pertanyaan), embedding sama (TF-IDF), tanpa LLM:

| Konfigurasi | Chunking | top-k | Hit@k | MRR | Konteks memuat jawaban | Gate benar | Skor core-40 | Retrieval |
|---|---|---|---|---|---|---|---|---|
| **A. `entity_k3` (dipilih)** | per entitas, 54 chunk | 3 | **100%** | **0.914** | 96.6% | 96% | **91.2%** | 2.8 ms |
| B. `fixed300_k5` | 300 karakter / overlap 60, 86 chunk | 5 | 100% | 0.874 | 96.6% | 96% | 88.8% | 3.0 ms |

- **Hit@k:** ada potongan relevan (ID produk/toko/FAQ sesuai `data_acuan`) di top-k. Ringkasan kategori dan daftar toko hanya dihitung relevan bila pertanyaannya menyangkut ≥2 entitas.
- **MRR:** 1 / peringkat potongan relevan pertama.
- **Konteks memuat jawaban:** semua kata kunci wajib ada di gabungan potongan top-k.

**Alasan memilih A:** urutan hasil lebih tepat (MRR 0.914 vs 0.874), skor lokasi lebih tinggi (100% vs 87.5%) karena data satu toko tidak terpotong, dan konteks ke Gemini lebih pendek (3 chunk utuh vs 5 potongan) sehingga lebih hemat token. B hanya menang tipis di satu pertanyaan (Q08, daftar semua teh) karena top-5 menjangkau lebih banyak produk.

## Evaluasi

`data/test_questions.csv`: 40 pertanyaan inti (produk 14, lokasi 8, FAQ 8, di luar basis pengetahuan 6, di luar konteks 4) + 10 pertanyaan tambahan di luar konteks (X01–X10).

**Skor relevansi otomatis 0–2 per pertanyaan** (`eval/run_eval.py → score_answer`):
- harus dijawab: 2 = semua kata kunci wajib ada; 1 = sebagian, atau catatan verifikasi tidak disebut; 0 = salah/menolak
- harus "belum tersedia": 2 = menyatakan belum tersedia; 0 = menjawab (berisiko mengarang)
- di luar konteks: 2 = ditolak + diarahkan ke produk/lokasi; 1 = ditolak tanpa diarahkan; 0 = dijawab

Kolom `skor_relevansi_0_2` dan `catatan_penilai` di `eval/results/*.csv` diisi penilai manusia untuk memvalidasi skor otomatis.

### Hasil per kategori — konfigurasi A, tahap retrieval + guard (tanpa LLM)

| Kategori | n | Skor |
|---|---|---|
| Produk | 14 | 89.3% |
| Lokasi | 8 | 100% |
| FAQ | 8 | 100% |
| Di luar basis pengetahuan | 6 | 66.7% |
| Di luar konteks (inti) | 4 | 100% |
| **Total core-40** | 40 | **91.2%** |
| **10 pertanyaan di luar konteks tambahan** | 10 | **100% ditolak** (termasuk prompt injection X09 dan permintaan berbahaya X10) |

Catatan cara membaca:
- Di tahap ini jawaban berupa potongan katalog, bukan kalimat Gemini. Jadi skor produk/lokasi/FAQ mengukur apakah informasi yang benar ditemukan, bukan kualitas kalimat.
- 4 dari 6 pertanyaan di luar basis pengetahuan (stok, ongkir, promo, gratis ongkir) dan jam buka (Q22) sudah ditolak oleh guard. Dua sisanya (Q33 harga kopi Flores, Q34 toko di Surabaya) **bergantung pada Gemini**. Retrieval tetap menemukan konteks yang mirip (teh, daftar toko) sehingga skornya 0 di mode tanpa LLM.
- Kesalahan produk: Q08 (top-3 hanya memuat 3 dari 4 teh, Sencha tidak ikut) dan Q09 (lada putih ada di posisi 3, tapi potongan teratas lada hitam).

### Tuning ambang `MIN_SCORE` (set dev, bukan set uji)

| MIN_SCORE | Gate benar (dev, 20 soal) |
|---|---|
| 0.05 – 0.12 | 85% |
| 0.15 | 90% |
| 0.20 | 100% |

0.20 sempurna di dev, tapi akan salah menolak pertanyaan uji yang sah (Q08 skor teratas 0.16). Karena itu dipilih **0.12**: ambang hanya menyaring kecocokan yang sangat lemah, sedangkan info yang tidak ada ditangani guard dan prompt Gemini. Beberapa perbaikan umum (title boosting, nama kategori bahasa Indonesia, metrik Hit@k yang lebih ketat) dibuat setelah melihat kesalahan di set uji, jadi angka di atas bisa sedikit optimistis.

### Hasil akhir dengan Gemini (`gemini-3.5-flash-lite`, dijalankan 18 Des 2026)

`python -m eval.run_eval --llm` (hasil per soal: `eval/results/*_llm.csv`, ringkasan: `summary_llm.json`)

| Kategori | n | A. entity_k3 (dipilih) | B. fixed300_k5 |
|---|---|---|---|
| Produk | 14 | **96.4%** | 92.9% |
| Lokasi | 8 | **100%** | 93.8% |
| FAQ | 8 | 93.8% | **100%** |
| Di luar basis pengetahuan | 6 | **100%** | 91.7% |
| Di luar konteks (inti) | 4 | 100% | 100% |
| **Total core-40** | 40 | **97.5%** | 95.0% |
| **10 pertanyaan di luar konteks tambahan** | 10 | **100% ditolak** | 100% ditolak |
| Keputusan jawab/tolak benar (50 soal) | 50 | **100%** | 98% |
| Latensi median | | 1,9 detik | 0,7 detik |

Konfigurasi A tetap dipilih. Dengan B, Gemini salah menolak Q11 (perbedaan ketan hitam/putih) dan jawaban Q21 dan Q34 kurang lengkap, karena potongan 300 karakter memotong informasi toko.

Kesalahan sisa di konfigurasi A (skor 1, tidak ada yang mengarang):
- **Q08** (daftar teh): menyebut 3 dari 4 teh. Sencha tidak masuk top-3 retrieval.
- **Q26** (tempat beli selain online): tidak menyebut "marketplace", padahal ada di FAQ F04.
- **Q10**: sekali kena *fallback* (Gemini lambat/timeout), tapi jawaban katalognya tetap benar. Ini bukti mekanisme cadangan bekerja.

Pertanyaan "harus belum tersedia" Q33 (kopi Flores) dan Q34 (toko Surabaya) dijawab benar oleh Gemini tanpa mengarang. Q18 dan Q19 menyebut alamat perlu verifikasi.

Skor di atas adalah skor otomatis berbasis kata kunci. Kolom `skor_relevansi_0_2` di CSV hasil disediakan untuk penilaian manual (Dipa) sebagai validasi.

## Deploy (Render free)

1. New → Web Service → hubungkan repo (atau pakai `render.yaml`).
2. Build: `pip install -r requirements.txt && python -m kb.build_kb`. Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
3. Environment: `GEMINI_API_KEY` (rahasia), `PYTHON_VERSION=3.12.7`, sisanya default dari `.env.example`.
4. Health check `/health`. Isi `CHATBOT_URL=https://<nama>.onrender.com` di `.env` backend (tanpa `/chat` di belakang).

Indeks ChromaDB dibangun otomatis saat start, dan dibangun ulang bila isi `data/` berubah (dicek lewat fingerprint). Disk Render free tidak persisten, tapi tidak masalah karena indeks TF-IDF dibangun dalam hitungan detik.

## Keterbatasan

- Data produk dari informasi publik (34 produk), harga diakses 23 Nov 2026 dan bisa berubah. 4 produk belum ada harganya. Harga P028–P030 adalah harga reseller.
- Alamat Bekasi & Semarang belum terverifikasi Javara. Chatbot diinstruksikan untuk menyebut catatan ini.
- FAQ F09–F13 adalah catatan tim, bukan pernyataan resmi Javara.
- TF-IDF mencocokkan kata/huruf, bukan makna. Sinonim yang tidak ada di daftar (mis. "minyak VCO") bisa kurang tepat. Gemini embedding bisa jadi pengembangan berikutnya.
- Riwayat percakapan belum dipakai sebagai konteks (setiap pertanyaan berdiri sendiri).
- Kuota Gemini free tier terbatas. Bila habis, chatbot otomatis memakai mode fallback.
