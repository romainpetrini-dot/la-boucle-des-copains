import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { init as initPages } from './pages.js';
import { formsOn, sendForm } from './netlify.js';
import { gformOn, gformUrl } from './gform.js';
import { makeWorld, stepWorld, setPixel, setReveal, routePoint, getStart, makeInfinity } from './world.js';

const C = window.EVENT_CONFIG, M = window.PREVIEW_MODEL;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, body = document.body;
const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)').matches, small = innerWidth < 760;
const low = coarse || small || (navigator.hardwareConcurrency || 8) <= 4;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };
let motion = !reducedMQ.matches && store.get('lbdc-motion') !== 'off';
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const fmt = n => n.toLocaleString('fr-FR');

/* ---------- Mouvement ---------- */
const motionBtn = $('#motionBtn');
function applyMotion() { root.classList.toggle('no-motion', !motion); motionBtn.textContent = 'Animations : ' + (motion ? 'actives' : 'réduites'); motionBtn.setAttribute('aria-pressed', String(!motion)); }
motionBtn.addEventListener('click', () => { motion = !motion; store.set('lbdc-motion', motion ? 'on' : 'off'); applyMotion(); });
applyMotion();


/* ---------- Démarrage du site ---------- */
let started = false, introStart = 0;
function startSite() { if (started) return; started = true; body.classList.add('ready'); introStart = performance.now(); }

