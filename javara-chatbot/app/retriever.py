"""Embedding + ChromaDB retriever.

Dua backend embedding:
- "tfidf"  : TF-IDF kata (1-2 gram) + karakter (3-5 gram), dihitung lokal.
             Ringan (<50 MB RAM), tanpa API, cocok untuk Render free 512 MB.
- "gemini" : Gemini embedding API (butuh GEMINI_API_KEY), 768 dimensi.

Embedding dihitung sendiri lalu disimpan ke ChromaDB (embedding_function=None)
sehingga Chroma tidak mengunduh model ONNX bawaannya.
"""
from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion

from kb.build_kb import STRATEGIES, build_documents, chunk_documents, normalize_for_search

STOPWORDS = """
apa apakah berapa bagaimana gimana di ke dari dan atau yang ini itu ada adakah saja aja
saya aku kamu kak min admin tolong minta mau ingin bisa boleh dong ya yah sih kah nya
untuk dengan pada adalah juga sudah masih lagi kalau kalo jika the a an of and to for
is are what how where which mana kapan siapa punya javara harganya berapaan dimana gak ga tidak nggak
""".split()


class TfidfEmbedder:
    name = "tfidf"

    def __init__(self, corpus: list[str]):
        self.vec = FeatureUnion([
            ("word", TfidfVectorizer(ngram_range=(1, 2), stop_words=STOPWORDS, sublinear_tf=True, min_df=1)),
            ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, min_df=1)),
        ])
        self.vec.fit(corpus)

    def embed(self, texts: list[str]) -> list[list[float]]:
        m = self.vec.transform(texts).toarray().astype(np.float32)
        m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-9
        return m.tolist()


class GeminiEmbedder:
    name = "gemini"

    def __init__(self, api_key: str, model: str):
        if not api_key:
            raise RuntimeError("EMBEDDING_BACKEND=gemini butuh GEMINI_API_KEY")
        from google import genai
        self.client, self.model = genai.Client(api_key=api_key), model

    def embed(self, texts: list[str], task: str = "RETRIEVAL_DOCUMENT") -> list[list[float]]:
        from google.genai import types
        out = []
        for i in range(0, len(texts), 50):
            r = self.client.models.embed_content(
                model=self.model, contents=texts[i:i + 50],
                config=types.EmbedContentConfig(task_type=task, output_dimensionality=768))
            for e in r.embeddings:
                v = np.asarray(e.values, dtype=np.float32)
                out.append((v / (np.linalg.norm(v) + 1e-9)).tolist())
        return out


class Retriever:
    def __init__(self, chunk_strategy: str = "entity", embedding_backend: str = "tfidf",
                 chroma_dir: str | None = None, gemini_api_key: str = "",
                 gemini_embedding_model: str = "gemini-embedding-001", vector_store: str = "chroma"):
        # vector_store: "chroma" (ChromaDB) | "numpy" (cosine exact di memori; tanpa chromadb, bundle jauh lebih kecil)
        self.vector_store = vector_store
        self.chunks = chunk_documents(build_documents(), **STRATEGIES[chunk_strategy])
        self.by_id = {c["chunk_id"]: c for c in self.chunks}
        corpus = [c["search_text"] for c in self.chunks]
        if embedding_backend == "tfidf":
            self.embedder = TfidfEmbedder(corpus)
        elif embedding_backend == "gemini":
            self.embedder = GeminiEmbedder(gemini_api_key, gemini_embedding_model)
        else:
            raise ValueError(f"EMBEDDING_BACKEND tidak dikenal: {embedding_backend}")

        if vector_store == "numpy":
            self.matrix = np.asarray(self.embedder.embed(corpus), dtype=np.float32)  # sudah ternormalisasi
            self.col = None
        elif vector_store == "chroma":
            self._init_chroma(corpus, chunk_strategy, embedding_backend, chroma_dir, gemini_embedding_model)
        else:
            raise ValueError(f"VECTOR_STORE tidak dikenal: {vector_store}")
        self.strategy, self.backend = chunk_strategy, embedding_backend

    def _init_chroma(self, corpus, chunk_strategy, embedding_backend, chroma_dir, gemini_embedding_model):
        import chromadb
        from chromadb.config import Settings as ChromaSettings

        fingerprint = hashlib.sha1(json.dumps(
            [embedding_backend, gemini_embedding_model if embedding_backend == "gemini" else "", corpus],
            ensure_ascii=False).encode()).hexdigest()[:16]
        settings = ChromaSettings(anonymized_telemetry=False)
        client = (chromadb.PersistentClient(path=chroma_dir, settings=settings) if chroma_dir
                  else chromadb.EphemeralClient(settings=settings))
        name = f"javara_{chunk_strategy}_{embedding_backend}"
        col = client.get_or_create_collection(name, embedding_function=None,
                                              metadata={"hnsw:space": "cosine"})
        if col.metadata.get("fingerprint") != fingerprint or col.count() != len(self.chunks):
            client.delete_collection(name)  # basis pengetahuan berubah -> indeks ulang
            col = client.create_collection(name, embedding_function=None,
                                           metadata={"hnsw:space": "cosine", "fingerprint": fingerprint})
            col.add(ids=[c["chunk_id"] for c in self.chunks], embeddings=self.embedder.embed(corpus),
                    documents=[c["text"] for c in self.chunks],
                    metadatas=[{"doc_id": c["doc_id"], "type": c["type"], "title": c["title"]} for c in self.chunks])
        self.col = col

    def search(self, question: str, k: int = 3) -> list[dict]:
        q = normalize_for_search(question)
        emb = (self.embedder.embed([q], task="RETRIEVAL_QUERY") if self.backend == "gemini"
               else self.embedder.embed([q]))
        if self.vector_store == "numpy":
            sims = self.matrix @ np.asarray(emb[0], dtype=np.float32)
            top = np.argsort(-sims)[:min(k, len(self.chunks))]
            return [{**self.chunks[i], "score": round(float(sims[i]), 4)} for i in top]
        res = self.col.query(query_embeddings=emb, n_results=min(k, len(self.chunks)))
        hits = []
        for cid, dist in zip(res["ids"][0], res["distances"][0]):
            hits.append({**self.by_id[cid], "score": round(1.0 - float(dist), 4)})
        return hits
