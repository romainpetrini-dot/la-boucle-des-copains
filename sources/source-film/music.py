# Bande son originale du film d'ouverture, entièrement synthétisée (aucun échantillon externe).
# Nuit (ré mineur, battement de cœur, horloge) -> montée -> 8 h « DÉPART » (ré majeur, impact) -> rythme de course.
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
import wave, sys

SR = 44100; DUR = 15.0; N = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)
t_all = np.arange(N) / SR
HIT = 12.55; BPM = 120; BEAT = 60 / BPM

def note(n):  # n = demi-tons depuis La4
    return 440.0 * 2 ** (n / 12)
D2, A2, D3, F3, A3, C4, D4, Bb2, F2, C3, E3, Fs3, A4, D5, F4 = [note(x) for x in (-31, -24, -19, -16, -12, -9, -7, -23, -28, -21, -17, -15, 0, 5, -4)]

def env(n, a, d, s, r, hold):
    a, d, r = int(a * SR), int(d * SR), int(r * SR); h = max(0, int(hold * SR) - a - d)
    e = np.concatenate([np.linspace(0, 1, max(a, 1)), np.linspace(1, s, max(d, 1)), np.full(h, s), np.linspace(s, 0, max(r, 1))])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))

def add(sig, start, gain=1.0, pan=0.0):
    i = int(start * SR); j = min(N, i + len(sig)); sig = sig[:j - i] * gain
    L[i:j] += sig * np.sqrt((1 - pan) / 2) * 1.414; R[i:j] += sig * np.sqrt((1 + pan) / 2) * 1.414

def saw(f, n, detune=0.0):
    tt = np.arange(n) / SR; out = 0
    for dt in (-detune, 0, detune):
        ph = (tt * f * (1 + dt)) % 1.0; out = out + (2 * ph - 1)
    return out / 3

def lp(x, fc, order=2):
    sos = butter(order, min(fc, SR / 2 - 100) / (SR / 2), 'low', output='sos'); return sosfilt(sos, x)
def hp(x, fc, order=2):
    sos = butter(order, fc / (SR / 2), 'high', output='sos'); return sosfilt(sos, x)
def bp(x, lo, hi):
    sos = butter(2, [lo / (SR / 2), hi / (SR / 2)], 'band', output='sos'); return sosfilt(sos, x)

# 1) Nappe de fond : ré mineur, filtre qui s'ouvre avec le lever du jour
n = int(HIT * SR)
pad = saw(D2, n, .004) + saw(A2, n, .005) * .8 + saw(D3, n, .003) * .5 + saw(F3, n, .006) * .35
tt = np.arange(n) / SR
cut = 220 + 2600 * np.clip((tt - 1) / 11, 0, 1) ** 2
blocks = 64; out = np.zeros(n); step = n // blocks
for b in range(blocks):
    seg = pad[b * step:(b + 1) * step if b < blocks - 1 else n]
    out[b * step:b * step + len(seg)] = lp(seg, cut[min(n - 1, b * step)], 2)
out *= env(n, 2.5, .1, 1, .25, HIT) * (0.75 + 0.25 * np.sin(2 * np.pi * .25 * tt))
add(out, 0, .16, -.2); add(out[::-1][::-1] * 1.0, 0.012, .16, .2)

# 2) Battement de cœur (nuit) qui accélère
def thump(f0=55, d=.22):
    m = int(d * SR); x = np.arange(m) / SR
    return np.sin(2 * np.pi * (f0 * x + 25 * (1 - np.exp(-x * 30)) / 30)) * np.exp(-x * 18)
tbeat = 0.4
while tbeat < 6.6:
    add(thump(), tbeat, .55); add(thump(48, .2), tbeat + .2, .38)
    tbeat += 1.0 if tbeat < 3.3 else .72

# 3) Tic-tac de l'horloge (07:59:47 -> 08:00:00), un tic par seconde « de film »
for k in range(13):
    tk = .3 + k * (12.25 / 13)
    m = int(.03 * SR); x = np.arange(m) / SR
    click = bp(rng.standard_normal(m), 2500, 6000) * np.exp(-x * 220)
    add(click, tk, .35 + .25 * k / 12, .35 if k % 2 else -.35)

# 4) Basse pulsée (aube)
for i in range(int((HIT - 3.3) / (BEAT / 2))):
    tb = 3.3 + i * BEAT / 2
    if tb > 12.2: break
    f = D2 if (tb - 3.3) % 4 < 2 else (Bb2 if tb < 9.9 else C3)
    m = int(.22 * SR); s = lp(saw(f, m, .002), 600 + 900 * (tb - 3.3) / 9) * env(m, .005, .08, .5, .1, .18)
    add(s, tb, .22 * min(1, (tb - 3.3) / 1.5 + .2))

# 5) Arpège scintillant (village) : Ré m - Si b - Fa - Do
chords = [(D4, F4, A4, D5), (note(-11) * 1, D4, F4, note(1)), (note(-16) * 2, A4 / 1, note(-4) * 2, note(3)), (C4, E3 * 2, note(-2), note(3))]
i = 0; ta = 6.6
while ta < 12.2:
    ch = chords[int((ta - 6.6) / 2) % 4]; f = ch[i % 4]
    m = int(.18 * SR); x = np.arange(m) / SR
    s = (np.sin(2 * np.pi * f * x) + .3 * np.sin(2 * np.pi * 2 * f * x)) * np.exp(-x * 14)
    add(s, ta, .13, (-.5, .5)[i % 2]); i += 1; ta += BEAT / 4