/* ---------- Film d'ouverture : vidéo, son, textes et timing de la version validée ; rendu premium ---------- */
const film = $('#film'), video = $('#filmVideo'), linesBox = $('#filmLines'), soundBtn = $('#filmSound');
const script = [[0, ['Certains viennent', 'pour le défi.']], [3.3, ['D’autres pour', 'le plaisir', 'de partager.']], [6.6, ['Tous ont', 'une histoire', 'à écrire.']], [9.9, ['Et si la prochaine', 'était la tienne ?']]];
const END = 13.2; let scene = -1, filmRaf = 0, filmOpen = false, stallTimer = 0, closeTimer = 0, fadeTimer = 0;
function showScene(i) {
  // l'ancienne phrase sort entièrement avant que la nouvelle n'entre : aucun chevauchement
  const olds = $$('.fscene:not(.out)', linesBox); olds.forEach(o => { o.classList.add('out'); setTimeout(() => o.remove(), 500); });
  const el = document.createElement('div'); el.className = 'fscene';
  const h = document.createElement('h2'); h.setAttribute('aria-label', script[i][1].join(' '));
  const base = olds.length ? 340 : 120;
  script[i][1].forEach((t, n) => { const ln = document.createElement('span'); ln.className = 'ln'; const w = document.createElement('span'); w.className = 'w'; w.textContent = t; w.style.animationDelay = (base + n * 110) + 'ms'; ln.append(w); h.append(ln); });
  const rule = document.createElement('span'); rule.className = 'rule'; rule.style.animationDelay = base + 'ms';
  el.append(rule, h); linesBox.append(el);
}
function filmTick() {
  const t = video.currentTime;
  if (t >= END) { closeFilm(); return; }
  let i = 0; script.forEach((s, k) => { if (t >= s[0]) i = k; });
  if (i !== scene) { scene = i; showScene(i); }
  $('#filmProgress').style.width = Math.min(100, t / END * 100) + '%';
  filmRaf = requestAnimationFrame(filmTick);
}
let actx = null, gain = null, userMuted = false;
function ensureGraph() { // appelé uniquement pendant un geste (toucher/clic) : sinon le navigateur garderait le son coupé
  if (gain) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { actx = actx || new AC(); const go = () => { if (gain || actx.state !== 'running') return; const src = actx.createMediaElementSource(video); gain = actx.createGain(); gain.gain.value = 1; src.connect(gain).connect(actx.destination); };
    if (actx.state === 'running') go(); else actx.resume().then(go).catch(() => { }); } catch { }
}
function fadeOut(ms) { // courbe douce, sans à-coup ; s'arrête en silence avant la pause
  clearInterval(fadeTimer); cancelAnimationFrame(fadeRaf);
  if (gain && actx) { const t = actx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); const g0 = gain.gain.value, c = new Float32Array(64); for (let i = 0; i < 64; i++) c[i] = g0 * Math.pow(Math.cos(i / 63 * Math.PI / 2), 2); try { gain.gain.setValueCurveAtTime(c, t, ms / 1000); } catch { gain.gain.setTargetAtTime(0, t, ms / 1000 / 4.5); } return; }
  const v0 = video.volume, t0 = performance.now();
  const step = now => { const k = clamp((now - t0) / ms); try { video.volume = v0 * Math.pow(Math.cos(k * Math.PI / 2), 2); } catch { } if (k < 1) fadeRaf = requestAnimationFrame(step); };
  fadeRaf = requestAnimationFrame(step);
}
function resetLevel() { cancelAnimationFrame(fadeRaf); try { video.volume = 1; } catch { } if (gain && actx) { const t = actx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(1, t); } }
let fadeRaf = 0;
window.__lbdcNiveau = () => gain ? gain.gain.value : video.volume; // niveau sonore réel (contrôle)
function tapUI() { const tap = $('#filmTap'); const show = filmOpen && video.muted && !userMuted; if (show) { tap.classList.remove('bye'); tap.hidden = false; } else if (!tap.hidden && !tap.classList.contains('bye')) { tap.classList.add('bye'); setTimeout(() => { if (tap.classList.contains('bye')) { tap.hidden = true; tap.classList.remove('bye'); } }, 350); } }
function soundUI() { tapUI(); $('span', soundBtn).textContent = video.muted ? 'Activer le son' : 'Couper le son'; soundBtn.setAttribute('aria-pressed', String(!video.muted)); soundBtn.setAttribute('aria-label', video.muted ? 'Activer le son' : 'Couper le son'); }
// Une seule source sonore dans tout le site : la piste de film.mp4. Si le site est ouvert deux fois
// (deux onglets, ou un aperçu + la page en grand), seule la dernière copie qui lance le son reste audible.
const ID = Math.random().toString(36).slice(2);
let chan = null; try { chan = new BroadcastChannel('lbdc-film-son'); } catch { }
let myClaim = 0;
function claimSound() { myClaim = Date.now(); const m = ID + ':' + myClaim; try { chan && chan.postMessage(m); } catch { } try { localStorage.setItem('lbdc-film-son', m); } catch { } }
// la copie qui a lancé le son le plus récemment garde la main ; les autres se taisent
function yieldSound(other) { const [id, t] = (other || '').split(':'); if (!id || id === ID || video.muted) return; if (+t > myClaim || (+t === myClaim && id > ID)) { video.muted = true; soundUI(); } }
if (chan) chan.onmessage = e => yieldSound(String(e.data));
addEventListener('storage', e => { if (e.key === 'lbdc-film-son') yieldSound(e.newValue || ''); });
function unmute() { if (!filmOpen || !filmSeen) return; userMuted = false; ensureGraph(); video.muted = false; resetLevel(); claimSound(); if (video.paused) video.play().catch(() => { }); soundUI(); }
// Le film ne joue que s'il est réellement visible à l'écran (une copie cachée ou miniature reste muette et en pause).
let filmSeen = true;
try { new IntersectionObserver(e => { filmSeen = e[0].isIntersecting && e[0].intersectionRect.width > 240; if (!filmOpen) return; if (!filmSeen) { video.muted = true; video.pause(); soundUI(); } else if (video.paused && !document.hidden) video.play().catch(() => { }); }).observe(film); } catch { }
// Si le navigateur a bloqué le son, le tout premier geste sur la page l'active.
['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, e => { if (filmOpen && video.muted && !userMuted && !(e.target.closest && e.target.closest('#filmSkip,#filmSound'))) unmute(); }, { capture: true, passive: true }));
$('#filmTap').addEventListener('click', unmute);
async function openFilm(withSound) {
  filmOpen = true; scene = -1; clearTimeout(closeTimer); clearInterval(fadeTimer); video.pause(); resetLevel(); userMuted = false; linesBox.replaceChildren();
  film.classList.remove('leave', 'playing'); film.classList.add('on'); film.setAttribute('aria-hidden', 'false'); root.style.overflow = 'hidden';
  try { video.currentTime = 0; } catch { }
  const tiny = innerWidth < 300 || innerHeight < 300 || document.hidden;
  video.muted = !withSound || tiny; video.volume = 1;
  if (!video.muted) claimSound();
  try { await video.play(); } catch { video.muted = true; try { await video.play(); } catch { closeFilm(); return; } }
  void film.offsetWidth; film.classList.add('playing');
  soundUI(); cancelAnimationFrame(filmRaf); filmTick();
  clearTimeout(stallTimer); stallTimer = setTimeout(() => { if (filmOpen && video.currentTime < .2) closeFilm(); }, 15000);
}
function closeFilm() {
  if (!filmOpen) return; filmOpen = false; cancelAnimationFrame(filmRaf); clearTimeout(stallTimer); clearInterval(fadeTimer);
  const smooth = motion;
  if (!started) scrollTo(0, 0);
  root.style.overflow = '';
  if (smooth) body.classList.add('after-film');
  film.classList.add('leave'); startSite();
  // la musique s'éteint en douceur, au rythme de l'image
  const left = (video.duration || 15.2) - video.currentTime, FADE = Math.round(clamp(left - .1, 1.6, 3) * 1000); fadeOut(FADE); tapUI();
  setTimeout(() => { film.classList.remove('on', 'leave', 'playing'); film.setAttribute('aria-hidden', 'true'); linesBox.replaceChildren(); }, smooth ? 1900 : 0);
  closeTimer = setTimeout(() => { video.pause(); resetLevel(); }, FADE + 150);
  setTimeout(() => body.classList.remove('after-film'), 3200);
}
$('#filmSkip').addEventListener('click', () => { if (!video.muted) ensureGraph(); closeFilm(); });
soundBtn.addEventListener('click', () => { if (video.muted) unmute(); else { userMuted = true; video.muted = true; soundUI(); } });
video.addEventListener('ended', () => { if (filmOpen) closeFilm(); }); video.addEventListener('error', () => filmOpen && closeFilm());
addEventListener('keydown', e => { if (e.key === 'Escape' && filmOpen) closeFilm(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && filmOpen) video.pause(); else if (filmOpen && filmSeen) video.play().catch(() => { }); });
$('#replayFilm').addEventListener('click', () => { ensureGraph(); openFilm(true); });
if (!motion || (location.hash && !/^#(accueil)?$/.test(location.hash))) { video.preload = 'none'; requestAnimationFrame(startSite); }
else openFilm(true);

/* ---------- En-tête, progression, menu ---------- */
const header = $('header'), progress = $('#progress'), menuBtn = $('#menuBtn'), mnav = $('#mobileNav');
menuBtn.addEventListener('click', () => { const o = menuBtn.getAttribute('aria-expanded') !== 'true'; menuBtn.setAttribute('aria-expanded', String(o)); mnav.hidden = !o; body.style.overflow = o ? 'hidden' : ''; });
mnav.addEventListener('click', e => { if (e.target.closest('a')) { menuBtn.setAttribute('aria-expanded', 'false'); mnav.hidden = true; body.style.overflow = ''; } });
const navLinks = $$('header nav a');
function checkNav() { root.classList.remove('nav-compact'); const nav = $('header nav'); if (getComputedStyle(nav).display === 'none') return; const last = $('.head-cta').getBoundingClientRect(), brand = $('.brand').getBoundingClientRect(), n = nav.getBoundingClientRect(); if (last.right > innerWidth - 4 || n.left < brand.right + 8 || nav.scrollWidth > nav.clientWidth + 1) root.classList.add('nav-compact'); }
checkNav(); addEventListener('resize', checkNav); document.fonts && document.fonts.ready.then(checkNav);
const revIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); revIO.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
$$('.reveal').forEach(el => revIO.observe(el));

/* ---------- Invitation à défiler ---------- */
(() => {
  const hint = $('.scroll-hint'); if (!hint) return;
  const upd = () => hint.classList.toggle('gone', scrollY > 60);
  addEventListener('scroll', upd, { passive: true }); upd();
  hint.addEventListener('click', () => scrollBy({ top: innerHeight * .9, behavior: motion ? 'smooth' : 'auto' }));
})();

/* ---------- Compte à rebours à volets ---------- */
const startAt = new Date(C.startAt).getTime(), endAt = new Date(C.endAt).getTime();
const units = { d: 3, h: 2, m: 2, s: 2 };
Object.entries(units).forEach(([u, n]) => { $(`[data-u="${u}"]`).innerHTML = '<span class="fd"><b>0</b></span>'.repeat(n); });
function tickCountdown() {
  let diff = Math.max(0, startAt - Date.now());
  const v = { d: Math.floor(diff / 864e5), h: Math.floor(diff / 36e5) % 24, m: Math.floor(diff / 6e4) % 60, s: Math.floor(diff / 1e3) % 60 };
  Object.entries(units).forEach(([u, n]) => {
    const str = String(v[u]).padStart(n, '0').slice(-n);
    $$(`[data-u="${u}"] .fd`).forEach((el, i) => { const b = el.firstChild; if (b.textContent !== str[i]) { b.textContent = str[i]; if (motion) { el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); } } });
  });
  $('#countdown').setAttribute('aria-label', Date.now() >= endAt ? 'La première édition a eu lieu' : `Départ dans ${v.d} jours, ${v.h} heures et ${v.m} minutes`);
}
tickCountdown(); setInterval(tickCountdown, 1000);

/* ---------- Cadran des 12 départs ---------- */
(() => {
  const svg = $('#dial'); let h = '';
  h += '<circle cx="200" cy="200" r="182" fill="#fff"/><circle cx="200" cy="200" r="150" fill="none" stroke="#e8e4d8" stroke-width="22"/>';
  h += '<circle id="dialArc" cx="200" cy="200" r="150" fill="none" stroke="#e7490e" stroke-width="22" stroke-linecap="round" pathLength="12" stroke-dasharray="0 12" transform="rotate(-90 200 200)"/>';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2, x = 200 + Math.cos(a) * 150, y = 200 + Math.sin(a) * 150, lx = 200 + Math.cos(a) * 112, ly = 200 + Math.sin(a) * 112;
    h += `<circle class="dt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#01381e" stroke="#fff" stroke-width="3"/><text x="${lx.toFixed(1)}" y="${(ly + 6).toFixed(1)}" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="20" fill="#01381e">${8 + i} h</text>`;
  }
  svg.innerHTML = h;
  const arc = $('#dialArc'), dots = $$('.dt', svg); let k = 0;
  function show(i) {
    arc.setAttribute('stroke-dasharray', `${Math.min(i + 1, 12)} 12`);
    dots.forEach((d, j) => d.setAttribute('fill', j <= i ? '#e7490e' : '#01381e'));
    $('#dialHour').textContent = i < 12 ? (8 + i) + ' h' : '20 h';
    $('#dialLabel').textContent = i === 0 ? '1er départ' : i < 11 ? `${i + 1}e départ` : i === 11 ? 'Dernier départ' : 'Fin du défi';
  }
  show(11);
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting && motion) { k = 0; clearInterval(svg._t); svg._t = setInterval(() => { show(k); k = (k + 1) % 14; if (k === 0) k = 0; }, 900); } else clearInterval(svg._t); }, { threshold: .4 });
  io.observe(svg);
})();

