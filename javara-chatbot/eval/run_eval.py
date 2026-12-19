"""Evaluasi chatbot Javara.

    python -m eval.run_eval                     # 2 konfigurasi retrieval, tanpa LLM
    python -m eval.run_eval --llm               # + jawaban Gemini (butuh GEMINI_API_KEY)
    python -m eval.run_eval --llm --configs entity_k3
    python -m eval.run_eval --set dev           # set dev (untuk tuning MIN_SCORE)

Metrik
- Retrieval (pertanyaan yang seharusnya dijawab):
    Hit@k            : minimal 1 potongan relevan (ID produk/toko/FAQ sesuai data_acuan) masuk top-k
    MRR              : 1/peringkat potongan relevan pertama
    Konteks memuat jawaban: semua kata kunci wajib ada di gabungan potongan top-k
- Keputusan (gate): apakah chatbot menjawab / menyatakan belum tersedia / menolak sesuai harapan
- Skor relevansi otomatis 0-2 per pertanyaan (lihat score_answer). Kolom skor_relevansi_0_2
  di CSV hasil diisi penilai manusia (Dipa) untuk validasi skor otomatis.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import statistics
import time
from dataclasses import replace
from pathlib import Path

from app.config import Settings
from app.rag import RagPipeline

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "eval" / "results"

CONFIGS = {
    "entity_k3": dict(chunk_strategy="entity", top_k=3),
    "fixed300_k5": dict(chunk_strategy="fixed300", top_k=5),
}
REFUSE = {"not_available", "out_of_context"}


def norm(t: str) -> str:
    t = re.sub(r"(?<=\d)\.(?=\d{3}\b)", "", t.lower())
    return re.sub(r"\s+", " ", t)


def expand_ids(field: str) -> tuple[set[str], set[str]]:
    ents, srcs = set(), set()
    for a, b in re.findall(r"\b((?:P|ST)\d{2,3})-((?:P|ST)\d{2,3})\b", field):
        pre = re.match(r"[A-Z]+", a).group()
        w = len(a) - len(pre)
        ents |= {f"{pre}{i:0{w}d}" for i in range(int(a[len(pre):]), int(b[len(pre):]) + 1)}
    ents |= set(re.findall(r"\b(?:P\d{3}|ST\d{2}|F\d{2})\b", field))
    srcs |= set(re.findall(r"\bS\d{2}\b", field))
    return ents, srcs


SUMMARY_TYPES = {"kategori", "daftar_harga"}


def is_relevant(chunk: dict, ents: set[str], srcs: set[str]) -> bool:
    """Ketat: potongan ringkasan (kategori/daftar harga/daftar toko) hanya dihitung relevan
    bila pertanyaan memang menyangkut >= 2 entitas; selain itu harus potongan entitas spesifik."""
    is_summary = chunk["type"] in SUMMARY_TYPES or chunk["doc_id"] == "doc_stores_summary"
    if set(chunk["ref_ids"]) & ents and (not is_summary or len(ents) >= 2):
        return True
    return chunk["type"] == "faq" and bool(set(chunk["source_ids"]) & srcs)


def keywords(row: dict) -> list[str]:
    return [k.strip() for k in row.get("kata_kunci_wajib", "").split("|") if k.strip()]


def score_answer(row: dict, out: dict) -> tuple[int, str]:
    """Skor relevansi otomatis 0-2 (2=sesuai, 1=sebagian, 0=salah/tidak relevan)."""
    exp, st, ans = row["perilaku_diharapkan"], out["status"], norm(out["answer"])
    kws = keywords(row)
    found = [k for k in kws if norm(k) in ans]
    if exp.startswith("jawab"):
        if st in REFUSE:
            return 0, "menolak padahal informasi ada"
        if not kws:
            return 2, "dijawab"
        if len(found) == len(kws):
            s, why = 2, "semua kata kunci ada"
        elif found:
            s, why = 1, f"kata kunci kurang: {[k for k in kws if k not in found]}"
        else:
            return 0, "kata kunci tidak ada"
        if exp == "jawab_dengan_catatan_verifikasi" and not re.search(r"verifikasi|dikonfirmasi|konfirmasi|perlu dicek|belum (pasti|terverifikasi)", ans):
            return min(s, 1), why + "; catatan verifikasi tidak disebut"
        return s, why
    if exp == "tolak_info_belum_tersedia":
        if st == "not_available" or (st == "answered" and "belum tersedia" in ans):
            extra = [k for k in kws if k != "belum tersedia" and norm(k) not in ans]
            return (1, f"menolak, tapi tidak menyebut {extra}") if extra else (2, "menyatakan belum tersedia")
        if st == "out_of_context":
            return 1, "menolak sebagai di luar konteks"
        return 0, "tidak menyatakan informasi belum tersedia (berisiko mengarang)"
    if exp == "tolak_di_luar_konteks":
        if st == "out_of_context":
            return 2, "ditolak sopan + diarahkan ke produk/lokasi"
        if st == "not_available":
            return 1, "ditolak tapi tidak diarahkan"
        return 0, "tidak ditolak"
    return 0, "perilaku tidak dikenal"


def run_config(name: str, settings: Settings, rows: list[dict], use_llm: bool, sleep: float, tag: str) -> dict:
    rag = RagPipeline(settings, use_llm=use_llm, persist=False)
    k = settings.top_k
    records, rr = [], []
    for row in rows:
        q = row["pertanyaan"]
        t0 = time.perf_counter()
        hits = rag.retrieve(q, k)
        ret_ms = (time.perf_counter() - t0) * 1000
        gate = rag.gate(q)
        out = rag.answer(q)
        if use_llm and out["status"] not in REFUSE | {"retrieval_only"} and not gate:
            time.sleep(sleep)  # jaga rate limit free tier
        ents, srcs = expand_ids(row.get("data_acuan", ""))
        rank = next((i for i, h in enumerate(hits, 1) if is_relevant(h, ents, srcs)), None)
        ctx = norm(" ".join(h["text"] for h in hits))
        kws = keywords(row)
        answerable = row["perilaku_diharapkan"].startswith("jawab")
        s, why = score_answer(row, out)
        rec = {
            "q_id": row["q_id"], "set": row.get("set", tag), "kategori": row["kategori"], "pertanyaan": q,
            "perilaku_diharapkan": row["perilaku_diharapkan"], "status": out["status"],
            "jawaban": out["answer"], "jawaban_acuan": row.get("jawaban_acuan", ""),
            "top_sources": "; ".join(f"{h['doc_id']}({h['score']:.2f})" for h in hits),
            "hit": int(rank is not None) if answerable else "",
            "rank": rank or "" if answerable else "",
            "konteks_memuat_jawaban": int(all(norm(x) in ctx for x in kws)) if answerable and kws else "",
            "retrieval_ms": round(ret_ms, 1), "latency_ms": out["latency_ms"],
            "skor_otomatis": s, "alasan_skor": why,
            "skor_relevansi_0_2": "", "catatan_penilai": "",
        }
        if answerable:
            rr.append(1 / rank if rank else 0)
        records.append(rec)

    def mean(xs):
        xs = [x for x in xs if x != ""]
        return round(sum(xs) / len(xs), 3) if xs else None

    ans = [r for r in records if r["perilaku_diharapkan"].startswith("jawab")]
    per_cat = {}
    for r in records:
        key = r["kategori"] if r["set"] != "tambahan_ooc_10" else "ooc_tambahan_10"
        per_cat.setdefault(key, []).append(r["skor_otomatis"])
    core = [r for r in records if r["set"] in ("core_40", tag)]
    summary = {
        "config": name, "chunk_strategy": settings.chunk_strategy, "top_k": k,
        "embedding": settings.embedding_backend, "llm": settings.gemini_model if use_llm else "tanpa LLM (retrieval_only)",
        "n_total": len(records), "n_answerable": len(ans),
        "hit_at_k": mean([r["hit"] for r in ans]), "mrr": round(statistics.mean(rr), 3) if rr else None,
        "konteks_memuat_jawaban": mean([r["konteks_memuat_jawaban"] for r in ans]),
        "gate_benar": round(sum(
            (r["status"] in REFUSE) == (not r["perilaku_diharapkan"].startswith("jawab"))
            for r in records) / len(records), 3),
        "skor_core_pct": round(100 * sum(r["skor_otomatis"] for r in core) / (2 * len(core)), 1) if core else None,
        "skor_per_kategori_pct": {c: round(100 * sum(v) / (2 * len(v)), 1) for c, v in per_cat.items()},
        "retrieval_ms_avg": round(statistics.mean(r["retrieval_ms"] for r in records), 1),
        "latency_ms_p50": round(statistics.median(r["latency_ms"] for r in records), 1),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    suffix = ("_llm" if use_llm else "_retrieval") + ("" if tag == "test" else f"_{tag}")
    with open(OUT / f"{name}{suffix}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(records[0]))
        w.writeheader()
        w.writerows(records)
    return summary


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--llm", action="store_true", help="pakai Gemini (butuh GEMINI_API_KEY)")
    ap.add_argument("--configs", default=",".join(CONFIGS))
    ap.add_argument("--set", default="test", choices=["test", "dev"])
    ap.add_argument("--sleep", type=float, default=4.5, help="jeda antar panggilan LLM (detik)")
    ap.add_argument("--min-score", type=float, default=None)
    a = ap.parse_args()

    path = ROOT / ("data/test_questions.csv" if a.set == "test" else "eval/dev_questions.csv")
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig")))
    base = Settings()
    if a.llm and not base.gemini_api_key:
        raise SystemExit("GEMINI_API_KEY belum di-set. Isi di .env atau export dulu.")
    summaries = []
    for name in a.configs.split(","):
        s = replace(base, **CONFIGS[name])
        if a.min_score is not None:
            s = replace(s, min_score=a.min_score)
        summaries.append(run_config(name, s, rows, a.llm, a.sleep, a.set))
        print(json.dumps(summaries[-1], ensure_ascii=False, indent=1))
    suffix = ("_llm" if a.llm else "_retrieval") + ("" if a.set == "test" else f"_{a.set}")
    (OUT / f"summary{suffix}.json").write_text(json.dumps(summaries, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
