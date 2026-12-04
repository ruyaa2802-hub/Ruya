"""Setler ve proplar: duvar içi yuva, mutfak zemini, terlikler, toz."""
import math
import random
import bpy
from mathutils import Vector
from lib import (hexcol, mat_principled, mat_wood, mat_brick, sphere, empty, tube, smooth, key,
                 set_parent, scene)


def _hide_lights_from_camera():
    for o in scene().objects:
        if o.type == "LIGHT":
            o.visible_camera = False


def dust_motes(n=40, seed=11, box=((-3.5, 3.5), (-2.8, 4.5), (0.3, 4.5)), color="#FFD9A0", strength=8.0):
    m = mat_principled("toz", color, emit=color, emit_str=strength)
    random.seed(seed)
    for i in range(n):
        sphere(f"toz{i}", (random.uniform(*box[0]), random.uniform(*box[1]), random.uniform(*box[2])),
               (random.uniform(0.008, 0.02),) * 3, m, seg=8)


def build_yuva():
    sc = scene()
    floor_m, wall_m = mat_wood("tahta"), mat_brick("tugla")
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 6, 0))
    bpy.context.object.data.materials.append(floor_m)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 5.5, 8), rotation=(math.radians(90), 0, 0))
    bpy.context.object.data.materials.append(wall_m)

    box_m = mat_principled("kibrit", "#C23B2E", rough=0.6)
    bpy.ops.mesh.primitive_cube_add(location=(2.9, 3.0, 0.35), scale=(1.1, 0.75, 0.35))
    box = bpy.context.object; box.data.materials.append(box_m); box.rotation_euler = (0, 0, math.radians(-20))
    b = box.modifiers.new("bev", "BEVEL"); b.width = 0.04; b.segments = 3
    cot = mat_principled("pamuk", "#FFFFFF", rough=0.9, sss=0.6)
    random.seed(4)
    for i in range(9):
        sphere(f"pamuk{i}", (2.9 + random.uniform(-0.8, 0.8), 3.0 + random.uniform(-0.45, 0.45), 0.78 + random.uniform(0, 0.12)),
               (random.uniform(0.28, 0.42),) * 3, cot, seg=24)

    cork = mat_principled("mantar", "#B58A57", rough=0.9)
    nt = cork.node_tree; nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 90
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.5
    nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])
    bpy.ops.mesh.primitive_cylinder_add(radius=1.5, depth=0.18, location=(-3.2, 3.6, 0.9))
    bpy.context.object.data.materials.append(cork)
    for k in range(3):
        a = k * 2.094
        bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.85, location=(-3.2 + math.cos(a) * 0.9, 3.6 + math.sin(a) * 0.9, 0.42))
        bpy.context.object.data.materials.append(cork)
    metal = mat_principled("yuksuk", "#C9C3B8", rough=0.25, metal=1.0)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.32, depth=0.55, location=(-2.9, 3.4, 1.27))
    th = bpy.context.object; th.data.materials.append(metal)
    tp = th.modifiers.new("taper", "SIMPLE_DEFORM"); tp.deform_method = "TAPER"; tp.factor = -0.25

    wax = mat_principled("mum", "#F3E7D3", rough=0.5, sss=0.8)
    tin = mat_principled("mum_kap", "#D9D9D9", rough=0.2, metal=1.0)
    flame = mat_principled("alev", "#FFB24D", emit="#FFA733", emit_str=40.0)
    candles = []
    for (x, y) in ((-2.0, 1.9), (4.2, 4.4)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.42, depth=0.32, location=(x, y, 0.16))
        bpy.context.object.data.materials.append(tin)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.39, depth=0.3, location=(x, y, 0.18))
        bpy.context.object.data.materials.append(wax)
        fl = sphere(f"alev{x}", (x, y, 0.55), (0.06, 0.06, 0.15), flame, seg=16)
        bpy.ops.object.light_add(type="POINT", location=(x, y, 0.62))
        L = bpy.context.object; L.data.energy = 180; L.data.color = hexcol("#FFA733")[:3]; L.data.shadow_soft_size = 0.15
        candles.append((fl, L))
    dust_motes()

    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = hexcol("#2A160C")
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    for loc, rot, e, size, col in (((-4, -3, 5), (50, 0, -50), 900, 3, "#FFC98A"),
                                   ((3, 5, 3.5), (-60, 0, 150), 1200, 2, "#FFB24D"),
                                   ((0, -6, 1.5), (85, 0, 0), 220, 5, "#FFE2C2")):
        bpy.ops.object.light_add(type="AREA", location=loc)
        L = bpy.context.object; L.data.energy = e; L.data.size = size; L.data.color = hexcol(col)[:3]
        L.rotation_euler = [math.radians(a) for a in rot]
    _hide_lights_from_camera()
    return candles


