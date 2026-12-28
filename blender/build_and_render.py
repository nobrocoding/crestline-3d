"""
Crestline 3D — Headless Blender 5.1 Asset Exporter & Third-Person Storyboard Renderer
Generates:
  - crestline_hero.glb (coral-carbon full-suspension bike + articulated cyclist)
  - crestline_scenes.blend (saved 3D source file)
  - 5 real 16:9 3D renders with volumetric clouds, lighting, PBR shading & Dutch-tilt chase cams:
      1. blender_hero_bike_turntable.png
      2. blender_3p_open_plains.png
      3. blender_3p_sand_dunes.png
      4. blender_3p_autumn_canyon.png
      5. blender_3p_infinite_loop.png
"""
import os
import math
import random
import bpy
from mathutils import Vector

OUT_DIR = r"C:\Users\USER\.gemini\antigravity\brain\e02075c3-fcc2-446d-a5e1-8cce8759681c"
ASSET_DIR = r"C:\Users\USER\.gemini\antigravity\scratch\crestline-3d\blender"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(ASSET_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def configure_render(width=1280, height=720):
    scene = bpy.context.scene
    avail = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    if 'BLENDER_EEVEE_NEXT' in avail:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
    elif 'BLENDER_EEVEE' in avail:
        scene.render.engine = 'BLENDER_EEVEE'
    else:
        scene.render.engine = 'CYCLES'
        scene.cycles.samples = 32
    print("USING RENDER ENGINE:", scene.render.engine)

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
    scene.view_settings.exposure = 0.15


def make_mat(name, color, roughness=0.5, metallic=0.0, emission=None, em_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_strength
    if alpha < 1.0 and hasattr(mat, "blend_method"):
        mat.blend_method = 'BLEND'
    return mat


def set_world_gradient(top_col, mid_col, bot_col, strength=1.0):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("CrestlineWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (*bot_col, 1.0)
    e1 = cr.elements.new(0.24)
    e1.color = (*mid_col, 1.0)
    cr.elements[1].position = 0.65
    cr.elements[1].color = (*top_col, 1.0)

    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength
    out = nt.nodes.new("ShaderNodeOutputWorld")

    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_sun(rot_euler, color=(1.0, 0.94, 0.84), energy=4.2):
    light_data = bpy.data.lights.new(name="Sun", type='SUN')
    light_data.color = color
    light_data.energy = energy
    light_data.angle = math.radians(2.2)
    obj = bpy.data.objects.new(name="Sun", object_data=light_data)
    bpy.context.collection.objects.link(obj)
    obj.rotation_euler = rot_euler
    return obj


def add_cylinder_between(parent, p1, p2, radius, mat, name="Tube", segs=12):
    v1 = Vector(p1)
    v2 = Vector(p2)
    dv = v2 - v1
    length = dv.length
    mid = (v1 + v2) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=radius, depth=length, location=mid)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(dv.normalized())
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def build_cyclist(name_prefix, jersey_col, frame_col, helmet_col, location=(0, 0, 0), rot=(0, 0, 0), flow_glow=False, tuck=0.45):
    """Builds a 3D coral-carbon full-suspension trail bike + articulated rider facing +Y (Z-up in Blender)."""
    root = bpy.data.objects.new(name_prefix, None)
    bpy.context.collection.objects.link(root)
    root.location = location
    root.rotation_euler = rot

    m_frame = make_mat(f"{name_prefix}_Frame", frame_col, roughness=0.32, metallic=0.45)
    m_carbon = make_mat(f"{name_prefix}_Carbon", (0.09, 0.10, 0.12), roughness=0.40, metallic=0.38)
    m_tire = make_mat(f"{name_prefix}_Tire", (0.06, 0.07, 0.08), roughness=0.90)
    m_metal = make_mat(f"{name_prefix}_Metal", (0.76, 0.80, 0.84), roughness=0.22, metallic=0.90)
    m_led = make_mat(f"{name_prefix}_LED", (1.0, 0.08, 0.08), roughness=0.2, emission=(1.0, 0.08, 0.06), em_strength=16.0)
    m_glow = make_mat(f"{name_prefix}_Glow", (1.0, 0.82, 0.15), emission=(1.0, 0.78, 0.18), em_strength=12.0)
    m_jersey = make_mat(f"{name_prefix}_Jersey", jersey_col, roughness=0.72)
    m_shorts = make_mat(f"{name_prefix}_Shorts", (0.09, 0.11, 0.14), roughness=0.84)
    m_pack = make_mat(f"{name_prefix}_Pack", (0.14, 0.16, 0.19), roughness=0.68)
    m_helmet = make_mat(f"{name_prefix}_Helmet", helmet_col, roughness=0.26, metallic=0.18)
    m_goggle = make_mat(f"{name_prefix}_Goggle", (0.92, 0.56, 0.08), roughness=0.10, metallic=0.82)
    m_skin = make_mat(f"{name_prefix}_Skin", (0.86, 0.64, 0.50), roughness=0.65)

    r = 0.37
    # Forward is +Y, Up is +Z, Right is +X
    rear = (0, -0.58, r)
    front = (0, 0.60, r)
    bb = (0, -0.04, 0.35)
    seat = (0, -0.22, 0.88)
    head = (0, 0.38, 0.92)
    saddle = (0, -0.25, 1.07)

    for wy, wname in [(rear[1], "RearWheel"), (front[1], "FrontWheel")]:
        bpy.ops.mesh.primitive_torus_add(
            major_radius=r, minor_radius=0.065,
            major_segments=32, minor_segments=14,
            location=(0, wy, r), rotation=(0, math.pi / 2, 0)
        )
        t = bpy.context.active_object
        t.name = f"{name_prefix}_{wname}"
        t.data.materials.append(m_tire)
        t.parent = root

        # Brake disc rotor
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.11, depth=0.015, location=(-0.05, wy, r), rotation=(0, math.pi / 2, 0))
        d = bpy.context.active_object
        d.data.materials.append(m_metal)
        d.parent = root

        # Spokes
        for k in range(5):
            a = k * math.pi / 5
            sp = add_cylinder_between(
                root, (0, wy - math.cos(a) * (r - 0.05), r - math.sin(a) * (r - 0.05)),
                (0, wy + math.cos(a) * (r - 0.05), r + math.sin(a) * (r - 0.05)),
                0.008, m_metal, f"{name_prefix}_Spoke_{k}", 6
            )

        if flow_glow:
            bpy.ops.mesh.primitive_torus_add(
                major_radius=r + 0.065, minor_radius=0.025,
                major_segments=32, minor_segments=10,
                location=(0, wy, r), rotation=(0, math.pi / 2, 0)
            )
            g = bpy.context.active_object
            g.data.materials.append(m_glow)
            g.parent = root

    # Full-suspension frame
    add_cylinder_between(root, bb, seat, 0.032, m_frame, "SeatTube")
    add_cylinder_between(root, bb, head, 0.038, m_frame, "DownTube")
    add_cylinder_between(root, seat, head, 0.030, m_frame, "TopTube")
    add_cylinder_between(root, bb, (-0.07, rear[1], rear[2]), 0.020, m_frame, "ChainstayL")
    add_cylinder_between(root, bb, (0.07, rear[1], rear[2]), 0.020, m_frame, "ChainstayR")
    add_cylinder_between(root, (0, -0.20, 0.78), (-0.07, rear[1], rear[2]), 0.018, m_carbon, "SeatstayL")
    add_cylinder_between(root, (0, -0.20, 0.78), (0.07, rear[1], rear[2]), 0.018, m_carbon, "SeatstayR")
    add_cylinder_between(root, (0, -0.10, 0.56), (0, 0.14, 0.72), 0.028, m_carbon, "Shock")
    add_cylinder_between(root, (-0.075, 0.38, 0.90), (-0.075, 0.60, r), 0.024, m_carbon, "ForkL")
    add_cylinder_between(root, (0.075, 0.38, 0.90), (0.075, 0.60, r), 0.024, m_carbon, "ForkR")
    add_cylinder_between(root, head, (0, 0.43, 1.06), 0.028, m_carbon, "Stem")
    add_cylinder_between(root, (-0.42, 0.43, 1.08), (0.42, 0.43, 1.08), 0.021, m_carbon, "Handlebar")
    add_cylinder_between(root, seat, saddle, 0.020, m_carbon, "Seatpost")

    bpy.ops.mesh.primitive_cube_add(size=1, location=saddle)
    sad = bpy.context.active_object
    sad.scale = (0.09, 0.15, 0.03)
    sad.data.materials.append(m_carbon)
    sad.parent = root

    # Seatpost LED tail-light
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.29, 0.96))
    led = bpy.context.active_object
    led.scale = (0.03, 0.02, 0.05)
    led.data.materials.append(m_led)
    led.parent = root

    # Rider (hip + torso + pack + LED + helmet + goggles + arms + legs)
    hip = Vector((0, -0.24, 1.12))
    shoulder = Vector((0, -0.24 + math.sin(tuck) * 0.56, 1.12 + math.cos(tuck) * 0.56))
    add_cylinder_between(root, hip, shoulder, 0.16, m_jersey, "Torso", 14)

    # Hydration pack on back
    pack_pos = (hip + shoulder) * 0.5 + Vector((0, -0.17, 0.04))
    bpy.ops.mesh.primitive_cube_add(size=1, location=pack_pos, rotation=(tuck, 0, 0))
    pk = bpy.context.active_object
    pk.scale = (0.14, 0.08, 0.22)
    pk.data.materials.append(m_pack)
    pk.parent = root

    bpy.ops.mesh.primitive_cube_add(size=1, location=pack_pos + Vector((0, -0.09, -0.06)))
    pled = bpy.context.active_object
    pled.scale = (0.035, 0.015, 0.02)
    pled.data.materials.append(m_led)
    pled.parent = root

    # Head, helmet & amber goggles
    head_pos = shoulder + Vector((0, 0.09, 0.15))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.125, location=head_pos)
    hd = bpy.context.active_object
    hd.data.materials.append(m_skin)
    hd.parent = root

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.148, location=head_pos + Vector((0, -0.01, 0.04)))
    hl = bpy.context.active_object
    hl.scale = (1.0, 1.15, 0.85)
    hl.data.materials.append(m_helmet)
    hl.parent = root

    bpy.ops.mesh.primitive_cube_add(size=1, location=head_pos + Vector((0, 0.12, 0.02)))
    gg = bpy.context.active_object
    gg.scale = (0.11, 0.03, 0.035)
    gg.data.materials.append(m_goggle)
    gg.parent = root

    # Arms reaching to wide trail bars
    add_cylinder_between(root, shoulder + Vector((-0.20, 0, -0.04)), (-0.36, 0.43, 1.08), 0.052, m_jersey, "ArmL")
    add_cylinder_between(root, shoulder + Vector((0.20, 0, -0.04)), (0.36, 0.43, 1.08), 0.052, m_jersey, "ArmR")

    # Legs pedaling
    add_cylinder_between(root, hip + Vector((-0.12, 0, 0)), (-0.13, 0.05, 0.72), 0.072, m_shorts, "ThighL")
    add_cylinder_between(root, (-0.13, 0.05, 0.72), (-0.14, -0.08, 0.30), 0.052, m_skin, "CalfL")
    add_cylinder_between(root, hip + Vector((0.12, 0, 0)), (0.13, -0.02, 0.78), 0.072, m_shorts, "ThighR")
    add_cylinder_between(root, (0.13, -0.02, 0.78), (0.14, 0.04, 0.40), 0.052, m_skin, "CalfR")

    return root


