"""Test sahnesi: anne + yavru hamamböceği, duvar içi yuva, amber mum ışığı.

Çalıştırma:  python sahne_test.py [still|anim] [genislik] [ornek]
"""
import math
import sys
import os
import bpy
import bmesh
from mathutils import Vector

MODE = sys.argv[1] if len(sys.argv) > 1 else "still"
RES_W = int(sys.argv[2]) if len(sys.argv) > 2 else 540
SAMPLES = int(sys.argv[3]) if len(sys.argv) > 3 else 48
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "render")
os.makedirs(OUT, exist_ok=True)

FPS = 24
FRAMES = 72

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def hexcol(h, a=1.0):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*c, a)


# ---------------------------------------------------------------- materyaller
def mat_principled(name, color, rough=0.4, coat=0.0, sss=0.0, emit=None, emit_str=0.0, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexcol(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.08
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.5, 0.25, 0.12)
        b.inputs["Subsurface Scale"].default_value = 0.05
    if emit:
        b.inputs["Emission Color"].default_value = hexcol(emit)
        b.inputs["Emission Strength"].default_value = emit_str
    return m


def mat_gingham(name, red="#B83A3A", scale=9.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    n, l = nt.nodes, nt.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.75
    b.inputs["Sheen Weight"].default_value = 0.6
    tc = n.new("ShaderNodeTexCoord")
    sep = n.new("ShaderNodeSeparateXYZ")
    l.new(tc.outputs["Object"], sep.inputs[0])

    def stripe(axis):
        mul = n.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = scale
        fr = n.new("ShaderNodeMath"); fr.operation = "FRACT"
        lt = n.new("ShaderNodeMath"); lt.operation = "LESS_THAN"; lt.inputs[1].default_value = 0.5
        l.new(sep.outputs[axis], mul.inputs[0]); l.new(mul.outputs[0], fr.inputs[0]); l.new(fr.outputs[0], lt.inputs[0])
        return lt

    a, c = stripe("X"), stripe("Z")
    add = n.new("ShaderNodeMath"); add.operation = "ADD"
    half = n.new("ShaderNodeMath"); half.operation = "MULTIPLY"; half.inputs[1].default_value = 0.5
    l.new(a.outputs[0], add.inputs[0]); l.new(c.outputs[0], add.inputs[1]); l.new(add.outputs[0], half.inputs[0])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = hexcol("#F4EEE6")
    ramp.color_ramp.elements[1].color = hexcol(red)
    mid = ramp.color_ramp.elements.new(0.5); mid.color = hexcol("#D98B84")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[1].position = 0.99
    l.new(half.outputs[0], ramp.inputs[0])
    l.new(ramp.outputs[0], b.inputs["Base Color"])
    return m


def mat_wood(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.45
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (0.4, 5.0, 1)
    w = n.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.bands_direction = "Y"
    w.inputs["Scale"].default_value = 3.0; w.inputs["Distortion"].default_value = 2.5
    w.inputs["Detail"].default_value = 3
    br = n.new("ShaderNodeTexBrick"); br.inputs["Scale"].default_value = 1.2
    br.inputs["Mortar Size"].default_value = 0.008
    br.inputs["Color1"].default_value = (1, 1, 1, 1); br.inputs["Color2"].default_value = (0.75, 0.75, 0.75, 1)
    br.inputs["Mortar"].default_value = (0.1, 0.1, 0.1, 1)
    br.inputs["Brick Width"].default_value = 3.0; br.inputs["Row Height"].default_value = 0.45
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = hexcol("#5A3420"); ramp.color_ramp.elements[1].color = hexcol("#A8703F")
    mix = n.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    l.new(tc.outputs["Object"], mp.inputs[0]); l.new(mp.outputs[0], w.inputs["Vector"])
    l.new(tc.outputs["Object"], br.inputs["Vector"])
    l.new(w.outputs["Fac"], ramp.inputs[0])
    l.new(ramp.outputs[0], mix.inputs["A"]); l.new(br.outputs["Color"], mix.inputs["B"])
    l.new(mix.outputs["Result"], b.inputs["Base Color"])
    return m


def mat_brick(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.85
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping")
    br = n.new("ShaderNodeTexBrick"); br.inputs["Scale"].default_value = 1.1
    br.inputs["Color1"].default_value = hexcol("#8B3A2B"); br.inputs["Color2"].default_value = hexcol("#6E2E22")
    br.inputs["Mortar"].default_value = hexcol("#C9B79C"); br.inputs["Mortar Size"].default_value = 0.025
    br.inputs["Mortar Smooth"].default_value = 0.3
    noise = n.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 18
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.35
    l.new(tc.outputs["Object"], mp.inputs[0]); l.new(mp.outputs[0], br.inputs["Vector"])
    l.new(br.outputs["Color"], b.inputs["Base Color"])
    l.new(noise.outputs["Fac"], bump.inputs["Height"])
    l.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


# ---------------------------------------------------------------- yardımcılar
def smooth(o, sub=2):
    for p in o.data.polygons:
        p.use_smooth = True
    if sub:
        md = o.modifiers.new("sub", "SUBSURF"); md.levels = sub; md.render_levels = sub
    return o


def sphere(name, loc, scale, mat, parent=None, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc)
    o = bpy.context.object; o.name = name; o.scale = scale
    o.data.materials.append(mat)
    smooth(o, 1)
    if parent:
        set_parent(o, parent)
    return o


def hemisphere(name, loc, r, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=loc)
    o = bpy.context.object; o.name = name
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.0001], context="VERTS")
    bm.to_mesh(o.data); bm.free()
    o.data.materials.append(mat)
    smooth(o, 1)
    md = o.modifiers.new("sol", "SOLIDIFY"); md.thickness = r * 0.06
    if parent:
        set_parent(o, parent)
    return o


def set_parent(o, p):
    bpy.context.view_layer.update()
    mw = o.matrix_world.copy()
    o.parent = p
    o.matrix_parent_inverse = p.matrix_world.inverted()
    o.matrix_world = mw


def empty(name, loc, parent=None):
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    o.location = loc
    bpy.context.view_layer.update()
    if parent:
        set_parent(o, parent)
    return o


def tube(name, pts, radius, mat, parent=None, taper_end=0.6):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = radius; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER"); sp.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        bp = sp.bezier_points[i]; bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
        bp.radius = 1.0 - (1.0 - taper_end) * i / max(1, len(pts) - 1)
    o = bpy.data.objects.new(name, cu); scene.collection.objects.link(o)
    o.data.materials.append(mat)
    if parent:
        set_parent(o, parent)
    return o


def key(o, frame, **props):
    for k, v in props.items():
        setattr(o, k, v)
        o.keyframe_insert(k, frame=frame)


# ---------------------------------------------------------------- karakter
MAT_WHITE = mat_principled("goz_beyaz", "#FBF8F2", rough=0.08, coat=1.0)
MAT_PUPIL = mat_principled("goz_bebek", "#0B0604", rough=0.05, coat=1.0)
MAT_SPEC = mat_principled("goz_isik", "#FFFFFF", emit="#FFFFFF", emit_str=6.0)
MAT_MOUTH = mat_principled("agiz", "#2A0F08", rough=0.5)
MAT_LASH = mat_principled("kirpik", "#140804", rough=0.5)


def make_bug(name, loc, rot_z, s, shell, iris, head_r, eye_r, lashes=False,
             scarf=False, bib=False, curl=False):
    root = empty(name, loc)
    m_shell = mat_principled(name + "_kabuk", shell, rough=0.28, coat=0.7, sss=0.25)
    m_shell_dark = mat_principled(name + "_kabuk2", "#3E1F12" if not curl else "#9C6A3A", rough=0.3, coat=0.7, sss=0.2)
    m_iris = mat_principled(name + "_iris", iris, rough=0.05, coat=1.0)

    body = empty(name + "_govde", Vector(loc), root)
    # karın segmentleri
    for i in range(4):
        y = 0.35 + i * 0.28
        r = 1.0 - i * 0.16
        sphere(f"{name}_karin{i}", Vector(loc) + Vector((0, y, 0.38 - i * 0.03)) * s,
               (0.46 * r * s, 0.26 * s, 0.30 * r * s), m_shell if i % 2 == 0 else m_shell_dark, body)
    sphere(name + "_gogus", Vector(loc) + Vector((0, 0.0, 0.46)) * s, (0.40 * s, 0.34 * s, 0.34 * s), m_shell, body)
    # bacaklar
    for side in (-1, 1):
        for j, y in enumerate((-0.12, 0.12, 0.38)):
            hip = Vector((side * 0.30, y, 0.42))
            knee = Vector((side * (0.68 + 0.05 * j), y + (j - 1) * 0.22, 0.58))
            foot = Vector((side * (0.85 + 0.08 * j), y + (j - 1) * 0.42, 0.02))
            pts = [Vector(loc) + p * s for p in (hip, knee, foot)]
            tube(f"{name}_bacak{side}{j}", pts, 0.045 * s, m_shell_dark, body, taper_end=0.45)
            sphere(f"{name}_diz{side}{j}", pts[1], (0.06 * s,) * 3, m_shell_dark, body, seg=16)

    head = empty(name + "_kafa", Vector(loc) + Vector((0, -0.38, 0.78)) * s, body)
    hc = Vector(loc) + Vector((0, -0.38, 0.78)) * s
    hr = head_r * s
    sphere(name + "_kafa_m", hc, (hr * 1.02, hr * 0.95, hr), m_shell, head)

    eyelids = []
    er = eye_r * s
    for side in (-1, 1):
        ec = hc + Vector((side * hr * 0.42, -hr * 0.78, hr * 0.18))
        sphere(f"{name}_goz{side}", ec, (er,) * 3, MAT_WHITE, head)
        fwd = Vector((0, -1, 0))
        sphere(f"{name}_iris{side}", ec + fwd * er * 0.86, (er * 0.66, er * 0.3, er * 0.66), m_iris, head)
        sphere(f"{name}_bebek{side}", ec + fwd * er * 0.98, (er * 0.36, er * 0.2, er * 0.36), MAT_PUPIL, head)
        sphere(f"{name}_isik{side}", ec + Vector((side * -0.25 * er, -er * 1.08, er * 0.3)), (er * 0.13,) * 3, MAT_SPEC, head, seg=12)
        lid = hemisphere(f"{name}_kapak{side}", ec, er * 1.2, m_shell)
        set_parent(lid, head)
        eyelids.append(lid)
        if lashes:
            for k in range(3):
                a = math.radians(25 + k * 22)
                base = ec + Vector((side * math.sin(a) * er * 1.1, -er * 0.35, math.cos(a) * er * 1.12))
                tip = base + Vector((side * 0.10 * er * (k + 1), -0.15 * er, 0.32 * er))
                tube(f"{name}_kirpik{side}{k}", [base, (base + tip) / 2 + Vector((0, -0.05 * er, 0.05 * er)), tip],
                     0.022 * s, MAT_LASH, head, taper_end=0.2)
    # ağız (gülümseme)
    mc = hc + Vector((0, -hr * 0.93, -hr * 0.38))
    tube(name + "_agiz", [mc + Vector((-0.14 * hr, 0.02 * hr, 0.07 * hr)), mc, mc + Vector((0.14 * hr, 0.02 * hr, 0.07 * hr))],
         0.025 * s, MAT_MOUTH, head, taper_end=1.0)
    # antenler
    antennae = []
    for side in (-1, 1):
        base = hc + Vector((side * hr * 0.32, -hr * 0.55, hr * 0.82))
        ant = empty(f"{name}_anten_kok{side}", base, head)
        if curl:
            rel = [Vector((0, 0, 0)), Vector((side * 0.15, -0.05, 0.45)), Vector((side * 0.42, 0.05, 0.7)),
                   Vector((side * 0.55, 0.1, 0.55)), Vector((side * 0.45, 0.1, 0.48))]
        else:
            rel = [Vector((0, 0, 0)), Vector((side * 0.18, -0.1, 0.55)), Vector((side * 0.55, 0.0, 1.0)),
                   Vector((side * 0.95, 0.15, 1.15))]
        pts = [base + p * s for p in rel]
        tube(f"{name}_anten{side}", pts, 0.022 * s, m_shell_dark, ant, taper_end=0.5)
        antennae.append(ant)
    if scarf:
        g = mat_gingham(name + "_esarp")
        sc = hemisphere(name + "_esarp_m", hc + Vector((0, 0.02 * hr, 0.02 * hr)), hr * 1.07, g)
        sc.rotation_euler = (math.radians(-28), 0, 0)
        set_parent(sc, head)
        g_solid = mat_principled(name + "_esarp_duz", "#B83A3A", rough=0.75)
        knot = hc + Vector((0, -hr * 0.55, -hr * 0.82))
        sphere(name + "_dugum", knot, (hr * 0.16, hr * 0.12, hr * 0.13), g_solid, head)
        for side in (-1, 1):
            sphere(f"{name}_dugum_uc{side}", knot + Vector((side * hr * 0.2, -hr * 0.05, -hr * 0.12)),
                   (hr * 0.14, hr * 0.06, hr * 0.2), g_solid, head)
            tube(f"{name}_esarp_yan{side}",
                 [hc + Vector((side * hr * 0.95, 0.15 * hr, 0.25 * hr)), hc + Vector((side * hr * 0.85, -0.2 * hr, -0.5 * hr)), knot],
                 hr * 0.1, g_solid, head, taper_end=0.6)
    if bib:
        mb = mat_principled(name + "_fular", "#8EC3E6", rough=0.7)
        mb.node_tree.nodes["Principled BSDF"].inputs["Sheen Weight"].default_value = 0.6
        nc = hc + Vector((0, hr * 0.35, -hr * 0.85))
        bpy.ops.mesh.primitive_torus_add(location=nc, major_radius=hr * 0.55, minor_radius=hr * 0.13)
        t = bpy.context.object; t.name = name + "_fular_m"; t.rotation_euler = (math.radians(12), 0, 0)
        t.data.materials.append(mb); smooth(t, 1); set_parent(t, head)
        sphere(name + "_fular_on", nc + Vector((0, -hr * 0.55, -hr * 0.12)), (hr * 0.32, hr * 0.1, hr * 0.3), mb, head)
    root.rotation_euler = (0, 0, rot_z)
    return dict(root=root, body=body, head=head, lids=eyelids, ant=antennae)


# ---------------------------------------------------------------- set (yuva)
MAT_WOOD = mat_wood("tahta")
MAT_BRICK = mat_brick("tugla")
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 6, 0))
floor = bpy.context.object; floor.data.materials.append(MAT_WOOD)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 5.5, 8), rotation=(math.radians(90), 0, 0))
wall = bpy.context.object; wall.data.materials.append(MAT_BRICK)

