# T-shirt par simulation de tissu (Blender / bpy) : patron devant + dos cousus autour d'un mannequin invisible.
# Sortie : tee.glb (positions, normales, UV = coordonnées du patron ; devant u<0.5, dos u>0.5)
import bpy, bmesh, math, sys, numpy as np
from mathutils import Vector
from scipy.spatial import Delaunay
from matplotlib.path import Path

OUT = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- mannequin (collision) ----------
def add(obj_op, **kw):
    obj_op(**kw); return bpy.context.active_object
parts = []
t = add(bpy.ops.mesh.primitive_uv_sphere_add, radius=1, location=(0, 0, 1.18), segments=48, ring_count=32); t.scale = (.175, .115, .36); parts.append(t)
h = add(bpy.ops.mesh.primitive_cylinder_add, radius=1, depth=.5, location=(0, 0, .95), vertices=48); h.scale = (.168, .11, 1); parts.append(h)
c = add(bpy.ops.mesh.primitive_uv_sphere_add, radius=1, location=(0, .0, 1.33), segments=48, ring_count=32); c.scale = (.18, .125, .2); parts.append(c)   # poitrine
sh = add(bpy.ops.mesh.primitive_cylinder_add, radius=.075, depth=.38, location=(0, 0, 1.44), rotation=(0, math.pi / 2, 0), vertices=32); sh.scale = (1, 1.25, 1); parts.append(sh)
nk = add(bpy.ops.mesh.primitive_cylinder_add, radius=.058, depth=.25, location=(0, .01, 1.58), vertices=32); parts.append(nk)
for s in (1, -1):
    a = math.radians(24)
    L = .34; cx = s * (.19 + math.cos(a) * L / 2); cz = 1.45 - math.sin(a) * L / 2
    arm = add(bpy.ops.mesh.primitive_cylinder_add, radius=.05, depth=L, location=(cx, 0, cz), rotation=(0, s * (math.pi / 2 + a), 0), vertices=32); parts.append(arm)
    j = add(bpy.ops.mesh.primitive_uv_sphere_add, radius=.072, location=(s * .19, 0, 1.45)); parts.append(j)
bpy.ops.object.select_all(action='DESELECT')
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = bpy.context.active_object; body.name = 'body'
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
rm = body.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = .012
bpy.ops.object.modifier_apply(modifier='r')
sm = body.modifiers.new('s', 'SMOOTH'); sm.iterations = 10; sm.factor = .8
bpy.ops.object.modifier_apply(modifier='s')
col = body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .006; body.collision.cloth_friction = 5

# ---------- patron ----------
Z0 = .80   # hauteur de l'ourlet
def bez(p0, p1, p2, n):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in np.linspace(0, 1, n)]
def segment(a, b, step=.0115):
    n = max(2, int(math.dist(a, b) / step) + 1); return [(a[0] + (b[0] - a[0]) * k / (n - 1), a[1] + (b[1] - a[1]) * k / (n - 1)) for k in range(n)]
N, S, T, B, A, W, H = (.088, .745), (.235, .705), (.49, .59), (.40, .40), (.262, .47), (.272, .30), (.278, 0.)
def outline(neck_depth):
    # contour d'une moitié droite, du milieu de l'encolure au milieu de l'ourlet ; chaque segment est étiqueté (cousu ou non)
    segs = []
    segs.append(('neck', bez((0, neck_depth), (.07, neck_depth), N, 9)))
    segs.append(('sew', segment(N, S)))
    segs.append(('sew', segment(S, T)))
    segs.append(('cuff', segment(T, B)))
    segs.append(('sew', segment(B, A)))
    segs.append(('sew', bez(A, (.262, .40), W, 8)))
    segs.append(('sew', segment(W, H)))
    segs.append(('hem', segment(H, (0, 0))))
    return segs
def full_outline(neck_depth):
    right = []
    for tag, pts in outline(neck_depth):
        for k, p in enumerate(pts):
            if right and k == 0: continue
            right.append((p, tag))
    left = [((-p[0], p[1]), tag) for p, tag in reversed(right[1:-1])]
    return right + left   # boucle fermée : milieu encolure -> droite -> milieu ourlet -> gauche