def add_volumetric_cloud_cluster(name, center, scale=1.0, lit_col=(1.0, 0.96, 0.90), shadow_col=(0.62, 0.70, 0.80)):
    """Creates a lush multi-lobe volumetric-shaded 3D cloudbank in Blender."""
    mat = bpy.data.materials.new(name=f"{name}_Mat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*shadow_col, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (*lit_col, 1.0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.98
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.65
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.35

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    if "Emission Color" in bsdf.inputs:
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    g = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(g)
    g.location = center
    rng = random.Random(hash(name) & 0xFFFFFFFF)
    for i in range(7):
        px = (i - 3) * 7.5 * scale + rng.uniform(-3, 3) * scale
        py = rng.uniform(-4, 4) * scale
        pz = rng.uniform(-1.5, 4.5) * scale + (3.0 - abs(i - 3)) * 1.4 * scale
        rad = rng.uniform(5.5, 9.5) * scale
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=rad, location=(px, py, pz))
        p = bpy.context.active_object
        p.scale = (1.35, 1.0, 0.68)
        bpy.ops.object.shade_smooth()
        p.data.materials.append(mat)
        p.parent = g
    return g


def build_terrain_grid(name, fn_z, mat, width=140, length=180, nx=48, ny=60, trail_mat=None, trail_w=5.0):
    mesh = bpy.data.meshes.new(name)
    verts = []
    faces = []
    for j in range(ny):
        y = -20 + (j / (ny - 1)) * length
        for i in range(nx):
            x = -width * 0.5 + (i / (nx - 1)) * width
            z = fn_z(x, y)
            verts.append((x, y, z))
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i
            faces.append((a, a + 1, a + nx + 1, a + nx))
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if trail_mat is not None:
        obj.data.materials.append(trail_mat)
        for poly in mesh.polygons:
            cx = sum(mesh.vertices[v].co.x for v in poly.vertices) / len(poly.vertices)
            cy = sum(mesh.vertices[v].co.y for v in poly.vertices) / len(poly.vertices)
            curve_x = math.sin(cy * 0.035) * 6.0
            if abs(cx - curve_x) < trail_w * 0.5:
                poly.material_index = 1
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()
    return obj


