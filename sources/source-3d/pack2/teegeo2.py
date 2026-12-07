# T-shirt « studio » : une seule surface lisse (marching cubes sur le volume plein), ouvertures découpées proprement
# (bas, manches, encolure), plis très doux. Sortie : binaire compact (positions int16 + indices) + bords (JSON).
import numpy as np, struct, sys, json
from scipy import ndimage
from scipy.ndimage import map_coordinates
from skimage import measure
import scipy.sparse as sp
import fast_simplification as fs

h = 0.0075
xs = np.arange(-1.2, 1.2, h); ys = np.arange(-1.16, 1.0, h); zs = np.arange(-.34, .34, h)
X, Y, Z = np.meshgrid(xs, ys, zs, indexing='ij')
lerp = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)
HEM, NX, NZ, NC = -1.0, .17, .128, .0          # bas, encolure (demi-axes, centre z)
# torse : section arrondie, légèrement évasée vers le bas, épaules tombantes
w = lerp(.60, .585, (Y + 1) / 1.2); w = np.where(Y > .2, lerp(.585, .6, (Y - .2) / .35), w)
d = np.where(Y < .35, lerp(.185, .205, (Y + 1) / 1.35), lerp(.205, .15, (Y - .35) / .5))
p = 2.3
sec = (np.abs(X) / w) ** p + (np.abs(Z - .0) / d) ** p
ax = np.abs(X)
rN = np.sqrt((X / NX) ** 2 + ((Z - NC) / NZ) ** 2); sN = np.clip(((Z - NC) / NZ) / np.maximum(rN, 1e-3), 0, 1)
top = .84 - .24 * np.clip((ax - .16) / .45, 0, 1) ** 1.15 - .1 * sN ** 1.4 * np.exp(-(np.maximum(rN - 1, 0) / .8) ** 2)   # encolure plus basse devant
torso = (sec < 1) & (Y < top) & (Y > HEM - .12)          # dépasse sous l'ourlet (coupé ensuite)
# manches : larges, courtes, à ~32° sous l'horizontale
def sleeve(s):
    A = np.array([.42 * s, .55, 0.]); B = np.array([.93 * s, .21, 0.])
    ab = B - A; L = np.linalg.norm(ab); u = ab / L
    P = np.stack([X - A[0], Y - A[1], Z - A[2]], -1)
    t = (P @ u) / L
    perp = P - (t[..., None] * L) * u
    r = lerp(.25, .2, t)
    e = (np.linalg.norm(perp[..., :2], axis=-1) / r) ** 2 + (perp[..., 2] / (r * .8)) ** 2
    return (e < 1) & (t > -.15) & (t < 1.15), (A, u, L)
sR, axR = sleeve(1); sL, axL = sleeve(-1)
solid = torso | sR | sL
f = ndimage.gaussian_filter(solid.astype(np.float32), 3.2)
verts, faces, _, _ = measure.marching_cubes(f, .5, spacing=(h, h, h))
verts += np.array([xs[0], ys[0], zs[0]])
faces = faces[:, [0, 2, 1]]
print('mc', len(verts), len(faces))
# lissage de Taubin
nv = len(verts); e = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
A_ = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv, nv)).tocsr(); A_.data[:] = 1
Wm = sp.diags(1 / np.maximum(np.asarray(A_.sum(1)).ravel(), 1)) @ A_
for _ in range(20):
    for lam in (.5, -.53): verts = verts + lam * (Wm @ verts - verts)
# découpes : on ramène les sommets au-delà de chaque ouverture sur le plan/cylindre de coupe, puis on retire les faces du bouchon
cut = np.zeros(len(verts), bool)
below = verts[:, 1] < HEM; verts[below, 1] = HEM; cut |= below
ends = []
for s, (A, u, L) in ((1, axR), (-1, axL)):
    q = verts - A; t = (q @ u) / L
    side = (verts[:, 0] * s > .3) & (np.linalg.norm(q - np.outer(q @ u, u), axis=1) < .34)
    m = side & (t > 1.0)
    verts[m] -= ((t[m] - 1.0) * L)[:, None] * u; cut |= m
    ends.append((A + u * L, u))