def panel(neck_depth, ydepth, uoff, verts, faces, uvs, bidx):
    ol = full_outline(neck_depth)
    bpts = np.array([p for p, _ in ol])
    path = Path(np.vstack([bpts, bpts[:1]]))
    # points intérieurs en quinconce
    st = .013; pts = []
    for j, y in enumerate(np.arange(-.01, .76, st * .866)):
        for x in np.arange(-.5 + (st / 2 if j % 2 else 0), .5, st):
            pts.append((x, y))
    pts = np.array(pts)
    inside = path.contains_points(pts, radius=-.009)
    # éloigner des bords
    from scipy.spatial import cKDTree
    d, _ = cKDTree(bpts).query(pts)
    pts = pts[inside & (d > st * .55)]
    P = np.vstack([bpts, pts])
    tri = Delaunay(P).simplices
    cen = P[tri].mean(1)
    tri = tri[path.contains_points(cen)]
    base = len(verts)
    for x, y in P:
        verts.append((x, ydepth, Z0 + y)); uvs.append((uoff + (x + .5) * .5, y / .76 * .98 + .01))
    for a, b, c in tri: faces.append((base + a, base + b, base + c))
    return {i: (ol[i][0], ol[i][1], base + i) for i in range(len(ol))}
verts, faces, uvs = [], [], []
front = panel(.655, -.165, 0., verts, faces, uvs, None)
back = panel(.725, .165, .5, verts, faces, uvs, None)
# coutures : même position (x, y) sur les deux pièces
bk = {(round(p[0], 4), round(p[1], 4)): idx for p, tag, idx in back.values() if tag == 'sew'}
sew = []
for p, tag, idx in front.values():
    if tag != 'sew': continue
    key = (round(p[0], 4), round(p[1], 4))
    if key in bk: sew.append((idx, bk[key]))
print('verts', len(verts), 'faces', len(faces), 'coutures', len(sew))
me = bpy.data.meshes.new('tee'); me.from_pydata(verts, [tuple(e) for e in sew], faces); me.update()
uvl = me.uv_layers.new(name='UVMap')
for poly in me.polygons:
    for li in poly.loop_indices:
        uvl.data[li].uv = uvs[me.loops[li].vertex_index]
tee = bpy.data.objects.new('tee', me); scene.collection.objects.link(tee)
# repère de couture pour retrouver les bords plus tard
cl = tee.modifiers.new('cloth', 'CLOTH'); cs = cl.settings
cs.quality = 14; cs.mass = .15; cs.air_damping = 1.5
cs.tension_stiffness = 12; cs.compression_stiffness = 12; cs.shear_stiffness = 6; cs.bending_stiffness = .25
cs.use_sewing_springs = True; cs.sewing_force_max = 8
cs.shrink_min = 0
cs.gravity = (0, 0, -9.81)
cl.collision_settings.distance_min = .006; cl.collision_settings.use_self_collision = False; cl.collision_settings.self_distance_min = .004
cl.collision_settings.collision_quality = 4
cl.point_cache.frame_start = 1; cl.point_cache.frame_end = int(sys.argv[-2])
scene.frame_start = 1; scene.frame_end = int(sys.argv[-2])
# pendant les premières images, pas de gravité (le temps de coudre)
cs.effector_weights.gravity = 0.0
cs.effector_weights.keyframe_insert('gravity', frame=1)
cs.effector_weights.gravity = 0.0
cs.effector_weights.keyframe_insert('gravity', frame=int(sys.argv[-2]) // 2)
cs.effector_weights.gravity = 1.0
cs.effector_weights.keyframe_insert('gravity', frame=int(sys.argv[-2]) // 2 + 15)
for f in range(1, int(sys.argv[-2]) + 1):
    scene.frame_set(f)
    if f % 10 == 0: print('frame', f, flush=True)
dg = bpy.context.evaluated_depsgraph_get()
ev = tee.evaluated_get(dg)
m2 = bpy.data.meshes.new_from_object(ev)
res = bpy.data.objects.new('shirt', m2); scene.collection.objects.link(res)
# supprimer les arêtes de couture (sans face)
for i, j in sew:
    mid = (m2.vertices[i].co + m2.vertices[j].co) / 2; m2.vertices[i].co = mid; m2.vertices[j].co = mid
bm = bmesh.new(); bm.from_mesh(m2)
loose = [e for e in bm.edges if not e.link_faces]
bmesh.ops.delete(bm, geom=loose, context='EDGES')
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004)
for _ in range(4):
    inner = [v for v in bm.verts if not v.is_boundary]
    bmesh.ops.smooth_vert(bm, verts=inner, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.to_mesh(m2); bm.free()
np.save(OUT + '.npy', np.array([v.co[:] for v in m2.vertices]))
bpy.data.objects.remove(tee)
for o in list(scene.objects):
    o.select_set(o.name == 'shirt')
bpy.context.view_layer.objects.active = res
for p in res.data.polygons: p.use_smooth = True
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_normals=True, export_texcoords=True, export_materials='NONE', export_apply=True)
# mannequin pour aperçu
for o in list(scene.objects): o.select_set(o.name == 'body')
bpy.ops.export_scene.gltf(filepath=OUT.replace('.glb', '-body.glb'), use_selection=True, export_format='GLB', export_materials='NONE')
print('ok')