def make_camera(loc, target, lens=28, roll_deg=0.0):
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = lens
    cam_data.clip_end = 1000
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    quat = direction.to_track_quat('-Z', 'Y')
    cam.rotation_mode = 'XYZ'
    cam.rotation_euler = quat.to_euler()
    cam.rotation_euler.y += math.radians(roll_deg)
    bpy.context.scene.camera = cam
    return cam


def render_to(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("RENDERED:", path)


# ---------------------------------------------------------
# 1. HERO BIKE + RIDER MODEL -> GLB EXPORT & STUDIO RENDER
# ---------------------------------------------------------
clear_scene()
configure_render(1280, 720)
set_world_gradient((0.12, 0.16, 0.22), (0.18, 0.22, 0.28), (0.09, 0.11, 0.14), strength=1.2)
hero = build_cyclist("HeroCyclist", (0.94, 0.30, 0.28), (0.86, 0.26, 0.24), (0.96, 0.97, 0.99), tuck=0.5)

# Export real 3D GLB for Crestline web/engine reuse!
glb_path = os.path.join(ASSET_DIR, "crestline_hero.glb")
bpy.ops.export_scene.gltf(filepath=glb_path, export_format='GLB')
print("EXPORTED GLB:", glb_path)

# Studio floor + rim lighting
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
fl = bpy.context.active_object
fl.data.materials.append(make_mat("StudioFloor", (0.14, 0.17, 0.21), roughness=0.55, metallic=0.2))
add_sun((math.radians(48), math.radians(-18), math.radians(38)), (1.0, 0.94, 0.86), energy=4.5)
add_sun((math.radians(65), math.radians(15), math.radians(-145)), (0.55, 0.78, 1.0), energy=2.2)
make_camera((-2.6, -2.9, 1.55), (0.0, 0.1, 0.88), lens=42)
render_to("blender_hero_bike_turntable.png")


# ---------------------------------------------------------
# 2. SCENE 3 — OPEN PLAINS (3RD-PERSON REAR CHASE CAM)
# ---------------------------------------------------------
clear_scene()
configure_render(1280, 720)
set_world_gradient((0.22, 0.52, 0.88), (0.64, 0.82, 0.90), (0.98, 0.92, 0.74), strength=1.25)
add_sun((math.radians(42), math.radians(-15), math.radians(46)), (1.0, 0.94, 0.78), energy=4.8)

m_grass = make_mat("Grass", (0.36, 0.56, 0.18), roughness=0.88)
m_dirt = make_mat("Dirt", (0.68, 0.52, 0.32), roughness=0.85)
def plains_z(x, y):
    cx = math.sin(y * 0.035) * 6.0
    d = abs(x - cx)
    return math.sin(y * 0.04) * 2.2 + (d * 0.08 if d > 3.5 else 0) + math.sin(x * 0.06) * 0.9
build_terrain_grid("Plains", plains_z, m_grass, trail_mat=m_dirt, trail_w=4.4)

# Peloton riders drafting down sunlit singletrack
py0 = plains_z(0, 0)
build_cyclist("Player", (0.94, 0.30, 0.28), (0.86, 0.26, 0.24), (0.96, 0.97, 0.99), (0, 0, py0), (0, 0, -0.06), tuck=0.85)
build_cyclist("Teal", (0.14, 0.65, 0.60), (0.12, 0.52, 0.48), (0.14, 0.65, 0.60), (math.sin(7 * 0.035) * 6.0, 7, plains_z(1.4, 7)), (0, 0, -0.10), tuck=0.8)
build_cyclist("Amber", (0.96, 0.72, 0.16), (0.82, 0.58, 0.12), (0.96, 0.72, 0.16), (math.sin(15 * 0.035) * 6.0 - 1.2, 15, plains_z(1.8, 15)), (0, 0, -0.14), tuck=0.8)
build_cyclist("Navy", (0.20, 0.32, 0.50), (0.16, 0.26, 0.42), (0.18, 0.29, 0.46), (-1.5, 4.2, plains_z(-1.5, 4.2)), (0, 0, -0.04), tuck=0.8)

# Distant wind turbines
m_white = make_mat("TurbineWhite", (0.94, 0.96, 0.98), roughness=0.35)
for tx, ty in [(-24, 58), (22, 74), (-14, 112), (34, 128)]:
    tz = plains_z(tx, ty)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.55, depth=26, location=(tx, ty, tz + 13))
    bpy.context.active_object.data.materials.append(m_white)
    for b in range(3):
        a = b * math.pi * 2 / 3 + 0.4
        add_cylinder_between(None, (tx, ty - 0.8, tz + 26), (tx + math.cos(a) * 10, ty - 0.8, tz + 26 + math.sin(a) * 10), 0.28, m_white, f"Blade{b}", 6)

