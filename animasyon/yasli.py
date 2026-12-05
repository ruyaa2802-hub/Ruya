"""Yaşlı çift — mutfak dioraması + karakterler (ikinci referans).

Kullanım:
  python yasli.py still|portre [genislik] [ornek]   -> render/yasli/onizleme_<mod>.png
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import lib  # noqa: E402
from lib import (hexcol, mat_principled, mat_wood, sphere, hemisphere, tube, empty, set_parent,  # noqa: E402
                 smooth, shared)

R = math.radians
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "render", "yasli")


# ---------------------------------------------------------------- materyaller
def mat_knit(name, color, scale=38.0):
    """Örgü yün: dalga dokusu ile kalın 'kablo' izleri + tüy (sheen)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.9
    b.inputs["Sheen Weight"].default_value = 1.0
    b.inputs["Sheen Roughness"].default_value = 0.4
    tc = n.new("ShaderNodeTexCoord")
    w = n.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.bands_direction = "X"
    w.wave_profile = "SAW"
    w.inputs["Scale"].default_value = scale; w.inputs["Distortion"].default_value = 0.6
    nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 140
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 1.0
    mx = n.new("ShaderNodeMath"); mx.operation = "ADD"
    mul = n.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 0.3
    l.new(tc.outputs["Object"], w.inputs["Vector"]); l.new(tc.outputs["Object"], nz.inputs["Vector"])
    l.new(nz.outputs["Fac"], mul.inputs[0])
    l.new(w.outputs["Fac"], mx.inputs[0]); l.new(mul.outputs[0], mx.inputs[1])
    l.new(mx.outputs[0], bump.inputs["Height"]); l.new(bump.outputs["Normal"], b.inputs["Normal"])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = hexcol(color)
    c2 = hexcol(color); ramp.color_ramp.elements[1].color = (c2[0] * 0.7, c2[1] * 0.7, c2[2] * 0.7, 1)
    l.new(w.outputs["Fac"], ramp.inputs[0]); l.new(ramp.outputs[0], b.inputs["Base Color"])
    return m


