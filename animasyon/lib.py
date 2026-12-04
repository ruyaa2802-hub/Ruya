"""Ortak kütüphane: materyaller, yardımcılar, karakter kurucu (Terlik Sınavı ve sonraki videolar)."""
import math
import random
import bpy
import bmesh
from mathutils import Vector


def scene():
    return bpy.context.scene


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
    scene().collection.objects.link(o)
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
    o = bpy.data.objects.new(name, cu); scene().collection.objects.link(o)
    o.data.materials.append(mat)
    if parent:
        set_parent(o, parent)
    return o


def key(o, frame, **props):
    for k, v in props.items():
        setattr(o, k, v)
        o.keyframe_insert(k, frame=frame)


# ---------------------------------------------------------------- karakter
_SHARED = {}


def shared():
    if not _SHARED:
        _SHARED.update(
            white=mat_principled("goz_beyaz", "#FBF8F2", rough=0.08, coat=1.0),
            pupil=mat_principled("goz_bebek", "#0B0604", rough=0.05, coat=1.0),
            spec=mat_principled("goz_isik", "#FFFFFF", emit="#FFFFFF", emit_str=6.0),
            mouth=mat_principled("agiz", "#2A0F08", rough=0.5),
            mouth_in=mat_principled("agiz_ic", "#5A1A14", rough=0.4),
            lash=mat_principled("kirpik", "#140804", rough=0.5),
        )
    return _SHARED


