# Pose le nouveau design (devant + dos sur fond coucher de soleil) sur la silhouette 3D validée par Romain.
# Recalage par points repères (déformation affine par morceaux), manche gauche du dos reconstruite par symétrie
# (cachée par le devant sur la photo), bandes orange des côtés retirées (dessinées nettes en 3D sur les flancs).
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
from skimage.transform import PiecewiseAffineTransform, AffineTransform, warp
from skimage.restoration import inpaint_biharmonic

src = np.asarray(Image.open('src.png').convert('RGB')).astype(np.float64) / 255
sil = np.asarray(Image.open('../pack4/sil.png')) > 127
h, w = sil.shape

# repères sur la silhouette 3D (x, y)
OLD = [(176, 8), (291, 8), (234, 68), (186, 45), (281, 45),
       (75, 45), (392, 45), (39, 85), (428, 85), (21, 160), (446, 160),
       (6, 222), (461, 222), (77, 243), (390, 243), (101, 212), (366, 212),
       (108, 300), (359, 300), (98, 450), (370, 450), (83, 548), (384, 548),
       (234, 564), (150, 561), (320, 561), (140, 20), (327, 20), (56, 66), (411, 66)]
FRONT = [(202, 25), (326, 23), (258, 70), (205, 52), (318, 52),
         (85, 79), (432, 77), (62, 105), (468, 105), (30, 165), (488, 165),
         (8, 260), (512, 258), (108, 290), (412, 289), (114, 252), (406, 252),
         (120, 300), (400, 300), (118, 450), (402, 450), (98, 590), (425, 588),
         (260, 612), (165, 602), (350, 605), (145, 53), (378, 50), (75, 88), (452, 90)]
CX = 705
R = {'shR': (880, 86), 'slR': (903, 110), 'sl2R': (925, 165), 'cuffOutR': (951, 260), 'cuffInR': (857, 289),
     'armR': (851, 255), 'shmR': (820, 58), 's66R': (888, 93)}
m = lambda p: (2 * CX - p[0], p[1])
BACK = [(648, 24), (762, 24), (705, 28), (660, 27), (750, 27),
        m(R['shR']), R['shR'], m(R['slR']), R['slR'], m(R['sl2R']), R['sl2R'],
        m(R['cuffOutR']), R['cuffOutR'], m(R['cuffInR']), R['cuffInR'], (562, 255), R['armR'],
        (560, 300), (852, 300), (557, 450), (857, 450), (545, 585), (867, 582), (705, 612), (615, 602), (790, 604),
        m(R['shmR']), R['shmR'], m(R['s66R']), R['s66R']]

# dos : la manche gauche (à l'image) est cachée par le devant -> symétrie de la manche droite, sans le drapeau
back = src.copy()
H0, W0, _ = src.shape
yy, xx = np.mgrid[0:H0, 0:W0]
region = (xx < 565) & (xx > 2 * CX - 975) & (yy < 300) & (yy > 60)
# frontière diagonale : ne pas toucher au torse
region &= ~((xx > 548) & (yy > 240))
mx = np.clip(2 * CX - xx, 0, W0 - 1)
back[region] = src[yy[region], mx[region]]
# effacer le drapeau recopié (drapeau du dos à droite : x 905-933, y 183-212)
flag = np.zeros((H0, W0), bool); flag[180:216, 2 * CX - 937: 2 * CX - 899] = True
flag[30:80, 686:726] = True    # drapeau sous le col : redessiné net plus bas
back = inpaint_biharmonic(back, flag, channel_axis=-1)

def mesh_warp(img, dst):
    o = np.array(OLD, float); d = np.array(dst, float)
    aff = AffineTransform(); aff.estimate(o, d)
    extra = [(-60, -60), (w / 2, -60), (w + 60, -60), (-60, h / 2), (w + 60, h / 2), (-60, h + 60), (w / 2, h + 60), (w + 60, h + 60),
             (234, 150), (234, 300), (234, 450), (150, 200), (320, 200), (150, 420), (320, 420)]
    extra = np.array(extra, float)
    o2 = np.vstack([o, extra]); d2 = np.vstack([d, aff(extra)])
    t = PiecewiseAffineTransform(); t.estimate(o2, d2)
    # rendu en 2x
    SC = 2
    def inv(coords):
        return t(coords / SC)
    return warp(img, inv, output_shape=(h * SC, w * SC), order=3, mode='edge')

