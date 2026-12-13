"""Quaternius UAL hareketlerini MPFB game_engine iskeletine aktarır (retarget).

Yöntem: her kemik için, hedef kemiği kaynağın dinlenme yönüne çeviren sabit bir fark hesaplanır
(T/A duruşu farkı burada kapanır). Her karede hedefin dünya dönüşü = kaynağın dünya dönüşü @ fark.
Kemik başları hedefin kendi zincirinden gelir; yalnız leğen kaynaktan (boy oranıyla) kayar.
"""
import bpy, math
from mathutils import Matrix, Quaternion, Vector


def _don(m):
    return m.to_3x3().normalized().to_quaternion()


def _yon(m):
    return (m.to_3x3().normalized() @ Vector((0, 1, 0))).normalized()


def _eslestir(kaynak, hedef):
    kad = {b.name.lower(): b.name for b in kaynak.data.bones}
    return {b.name: kad[b.name.lower()] for b in hedef.data.bones if b.name.lower() in kad}


def sira_hedef(iskelet):
    sira = []

    def gez(b):
        sira.append(b)
        for c in b.children:
            gez(c)
    for b in iskelet.data.bones:
        if b.parent is None:
            gez(b)
    return sira


def aktar(kaynak, hedef, eylemler, *, kok="pelvis", sabit=(), ek_donus=None, eylem_sabit=None):
    """kaynak, hedef: armature nesneleri. eylemler: {yeni_ad: kaynak_eylem_adi}. Hedefte yeni eylemler oluşur.
    sabit: bu adlarla başlayan kemikler anahtarlanmaz, dinlenme duruşunda kalır (ör. dik gövde, düz bacaklar).
    ek_donus: {eylem: [[kemik_onekleri], [eksen x,y,z], derece]} — o eylemde bu kemiklere dünya uzayında ek dönüş
    (ör. kolları omuzdan biraz öne almak; zincirin hepsine aynı dönüş verilince kol bütün olarak döner).
    eylem_sabit: {eylem: [kemik_onekleri]} — yalnız o eylemde dinlenmede kalacak ek kemikler (ör. beklerken gevşek parmaklar)."""
    sahne = bpy.context.scene
    es = _eslestir(kaynak, hedef)
    Wk, Wh = kaynak.matrix_world, hedef.matrix_world
    Ah = _don(Wh)
    fark, dinlen_ic = {}, {}
    # Kemik yönü: bir sonraki eklemin başına doğru (iki iskelette aynı tanım). Leğen gibi çok çocuklu
    # kemiklerde omurga/boyun/orta parmak seçilir; uç kemikler üst kemiğin düzeltmesini alır.
    GOVDE = ("root", "pelvis", "spine", "neck", "head")
    ONCELIK = ("spine", "neck", "head", "middle_01", "upperarm", "lowerarm", "hand", "calf", "foot", "ball")

    def cocuk(hb):
        cs = [c for c in hb.children if c.name in es]
        if len(cs) == 1:
            return cs[0]
        for on in ONCELIK:
            for c in cs:
                if c.name.lower().startswith(on):
                    return c
        return None

    duzelt = {}
    for hb in sira_hedef(hedef):
        if hb.name not in es:
            continue
        kb = kaynak.data.bones[es[hb.name]]
        kd, hd = Wk @ kb.matrix_local, Wh @ hb.matrix_local
        c = cocuk(hb)
        if hb.name.lower().startswith(GOVDE):
            # Gövde: iki iskelet de dik duruyor; yalnız dinlenmeden farkı aktar, kendi omurga eğriliği kalsın.
            q = Quaternion()
        elif c is not None:
            kc = kaynak.data.bones[es[c.name]]
            yk = ((Wk @ kc.matrix_local).translation - kd.translation).normalized()
            yh = ((Wh @ c.matrix_local).translation - hd.translation).normalized()
            q = yh.rotation_difference(yk)
        else:
            q = duzelt.get(hb.parent.name, Quaternion()) if hb.parent else Quaternion()
        duzelt[hb.name] = q
        fark[hb.name] = _don(kd).inverted() @ q @ _don(hd)
    for hb in hedef.data.bones:
        dinlen_ic[hb.name] = (hb.parent.matrix_local.inverted() @ hb.matrix_local) if hb.parent else hb.matrix_local.copy()

    kok_k = kaynak.data.bones[es[kok]]
    kok_h = hedef.data.bones[kok]
    oran = (Wh @ kok_h.matrix_local).translation.z / max(1e-6, (Wk @ kok_k.matrix_local).translation.z)
    kok_dinlen_k = (Wk @ kok_k.matrix_local).translation

    sira = []
    def gez(b):
        sira.append(b)
        for c in b.children:
            gez(c)
    for b in hedef.data.bones:
        if b.parent is None:
            gez(b)

    hedef.animation_data_create()
    kaynak.animation_data_create()
    for pb in hedef.pose.bones:
        pb.rotation_mode = "QUATERNION"

    sonuc = []
    for yeni_ad, kaynak_ad in eylemler.items():
        ke = bpy.data.actions[kaynak_ad]
        kaynak.animation_data.action = ke
        bas, son = (int(round(x)) for x in ke.frame_range)
        he = bpy.data.actions.new(yeni_ad)
        hedef.animation_data.action = he
        onceki = {}
        for f in range(bas, son + 1):
            sahne.frame_set(f)
            M = {}
            for hb in sira:
                ad = hb.name
                ust = M[hb.parent.name] if hb.parent else Matrix.Identity(4)
                bas_konum = (ust @ dinlen_ic[ad]).translation
                if ad in fark:
                    kpb = kaynak.pose.bones[es[ad]]
                    dunya = _don(Wk @ kpb.matrix) @ fark[ad]
                    for onekler, eksen, derece in (ek_donus or {}).get(yeni_ad, []):
                        if ad.lower().startswith(tuple(onekler)):
                            dunya = Quaternion(Vector(eksen), math.radians(derece)) @ dunya
                    don = Ah.inverted() @ dunya
                    if ad == kok:
                        kayma = (Wk @ kpb.matrix).translation - kok_dinlen_k
                        bas_konum = Wh.inverted() @ ((Wh @ kok_h.matrix_local).translation + kayma * oran)
                else:
                    don = (ust @ dinlen_ic[ad]).to_quaternion()
                m = don.to_matrix().to_4x4()
                m.translation = bas_konum
                M[ad] = m
                if ad.lower().startswith(sabit + tuple((eylem_sabit or {}).get(yeni_ad, ()))):
                    # Sabit kemik: dinlenme duruşunda kalır; çocukları bu duruşa göre hesaplanır.
                    m = ust @ dinlen_ic[ad]
                    M[ad] = m
                    continue
                taban = dinlen_ic[ad].inverted() @ ust.inverted() @ m
                pb = hedef.pose.bones[ad]
                q = taban.to_quaternion()
                if ad in onceki and onceki[ad].dot(q) < 0:
                    q.negate()
                onceki[ad] = q
                pb.rotation_quaternion = q
                pb.keyframe_insert("rotation_quaternion", frame=f - bas)
                if ad == kok:
                    pb.location = taban.translation
                    pb.keyframe_insert("location", frame=f - bas)
        he.use_fake_user = True
        tr = hedef.animation_data.nla_tracks.new()
        tr.name = yeni_ad
        tr.strips.new(yeni_ad, 0, he)
        hedef.animation_data.action = None
        sonuc.append((yeni_ad, son - bas + 1))
    return sonuc
