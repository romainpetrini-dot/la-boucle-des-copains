# Volume fermé du t-shirt : maillage de la silhouette (contour exact + points intérieurs), profondeur arrondie
# (section elliptique : torse ovale, manches en tube), devant et dos cousus sur tout le contour, ourlet ouvert.
# Sortie : tee-mesh.txt (base64) + tee-mesh-meta.json ; s'appuie sur sil.png produit par prep.py
import numpy as np, json, base64, struct
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import Delaunay
from skimage import measure

sil = np.asarray(Image.open('../pack4/sil.png')) > 127
h, w = sil.shape
# ourlet et bas des manches ouverts : on prolonge la silhouette au-delà de ces bords pour que la profondeur
# ne retombe pas à zéro (le volume reste ouvert à ces endroits, on voit l'intérieur sombre)
P0 = 220
ext = np.pad(sil, P0)
cols = np.where(sil[h - 25:].any(0))[0]
for x in cols:
    ys = np.where(sil[:, x])[0]; ext[P0 + ys.max():, P0 + x] = True
c0 = measure.find_contours(np.pad(ndi.gaussian_filter(sil.astype(float), .8), 1), .5)
c0 = max(c0, key=len)[:, ::-1] - 1
tg = np.gradient(c0, axis=0); nr = np.c_[tg[:, 1], -tg[:, 0]]; nr /= np.linalg.norm(nr, axis=1)[:, None] + 1e-9
# orientation de la normale vers l'extérieur
test = c0 + nr * 3
inside_test = sil[np.clip(test[:, 1].astype(int), 0, h - 1), np.clip(test[:, 0].astype(int), 0, w - 1)]
if inside_test.mean() > .5: nr = -nr
CUFF = {-1: np.array([-.33, .94]), 1: np.array([.33, .94])}
def is_cuff(p, n):
    if not 190 < p[1] < 268: return False
    if p[0] < 120: return n @ CUFF[-1] > .8
    if p[0] > w - 120: return n @ CUFF[1] > .8
    return False
cuffpts = [(p, n) for p, n in zip(c0, nr) if is_cuff(p, n)]
# encolure : tout le bord entre les deux pointes du col est ouvert (on y pose un col côtelé en 3D)
neckpts = [p for p in c0 if 172 < p[0] < 295 and p[1] < 72]
for p in neckpts:
    for t in np.arange(0, 120, .5):
        q = p + np.array([0, -1.]) * t; ext[int(round(q[1])) + P0, int(round(q[0])) + P0] = True
print('points de manche ouverts', len(cuffpts))
for p, n in cuffpts:
    ax = CUFF[-1] if p[0] < w / 2 else CUFF[1]
    for t in np.arange(0, 160, .5):
        q = p + ax * t; ext[int(round(q[1])) + P0, int(round(q[0])) + P0] = True
ext = ndi.binary_closing(ext, iterations=2)
d = ndi.distance_transform_edt(ext)
R = ndi.gaussian_filter(ndi.maximum_filter(d, size=91), 14)
R = np.maximum(R, d + 1e-3)
k = np.interp(R, [40, 90, 200], [.9, .72, .56])
z = k * np.sqrt(np.maximum(0, 2 * R * d - d * d))
z = ndi.gaussian_filter(z, 2.5)[P0:P0 + h, P0:P0 + w]
d = d[P0:P0 + h, P0:P0 + w]
z[~sil] = 0
openmask = ndi.binary_dilation(ext[P0:P0 + h, P0:P0 + w] & ~sil, iterations=3)
zf = lambda x, y: ndi.map_coordinates(z, [[y], [x]], order=1)[0]

# contour de la silhouette
c = measure.find_contours(np.pad(ndi.gaussian_filter(sil.astype(float), .8), 1), .5)
c = max(c, key=len)[:, ::-1] - 1            # (x, y)
# rééchantillonnage régulier (pas 2,5 px)
seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
n = int(seg[-1] / 2.5)
t = np.linspace(0, seg[-1], n, endpoint=False)
B = np.c_[np.interp(t, seg, c[:, 0]), np.interp(t, seg, c[:, 1])]
# profondeur au bord : 0 partout sauf l'ourlet (bas ouvert)
hem = openmask[np.clip(np.round(B[:, 1]).astype(int), 0, h - 1), np.clip(np.round(B[:, 0]).astype(int), 0, w - 1)]
zb = np.where(hem, np.array([zf(min(max(x, 0), w - 1.01), min(y, h - 1.01)) for x, y in B]), 0)
# lisser la transition aux coins de l'ourlet
zb = np.convolve(np.r_[zb[-3:], zb, zb[:3]], np.ones(7) / 7, 'valid')
zb[~(np.convolve(hem, np.ones(7), 'same') > 0)] = 0
print('contour', len(B), 'ourlet', hem.sum())

# points intérieurs : anneaux serrés près du bord (arrondi propre), grille plus large au centre
inside_d = ndi.distance_transform_edt(sil)
pts = []
step = 4.2
for j, y in enumerate(np.arange(1, h - 1, step * .866)):
    for x in np.arange(1 + (step / 2 if j % 2 else 0), w - 1, step):
        if ndi.map_coordinates(inside_d, [[y], [x]], order=1)[0] > 3: pts.append((x, y))
# anneaux à 1 et 2,2 px du bord
for off in (1.0, 2.2):
    ring = []
    for i in range(0, len(B), 1 if off < 2 else 2):
        p0, p1 = B[i - 1], B[(i + 1) % len(B)]
        tg = p1 - p0; nrm = np.array([-tg[1], tg[0]]); nrm /= np.linalg.norm(nrm) + 1e-9
        for sgn in (1, -1):
            q = B[i] + sgn * nrm * off
            if ndi.map_coordinates(inside_d, [[q[1]], [q[0]]], order=1)[0] > off * .6:
                ring.append(q); break
    pts += [tuple(q) for q in ring]
I = np.array(pts)
from scipy.spatial import cKDTree
dd, _ = cKDTree(B).query(I); I = I[dd > .7]
P = np.vstack([B, I])
tri = Delaunay(P).simplices
cen = P[tri].mean(1)
ok = measure.points_in_poly(cen, B)
tri = tri[ok]
# orientation : sens direct dans le repère image (y vers le bas)
a, b, cc = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
cr = (b[:, 0] - a[:, 0]) * (cc[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (cc[:, 0] - a[:, 0])
tri[cr < 0] = tri[cr < 0][:, [0, 2, 1]]
Z = np.r_[zb, np.array([zf(x, y) for x, y in I])]
print('verts', len(P), 'tris', len(tri), 'zmax', Z.max())
hemIdx = np.where((zb > .5) & (B[:, 1] < 75))[0]   # bord de l'encolure, dans l'ordre du contour
print('bord ouvert', len(hemIdx))

cp = np.array([p for p, _ in cuffpts]); cd, _ = cKDTree(cp).query(P)
zmax = float(Z.max())
q = np.c_[np.round(P[:, 0] / w * 65535), np.round(P[:, 1] / h * 65535), np.round(Z / zmax * 65535), np.minimum(cd * 256, 65535)].astype('<u2')
buf = struct.pack('<III', len(P), len(tri), len(hemIdx)) + q.tobytes() + tri.astype('<u2').tobytes() + hemIdx.astype('<u2').tobytes()
open('tee-mesh.txt', 'w').write(base64.b64encode(buf).decode())
json.dump({'w': w, 'h': h, 'zmax': zmax}, open('tee-mesh-meta.json', 'w'))
print('bytes', len(buf))