# Volumetric sunlit cumulus cloudbanks
add_volumetric_cloud_cluster("CloudP1", (-48, 140, 42), scale=1.8)
add_volumetric_cloud_cluster("CloudP2", (36, 155, 50), scale=2.1)
add_volumetric_cloud_cluster("CloudP3", (-6, 165, 62), scale=1.7)

make_camera((-1.1, -5.8, py0 + 2.35), (0.6, 14.0, py0 + 1.4), lens=24, roll_deg=-4.5)
render_to("blender_3p_open_plains.png")


# ---------------------------------------------------------
# 3. SCENE 4 — DESERT SAND DUNES (BIG AIR + FLOW BOOST!)
# ---------------------------------------------------------
clear_scene()
configure_render(1280, 720)
set_world_gradient((0.15, 0.34, 0.72), (0.88, 0.56, 0.34), (0.99, 0.80, 0.52), strength=1.3)
add_sun((math.radians(66), math.radians(-10), math.radians(52)), (1.0, 0.82, 0.52), energy=5.2)

m_sand = make_mat("Sand", (0.92, 0.66, 0.34), roughness=0.88)
def dune_z(x, y):
    return math.sin(y * 0.065) * 9.5 + math.sin(x * 0.045 + y * 0.025) * 5.2 + (abs(x) * 0.04)