# kibrit kutusu yatak + pamuk
MAT_BOX = mat_principled("kibrit", "#C23B2E", rough=0.6)
MAT_BOX_IN = mat_principled("kibrit_ic", "#D8C29A", rough=0.8)
bpy.ops.mesh.primitive_cube_add(location=(2.6, 2.8, 0.35), scale=(1.1, 0.75, 0.35))
box = bpy.context.object; box.data.materials.append(MAT_BOX); box.rotation_euler = (0, 0, math.radians(-20))
bm = box.modifiers.new("bev", "BEVEL"); bm.width = 0.04; bm.segments = 3
MAT_COTTON = mat_principled("pamuk", "#FFFFFF", rough=0.9, sss=0.6)
import random
random.seed(4)
for i in range(9):
    sphere(f"pamuk{i}", (2.6 + random.uniform(-0.8, 0.8), 2.8 + random.uniform(-0.45, 0.45), 0.78 + random.uniform(0, 0.12)),
           (random.uniform(0.28, 0.42),) * 3, MAT_COTTON, seg=24)

# mantar altlık masa
MAT_CORK = mat_principled("mantar", "#B58A57", rough=0.9)
cork = mat_principled("mantar2", "#B58A57", rough=0.9)
nt = cork.node_tree; nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 90
bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.5
nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])
bpy.ops.mesh.primitive_cylinder_add(radius=1.5, depth=0.18, location=(-2.9, 3.4, 0.9))
tbl = bpy.context.object; tbl.data.materials.append(cork); smooth(tbl, 0)
for k in range(3):
    a = k * 2.094
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.85, location=(-2.9 + math.cos(a) * 0.9, 3.4 + math.sin(a) * 0.9, 0.42))
    bpy.context.object.data.materials.append(cork)