nr = np.sqrt((verts[:, 0] / NX) ** 2 + ((verts[:, 2] - NC) / NZ) ** 2)
neck = (nr < 1) & (verts[:, 1] > .55)
verts[neck, 0] /= nr[neck]; verts[neck, 2] = NC + (verts[neck, 2] - NC) / nr[neck]; cut |= neck
keep = ~(cut[faces].all(1))
faces = faces[keep]
used = np.unique(faces); remap = -np.ones(len(verts), int); remap[used] = np.arange(len(used))
verts = verts[used]; faces = remap[faces]
# plis très doux (basse fréquence), selon la normale du volume
gx, gy, gz = np.gradient(f)
idx = ((verts - np.array([xs[0], ys[0], zs[0]])) / h).T
n = -np.stack([map_coordinates(g, idx, order=1) for g in (gx, gy, gz)], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
x, y, z = verts.T
fold = (.010 * np.sin(10 * (x * .75 + y * .65)) * np.exp(-((np.abs(x) - .46) ** 2 + (y - .32) ** 2) / .03)    # aisselles
        + .006 * np.sin(6.5 * x + 1.1) * np.clip((-.35 - y) / .6, 0, 1)                                    # tombé vers le bas
        + .004 * np.sin(4 * y + 3 * x))
fold *= np.clip((.6 - y) / .15, 0, 1) * np.clip((verts[:, 1] - HEM) / .04, 0, 1)
verts = verts + n * fold[:, None]
v2, f2 = fs.simplify(verts.astype(np.float32), faces.astype(np.int32), target_reduction=1 - int(sys.argv[1]) / len(faces))
print('dec', len(v2), len(f2))
mn = v2.min(0); mx = v2.max(0); sc = (mx - mn) / 65535
q = np.round((v2 - mn) / sc).astype(np.uint16)
with open(sys.argv[2], 'wb') as o:
    o.write(struct.pack('<II', len(v2), len(f2))); o.write(struct.pack('<6f', *mn, *sc)); o.write(q.tobytes())
    o.write(f2.astype(np.uint16 if len(v2) < 65536 else np.uint32).tobytes())
# anneaux des bords (encolure, bouts de manches), calculés par secteurs angulaires sur le maillage final
def ring_bins(ang, rad, val, nb=72, mode='max'):
    b = ((ang % (2 * np.pi)) / (2 * np.pi) * nb).astype(int)
    R = np.full(nb, np.nan); V = np.full(nb, np.nan)
    for k in range(nb):
        m = b == k
        if m.any():
            j = np.argmax(rad[m]) if mode == 'max' else np.argmax(val[m])
            R[k] = rad[m][j]; V[k] = val[m][j]
    ok = ~np.isnan(R); xi = np.arange(nb)
    R = np.interp(xi, xi[ok], R[ok], period=nb); V = np.interp(xi, xi[ok], V[ok], period=nb)
    return ndimage.uniform_filter1d(R, 5, mode='wrap'), ndimage.uniform_filter1d(V, 5, mode='wrap')
out = {}
for key, (c, u) in (('sleeveR', ends[0]), ('sleeveL', ends[1])):
    e1 = np.array([-u[1], u[0], 0.]); e2 = np.array([0, 0, 1.])
    q = v2 - c; m = (np.abs(q @ u) < .012) & (np.linalg.norm(q - np.outer(q @ u, u), axis=1) < .32)
    a = np.arctan2(q[m] @ e2, q[m] @ e1); r = np.hypot(q[m] @ e1, q[m] @ e2)
    R, _ = ring_bins(a, r, r)
    th = (np.arange(72) + .5) / 72 * 2 * np.pi
    P = c + np.outer(R * np.cos(th), e1) + np.outer(R * np.sin(th), e2)
    out[key] = P.round(4).tolist()
m = (v2[:, 1] > .6)
q = v2[m]; nrv = np.sqrt((q[:, 0] / NX) ** 2 + ((q[:, 2] - NC) / NZ) ** 2); m2 = nrv < 1.12
a = np.arctan2((q[m2, 2] - NC) / NZ, q[m2, 0] / NX)
_, Yn = ring_bins(a, -nrv[m2], q[m2, 1], mode='val')
th = (np.arange(72) + .5) / 72 * 2 * np.pi
out['neck'] = np.stack([NX * np.cos(th), Yn, NC + NZ * np.sin(th)], 1).round(4).tolist()
json.dump(out, open(sys.argv[3], 'w')); print('rings ok')
