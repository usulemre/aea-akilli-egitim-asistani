import base64
import hashlib
import json
import re
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from aea import ayarlar, db
from aea.bilinen import COCO_TR, ayristir, belirtme, bilinen_mi

ANAHTAR = "test-isci-anahtari-5"
YETKI = {"Authorization": f"Bearer {ANAHTAR}"}
MODEL = "dinov2-small-q8@8b1f705"


def test_coco_listesi_web_ile_ayni():
    ts = (Path(__file__).resolve().parents[2] / "web/src/yz/coco.ts").read_text(encoding="utf-8")
    govde = ts[ts.index("COCO_TR") : ts.index("};")]
    web = {k.strip(): v for k, v in re.findall(r"'?([a-z ]+)'?: '([^']+)'", govde)}
    assert web == COCO_TR


@pytest.mark.parametrize(
    "metin,nesne,renk",
    [("mor kalem", "kalem", "mor"), ("Kırmızı elma", "elma", "kirmizi"), ("kalem mavi", "kalem", "mavi"),
     ("kurşun kalem", "kurşun kalem", None), ("mor", "mor", None), ("pembe silgi", "silgi", None)],
)
def test_ayristir(metin, nesne, renk):
    a = ayristir(metin)
    assert (a["nesne"], a["renk"]) == (nesne, renk)


def test_belirtme_hali():
    assert [belirtme(k) for k in ["kalem", "elma", "silgi", "top", "kitap", "bardak", "saat", "üzüm", "armut"]] == [
        "kalemi", "elmayı", "silgiyi", "topu", "kitabı", "bardağı", "saati", "üzümü", "armudu"]


def test_bilinen_mi_karar_agaci():
    assert bilinen_mi("kırmızı elma", None)["yontem"] == "k0"  # COCO
    assert bilinen_mi("mor kalem", None)["durum"] == "yeni"
    k = bilinen_mi("kırmızı üçgen", None)
    assert (k["durum"], k["yontem"], k["nesne"], k["renk"]) == ("biliniyor", "k1", "üçgen", "kirmizi")  # şekil: eğitim yok
    yayinda = {"siniflar": ["kalem", "silgi"], "metrikler": {"siniflar": {"kalem": {"durum": "yesil"}, "silgi": {"durum": "sari"}}}}
    k = bilinen_mi("mor kalem", yayinda)
    assert (k["durum"], k["yontem"], k["renk"]) == ("biliniyor", "k2", "mor")  # iyi ölçülmüş sınıfta eğitim yok
    assert bilinen_mi("silgi", yayinda)["durum"] == "yeni"  # var ama zayıf → güçlendir
    assert "bardak" in bilinen_mi("fincan", None)["benzerler"]  # İngilizce terim örtüşmesi (cup)


@pytest.fixture
def isci(tmp_path, monkeypatch):
    monkeypatch.setattr(ayarlar, "ISCI_ANAHTAR_OZETI", hashlib.sha256(ANAHTAR.encode()).hexdigest())
    monkeypatch.setattr(ayarlar, "DEPO_KLASORU", tmp_path)
    return tmp_path


def _f16(n: int) -> str:
    import struct

    return base64.b64encode(struct.pack(f"<{n * 768}e", *([0.036] * (n * 768)))).decode()


def _aday(istemci, siniflar=("kalem", "silgi"), durum_kalem="yesil") -> int:
    i = istemci.post("/api/isci/is-al", headers=YETKI).json()
    assert i["tur"] == "k2_aday"
    veri = istemci.get("/api/isci/k2-veri", params={"model": MODEL}, headers=YETKI).json()
    assert veri["model"] == MODEL
    y = istemci.post(
        f"/api/isci/isler/{i['is_id']}/k2-aday", headers=YETKI,
        json={"model": MODEL, "prototipler": {"siniflar": [{"ad": s, "n": 2, "f16": _f16(2)} for s in siniflar]},
              "metrikler": {"genel": {"dogruluk": 0.9}, "siniflar": {"kalem": {"durum": durum_kalem}, "silgi": {"durum": "sari"}}}},
    )
    assert y.status_code == 200, y.text
    return y.json()["id"]


def _imzala(ozel: Ed25519PrivateKey, metin: str) -> str:
    return base64.b64encode(ozel.sign(metin.encode())).decode()


