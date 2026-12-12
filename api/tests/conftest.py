import os

import psycopg
import pytest

TEMEL = "postgresql://aea:aea_yerel@127.0.0.1:5433/"
os.environ["AEA_VERITABANI_URL"] = TEMEL + "aea_test"

from fastapi.testclient import TestClient  # noqa: E402

from aea import db, guvenlik  # noqa: E402
from aea.ana import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def test_veritabani():
    with psycopg.connect(TEMEL + "aea", autocommit=True) as c:
        c.execute("DROP DATABASE IF EXISTS aea_test WITH (FORCE)")
        c.execute("CREATE DATABASE aea_test")
    yield
    db.havuz_kapat()


@pytest.fixture(autouse=True)
def hiz_siniri_sifirla():
    guvenlik.giris_siniri.sifirla()


class Istemci(TestClient):
    """Her durum değiştiren isteğe CSRF başlığını ekler."""

    def request(self, method, url, **kw):
        if method.upper() in ("POST", "PUT", "DELETE"):
            kw.setdefault("headers", {})
            kw["headers"] = {"X-AEA": "1", **(kw["headers"] or {})}
        return super().request(method, url, **kw)


@pytest.fixture(scope="session")
def uygulama():
    with TestClient(app):  # lifespan: göçler
        yield app


def kullanici(rol: str, eposta: str, parola: str = "dogru-parola-123") -> None:
    with db.baglanti() as b:
        b.execute(
            "INSERT INTO kullanicilar (rol, eposta, ad, parola_ozet) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",
            (rol, eposta, eposta.split("@")[0], guvenlik.parola_ozetle(parola)),
        )
        b.commit()


@pytest.fixture
def istemci(uygulama):
    return Istemci(uygulama)


def giris(c: Istemci, eposta: str, parola: str = "dogru-parola-123") -> Istemci:
    y = c.post("/api/hesap/giris", json={"eposta": eposta, "parola": parola})
    assert y.status_code == 200, y.text
    return c


@pytest.fixture
def ogretmen(uygulama):
    kullanici("ogretmen", "ogretmen1@ornek.test")
    return giris(Istemci(uygulama), "ogretmen1@ornek.test")


@pytest.fixture
def ogretmen2(uygulama):
    kullanici("ogretmen", "ogretmen2@ornek.test")
    return giris(Istemci(uygulama), "ogretmen2@ornek.test")


@pytest.fixture
def yonetici(uygulama):
    kullanici("yonetici", "yonetici@ornek.test")
    return giris(Istemci(uygulama), "yonetici@ornek.test")
