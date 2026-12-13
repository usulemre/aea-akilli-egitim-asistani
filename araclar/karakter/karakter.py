"""Rehber öğretmen karakterini MakeHuman/MPFB ile üretip GLB'ye aktarır.

Kullanım: Blender -b --python karakter.py -- <cikti.glb> <ayar.json>
"""
import bpy, sys, os, json
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.faceservice import FaceService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
from bl_ext.blender_org.mpfb.services.exportservice import ExportService
from bl_ext.blender_org.mpfb.services.assetservice import AssetService
from bl_ext.blender_org.mpfb.services.objectservice import ObjectService

argv = sys.argv[sys.argv.index("--") + 1:]
cikti, ayar = argv[0], json.load(open(argv[1]))

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)


VERI = os.path.expanduser("~/Library/Application Support/Blender/5.3/extensions/.user/blender_org/mpfb/data")


def bul(parca, alt):
    yol = os.path.join(VERI, alt, parca)
    if not os.path.exists(yol):
        raise SystemExit(f"BULUNAMADI {yol}")
    return yol


govde = HumanService.create_human(macro_detail_dict=ayar["makro"], scale=0.1)
HumanService.add_builtin_rig(govde, "game_engine")

HumanService.set_character_skin(bul(ayar["deri"], "skins"), govde, skin_type="GAMEENGINE")
for tur, alt, parca in ayar["parcalar"]:
    HumanService.add_mhclo_asset(bul(parca, alt), govde, asset_type=tur, subdiv_levels=0,
                                 material_type="GAMEENGINE")

if ayar.get("goz"):
    gozler = ObjectService.find_object_of_type_amongst_nearest_relatives(govde, "Eyes")
    yeni_doku = bpy.data.images.load(bul(f"materials/{ayar['goz']}_eye.png", "eyes"))
    for mat in gozler.data.materials:
        for dugum in mat.node_tree.nodes:
            if dugum.type == "TEX_IMAGE" and dugum.image and "_eye" in dugum.image.name:
                dugum.image = yeni_doku
                print("GOZ", mat.name, yeni_doku.name)

kopya = ExportService.create_character_copy(govde, name_suffix="_disa")
yeni = ObjectService.find_object_of_type_amongst_nearest_relatives(kopya)
TargetService.bake_targets(yeni)
FaceService.load_targets(yeni, load_microsoft_visemes=False, load_arkit_faceunits=True)
FaceService.interpolate_targets(yeni)
ExportService.bake_modifiers_remove_helpers(yeni, bake_masks=True, bake_subdiv=False, remove_helpers=True)
for m in list(yeni.modifiers):
    if m.type in ("MASK", "SUBSURF"):
        yeni.modifiers.remove(m)

# Özgün insanı sil, yalnız dışa aktarma kopyası kalsın.
kopyalar = {o for o in bpy.data.objects if o.name.endswith("_disa")}
for o in list(bpy.data.objects):
    if o not in kopyalar:
        bpy.data.objects.remove(o, do_unlink=True)

if ayar.get("hareketler"):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from aktar import aktar
    hedef = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    once = set(bpy.data.objects)
    hareket_yolu = os.path.join(os.path.dirname(os.path.abspath(argv[1])), ayar["hareket_dosyasi"])
    bpy.ops.import_scene.gltf(filepath=hareket_yolu)
    yeni_nesneler = [o for o in bpy.data.objects if o not in once]
    kaynak = next(o for o in yeni_nesneler if o.type == "ARMATURE")
    for ad, uzunluk in aktar(kaynak, hedef, ayar["hareketler"], sabit=tuple(ayar.get("sabit_kemikler", ())), ek_donus=ayar.get("ek_donus"),
                          eylem_sabit=ayar.get("eylem_sabit")):
        print("HAREKET", ad, uzunluk)
    for o in yeni_nesneler:
        bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        if a.name not in ayar["hareketler"]:
            bpy.data.actions.remove(a)

if ayar.get("sekiller"):
    tut = set(ayar["sekiller"]) | {"Basis"}
    for o in bpy.data.objects:
        if o.type == "MESH" and o.data.shape_keys:
            for k in list(o.data.shape_keys.key_blocks)[::-1]:
                if k.name not in tut:
                    o.shape_key_remove(k)
            if len(o.data.shape_keys.key_blocks) <= 1:
                o.shape_key_clear()

ucgen = 0
for o in bpy.data.objects:
    if o.type == "MESH":
        o.data.calc_loop_triangles()
        ucgen += len(o.data.loop_triangles)
        sk = len(o.data.shape_keys.key_blocks) if o.data.shape_keys else 0
        print("NESNE", o.name, len(o.data.loop_triangles), "sekil", sk, [m.name for m in o.data.materials])
print("UCGEN", ucgen)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=cikti, export_format="GLB", use_selection=True,
                          export_apply=False, export_morph=True, export_morph_normal=False,
                          export_skins=True, export_animations=bool(ayar.get("hareketler")),
                          export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                          export_image_format="JPEG", export_jpeg_quality=85)
print("BOYUT", os.path.getsize(cikti))