def mat_cloth(name, color, rough=0.8, nscale=90, strength=0.25):
    m = mat_principled(name, color, rough=rough)
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]; b.inputs["Sheen Weight"].default_value = 0.5
    nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = nscale
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = strength
    l.new(nz.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def mat_skin(name, color):
    return mat_principled(name, color, rough=0.5, sss=0.25)


def mat_hair(name, color):
    m = mat_cloth(name, color, rough=0.7, nscale=220, strength=0.6)
    m.node_tree.nodes["Principled BSDF"].inputs["Sheen Weight"].default_value = 1.0
    return m


def mat_tile_sage(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.15; b.inputs["Coat Weight"].default_value = 0.6
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value = (R(90), 0, 0)
    br = n.new("ShaderNodeTexBrick"); br.inputs["Scale"].default_value = 4.0
    br.inputs["Brick Width"].default_value = 0.5; br.inputs["Row Height"].default_value = 0.25
    br.inputs["Color1"].default_value = hexcol("#9DB59A"); br.inputs["Color2"].default_value = hexcol("#8AA587")
    br.inputs["Mortar"].default_value = hexcol("#E8E4D6"); br.inputs["Mortar Size"].default_value = 0.012
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.4; bump.invert = True
    l.new(tc.outputs["Object"], mp.inputs[0]); l.new(mp.outputs[0], br.inputs["Vector"])
    l.new(br.outputs["Color"], b.inputs["Base Color"])
    l.new(br.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def mat_marble(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.25; b.inputs["Coat Weight"].default_value = 0.4
    nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 6; nz.inputs["Detail"].default_value = 8
    nz.inputs["Distortion"].default_value = 3
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = hexcol("#D9CBB2"); ramp.color_ramp.elements[1].color = hexcol("#EFE6D4")
    l.new(nz.outputs["Fac"], ramp.inputs[0]); l.new(ramp.outputs[0], b.inputs["Base Color"])
    return m


def mat_glass(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexcol("#F4FAF6")
    b.inputs["Transmission Weight"].default_value = 1.0; b.inputs["Roughness"].default_value = 0.05
    b.inputs["IOR"].default_value = 1.45
    return m


def box(name, loc, scale, mat, bevel=0.02, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, scale=scale, rotation=rot)
    o = bpy.context.object; o.name = name; o.data.materials.append(mat)
    if bevel:
        md = o.modifiers.new("bv", "BEVEL"); md.width = bevel; md.segments = 3
        md.limit_method = "NONE"
        for p in o.data.polygons:
            p.use_smooth = True
    if parent:
        set_parent(o, parent)
    return o


def cyl(name, loc, r, depth, mat, rot=(0, 0, 0), verts=32, parent=None, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object; o.name = name; o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    if bevel:
        md = o.modifiers.new("bv", "BEVEL"); md.width = bevel; md.segments = 2; md.limit_method = "ANGLE"
    if parent:
        set_parent(o, parent)
    return o


def torus(name, loc, R_, r, mat, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R_, minor_radius=r, location=loc, rotation=rot,
                                     major_segments=48, minor_segments=16)
    o = bpy.context.object; o.name = name; o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    if parent:
        set_parent(o, parent)
    return o


# ---------------------------------------------------------------- mutfak
def build_kitchen():
    """L-mutfak: arka duvarda lavabo, sağ duvarda ocak, solda pencere. Birim ~ metre."""
    sc = bpy.context.scene
    floor = mat_wood("zemin")
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
    bpy.context.object.data.materials.append(floor)
    wall = mat_cloth("duvar", "#E9DFC9", rough=0.9, nscale=40, strength=0.15)
    tile = mat_tile_sage("fayans_yesil")
    wood_c = mat_cloth("dolap", "#A8743F", rough=0.5, nscale=8, strength=0.08)
    wood_d = mat_cloth("dolap_koyu", "#8A5A30", rough=0.45, nscale=8, strength=0.08)
    brass = mat_principled("pirinc", "#C4A058", rough=0.3, metal=1.0)
    chrome = mat_principled("krom", "#D8D8D8", rough=0.12, metal=1.0)
    marble = mat_marble("tezgah")
    ceramic = mat_principled("seramik", "#F6F3EC", rough=0.15, coat=0.6)
    black = mat_principled("ocak", "#151515", rough=0.25, coat=0.5)
    iron = mat_principled("izgara", "#222222", rough=0.45, metal=0.8)

    # duvarlar: arka (y=1.8), sağ (x=1.6), sol (x=-1.9)
    box("arka_duvar", (0, 1.85, 1.5), (3, 0.05, 1.5), wall, 0)
    box("sag_duvar", (1.65, 0, 1.5), (0.05, 3, 1.5), wall, 0)
    box("sol_duvar", (-1.95, 0, 1.5), (0.05, 3, 1.5), wall, 0)
    box("arka_fayans", (0, 1.79, 1.2), (2.5, 0.01, 0.3), tile, 0)
    box("sag_fayans", (1.59, -0.1, 1.2), (0.01, 1.9, 0.3), tile, 0)

    # alt dolaplar
    def counter_run(name, cx, cy, sx, sy, door_axis):
        box(name, (cx, cy, 0.43), (sx, sy, 0.43), wood_c, 0.015)
        box(name + "_tezgah", (cx, cy, 0.89), (sx + 0.02, sy + 0.02, 0.025), marble, 0.01)
        box(name + "_supurge", (cx, cy, 0.05), (sx - 0.02, sy - 0.02, 0.05), wood_d, 0.005)
        n_d = int(round((sx if door_axis == "x" else sy) * 2 / 0.5))
        L = (sx if door_axis == "x" else sy) * 2
        for i in range(n_d):
            t = -L / 2 + (i + 0.5) * L / n_d
            if door_axis == "x":
                p = (cx + t, cy - sy - 0.005, 0.47)
                box(f"{name}_kapak{i}", p, (L / n_d / 2 - 0.02, 0.01, 0.34), wood_d, 0.01)
                sphere(f"{name}_topuz{i}", (p[0] + 0.12, p[1] - 0.025, 0.7), (0.025, 0.025, 0.025), brass)
            else:
                p = (cx - sx - 0.005, cy + t, 0.47)
                box(f"{name}_kapak{i}", p, (0.01, L / n_d / 2 - 0.02, 0.34), wood_d, 0.01)
                sphere(f"{name}_topuz{i}", (p[0] - 0.025, p[1] + 0.12, 0.7), (0.025, 0.025, 0.025), brass)

    counter_run("arka", -0.2, 1.5, 1.4, 0.3, "x")
    counter_run("sag", 1.3, 0.0, 0.3, 1.2, "y")

    # lavabo (Belfast) + batarya
    box("lavabo", (-0.55, 1.42, 0.84), (0.32, 0.24, 0.12), ceramic, 0.04)
    box("lavabo_ic", (-0.55, 1.42, 0.9), (0.27, 0.19, 0.08), mat_principled("lavabo_golge", "#BDB8AE", rough=0.2), 0.03)
    tube("musluk", [(-0.55, 1.72, 0.9), (-0.55, 1.72, 1.22), (-0.55, 1.55, 1.25), (-0.55, 1.47, 1.12)], 0.018, chrome,
         taper_end=0.9)
    for dx in (-0.12, 0.12):
        cyl("vana", (-0.55 + dx, 1.7, 0.96), 0.025, 0.08, chrome)
    # süzgeçlik + tabaklar
    for i in range(4):
        cyl(f"tabak{i}", (-1.15 + i * 0.05, 1.5, 1.05), 0.13, 0.012, ceramic, rot=(0, R(80), 0))

    # ocak (sağ tezgah, 4 göz)
    box("ocak", (1.28, -0.25, 0.925), (0.27, 0.32, 0.012), black, 0.008)
    burners = []
    for i, (dx, dy) in enumerate(((-0.13, -0.15), (-0.13, 0.15), (0.12, -0.15), (0.12, 0.15))):
        c = (1.28 + dx, -0.25 + dy, 0.945)
        cyl(f"goz{i}", c, 0.045, 0.02, iron)
        torus(f"izgara{i}", (c[0], c[1], 0.955), 0.08, 0.008, iron)
        for a in range(4):
            box(f"izgara{i}_{a}", (c[0], c[1], 0.955), (0.1, 0.007, 0.007), iron, 0,
                rot=(0, 0, R(45 + a * 90 / 2)))
        burners.append(c)
    for i in range(4):
        cyl(f"dugme{i}", (1.005, -0.45 + i * 0.13, 0.8), 0.028, 0.03, black, rot=(0, R(90), 0))

    # üst raf + kavanozlar
    box("raf", (-0.2, 1.68, 1.75), (1.3, 0.15, 0.02), wood_d, 0.006)
    box("raf2", (-0.2, 1.68, 2.15), (1.3, 0.15, 0.02), wood_d, 0.006)
    glass = mat_glass("cam")
    fills = ["#E3B35C", "#B5552F", "#F0E1B0", "#6E7F3A", "#D9874A", "#EADFC8", "#8C4A2F"]
    lid = mat_principled("kapak", "#BFA36A", rough=0.3, metal=0.9)
    for shelf_z in (1.77, 2.17):
        for i in range(9):
            x = -1.35 + i * 0.29 + (0.05 if shelf_z > 2 else 0)
            h = 0.16 + 0.06 * ((i * 7) % 3)
            r = 0.065 + 0.01 * (i % 2)
            cyl(f"kavanoz{shelf_z}_{i}", (x, 1.68, shelf_z + h / 2), r, h, glass)
            cyl(f"icerik{shelf_z}_{i}", (x, 1.68, shelf_z + h * 0.38), r * 0.9, h * 0.72,
                mat_cloth(f"ic{i}", fills[(i + int(shelf_z * 3)) % len(fills)], rough=0.9, nscale=300, strength=0.6))
            cyl(f"kapak{shelf_z}_{i}", (x, 1.68, shelf_z + h + 0.012), r * 1.02, 0.025, lid)

    # üst dolap (sağ duvar)
    box("ust_dolap", (1.42, 0.6, 2.05), (0.18, 0.7, 0.35), wood_c, 0.015)
    for i in range(2):
        box(f"ust_kapak{i}", (1.235, 0.25 + i * 0.7, 2.05), (0.01, 0.33, 0.32), wood_d, 0.01)

    # pencere (sol duvar) + radyatör + saksılar
    bpy.ops.mesh.primitive_plane_add(size=1, location=(-1.92, 0.4, 1.55), rotation=(0, R(90), 0))
    win = bpy.context.object; win.scale = (1.2, 1.3, 1)
    em = mat_principled("pencere_isik", "#FFFFFF", emit="#F3F6F8", emit_str=3.0)
    win.data.materials.append(em)
    frame = mat_principled("cerceve", "#F2EEE6", rough=0.4)
    box("pervaz_alt", (-1.83, 0.4, 0.92), (0.12, 0.7, 0.03), frame, 0.01)
    box("kayit_d", (-1.9, 0.4, 1.55), (0.02, 0.02, 0.62), frame, 0)
    box("kayit_y", (-1.9, 0.4, 1.55), (0.02, 0.62, 0.02), frame, 0)
    for y in (-0.22, 1.02):
        box("kasa", (-1.9, y, 1.55), (0.03, 0.03, 0.65), frame, 0)
    box("kasa_ust", (-1.9, 0.4, 2.2), (0.03, 0.65, 0.03), frame, 0)
    rad = mat_principled("radyator", "#ECE7DD", rough=0.35)
    for i in range(10):
        box(f"rad{i}", (-1.82, 0.0 + i * 0.09, 0.5), (0.05, 0.03, 0.3), rad, 0.015)
    terra = mat_principled("toprak_saksi", "#B8643E", rough=0.8)
    leaf = mat_principled("yaprak", "#5D7F3A", rough=0.6, sss=0.2)
    for j, y in enumerate((0.0, 0.45, 0.85)):
        cyl(f"saksi{j}", (-1.8, y, 1.02), 0.07, 0.14, terra)
        for k in range(9):
            a = k * 2.4 + j
            sphere(f"yaprak{j}_{k}", (-1.8 + 0.06 * math.cos(a), y + 0.06 * math.sin(a), 1.13 + 0.02 * k),
                   (0.05, 0.025, 0.012), leaf, seg=12).rotation_euler = (R(30), 0, a)

    # tava + omlet (ön sol göz)
    pan_m = mat_principled("tava", "#1E1E1E", rough=0.3, metal=0.4, coat=0.3)
    omelet = mat_principled("omlet", "#FFD23F", rough=0.55, sss=0.3)
    bx, by, bz = burners[0]
    pan = empty("tava_kok", (bx, by, 0.98))
    p = cyl("tava_govde", (bx, by, 0.99), 0.13, 0.04, pan_m, parent=pan, bevel=0.01)
    md = p.modifiers.new("sol", "SOLIDIFY"); md.thickness = 0.006
    tube("tava_sap", [(bx - 0.12, by, 1.0), (bx - 0.25, by, 1.02), (bx - 0.36, by, 1.04)], 0.014, pan_m, parent=pan,
         taper_end=1.0)
    om = sphere("omlet", (bx, by, 0.985), (0.1, 0.07, 0.025), omelet, parent=pan)

    # ışık: pencereden yumuşak gün ışığı + sıcak dolgu
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = hexcol("#E8D8C0")
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    bpy.ops.object.light_add(type="AREA", location=(-2.6, 0.4, 1.9))
    k = bpy.context.object; k.data.energy = 900; k.data.shape = "RECTANGLE"
    k.data.size, k.data.size_y = 1.6, 1.4; k.data.color = hexcol("#F4F2EE")[:3]
    k.rotation_euler = (0, R(-75), 0)
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 5))
    s = bpy.context.object; s.data.energy = 2.2; s.data.angle = R(8); s.data.color = hexcol("#FFF2DE")[:3]
    s.rotation_euler = (R(50), R(-35), R(-20))
    bpy.ops.object.light_add(type="AREA", location=(1.0, -2.5, 2.8))
    f = bpy.context.object; f.data.energy = 220; f.data.size = 2.5; f.data.color = hexcol("#FFD9A8")[:3]
    f.rotation_euler = (R(50), 0, R(20))
    for o in bpy.data.objects:
        if o.type == "LIGHT":
            o.visible_camera = False
    return dict(pan=pan, omelet=om, burners=burners)


# ---------------------------------------------------------------- karakter parçaları
def eye(name, loc, r, iris_col, parent, lid_mat, look=(0, -1, 0)):
    sh = shared()
    root = empty(name, loc, parent)
    sphere(name + "_ak", loc, (r, r * 0.85, r), sh["white"], parent=root)
    ir = mat_principled(name + "_iris_m", iris_col, rough=0.1, coat=1.0)
    sphere(name + "_iris", (loc[0], loc[1] - r * 0.72, loc[2]), (r * 0.55, r * 0.22, r * 0.55), ir, parent=root)
    sphere(name + "_bebek", (loc[0], loc[1] - r * 0.86, loc[2]), (r * 0.3, r * 0.1, r * 0.3), sh["pupil"], parent=root)
    sphere(name + "_isik", (loc[0] + r * 0.2, loc[1] - r * 0.93, loc[2] + r * 0.22), (r * 0.1,) * 3, sh["spec"],
           parent=root)
    lid = hemisphere(name + "_kapak", loc, r * 1.08, lid_mat, parent=root)
    lid.rotation_euler = (R(-20), 0, 0)
    return root, lid


def make_grandpa(loc, rz):
    """Kambur, uzun uzuvlu, iri burunlu, pala bıyıklı dede."""
    skin = mat_skin("dede_ten", "#ECCBB0")
    hair = mat_hair("dede_sac", "#EAEAEA")
    knit = mat_knit("hirka", "#C4AE92", scale=55)
    pants = mat_cloth("pantolon", "#5A4232")
    shirt = mat_cloth("gomlek", "#EFEDE6", rough=0.6)
    bow = mat_cloth("papyon", "#5E1924", rough=0.5)
    shoe = mat_principled("dede_ayakkabi", "#3B2518", rough=0.35, coat=0.6)
    btn = mat_principled("dugme", "#6B4A2E", rough=0.3, coat=0.8)
    cheek = mat_skin("dede_yanak", "#E2A88E")

    root = empty("dede", (0, 0, 0))
    # bacaklar + ayakkabılar
    legs = {}
    for side in (-1, 1):
        hip = empty(f"dede_kalca{side}", (side * 0.09, 0, 0.78), root)
        tube(f"dede_bacak{side}", [(side * 0.09, 0, 0.8), (side * 0.095, -0.02, 0.42), (side * 0.1, 0.0, 0.08)],
             0.065, pants, parent=hip, taper_end=0.8)
        sphere(f"dede_ayak{side}", (side * 0.1, -0.06, 0.04), (0.07, 0.14, 0.05), shoe, parent=hip)
        legs[side] = hip
    # gövde (kamburlaştırmak için pivot kalçada)
    torso = empty("dede_govde", (0, 0, 0.8), root)
    sphere("dede_kalcalar", (0, 0, 0.84), (0.17, 0.14, 0.12), pants, parent=torso)
    body = sphere("dede_hirka", (0, 0.02, 1.08), (0.2, 0.17, 0.3), knit, parent=torso)
    sphere("dede_sirt", (0, 0.08, 1.24), (0.19, 0.15, 0.17), knit, parent=torso)  # kambur
    for i in range(4):
        sphere(f"dede_dugme{i}", (0, -0.165 + 0.01 * i, 1.22 - i * 0.1), (0.016, 0.008, 0.016), btn, parent=torso)
    sphere("dede_yaka", (0, -0.06, 1.36), (0.1, 0.06, 0.05), shirt, parent=torso)
    sphere("dede_papyon_l", (-0.04, -0.12, 1.36), (0.04, 0.015, 0.025), bow, parent=torso)
    sphere("dede_papyon_r", (0.04, -0.12, 1.36), (0.04, 0.015, 0.025), bow, parent=torso)
    sphere("dede_papyon_d", (0, -0.13, 1.36), (0.015, 0.015, 0.018), bow, parent=torso)
    # kollar (omuz pivotlu)
    arms = {}
    for side in (-1, 1):
        sh = empty(f"dede_omuz{side}", (side * 0.19, 0.02, 1.3), torso)
        tube(f"dede_kol{side}", [(side * 0.19, 0.02, 1.3), (side * 0.24, 0.0, 1.06), (side * 0.25, -0.05, 0.86)],
             0.05, knit, parent=sh, taper_end=0.75)
        sphere(f"dede_el{side}", (side * 0.25, -0.07, 0.8), (0.045, 0.035, 0.06), skin, parent=sh)
        sphere(f"dede_basparmak{side}", (side * 0.22, -0.1, 0.83), (0.018, 0.018, 0.03), skin, parent=sh)
        arms[side] = sh
    # baş (boyun pivotlu, öne doğru)
    neck = empty("dede_boyun", (0, -0.04, 1.38), torso)
    sphere("dede_boyun_g", (0, -0.04, 1.4), (0.06, 0.06, 0.06), skin, parent=neck)
    hz = 1.56
    sphere("dede_kafa", (0, -0.06, hz), (0.15, 0.15, 0.17), skin, parent=neck)
    sphere("dede_burun", (0, -0.23, hz - 0.02), (0.045, 0.065, 0.06), skin, parent=neck)
    for side in (-1, 1):
        sphere(f"dede_kulak{side}", (side * 0.15, -0.04, hz), (0.025, 0.045, 0.06), skin, parent=neck)
        sphere(f"dede_yanak{side}", (side * 0.08, -0.17, hz - 0.04), (0.04, 0.02, 0.03), cheek, parent=neck)
        sphere(f"dede_biyik{side}", (side * 0.05, -0.215, hz - 0.08), (0.06, 0.03, 0.03), hair, parent=neck)\
            .rotation_euler = (0, side * R(-25), 0)
        sphere(f"dede_kas{side}", (side * 0.065, -0.2, hz + 0.085), (0.04, 0.014, 0.014), hair, parent=neck)
        # at nalı saç: yan tutamlar
        sphere(f"dede_sac{side}", (side * 0.13, 0.02, hz + 0.02), (0.05, 0.1, 0.07), hair, parent=neck)
    sphere("dede_sac_arka", (0, 0.1, hz + 0.01), (0.13, 0.06, 0.08), hair, parent=neck)
    eyes = {}
    for side in (-1, 1):
        eyes[side] = eye(f"dede_goz{side}", (side * 0.058, -0.192, hz + 0.035), 0.034, "#4A2E1C", neck, skin)
        eyes[side][1].rotation_euler = (R(15), 0, 0)  # ağır, düşük göz kapağı
    sphere("dede_cene", (0, -0.15, hz - 0.12), (0.07, 0.05, 0.04), skin, parent=neck)

    neck.scale = (1.3, 1.3, 1.3)
    # kambur duruş
    torso.rotation_euler = (R(-14), 0, 0)
    neck.rotation_euler = (R(-12), 0, 0)
    root.location = loc; root.rotation_euler = (0, 0, rz)
    return dict(root=root, torso=torso, neck=neck, arms=arms, legs=legs, eyes=eyes)


def make_grandma(loc, rz):
    """Ufak tefek, dik, kıvırcık afro saçlı, tulumlu, gözlüklü ve gözlüğü alnında 'tamirci' nine."""
    skin = mat_skin("nine_ten", "#F5DAC1")
    hair = mat_hair("nine_sac", "#F2F2F2")
    denim = mat_cloth("tulum", "#61847F", rough=0.75, nscale=160, strength=0.35)
    shirt = mat_cloth("nine_gomlek", "#EFEADB", rough=0.7)
    leather = mat_principled("deri", "#66432A", rough=0.45, coat=0.3)
    brass = mat_principled("nine_pirinc", "#C4A058", rough=0.25, metal=1.0)
    silver = mat_principled("gumus", "#A5A5A5", rough=0.2, metal=1.0)
    lens = mat_principled("gozluk_cam", "#D8E8F0", rough=0.0)
    lens.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 1.0
    goggle_lens = mat_principled("gozluk_yesil", "#3E6B5C", rough=0.05, coat=1.0)
    cheek = mat_skin("nine_yanak", "#EEA58F")
    sh = shared()

    root = empty("nine", (0, 0, 0))
    legs = {}
    for side in (-1, 1):
        hip = empty(f"nine_kalca{side}", (side * 0.08, 0, 0.62), root)
        tube(f"nine_bacak{side}", [(side * 0.08, 0, 0.64), (side * 0.085, 0, 0.3), (side * 0.085, 0, 0.13)],
             0.06, denim, parent=hip, taper_end=0.9)
        cyl(f"nine_paca{side}", (side * 0.085, 0, 0.14), 0.068, 0.05, denim, parent=hip)  # kıvrılmış paça
        cyl(f"nine_bot{side}", (side * 0.085, -0.01, 0.07), 0.06, 0.12, leather, parent=hip)
        sphere(f"nine_burun{side}", (side * 0.085, -0.07, 0.04), (0.06, 0.08, 0.045), leather, parent=hip)
        legs[side] = hip
    torso = empty("nine_govde", (0, 0, 0.64), root)
    sphere("nine_kalcalar", (0, 0, 0.68), (0.16, 0.13, 0.12), denim, parent=torso)
    sphere("nine_govde_g", (0, 0, 0.88), (0.15, 0.12, 0.22), shirt, parent=torso)
    box("nine_onluk", (0, -0.105, 0.86), (0.1, 0.02, 0.12), denim, 0.02, parent=torso)
    for side in (-1, 1):
        tube(f"nine_aski{side}", [(side * 0.07, -0.12, 0.97), (side * 0.09, -0.08, 1.07), (side * 0.09, 0.08, 1.04),
                                  (side * 0.08, 0.12, 0.9)], 0.012, denim, parent=torso, taper_end=1.0)
        sphere(f"nine_toka{side}", (side * 0.07, -0.13, 0.97), (0.015, 0.008, 0.015), brass, parent=torso)
    # alet kemeri + aletler
    torus("nine_kemer", (0, 0, 0.72), 0.16, 0.025, leather, parent=torso).scale = (1, 0.85, 1)
    box("nine_kemer_toka", (0, -0.145, 0.72), (0.025, 0.008, 0.02), brass, 0.004, parent=torso)
    for i, (x, col) in enumerate(((-0.12, "#B83A3A"), (0.11, "#E0A52C"), (0.15, "#3A6EA5"))):
        box(f"nine_cep{i}", (x, -0.1, 0.66), (0.035, 0.03, 0.05), leather, 0.01, parent=torso)
        cyl(f"nine_alet{i}", (x, -0.1, 0.74), 0.012, 0.1, mat_principled(f"sap{i}", col, rough=0.3, coat=0.5),
            parent=torso)
        cyl(f"nine_uc{i}", (x, -0.1, 0.81), 0.005, 0.05, silver, parent=torso)
    arms = {}
    for side in (-1, 1):
        shp = empty(f"nine_omuz{side}", (side * 0.15, 0, 1.03), torso)
        tube(f"nine_kol{side}", [(side * 0.15, 0, 1.03), (side * 0.19, -0.01, 0.84), (side * 0.2, -0.04, 0.7)],
             0.042, shirt, parent=shp, taper_end=0.7)
        sphere(f"nine_el{side}", (side * 0.2, -0.05, 0.66), (0.038, 0.03, 0.05), skin, parent=shp)
        arms[side] = shp
    neck = empty("nine_boyun", (0, -0.01, 1.08), torso)
    sphere("nine_boyun_g", (0, -0.01, 1.1), (0.05, 0.05, 0.05), skin, parent=neck)
    hz = 1.25
    sphere("nine_kafa", (0, -0.02, hz), (0.14, 0.13, 0.15), skin, parent=neck)
    sphere("nine_burun", (0, -0.16, hz - 0.01), (0.03, 0.03, 0.03), skin, parent=neck)
    eyes = {}
    for side in (-1, 1):
        sphere(f"nine_yanak{side}", (side * 0.075, -0.125, hz - 0.04), (0.035, 0.02, 0.025), cheek, parent=neck)
        eyes[side] = eye(f"nine_goz{side}", (side * 0.05, -0.125, hz + 0.02), 0.032, "#5A8FB0", neck, skin)
        # ince çerçeveli büyük gözlük
        torus(f"nine_gozluk{side}", (side * 0.055, -0.16, hz + 0.02), 0.042, 0.004, silver, rot=(R(90), 0, 0),
              parent=neck)
        cyl(f"nine_cam{side}", (side * 0.055, -0.16, hz + 0.02), 0.04, 0.002, lens, rot=(R(90), 0, 0), parent=neck)
        tube(f"nine_sap{side}", [(side * 0.097, -0.16, hz + 0.025), (side * 0.135, -0.06, hz + 0.03)], 0.004, silver,
             parent=neck, taper_end=1.0)
        sphere(f"nine_kulak{side}", (side * 0.135, -0.02, hz), (0.02, 0.035, 0.045), skin, parent=neck)
    tube("nine_kopru", [(-0.013, -0.163, hz + 0.03), (0, -0.168, hz + 0.035), (0.013, -0.163, hz + 0.03)], 0.004,
         silver, parent=neck, taper_end=1.0)
    # ağız: gülümseme
    tube("nine_gulus", [(-0.04, -0.13, hz - 0.075), (0, -0.142, hz - 0.09), (0.04, -0.13, hz - 0.075)], 0.007,
         sh["mouth"], parent=neck, taper_end=1.0)
    # alındaki pirinç kaynakçı gözlüğü
    for side in (-1, 1):
        cyl(f"nine_kaynak{side}", (side * 0.05, -0.08, hz + 0.15), 0.035, 0.035, brass, rot=(R(35), 0, 0), parent=neck,
            bevel=0.004)
        cyl(f"nine_kaynak_cam{side}", (side * 0.05, -0.091, hz + 0.168), 0.028, 0.004, goggle_lens, rot=(R(35), 0, 0),
            parent=neck)
    torus("nine_kaynak_kayis", (0, -0.01, hz + 0.09), 0.145, 0.009, leather, rot=(R(-18), 0, 0), parent=neck)
    # afro: kıvırcık küre kümesi
    import random
    rnd = random.Random(4)
    for i in range(95):
        th = rnd.uniform(0, 2 * math.pi)
        ph = rnd.uniform(-0.25, 1.35)
        rr = 0.19 + rnd.uniform(-0.02, 0.02)
        x = rr * math.cos(ph) * math.cos(th)
        y = rr * math.cos(ph) * math.sin(th) + 0.04
        z = hz + 0.06 + rr * 0.95 * math.sin(ph)
        if y < -0.05 and z < hz + 0.14:
            continue  # yüzü açık bırak
        s = rnd.uniform(0.045, 0.07)
        sphere(f"nine_bukle{i}", (x, y, z), (s, s, s), hair, parent=neck, seg=16)
    neck.scale = (1.2, 1.2, 1.2)
    root.location = loc; root.rotation_euler = (0, 0, rz)
    return dict(root=root, torso=torso, neck=neck, arms=arms, legs=legs, eyes=eyes)


# ---------------------------------------------------------------- sahne
def setup_camera(sc):
    bpy.ops.object.camera_add(location=(0.55, -2.15, 2.55))
    cam = bpy.context.object; sc.camera = cam
    focus = empty("odak", (0.15, 0.3, 0.9))
    tr = cam.constraints.new("TRACK_TO"); tr.target = focus; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
    cam.data.lens = 24
    cam.data.dof.use_dof = True; cam.data.dof.focus_object = focus; cam.data.dof.aperture_fstop = 1.6
    return cam, focus


def render_setup(sc, w, samples):
    r = sc.render
    r.engine = "CYCLES"
    sc.cycles.device = "CPU"; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    r.resolution_x = w; r.resolution_y = w * 16 // 9; r.resolution_percentage = 100
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
    r.image_settings.file_format = "PNG"


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "still"
    W = int(sys.argv[2]) if len(sys.argv) > 2 else 540
    S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    k = build_kitchen()
    if mode == "portre":
        dede = make_grandpa((0.12, -0.5, 0), R(-15))
        nine = make_grandma((-0.38, -0.55, 0), R(15))
        cam, focus = setup_camera(sc)
        cam.location = (-0.1, -2.6, 1.5); focus.location = (-0.12, -0.6, 1.3); cam.data.lens = 42
        cam.data.dof.aperture_fstop = 2.0
    else:
        dede = make_grandpa((0.52, -0.3, 0), R(80))   # ocağa dönük (+x)
        nine = make_grandma((-0.75, 0.8, 0), R(-35))  # lavabo önünde, kameraya yarı dönük
        # dede tavayı iki eliyle tutar
        for side in (-1, 1):
            dede["arms"][side].rotation_euler = (R(-50), 0, R(-side * 12))
        nine["arms"][1].rotation_euler = (R(-30), 0, R(10))
        cam, focus = setup_camera(sc)
        focus.location = (0.25, 0.3, 0.9)
    render_setup(sc, W, S)
    if mode in ("still", "portre"):
        sc.render.filepath = os.path.join(OUT, f"onizleme_{mode}.png")
        bpy.ops.render.render(write_still=True)
    print("BITTI")
