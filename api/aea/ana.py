"""AEA API. Geliştirme: uv run uvicorn aea.ana:app --reload --port 8000"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import ayarlar
from .db import baglanti, goclari_uygula, havuz_kapat
from .rotalar import deneme, etkinlik, fotograf, hesap, katalog, model, sinif, tanima, ses


@asynccontextmanager
async def omur(app: FastAPI):
    with baglanti() as b:
        goclari_uygula(b)
    yield
    havuz_kapat()


app = FastAPI(title="AEA API", version="0.2.0", lifespan=omur)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ayarlar.IZINLI_KOKENLER,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "X-AEA"],
)


@app.middleware("http")
async def csrf_ve_basliklar(request: Request, call_next):
    # CSRF: durum değiştiren isteklerde özel başlık zorunlu. Tarayıcı bunu başka siteden
    # CORS ön-kontrolü olmadan gönderemez; SameSite=Lax çerezle birlikte iki katman koruma.
    if request.method in ("POST", "PUT", "DELETE") and request.url.path.startswith("/api/") and request.headers.get("x-aea") != "1":
        return JSONResponse({"detail": "Eksik X-AEA başlığı"}, status_code=403)
    yanit = await call_next(request)
    yanit.headers.setdefault("X-Content-Type-Options", "nosniff")
    yanit.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    yanit.headers.setdefault("X-Frame-Options", "DENY")
    return yanit


for modul in (hesap, sinif, etkinlik, deneme, katalog, tanima, fotograf, model, ses):
    app.include_router(modul.r)

ayarlar.DEPO_KLASORU.mkdir(parents=True, exist_ok=True)
app.mount("/depo", StaticFiles(directory=ayarlar.DEPO_KLASORU), name="depo")


@app.get("/api/saglik")
def saglik() -> dict:
    with baglanti() as b:
        b.execute("SELECT 1")
    return {"durum": "iyi"}