# yüksük
MAT_METAL = mat_principled("yuksuk", "#C9C3B8", rough=0.25, metal=1.0)
bpy.ops.mesh.primitive_cylinder_add(radius=0.32, depth=0.55, location=(-2.6, 3.2, 1.27))
th = bpy.context.object; th.data.materials.append(MAT_METAL); th.scale = (1, 1, 1)
tp = th.modifiers.new("taper", "SIMPLE_DEFORM"); tp.deform_method = "TAPER"; tp.factor = -0.25

# mum (ana ışık kaynağı)
MAT_WAX = mat_principled("mum", "#F3E7D3", rough=0.5, sss=0.8)
MAT_TIN = mat_principled("mum_kap", "#D9D9D9", rough=0.2, metal=1.0)
MAT_FLAME = mat_principled("alev", "#FFB24D", emit="#FFA733", emit_str=40.0)
candles = []
for (x, y) in ((-1.6, 1.6), (3.9, 4.2)):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.42, depth=0.32, location=(x, y, 0.16))
    bpy.context.object.data.materials.append(MAT_TIN)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.39, depth=0.3, location=(x, y, 0.18))
    bpy.context.object.data.materials.append(MAT_WAX)
    fl = sphere(f"alev{x}", (x, y, 0.55), (0.06, 0.06, 0.15), MAT_FLAME, seg=16)
    bpy.ops.object.light_add(type="POINT", location=(x, y, 0.62))
    L = bpy.context.object; L.data.energy = 180; L.data.color = hexcol("#FFA733")[:3]; L.data.shadow_soft_size = 0.15
    candles.append((fl, L))