build_terrain_grid("Dunes", dune_z, m_sand, width=190, length=210, nx=56, ny=64)

# Hero airborne launching off dune crest with golden Flow Boost rings!
dz = dune_z(0, 6)
build_cyclist("Player", (0.94, 0.30, 0.28), (0.86, 0.26, 0.24), (0.96, 0.97, 0.99), (0, 6, dz + 3.4), (math.radians(-16), math.radians(9), -0.14), flow_glow=True, tuck=0.65)
build_cyclist("Amber", (0.96, 0.72, 0.16), (0.82, 0.58, 0.12), (0.96, 0.72, 0.16), (3.8, 22, dune_z(3.8, 22)), (math.radians(-18), 0, -0.1), tuck=0.8)
build_cyclist("Teal", (0.14, 0.65, 0.60), (0.12, 0.52, 0.48), (0.14, 0.65, 0.60), (-4.4, 34, dune_z(-4.4, 34)), (math.radians(12), 0, 0.1), tuck=0.55)

add_volumetric_cloud_cluster("CloudD1", (-55, 148, 38), scale=2.0, lit_col=(1.0, 0.88, 0.66), shadow_col=(0.66, 0.42, 0.32))
add_volumetric_cloud_cluster("CloudD2", (42, 162, 46), scale=2.2, lit_col=(1.0, 0.82, 0.56), shadow_col=(0.58, 0.38, 0.34))