# 6) Grosse caisse 4 temps (à partir du village), caisse claire qui roule avant le départ
def kick():
    m = int(.35 * SR); x = np.arange(m) / SR
    return np.sin(2 * np.pi * (45 * x + 120 * (1 - np.exp(-x * 25)) / 25)) * np.exp(-x * 9) + .3 * bp(rng.standard_normal(m), 1500, 5000) * np.exp(-x * 200)
def snare(g=1.0):
    m = int(.18 * SR); x = np.arange(m) / SR
    return (bp(rng.standard_normal(m), 900, 7000) * np.exp(-x * 26) + .4 * np.sin(2 * np.pi * 190 * x) * np.exp(-x * 30)) * g
tk = 6.6
while tk < 12.2:
    add(kick(), tk, .5 * min(1, (tk - 6.6) / 1.2 + .3)); tk += BEAT
# roulement qui accélère 9.9 -> 12.2
tr = 9.9; gap = .25
while tr < 12.2:
    add(snare(), tr, .1 + .25 * (tr - 9.9) / 2.3, (rng.random() - .5) * .4); tr += gap; gap = max(.045, gap * .9)

# 7) Montée (bruit filtré + glissando), coupure, puis IMPACT à 8 h
m = int((12.25 - 9.4) * SR); x = np.arange(m) / SR; frac = x / x[-1]
noise = rng.standard_normal(m); riser = np.zeros(m); st = m // 48
for b in range(48):
    seg = noise[b * st:(b + 1) * st]; riser[b * st:b * st + len(seg)] = bp(seg, 300 + 6000 * (b / 48) ** 2, 800 + 12000 * (b / 48) ** 2)
riser *= frac ** 2
gl = np.sin(2 * np.pi * np.cumsum(220 + 880 * frac ** 3) / SR) * frac ** 3 * .5
add(riser + gl, 9.4, .35)
# impact
m = int(2.6 * SR); x = np.arange(m) / SR
boom = np.sin(2 * np.pi * (38 * x + 90 * (1 - np.exp(-x * 8)) / 8)) * np.exp(-x * 2.2)
crack = hp(rng.standard_normal(m), 1200) * np.exp(-x * 40)
crash = hp(rng.standard_normal(m), 5000) * np.exp(-x * 1.6) * .5
add(boom, HIT, .95); add(crack, HIT, .5); add(crash, HIT, .3, -.3); add(crash[::-1][::-1], HIT + .01, .3, .3)
# accord ré majeur éclatant (cuivres synthétiques)
m = int(2.45 * SR)
brass = sum(lp(saw(f, m, .006), 2500) for f in (D3, Fs3, A3, D4, note(-3))) / 5 * env(m, .03, .3, .7, 1.2, 2.4)
add(brass, HIT, .55, -.15); add(brass, HIT + .015, .55, .15)

# 8) Après le départ : rythme de course (128 bpm), qui s'efface
b2 = 60 / 128; tk = HIT + b2 * 2
while tk < DUR - .2:
    fade = max(0, 1 - (tk - 13.6) / 1.4)
    add(kick(), tk, .5 * fade)
    if int(round((tk - HIT) / b2)) % 2: add(snare(.8), tk, .3 * fade)
    hh = int(.05 * SR); hx = np.arange(hh) / SR
    add(hp(rng.standard_normal(hh), 7000) * np.exp(-hx * 90), tk + b2 / 2, .2 * fade)
    mm = int(.2 * SR); add(lp(saw(D2, mm, .003), 900) * env(mm, .005, .1, .4, .08, .18), tk + b2 / 2, .25 * fade)
    tk += b2

# Réverbération (salle naturelle) + mastering doux
irn = int(1.9 * SR); ix = np.arange(irn) / SR
irL = rng.standard_normal(irn) * np.exp(-ix * 3.2); irR = rng.standard_normal(irn) * np.exp(-ix * 3.2)
irL = lp(irL, 5000); irR = lp(irR, 5000); irL /= np.sqrt((irL ** 2).sum()); irR /= np.sqrt((irR ** 2).sum())
wl = fftconvolve(L, irL)[:N]; wr = fftconvolve(R, irR)[:N]
L2 = L + .32 * wl; R2 = R + .32 * wr
fadeout = np.clip((DUR - t_all) / 1.0, 0, 1); fadein = np.clip(t_all / .25, 0, 1)
L2 *= fadeout * fadein; R2 *= fadeout * fadein
pk = max(np.abs(L2).max(), np.abs(R2).max()); L2 /= pk; R2 /= pk
L2 = np.tanh(L2 * 1.6) / np.tanh(1.6) * .92; R2 = np.tanh(R2 * 1.6) / np.tanh(1.6) * .92
data = (np.stack([L2, R2], 1) * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())
print('ok', DUR)
