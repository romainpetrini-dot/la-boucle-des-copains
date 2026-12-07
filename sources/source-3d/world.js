// Paysage 3D illustratif : terrain en courbes de niveau, boucle lumineuse, village, arbres, coureurs.
// Toutes les formes sont générées : aucune donnée GPS, aucune image externe.
import * as THREE from 'three';

const M = window.PREVIEW_MODEL;
export const S = 10;      // échelle horizontale
export const VY = 0.5;    // échelle verticale
const LIFT = 0.07;

// Bruit de valeur simple et déterministe
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) { let s = 0, a = .5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); a *= .5; f *= 2.03; } return s; }

const samples = Array.from({ length: 160 }, (_, i) => M.route(i / 159));
export function routePoint(t, target = new THREE.Vector3()) {
  const p = M.route(((t % 1) + 1) % 1);
  return target.set(p[0] * S, p[1] * S * VY + LIFT, p[2] * S);
}
export function heightAt(X, Z) {
  const x = X / S, z = Z / S; let sum = 0, w = 0, dmin = 1e9;
  for (const p of samples) { const d = (x - p[0]) ** 2 + (z - p[2]) ** 2; if (d < dmin) dmin = d; const k = 1 / (d + .006) ** 2; sum += p[1] * k; w += k; }
  const near = sum / w * S * VY - .03;
  const r = Math.hypot(X, Z);
  const far = 1.2 + (fbm(X * .09 + 3, Z * .09 - 7) - .5) * 5 + Math.max(0, r - 18) * .18 * fbm(X * .05, Z * .05);
  const blend = Math.exp(-dmin / .02);
  return near * blend + (far * .6 + near * .4) * (1 - blend) + (fbm(X * .7, Z * .7) - .5) * .25 * (1 - blend);
}
function distToRoute(X, Z) { let m = 1e9; for (const p of samples) { const d = (X - p[0] * S) ** 2 + (Z - p[2] * S) ** 2; if (d < m) m = d; } return Math.sqrt(m); }

let cache = null;
function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

