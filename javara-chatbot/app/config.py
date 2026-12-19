"""Konfigurasi dari environment variable (lihat .env.example)."""
import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Muat file .env (bila ada) tanpa pustaka tambahan. Variabel yang sudah diset di sistem tidak ditimpa.
_envfile = ROOT / ".env"
if _envfile.exists():
    for _line in _envfile.read_text(encoding="utf-8-sig").splitlines():
        _line = _line.strip()
        if _line and not _line.startswith("#") and "=" in _line:
            _k, _v = _line.split("=", 1)
            os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))


def _env(name: str, default: str) -> str:
    return os.getenv(name, default).strip()


@dataclass
class Settings:
    # Retrieval
    chunk_strategy: str = field(default_factory=lambda: _env("CHUNK_STRATEGY", "entity"))      # entity | fixed300
    top_k: int = field(default_factory=lambda: int(_env("TOP_K", "3")))
    embedding_backend: str = field(default_factory=lambda: _env("EMBEDDING_BACKEND", "tfidf"))  # tfidf | gemini
    gemini_embedding_model: str = field(default_factory=lambda: _env("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001"))
    # Ambang skor kemiripan (cosine). Di bawah ambang -> "informasi belum tersedia".
    # Nilai default dituning di eval/dev_questions.csv (bukan di set uji) untuk backend tfidf.
    min_score: float = field(default_factory=lambda: float(_env("MIN_SCORE", "0.12")))
    # Kosong = indeks Chroma di memori (dipakai di Vercel: filesystem read-only, indeks kecil dibangun saat cold start).
    chroma_dir: str = field(default_factory=lambda: _env("CHROMA_DIR", "" if os.getenv("VERCEL") else str(ROOT / "chroma_db")))
    # Penyimpan vektor: chroma (default lokal) | numpy (default di Vercel, tanpa chromadb)
    vector_store: str = field(default_factory=lambda: _env("VECTOR_STORE", "numpy" if os.getenv("VERCEL") else "chroma"))
    # LLM
    gemini_api_key: str = field(default_factory=lambda: _env("GEMINI_API_KEY", ""))
    gemini_model: str = field(default_factory=lambda: _env("GEMINI_MODEL", "gemini-3.5-flash-lite"))
    llm_timeout_s: float = field(default_factory=lambda: float(_env("LLM_TIMEOUT_S", "10")))
    temperature: float = field(default_factory=lambda: float(_env("LLM_TEMPERATURE", "0.2")))
    max_output_tokens: int = field(default_factory=lambda: int(_env("LLM_MAX_OUTPUT_TOKENS", "400")))
    # API
    cors_origins: str = field(default_factory=lambda: _env("CORS_ORIGINS", ""))  # kosong = tidak ada CORS


def get_settings() -> Settings:
    return Settings()
