# Prépare le t-shirt 3D « gonflé » à partir du visuel de Romain (devant | dos côte à côte)
# Sorties : tee-front.webp / tee-back.webp (RGBA, alpha = silhouette), tee-depth.png (profondeur 16 bits dans R,G)
import numpy as np, json, sys
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

src = np.asarray(Image.open('src.png').convert('RGB')).astype(np.float32)
bg = src[0, 0]
H, W, _ = src.shape
diff = np.abs(src - bg).sum(2)

def side(x0, x1):
    c = src[:, x0:x1]; m = diff[:, x0:x1] > 24
    m = ndi.binary_opening(m, iterations=1)
    lab, n = ndi.label(m); sizes = ndi.sum(m, lab, range(1, n + 1)); m = lab == (1 + np.argmax(sizes))
    m = ndi.binary_fill_holes(m)
    return c, m

fc, fm = side(0, 500)
bc, bm = side(500, 1000)
# le dos vu de derrière ; en coordonnées du modèle (vu de face) il est en miroir
bm_m = bm[:, ::-1]; bc_m = bc[:, ::-1]
def bbox(m):
    ys, xs = np.where(m); return xs.min(), xs.max(), ys.min(), ys.max()
print('front bbox', bbox(fm), 'back(mirror) bbox', bbox(bm_m))
fb = bbox(fm); bb = bbox(bm_m)
# recaler le dos sur le devant (décalage horizontal)
dx = round(((fb[0] + fb[1]) - (bb[0] + bb[1])) / 2); dy = round(((fb[2] + fb[3]) - (bb[2] + bb[3])) / 2)
print('shift', dx, dy)
bm_m = np.roll(np.roll(bm_m, dx, 1), dy, 0); bc_m = np.roll(np.roll(bc_m, dx, 1), dy, 0)
inter = (fm & bm_m).sum(); uni = (fm | bm_m).sum(); print('IoU', inter / uni)

# cadre commun
x0 = min(fb[0], bb[0] + dx) - 6; x1 = max(fb[1], bb[1] + dx) + 7
y0 = min(fb[2], bb[2] + dy) - 6; y1 = max(fb[3], bb[3] + dy) + 7
fm, fc, bm_m, bc_m = fm[y0:y1, x0:x1], fc[y0:y1, x0:x1], bm_m[y0:y1, x0:x1], bc_m[y0:y1, x0:x1]
h, w = fm.shape; print('crop', w, h)

# silhouette du volume : union lissée
sil = ndi.gaussian_filter((fm | bm_m).astype(np.float32), 1.2) > .5

def bleed(c, m):
    # étale les couleurs du bord vers l'extérieur (pas de liseré gris au filtrage)
    _, (iy, ix) = ndi.distance_transform_edt(~m, return_indices=True)
    return c[iy, ix]

SC = 2
def tex(c, m, name, mirror=False):
    m = ndi.binary_erosion(m, iterations=2)   # retire le liseré clair anti-aliasé du fond
    col = bleed(c, m)
    a = ndi.gaussian_filter(m.astype(np.float32), .6)
    if mirror: col = col[:, ::-1]; a = a[:, ::-1]
    rgba = np.dstack([np.clip(col, 0, 255), np.clip(a * 255, 0, 255)]).astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA').resize((w * SC, h * SC), Image.LANCZOS)
    rgb = im.convert('RGB').filter(ImageFilter.UnsharpMask(radius=2, percent=70, threshold=2))
    out = Image.merge('RGBA', (*rgb.split(), im.split()[3]))
    out.save(name, 'WEBP', quality=92, method=6)
tex(fc, fm, 'tee-front.webp')
# le dos est stocké tel que vu de derrière (on le lit en miroir dans le modèle)
tex(bc_m, bm_m, 'tee-back.webp', mirror=True)

# profondeur : distance au bord -> profil arrondi
d = ndi.distance_transform_edt(sil)
z = 8.2 * np.sqrt(d)
z = ndi.gaussian_filter(z, 4) * sil
z = np.maximum(z, 0)
# grille de profondeur (1 point / 2 px)
G = 2
zz = z[::G, ::G]; mm = sil[::G, ::G]
# marge : on garde aussi un anneau autour (profondeur 0) pour que la découpe alpha tombe dedans
zmax = float(zz.max()); print('zmax px', zmax, 'grid', zz.shape)
q = np.round(zz / zmax * 65535).astype(np.uint16)
img = np.dstack([(q >> 8).astype(np.uint8), (q & 255).astype(np.uint8), (mm * 255).astype(np.uint8)])
Image.fromarray(img, 'RGB').save('tee-depth.png', optimize=True)
json.dump({'w': w, 'h': h, 'grid': G, 'zmax': zmax}, open('tee-meta.json', 'w'))
Image.fromarray((sil * 255).astype(np.uint8)).save('sil.png')
