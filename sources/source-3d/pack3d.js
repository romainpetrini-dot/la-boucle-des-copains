// Pack coureur : t-shirt 3D (design de Romain mis en volume, devant/dos, zoom sur le logo)
// et médaille finisher en 3D (métal épais, relief, bélière, ruban) que l'on fait tourner du doigt ou à la souris.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import medalShape from './medal-shape.json';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const loader = new THREE.TextureLoader();
const loadTex = (src, srgb = true) => new Promise((ok, ko) => loader.load(src, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, ko));

/* ---------- Médaille ---------- */
function medalGeometry(W) {
  const H = W * medalShape.aspect, shape = new THREE.Shape();
  medalShape.pts.forEach(([u, v], i) => { const x = (u - .5) * W, y = (v - .5) * H; i ? shape.lineTo(x, y) : shape.moveTo(x, y); });
  const D = .036, g0 = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: true, bevelThickness: .012, bevelSize: .011, bevelSegments: 3, curveSegments: 2 });
  g0.translate(0, 0, -D / 2);
  const P = g0.attributes.position, N = g0.attributes.normal, cap = g0.groups[0], side = g0.groups[1];
  const out = [[], [], []]; // recto, verso, tranche
  for (let i = cap.start; i < cap.start + cap.count; i += 3) { const z = P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2); for (let j = 0; j < 3; j++) out[z > 0 ? 0 : 1].push(i + j); }
  for (let i = side.start; i < side.start + side.count; i++) out[2].push(i);
  const all = [...out[0], ...out[1], ...out[2]], pos = new Float32Array(all.length * 3), nor = new Float32Array(all.length * 3), uv = new Float32Array(all.length * 2);
  all.forEach((s, k) => { pos.set([P.getX(s), P.getY(s), P.getZ(s)], k * 3); nor.set([N.getX(s), N.getY(s), N.getZ(s)], k * 3); uv.set([P.getX(s) / W + .5, P.getY(s) / H + .5], k * 2); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.addGroup(0, out[0].length, 0); g.addGroup(out[0].length, out[1].length, 1); g.addGroup(out[0].length + out[1].length, out[2].length, 2);
  return { geo: g, H };
}

function ribbonTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#0e5a33'; g.fillRect(0, 0, 128, 1024);
  g.fillStyle = '#f07a1a'; g.fillRect(88, 0, 40, 1024);
  for (let y = 0; y < 1024; y += 3) { g.fillStyle = `rgba(255,255,255,${.025 + Math.random() * .03})`; g.fillRect(0, y, 128, 1); }
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 3, 1024); g.fillRect(125, 0, 3, 1024);
  g.save(); g.translate(46, 790); g.rotate(-Math.PI / 2); g.fillStyle = '#fff';
  g.font = '900 60px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FINISHER', 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// bande souple qui suit une courbe, posée face à l'observateur