# toz zerrecikleri (bokeh)
MAT_DUST = mat_principled("toz", "#FFD9A0", emit="#FFD9A0", emit_str=8.0)
random.seed(11)
for i in range(40):
    sphere(f"toz{i}", (random.uniform(-3.5, 3.5), random.uniform(-2.8, 4.5), random.uniform(0.3, 4.5)),
           (random.uniform(0.008, 0.02),) * 3, MAT_DUST, seg=8)

# ---------------------------------------------------------------- karakterler
mom = make_bug("anne", (-0.55, 0.6, 0.0), math.radians(18), 1.0, "#6E3924", "#B86B1E",
               head_r=0.42, eye_r=0.15, lashes=True, scarf=True)
baby = make_bug("yavru", (0.95, 0.1, 0.0), math.radians(-22), 0.62, "#D9A066", "#3A2010",
                head_r=0.56, eye_r=0.23, bib=True, curl=True)

# ---------------------------------------------------------------- ışık / dünya / kamera
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = hexcol("#2A160C")
world.node_tree.nodes["Background"].inputs[1].default_value = 0.35

bpy.ops.object.light_add(type="AREA", location=(-4, -3, 5))
key_l = bpy.context.object; key_l.data.energy = 900; key_l.data.size = 3; key_l.data.color = hexcol("#FFC98A")[:3]
key_l.rotation_euler = (math.radians(50), 0, math.radians(-50))
bpy.ops.object.light_add(type="AREA", location=(3, 5, 3.5))
rim = bpy.context.object; rim.data.energy = 1200; rim.data.size = 2; rim.data.color = hexcol("#FFB24D")[:3]
rim.rotation_euler = (math.radians(-60), 0, math.radians(150))
bpy.ops.object.light_add(type="AREA", location=(0, -6, 1.5))
fill = bpy.context.object; fill.data.energy = 220; fill.data.size = 5; fill.data.color = hexcol("#FFE2C2")[:3]
fill.rotation_euler = (math.radians(85), 0, 0)

