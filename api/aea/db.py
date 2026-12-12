"""PostgreSQL bağlantı havuzu ve basit SQL göç (migration) çalıştırıcısı."""

from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from . import ayarlar

GOC_KLASORU = Path(__file__).resolve().parent.parent / "goc"

_havuz: ConnectionPool | None = None


def havuz_ac(url: str | None = None) -> ConnectionPool:
    global _havuz
    if _havuz is None:
        _havuz = ConnectionPool(
            url or ayarlar.VERITABANI_URL,
            min_size=1,
            max_size=10,
            kwargs={"row_factory": dict_row, "autocommit": False},
            open=True,
        )
    return _havuz


def havuz_kapat() -> None:
    global _havuz
    if _havuz is not None:
        _havuz.close()
        _havuz = None


@contextmanager
def baglanti() -> Iterator[Connection[dict[str, Any]]]:
    """İşlem (transaction) içinde bir bağlantı verir; hata olursa geri alır."""
    with havuz_ac().connection() as b:
        yield b  # type: ignore[misc]


def goclari_uygula(b: Connection[Any]) -> list[str]:
    """goc/*.sql dosyalarını sırayla ve bir kez uygular."""
    b.execute("CREATE TABLE IF NOT EXISTS sema_gocleri (ad text PRIMARY KEY, zaman timestamptz NOT NULL DEFAULT now())")
    uygulanan = {r["ad"] if isinstance(r, dict) else r[0] for r in b.execute("SELECT ad FROM sema_gocleri").fetchall()}
    yeni: list[str] = []
    for dosya in sorted(GOC_KLASORU.glob("*.sql")):
        if dosya.name in uygulanan:
            continue
        b.execute(dosya.read_text(encoding="utf-8"))  # type: ignore[arg-type]
        b.execute("INSERT INTO sema_gocleri (ad) VALUES (%s)", (dosya.name,))
        yeni.append(dosya.name)
    b.commit()
    return yeni


def denetle(b: Connection[Any], kullanici_id: int | None, eylem: str, hedef: str, ayrinti: dict[str, Any] | None = None) -> None:
    """Denetim günlüğü: kim, neyi, ne zaman onayladı/değiştirdi."""
    b.execute(
        "INSERT INTO denetim (kullanici_id, eylem, hedef, ayrinti) VALUES (%s, %s, %s, %s)",
        (kullanici_id, eylem, hedef, Jsonb(ayrinti or {})),
    )