/* ---------- Simulateur ---------- */
const pace = $('#pace'), fat = $('#fat'), goal = $('#goal');
function fill(r) { r.style.setProperty('--v', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); }
// Toutes les barres de réglage : la partie orange suit toujours le curseur (au chargement et à chaque mouvement)
$$('input[type=range]').forEach(r => { fill(r); r.addEventListener('input', () => fill(r)); });
function hm(mins) { const h = Math.floor(mins / 60), m = Math.round(mins % 60); return `${h} h ${String(m).padStart(2, '0')}`; }
let plan = {};
function compute() {
  const p = +pace.value, f = +fat.value, g = +goal.value;
  $('#oPace').textContent = p; $('#oFat').textContent = String(f).replace('.', ','); $('#oGoal').textContent = g; $('#oGoal').nextSibling.textContent = g > 1 ? ' boucles' : ' boucle';
  [pace, fat, goal].forEach(fill);
  let done = 0, lateAt = -1; const times = [];
  for (let i = 0; i < 12; i++) { const t = p + f * i; times.push(t); if (i < g) { if (t <= 60 && lateAt < 0) done++; else if (lateAt < 0) lateAt = i; } }
  const endMin = done ? 8 * 60 + (done - 1) * 60 + times[done - 1] : 0;
  $('#kLoops').textContent = done; $('#kKm').textContent = fmt(Math.round(done * (M.distanceKm || 6))); $('#kDplus').textContent = fmt(done * (M.dplus || 130)); $('#kEnd').textContent = done ? hm(endMin) : '—';
  $('#hours').innerHTML = times.map((t, i) => {
    const cls = i < done ? '' : i === lateAt ? 'late' : 'off';
    const run = i < done ? t / 60 * 100 : i === lateAt ? 100 : 0, rest = i < done ? (60 - t) / 60 * 100 : 0;
    const label = small ? `${8 + i}` : `${8 + i} h`;
    return `<div class="hcol ${cls}" title="${8 + i} h : ${i < done ? Math.round(t) + ' min de course, ' + Math.round(60 - t) + ' min de pause' : i === lateAt ? 'hors délai' : 'hors objectif'}"><div class="hbar"><div class="r" style="height:${run}%;${i === lateAt ? 'background:repeating-linear-gradient(45deg,#f6b81c 0 6px,#e7490e 6px 12px)' : ''}"></div><div class="p" style="height:${rest}%"></div></div><small>${label}</small></div>`;
  }).join('');
  let msg;
  if (lateAt >= 0) msg = `À ce rythme, ta boucle n° ${lateAt + 1} prendrait environ ${Math.round(times[lateAt])} min : trop tard pour le départ suivant. Tu bouclerais ${done} boucle${done > 1 ? 's' : ''}. Pars un peu plus doucement ou mise sur l’endurance !`;
  else if (g === 1) msg = 'Une boucle pour goûter au format : c’est déjà une belle aventure.';
  else { const minRest = Math.round(Math.min(...times.slice(0, g - 1).map(t => 60 - t))); msg = g === 12 ? `Les 12 boucles ! Ta pause la plus courte serait d’environ ${minRest} min. Respect.` : `Objectif tenu : ${g} boucles, avec au moins ${minRest} min de pause avant chaque départ.`; }
  $('#verdict').textContent = msg;
  plan = { done, g, km: Math.round(done * (M.distanceKm || 6)), dplus: done * (M.dplus || 130) };
  window.__lbdcPlan = { done, g, lateAt, times, p, f }; dispatchEvent(new CustomEvent('lbdc:plan'));
}
[pace, fat, goal].forEach(r => r.addEventListener('input', compute));
$$('.presets button').forEach(b => b.addEventListener('click', () => { const [a, f, g] = b.dataset.p.split(','); pace.value = a; fat.value = f; goal.value = g; compute(); }));
compute();