def test_model_surumu_imza_onay_geri_alma(uygulama, yonetici, ogretmen, istemci, isci):
    with db.baglanti() as b:
        b.execute("DELETE FROM model_surumleri")
        b.execute("DELETE FROM isler WHERE tur = 'k2_aday'")
        b.commit()
    # Yalnız yönetici aday başlatır
    assert ogretmen.post("/api/modeller/aday").status_code == 403
    assert yonetici.post("/api/modeller/aday").status_code == 202
    m1 = _aday(istemci)
    liste = yonetici.get("/api/modeller").json()
    assert liste[0]["durum"] == "aday" and not liste[0]["imzali"]
    dosya = isci / liste[0]["dosya"]
    assert hashlib.sha256(dosya.read_bytes()).hexdigest() == liste[0]["sha256"]
    assert ogretmen.get("/api/manifest").json()["tanima"] is None  # onaysız yayın yok

    ozel = Ed25519PrivateKey.generate()
    acik = base64.b64encode(ozel.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)).decode()
    metin = yonetici.get(f"/api/modeller/{m1}/imzalanacak").json()["metin"]
    # Anahtar yokken yayın yok; geçersiz anahtar reddedilir
    assert yonetici.post(f"/api/modeller/{m1}/yayinla", json={"imza": _imzala(ozel, metin)}).status_code == 409
    assert yonetici.post("/api/imza/anahtar", json={"acik_anahtar": "kisa"}).status_code == 422
    assert ogretmen.post("/api/imza/anahtar", json={"acik_anahtar": acik}).status_code == 403
    assert yonetici.post("/api/imza/anahtar", json={"acik_anahtar": acik}).status_code == 201
    # Başka anahtarla imza ya da öğretmen → reddedilir
    sahte = Ed25519PrivateKey.generate()
    assert yonetici.post(f"/api/modeller/{m1}/yayinla", json={"imza": _imzala(sahte, metin)}).status_code == 422
    assert ogretmen.post(f"/api/modeller/{m1}/yayinla", json={"imza": _imzala(ozel, metin)}).status_code == 403
    assert yonetici.post(f"/api/modeller/{m1}/yayinla", json={"imza": _imzala(ozel, metin)}).json()["durum"] == "yayinda"

    t = ogretmen.get("/api/manifest").json()["tanima"]
    assert t["metin"] == metin
    ozel.public_key().verify(base64.b64decode(t["imza"]), t["metin"].encode())  # istemci doğrulaması
    tanim = json.loads(t["metin"])
    assert tanim["sha256"] == liste[0]["sha256"] and tanim["url"].startswith("/depo/modeller/k2/")

    # İkinci aday → yayınla → birincisi 'eski'; geri alma = eski sürümü yeniden imzalayıp yayınla
    yonetici.post("/api/modeller/aday")
    m2 = _aday(istemci, siniflar=("kalem", "silgi", "armut"))
    metin2 = yonetici.get(f"/api/modeller/{m2}/imzalanacak").json()["metin"]
    yonetici.post(f"/api/modeller/{m2}/yayinla", json={"imza": _imzala(ozel, metin2)})
    durumlar = {m["id"]: m["durum"] for m in yonetici.get("/api/modeller").json()}
    assert durumlar == {m1: "eski", m2: "yayinda"}
    metin1 = yonetici.get(f"/api/modeller/{m1}/imzalanacak").json()["metin"]
    assert yonetici.post(f"/api/modeller/{m1}/yayinla", json={"imza": _imzala(ozel, metin1)}).json()["onceki"] == m2
    assert json.loads(ogretmen.get("/api/manifest").json()["tanima"]["metin"])["surum"] == 1

    # Reddetme yalnız aday için; acil kaldırma
    assert yonetici.post(f"/api/modeller/{m2}/reddet", json={"not": "x"}).status_code == 409
    assert yonetici.post("/api/modeller/yayindan-kaldir").json()["kaldirilan"] == m1
    assert ogretmen.get("/api/manifest").json()["tanima"] is None

    # Veritabanı kısıtı: imzasız sürüm yayına alınamaz
    with db.baglanti() as b, pytest.raises(Exception):
        b.execute("UPDATE model_surumleri SET durum = 'yayinda', imza = NULL WHERE id = %s", (m2,))
    with db.baglanti() as b:
        denetim = [r["eylem"] for r in b.execute("SELECT eylem FROM denetim WHERE eylem LIKE 'model_%' ORDER BY id").fetchall()]
    assert {"model_adayi_olustu", "model_yayinlandi", "model_geri_alindi", "model_yayindan_kaldirildi"} <= set(denetim)


