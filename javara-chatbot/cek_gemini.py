# Taruh di folder javara-chatbot, lalu jalankan: python cek_gemini.py
import os
from pathlib import Path
sistem = os.environ.get("GEMINI_API_KEY", "")
folder = Path(__file__).resolve().parent
print("Folder:", folder)
for nama in (".env", ".env.txt"):
    f = folder / nama
    print(f"{nama} ada:", f.exists())
    if f.exists():
        for baris in f.read_text(encoding="utf-8-sig", errors="replace").splitlines():
            if baris.strip().startswith("GEMINI_API_KEY"):
                nilai = baris.split("=", 1)[-1].strip()
                print(f"  isi {nama}: panjang {len(nilai)}, awal '{nilai[:4]}', akhir '{nilai[-2:]}'")
print("Variabel sistem GEMINI_API_KEY:", f"ADA, panjang {len(sistem)}" if sistem else "tidak ada")
from app.config import Settings
s = Settings()
print("Yang dipakai program: panjang", len(s.gemini_api_key), "| model:", s.gemini_model)
try:
    from google import genai
    client = genai.Client(api_key=s.gemini_api_key)
    r = client.models.generate_content(model=s.gemini_model, contents="Balas dengan satu kata: halo")
    print("BERHASIL:", r.text)
except Exception as e:
    print("GAGAL:", type(e).__name__, str(e)[:200])
