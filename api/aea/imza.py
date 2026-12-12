"""Model sürümü imzası (Ed25519). Özel anahtar yalnız yöneticinin tarayıcısında (WebCrypto, dışa aktarılamaz) durur;
sunucu yalnız açık anahtarı tutar ve imzayı doğrular. Sunucu ele geçirilse bile sahte model imzalanamaz:
öğrenci uygulaması açık anahtarı derleme sırasında gömülü olarak taşır.
"""

import base64
import json
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey


def kanonik(veri: dict[str, Any]) -> str:
    """İmzalanan metin: anahtarlar sıralı, boşluksuz, UTF-8. İstemci bu metni olduğu gibi doğrular ve sonra ayrıştırır."""
    return json.dumps(veri, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def acik_anahtar_gecerli(b64: str) -> bool:
    try:
        return len(base64.b64decode(b64, validate=True)) == 32
    except (ValueError, TypeError):
        return False


def dogrula(acik_anahtar_b64: str, metin: str, imza_b64: str) -> bool:
    try:
        Ed25519PublicKey.from_public_bytes(base64.b64decode(acik_anahtar_b64, validate=True)).verify(
            base64.b64decode(imza_b64, validate=True), metin.encode("utf-8")
        )
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False