def make_bug(name, loc, rot_z, s, shell, iris, head_r, eye_r, lashes=False,
             scarf=False, bib=False, curl=False, leg_dark="#3E1F12"):
    """Hamamböceği karakteri. root = gövde merkezinde (yuvarlanma için)."""
    M = shared()
    loc = Vector(loc)
    rest_z = 0.45 * s
    root = empty(name, loc + Vector((0, 0, rest_z)))
    m_shell = mat_principled(name + "_kabuk", shell, rough=0.28, coat=0.7, sss=0.25)
    m_dark = mat_principled(name + "_kabuk2", leg_dark, rough=0.3, coat=0.7, sss=0.2)
    m_iris = mat_principled(name + "_iris", iris, rough=0.05, coat=1.0)

    body = empty(name + "_govde", loc + Vector((0, 0, rest_z)), root)
    for i in range(4):
        y = 0.35 + i * 0.28
        r = 1.0 - i * 0.16
        sphere(f"{name}_karin{i}", loc + Vector((0, y, 0.38 - i * 0.03)) * s,
               (0.46 * r * s, 0.26 * s, 0.30 * r * s), m_shell if i % 2 == 0 else m_dark, body)
    sphere(name + "_gogus", loc + Vector((0, 0.0, 0.46)) * s, (0.40 * s, 0.34 * s, 0.34 * s), m_shell, body)

    hips, legvec = {}, {}
    for side in (-1, 1):
        for j, y in enumerate((-0.12, 0.12, 0.38)):
            hip = Vector((side * 0.30, y, 0.42))
            knee = Vector((side * (0.66 + 0.05 * j), y + (j - 1) * 0.22, 0.62))
            ankle = Vector((side * (0.82 + 0.08 * j), y + (j - 1) * 0.38, 0.12))
            foot = Vector((side * (0.92 + 0.08 * j), y + (j - 1) * 0.42, 0.02))
            P = [loc + p * s for p in (hip, knee, ankle, foot)]
            h = empty(f"{name}_kalca{side}{j}", P[0], body)
            tube(f"{name}_ust{side}{j}", [P[0], (P[0] + P[1]) / 2 + Vector((0, 0, 0.04 * s)), P[1]], 0.075 * s, m_dark, h, taper_end=0.75)
            tube(f"{name}_alt{side}{j}", [P[1], P[2], P[3]], 0.055 * s, m_dark, h, taper_end=0.5)
            sphere(f"{name}_diz{side}{j}", P[1], (0.085 * s,) * 3, m_dark, h, seg=16)
            sphere(f"{name}_ayak{side}{j}", P[3], (0.05 * s, 0.07 * s, 0.035 * s), m_dark, h, seg=12)
            # dikenler
            for k in range(2):
                b = P[1].lerp(P[2], 0.35 + 0.3 * k)
                tube(f"{name}_diken{side}{j}{k}", [b, b + Vector((side * 0.06 * s, 0, 0.07 * s))], 0.012 * s, m_dark, h, taper_end=0.1)
            hips[(side, j)] = h
            legvec[(side, j)] = (foot - hip)

    hc = loc + Vector((0, -0.38, 0.78)) * s
    head = empty(name + "_kafa", hc, body)
    hr = head_r * s
    sphere(name + "_kafa_m", hc, (hr * 1.02, hr * 0.95, hr), m_shell, head)
    # yanaklar
    m_cheek = mat_principled(name + "_yanak", "#E0786A", rough=0.5, sss=0.3)
    for side in (-1, 1):
        c = sphere(f"{name}_yanak{side}", hc + Vector((side * hr * 0.6, -hr * 0.72, -hr * 0.28)), (hr * 0.13, hr * 0.05, hr * 0.08), m_cheek, head, seg=16)

    lids, eyes = [], []
    er = eye_r * s
    for side in (-1, 1):
        ec = hc + Vector((side * hr * 0.42, -hr * 0.78, hr * 0.18))
        eg = empty(f"{name}_goz_grup{side}", ec, head)
        sphere(f"{name}_goz{side}", ec, (er,) * 3, M["white"], eg)
        fwd = Vector((0, -1, 0))
        sphere(f"{name}_iris{side}", ec + fwd * er * 0.86, (er * 0.66, er * 0.3, er * 0.66), m_iris, eg)
        sphere(f"{name}_bebek{side}", ec + fwd * er * 0.98, (er * 0.36, er * 0.2, er * 0.36), M["pupil"], eg)
        sphere(f"{name}_isik{side}", ec + Vector((side * -0.25 * er, -er * 1.08, er * 0.3)), (er * 0.13,) * 3, M["spec"], eg, seg=12)
        lid = hemisphere(f"{name}_kapak{side}", ec, er * 1.2, m_shell)
        set_parent(lid, head)
        lids.append(lid); eyes.append(eg)
        if lashes:
            for k in range(3):
                a = math.radians(25 + k * 22)
                base = ec + Vector((side * math.sin(a) * er * 1.1, -er * 0.35, math.cos(a) * er * 1.12))
                tip = base + Vector((side * 0.10 * er * (k + 1), -0.15 * er, 0.32 * er))
                tube(f"{name}_kirpik{side}{k}", [base, (base + tip) / 2 + Vector((0, -0.05 * er, 0.05 * er)), tip],
                     0.022 * s, M["lash"], lid, taper_end=0.2)

    # ağız ifadeleri (hide_render ile değiştirilir)
    mc = hc + Vector((0, -hr * 0.93, -hr * 0.38))
    w = 0.16 * hr
    mouths = {}
    mouths["smile"] = tube(name + "_agiz_gul", [mc + Vector((-w, 0.02 * hr, 0.08 * hr)), mc, mc + Vector((w, 0.02 * hr, 0.08 * hr))],
                           0.03 * s, M["mouth"], head, taper_end=1.0)
    mouths["frown"] = tube(name + "_agiz_uzgun", [mc + Vector((-w, 0.02 * hr, -0.04 * hr)), mc + Vector((0, 0, 0.05 * hr)), mc + Vector((w, 0.02 * hr, -0.04 * hr))],
                           0.03 * s, M["mouth"], head, taper_end=1.0)
    mouths["o"] = sphere(name + "_agiz_o", mc + Vector((0, 0.0, -0.02 * hr)), (0.09 * hr, 0.04 * hr, 0.12 * hr), M["mouth_in"], head, seg=16)
    mouths["grin"] = sphere(name + "_agiz_sirit", mc + Vector((0, 0.0, 0.02 * hr)), (0.26 * hr, 0.05 * hr, 0.11 * hr), M["mouth_in"], head, seg=16)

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
        tube(f"{name}_anten{side}", [base + p * s for p in rel], 0.026 * s, m_dark, ant, taper_end=0.5)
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
    ch = dict(root=root, body=body, head=head, lids=lids, eyes=eyes, ant=antennae, hips=hips, legvec=legvec,
              mouths=mouths, rest_z=rest_z, s=s, rot_z=rot_z, loc=loc)
    return ch