function buildCache(q) {
  const uniforms = { uTime: { value: 0 }, uReveal: { value: 1 }, uFar: { value: 46 }, uDay: { value: 1 } };
  // Terrain
  const seg = q.low ? 120 : 190, size = 80;
  const tg = new THREE.PlaneGeometry(size, size, seg, seg); tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  tg.computeVertexNormals();
  const terrainMat = new THREE.ShaderMaterial({
    transparent: true, extensions: {},
    uniforms: { ...uniforms, uLow: { value: new THREE.Color('#06301b') }, uHigh: { value: new THREE.Color('#3f7a4a') }, uLine: { value: new THREE.Color('#cfe8c8') }, uWarm: { value: new THREE.Color('#ffb15c') } },
    vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uLow,uHigh,uLine,uWarm; uniform float uFar,uDay; varying vec3 vW; varying vec3 vN;
      float iso(float k){ float c=abs(fract(k-.5)-.5)/max(fwidth(k),1e-4); return 1.-min(c,1.); }
      void main(){
        float h=vW.y; vec3 n=normalize(vN);
        vec3 sun=normalize(vec3(.55,.5,-.65));
        float diff=clamp(dot(n,sun),0.,1.);
        vec3 col=mix(uLow,uHigh,smoothstep(-1.,4.5,h));
        col*= .45+.75*diff;
        col+= uWarm*pow(diff,6.)*.18;
        float minor=iso(h*3.), major=iso(h*3./5.);
        col=mix(col,uLine,minor*.16+major*.32);
        col*=mix(vec3(.3,.38,.55),vec3(1.),uDay);
        float d=length(vW.xz-cameraPosition.xz);
        float fade=1.-smoothstep(uFar*.45,uFar,d);
        gl_FragColor=vec4(col,fade);
      }`
  });
  // Boucle
  const pts = Array.from({ length: 320 }, (_, i) => routePoint(i / 320));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const tube = new THREE.TubeGeometry(curve, q.low ? 500 : 900, .075, 8, true);
  const glowTube = new THREE.TubeGeometry(curve, q.low ? 300 : 500, .26, 8, true);
  const routeMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uTime,uReveal; varying vec2 vUv; void main(){ if(vUv.x>uReveal) discard;
      float p=smoothstep(.82,1.,fract(vUv.x*7.-uTime*.22)); vec3 c=mix(vec3(.95,.33,.06),vec3(1.,.86,.42),p);
      float head=smoothstep(.03,0.,uReveal-vUv.x)*step(uReveal,.999); gl_FragColor=vec4(c*(1.15+p*.9)+head,1.); }`
  });
  const glowMat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalMatrix*normal; vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uReveal; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ if(vUv.x>uReveal) discard; float f=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(vec3(1.,.42,.1)*f*.55,1.); }`
  });
  // Village et clocher
  const start = routePoint(0), r = rng(7);
  const stone = new THREE.MeshLambertMaterial({ color: '#efe6d2' }), roof = new THREE.MeshLambertMaterial({ color: '#d4551c' }), slate = new THREE.MeshLambertMaterial({ color: '#4a4f52' });
  const church = new THREE.Group();
  const nave = new THREE.Mesh(new THREE.BoxGeometry(.42, .34, .9), stone); nave.position.y = .17;
  const naveRoof = new THREE.Mesh(new THREE.CylinderGeometry(0, .32, .9, 3, 1), roof); naveRoof.rotation.x = Math.PI / 2; naveRoof.rotation.y = Math.PI; naveRoof.scale.set(1, 1, .55); naveRoof.position.y = .42;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(.24, .78, .24), stone); tower.position.set(0, .39, .5);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(.2, .5, 4), slate); spire.position.set(0, 1.03, .5); spire.rotation.y = Math.PI / 4;
  church.add(nave, naveRoof, tower, spire);
  const churchPos = start.clone().add(new THREE.Vector3(-.9, 0, .55)); churchPos.y = heightAt(churchPos.x, churchPos.z) - .02;
  church.position.copy(churchPos); church.rotation.y = .5;
  const houses = [];
  for (let i = 0; houses.length < (q.low ? 16 : 26) && i < 400; i++) {
    const a = r() * Math.PI * 2, d = .7 + r() * 2.6, x = churchPos.x + Math.cos(a) * d, z = churchPos.z + Math.sin(a) * d;
    if (distToRoute(x, z) < .38) continue;
    houses.push({ x, z, y: heightAt(x, z), s: .7 + r() * .6, rot: r() * Math.PI });
  }
  const houseGeo = new THREE.BoxGeometry(.32, .26, .38); houseGeo.translate(0, .13, 0);
  const roofGeo = new THREE.ConeGeometry(.3, .2, 4); roofGeo.rotateY(Math.PI / 4); roofGeo.scale(1, 1, 1.15); roofGeo.translate(0, .36, 0);
  // Arbres
  const trees = [];
  const nTrees = q.low ? 420 : 900;
  for (let i = 0; trees.length < nTrees && i < nTrees * 6; i++) {
    const x = (r() - .5) * 62, z = (r() - .5) * 62;
    if (distToRoute(x, z) < .55 || Math.hypot(x - churchPos.x, z - churchPos.z) < 3.2) continue;
    const cl = fbm(x * .18 + 9, z * .18);
    if (cl < .45 && r() > .25) continue;
    trees.push({ x, z, y: heightAt(x, z), s: .5 + r() * .8 });
  }
  const treeGeo = new THREE.ConeGeometry(.16, .62, 6); treeGeo.translate(0, .36, 0);
  const treeMat = new THREE.MeshLambertMaterial({ color: '#0e4a2a' });
  // Coureurs
  const N = 150, runnerGeo = new THREE.BufferGeometry();
  const rpos = new Float32Array(N * 3); runnerGeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
  const seeds = new Float32Array(N); for (let i = 0; i < N; i++) seeds[i] = r(); runnerGeo.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const runners = Array.from({ length: N }, (_, i) => ({ pace: .5 + Math.pow(r(), .7) * .46, jx: (r() - .5) * .16, jz: (r() - .5) * .16, wa: r() * Math.PI * 2, wd: .15 + Math.sqrt(r()) * .5 }));
  const runnerMat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uPx,uTime; varying float vS; void main(){ vS=seed; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=uPx*(26.+seed*10.)/-mv.z*(1.+.15*sin(uTime*4.+seed*30.)); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vS; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); vec3 c=mix(vec3(1.,.95,.75),vec3(1.,.62,.22),vS); gl_FragColor=vec4(c*a*1.4,a); }`
  });
  const startRing = new THREE.Mesh(new THREE.RingGeometry(.5, .58, 48), new THREE.MeshBasicMaterial({ color: '#f6b81c', transparent: true, opacity: .8, side: THREE.DoubleSide }));
  startRing.rotation.x = -Math.PI / 2; startRing.position.copy(start).add(new THREE.Vector3(0, .02, 0));
  cache = { uniforms, tg, terrainMat, tube, glowTube, routeMat, glowMat, church, houses, houseGeo, roofGeo, stone, roof, trees, treeGeo, treeMat, runnerGeo, runners, runnerMat, startRing, start, curve, churchPos };
  return cache;
}

export function makeWorld(q) {
  const c = cache || buildCache(q);
  const g = new THREE.Group();
  const terrain = new THREE.Mesh(c.tg, c.terrainMat); terrain.renderOrder = -1; g.add(terrain);
  g.add(new THREE.Mesh(c.tube, c.routeMat), new THREE.Mesh(c.glowTube, c.glowMat));
  g.add(c.church.clone());
  const hm = new THREE.InstancedMesh(c.houseGeo, c.stone, c.houses.length), rm = new THREE.InstancedMesh(c.roofGeo, c.roof, c.houses.length);
  const o = new THREE.Object3D();
  c.houses.forEach((h, i) => { o.position.set(h.x, h.y - .02, h.z); o.rotation.set(0, h.rot, 0); o.scale.setScalar(h.s); o.updateMatrix(); hm.setMatrixAt(i, o.matrix); rm.setMatrixAt(i, o.matrix); });
  g.add(hm, rm);
  const tm = new THREE.InstancedMesh(c.treeGeo, c.treeMat, c.trees.length);
  c.trees.forEach((t, i) => { o.position.set(t.x, t.y - .03, t.z); o.rotation.set(0, 0, 0); o.scale.set(t.s, t.s * (1 + (i % 5) * .08), t.s); o.updateMatrix(); tm.setMatrixAt(i, o.matrix); });
  g.add(tm);
  const pts = new THREE.Points(c.runnerGeo, c.runnerMat); pts.frustumCulled = false; g.add(pts);
  g.add(c.startRing.clone());
  const hemi = new THREE.HemisphereLight('#ffd9a8', '#0b2a18', 1.1), sun = new THREE.DirectionalLight('#ffc98a', 1.6); sun.position.set(20, 18, -24);
  g.add(hemi, sun);
  (c.lights = c.lights || []).push([hemi, 1.1], [sun, 1.6]);
  return g;
}

