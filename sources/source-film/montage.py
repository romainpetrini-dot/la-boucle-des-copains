# Montage cinéma de l'intro à partir des vraies images (Pexels, export V30), calé sur music.wav
import subprocess, os, sys
V = 'v30/'; OUT = 'mont/'; os.makedirs(OUT, exist_ok=True)
FPS = 30
src = {k: V + k + '-landscape.mp4' for k in ('house', 'film', 'intro', 'scroll', 'short')}

def grade(phase):
    # phase 0 = nuit froide, 1 = aube, 2 = doré, 3 = impact lumineux
    return {
        0: 'eq=saturation=0.55:brightness=-0.07:contrast=1.08:gamma=0.92,colorbalance=rs=-0.06:bs=0.10:rm=-0.04:bm=0.06',
        1: 'eq=saturation=0.9:brightness=-0.02:contrast=1.08,colorbalance=rs=0.04:bs=-0.02:rm=0.05:bm=-0.03:rh=0.04',
        2: 'eq=saturation=1.18:contrast=1.12:gamma=1.02,colorbalance=rs=0.09:gs=0.02:bs=-0.10:rm=0.08:bm=-0.08:rh=0.06:bh=-0.05',
        3: 'eq=saturation=1.22:contrast=1.12:brightness=0.03,colorbalance=rs=0.10:gs=0.03:bs=-0.12:rm=0.08:bm=-0.09:rh=0.07:bh=-0.06',
    }[phase]

# (source, début, vitesse, durée de sortie, zoom, fx, fy, phase)
S = [
    ('house', 0.0, .6, 1.40, 1.0, .5, .5, 0),
    ('film', 10.0, .5, 1.00, 1.15, .5, .5, 0),
    ('intro', 6.3, .5, .90, 1.8, .5, .85, 0),
    ('intro', 0.0, 1, .85, 1.0, .5, .5, 1),
    ('scroll', 5.0, 1, .80, 1.1, .5, .5, 1),
    ('house', 2.0, .6, .85, 1.0, .5, .5, 1),
    ('intro', 4.5, 1, .80, 1.4, .5, .6, 1),
    ('film', 19.5, 1, .50, 1.2, .5, .7, 2),
    ('short', 9.6, 1, .50, 1.0, .5, .5, 2),
    ('intro', 5.5, 1, .50, 1.5, .5, .5, 2),
    ('scroll', 7.0, 1, .50, 1.15, .5, .5, 2),
    ('film', 9.0, 1, .50, 1.1, .5, .5, 2),
    ('intro', 7.0, 1, .80, 1.3, .5, .55, 2),
]
roll = [.45, .4, .35, .3, .25, .2, .15, .12, .08, .05]
rsrc = [('house', 1.0, 1.0), ('film', 19.8, 1.2), ('intro', 2.0, 1.2), ('short', 4.0, 1.0), ('scroll', 6.0, 1.1),
        ('film', 9.3, 1.1), ('intro', 7.5, 1.4), ('house', 0.5, 1.2), ('short', 10.2, 1.1), ('film', 20.0, 1.3)]
for d, (k, st, z) in zip(roll, rsrc): S.append((k, st, 1, d, z, .5, .5, 2))

def run(a): subprocess.run(a, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

parts = []; cum = 0.0; frames_done = 0
for i, (k, st, sp, d, z, fx, fy, ph) in enumerate(S):
    cum += d; nf = round(cum * FPS) - frames_done; frames_done += nf
    srcdur = nf / FPS * sp + .2
    vf = [f'setpts=(PTS-STARTPTS)/{sp}']
    if sp < 1: vf.append(f'minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1')
    else: vf.append(f'fps={FPS}')
    vf.append(f'crop=w=iw/{z}:h=ih/{z}:x=(iw-ow)*{fx}:y=(ih-oh)*{fy}')
    vf += ['scale=1280:720:flags=lanczos', grade(ph), 'setsar=1', 'format=yuv420p']
    if i == 0: vf.append(f'fade=in:st=0:d=0.9')
    o = f'{OUT}p{i:02d}.mp4'
    run(['ffmpeg', '-y', '-ss', str(st), '-t', f'{srcdur:.3f}', '-i', src[k], '-an', '-vf', ','.join(vf),
         '-frames:v', str(nf), '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', o])
    parts.append(o)
print('montage', frames_done / FPS)

# noir 12.25 -> 12.55
nb = round(12.55 * FPS) - frames_done; frames_done += nb
run(['ffmpeg', '-y', '-f', 'lavfi', '-i', f'color=black:s=1280x720:r={FPS}', '-frames:v', str(nb), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '12', f'{OUT}black.mp4'])
parts.append(f'{OUT}black.mp4')
# impact : flash blanc, ralenti, poussée lente
ni = round(15.0 * FPS) - frames_done
vf = ('setpts=(PTS-STARTPTS)/0.4,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:vsbmc=1,scale=2560:1440:flags=lanczos,'
      f"zoompan=z='1+0.16*on/{ni}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1280x720:fps=30,"
      + grade(3) + ',setsar=1,format=yuv420p,fade=in:st=0:d=0.35:color=white')
IMP = sys.argv[1] if len(sys.argv) > 1 else '10.4'
run(['ffmpeg', '-y', '-ss', IMP, '-t', '1.5', '-i', src['short'], '-an', '-vf', vf, '-frames:v', str(ni), '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', f'{OUT}impact.mp4'])
parts.append(f'{OUT}impact.mp4')
with open(f'{OUT}list.txt', 'w') as f:
    for p in parts: f.write(f"file '{os.path.basename(p)}'\n")
run(['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', f'{OUT}list.txt', '-c', 'copy', f'{OUT}raw.mp4'])
# vignette + grain, puis musique
post = 'vignette=angle=PI/4.2,noise=alls=3:allf=t,format=yuv420p'
run(['ffmpeg', '-y', '-i', f'{OUT}raw.mp4', '-i', 'music.wav', '-filter_complex', f'[0:v]{post}[v];[1:a]loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[a]',
     '-map', '[v]', '-map', '[a]', '-t', '15', '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-maxrate', '5M', '-bufsize', '10M', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
     '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f'{OUT}film.mp4'])
run(['ffmpeg', '-y', '-i', f'{OUT}film.mp4', '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2',
     '-c:a', 'libopus', '-b:a', '128k', f'{OUT}film.webm'])
print('ok')