bpy.ops.object.camera_add(location=(0.15, -5.4, 1.1))
cam = bpy.context.object; scene.camera = cam
cam.data.lens = 38
cam.data.dof.use_dof = True
focus = empty("odak", (0.3, 0.3, 0.95))
cam.data.dof.focus_object = focus
cam.data.dof.aperture_fstop = 0.55
tr = cam.constraints.new("TRACK_TO"); tr.target = focus; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"

# ---------------------------------------------------------------- animasyon
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 1, FRAMES
key(cam, 1, location=Vector((0.2, -4.4, 0.55)))
key(cam, FRAMES, location=Vector((0.15, -3.7, 0.5)))   # yavaş push-in

for f in range(1, FRAMES + 1, 4):
    t = f / FPS
    for ch, ph, amp in ((mom, 0.0, 1.0), (baby, 1.3, 1.6)):
        br = 1 + 0.025 * amp * math.sin(t * 2 * math.pi * 0.7 + ph)
        key(ch["body"], f, scale=Vector((1, 1, br)))
        key(ch["head"], f, rotation_euler=Vector((math.radians(4 * math.sin(t * 2.1 + ph)), 0,
                                                    math.radians(6 * amp * math.sin(t * 1.3 + ph)))))
        for i, a in enumerate(ch["ant"]):
            key(a, f, rotation_euler=Vector((math.radians(8 * math.sin(t * 3.0 + i + ph)), math.radians(6 * amp * math.sin(t * 2.4 + i * 1.7 + ph)), 0)))
    # yavru zıplaması
    key(baby["root"], f, location=Vector((0.95, 0.1, abs(math.sin(t * math.pi * 1.5)) * 0.12)))
    for fl, L in candles:
        fl.scale = (0.06, 0.06, 0.15 + 0.02 * math.sin(t * 17 + f))
        fl.keyframe_insert("scale", frame=f)
        L.data.energy = 180 + 25 * math.sin(t * 13 + f * 0.7)
        L.data.keyframe_insert("energy", frame=f)

OPEN, CLOSED = math.radians(-38), math.radians(92)
def blink(ch, f0):
    for lid in ch["lids"]:
        for f, a in ((f0 - 1, OPEN), (f0 + 2, CLOSED), (f0 + 4, CLOSED), (f0 + 7, OPEN)):
            key(lid, f, rotation_euler=Vector((a, 0, 0)))
for lid in mom["lids"] + baby["lids"]:
    key(lid, 1, rotation_euler=Vector((OPEN, 0, 0)))
blink(mom, 30)
blink(baby, 48)
blink(baby, 64)

for o in scene.objects:
    if o.type == "LIGHT":
        o.visible_camera = False
# ---------------------------------------------------------------- render ayarları
r = scene.render
r.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
r.resolution_x = RES_W
r.resolution_y = RES_W * 16 // 9
r.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
r.film_transparent = False

if MODE == "still":
    scene.frame_set(36)
    r.image_settings.file_format = "PNG"
    r.filepath = os.path.join(OUT, "test_kare.png")
    bpy.ops.render.render(write_still=True)
else:
    r.image_settings.file_format = "PNG"
    r.filepath = os.path.join(OUT, "kareler", "k_")
    bpy.ops.render.render(animation=True)
print("BITTI")