def animate_candles(candles, f0, f1):
    for f in range(f0, f1 + 1, 3):
        t = f / 24
        for fl, L in candles:
            fl.scale = (0.06, 0.06, 0.15 + 0.02 * math.sin(t * 17 + f))
            fl.keyframe_insert("scale", frame=f)
            L.data.energy = 180 + 25 * math.sin(t * 13 + f * 0.7)
            L.data.keyframe_insert("energy", frame=f)


def mat_tile(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.12; b.inputs["Coat Weight"].default_value = 0.5
    tc = n.new("ShaderNodeTexCoord")
    br = n.new("ShaderNodeTexBrick"); br.inputs["Scale"].default_value = 0.22
    br.offset = 0.0
    br.inputs["Brick Width"].default_value = 1.0; br.inputs["Row Height"].default_value = 1.0
    br.inputs["Color1"].default_value = hexcol("#EFE6D6"); br.inputs["Color2"].default_value = hexcol("#E6DAC4")
    br.inputs["Mortar"].default_value = hexcol("#B8AC98"); br.inputs["Mortar Size"].default_value = 0.012
    nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 3
    mix = n.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "OVERLAY"; mix.inputs["Factor"].default_value = 0.08
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.4; bump.invert = True
    l.new(tc.outputs["Object"], br.inputs["Vector"]); l.new(tc.outputs["Object"], nz.inputs["Vector"])
    l.new(br.outputs["Color"], mix.inputs["A"]); l.new(nz.outputs["Color"], mix.inputs["B"])
    l.new(mix.outputs["Result"], b.inputs["Base Color"])
    l.new(br.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def build_mutfak():
    """Mutfak zemini: krem fayans, beyaz süpürgelik/dolap, fare deliği, gün ışığı."""
    sc = scene()
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 10, 0))
    bpy.context.object.data.materials.append(mat_tile("fayans"))
    white = mat_principled("dolap", "#F4F1EA", rough=0.35)
    board = mat_principled("supurgelik", "#E9E3D8", rough=0.3)
    bpy.ops.mesh.primitive_cube_add(location=(0, 7.5, 10), scale=(40, 0.5, 10))
    bpy.context.object.data.materials.append(white)
    bpy.ops.mesh.primitive_cube_add(location=(0, 6.9, 0.6), scale=(40, 0.15, 0.6))
    bpy.context.object.data.materials.append(board)
    # dolap kapak çizgileri
    groove = mat_principled("oluk", "#CFC8BB", rough=0.5)
    for x in (-9, -1, 7):
        bpy.ops.mesh.primitive_cube_add(location=(x, 6.98, 6), scale=(0.04, 0.04, 4.6))
        bpy.context.object.data.materials.append(groove)
    # fare deliği
    dark = mat_principled("delik", "#120804", rough=1.0)
    bpy.ops.mesh.primitive_cylinder_add(radius=1.1, depth=0.4, location=(-3.2, 6.85, 0.0), rotation=(math.radians(90), 0, 0))
    bpy.context.object.data.materials.append(dark)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = hexcol("#DCE6EE")
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.9
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 10))
    sun = bpy.context.object; sun.data.energy = 4.0; sun.data.angle = math.radians(6)
    sun.data.color = hexcol("#FFF1DC")[:3]; sun.rotation_euler = (math.radians(35), 0, math.radians(-30))
    bpy.ops.object.light_add(type="AREA", location=(0, -8, 3))
    f = bpy.context.object; f.data.energy = 900; f.data.size = 8; f.rotation_euler = (math.radians(80), 0, 0)
    dust_motes(25, seed=5, box=((-4, 4), (-3, 5), (0.3, 4)), color="#FFFFFF", strength=3.0)
    _hide_lights_from_camera()
    return sun