// Simulation du format : chaque "heure" dure HOUR secondes ; chacun part au top, boucle à son allure, attend au village.
const HOUR = 14; const tmp = new THREE.Vector3();
export function stepWorld(time) {
  const c = cache; if (!c) return 8;
  c.uniforms.uTime.value = time;
  const sim = time / HOUR, hour = Math.floor(sim) % 12, f = sim - Math.floor(sim);
  const a = c.runnerGeo.attributes.position.array;
  c.runners.forEach((r, i) => {
    const p = f / r.pace;
    if (p < 1) { routePoint(p, tmp); a[i * 3] = tmp.x + r.jx; a[i * 3 + 1] = tmp.y + .12; a[i * 3 + 2] = tmp.z + r.jz; }
    else { const x = c.start.x + Math.cos(r.wa) * r.wd - .35, z = c.start.z + Math.sin(r.wa) * r.wd + .25; a[i * 3] = x; a[i * 3 + 1] = heightAt(x, z) + .12; a[i * 3 + 2] = z; }
  });
  c.runnerGeo.attributes.position.needsUpdate = true;
  return { hour: 8 + hour, min: Math.floor(f * 60) };
}
export function setPixel(px) { if (cache) cache.runnerMat.uniforms.uPx.value = px; }
export function setReveal(v) { if (cache) cache.uniforms.uReveal.value = v; }
export function getStart() { return cache.start.clone(); }
export function getChurch() { return cache.churchPos.clone(); }

// Symbole infini 3D (lemniscate) aux couleurs du logo
export function makeInfinity(q) {
  const g = new THREE.Group();
  class Lem extends THREE.Curve { getPoint(t, v = new THREE.Vector3()) { const a = t * Math.PI * 2, s = Math.sin(a), co = Math.cos(a), d = 1 + s * s; return v.set(2.2 * co / d, 2.2 * s * co / d, .45 * s); } }
  const curve = new Lem();
  const geo = new THREE.TubeGeometry(curve, q.low ? 240 : 420, .19, q.low ? 14 : 24, true);
  const stops = ['#0a4a2b', '#11603a', '#e7490e', '#f6b81c', '#e7490e', '#0a4a2b'].map(h => new THREE.Color(h));
  const cols = new Float32Array(geo.attributes.position.count * 3), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const t = uv.getX(i) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)), c = stops[k].clone().lerp(stops[k + 1], t - k); cols.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .25 });
  g.add(new THREE.Mesh(geo, mat));
  const dotGeo = new THREE.SphereGeometry(.13, 16, 12);
  const dots = [new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' })), new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: '#fff1c2' }))];
  dots.forEach(d => g.add(d));
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(.2, 24, 16), new THREE.MeshBasicMaterial({ color: '#f6b81c' })); sunBall.position.set(1.5, .85, -.7); g.add(sunBall);
  const mini = cache ? cache.church.clone() : null;
  if (false && mini) { mini.scale.setScalar(.9); mini.position.set(1.25, -.32, -.2); mini.rotation.y = -.6; g.add(mini); }
  g.add(new THREE.AmbientLight('#ffffff', .5));
  const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(3, 4, 5); g.add(key);
  const rim = new THREE.PointLight('#ff6a2b', 30, 12); rim.position.set(-3, -1, 2); g.add(rim);
  const fill = new THREE.PointLight('#8fbf9f', 18, 12); fill.position.set(3, -2, -2); g.add(fill);
  g.userData.step = (time) => {
    curve.getPoint((time * .07) % 1, dots[0].position); dots[0].position.z += .22;
    curve.getPoint((time * .07 + .04) % 1, dots[1].position); dots[1].position.z += .22;
  };
  return g;
}

// Jour / nuit (utilisé par le film d'ouverture) : 0 = nuit, 1 = plein jour
export function setDay(v) { if (!cache) return; cache.uniforms.uDay.value = v; (cache.lights || []).forEach(([l, base]) => { l.intensity = base * (.18 + .82 * v); }); }
// Coureurs : tous au village (f < 0) ou partis depuis f fraction d'heure
export function placeRunners(f) { stepWorld(f < 0 ? HOUR * .999 : HOUR * (1 + f)); }