make_camera((-1.6, 0.2, dz + 2.6), (0.4, 20.0, dz + 2.8), lens=23, roll_deg=-8.5)
render_to("blender_3p_sand_dunes.png")


# ---------------------------------------------------------
# 4. SCENE 5 — AUTUMN CANYON FOREST (ARCHED WOODEN BRIDGE!)
# ---------------------------------------------------------
clear_scene()
configure_render(1280, 720)
set_world_gradient((0.46, 0.38, 0.34), (0.92, 0.66, 0.38), (0.99, 0.86, 0.62), strength=1.25)
add_sun((math.radians(52), math.radians(-18), math.radians(60)), (1.0, 0.84, 0.58), energy=4.8)

m_clay = make_mat("Clay", (0.58, 0.36, 0.22), roughness=0.82)
m_wood = make_mat("Wood", (0.52, 0.33, 0.18), roughness=0.85)
m_water = make_mat("Stream", (0.34, 0.66, 0.78), roughness=0.08, metallic=0.45)
m_cliff = make_mat("CanyonCliff", (0.48, 0.26, 0.16), roughness=0.90)
m_gold = make_mat("BirchGold", (0.94, 0.68, 0.18), roughness=0.78)
m_crimson = make_mat("BirchRed", (0.82, 0.30, 0.14), roughness=0.78)
m_birch = make_mat("BirchTrunk", (0.90, 0.86, 0.80), roughness=0.75)

def canyon_z(x, y):
    ravine = -3.8 * math.exp(-((y - 16) / 14.0) ** 2)
    walls = (max(0, abs(x) - 10) ** 1.35) * 0.65
    return ravine + walls
build_terrain_grid("Canyon", canyon_z, m_clay, width=130, length=160, nx=48, ny=54)

# Sparkling canyon stream beneath bridge
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 16, -2.9))
st = bpy.context.active_object
st.scale = (52, 16, 1)
st.data.materials.append(m_water)

# Arched rustic wooden plank bridge
for k in range(28):
    u = k / 27.0
    by = -1.0 + u * 34.0
    bz = 0.2 + math.sin(u * math.pi) * 4.4
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, by, bz))
    pl = bpy.context.active_object
    pl.scale = (2.6, 0.56, 0.16)
    pl.data.materials.append(m_wood)
    if k % 3 == 0:
        for sx in (-2.5, 2.5):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, by, bz + 0.65))
            rp = bpy.context.active_object
            rp.scale = (0.14, 0.14, 0.72)
            rp.data.materials.append(m_wood)

# Player speeding across high wooden bridge + teal rival below in ravine!
pz_br = 0.2 + math.sin(0.32 * math.pi) * 4.4
build_cyclist("Player", (0.94, 0.30, 0.28), (0.86, 0.26, 0.24), (0.96, 0.97, 0.99), (0, 9.8, pz_br + 0.15), (math.radians(8), 0, 0), tuck=0.8)
build_cyclist("Teal", (0.14, 0.65, 0.60), (0.12, 0.52, 0.48), (0.14, 0.65, 0.60), (5.5, 16, canyon_z(5.5, 16)), (0, 0, -0.15), tuck=0.65)