def test_bozuk_aday_dosyasi_reddedilir(uygulama, yonetici, istemci, isci):
    with db.baglanti() as b:
        b.execute("DELETE FROM isler WHERE tur = 'k2_aday'")
        b.commit()
    yonetici.post("/api/modeller/aday")
    i = istemci.post("/api/isci/is-al", headers=YETKI).json()
    yol = f"/api/isci/isler/{i['is_id']}/k2-aday"
    govde = {"model": MODEL, "metrikler": {}}
    assert istemci.post(yol, headers=YETKI, json={**govde, "prototipler": {"siniflar": [{"ad": "x", "n": 3, "f16": _f16(2)}]}}).status_code == 422
    assert istemci.post(yol, headers=YETKI, json={**govde, "prototipler": {"siniflar": []}}).status_code == 422
    assert istemci.post(yol, json={**govde, "prototipler": {"siniflar": [{"ad": "x", "n": 2, "f16": _f16(2)}]}}).status_code == 401


def test_ogretim_istegi_akisi(uygulama, yonetici, ogretmen, istemci, isci):
    with db.baglanti() as b:
        b.execute("DELETE FROM model_surumleri")
        b.execute("DELETE FROM isler WHERE tur IN ('k2_aday', 'foto_topla')")
        b.execute("DELETE FROM fotograflar WHERE ad_tr = 'kalem'")
        b.commit()
    # Bilinen nesne: eğitim yok, iş açılmaz, hemen etkinlik
    i = ogretmen.post("/api/ogretim", json={"metin": "kırmızı elma"}).json()
    assert i["durum"] == "biliniyor" and i["foto_is_id"] is None
    e = ogretmen.post(f"/api/ogretim/{i['id']}/etkinlik").json()
    assert e["baslik"] == "Kırmızı elmayı göster"
    m = ogretmen.get("/api/manifest").json()
    et = next(x for x in m["etkinlikler"] if x["id"] == e["id"])
    assert et["hedef"]["goster"] == {"nesne": "elma", "renk": "kirmizi"}

    # Yeni nesne: 1) öğretmen yazar → fotoğraf toplama başlar
    i = ogretmen.post("/api/ogretim", json={"metin": "mor kalem"}).json()
    assert (i["durum"], i["renk"]) == ("fotograf_toplaniyor", "mor") and i["foto_is_id"]
    assert ogretmen.post(f"/api/ogretim/{i['id']}/etkinlik").status_code == 409  # henüz tanınmıyor
    # (toplama ve analiz bitti varsayımı) 2) öğretmen fotoğrafları onaylar
    with db.baglanti() as b:
        b.execute("UPDATE isler SET durum = 'bitti' WHERE id = %s", (i["foto_is_id"],))
        b.commit()
    assert ogretmen.get("/api/ogretim").json()[0]["durum"] == "ogretmen_onayi"
    assert ogretmen.post(f"/api/ogretim/{i['id']}/bitti").status_code == 409  # onaylı fotoğraf yok
    with db.baglanti() as b:
        for n in range(3):
            b.execute(
                """INSERT INTO fotograflar (ad_tr, dosya, sha256, genislik, yukseklik, kaynak, kaynak_id, lisans, lisans_kaniti, durum)
                   VALUES ('kalem', 'x.jpg', %s, 640, 480, 'commons', %s, 'CC0-1.0', '{}', 'onaylandi')""",
                (f"s{n}", f"k{n}"),
            )
        b.commit()
    # 3) "bitirdim" → aday model işi
    assert ogretmen.post(f"/api/ogretim/{i['id']}/bitti").json()["durum"] == "model_hazirlaniyor"
    veri = istemci.get("/api/isci/k2-veri", params={"model": MODEL}, headers=YETKI).json()
    assert len(veri["siniflar"]["kalem"]["fotograflar"]) == 3
    _aday(istemci)
    assert ogretmen.get("/api/ogretim").json()[0]["durum"] == "yonetici_onayi"
    # Yönetici yayınlar → öğretmen tarafında 'yayinda'; etkinlik oluşturulabilir
    ozel = Ed25519PrivateKey.generate()
    yonetici.post("/api/imza/anahtar", json={"acik_anahtar": base64.b64encode(ozel.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)).decode()})
    mid = yonetici.get("/api/modeller").json()[0]["id"]
    metin = yonetici.get(f"/api/modeller/{mid}/imzalanacak").json()["metin"]
    yonetici.post(f"/api/modeller/{mid}/yayinla", json={"imza": base64.b64encode(ozel.sign(metin.encode())).decode()})
    assert ogretmen.get("/api/ogretim").json()[0]["durum"] == "yayinda"
    assert ogretmen.post(f"/api/ogretim/{i['id']}/etkinlik").json()["baslik"] == "Mor kalemi göster"
    # Artık kalem iyi tanınıyor: yeni "mavi kalem" isteği eğitim başlatmaz
    assert ogretmen.post("/api/ogretim", json={"metin": "mavi kalem"}).json()["durum"] == "biliniyor"
