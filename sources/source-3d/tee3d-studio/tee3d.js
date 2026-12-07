/* ---------- T-shirt 3D « studio » ---------- */
// Maillage lisse (pack-tee.txt, généré par source-3d/pack2/teegeo2.py), côtes du col et liserés en tubes,
// impressions projetées devant / dos, tissu mat doux, t-shirt qui flotte au-dessus de son ombre.
async function teeGeometry() {
  const b64 = (await (await fetch('pack-tee.txt')).text()).trim(), bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const buf = u8.buffer, dv = new DataView(buf), nv = dv.getUint32(0, true), nf = dv.getUint32(4, true);
  const mn = [0, 1, 2].map(i => dv.getFloat32(8 + i * 4, true)), sc = [0, 1, 2].map(i => dv.getFloat32(20 + i * 4, true));
  const q = new Uint16Array(buf.slice(32, 32 + nv * 6)), pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) pos[i] = mn[i % 3] + q[i] * sc[i % 3];
  const off = 32 + nv * 6, big = nv >= 65536, bpi = big ? 4 : 2, raw = buf.slice(off, off + nf * 3 * bpi);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(big ? new Uint32Array(raw) : new Uint16Array(raw), 1)); g.computeVertexNormals();
  return g;
}
const GREEN = 0x062a16;
function clothMaterial(printF, printB, knit) {
  const m = new THREE.MeshPhysicalMaterial({ color: GREEN, roughness: .92, sheen: .7, sheenRoughness: .8, sheenColor: new THREE.Color(0x2a5a40), side: THREE.DoubleSide, envMapIntensity: .55 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { printF: { value: printF }, printB: { value: printB }, knit: { value: knit } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;\nvarying vec3 vNo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D printF; uniform sampler2D printB; uniform sampler2D knit;\nvarying vec3 vP; varying vec3 vNo;')
      .replace('#include <map_fragment>', `
vec3 n0 = normalize(vNo);
vec2 kuv = (abs(n0.x) > .55 ? vP.zy : vP.xy) * vec2(34., 44.);
float kn = texture2D(knit, kuv).r;
vec3 c = diffuseColor.rgb * (.93 + .12 * kn);
vec2 uvF = vec2((vP.x + .6) / 1.2, (vP.y + .55) / 1.3), uvB = vec2((-vP.x + .6) / 1.2, (vP.y + .55) / 1.3);
float inF = step(0., uvF.x) * step(uvF.x, 1.) * step(0., uvF.y) * step(uvF.y, 1.);
float outside = gl_FrontFacing ? 1. : 0.;
vec4 pf = texture2D(printF, uvF) * inF * smoothstep(.05, .3, n0.z) * step(0., vP.z) * outside;
vec4 pb = texture2D(printB, uvB) * inF * smoothstep(.05, .3, -n0.z) * step(vP.z, 0.) * outside;
c = mix(c, pf.rgb * (.95 + .06 * kn), pf.a);
c = mix(c, pb.rgb * (.95 + .06 * kn), pb.a);
c *= mix(.38, 1., outside);
diffuseColor.rgb = c;`);
  };
  return m;
}
function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 4, 128, 128, 128); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.45, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
}
function tee3d(ctx) {
  const panel = $('#pkTee'); if (!panel) return;
  let started = false;
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting && !started) { started = true; io.disconnect(); start().catch(e => { console.warn('t-shirt 3D', e); panel.classList.add('pk-fallback'); }); } }, { rootMargin: '300px 0px' });
  io.observe(panel);
  async function start() {
    const canvas = $('#teeCanvas');
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { panel.classList.add('pk-fallback'); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 50);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    // éclairage studio doux
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1a2a20, .45));
    const key = new THREE.DirectionalLight(0xfff6ec, 1.45); key.position.set(-2.2, 3, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, .55); fill.position.set(3, 1, 2.5); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffc89a, 1.3); rim.position.set(1.5, 2.5, -4); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xffffff, .8); rim2.position.set(-2.5, 1, -3); scene.add(rim2);

    const [geo, pF, pB, knit] = await Promise.all([teeGeometry(), loadTex('pack-print-front.webp'), loadTex('pack-print-back.webp'), loadTex('pack-knit.png', false)]);
    knit.wrapS = knit.wrapT = THREE.RepeatWrapping;
    const aniso = renderer.capabilities.getMaxAnisotropy(); [pF, pB].forEach(t => { t.anisotropy = aniso; });
    const tee = new THREE.Group(), shirt = new THREE.Group();
    shirt.add(new THREE.Mesh(geo, clothMaterial(pF, pB, knit)));
    // col côtelé + liserés orange (tubes lisses le long des bords)
    const V = a => a.map(p => new THREE.Vector3(...p));
    const ribMat = new THREE.MeshPhysicalMaterial({ color: 0x07301a, roughness: .9, sheen: .6, sheenRoughness: .8, sheenColor: new THREE.Color(0x2a5a40) });
    const orange = new THREE.MeshStandardMaterial({ color: 0xe0561a, roughness: .6, envMapIntensity: .5 });
    const tube = (pts, r, mat) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), pts.length * 2, r, 10, true), mat);
    const neck = V(teeEdges.neck);
    const outward = (p, k, dy) => { const d = new THREE.Vector3(p.x, 0, p.z).normalize(); return p.clone().addScaledVector(d, k).add(new THREE.Vector3(0, dy, 0)); };
    shirt.add(tube(neck.map(p => outward(p, .006, -.004)), .02, ribMat));
    shirt.add(tube(neck.map(p => outward(p, .018, .008)), .0068, orange));
    for (const k of ['sleeveR', 'sleeveL']) {
      const ring = V(teeEdges[k]), c = ring.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(ring.length);
      shirt.add(tube(ring.map(p => p.clone().sub(c).multiplyScalar(1.02).add(c)), .009, ribMat));
      const s = Math.sign(c.x), u = new THREE.Vector3(.93 - .42, .21 - .55, 0).normalize(); u.x *= s;
      shirt.add(tube(ring.map(p => p.clone().sub(c).multiplyScalar(1.045).add(c).addScaledVector(u, -.032)), .0062, orange));
    }
    tee.add(shirt);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .55), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.32; tee.add(shadow);
    scene.add(tee);

    let yaw = -.5, vel = 0, drag = null, idle = 0, goal = null, zoom = 0, zoomGoal = 0, side = 'front';
    const sideTxt = $('#pkSideTxt'), zoomBtn = $('#pkZoom');
    const setSide = sd => {
      side = sd; const base = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI; goal = base + (sd === 'back' ? Math.PI : 0); idle = 0;
      if (Math.abs(goal - yaw) > Math.PI) goal += goal > yaw ? -2 * Math.PI : 2 * Math.PI;
      sideTxt.textContent = sd === 'back' ? 'Dos' : 'Devant';
      $$('[data-side]', panel).forEach(b => { const on = b.dataset.side === sd; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    };
    $$('[data-side]', panel).forEach(b => b.addEventListener('click', () => setSide(b.dataset.side)));
    zoomBtn.addEventListener('click', () => {
      zoomGoal = zoomGoal ? 0 : 1; zoomBtn.setAttribute('aria-pressed', String(!!zoomGoal)); zoomBtn.setAttribute('aria-label', zoomGoal ? 'Dézoomer' : 'Zoomer sur le logo');
      if (zoomGoal) setSide(side);
    });
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, last: e.clientX, t: performance.now(), lock: e.pointerType === 'mouse' ? 'x' : null }; vel = 0; goal = null; });
    addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.lock) { const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y); if (dx + dy > 6) drag.lock = dx > dy ? 'x' : 'y'; }
      if (drag.lock !== 'x') return;
      const now = performance.now(), d = (e.clientX - drag.last) / Math.max(240, canvas.clientWidth) * 4.2;
      yaw += d; vel = d / Math.max(8, now - drag.t) * 16; drag.last = e.clientX; drag.t = now; idle = 0;
    }, { passive: true });
    addEventListener('pointerup', () => { if (drag) { const c = Math.cos(yaw); side = c >= 0 ? 'front' : 'back'; sideTxt.textContent = side === 'back' ? 'Dos' : 'Devant'; $$('[data-side]', panel).forEach(b => { const on = b.dataset.side === side; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); } drag = null; });
    addEventListener('pointercancel', () => { drag = null; });
    if (/[?&]pkdebug/.test(location.search)) window.__tee = { set(y, z) { yaw = y; vel = 0; idle = -1e9; goal = null; zoomGoal = zoom = z || 0; } };

    let visible = false, raf = 0, w = 0, h = 0, last = performance.now(), fitD = 6;
    const vio = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }, {});
    vio.observe(canvas);
    const look = new THREE.Vector3();
    function loop(now) {
      raf = 0; if (!visible || document.hidden) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now; idle += dt;
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (cw !== w || ch !== h) {
        w = cw; h = ch; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
        const t = Math.tan(THREE.MathUtils.degToRad(14)); fitD = Math.max(2.75 / .78 / (2 * t), 2.35 / .9 / (2 * t * cam.aspect));
      }
      if (goal !== null) { yaw += (goal - yaw) * (1 - Math.pow(.003, dt)); if (Math.abs(goal - yaw) < .002) { yaw = goal; goal = null; } }
      else if (!drag) { yaw += vel; vel *= Math.pow(.04, dt); if (idle > 3 && ctx.motion() && !zoomGoal) yaw += dt * .3 * Math.min(1, (idle - 3)); }
      zoom += (zoomGoal - zoom) * (1 - Math.pow(.01, dt));
      const t = now / 1000, mo = ctx.motion() ? 1 : 0, bob = Math.sin(t * 1.2) * .03 * mo;
      shirt.position.y = bob; shirt.rotation.z = Math.sin(t * .8) * .012 * mo;
      shadow.scale.setScalar(1 - bob * 2.5); shadow.material.opacity = .9 - bob * 4;
      tee.rotation.y = yaw;
      // zoom : la caméra se rapproche du logo de la face visible
      const lx = side === 'back' ? 0 : -.25 * Math.cos(yaw) * 0 + .25, ly = side === 'back' ? .3 : .45;
      look.set(zoom * (side === 'back' ? 0 : lx * Math.sign(Math.cos(yaw))), -.18 * (1 - zoom) + zoom * ly, 0);
      cam.position.set(look.x, look.y + .05, fitD * (1 - zoom * .58));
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