def mat_fluff(name, color, scale=60, strength=0.8):
    m = mat_principled(name, color, rough=0.85)
    b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Sheen Weight"].default_value = 1.0
    b.inputs["Sheen Tint"].default_value = hexcol("#FFE4EF")
    nt = m.node_tree
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = scale; nz.inputs["Detail"].default_value = 8
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = strength
    nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m


def fluffy_ball(name, loc, r, mat, parent=None):
    o = sphere(name, loc, (r, r, r), mat, parent, seg=32)
    tex = bpy.data.textures.new(name + "_t", "CLOUDS"); tex.noise_scale = 0.25
    d = o.modifiers.new("disp", "DISPLACE"); d.texture = tex; d.strength = r * 0.18; d.mid_level = 0.5
    o.modifiers.move(len(o.modifiers) - 1, 0)
    o.modifiers["sub"].levels = 2; o.modifiers["sub"].render_levels = 2
    return o


def training_slipper(loc, stick_len=1.4):
    """Kürdan sapına pembe ponpon: anne'nin antrenman terliği."""
    root = empty("antrenman", loc)
    stick = mat_principled("kurdan", "#E8D2A6", rough=0.6)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.035, depth=stick_len, location=Vector(loc) + Vector((0, 0, stick_len / 2)))
    s = bpy.context.object; s.data.materials.append(stick); set_parent(s, root)
    pom = mat_fluff("ponpon", "#EE8CB8", scale=40)
    fluffy_ball("ponpon_m", Vector(loc) + Vector((0, 0, -0.05)), 0.42, pom, root)
    return root


def big_slipper(loc, rot_z=0.0):
    """Dev pembe peluş terlik (karakterlere göre ~10 birim)."""
    root = empty("terlik", loc)
    sole = mat_principled("taban", "#C4517D", rough=0.6)
    fluff = mat_fluff("terlik_pelus", "#E77FA8", scale=25, strength=1.0)
    L, W = 5.2, 2.2
    bpy.ops.mesh.primitive_cylinder_add(radius=1.0, depth=0.5, location=Vector(loc) + Vector((0, 0, 0.25)), vertices=48)
    so = bpy.context.object; so.scale = (W, L, 1); so.data.materials.append(sole)
    bv = so.modifiers.new("bev", "BEVEL"); bv.width = 0.18; bv.segments = 4
    set_parent(so, root)
    # üst kısım (öndeki kapalı burun)
    up = sphere("terlik_ust", Vector(loc) + Vector((0, -L * 0.42, 0.55)), (W * 1.02, L * 0.55, 1.25), fluff, root)
    fluffy_ball("terlik_ponpon", Vector(loc) + Vector((0, -L * 0.55, 1.65)), 0.85, fluff, root)
    # iç astar (arka açık kısım)
    lining = mat_principled("astar", "#F6C9D9", rough=0.9)
    sphere("terlik_ic", Vector(loc) + Vector((0, L * 0.25, 0.52)), (W * 0.85, L * 0.55, 0.12), lining, root)
    root.rotation_euler = (0, 0, rot_z)
    return root


def dust_puff(center, f0, n=18, seed=2, color="#E9DFCF", spread=3.0, dur=28):
    m = mat_principled("toz_bulut", color, rough=1.0)
    b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Alpha"].default_value = 0.85
    random.seed(seed)
    for i in range(n):
        a = random.uniform(0, 2 * math.pi)
        d = random.uniform(0.6, 1.0) * spread
        end = Vector(center) + Vector((math.cos(a) * d, math.sin(a) * d * 0.6, random.uniform(0.1, 1.0)))
        o = fluffy_ball(f"puf{i}", center, 0.3, m)
        key(o, 1, scale=Vector((0.001,) * 3), location=Vector(center))
        key(o, f0, scale=Vector((0.001,) * 3), location=Vector(center))
        r = random.uniform(0.6, 1.2)
        key(o, f0 + 6, scale=Vector((r,) * 3), location=Vector(center).lerp(end, 0.7))
        key(o, f0 + dur, scale=Vector((0.001,) * 3), location=end + Vector((0, 0, 0.4)))
