"""Preprocessing basis pengetahuan Javara: CSV -> dokumen -> chunk.

Jalankan ulang kapan saja (hasil deterministik):
    python -m kb.build_kb                 # tulis kb/documents.jsonl + kb/chunks_*.jsonl

Tahap:
1. Load CSV (products, stores, faq, sources) dan bersihkan: BOM, spasi ganda,
   nilai kosong, harga non-angka.
2. Susun dokumen per entitas: 1 dokumen per produk (varian ukuran digabung),
   ringkasan per kategori, daftar harga, 1 dokumen per toko, ringkasan toko,
   1 dokumen per FAQ. Setiap dokumen membawa label sumber (S01..S12) dan
   status verifikasi.
3. Chunking dengan dua strategi (untuk perbandingan konfigurasi):
   - "entity": 1 chunk = 1 dokumen utuh
   - "fixed":  potongan ±N karakter dengan overlap, dipotong di batas kata
"""
from __future__ import annotations

import csv
import json
import re
import unicodedata
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
KB_DIR = ROOT / "kb"


# ---------------------------------------------------------------- cleaning
def clean(value: str | None) -> str:
    if value is None:
        return ""
    value = unicodedata.normalize("NFKC", value).replace("\ufeff", "")
    return re.sub(r"\s+", " ", value).strip()


def to_int(value: str) -> int | None:
    value = clean(value).replace(".", "").replace(",", "")
    return int(value) if value.isdigit() else None


def rupiah(n: int | None) -> str:
    return "Rp" + f"{n:,}".replace(",", ".") if n is not None else ""


def read_csv(name: str, data_dir: Path = DATA_DIR) -> list[dict]:
    with open(data_dir / name, encoding="utf-8-sig", newline="") as f:
        return [{clean(k): clean(v) for k, v in row.items()} for row in csv.DictReader(f)]


_SYNONYMS = [
    (r"\bmie\b", "mi"), (r"\bnoodles?\b", "noodle mi"), (r"\btea\b", "tea teh"),
    (r"\brice\b", "rice beras"), (r"\bsugar\b", "sugar gula"), (r"\bsalt\b", "salt garam"),
    (r"\boil\b", "oil minyak"), (r"\bstore\b", "store toko"), (r"\bpepper\b", "pepper lada"),
]