SCALE = 2
def finish(tex, name, flip_sil=False):
    S = sil[:, ::-1] if flip_sil else sil
    big = np.asarray(Image.fromarray(S.astype(np.uint8) * 255).resize((w * SCALE, h * SCALE), Image.BILINEAR)) > 127
    # bandes orange des côtés du torse : on les remplace par le vert voisin (la 3D les redessine nettes sur les flancs)
    d_edge = ndi.distance_transform_edt(big)
    ys = np.arange(h * SCALE)[:, None] * np.ones((1, w * SCALE))
    r, g, b = tex[..., 0], tex[..., 1], tex[..., 2]
    orange = (r > .45) & (r > g * 1.35) & (b < .35)
    xs = np.arange(w * SCALE)[None, :] * np.ones((h * SCALE, 1))
    torso = (ys > 250 * SCALE) & (ys < 556 * SCALE)
    side = torso & (d_edge < 40 * SCALE / 2) & ((xs < 150 * SCALE) | (xs > 318 * SCALE))
    kill = ndi.binary_dilation(orange & side, iterations=3) & side
    # fond (ciel, montagnes) récupéré par erreur près des bords du torse et des épaules : remplacé par le vert du tissu
    teeish = (g > r + .02) & (g >= b - .01) | orange | ((r > .7) & (g > .7) & (b > .7))
    nearT = (d_edge < 26 * SCALE) & (((ys > 232 * SCALE) & (xs > 80 * SCALE) & (xs < 388 * SCALE)) | (ys < 100 * SCALE))
    sky = ndi.binary_dilation(~teeish & big & nearT, iterations=2) & big & nearT & ~(orange & ~side)
    kill |= sky
    green = tex.copy()
    # couleur de remplissage : vert du tissu voisin (moyenne locale des pixels non orange)
    okm = (~kill) & big & ~orange
    for c in range(3):
        num = ndi.gaussian_filter(np.where(okm, tex[..., c], 0), 10); den = ndi.gaussian_filter(okm.astype(float), 10)
        green[..., c] = np.where(kill, num / np.maximum(den, 1e-4), tex[..., c])
    tex = green
    # bord : on étire les couleurs intérieures vers l'extérieur (pas de fond visible sur la couture)
    core = ndi.binary_erosion(big, iterations=3)
    _, (iy, ix) = ndi.distance_transform_edt(~core, return_indices=True)
    tex = tex[iy, ix]
    if flip_sil:
        # petit drapeau tricolore sous le col (bleu à gauche vu de dos)
        x0, y0, fw, fh = int(233 * SCALE - 11 * SCALE), int(82 * SCALE), int(7.3 * SCALE), int(24 * SCALE)
        for k, col in enumerate([(0, .14, .58), (.96, .96, .96), (.84, .07, .16)]):
            tex[y0:y0 + fh, x0 + k * fw:x0 + (k + 1) * fw] = col
    im = Image.fromarray((np.clip(tex, 0, 1) * 255).astype(np.uint8))
    im = im.filter(ImageFilter.UnsharpMask(radius=1.6, percent=60, threshold=2))
    im.save(name, 'WEBP', quality=92, method=6)
    return im

def raw_check(t, n):
    S = np.asarray(Image.fromarray(sil.astype(np.uint8) * 255).resize((t.shape[1], t.shape[0]))) > 127
    a = (np.clip(t, 0, 1) * 255).astype(np.uint8).copy()
    edge = S ^ ndi.binary_erosion(S, iterations=2)
    a[edge] = (255, 0, 255)
    Image.fromarray(a).save(n)
f = mesh_warp(src, FRONT); raw_check(f, 'raw-front.png')
finish(f, 'tee-front.webp')
b = mesh_warp(back, BACK); raw_check(b, 'raw-back.png')
finish(b, 'tee-back.webp', flip_sil=True)
# contrôle : silhouette par-dessus
for n in ('tee-front', 'tee-back'):
    im = Image.open(n + '.webp').convert('RGB')
    S = np.asarray(Image.open('../pack4/sil.png').resize(im.size)) > 127
    a = np.asarray(im).copy(); a[~S] = (a[~S] * .25 + np.array([255, 0, 255]) * .75).astype(np.uint8)
    Image.fromarray(a).save(n + '-check.png')
print('ok')