function strip(curve, width, n = 48) {
  const pos = [], uv = [], idx = [], up = new THREE.Vector3(0, 0, 1), side = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    side.crossVectors(tg, up).normalize().multiplyScalar(width / 2);
    pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z); uv.push(0, t, 1, t);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function pack3d(ctx) {
  packTee(ctx);
  const box = $('#pack3d'); if (!box) return;
  let started = false;
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting && !started) { started = true; io.disconnect(); start().catch(e => { console.warn('médaille 3D', e); box.classList.add('pk-fallback'); }); } }, { rootMargin: '300px 0px' });
  io.observe(box);

  async function start() {
    const canvas = $('#packCanvas');
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { box.classList.add('pk-fallback'); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 50);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x0b2a18, .5));
    const key = new THREE.DirectionalLight(0xfff4e8, 2.2); key.position.set(2.5, 3, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, .6); fill.position.set(-3, 0, 2); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffb070, 1.6); rim.position.set(-2, 2, -4); scene.add(rim);
    const bl = new THREE.DirectionalLight(0xffffff, 1.2); bl.position.set(2, 1, -4); scene.add(bl);

    const aniso = renderer.capabilities.getMaxAnisotropy();
    const [mF, mB, mFn, mBn] = await Promise.all([loadTex('pack-medal-front.webp'), loadTex('pack-medal-back.webp'), loadTex('pack-medal-fn.webp', false), loadTex('pack-medal-bn.webp', false)]);
    [mF, mB].forEach(t => { t.anisotropy = aniso; });

    // médaille : corps épais + bélière + ruban
    const medal = new THREE.Group(), body = new THREE.Group();
    const MW = .78, mg = medalGeometry(MW), nscale = new THREE.Vector2(.9, .9);
    const metal = (map, nmap, metalness, rough) => new THREE.MeshStandardMaterial({ map, normalMap: nmap, normalScale: nscale, metalness, roughness: rough, envMapIntensity: 1.25 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xc9c8c4, metalness: 1, roughness: .26, envMapIntensity: 1.4 });
    body.add(new THREE.Mesh(mg.geo, [metal(mF, mFn, .45, .34), metal(mB, mBn, .8, .3), edge]));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.075, .014, 10, 36), edge);
    ring.scale.set(1.5, 1, 1); ring.position.set(0, mg.H / 2 + .055, 0); body.add(ring);
    const y0 = mg.H / 2 + .11;
    const curve = new THREE.CatmullRomCurve3([[0, y0 - .04, .018], [-.08, y0 + .22, .03], [-.24, y0 + .62, 0], [-.3, y0 + .95, -.08], [0, y0 + 1.12, -.17], [.3, y0 + .95, -.24], [.24, y0 + .62, -.17], [.08, y0 + .22, -.06], [0, y0 - .04, -.018]].map(p => new THREE.Vector3(...p)));
    const ribbon = new THREE.Mesh(strip(curve, .19, 80), new THREE.MeshPhysicalMaterial({ map: ribbonTexture(), roughness: .45, sheen: .3, sheenRoughness: .4, sheenColor: new THREE.Color(0xdddddd), side: THREE.DoubleSide, envMapIntensity: .6 }));
    medal.add(body, ribbon);
    // centre visuel (médaille + ruban) ramené à l'origine
    medal.position.set(0, -(y0 + 1.12 - mg.H / 2) / 2 + .02, 0);
    scene.add(medal);

    let yaw = .35, vel = 0, drag = null, idle = 0, flipTo = null;
    $('#pkFlip').addEventListener('click', () => { flipTo = Math.round((yaw + Math.PI) / Math.PI) * Math.PI; idle = 0; });
    // rotation au doigt / à la souris (le défilement vertical de la page reste libre)
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, last: e.clientX, t: performance.now(), lock: e.pointerType === 'mouse' ? 'x' : null }; vel = 0; flipTo = null; });
    addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.lock) { const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y); if (dx + dy > 6) drag.lock = dx > dy ? 'x' : 'y'; }
      if (drag.lock !== 'x') return;
      const now = performance.now(), d = (e.clientX - drag.last) / Math.max(240, canvas.clientWidth) * 4.2;
      yaw += d; vel = d / Math.max(8, now - drag.t) * 16; drag.last = e.clientX; drag.t = now; idle = 0;
    }, { passive: true });
    addEventListener('pointerup', () => { drag = null; });
    addEventListener('pointercancel', () => { drag = null; });
    if (/[?&]pkdebug/.test(location.search)) window.__pk = { set(y) { yaw = y; vel = 0; idle = -1e9; flipTo = null; } };

    const totalH = y0 + 1.12 + mg.H / 2;
    let visible = false, raf = 0, w = 0, h = 0, last = performance.now();
    const vio = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }, {});
    vio.observe(canvas);
    function loop(now) {
      raf = 0; if (!visible || document.hidden) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now; idle += dt;
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (cw !== w || ch !== h) {
        w = cw; h = ch; renderer.setSize(w, h, false); cam.aspect = w / h;
        // cadrage : la médaille et son ruban tiennent entre le titre et le bouton (≈ 70 % de la hauteur)
        const needH = Math.max(totalH / .7, .9 / cam.aspect / .8);
        cam.position.set(0, -.04 * needH, needH / (2 * Math.tan(THREE.MathUtils.degToRad(15)))); cam.lookAt(0, -.04 * needH, 0); cam.updateProjectionMatrix();
      }
      if (flipTo !== null) { yaw += (flipTo - yaw) * (1 - Math.pow(.004, dt)); if (Math.abs(flipTo - yaw) < .002) { yaw = flipTo; flipTo = null; } }
      else if (!drag) { yaw += vel; vel *= Math.pow(.04, dt); if (idle > 2.5 && ctx.motion()) yaw += dt * .35 * Math.min(1, (idle - 2.5)); }
      medal.rotation.y = yaw;
      body.rotation.z = Math.sin(now / 1000 * .9) * .02 * (ctx.motion() ? 1 : 0);
      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } });
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    box.classList.add('pk-ready');
    raf = requestAnimationFrame(loop);
  }
}