def normalize_for_search(text: str) -> str:
    """Normalisasi teks untuk embedding/pencarian (bukan untuk ditampilkan)."""
    t = unicodedata.normalize("NFKC", text).lower()
    t = re.sub(r"(?<=\d)\.(?=\d{3}\b)", "", t)          # 19.900 -> 19900
    t = re.sub(r"\brp\s?", "rp ", t)
    for pat, rep in _SYNONYMS:
        t = re.sub(pat, rep, t)
    t = re.sub(r"[^\w\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


# ---------------------------------------------------------------- documents
CATEGORY_ID = {
    "Pasta & Noodle": "mi dan pasta", "Sweetener": "pemanis dan gula", "Coconut Oil": "minyak kelapa",
    "Sauce & Condiments": "saus, sambal, dan bumbu pelengkap", "Salt": "garam",
    "Rice, Grains & Beans": "beras, biji-bijian, dan kacang-kacangan", "Snacks & Nuts": "camilan dan kacang",
    "Coffee, Tea & Beyond": "kopi, teh, dan minuman", "Spice, Herb & Seasoning": "rempah, herba, dan bumbu",
}


def category_label(cat: str) -> str:
    return f"{cat} ({CATEGORY_ID[cat]})" if cat in CATEGORY_ID else cat


PRICE_NOTE = {
    "terkonfirmasi": "",
    "perlu_cek_urutan_harga_di_snippet": " (harga perlu dicek ulang)",
    "harga_reseller": " (harga reseller Vivre Gourmet, bukan harga E-Store)",
    "harga_belum_ditemukan": "",
}
STORE_NOTE = {
    "alamat_terkonfirmasi_2_sumber": "Alamat terkonfirmasi dari 2 sumber publik.",
    "PERLU_VERIFIKASI_JAVARA": "PERHATIAN: alamat ini belum terverifikasi dan perlu dikonfirmasi ke Javara.",
}


def _price_text(p: dict) -> str:
    harga, normal = to_int(p["harga"]), to_int(p["harga_normal"])
    if harga is None:
        return "harga belum tersedia"
    txt = rupiah(harga)
    if normal and normal > harga:
        txt += f" (harga normal {rupiah(normal)})"
    return txt + PRICE_NOTE.get(p["status_harga"], "")


def _sources_of(source_field: str) -> list[str]:
    return [s for s in re.findall(r"S\d{2}", source_field)]


def build_documents(data_dir: Path = DATA_DIR) -> list[dict]:
    products = read_csv("products.csv", data_dir)
    stores = read_csv("stores.csv", data_dir)
    faqs = read_csv("faq.csv", data_dir)
    sources = {s["source_id"]: s for s in read_csv("sources.csv", data_dir)}
    docs: list[dict] = []

    # Produk: gabung varian ukuran dengan nama sama
    groups: "OrderedDict[str, list[dict]]" = OrderedDict()
    for p in products:
        if not p["product_id"] or not p["nama"]:
            continue  # baris rusak dibuang
        base = re.sub(r"\s*\((glass bottle|pet jar|glass jar)\)\s*$", "", p["nama"], flags=re.I)
        groups.setdefault(base, []).append(p)
    for name, variants in groups.items():
        first = variants[0]
        desc = max((v["deskripsi"] for v in variants), key=len)
        desc = re.sub(r",? ?kemasan (besar )?[\d.,]+ ?(ml|g|kg|l)\.?$", ".", desc).replace("..", ".")
        lines = [f"Produk: {name}", f"Kategori: {category_label(first['kategori'])}", "Ukuran dan harga:"]
        for v in variants:
            pack = re.search(r"\((.*?)\)\s*$", v["nama"])
            size = (v["ukuran"] or "ukuran belum terverifikasi") + (f" ({pack.group(1)})" if pack else "")
            lines.append(f"- {size}: {_price_text(v)}")
        lines.append(f"Deskripsi: {desc}")
        src = sorted({s for v in variants for s in _sources_of(v["source_id"])})
        docs.append({
            "doc_id": "doc_" + first["product_id"], "type": "produk", "title": name,
            "text": "\n".join(lines), "ref_ids": [v["product_id"] for v in variants],
            "source_ids": src, "url": first["source_url"],
        })

    # Ringkasan per kategori
    by_cat: "OrderedDict[str, list[dict]]" = OrderedDict()
    for p in products:
        by_cat.setdefault(p["kategori"], []).append(p)
    for cat, items in by_cat.items():
        lines = [f"Kategori produk Javara: {category_label(cat)}. Produk dalam kategori ini:"]
        lines += [f"- {p['nama']} {p['ukuran']}: {_price_text(p)}" for p in items]
        docs.append({
            "doc_id": "doc_cat_" + re.sub(r"\W+", "_", cat.lower()).strip("_"), "type": "kategori",
            "title": f"Kategori {cat}", "text": "\n".join(lines),
            "ref_ids": [p["product_id"] for p in items],
            "source_ids": sorted({s for p in items for s in _sources_of(p["source_id"])}), "url": "",
        })

    # Daftar harga (urut termurah) untuk pertanyaan rentang harga
    priced = sorted((p for p in products if to_int(p["harga"])), key=lambda p: to_int(p["harga"]))
    lines = ["Daftar harga semua produk Javara di katalog, diurutkan dari yang termurah (murah, di bawah, budget):"]
    lines += [f"- {rupiah(to_int(p['harga']))}: {p['nama']} {p['ukuran']}"
              + PRICE_NOTE.get(p["status_harga"], "") for p in priced]
    unpriced = [p for p in products if not to_int(p["harga"])]
    if unpriced:
        lines.append("Belum ada harga: " + "; ".join(f"{p['nama']} {p['ukuran']}".strip() for p in unpriced))
    docs.append({
        "doc_id": "doc_pricelist", "type": "daftar_harga", "title": "Daftar harga produk",
        "text": "\n".join(lines), "ref_ids": [p["product_id"] for p in priced],
        "source_ids": ["S02", "S03", "S11"], "url": "https://javarastore.com/en/",
    })

    # Toko
    for s in stores:
        lines = [
            f"Toko: {s['nama_toko']}", f"Kota: {s['kota']}, {s['provinsi']}",
            f"Alamat: {s['alamat']}, {s['kota']} {s['kode_pos']}".strip(),
            f"Telepon: {s['telepon'] or 'belum tersedia'}", f"Email: {s['email'] or 'belum tersedia'}",
            f"Tautan Google Maps: {s['google_maps_url']}",
            f"Keterangan: {s['catatan']}", STORE_NOTE.get(s["status_verifikasi"], ""),
        ]
        docs.append({
            "doc_id": "doc_" + s["store_id"], "type": "lokasi", "title": s["nama_toko"],
            "text": "\n".join(l for l in lines if l), "ref_ids": [s["store_id"]],
            "source_ids": _sources_of(s["source_id"]), "url": s["google_maps_url"],
        })
    lines = ["Daftar toko fisik (flagship store) Javara di basis pengetahuan: "
             + "; ".join(f"{s['nama_toko']} di {s['kota']}" for s in stores) + ".",
             "Hanya toko-toko ini yang tercatat; informasi toko di kota lain belum tersedia.",
             "Toko utama: Javara Culture Kemang. Alamat Bekasi dan Semarang masih perlu verifikasi Javara."]
    docs.append({
        "doc_id": "doc_stores_summary", "type": "lokasi", "title": "Daftar toko Javara",
        "text": "\n".join(lines), "ref_ids": [s["store_id"] for s in stores],
        "source_ids": ["S04"], "url": "https://javara.co.id/flagship-store/",
    })

    # FAQ
    for f in faqs:
        src = _sources_of(f["source_id"])
        docs.append({
            "doc_id": "doc_" + f["faq_id"], "type": "faq", "title": f["pertanyaan"],
            "text": f"Pertanyaan: {f['pertanyaan']}\nJawaban: {f['jawaban']}",
            "ref_ids": [f["faq_id"]], "source_ids": src,
            "url": sources[src[0]]["url"] if src and src[0] in sources else "",
        })
    return docs


# ---------------------------------------------------------------- chunking
def chunk_documents(docs: list[dict], strategy: str = "entity", size: int = 300, overlap: int = 60) -> list[dict]:
    chunks = []
    for d in docs:
        if strategy == "entity":
            pieces = [d["text"]]
        elif strategy == "fixed":
            pieces, words, cur = [], d["text"].split(" "), ""
            i = 0
            while i < len(words):
                cur = ""
                j = i
                while j < len(words) and len(cur) + len(words[j]) + 1 <= size:
                    cur += (" " if cur else "") + words[j]
                    j += 1
                if j == i:  # kata sangat panjang
                    cur, j = words[i][:size], i + 1
                pieces.append(cur)
                if j >= len(words):
                    break
                back, k = 0, j  # mundur sejauh overlap karakter
                while k > i + 1 and back + len(words[k - 1]) + 1 <= overlap:
                    k -= 1
                    back += len(words[k]) + 1
                i = k
        else:
            raise ValueError(f"strategy tidak dikenal: {strategy}")
        for n, text in enumerate(pieces):
            chunks.append({
                "chunk_id": f"{d['doc_id']}#{n}", "doc_id": d["doc_id"], "type": d["type"],
                "title": d["title"], "text": text,
                # title boosting: judul dokumen diulang agar nama produk/toko lebih berbobot
                "search_text": normalize_for_search(d["title"] + "\n" + text),
                "ref_ids": d["ref_ids"], "source_ids": d["source_ids"], "url": d["url"],
            })
    return chunks


STRATEGIES = {"entity": dict(strategy="entity"), "fixed300": dict(strategy="fixed", size=300, overlap=60)}


def write_jsonl(path: Path, rows: list[dict]) -> None:
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def main() -> None:
    docs = build_documents()
    write_jsonl(KB_DIR / "documents.jsonl", docs)
    print(f"{len(docs)} dokumen -> kb/documents.jsonl")
    for name, kw in STRATEGIES.items():
        chunks = chunk_documents(docs, **kw)
        write_jsonl(KB_DIR / f"chunks_{name}.jsonl", chunks)
        lens = [len(c["text"]) for c in chunks]
        print(f"{name}: {len(chunks)} chunk, panjang rata-rata {sum(lens) // len(lens)} karakter, maks {max(lens)}")


if __name__ == "__main__":
    main()
