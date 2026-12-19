"""FastAPI layanan chatbot Javara.

Jalankan lokal:  uvicorn app.main:app --reload --port 8000
Swagger UI:      http://localhost:8000/docs
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field, field_validator

from .config import get_settings
from .rag import RagPipeline

log = logging.getLogger("javara-chatbot")
state: dict = {}


def get_rag() -> RagPipeline:
    """Bangun pipeline sekali per instance. Lazy, agar tetap jalan di serverless meski lifespan tidak dipanggil."""
    if "rag" not in state:
        state["rag"] = RagPipeline(get_settings())
    return state["rag"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    rag = get_rag()
    log.warning("Chatbot siap: %d chunk, strategy=%s, embedding=%s, llm=%s",
                len(rag.retriever.chunks), s.chunk_strategy, s.embedding_backend,
                s.gemini_model if rag.llm else "TIDAK AKTIF (GEMINI_API_KEY kosong)")
    yield


app = FastAPI(
    title="Javara Chatbot API",
    version="1.0.0",
    description="Chatbot RAG produk & lokasi toko Javara (FastAPI + ChromaDB + Gemini). "
                "Dipanggil oleh backend Hapi.js, bukan langsung oleh frontend.",
    lifespan=lifespan,
)
_origins = [o.strip() for o in get_settings().cors_origins.split(",") if o.strip()]
if _origins:
    app.add_middleware(CORSMiddleware, allow_origins=_origins, allow_methods=["GET", "POST"], allow_headers=["*"])


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=500, examples=["Berapa harga Carrot Noodle 200 g?"])
    top_k: int | None = Field(None, ge=1, le=10, description="Override jumlah potongan konteks (opsional)")
    session_id: str | None = Field(None, max_length=100, description="Opsional, untuk log backend")

    @field_validator("question")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Pertanyaan tidak boleh kosong")
        return v


class Source(BaseModel):
    id: str
    type: str
    title: str
    url: str
    score: float


class ChatResponse(BaseModel):
    answer: str
    status: Literal["answered", "not_available", "out_of_context", "retrieval_only", "fallback"] = Field(
        ..., description="answered=dijawab LLM; not_available=info belum tersedia; out_of_context=ditolak; "
                         "retrieval_only=tanpa LLM (API key kosong); fallback=LLM gagal, jawaban dari retrieval")
    sources: list[Source]
    config: dict
    cached: bool
    latency_ms: float


class ErrorResponse(BaseModel):
    error: str
    message: str


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    msg = "; ".join(f"{'.'.join(str(p) for p in e['loc'][1:])}: {e['msg']}" for e in exc.errors())
    return JSONResponse(status_code=422, content={"error": "validation_error", "message": msg})


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception):
    log.exception("Error tidak terduga")
    return JSONResponse(status_code=500, content={"error": "internal_error",
                                                  "message": "Terjadi kesalahan pada layanan chatbot."})


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/docs")


@app.get("/health", tags=["status"])
def health():
    rag = get_rag()
    return {"status": "ok", "chunks": len(rag.retriever.chunks), "chunk_strategy": rag.s.chunk_strategy,
            "embedding": rag.s.embedding_backend, "llm_ready": rag.llm is not None,
            "llm_model": rag.s.gemini_model if rag.llm else None}


@app.post("/chat", response_model=ChatResponse, tags=["chat"],
          responses={422: {"model": ErrorResponse, "description": "Pertanyaan kosong / terlalu panjang"},
                     500: {"model": ErrorResponse, "description": "Error internal"}})
async def chat(req: ChatRequest):
    """Kirim pertanyaan, dapatkan jawaban dari basis pengetahuan Javara.

    Backend cukup membaca field `answer`. Field lain untuk log, debugging, dan evaluasi.
    """
    return await run_in_threadpool(get_rag().answer, req.question, req.top_k)