/* ---------- T-shirt 3D (design de Romain mis en volume) ---------- */
// Le visuel devant / dos fourni par Romain est posé sur un volume 3D construit à partir de sa silhouette
// (section ovale : torse bombé, manches en tube, ourlet ouvert). Sources : source-3d/pack5/prep3.py (design) + prep2.py (volume).
const TEE = { w: 468, h: 571, zmax: 95.31 };
// maillage : contour exact de la silhouette + points intérieurs ; devant et dos partagent le contour (volume fermé)
async function teeGeometries(S, depthK) {
  const b64 = (await (await fetch('pack-tee-mesh.txt')).text()).trim(), bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const dv = new DataView(u8.buffer), nv = dv.getUint32(0, true), nt = dv.getUint32(4, true), nn = dv.getUint32(8, true);
  const q = new Uint16Array(u8.buffer.slice(12, 12 + nv * 8)), tri = new Uint16Array(u8.buffer.slice(12 + nv * 8, 12 + nv * 8 + nt * 6));
  const zs = TEE.zmax * S * depthK;
  // une seule géométrie : les points du contour (profondeur nulle) sont communs au devant et au dos,
  // pour des normales continues sur les coutures ; l'ourlet et le bas des manches restent ouverts
  const pos = new Float32Array(nv * 6), uv = new Float32Array(nv * 4), cuff = new Float32Array(nv * 2), map = new Uint32Array(nv);
  for (let k = 0; k < nv; k++) {
    const X = q[k * 4] / 65535, Y = q[k * 4 + 1] / 65535, Z = q[k * 4 + 2] / 65535;
    cuff[k] = cuff[k + nv] = q[k * 4 + 3] / 256;
    for (const s of [0, 1]) {
      const o = k + s * nv;
      pos[o * 3] = (X - .5) * TEE.w * S; pos[o * 3 + 1] = (.5 - Y) * TEE.h * S; pos[o * 3 + 2] = (s ? -1 : 1) * Z * zs;
      uv[o * 2] = s ? 1 - X : X; uv[o * 2 + 1] = 1 - Y;
    }
    map[k] = Z === 0 ? k : k + nv;
  }
  const idx = new Uint32Array(nt * 6);
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    idx[t * 3] = a; idx[t * 3 + 1] = c; idx[t * 3 + 2] = b;
    const o = nt * 3 + t * 3; idx[o] = map[a]; idx[o + 1] = map[b]; idx[o + 2] = map[c];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('cuff', new THREE.BufferAttribute(cuff, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  g.addGroup(0, nt * 3, 0); g.addGroup(nt * 3, nt * 3, 1);
  // bord de l'encolure (devant puis dos) pour poser le col
  const nk = new Uint16Array(u8.buffer.slice(12 + nv * 8 + nt * 6, 12 + nv * 8 + nt * 6 + nn * 2)), ring = [];
  for (const k of nk) ring.push(new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]));
  for (let i = nk.length - 1; i >= 0; i--) { const k = nk[i] + nv; ring.push(new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])); }
  return { g, ring };
}
// col rond côtelé : ovale régulier posé sur l'encolure ; derrière, le tissu remonte jusqu'au col (comme un vrai t-shirt)
function collarMesh(ring) {
  const ctr = ring.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(ring.length);
  let ax = 0, bz = 0; for (const p of ring) { ax = Math.max(ax, Math.abs(p.x - ctr.x)); bz = Math.max(bz, Math.abs(p.z - ctr.z)); }
  // bord réel de l'encolure, échantillonné par angle autour du centre
  const ang = ring.map(p => Math.atan2((p.z - ctr.z) / bz, (p.x - ctr.x) / ax));
  const N = 180, rim = [];
  for (let i = 0; i < N; i++) {
    const t = -Math.PI + (i / N) * 2 * Math.PI; let best = 0, bd = 9;
    ring.forEach((p, k) => { let d = Math.abs(ang[k] - t); d = Math.min(d, 2 * Math.PI - d); if (d < bd) { bd = d; best = k; } });
    rim.push(ring[best].clone());
  }
  for (let it = 0; it < 4; it++) { const Q = rim.map((p, i) => p.clone().add(rim[(i + 1) % N]).add(rim[(i + N - 1) % N]).divideScalar(3)); rim.splice(0, N, ...Q); }
  const yTip = Math.max(...ring.map(p => p.y)), yFront = Math.min(...ring.filter(p => p.z > 0).map(p => p.y));
  const pos = [], top = [], idx = [], A = ax * 1.04, Bz = bz * 1.12;
  const prof = [0, .25, .5, .72, .86, .95, 1];      // face extérieure, du bord jusqu'au haut du col
  const R = prof.length + 3;
  for (let i = 0; i <= N; i++) {
    const t = -Math.PI + (i % N / N) * 2 * Math.PI, s = Math.sin(t), r = rim[i % N];
    const front = THREE.MathUtils.smoothstep(s, -.2, .9);
    const yTop = THREE.MathUtils.lerp(yTip - .045, yFront + .05, front);
    const e = new THREE.Vector3(ctr.x + A * Math.cos(t), yTop, ctr.z + Bz * s), out = new THREE.Vector3(Math.cos(t) * A, 0, s * Bz).normalize();
    const base = r.clone().addScaledVector(out, .004); base.y -= .006;
    for (const f of prof) {
      const p = base.clone().lerp(e, f); pos.push(p.x, p.y, p.z); top.push(e.y - p.y);
    }
    // arrondi du bord puis face intérieure (courte)
    for (const [dy, din] of [[.006, .012], [-.004, .022], [-.035, .024]]) {
      const p = e.clone().addScaledVector(out, -din); p.y += dy; pos.push(p.x, p.y, p.z); top.push(-dy + .002);
    }
  }
  for (let i = 0; i < N; i++) for (let r = 0; r < R - 1; r++) { const a = i * R + r, b = a + 1, c = a + R, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ftop', new THREE.Float32BufferAttribute(top, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, side: THREE.DoubleSide, envMapIntensity: .5 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float ftop;\nvarying float vTop;\nvarying vec3 vQ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTop = ftop; vQ = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTop;\nvarying vec3 vQ;')
      .replace('#include <map_fragment>', `
float ribZone = 1. - smoothstep(.05, .056, vTop);
float rib = mix(1., .8 + .2 * smoothstep(-.3, .9, sin(atan(vQ.z, vQ.x) * 140.)), ribZone);
vec3 g = vec3(.0037, .021, .0103) * rib * mix(1., 1.12, ribZone);
float tw = fwidth(vTop);
float tape = gl_FrontFacing ? 0. : smoothstep(.052 - tw, .052 + tw, vTop) * (1. - smoothstep(.07 - tw, .07 + tw, vTop));
diffuseColor.rgb = mix(gl_FrontFacing ? g : g * .7, vec3(.88, .2, .006), tape);`);
  };
  return new THREE.Mesh(g, m);
}
function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 4, 128, 128, 128); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(.45, 'rgba(0,0,0,.26)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
}
function clothMat(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: .78, metalness: 0, envMapIntensity: .5, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float cuff;\nvarying float vCuff;\nvarying vec3 vP;\nvarying vec3 vNo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal; vCuff = cuff;');
    // flancs : là où la surface tourne vers le côté, le visuel serait étiré ; on y pose le tissu vert et la bande orange latérale
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCuff;\nvarying vec3 vP;\nvarying vec3 vNo;')
      .replace('#include <map_fragment>', `#include <map_fragment>
float flank0 = smoothstep(.3, .66, 1. - abs(normalize(vNo).z));
float flank = smoothstep(.24, .6, 1. - abs(normalize(vNo).z));
vec3 green = vec3(.0037, .021, .0103);
// bande latérale fine : naît sous l'aisselle en s'affinant, suit le flanc jusqu'à l'ourlet
float torso = smoothstep(.13, .02, vP.y) * smoothstep(.5, .56, abs(vP.x));
float az = abs(vP.z), aw = fwidth(az) * 1.1;
float hw = .034 * smoothstep(.13, .0, vP.y) + .004;
float bandT = torso * (1. - smoothstep(hw - aw, hw + aw, az));
float cw = fwidth(vCuff) * 1.1;
float bandC = smoothstep(6. - cw, 6. + cw, vCuff) * (1. - smoothstep(11. - cw, 11. + cw, vCuff)) * (1. - torso) * flank0;
vec3 orange = vec3(.75, .16, .005);
diffuseColor.rgb = mix(mix(diffuseColor.rgb, green, flank), orange, max(bandT, bandC));`)
      .replace('#include <opaque_fragment>', `
outgoingLight = mix(diffuseColor.rgb, outgoingLight, mix(.55, .9, flank));
if (!gl_FrontFacing) outgoingLight = diffuseColor.rgb * .4 + vec3(.004, .012, .007); // intérieur du t-shirt (vu par l'ourlet)
#include <opaque_fragment>`);
  };
  return m;
}
function packTee(ctx) {
  const panel = $('#pkTee'); if (!panel) return;
  let started = false;
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting && !started) { started = true; io.disconnect(); start().catch(e => { console.warn('t-shirt 3D', e); panel.classList.add('pk-fallback'); }); } }, { rootMargin: '300px 0px' });
  io.observe(panel);
  async function start() {
    const canvas = $('#teeCanvas');
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { panel.classList.add('pk-fallback'); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 50);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x223326, .6));
    const key = new THREE.DirectionalLight(0xfff4e8, 1.5); key.position.set(-2, 2.6, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, .6); fill.position.set(3, .5, 3); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffc89a, 1.1); rim.position.set(2, 2.5, -4); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xffffff, .9); rim2.position.set(-2.5, 1, -3.5); scene.add(rim2);

    const S = 2.3 / TEE.w, [{ g: geo, ring }, tF, tB] = await Promise.all([teeGeometries(S, 1), loadTex('pack-tee-front.webp'), loadTex('pack-tee-back.webp')]);
    const aniso = renderer.capabilities.getMaxAnisotropy(); [tF, tB].forEach(t => { t.anisotropy = aniso; });
    const tee = new THREE.Group(), shirt = new THREE.Group();
    shirt.add(new THREE.Mesh(geo, [clothMat(tF), clothMat(tB)]), collarMesh(ring));
    tee.add(shirt);
    const H2 = TEE.h * S / 2;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .55), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -H2 - .22; tee.add(shadow);
    scene.add(tee);

    // rotation libre à 360° (comme la médaille) ; au repos, il tourne lentement sur lui-même
    let yaw = -.35, vel = 0, drag = null, idle = 0, goal = null, zoom = 0, zoomGoal = 0, side = 'front';
    const sideTxt = $('#pkSideTxt'), zoomBtn = $('#pkZoom');
    const mark = sd => {
      side = sd; sideTxt.textContent = sd === 'back' ? 'Dos' : 'Devant';
      $$('[data-side]', panel).forEach(b => { const on = b.dataset.side === sd; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    };
    const setSide = sd => {
      const base = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI; let g = base + (sd === 'back' ? Math.PI : 0);
      if (Math.abs(g - yaw) > Math.PI) g += g > yaw ? -2 * Math.PI : 2 * Math.PI;
      goal = g; idle = 0; vel = 0; mark(sd);
    };
    $$('[data-side]', panel).forEach(b => b.addEventListener('click', () => setSide(b.dataset.side)));
    zoomBtn.addEventListener('click', () => {
      zoomGoal = zoomGoal ? 0 : 1; zoomBtn.setAttribute('aria-pressed', String(!!zoomGoal)); zoomBtn.setAttribute('aria-label', zoomGoal ? 'Dézoomer' : 'Zoomer sur le logo');
      panel.classList.toggle('zoomed', !!zoomGoal); setSide(side);
    });
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, last: e.clientX, t: performance.now(), lock: e.pointerType === 'mouse' ? 'x' : null }; vel = 0; goal = null; });
    addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.lock) { const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y); if (dx + dy > 6) drag.lock = dx > dy ? 'x' : 'y'; }
      if (drag.lock !== 'x') return;
      const now = performance.now(), d = (e.clientX - drag.last) / Math.max(240, canvas.clientWidth) * 4.2;
      yaw += d; vel = d / Math.max(8, now - drag.t) * 16; drag.last = e.clientX; drag.t = now; idle = 0;
    }, { passive: true });
    const up = () => { if (!drag) return; if (drag.lock !== 'x') vel = 0; drag = null; idle = 0; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    if (/[?&]pkdebug/.test(location.search)) window.__tee = { set(y, z) { yaw = y; vel = 0; idle = -1e9; goal = null; zoomGoal = zoom = z || 0; if (z) mark(Math.cos(y) < 0 ? 'back' : 'front'); } };

    let visible = false, raf = 0, w = 0, h = 0, last = performance.now(), fitD = 6;
    const vio = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }, {});
    vio.observe(canvas);
    const look = new THREE.Vector3(), H = TEE.h * S + .5, Wd = 2.3 + .2;
    function loop(now) {
      raf = 0; if (!visible || document.hidden) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now; idle += dt;
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (cw !== w || ch !== h) {
        w = cw; h = ch; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
        const t = Math.tan(THREE.MathUtils.degToRad(14)); fitD = Math.max(H / .74 / (2 * t), Wd / .92 / (2 * t * cam.aspect));
      }
      const mo = ctx.motion() ? 1 : 0;
      if (goal !== null && !drag) { yaw += (goal - yaw) * (1 - Math.pow(.006, dt)); if (Math.abs(goal - yaw) < .002) { yaw = goal; goal = null; } }
      else if (!drag) { yaw += vel; vel *= Math.pow(.04, dt); if (idle > 2.5 && mo && !zoomGoal) yaw += dt * .32 * Math.min(1, idle - 2.5); }
      if (goal === null) { const sd = Math.cos(yaw) < 0 ? 'back' : 'front'; if (sd !== side) mark(sd); }
      zoom += (zoomGoal - zoom) * (1 - Math.pow(.01, dt));
      const t = now / 1000, bob = Math.sin(t * 1.2) * .03 * mo * (1 - zoom);
      shirt.position.y = bob; shirt.rotation.z = Math.sin(t * .8) * .01 * mo;
      shadow.scale.setScalar(1 - bob * 2.5); shadow.material.opacity = .9 - bob * 4;
      tee.rotation.y = yaw;
      // zoom : la caméra se rapproche du logo de la face visible (devant : logo cœur ; dos : grand logo)
      const front = side === 'front';
      look.set(zoom * (front ? .3 : 0), -.2 * (1 - zoom) + zoom * (front ? .55 : .3), 0);
      cam.position.set(look.x, look.y + .04, fitD * (1 - zoom * (front ? .55 : .45)));
      cam.lookAt(look);
      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } });
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    panel.classList.add('pk-ready');
    raf = requestAnimationFrame(loop);
  }
}