# Golden & crimson autumn birches flanking canyon
rng = random.Random(42)
for i in range(24):
    side = -1 if i % 2 == 0 else 1
    tx = side * rng.uniform(7.5, 26)
    ty = rng.uniform(-6, 78)
    tz = canyon_z(tx, ty)
    sc = rng.uniform(0.9, 1.5)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.22 * sc, depth=9 * sc, location=(tx, ty, tz + 4.5 * sc))
    bpy.context.active_object.data.materials.append(m_birch)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=3.0 * sc, location=(tx, ty, tz + 8.5 * sc))
    cr = bpy.context.active_object
    cr.scale = (1.1, 1.0, 1.35)
    cr.data.materials.append(m_gold if rng.random() > 0.42 else m_crimson)

add_volumetric_cloud_cluster("CloudA1", (-28, 128, 42), scale=1.9, lit_col=(1.0, 0.88, 0.68), shadow_col=(0.64, 0.46, 0.36))
add_volumetric_cloud_cluster("CloudA2", (36, 142, 48), scale=1.8, lit_col=(1.0, 0.84, 0.62), shadow_col=(0.56, 0.40, 0.34))

make_camera((-1.4, 2.2, pz_br + 2.55), (0.8, 22.0, pz_br + 1.0), lens=24, roll_deg=-4.0)
render_to("blender_3p_autumn_canyon.png")


# ---------------------------------------------------------
# 5. SCENE 6 — INFINITE LOOP ("LAP 2" FROST CLIMB BACK TO SNOW)
# ---------------------------------------------------------
clear_scene()
configure_render(1280, 720)
set_world_gradient((0.20, 0.38, 0.62), (0.58, 0.72, 0.86), (0.88, 0.92, 0.96), strength=1.2)
add_sun((math.radians(58), math.radians(-16), math.radians(40)), (1.0, 0.95, 0.88), energy=4.2)

m_snow = make_mat("FrostSnow", (0.90, 0.95, 0.99), roughness=0.72)
m_frost_clay = make_mat("FrostClay", (0.62, 0.56, 0.54), roughness=0.76)
m_cyan = make_mat("CyanArch", (0.34, 0.92, 0.96), emission=(0.30, 0.94, 0.98), em_strength=11.0)

def loop_z(x, y):
    climb = max(0, y + 6) * 0.24
    return climb + abs(x) * (0.14 if x < -4 else 0.06) + math.sin(x * 0.06) * 1.4
build_terrain_grid("LoopSnow", loop_z, m_snow, trail_mat=m_frost_clay, trail_w=5.0)

# Glowing cyan LAP 2 checkpoint arch
arch_y = 18.0
arch_z = loop_z(0, arch_y)
bpy.ops.mesh.primitive_torus_add(
    major_radius=5.2, minor_radius=0.30,
    major_segments=40, minor_segments=12,
    location=(0, arch_y, arch_z + 0.1), rotation=(math.pi / 2, 0, 0)
)
arch = bpy.context.active_object
arch.data.materials.append(m_cyan)

bpy.ops.object.text_add(location=(0, arch_y, arch_z + 5.8), rotation=(math.pi / 2, 0, 0))
txt = bpy.context.active_object
txt.data.body = "LAP 2"
txt.data.align_x = 'CENTER'
txt.data.extrude = 0.08
txt.data.size = 1.6
txt.data.materials.append(m_cyan)

# Hero standing uphill climbing back into snowy cliffs!
lz = loop_z(0, 4)
build_cyclist("Player", (0.94, 0.30, 0.28), (0.86, 0.26, 0.24), (0.96, 0.97, 0.99), (0, 4, lz + 0.05), (math.radians(14), 0, 0), tuck=0.45)

add_volumetric_cloud_cluster("CloudL1", (-36, 128, 56), scale=2.1, lit_col=(0.98, 0.98, 1.0), shadow_col=(0.50, 0.60, 0.74))
add_volumetric_cloud_cluster("CloudL2", (38, 138, 60), scale=2.0, lit_col=(0.94, 0.97, 1.0), shadow_col=(0.44, 0.56, 0.72))

make_camera((1.4, -1.8, lz + 2.2), (0.0, 20.0, lz + 5.4), lens=24, roll_deg=4.5)
render_to("blender_3p_infinite_loop.png")

# Save full .blend file so user can open & customize everything in Blender 5.1!
blend_path = os.path.join(ASSET_DIR, "crestline_scenes.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print("SAVED BLEND:", blend_path)
print("ALL BLENDER RENDERS COMPLETE!")