/* ---------- Carte défi ---------- */
const logoImg = new Image(); logoImg.src = 'logo-512.webp';
async function makeCard() {
  try { await Promise.all([document.fonts.load('900 120px "Barlow Condensed"'), document.fonts.load('700 40px "DM Sans"'), logoImg.decode()]); } catch { }
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#01381e'); g.addColorStop(1, '#01150c'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(143,191,159,.13)'; x.lineWidth = 2;
  for (let k = 0; k < 22; k++) { x.beginPath(); for (let i = 0; i <= 60; i++) { const px = i / 60 * W, py = 120 + k * 58 + Math.sin(i * .21 + k * .7) * 26 + Math.sin(i * .07 - k) * 18; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  const sun = x.createRadialGradient(W * .8, 60, 0, W * .8, 60, 520); sun.addColorStop(0, 'rgba(246,184,28,.45)'); sun.addColorStop(1, 'rgba(246,184,28,0)'); x.fillStyle = sun; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff'; x.beginPath(); x.arc(150, 150, 92, 0, 7); x.fill();
  try { x.save(); x.beginPath(); x.arc(150, 150, 86, 0, Math.PI * 2); x.clip(); x.drawImage(logoImg, 150 - 84, 150 - 84, 168, 168); x.restore(); } catch { }
  x.textAlign = 'left'; x.fillStyle = '#8fbf9f'; x.font = '700 34px "DM Sans",sans-serif'; x.fillText('La Boucle des Copains', 270, 140);
  x.fillStyle = '#fff'; x.font = '600 30px "DM Sans",sans-serif'; x.fillText('Défi 12 h · Saint-Georges-d’Espéranche', 270, 186);
  const cx = W / 2, cy = 640, R = 300;
  for (let i = 0; i < 12; i++) { const a0 = -Math.PI / 2 + i * Math.PI / 6 + .04, a1 = a0 + Math.PI / 6 - .08; x.beginPath(); x.arc(cx, cy, R, a0, a1); x.lineWidth = 46; x.lineCap = 'round'; x.strokeStyle = i < plan.done ? (i % 2 ? '#ff6a2b' : '#e7490e') : 'rgba(255,255,255,.12)'; x.stroke(); }
  x.textAlign = 'center'; x.fillStyle = '#f6b81c'; x.font = '800 44px "Barlow Condensed",sans-serif';
  const name = ($('#cardName').value || '').trim().slice(0, 18);
  x.fillText(name ? `LE DÉFI DE ${name.toUpperCase()}` : 'MON DÉFI', cx, cy - 150);
  x.fillStyle = '#fff'; x.font = '900 300px "Barlow Condensed",sans-serif'; x.fillText(String(plan.done), cx, cy + 95);
  x.font = '800 56px "Barlow Condensed",sans-serif'; x.fillText(plan.done > 1 ? 'BOUCLES' : 'BOUCLE', cx, cy + 165);
  x.font = '800 64px "Barlow Condensed",sans-serif'; x.fillStyle = '#ff6a2b'; x.fillText(`≈ ${fmt(plan.km)} KM · ≈ ${fmt(plan.dplus)} M D+`, cx, 1065);
  x.fillStyle = '#fff'; x.font = '700 38px "DM Sans",sans-serif'; x.fillText('Samedi 15 mai 2027 · 8 h – 20 h', cx, 1135);
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '600 30px "DM Sans",sans-serif'; x.fillText('Une boucle. Chaque heure. Jusqu’au bout.', cx, 1250);
  x.fillStyle = '#e7490e'; x.fillRect(0, H - 14, W, 14);
  const img = $('#cardImg'); img.src = cv.toDataURL('image/jpeg', .9); img.hidden = false; $('#cardEmpty').hidden = true; $('.card-out').classList.add('has-card');
  cardBlob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92));
  $('#shareRow').hidden = false;
  $('#cardStatus').textContent = 'Carte prête ! Partage-la ou enregistre-la avec les boutons ci-dessus.';
}
$('#makeCard').addEventListener('click', makeCard);
/* Partage / enregistrement de la carte :
   1) partage natif du téléphone (Instagram, WhatsApp, pellicule…) quand le navigateur le permet ;
   2) sinon, enregistrement par la plateforme Claude quand le site est vu dans Claude (sur iPhone, ouvre le menu de partage) ;
   3) sinon, téléchargement classique ; en dernier recours, appui long / clic droit sur l'image. */
let cardBlob = null;
const dlReady = (window.claude && typeof window.claude.use === 'function') ? Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))]) : Promise.resolve(null);
const cardName = () => 'carte-defi-la-boucle-des-copains-' + (plan.done || 0) + '-boucles.jpg';
const shareText = () => `Mon objectif à La Boucle des Copains : ${plan.done} boucle${plan.done > 1 ? 's' : ''}, soit environ ${plan.km} km. Rendez-vous le samedi 15 mai 2027 à Saint-Georges-d’Espéranche. Qui vient avec moi ?`;
const cardStatus = t => { $('#cardStatus').textContent = t; };
async function saveCard() {
  if (!cardBlob) await makeCard();
  const dl = await dlReady;
  if (dl) {
    try { await dl.save({ filename: cardName(), data: cardBlob }); cardStatus('C’est fait ! Ta carte est enregistrée (sur iPhone, choisis « Enregistrer l’image » ou Instagram dans le menu).'); return; }
    catch (e) { if (e && e.code === 'declined') { cardStatus('Enregistrement annulé.'); return; } if (e && e.code === 'rate_limited') { cardStatus('Un instant, puis réessaie.'); return; } }
  }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(cardBlob); a.download = cardName(); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    cardStatus('Téléchargement lancé. Si rien ne se passe : appui long (mobile) ou clic droit (ordinateur) sur l’image.');
  } catch { cardStatus('Appui long (mobile) ou clic droit (ordinateur) sur l’image pour l’enregistrer.'); }
}
async function shareCard() {
  if (!cardBlob) await makeCard();
  const file = new File([cardBlob], cardName(), { type: 'image/jpeg' });
  if (navigator.canShare && navigator.share) {
    let can = false; try { can = navigator.canShare({ files: [file] }); } catch { }
    if (can) {
      try { await navigator.share({ files: [file], text: shareText() }); cardStatus('Carte partagée. Bonne boucle !'); return; }
      catch (e) { if (e && e.name === 'AbortError') { cardStatus(''); return; } }
    }
  }
  await saveCard();
}
$('#shareCard').addEventListener('click', shareCard);
$('#saveCard').addEventListener('click', saveCard);
// La carte se met à jour toute seule quand on change les réglages, pour être prête à partager.
let regen = 0; ['#pace', '#fat', '#goal', '#cardName'].forEach(sel => $(sel).addEventListener('input', () => { if (!$('#cardImg').hidden) { clearTimeout(regen); regen = setTimeout(makeCard, 350); } }));
$('#copyMsg').addEventListener('click', async () => {
  const t = `Mon objectif à La Boucle des Copains : ${plan.done} boucle${plan.done > 1 ? 's' : ''}, soit environ ${plan.km} km. Rendez-vous le samedi 15 mai 2027 à Saint-Georges-d’Espéranche. Qui vient avec moi ?`;
  try { await navigator.clipboard.writeText(t); $('#cardStatus').textContent = 'Message copié, colle-le où tu veux.'; } catch { $('#cardStatus').textContent = t; }
});