# ---------------------------------------------------------------- animasyon yardımcıları
LID_OPEN, LID_WIDE, LID_HALF, LID_CLOSED = math.radians(-38), math.radians(-75), math.radians(10), math.radians(92)


def pos(ch, f, x, y, z=0.0, rx=0.0, ry=0.0, rz=None):
    """Kökü yerleştir (z: yerden yükseklik)."""
    key(ch["root"], f, location=Vector((x, y, ch["rest_z"] + z)),
        rotation_euler=Vector((rx, ry, ch["rot_z"] if rz is None else rz)))


def lids(ch, f, a, side=None):
    for i, lid in enumerate(ch["lids"]):
        if side is None or (side == -1 and i == 0) or (side == 1 and i == 1):
            key(lid, f, rotation_euler=Vector((a, 0, 0)))


def blink(ch, f0, base=LID_OPEN):
    lids(ch, f0 - 1, base); lids(ch, f0 + 2, LID_CLOSED); lids(ch, f0 + 3, LID_CLOSED); lids(ch, f0 + 6, base)


def mouth(ch, f, kind):
    for k, o in ch["mouths"].items():
        o.hide_render = (k != kind)
        o.keyframe_insert("hide_render", frame=f)
        o.hide_viewport = o.hide_render


def head(ch, f, rx=0.0, ry=0.0, rz=0.0):
    key(ch["head"], f, rotation_euler=Vector((math.radians(rx), math.radians(ry), math.radians(rz))))


def body_scale(ch, f, sx=1.0, sy=1.0, sz=1.0):
    key(ch["body"], f, scale=Vector((sx, sy, sz)))


def ant(ch, f, rx=0.0, ry=0.0):
    for i, a in enumerate(ch["ant"]):
        side = -1 if i == 0 else 1
        key(a, f, rotation_euler=Vector((math.radians(rx), math.radians(ry * side), 0)))


def leg(ch, side, j, f, rx=0.0, ry=0.0, rz=0.0):
    key(ch["hips"][(side, j)], f, rotation_euler=Vector((math.radians(rx), math.radians(ry), math.radians(rz))))


def idle(ch, f0, f1, amp=1.0, ph=0.0, breath=True, heads=False, ants=True, step=3):
    for f in range(f0, f1 + 1, step):
        t = f / 24
        if breath:
            body_scale(ch, f, 1, 1, 1 + 0.025 * amp * math.sin(t * 2 * math.pi * 0.7 + ph))
        if heads:
            head(ch, f, 4 * math.sin(t * 2.1 + ph), 0, 6 * amp * math.sin(t * 1.3 + ph))
        if ants:
            for i, a in enumerate(ch["ant"]):
                key(a, f, rotation_euler=Vector((math.radians(8 * math.sin(t * 3.0 + i + ph)),
                                                 math.radians(6 * amp * math.sin(t * 2.4 + i * 1.7 + ph)), 0)))


def walk_legs(ch, f0, f1, speed=1.0, amp=18):
    for f in range(f0, f1 + 1, 2):
        t = (f - f0) / 24 * speed * 2 * math.pi * 2.5
        for side in (-1, 1):
            for j in range(3):
                phase = 0 if (j % 2 == 0) == (side == 1) else math.pi
                leg(ch, side, j, f, rx=amp * math.sin(t + phase), ry=0.4 * amp * max(0, math.cos(t + phase)) * side)


def ease(o, mode="BEZIER"):
    ad = o.animation_data
    if ad and ad.action:
        for fc in getattr(ad.action, "fcurves", []):
            for kp in fc.keyframe_points:
                kp.interpolation = mode


def reach(ch, side, j, f, target):
    """Bacağın ucunu karakter uzayındaki bir noktaya (kalçaya göre değil, gövde merkezine göre) yönelt."""
    s = ch["s"]
    hip = Vector((side * 0.30, (-0.12, 0.12, 0.38)[j], 0.42)) * s
    v = ch["legvec"][(side, j)] * s
    t = (Vector(target) - hip)
    q = v.rotation_difference(t)
    key(ch["hips"][(side, j)], f, rotation_euler=q.to_euler())
