// Rendu image par image du film d'ouverture (hors ligne, pour fabriquer film.mp4).
// Nuit -> aube -> 8 h : la boucle s'allume, le village se réveille, les 150 coureurs partent.
import * as THREE from 'three';
import { makeWorld, routePoint, setReveal, setDay, placeRunners, setPixel, getStart } from './world.js';

const W = 1280, H = 720;
const canvas = document.querySelector('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, .05, 300);
scene.add(makeWorld({ low: false })); setPixel(1.15);

// Ciel : dégradé nuit -> aube, étoiles, soleil qui se lève
const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { uDay: { value: 0 }, uSun: { value: new THREE.Vector3(.6, .05, -.8).normalize() } },
  vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
  fragmentShader: `uniform float uDay; uniform vec3 uSun; varying vec3 vD;
    float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
    void main(){
      float y=clamp(vD.y,-.2,1.);
      vec3 nightTop=vec3(.01,.025,.05), nightHor=vec3(.04,.08,.12);
      vec3 dayTop=vec3(.09,.2,.24), dayHor=vec3(1.,.55,.25);
      vec3 top=mix(nightTop,dayTop,uDay), hor=mix(nightHor,dayHor,smoothstep(0.,.8,uDay));
      vec3 col=mix(hor,top,smoothstep(-.02,.55,y));
      float s=max(dot(vD,normalize(uSun)),0.);
      col+=vec3(1.,.62,.25)*pow(s,6.)*.5*uDay + vec3(1.,.8,.5)*pow(s,40.)*.6*smoothstep(.2,.6,uDay);
      vec3 q=floor(vD*260.); float st=step(.9965,h(q))*smoothstep(.02,.3,y);
      col+=vec3(st)*(1.-smoothstep(.1,.55,uDay))*.9;
      gl_FragColor=vec4(col,1.);
    }`
}));
sky.renderOrder = -10; scene.add(sky);

const st = getStart(), V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = t => t * t * (3 - 2 * t), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t, a, b) => cl((t - a) / (b - a));
const church = st.clone().add(V(-.9, 0, .55));

function shot(t) {
  const P = new THREE.Vector3(), T = new THREE.Vector3();
  if (t < 3.3) { // A : survol nocturne vers le village
    const k = sm(seg(t, 0, 3.3));
    P.lerpVectors(V(-16, 3.2, 12), V(-3, 2.2, 6.5), k); T.lerpVectors(V(4, .6, -2), V(9, .8, -4), k);
  } else if (t < 6.6) { // B : la boucle s'allume, on la suit
    const k = sm(seg(t, 3.3, 6.6)), u = .30 + .32 * k;
    routePoint(u - .04, P).add(V(0, 2.5, 0)).add(V(2.2, 0, 2.8)); routePoint(u + .02, T);
  } else if (t < 9.9) { // C : le village et son clocher, les coureurs se rassemblent
    const k = sm(seg(t, 6.6, 9.9)), a = 2.1 + k * 1.5;
    P.set(church.x + Math.cos(a) * 3.6, church.y + 1.3 + k * .6, church.z + Math.sin(a) * 3.6); T.copy(church).add(V(.3, .55, -.2));
  } else { // D/E : on s'élève, toute la boucle, puis le départ
    const k = sm(seg(t, 9.9, 12.6)), k2 = sm(seg(t, 12.6, 15));
    const a = church.clone().add(V(Math.cos(3.6) * 3.6, 1.9, Math.sin(3.6) * 3.6));
    P.lerpVectors(a, V(-3, 21, 17), k); T.lerpVectors(church.clone().add(V(.3, .55, -.2)), V(1, 0, -.5), k);
    P.lerp(st.clone().add(V(-7, 8, 9)), k2 * .45); T.lerp(st, k2 * .3);
  }
  return [P, T];
}

window.renderAt = (t) => {
  const day = t < 3.3 ? .1 : t < 9.9 ? .1 + .63 * sm(seg(t, 3.3, 9.9)) : .73 + .27 * sm(seg(t, 9.9, 12.4));
  setDay(day); sky.material.uniforms.uDay.value = day;
  sky.material.uniforms.uSun.value.set(.6, -.05 + .25 * day, -.8).normalize();
  let rev = 0;
  if (t >= 3.3 && t < 6.6) { const k = sm(seg(t, 3.3, 6.6)), u = .30 + .32 * k; rev = Math.min(u + .07, (t - 3.3) / .5 * (u + .07)); }
  else if (t >= 6.6) rev = .69 + .31 * sm(seg(t, 6.6, 9.6));
  setReveal(rev);
  if (t < 12.55) placeRunners(-1); else placeRunners((t - 12.55) * .012);
  // pulsations de la boucle (uTime)
  const [P, T] = shot(t);
  camera.position.copy(P); camera.lookAt(T);
  // la scène 3D lit uTime via stepWorld ; on fixe le temps pour des images reproductibles
  scene.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.uTime) o.material.uniforms.uTime.value = t * 1.6; });
  renderer.render(scene, camera);
  return true;
};
window.ready = true;