/* ---------- Calendrier et mails ---------- */
const MAIL = 'laboucledescopains@hotmail.com';
const inClaude = !!(window.claude && typeof window.claude.use === 'function');
if (inClaude) document.documentElement.classList.add('in-claude');
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
// Encodage strict (%20 pour les espaces, jamais de « + ») : compris par toutes les messageries et tous les agendas
const qs = o => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
(() => {
  const utc = v => new Date(v).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const loc = `${C.venue.name}, ${C.location} 38790`, desc = 'La Boucle des Copains, défi 12 h. 12 départs de 8 h à 19 h, fin à 20 h (heure de Paris). Infos : ' + MAIL;
  $('#gCal').href = 'https://calendar.google.com/calendar/render?' + qs({ action: 'TEMPLATE', text: 'La Boucle des Copains', dates: `${utc(C.startAt)}/${utc(C.endAt)}`, ctz: 'Europe/Paris', location: loc, details: desc });
  const op = qs({ path: '/calendar/action/compose', rru: 'addevent', subject: 'La Boucle des Copains', startdt: new Date(C.startAt).toISOString(), enddt: new Date(C.endAt).toISOString(), allday: 'false', location: loc, body: desc });
  if (isIOS) {
    const ics = $('#icsLink'); ics.parentNode.prepend(ics); ics.classList.add('opt-main'); ics.removeAttribute('download');
    $('#icsHint').textContent = 'Recommandé sur iPhone : s’ouvre dans Calendrier, touche « Ajouter »';
  }
  // Dans l'aperçu Claude, le lien direct vers le .ics afficherait le texte brut : on passe par l'enregistrement de fichier de Claude,
  // qui remet un vrai fichier calendrier à l'iPhone (Calendrier propose alors « Ajouter »).
  $('#icsLink').addEventListener('click', async e => {
    if (!inClaude) return; // site en ligne : lien natif (fichier servi en text/calendar)
    e.preventDefault();
    const note = $('#calNote');
    try {
      const text = await (await fetch('la-boucle-2027.ics', { cache: 'no-store' })).text();
      const dl = await dlReady;
      if (!dl) throw new Error('indisponible');
      await dl.save({ filename: 'la-boucle-des-copains-2027.ics', data: new Blob([text], { type: 'text/calendar' }) });
      note.textContent = isIOS ? 'Fichier remis à l’iPhone : touche-le (ou « Ouvrir dans Calendrier »), puis « Ajouter ». Si rien ne s’ouvre, choisis Google Agenda.' : 'Fichier calendrier enregistré : ouvre-le pour ajouter l’événement.';
    } catch {
      note.textContent = 'L’aperçu Claude a bloqué le fichier calendrier : choisis Google Agenda (fonctionne aussi sur iPhone). Sur le site en ligne, Apple Calendrier s’ouvre directement.';
    }
  });
  $('#oCal').href = 'https://outlook.live.com/calendar/0/deeplink/compose?' + op; $('#mCal').href = 'https://outlook.office.com/calendar/0/deeplink/compose?' + op;
  $('#calNote').textContent = inClaude
    ? 'Apple Calendrier : l’aperçu Claude te remet le fichier de l’événement, ouvre-le puis touche « Ajouter ». Google Agenda marche aussi sur iPhone.'
    : (isIOS ? 'Apple Calendrier affiche l’événement : touche « Ajouter » en haut à droite.' : 'Le fichier .ics s’ouvre avec le calendrier de ton appareil ; confirme l’ajout.');
})();
function openSheet(d) { if (typeof d.showModal === 'function') { d.showModal(); } else d.setAttribute('open', ''); }
$$('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
$('#calBtn').addEventListener('click', () => openSheet($('#calDialog')));

// Mails pré-rédigés : la personne complète les [crochets], signe et envoie.
const MAILS = {
  inscriptions: {
    title: 'Être prévenu de l’ouverture des inscriptions',
    subject: 'Prévenez-moi à l’ouverture des inscriptions',
    body: `Bonjour l’équipe de La Boucle des Copains,

Je souhaite être prévenu(e) dès l’ouverture des inscriptions pour le Défi 12 h du samedi 15 mai 2027 à Saint-Georges-d’Espéranche.

Mon objectif, si je le connais déjà : [nombre de boucles]
Je viendrai peut-être avec : [prénoms des copains, facultatif]

Merci et à bientôt sur la ligne de départ !

[Prénom Nom]`
  },
  benevole: {
    title: 'Devenir bénévole',
    subject: 'Je souhaite devenir bénévole pour La Boucle des Copains',
    body: `Bonjour l’équipe de La Boucle des Copains,

Je serais ravi(e) de donner un coup de main pour la première édition, le samedi 15 mai 2027 à Saint-Georges-d’Espéranche.

Mes disponibilités le jour J : [toute la journée / matin / après-midi / soirée]
Ce que j’aimerais faire : [accueil, ravitaillement, parcours, logistique, buvette… ou là où vous avez besoin]
Je peux aussi aider avant l’événement : [oui / non]
Mon téléphone : [numéro]

Hâte de vivre cette aventure avec vous !

[Prénom Nom]`
  },
  partenaire: {
    title: 'Devenir partenaire',
    subject: 'Proposition de partenariat avec La Boucle des Copains',
    body: `Bonjour,

Je représente [nom de l’entreprise ou du commerce], [activité], à [commune].

Nous aimerions soutenir la première édition de La Boucle des Copains, le samedi 15 mai 2027 à Saint-Georges-d’Espéranche.

Ce que nous pourrions apporter : [soutien financier, produits, lots, matériel, services…]
Ce qui nous intéresserait en retour : [visibilité, dossards, présence au village…]

Pouvons-nous en parler ? Vous pouvez me joindre au [téléphone].

Bien cordialement,

[Prénom Nom]
[Fonction]`
  },
  tshirt: {
    title: 'Commander un t-shirt',
    subject: 'Commande de t-shirt 1re édition',
    body: `Bonjour l’équipe de La Boucle des Copains,

J’aimerais commander un ou plusieurs t-shirts de la 1re édition (en plus de mon pack, ou pour soutenir l’association).

Nombre : [nombre]
Taille(s) : [S / M / L / XL]
Je suis inscrit(e) au Défi 12 h : [oui / non / pas encore]

Merci de me dire comment faire et le prix.

[Prénom Nom]`
  },
  question: {
    title: 'Écrire aux organisateurs',
    subject: 'Une question sur La Boucle des Copains',
    body: `Bonjour l’équipe de La Boucle des Copains,

J’ai une question au sujet du Défi 12 h du samedi 15 mai 2027 :

[ta question]

Merci d’avance pour votre réponse !

[Prénom Nom]`
  }
};
let mailKind = 'question';
function mailLinks() {
  const m = MAILS[mailKind], sub = $('#mailSubjectInput').value, body = $('#mailBody').value.replace(/\r?\n/g, '\r\n');
  $('#mailApp').href = `mailto:${MAIL}?${qs({ subject: sub, body })}`;
  $('#mailGmail').href = 'https://mail.google.com/mail/?' + qs({ view: 'cm', fs: '1', to: MAIL, su: sub, body });
  $('#mailOutlook').href = 'https://outlook.live.com/mail/0/deeplink/compose?' + qs({ to: MAIL, subject: sub, body });
}
// Sur téléphone, chaque bouton mail est un VRAI lien mailto déjà rempli (objet + message) : c'est le toucher de la personne
// qui l'ouvre, sans script intermédiaire, ce qui laisse l'iPhone passer directement à l'app Mail, y compris dans l'aperçu Claude.
const directSend = formsOn(inClaude);
const mobileMail = (isIOS || isAndroid) && !directSend;
const mailtoFor = kind => { const m = MAILS[kind] || MAILS.question; return `mailto:${MAIL}?${qs({ subject: m.subject, body: m.body.replace(/\r?\n/g, '\r\n') })}`; };
function prepareMailLinks() {
  if (gformOn()) {
    // chaque bouton devient un vrai lien vers le formulaire Google (ouvert par le toucher de la personne : jamais bloqué)
    $$('[data-kind]').forEach(el => {
      if (el.closest('#mailDialog')) return;
      let a = el;
      if (el.tagName !== 'A') { a = document.createElement('a'); a.className = el.className; a.dataset.kind = el.dataset.kind; a.innerHTML = el.innerHTML; el.replaceWith(a); }
      a.href = gformUrl(a.dataset.kind); a.target = '_blank'; a.rel = 'noopener'; a.dataset.gform = '1';
    });
    $$('a[href^="mailto:"]').forEach(a => { if (a.closest('#mailDialog')) return; a.href = gformUrl('question'); a.target = '_blank'; a.rel = 'noopener'; a.dataset.gform = '1'; });
    return;
  }
  if (!mobileMail) return;
  $$('[data-kind]').forEach(el => {
    if (el.closest('#mailDialog')) return;
    let a = el;
    if (el.tagName !== 'A') { a = document.createElement('a'); a.className = el.className; a.dataset.kind = el.dataset.kind; a.innerHTML = el.innerHTML; el.replaceWith(a); }
    a.href = mailtoFor(a.dataset.kind);
    if (inClaude) { a.target = '_blank'; a.rel = 'noopener'; } else a.removeAttribute('target');
  });
}
// Si l'app Mail ne s'est pas ouverte (la page n'a pas été quittée), on propose les autres moyens, sans rien imposer
function watchMailOpen(kind) {
  let left = false; const mark = () => { left = true; };
  addEventListener('blur', mark, { once: true }); addEventListener('pagehide', mark, { once: true });
  const vis = () => { if (document.hidden) left = true; }; document.addEventListener('visibilitychange', vis);
  setTimeout(() => {
    removeEventListener('blur', mark); removeEventListener('pagehide', mark); document.removeEventListener('visibilitychange', vis);
    if (left) return;
    let t = $('#mailToast');
    if (!t) { t = document.createElement('div'); t.id = 'mailToast'; t.className = 'mail-toast'; t.setAttribute('role', 'status'); t.innerHTML = '<span>Mail ne s’est pas ouvert ?</span><button type="button">Autres options</button><button type="button" class="x" aria-label="Fermer">×</button>'; document.body.append(t); }
    const [opt, x] = t.querySelectorAll('button');
    opt.onclick = () => { t.classList.remove('on'); openMail(kind); }; x.onclick = () => t.classList.remove('on');
    t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 9000);
  }, 2200);
}
function openMail(kind) {
  mailKind = MAILS[kind] ? kind : 'question'; const m = MAILS[mailKind];
  $('#mailTitle').textContent = m.title; $('#mailSubjectInput').value = m.subject; $('#mailBody').value = m.body;
  mailLinks();
  if (isIOS) { $('#mailApp b').textContent = 'App Mail (iPhone)'; $('#mailApp span').textContent = 'Le message s’ouvre prêt à envoyer'; }
  $('#mailStatus').textContent = inClaude ? 'Dans cet aperçu Claude, l’app Mail peut ne pas s’ouvrir : utilise Gmail, Outlook, ou copie le message. Sur le site en ligne, le bouton ouvre directement Mail.' : '';
  const direct = directSend, vous = mailKind === 'partenaire';
  $('#mailDirect').hidden = !direct; $('#mailOrLabel').textContent = direct ? (vous ? 'Ou avec votre messagerie :' : 'Ou avec ta messagerie :') : 'Envoyer avec :';
  if (direct) {
    $('#mdName').previousElementSibling.textContent = vous ? 'Votre nom' : 'Ton nom'; $('#mdEmail').previousElementSibling.textContent = vous ? 'Votre e-mail' : 'Ton e-mail';
    $('#mdStatus').textContent = vous ? 'Votre message arrive directement chez les organisateurs.' : 'Ton message arrive directement chez les organisateurs.';
    $('#mdSend').disabled = false; $('#mdSend').textContent = 'Envoyer le message';
  }
  openSheet($('#mailDialog'));
}
prepareMailLinks();
// Envoi direct depuis le site hébergé (Netlify Forms), sans passer par la messagerie du visiteur
$('#mdSend').addEventListener('click', async () => {
  const st = $('#mdStatus'), name = $('#mdName').value.trim(), email = $('#mdEmail').value.trim(), body = $('#mailBody').value.trim(), btn = $('#mdSend');
  if (!name) { st.textContent = mailKind === 'partenaire' ? 'Indiquez votre nom.' : 'Indique ton nom.'; $('#mdName').focus(); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { st.textContent = 'Vérifie l’adresse e-mail.'; $('#mdEmail').focus(); return; }
  if (/\[[^\]\n]{2,}\]/.test(body)) { st.textContent = mailKind === 'partenaire' ? 'Complétez ou supprimez les [crochets] du message avant d’envoyer.' : 'Complète ou supprime les [crochets] du message avant d’envoyer.'; $('#mailBody').focus(); return; }
  btn.disabled = true; btn.textContent = 'Envoi…';
  const vous = mailKind === 'partenaire';
  const ok = await sendForm(vous ? 'partenaire' : 'question', { motif: MAILS[mailKind].title, nom: name, email, objet: $('#mailSubjectInput').value.trim(), message: body });
  if (ok) { btn.textContent = 'Envoyé ✓'; st.textContent = vous ? `Message envoyé ! Nous vous répondrons à ${email}.` : `Message envoyé ! On te répond à ${email}.`; }
  else { btn.disabled = false; btn.textContent = 'Envoyer le message'; st.textContent = 'L’envoi n’a pas marché. Utilise ta messagerie ci-dessous, ou réessaie dans un instant.'; }
});
$('#mailBody').addEventListener('input', mailLinks); $('#mailSubjectInput').addEventListener('input', mailLinks);
// Tous les liens mail du site ouvrent la fenêtre avec le bon message
document.addEventListener('click', e => {
  if (!e.target.closest) return;
  if (e.target.closest('[data-gform]')) return; // lien direct vers le formulaire Google
  const k = e.target.closest('[data-kind]');
  if (k && gformOn() && !k.closest('#mailDialog')) { e.preventDefault(); window.open(gformUrl(k.dataset.kind), '_blank', 'noopener'); return; }
  if (k && !k.closest('#mailDialog')) { if (mobileMail && k.tagName === 'A' && k.href.includes('subject=')) { watchMailOpen(k.dataset.kind); return; } e.preventDefault(); openMail(k.dataset.kind); return; }
  const a = e.target.closest('a[href^="mailto:"]');
  if (a && !a.closest('#mailDialog')) { if (mobileMail) { a.href = mailtoFor('question'); if (inClaude) a.target = '_blank'; watchMailOpen('question'); return; } e.preventDefault(); openMail('question'); }
});
async function copyText(text, field, okMsg) {
  try { await navigator.clipboard.writeText(text); $('#mailStatus').textContent = okMsg; }
  catch { field.focus(); field.select(); try { document.execCommand('copy'); $('#mailStatus').textContent = okMsg; } catch { $('#mailStatus').textContent = 'Texte sélectionné : copie-le (Ctrl+C ou appui long).'; } }
}
$('#copyAddr').addEventListener('click', () => copyText(MAIL, $('#mailAddr'), 'Adresse copiée : colle-la dans ta messagerie.'));
$('#copyBody').addEventListener('click', () => copyText($('#mailSubjectInput').value + '\n\n' + $('#mailBody').value, $('#mailBody'), 'Message copié (avec l’objet) : colle-le dans ta messagerie.'));

/* ---------- Vidéo d'ambiance (chargement différé) ---------- */
(() => { const v = $('.spirit-video'); v.muted = true; v.defaultMuted = true; const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { if (!v.src) v.src = v.dataset.src; if (motion) v.play().catch(() => { }); } else v.pause(); }, { rootMargin: '200px' }); io.observe(v); })();

/* ---------- Profil interactif ---------- */
const pfSvg = $('#pfSvg'), pfFig = $('#pfFig');
function drawProfile() {
  // profil compact, posé en haut de la grande carte : bande des km en bas, courbe au-dessus
  const W = pfFig.clientWidth, H = pfFig.clientHeight, pr = M.profile, lo = Math.min(...pr) - 4, hi = Math.max(...pr) + 4;
  if (!W || !H) return;
  const B = 15, base = H - B, X = i => i / (pr.length - 1) * W, Y = a => 7 + (1 - (a - lo) / (hi - lo)) * (base - 9);
  const line = pr.map((a, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(a).toFixed(1)}`).join('');
  const kms = [0, 1, 2, 3, 4, 5, 6].map(k => `<text x="${(k / 6 * W).toFixed(1)}" y="${H - 2}" fill="rgba(255,255,255,.62)" font-size="10" font-weight="700" text-anchor="${k === 0 ? 'start' : k === 6 ? 'end' : 'middle'}">${k}${k === 6 ? ' km' : ''}</text>`).join('');
  const ticks = [1, 2, 3, 4, 5].map(k => `<line x1="${(k / 6 * W).toFixed(1)}" x2="${(k / 6 * W).toFixed(1)}" y1="4" y2="${base}" stroke="rgba(255,255,255,.08)"/>`).join('');
  pfSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  pfSvg.innerHTML = `<defs><linearGradient id="pfg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff6a2b" stop-opacity=".6"/><stop offset="1" stop-color="#e7490e" stop-opacity=".05"/></linearGradient><clipPath id="pfDone"><rect id="pfDoneR" x="0" y="0" width="0" height="${H}"/></clipPath></defs>${ticks}<path d="${line}L${W} ${base}L0 ${base}Z" fill="url(#pfg)"/><path d="${line}" fill="none" stroke="#ff6a2b" stroke-width="2.4" stroke-linejoin="round"/><path d="${line}" fill="none" stroke="#f6b81c" stroke-width="3" stroke-linejoin="round" clip-path="url(#pfDone)"/>${kms}<line id="pfC" y1="2" y2="${base}" stroke="#f6b81c" stroke-width="1.6" stroke-dasharray="3 3"/><circle id="pfD" r="6" fill="#fff" stroke="#e7490e" stroke-width="3"/>`;
  pfSvg._X = X; pfSvg._Y = Y; drawCursor();
}
// D+ cumulé réalisé, d'après le profil, ramené au D+ officiel (≈ 130 m à l'arrivée)
const dpCum = (() => { const pr = M.profile, c = [0]; for (let i = 1; i < pr.length; i++) c.push(c[i - 1] + Math.max(0, pr[i] - pr[i - 1])); const k = (M.dplus || 130) / (c[c.length - 1] || 1); return c.map(v => v * k); })();
const dplusAt = t => { const f = Math.max(0, Math.min(1, t)) * (dpCum.length - 1), i = Math.floor(f); return dpCum[i] + ((dpCum[i + 1] ?? dpCum[i]) - dpCum[i]) * (f - i); };
function drawCursor() {
  if (!pfSvg._X) return; const t = +$('#pfRange').value / 1000, x = t * pfFig.clientWidth, a = M.altitude(t);
  const c = $('#pfC'), d = $('#pfD'), r = $('#pfDoneR'); if (r) r.setAttribute('width', x); c.setAttribute('x1', x); c.setAttribute('x2', x); d.setAttribute('cx', x); d.setAttribute('cy', pfSvg._Y(a));
  $('#pfKm').textContent = (t * (M.distanceKm || 6)).toFixed(1).replace('.', ',') + ' km'; $('#pfAlt').textContent = '+' + Math.round(dplusAt(t)) + ' m D+'; $('#pfAlt').title = 'Altitude ≈ ' + Math.round(a) + ' m';
}
new ResizeObserver(drawProfile).observe(pfFig);
let drag = false;
const fromPointer = e => { const r = pfSvg.getBoundingClientRect(); $('#pfRange').value = Math.round(clamp((e.clientX - r.left) / r.width) * 1000); $('#pfRange').dispatchEvent(new Event('input')); };
pfSvg.addEventListener('pointerdown', e => { drag = true; pfSvg.setPointerCapture(e.pointerId); fromPointer(e); });
pfSvg.addEventListener('pointermove', e => { if (drag) fromPointer(e); }); pfSvg.addEventListener('pointerup', () => drag = false); pfSvg.addEventListener('pointercancel', () => drag = false);

/* ---------- 3D ---------- */
const views = [];
function makeRenderer(canvas) {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); }, false);
  canvas.addEventListener('webglcontextrestored', () => { views.forEach(v => { v.w = 0; }); }, false);
  const r = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio, low ? 1.5 : 2)); r.outputColorSpace = THREE.SRGBColorSpace; return r;
}
function fit(v) {
  const w = v.canvas.clientWidth, h = v.canvas.clientHeight; if (!w || !h) return;
  if (v.w !== w || v.h !== h) { v.w = w; v.h = h; v.renderer.setSize(w, h, false); v.camera.aspect = w / h; v.camera.updateProjectionMatrix(); }
}
function addView(v) { v.visible = false; new IntersectionObserver(e => { v.visible = e[0].isIntersecting; }, { rootMargin: '100px' }).observe(v.canvas); views.push(v); }

const q = { low };
let ok = true;
try {
  // Récit principal
  const canvas = $('#world'), renderer = makeRenderer(canvas), scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 200);
  scene.add(makeWorld(q)); setPixel(renderer.getPixelRatio() * (low ? 1.1 : 1));
  const st = getStart();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const keys = [
    { p: V(-3.5, 19, 29), t: V(-6.5, 0, -.5) },
    { p: st.clone().add(V(-3.2, 2.4, 4.6)), t: st.clone().add(V(.6, .5, -.8)) },
    { p: routePoint(.33).add(V(5.5, 4.6, 5.5)), t: routePoint(.45).add(V(3.5, 0, 0)) },
    { p: V(2, 31, 9), t: V(-1.5, 0, -.5) }
  ];
  const introFrom = { p: keys[0].p.clone().add(keys[0].p.clone().sub(keys[0].t).multiplyScalar(.42)).add(V(0, 3, 0)), t: keys[0].t.clone() };
  const easeOut = x => 1 - Math.pow(1 - x, 3);
  // segments : [p0,p1,clé de départ,clé d'arrivée]
  const segs = [[0, .16, 0, 0], [.16, .3, 0, 1], [.3, .45, 1, 1], [.45, .58, 1, 2], [.58, .7, 2, 2], [.7, .84, 2, 3], [.84, 1.01, 3, 3]];
  const chapters = $$('.chapter'), story = $('#accueil'), cue = { style: {} }, stageEl = $('.stage'); stageEl.dataset.ch = 0;
  const camP = keys[0].p.clone(), camT = keys[0].t.clone(), wantP = new THREE.Vector3(), wantT = new THREE.Vector3();
  let mx = 0, my = 0; addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
  let curCh = 0, lastHour = '';
  const v = {
    canvas, renderer, scene, camera, update(time, dt) {
      const r = story.getBoundingClientRect(), total = story.offsetHeight - innerHeight, p = clamp(-r.top / Math.max(1, total));
      const s = segs.find(s => p >= s[0] && p < s[1]) || segs[segs.length - 1], k = ease(clamp((p - s[0]) / (s[1] - s[0])));
      wantP.lerpVectors(keys[s[2]].p, keys[s[3]].p, k); wantT.lerpVectors(keys[s[2]].t, keys[s[3]].t, k);
      if (motion) { wantP.x += Math.sin(time * .12) * .9 + mx * 1.6; wantP.y += Math.cos(time * .1) * .4 - my * 1.2; }
      // vol d'ouverture
      const it = started ? clamp((performance.now() - introStart) / 3400) : 0;
      const flying = it < 1 && motion;
      if (flying) { const e = easeOut(it); wantP.lerpVectors(introFrom.p, wantP, e); wantT.lerpVectors(introFrom.t, wantT, e); }
      setReveal(motion ? clamp(it * 1.25) : 1);
      const damp = !motion || flying ? 1 : 1 - Math.pow(.02, dt);
      camP.lerp(wantP, damp); camT.lerp(wantT, damp);
      camera.position.copy(camP); camera.lookAt(camT);
      const ch = p < .22 ? 0 : p < .5 ? 1 : p < .74 ? 2 : 3;
      if (ch !== curCh) { chapters.forEach(c => c.classList.toggle('is-on', +c.dataset.ch === ch)); curCh = ch; stageEl.dataset.ch = ch; }
      cue.style.opacity = p > .04 ? 0 : 1;
      const sim = stepWorld(motion ? time : 0);
      const label = `${String(sim.hour).padStart(2, '0')}:${String(sim.min).padStart(2, '0')}`;
      if (label !== lastHour) { $('#simHour').textContent = label; lastHour = label; }
    }
  };
  addView(v);

  // (l'ancien explorateur 3D du parcours est remplacé par la grande carte satellite : bigmap.js)
  $('#pfRange').addEventListener('input', drawCursor);

  // Infini 3D
  const ic = $('#infinity'), ir = makeRenderer(ic), is = new THREE.Scene(), icam = new THREE.PerspectiveCamera(38, 1, .1, 50);
  icam.position.set(0, 0, 7.2); const inf = makeInfinity(q); is.add(inf);
  let imx = 0, imy = 0; ic.addEventListener('pointermove', e => { const r = ic.getBoundingClientRect(); imx = (e.clientX - r.left) / r.width - .5; imy = (e.clientY - r.top) / r.height - .5; });
  addView({ canvas: ic, renderer: ir, scene: is, camera: icam, update(time) { const t = motion ? time : 1.2; inf.userData.step(t); inf.rotation.y += ((Math.sin(t * .35) * .55 + imx * .8) - inf.rotation.y) * .06; inf.rotation.x += ((-.25 + imy * .5) - inf.rotation.x) * .06; } });
} catch (err) {
  ok = false; $('#pfRange').addEventListener('input', drawCursor); console.warn('WebGL indisponible', err);
  $('.world-fallback').hidden = false; $('#explorer')?.replaceWith(Object.assign(document.createElement('img'), { src: 'impact-landscape.jpg', alt: '', style: 'width:100%;height:100%;object-fit:cover' }));
  setInterval(() => { const r = $('#accueil').getBoundingClientRect(), p = clamp(-r.top / ($('#accueil').offsetHeight - innerHeight)); const ch = p < .22 ? 0 : p < .5 ? 1 : p < .74 ? 2 : 3; $$('.chapter').forEach(c => c.classList.toggle('is-on', +c.dataset.ch === ch)); }, 200);
}

/* ---------- Boucle de rendu ---------- */
let last = performance.now(), time = 0, warmed = false;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
  const y = scrollY, maxY = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = `scaleX(${maxY > 0 ? y / maxY : 0})`; header.classList.toggle('solid', root.dataset.page !== 'accueil' || y > innerHeight * .6);
  if (filmOpen && !warmed) { warmed = true; for (const v of views) { try { fit(v); v.update(time, dt); v.renderer.compile && v.renderer.compile(v.scene, v.camera); v.renderer.render(v.scene, v.camera); } catch { } } }
  if (!document.hidden && !filmOpen) for (const v of views) { if (!v.visible) continue; fit(v); v.update(time, dt); v.renderer.render(v.scene, v.camera); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

initPages({ motion: () => motion, inClaude, isIOS, mailtoFor, openMail: k => openMail(k), MAIL, qs });
