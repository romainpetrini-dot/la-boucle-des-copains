// Pages du site : routeur, sous-navigation, « ta course heure par heure », inscriptions (alerte, mur, binôme),
// bénévoles, partenaires, coulisses, météo, direct (démonstration), résultats, statistiques.
// Données : dans l'aperçu Claude, base de données de l'artifact ; ailleurs (site hébergé), repli par e-mail prérempli.
import { bigMap } from './bigmap.js';
import { formsOn, sendForm } from './netlify.js';
import { gformOn, gformUrl } from './gform.js';
import { pack3d } from './pack3d.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
const clock = min => { const t = Math.round(8 * 60 + min), h = Math.floor(t / 60), m = t % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
const hfr = min => { const t = Math.round(8 * 60 + min), h = Math.floor(t / 60), m = t % 60; return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`; };
const plural = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let ctx = null;
const KM = (window.PREVIEW_MODEL && window.PREVIEW_MODEL.distanceKm) || 6, DPLUS = (window.PREVIEW_MODEL && window.PREVIEW_MODEL.dplus) || 130;

/* ---------- Données (aperçu Claude) ---------- */
let dbp = null;
function getDb() {
  if (!(window.claude && typeof window.claude.use === 'function')) return Promise.resolve(null);
  return dbp || (dbp = (async () => {
    try {
      const to = new Promise(r => setTimeout(() => r(null), 10000));
      const [db, user] = await Promise.race([Promise.all([window.claude.use('db'), window.claude.use('user')]), to.then(() => [null, null])]);
      if (!db || !user) return null;
      const id = await user.id(); if (!id) return null;
      return { db, user, id };
    } catch { return null; }
  })());
}
const rows = snap => (snap && snap.docs ? snap.docs : []).map(d => ({ id: d.id, ...(d.data() || {}) }));
async function listen(path, cb) {
  const D = await getDb(); if (!D) { cb(null); return; }
  try { D.db.collection(path).onSnapshot(s => cb(rows(s)), () => cb(null)); } catch { cb(null); }
}
async function saveDoc(path, data) {
  const D = await getDb(); if (!D) return false;
  try { await D.db.doc(`${path}/${D.id}`).set(data); return true; } catch (e) { console.warn('écriture refusée', path, e); return false; }
}
async function readMine(path) {
  const D = await getDb(); if (!D) return null;
  try { const s = await D.db.doc(`${path}/${D.id}`).get(); return s && s.exists ? s.data() : null; } catch { return null; }
}
async function removeDoc(path) { const D = await getDb(); if (!D) return; try { await D.db.doc(`${path}/${D.id}`).delete(); } catch { } }
// Repli hors aperçu : la fenêtre « écrire aux organisateurs », préremplie avec le contenu du formulaire
function mailFallback(kind, subject, lines) {
  if (gformOn()) { window.open(gformUrl(kind), '_blank', 'noopener'); return; }
  ctx.openMail(kind);
  const subj = $('#mailSubjectInput'), body = $('#mailBody');
  if (subj) subj.value = subject;
  if (body) { body.value = `Bonjour l’équipe de La Boucle des Copains,\n\n${lines.join('\n')}\n\nMerci !`; body.dispatchEvent(new Event('input')); }
}

// Carte défi : repliée sous le simulateur, ouverte d'un bouton (ou par le lien #carte)
function cardToggle() {
  const b = $('#cardToggle'), panel = $('#cardPanel'); if (!b || !panel) return;
  const open = () => { panel.hidden = false; b.setAttribute('aria-expanded', 'true'); b.hidden = true; };
  b.addEventListener('click', () => { open(); setTimeout(() => { const i = $('#cardName'); if (i) i.focus({ preventScroll: true }); }, 50); });
  if (location.hash === '#carte') open();
  addEventListener('hashchange', () => { if (location.hash === '#carte') open(); });
}

/* ---------- Rubriques masquées (config.js : hide) : retirées du site et de tous les liens ---------- */
const HIDE = new Set(((window.EVENT_CONFIG || {}).hide) || []);
function hideParts() {
  const ids = new Set();
  HIDE.forEach(h => {
    const pg = document.querySelector(`.page[data-page="${h}"]`);
    if (pg) { ids.add(h); $$('section[id]', pg).forEach(s => ids.add(s.id)); pg.remove(); return; }
    const el = document.getElementById(h); if (el) { ids.add(h); el.remove(); }
  });
  ids.forEach(id => $$(`a[href="#${id}"]`).forEach(a => a.remove()));
}

/* ---------- Statistiques de visite Umami (site en ligne, sans cookie) ---------- */
function umami() {
  const U = (window.EVENT_CONFIG || {}).umami || {};
  if (!U.websiteId || ctx.inClaude || !/^https?:$/.test(location.protocol)) return;
  const s = document.createElement('script'); s.defer = true; s.src = U.src || 'https://cloud.umami.is/script.js'; s.dataset.websiteId = U.websiteId;
  document.head.appendChild(s);
  addEventListener('hashchange', () => { try { window.umami && window.umami.track(p => ({ ...p, url: location.pathname + location.hash })); } catch (e) { /* rien */ } });
}

/* ---------- Formulaire Google unique (site en ligne) ---------- */
function gformForms() {
  if (!gformOn()) return;
  const T = { alertForm: ['inscriptions', 'Être prévenu à l’ouverture', 'Ton prénom, ton e-mail, c’est tout : une minute sur notre formulaire.'], crewForm: ['benevole', 'Je veux aider', 'Une minute sur notre formulaire, on te recontacte.'], duoForm: ['binome', 'Publier ma fiche binôme', 'Une minute sur notre formulaire : on t’aide à trouver ton binôme.'] };
  Object.entries(T).forEach(([id, [kind, label, txt]]) => {
    const f = document.getElementById(id); if (!f) return;
    f.hidden = true;
    const d = document.createElement('div'); d.className = 'gf-cta';
    d.innerHTML = `<p>${txt}</p><a class="btn btn-orange" href="${gformUrl(kind)}" target="_blank" rel="noopener" data-gform="1">${label} <i aria-hidden="true">→</i></a>`;
    f.after(d);
  });
}

/* ---------- Routeur : une page par grande rubrique, une rubrique (onglet) visible à la fois ---------- */
const TABS = { format: 'Le format', parcours: 'Le parcours', reglement: 'Le règlement', simulateur: 'Simulateur', programme: 'La journée', epreuves: 'Les épreuves', infos: 'Infos pratiques', meteo: 'Météo', coulisses: 'Coulisses', inscriptions: 'Tarifs et alerte', pack: 'Le pack', mur: 'Le mur', binome: 'Binôme', direct: 'Direct', resultats: 'Résultats', album: 'Album' };
let current = null;
const visitHooks = [];
const tabsOf = pg => $$(':scope > section[id]', pg).filter(s => TABS[s.id]);
function router() {
  const pages = $$('.page'), names = pages.map(p => p.dataset.page), main = $('main');
  const baseTitle = 'La Boucle des Copains';
  // bandeau « étape suivante » d'origine de chaque page, rétabli sur le dernier onglet
  pages.forEach(pg => { const n = $(':scope > .next-page', pg); if (n) { n.dataset.oh = n.innerHTML; n.dataset.oref = n.getAttribute('href'); } });
  function resolve(hash) {
    const h = decodeURIComponent((hash || '').replace(/^#/, ''));
    if (!h || h === 'accueil-test') return { page: 'accueil' };
    if (names.includes(h)) return { page: h };
    const el = document.getElementById(h), pg = el && el.closest('.page');
    if (pg) return { page: pg.dataset.page, el };
    return { page: 'accueil' };
  }
  const offset = () => ($('header').offsetHeight || 70) + ($('.page:not([hidden]) .subnav') ? 52 : 8);
  const goTo = (el, smooth) => { const y = el.getBoundingClientRect().top + scrollY - offset(); scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' }); };
  const markSub = sec => $$('header nav .dd-menu a, #mobileNav .mn-sub a').forEach(a => a.classList.toggle('cur', !!sec && a.getAttribute('href') === '#' + sec.id));
  // affiche l'onglet qui contient el (ou le premier) ; renvoie la section affichée
  function showTab(pg, el) {
    const secs = tabsOf(pg); if (secs.length < 2) return null;
    const sec = (el && secs.find(s => s === el || s.contains(el))) || secs[0];
    secs.forEach(s => { s.hidden = s !== sec; });
    const nav = $(':scope > .subnav', pg);
    if (nav) {
      $$('a', nav).forEach(a => { const on = a.getAttribute('href') === '#' + sec.id; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      const on = $('a.on', nav), box = $('.sn-in', nav); if (on && box) box.scrollTo({ left: on.offsetLeft - 16, behavior: 'auto' });
    }
    const np = $(':scope > .next-page', pg), i = secs.indexOf(sec);
    if (np) {
      if (i < secs.length - 1) { np.innerHTML = `<span>À suivre</span><strong>${TABS[secs[i + 1].id]}</strong><i aria-hidden="true">→</i>`; np.setAttribute('href', '#' + secs[i + 1].id); }
      else { np.innerHTML = np.dataset.oh; np.setAttribute('href', np.dataset.oref); }
    }
    markSub(sec);
    return sec;
  }
  const enter = pg => { pg.classList.remove('pg-enter'); void pg.offsetWidth; if (ctx.motion()) pg.classList.add('pg-enter'); };
  const title = (pg, sec) => { document.title = pg.dataset.page === 'accueil' ? `${baseTitle} — Défi 12 h · 15 mai 2027` : `${sec ? TABS[sec.id] + ' · ' : ''}${pg.dataset.title} · ${baseTitle}`; };
  function apply(page, el, first) {
    pages.forEach(p => { p.hidden = p.dataset.page !== page; });
    root.dataset.page = page; current = page;
    const pg = pages.find(p => p.dataset.page === page);
    const sec = showTab(pg, el);
    title(pg, sec);
    $$('header nav > a, header nav .dd-top, #mobileNav > a, #mobileNav .mn-g > a').forEach(a => a.classList.toggle('cur', a.getAttribute('href') === '#' + page));
    const inner = el && el !== pg.querySelector(':scope > section') && el !== sec;
    if (inner) requestAnimationFrame(() => requestAnimationFrame(() => goTo(el, false)));
    else scrollTo(0, 0);
    if (!first) { main.focus({ preventScroll: true }); enter(pg); }
    dispatchEvent(new Event('resize'));
    visitHooks.forEach(f => f(page));
  }
  function handle(first) {
    const { page, el } = resolve(location.hash);
    if (first) { apply(page, el, true); return; }
    if (page === current) {
      const pg = pages.find(p => p.dataset.page === page), was = tabsOf(pg).find(s => !s.hidden);
      const sec = showTab(pg, el);
      if (sec && sec !== was) {
        title(pg, sec);
        const top = sec.getBoundingClientRect().top + scrollY - offset();
        if (el && el !== sec) requestAnimationFrame(() => goTo(el, false));
        else scrollTo({ top: Math.min(scrollY, Math.max(0, top)), behavior: 'auto' });
        if (ctx.motion()) { sec.classList.remove('tab-in'); void sec.offsetWidth; sec.classList.add('tab-in'); }
        dispatchEvent(new Event('resize'));
      } else if (el && el !== sec) goTo(el, ctx.motion());
      else scrollTo({ top: 0, behavior: ctx.motion() ? 'smooth' : 'auto' });
      return;
    }
    if (!ctx.motion()) { apply(page, el, false); return; }
    main.classList.add('pg-out');
    setTimeout(() => { main.classList.remove('pg-out'); apply(page, el, false); }, 230);
  }
  addEventListener('hashchange', () => handle(false));
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    if (a.hasAttribute('data-top')) { e.preventDefault(); scrollTo({ top: 0, behavior: ctx.motion() ? 'smooth' : 'auto' }); return; }
    const h = a.getAttribute('href'); if (h === '#' || h.length < 2) return;
    e.preventDefault();
    const mb = $('#menuBtn'); if (mb && mb.getAttribute('aria-expanded') === 'true') mb.click();
    // referme le menu déroulant (ouvert au survol ou au focus)
    const dd = a.closest('.dd');
    if (dd) { dd.classList.add('dd-shut'); a.blur(); dd.addEventListener('mouseleave', () => dd.classList.remove('dd-shut'), { once: true }); setTimeout(() => dd.classList.remove('dd-shut'), 900); }
    if (h === location.hash) handle(false); else location.hash = h;
  });
  handle(true);
}

/* ---------- Onglets des pages à rubriques ---------- */
function subnav() {
  $$('.page').forEach(pg => {
    const secs = tabsOf(pg); if (secs.length < 2) return;
    const nav = document.createElement('nav'); nav.className = 'subnav'; nav.setAttribute('aria-label', 'Rubriques de la page');
    nav.innerHTML = '<div class="sn-in">' + secs.map(s => `<a href="#${s.id}">${TABS[s.id]}</a>`).join('') + '</div>';
    pg.prepend(nav);
  });
}

/* ---------- FAQ : recherche et thèmes ---------- */
function faqPage() {
  const q = $('#fqQ'), none = $('#fqNone'), groups = $$('.fq-g'); if (!q || !groups.length) return;
  const norm = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let cat = 'all';
  function run() {
    const words = norm(q.value.trim()).split(/\s+/).filter(Boolean); let shown = 0;
    groups.forEach(g => {
      const inCat = cat === 'all' || g.dataset.fq === cat; let n = 0;
      $$('details', g).forEach(d => { const ok = inCat && words.every(w => norm(d.textContent).includes(w)); d.hidden = !ok; if (ok) n++; if (ok && words.length) d.open = true; });
      g.hidden = !n; shown += n;
    });
    if (none) none.hidden = shown > 0;
  }
  q.addEventListener('input', run);
  $$('[data-fq]', $('.fq-cats')).forEach(b => b.addEventListener('click', () => { cat = b.dataset.fq; $$('button', $('.fq-cats')).forEach(x => x.classList.toggle('on', x === b)); run(); }));
}

/* ---------- Tracé 2D de la boucle (maquette provisoire, remplacée par le GPX officiel) ---------- */
function loopPath(W, H, pad = 24) {
  const M = window.PREVIEW_MODEL, pts = Array.from({ length: 220 }, (_, i) => M.route(i / 219));
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[2]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const k = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0));
  const ox = (W - (x1 - x0) * k) / 2, oz = (H - (z1 - z0) * k) / 2;
  const P = t => { const p = M.route(clamp(t, 0, .99999)); return [ox + (p[0] - x0) * k, oz + (p[2] - z0) * k]; };
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(ox + (p[0] - x0) * k).toFixed(1)} ${(oz + (p[2] - z0) * k).toFixed(1)}`).join('') + 'Z';
  return { d, P };
}

/* ---------- Ta course heure par heure ---------- */
function dayLab() {
  const svg = $('#labMap'); if (!svg) return;
  const { d, P } = loopPath(400, 300, 30);
  const [sx, sy] = P(0);
  const kms = [1, 2, 3, 4, 5].map(k => { const [x, y] = P(k / KM); return `<g class="km"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/><text x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}">${k}</text></g>`; }).join('');
  svg.innerHTML = `<path class="lp-base" d="${d}"/><path class="lp-glow" d="${d}" pathLength="1000"/><path id="labDone" class="lp-done" d="${d}" pathLength="1000" stroke-dasharray="0 1000"/>${kms}
    <g class="village" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)})"><circle r="15"/><path d="M-6 4V-2l6-5 6 5v6z"/></g>
    <g id="labMe" class="me"><circle class="halo" r="16"/><circle r="8"/></g>`;
  const range = $('#labRange'), play = $('#labPlay'), list = $('#labList');
  let T = 0, raf = 0, playing = false;
  const plan = () => window.__lbdcPlan || { done: 8, g: 8, lateAt: -1, times: Array.from({ length: 12 }, (_, i) => 45 + i) };
  function renderList() {
    const pl = plan(), n = Math.max(pl.g, pl.done + (pl.lateAt >= 0 ? 1 : 0));
    list.innerHTML = pl.times.slice(0, Math.min(12, n)).map((t, i) => {
      const late = i === pl.lateAt, ok = i < pl.done;
      return `<li data-i="${i}" class="${late ? 'late' : ok ? '' : 'off'}"><b>Boucle ${i + 1}</b><span>Départ ${8 + i} h</span><span>${late ? 'hors délai' : ok ? 'retour ' + hfr(i * 60 + t) : '—'}</span><span>${late ? 'fin du défi' : ok ? (i === 11 ? 'arrivée finale' : Math.round(60 - t) + ' min de pause') : ''}</span></li>`;
    }).join('');
  }
  function state(Tm) {
    const pl = plan(), h = Math.min(11, Math.floor(Tm / 60)), m = Tm - h * 60, t = pl.times[h];
    if (Tm >= 720 || h >= Math.max(pl.done, pl.lateAt >= 0 ? pl.lateAt + 1 : 0)) {
      const end = pl.done; return { pos: 0, km: end * KM, loop: end, run: false, st: 'fini', where: end >= 12 ? 'Les 12 boucles bouclées : énorme !' : pl.lateAt >= 0 ? `Finisher : ${plural(end, 'boucle')} au compteur` : `Finisher, objectif atteint : ${plural(end, 'boucle')}`, rest: '—', doneLoops: end, frac: 0 };
    }
    if (h === pl.lateAt) { const f = Math.min(m / t, .999); return { pos: f, km: (h + f) * KM, loop: h + 1, run: true, st: 'serré', where: `Boucle ${h + 1} : ${(f * KM).toFixed(1).replace('.', ',')} km, le chrono tourne…`, rest: '0 min', doneLoops: h, frac: f }; }
    if (m < t) { const f = m / t; return { pos: f, km: (h + f) * KM, loop: h + 1, run: true, st: 'en course', where: `Boucle ${h + 1} : km ${(f * KM).toFixed(1).replace('.', ',')} sur ≈ 6`, rest: `${Math.round(60 - t)} min`, doneLoops: h, frac: f }; }
    return { pos: 0, km: (h + 1) * KM, loop: h + 1, run: false, st: 'pause', where: h === 11 ? 'Dernière boucle bouclée !' : `Au village, départ suivant à ${9 + h} h`, rest: `${Math.max(0, Math.ceil(60 - m))} min`, doneLoops: h + 1, frac: 1 };
  }
  function draw() {
    const s = state(T), [x, y] = P(s.pos);
    $('#labMe').setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    $('#labMe').classList.toggle('run', s.run);
    $('#labDone').setAttribute('stroke-dasharray', `${(s.run ? s.frac : 0) * 1000} 1000`);
    $('#labClock').textContent = clock(Math.min(T, 720));
    const st = T === 0 ? 'au départ' : s.st; $('#labState').textContent = st; $('#labState').dataset.st = st;
    $('#labWhere').textContent = T === 0 ? 'Sur la ligne de départ, devant la Salle des Sociétés' : s.where;
    $('#labLoop').textContent = s.loop || 1; $('#labKm').textContent = s.km.toFixed(1).replace('.', ',');
    $('#labRest').textContent = s.rest;
    range.value = Math.round(T); range.style.setProperty('--v', (T / 720 * 100) + '%');
    $$('li', list).forEach(li => li.classList.toggle('now', +li.dataset.i === Math.min(11, Math.floor(T / 60)) && T < 720));
  }
  function stop() { playing = false; cancelAnimationFrame(raf); play.classList.remove('on'); play.setAttribute('aria-label', 'Lancer la journée'); }
  function start() {
    if (T >= 720) T = 0; playing = true; play.classList.add('on'); play.setAttribute('aria-label', 'Mettre en pause');
    let last = performance.now();
    const step = now => { if (!playing) return; T = Math.min(720, T + (now - last) / 1000 * 30); last = now; draw(); if (T >= 720) stop(); else raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  play.addEventListener('click', () => playing ? stop() : start());
  range.addEventListener('input', () => { stop(); T = +range.value; draw(); });
  list.addEventListener('click', e => { const li = e.target.closest('li'); if (!li) return; stop(); T = +li.dataset.i * 60 + 1; draw(); });
  addEventListener('lbdc:plan', () => { renderList(); draw(); });
  new IntersectionObserver(es => { if (!es[0].isIntersecting) stop(); }).observe(svg);
  renderList(); draw();
}

/* ---------- Inscriptions : alerte d'ouverture ---------- */
const BANDS = ['Moins de 20 km', '20 à 50 km', '50 à 100 km', 'Plus loin'];
function rangeOut(input, out, fmt = v => v) { const up = () => { out.textContent = fmt(input.value); input.style.setProperty('--v', ((input.value - input.min) / (input.max - input.min) * 100) + '%'); }; input.addEventListener('input', up); up(); return up; }
function signup() {
  const f = $('#alertForm'); if (!f) return;
  const upGoal = rangeOut($('#aGoal'), $('#aGoalO'));
  addEventListener('lbdc:plan', () => { if (!f.dataset.touched && window.__lbdcPlan) { $('#aGoal').value = window.__lbdcPlan.g; upGoal(); } });
  f.addEventListener('input', () => { f.dataset.touched = 1; });
  const done = $('#alertDone'), status = $('#alertStatus');
  function showDone(d) {
    $('#bibName').textContent = d.prenom; $('#bibGoal').textContent = `Objectif ${plural(+d.objectif, 'boucle')}`;
    f.hidden = true; done.hidden = false; done.classList.remove('pop'); void done.offsetWidth; done.classList.add('pop');
  }
  const saved = ls.get('lbdc-alerte'); if (saved && saved.prenom) showDone(saved);
  readMine('alertes').then(d => { if (d && d.prenom) { ls.set('lbdc-alerte', d); showDone(d); fillForm(f, d); } });
  $('#alertAgain').addEventListener('click', () => { done.hidden = true; f.hidden = false; const s = ls.get('lbdc-alerte'); if (s) fillForm(f, s); f.querySelector('input').focus(); });
  $('#regBtn').addEventListener('click', () => { $('#alerte').scrollIntoView({ behavior: ctx.motion() ? 'smooth' : 'auto', block: 'center' }); setTimeout(() => f.querySelector('input[name=prenom]').focus({ preventScroll: true }), 500); status.textContent = 'Les inscriptions ne sont pas encore ouvertes : laisse ton adresse, on te prévient en premier.'; });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f)); const d = { prenom: (v.prenom || '').trim(), ville: (v.ville || '').trim(), email: (v.email || '').trim(), km: +v.km || 0, objectif: +v.objectif || 1, mur: !!v.mur, binome: !!v.binome, at: Date.now() };
    if (!d.prenom) { status.textContent = 'Indique ton prénom.'; f.prenom.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) { status.textContent = 'Vérifie ton adresse e-mail.'; f.email.focus(); return; }
    status.textContent = 'Enregistrement…';
    const ok = await saveDoc('alertes', d);
    const mailed = !ok && formsOn(ctx.inClaude) && await sendForm('alerte', { prenom: d.prenom, ville: d.ville, email: d.email, provenance: BANDS[d.km], objectif: plural(d.objectif, 'boucle'), mur_des_coureurs: d.mur ? 'oui' : 'non', cherche_binome: d.binome ? 'oui' : 'non' });
    if (ok || mailed) {
      if (ok) { if (d.mur) await saveDoc('mur', { prenom: d.prenom, ville: d.ville, km: d.km, objectif: d.objectif, at: d.at }); else await removeDoc('mur'); }
      status.textContent = ''; ls.set('lbdc-alerte', d); showDone(d);
      $('#alertMsg').innerHTML = '<b>C’est noté.</b> Tu seras prévenu dès l’ouverture.';
    } else {
      ls.set('lbdc-alerte', d); showDone(d); status.textContent = '';
      $('#alertMsg').innerHTML = '<b>Dernière étape :</b> envoie le message préparé dans ta messagerie pour être ajouté à la liste.';
      mailFallback('inscriptions', 'Prévenez-moi à l’ouverture des inscriptions', [`Je souhaite être prévenu(e) de l’ouverture des inscriptions.`, '', `Prénom : ${d.prenom}`, `Ville : ${d.ville || '—'}`, `E-mail : ${d.email}`, `Je viens de : ${BANDS[d.km]}`, `Objectif : ${d.objectif} boucle(s)`, `Mur des coureurs : ${d.mur ? 'oui' : 'non'}`, `Je cherche un binôme : ${d.binome ? 'oui' : 'non'}`]);
    }
    if (d.binome) { const df = $('#duoForm'); if (df && !df.prenom.value) { df.prenom.value = d.prenom; df.ville.value = d.ville; $('#dGoal').value = d.objectif; $('#dGoal').dispatchEvent(new Event('input')); } }
  });
}
function fillForm(f, d) {
  Object.entries(d).forEach(([k, v]) => { const el = f.elements[k]; if (!el) return; if (el instanceof RadioNodeList) { [...el].forEach(r => { r.checked = String(r.value) === String(v); }); } else if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent && el.dispatchEvent(new Event('input')); });
}

/* ---------- Mur des futurs coureurs ---------- */
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
function wall() {
  const svg = $('#radar'); if (!svg) return;
  const R = [60, 105, 150, 185];
  const base = `<defs><radialGradient id="rg"><stop offset="0" stop-color="#f6b81c" stop-opacity=".25"/><stop offset="1" stop-color="#f6b81c" stop-opacity="0"/></radialGradient></defs>
    ${R.map((r, i) => `<circle class="ring" cx="200" cy="200" r="${r}"/><text class="rl" x="200" y="${200 - r + 14}">${['20 km', '50 km', '100 km', 'au-delà'][i]}</text>`).join('')}
    <g class="sweep"><path d="M200 200 L200 15 A185 185 0 0 1 330.8 69.2 Z" fill="url(#rg)"/></g><circle class="home" cx="200" cy="200" r="7"/>`;
  function render(list) {
    const items = (list || []).filter(r => r && r.prenom).sort((a, b) => (b.at || 0) - (a.at || 0));
    const me = ls.get('lbdc-alerte');
    const dots = items.map(r => { const a = hash(r.id + r.prenom) * Math.PI * 2, band = clamp(+r.km || 0, 0, 3), r0 = band ? R[band - 1] : 18, r1 = R[band], rr = r0 + 8 + hash(r.prenom + r.id + 'r') * (r1 - r0 - 16), x = 200 + Math.cos(a) * rr, y = 200 + Math.sin(a) * rr; return `<g class="dot${me && me.prenom === r.prenom ? ' mine' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="6"/><title>${esc(r.prenom)}${r.ville ? ' · ' + esc(r.ville) : ''}</title></g>`; }).join('');
    svg.innerHTML = base + dots;
    $('#radarCount').textContent = plural(items.length, 'futur coureur', 'futurs coureurs');
    const near = items.filter(r => !+r.km).length, avg = items.length ? items.reduce((s, r) => s + (+r.objectif || 0), 0) / items.length : 0;
    $('#wallStats').innerHTML = `<div><strong>${items.length}</strong><span>sur le mur</span></div><div><strong>${items.length ? avg.toFixed(1).replace('.', ',') : '—'}</strong><span>boucles visées en moyenne</span></div><div><strong>${items.length ? Math.round(near / items.length * 100) + ' %' : '—'}</strong><span>viennent de moins de 20 km</span></div>`;
    $('#wallList').innerHTML = items.slice(0, 150).map((r, i) => `<li style="--d:${Math.min(i, 20) * 40}ms"><span class="wb-n">${String(i + 1).padStart(3, '0')}</span><b>${esc(r.prenom)}</b><span>${esc(r.ville || BANDS[+r.km || 0])}</span><em>${plural(+r.objectif || 1, 'boucle')}</em></li>`).join('');
    $('#wallEmpty').hidden = items.length > 0;
    const left = 150; $('#gaugeNum').textContent = left;
    const live = document.querySelector('[data-live="ins"]'); if (live) live.textContent = items.length ? `${plural(items.length, 'futur coureur', 'futurs coureurs')} déjà sur le mur` : 'Sois prévenu de l’ouverture';
  }
  render([]);
  listen('mur', l => { if (l) render(l); });
}

/* ---------- Trouve ton binôme ---------- */
function duo() {
  const f = $('#duoForm'); if (!f) return;
  rangeOut($('#dGoal'), $('#dGoalO')); rangeOut($('#dPace'), $('#dPaceO'));
  let all = [], mode = 'match';
  const mine = () => ({ objectif: +$('#dGoal').value, allure: +$('#dPace').value });
  function score(r) { const m = mine(); return Math.abs((+r.objectif || 0) - m.objectif) * 2 + Math.abs((+r.allure || 45) - m.allure) / 2; }
  function render() {
    const D = all.filter(r => r && r.prenom);
    let list = D.map(r => ({ ...r, s: score(r) }));
    if (mode === 'match') list = list.filter(r => r.s <= 6).sort((a, b) => a.s - b.s); else list.sort((a, b) => (b.at || 0) - (a.at || 0));
    $('#duoList').innerHTML = list.map(r => {
      const insta = String(r.insta || '').replace(/^@/, '').replace(/[^\w.]/g, '').slice(0, 30);
      const pct = Math.round(clamp(1 - r.s / 12) * 100);
      return `<li class="duo-card"><div class="dc-top"><b>${esc(r.prenom)}</b><span>${esc(r.ville || '')}</span>${mode === 'match' ? `<em class="match">${pct} % compatible</em>` : ''}</div>
        <div class="dc-meta"><span><strong>${+r.objectif || 1}</strong> boucles</span><span><strong>${+r.allure || '—'}</strong> min la 1re</span></div>
        ${r.mot ? `<p>« ${esc(r.mot)} »</p>` : ''}
        ${insta ? `<a class="btn btn-ghost dark sm" href="https://www.instagram.com/${insta}/" target="_blank" rel="noopener noreferrer">Écrire sur Instagram</a>` : `<button type="button" class="btn btn-ghost dark sm" data-kind="question">Demander une mise en relation</button>`}</li>`;
    }).join('');
    $('#duoEmpty').hidden = list.length > 0;
    $('#duoEmpty').textContent = D.length && !list.length ? 'Personne de très proche pour l’instant : regarde « Tout le monde » ou publie ta fiche.' : 'Personne pour l’instant. Publie ta fiche : le premier binôme commence souvent comme ça.';
  }
  $$('.duo-filter button').forEach(b => b.addEventListener('click', () => { mode = b.dataset.f; $$('.duo-filter button').forEach(x => x.classList.toggle('on', x === b)); render(); }));
  ['dGoal', 'dPace'].forEach(id => $('#' + id).addEventListener('input', render));
  readMine('binome').then(d => { if (d) fillForm(f, d); });
  f.addEventListener('submit', async e => {
    e.preventDefault(); const st = $('#duoStatus');
    const v = Object.fromEntries(new FormData(f)); const d = { prenom: (v.prenom || '').trim(), ville: (v.ville || '').trim(), objectif: +v.objectif, allure: +v.allure, mot: (v.mot || '').trim(), insta: (v.insta || '').trim(), at: Date.now() };
    if (!d.prenom) { st.textContent = 'Indique ton prénom.'; f.prenom.focus(); return; }
    st.textContent = 'Publication…';
    if (await saveDoc('binome', d)) { st.textContent = 'Ta fiche est en ligne. Les profils proches s’affichent à droite.'; }
    else if (formsOn(ctx.inClaude) && await sendForm('binome', { prenom: d.prenom, ville: d.ville, objectif: plural(d.objectif, 'boucle'), premiere_boucle_min: d.allure, mot: d.mot, instagram: d.insta })) { st.textContent = 'C’est envoyé ! Ta fiche est transmise aux organisateurs, qui t’aideront à trouver ton binôme.'; }
    else { st.textContent = ''; mailFallback('question', 'Je cherche un binôme', ['Je cherche un binôme pour La Boucle des Copains.', '', `Prénom : ${d.prenom}`, `Ville : ${d.ville || '—'}`, `Objectif : ${d.objectif} boucle(s)`, `Première boucle en : ${d.allure} min`, `Mot : ${d.mot || '—'}`, `Instagram : ${d.insta || '—'}`]); }
  });
  listen('binome', l => { all = l || []; render(); });
  render();
}

/* ---------- Bénévoles : page simple (exemples de missions + contact). Ancienne version par créneaux archivée dans /mnt/project-files/benevoles/ ---------- */
function crew() {
  const f = $('#crewForm'); if (!f) return;
  const st = $('#crewStatus');
  readMine('benevoles').then(d => { if (d && d.prenom) fillForm(f, { prenom: d.prenom, contact: d.contact || '', message: d.message || '' }); });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f)); const d = { prenom: (v.prenom || '').trim(), contact: (v.contact || '').trim(), message: (v.message || '').trim(), at: Date.now() };
    if (!d.prenom) { st.textContent = 'Indique ton prénom.'; f.prenom.focus(); return; }
    if (!d.contact) { st.textContent = 'Laisse un téléphone ou un e-mail pour qu’on puisse te joindre.'; f.contact.focus(); return; }
    st.textContent = 'Envoi…';
    const ok = await saveDoc('benevoles', d) || (formsOn(ctx.inClaude) && await sendForm('benevoles', { prenom: d.prenom, contact: d.contact, message: d.message }));
    if (ok) { st.textContent = `Merci ${d.prenom} ! On te recontacte très vite.`; f.classList.add('sent'); }
    else { st.textContent = ''; mailFallback('benevole', 'Je deviens bénévole', ['Je souhaite donner un coup de main.', '', `Prénom : ${d.prenom}`, `Contact : ${d.contact}`, `Message : ${d.message || '—'}`]); }
  });
}

/* ---------- Mur des partenaires (aucun partenaire affiché pour l'instant, à la demande de l'organisation) ---------- */
const PARTNERS = [{ name: 'Terre de Running', role: 'Bourgoin-Jallieu', logo: 'partner-terre-de-running.webp' }];
function partnersWall() {
  const box = $('#plogos'); if (!box) return;
  if (!PARTNERS.length) { box.innerHTML = `<button type="button" class="plogo empty solo" data-kind="partenaire"><span class="pl-plus" aria-hidden="true">+</span><b>Votre logo ici</b><span>Soyez parmi les premiers partenaires de la première édition. Devenir partenaire →</span></button>`; return; }
  const slots = PARTNERS.length + 1;
  box.innerHTML = PARTNERS.map(p => `<div class="plogo is-on">${p.logo ? `<img src="${p.logo}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : `<b>${esc(p.name)}</b>`}<span>${esc(p.role || '')}</span></div>`).join('') +
    Array.from({ length: slots - PARTNERS.length }, (_, i) => `<button type="button" class="plogo empty" data-kind="partenaire" style="--d:${i * 60}ms"><span class="pl-plus" aria-hidden="true">+</span><b>Votre logo ici</b><span>Devenir partenaire</span></button>`).join('');
}

/* ---------- Coulisses : journal de bord ---------- */
const JOURNAL = [
  { when: 'Décembre 2026', tag: 'Partenaire', title: 'Terre de Running rejoint la boucle', text: 'Le magasin Terre de Running de Bourgoin-Jallieu devient partenaire de la première édition. Merci pour votre confiance !', img: 'partner-terre-de-running.webp' },
  { when: 'Décembre 2026', tag: 'Programme', title: 'Le programme de la journée se dessine', text: 'Autour du Défi 12 h, un 10 km et une rando au départ de 10 h, puis une boucle des jeunes à 14 h 30, si l’organisation du défi le permet. Départ et arrivée devant la Salle des Sociétés.' },
  { when: 'Décembre 2026', tag: 'Bénévoles', title: 'Le recrutement des bénévoles est lancé', text: 'Balisage, accueil, signaleurs, ravitaillement, buvette… Un prénom et un moyen de te joindre suffisent : on te recontacte.' },
  { when: 'Décembre 2026', tag: 'Parcours', title: 'La boucle en vue satellite et en GPX', text: 'La boucle de 6 km est à explorer en vue satellite avec le relief, et à télécharger pour aller la reconnaître.' },
  { when: 'Décembre 2026', tag: 'Site', title: 'Le site est en ligne', text: 'Film d’ouverture, parcours en vue satellite, simulateur de boucles : le site de la première édition est en ligne sur laboucledescopains.fr.' },
  { when: 'Automne 2026', tag: 'Pack coureur', title: 'Le t-shirt et la médaille prennent forme', text: 'Maillot technique vert à lignes de niveau et bandes orange, logo sur le cœur, village et clocher devant, « Une boucle. Chaque heure. Jusqu’au bout. » dans le dos, et une médaille pour la première édition : la maquette est sur la table.' },
  { when: 'Automne 2026', tag: 'Commune', title: 'Premier rendez-vous en mairie', text: 'La commune accueille le projet avec enthousiasme. Deux salles sont réservées, dont la Salle des Sociétés, future base de vie des coureurs.' },
  { when: 'Automne 2026', tag: 'Parcours', title: 'La boucle est repérée', text: 'Environ 6 km, un tiers de chemins et une belle remontée vers le village : le tracé est arrêté, en attente des autorisations.' },
  { when: 'Automne 2026', tag: 'Équipe', title: 'Les copains se répartissent les rôles', text: 'Parcours et sécurité, logistique, chrono, buvette, communication, festivités : les pôles se dessinent.' },
  { when: '2026', tag: 'Association', title: 'Le Coin Des Copains 38 se construit', text: 'Les statuts de l’association qui porte la course sont rédigés, la déclaration est en cours.' },
  { when: 'Au commencement', tag: 'L’idée', title: 'Une boucle, chaque heure', text: 'Un défi inspiré de la backyard, au cœur du village, où chacun vient chercher sa limite entre copains.' }
];
const ROADMAP = [['Ouverture des inscriptions', 'Date annoncée bientôt'], ['Le parcours du 10 km', 'Si l’organisation du défi le permet'], ['Le recrutement des bénévoles', 'Briefing de chaque poste avant la course'], ['Le pack coureur', 'T-shirt et médaille de la première édition'], ['Samedi 15 mai 2027', 'Premier départ à 8 h']];
function journal() {
  const tl = $('#timeline'); if (!tl) return;
  tl.innerHTML = JOURNAL.map((j, i) => `<li class="reveal"><span class="tl-dot" aria-hidden="true"></span><div class="tl-card${i === 0 ? ' latest' : ''}"><div class="tl-meta"><time>${j.when}</time><span class="tag">${j.tag}</span>${i === 0 ? '<span class="new">Nouveau</span>' : ''}</div>${j.img ? `<img class="tl-logo" src="${j.img}" alt="" loading="lazy" decoding="async">` : ''}<h3>${j.title}</h3><p>${j.text}</p></div></li>`).join('');
  const days = Math.max(0, Math.ceil((new Date('2027-05-15T08:00:00+02:00') - Date.now()) / 864e5));
  const road = $('#jRoad'); if (road) road.innerHTML = ROADMAP.map((r, i) => `<li class="${i === 0 ? 'next' : ''}"><b>${r[0]}</b><span>${r[1]}</span></li>`).join('');
  $('#jNext').innerHTML = `<div><span>Prochaine grande étape</span><strong>Ouverture des inscriptions</strong><em>Date annoncée bientôt</em></div><div class="jn-d"><strong>J-${days}</strong><span>avant le départ</span></div>`;
  const t = document.querySelector('[data-live="cou-t"]'), c = document.querySelector('[data-live="cou"]');
  if (t) t.textContent = JOURNAL[0].title; if (c) c.textContent = `${JOURNAL[0].when} · le journal de bord`;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
  $$('li.reveal', tl).forEach(li => io.observe(li));
}

/* ---------- Météo des 7 prochains jours (Open-Meteo, sans clé) ---------- */
const WX = [[0, 'Grand soleil', 'sun'], [1, 'Plutôt ensoleillé', 'sun'], [2, 'Éclaircies', 'part'], [3, 'Couvert', 'cloud'], [45, 'Brouillard', 'fog'], [48, 'Brouillard givrant', 'fog'], [51, 'Bruine', 'rain'], [53, 'Bruine', 'rain'], [55, 'Bruine', 'rain'], [56, 'Bruine verglaçante', 'rain'], [57, 'Bruine verglaçante', 'rain'], [61, 'Pluie faible', 'rain'], [63, 'Pluie', 'rain'], [65, 'Forte pluie', 'rain'], [66, 'Pluie verglaçante', 'rain'], [67, 'Pluie verglaçante', 'rain'], [71, 'Neige faible', 'snow'], [73, 'Neige', 'snow'], [75, 'Forte neige', 'snow'], [77, 'Grains de neige', 'snow'], [80, 'Averses', 'rain'], [81, 'Averses', 'rain'], [82, 'Fortes averses', 'rain'], [85, 'Averses de neige', 'snow'], [86, 'Averses de neige', 'snow'], [95, 'Orage', 'storm'], [96, 'Orage et grêle', 'storm'], [99, 'Orage et grêle', 'storm']];
const WXI = {
  sun: '<circle cx="24" cy="24" r="9" class="s"/><g class="s"><path d="M24 5v6M24 37v6M5 24h6M37 24h6M10.6 10.6l4.2 4.2M33.2 33.2l4.2 4.2M10.6 37.4l4.2-4.2M33.2 14.8l4.2-4.2" stroke-width="3" stroke-linecap="round"/></g>',
  part: '<circle cx="18" cy="18" r="8" class="s"/><path class="c" d="M16 38h20a7 7 0 000-14 10 10 0 00-19 3 6 6 0 00-1 11z"/>',
  cloud: '<path class="c" d="M12 36h24a8 8 0 000-16 11 11 0 00-21 3 7 7 0 00-3 13z"/>',
  fog: '<path class="c" d="M12 28h24a8 8 0 000-16 11 11 0 00-21 3 7 7 0 00-3 13z"/><path class="l" d="M10 34h28M14 40h20" stroke-width="3" stroke-linecap="round"/>',
  rain: '<path class="c" d="M12 28h24a8 8 0 000-16 11 11 0 00-21 3 7 7 0 00-3 13z"/><path class="r" d="M16 33l-2 6M24 33l-2 6M32 33l-2 6" stroke-width="3" stroke-linecap="round"/>',
  snow: '<path class="c" d="M12 28h24a8 8 0 000-16 11 11 0 00-21 3 7 7 0 00-3 13z"/><g class="r"><circle cx="16" cy="36" r="2"/><circle cx="24" cy="40" r="2"/><circle cx="32" cy="36" r="2"/></g>',
  storm: '<path class="c" d="M12 28h24a8 8 0 000-16 11 11 0 00-21 3 7 7 0 00-3 13z"/><path class="s" d="M25 28l-6 9h5l-3 8 9-11h-5l3-6z"/>'
};
function weather() {
  const box = $('#wx'); if (!box) return;
  const code = c => WX.reduce((r, w) => (c >= w[0] ? w : r), WX[0]);
  const icon = k => `<svg viewBox="0 0 48 48" aria-hidden="true">${WXI[k]}</svg>`;
  function render(d) {
    const days = d.daily.time.map((t, i) => ({ t, c: d.daily.weather_code[i], max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i], p: d.daily.precipitation_probability_max ? d.daily.precipitation_probability_max[i] : null, w: d.daily.wind_speed_10m_max ? d.daily.wind_speed_10m_max[i] : null }));
    const lo = Math.min(...days.map(x => x.min)), hi = Math.max(...days.map(x => x.max));
    const best = days.reduce((b, x) => { const sc = (x.p ?? 0) * 1.2 + Math.abs(x.max - 15) * 2 + (x.w || 0) * .4; return !b || sc < b.sc ? { ...x, sc } : b; }, null);
    const fmtD = (t, i) => i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : new Date(t + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long' });
    box.innerHTML = `<ol class="wx-days">${days.map((x, i) => { const [, lab, k] = code(x.c); return `<li class="${x.t === best.t ? 'best' : ''}${x.t === '2027-05-15' ? ' race' : ''}"><span class="wd">${x.t === '2027-05-15' ? 'Jour J' : fmtD(x.t, i)}</span><span class="wdate">${new Date(x.t + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>${icon(k)}<span class="wl">${lab}</span><span class="wt"><b>${Math.round(x.max)}°</b><span class="wbar"><i style="left:${(x.min - lo) / Math.max(1, hi - lo) * 100}%;right:${100 - (x.max - lo) / Math.max(1, hi - lo) * 100}%"></i></span><small>${Math.round(x.min)}°</small></span><span class="wp">${x.p != null ? `Pluie ${x.p} %` : ''}${x.w != null ? ` · Vent ${Math.round(x.w)} km/h` : ''}</span>${x.t === best.t ? '<em>Meilleur jour pour une sortie</em>' : ''}</li>`; }).join('')}</ol>`;
    const live = document.querySelector('[data-live="met"]'); if (live) { const [, lab] = code(days[0].c); live.textContent = `Aujourd’hui au village : ${lab.toLowerCase()}, ${Math.round(days[0].max)}°`; }
  }
  const cache = ls.get('lbdc-wx');
  if (cache && Date.now() - cache.at < 3 * 36e5) { render(cache.d); return; }
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=45.558&longitude=5.079&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=Europe%2FParis&forecast_days=7';
  const fail = () => { box.innerHTML = `<div class="wx-off">${icon('part')}<div><b>Prévisions momentanément indisponibles.</b><p>Le service météo ne répond pas pour l’instant : réessaie un peu plus tard. Tu verras ici les 7 prochains jours à Saint-Georges-d’Espéranche, avec le meilleur créneau pour une sortie.</p></div></div>`; };
  try {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 8000);
    fetch(url, { signal: ac.signal }).then(r => r.ok ? r.json() : Promise.reject()).then(d => { if (!d.daily) throw 0; ls.set('lbdc-wx', { at: Date.now(), d }); render(d); }).catch(fail);
  } catch { fail(); }
}

/* ---------- Jour J : direct (démonstration) et résultats ---------- */
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function simulateRace() {
  const r = rng(20270515), out = [];
  for (let i = 0; i < 150; i++) {
    const pace = 33 + r() * 20 + (r() < .2 ? 4 : 0), fat = .3 + r() * 2.6, quitH = r() < .35 ? 2 + Math.floor(r() * 10) : 99, times = [];
    for (let h = 0; h < 12; h++) { const t = pace + fat * h + (r() - .5) * 3; times.push(t); if (t > 60 || h + 1 >= quitH) break; }
    let loops = times.filter(t => t <= 60).length; if (quitH < 99) loops = Math.min(loops, quitH);
    out.push({ bib: i + 1, times, loops, fail: times.length > loops && times[loops] > 60 ? loops : -1 });
  }
  return out;
}
function live() {
  const ring = $('#liveRing'); if (!ring) return;
  const race = simulateRace(); const raceStart = new Date('2027-05-15T08:00:00+02:00').getTime();
  const isLive = Date.now() >= raceStart - 30 * 6e4 && Date.now() <= raceStart + 13 * 36e5;
  if (isLive) $('#liveKicker').textContent = 'En direct';
  const R = 150, C = 200;
  const pos = f => { const a = -Math.PI / 2 + f * Math.PI * 2; return [C + Math.cos(a) * R, C + Math.sin(a) * R]; };
  ring.innerHTML = `<circle class="lr-track" cx="${C}" cy="${C}" r="${R}"/><circle id="lrProg" class="lr-prog" cx="${C}" cy="${C}" r="${R + 22}" pathLength="720" stroke-dasharray="0 720" transform="rotate(-90 200 200)"/>${[1, 2, 3, 4, 5].map(k => { const [x, y] = pos(k / KM); return `<text class="lr-km" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${k}</text>`; }).join('')}<g id="lrDots"></g><g class="lr-start"><rect x="186" y="34" width="28" height="12" rx="3"/></g>`;
  const alive = h => race.filter(x => x.loops >= h).length;
  const curve = $('#liveCurve'); const pts = Array.from({ length: 13 }, (_, h) => [h / 12 * 400, 116 - alive(h) / 150 * 110]);
  curve.innerHTML = `<path class="lc-area" d="M0 120 ${pts.map(p => 'L' + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')} L400 120Z"/><path class="lc-line" d="${pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')}"/><line id="lcNow" class="lc-now" x1="0" x2="0" y1="0" y2="120"/>`;
  const events = [];
  for (let h = 0; h < 12; h++) { const n = race.filter(x => x.loops >= h).length; if (n) events.push([h * 60, h === 0 ? `Départ ! ${n} coureurs s’élancent` : `${h + 1}e départ : ${n} coureurs repartent`, 'go']); }
  race.forEach(x => { if (x.loops < 12) { const t = x.fail >= 0 ? (x.loops + 1) * 60 : (x.loops ? (x.loops - 1) * 60 + x.times[x.loops - 1] + 1 : 2); events.push([Math.min(t, 720), `Dossard ${String(x.bib).padStart(3, '0')} termine son défi : ${plural(x.loops, 'boucle')}`, 'out']); } });
  const fin = race.filter(x => x.loops >= 12).length, win = ranking(race)[0]; events.push([720, `20 h : fin du défi. ${fin} coureurs ont tenu les 12 boucles ; vainqueur au temps cumulé : dossard ${String(win.bib).padStart(3, '0')}. Bravo à tous les finishers !`, 'fin']);
  events.sort((a, b) => a[0] - b[0]);
  const range = $('#liveRange'), play = $('#livePlay'); let T = 0, playing = false, raf = 0;
  function draw() {
    const h = Math.min(11, Math.floor(T / 60)), m = T - h * 60; let inRun = 0, km = 0, dots = '';
    race.forEach((x, i) => {
      const done = Math.min(x.loops, h); km += Math.min(x.loops, T >= 720 ? 12 : h) * KM;
      if (T >= 720 || x.loops < h || (x.loops === h && x.fail !== h)) return;
      const t = x.times[h]; if (t === undefined) return;
      if (m < Math.min(t, 60)) { const f = m / t; km += f * KM; const [px, py] = pos(f); dots += `<circle class="${x.fail === h ? 'tired' : ''}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.4"/>`; inRun++; }
      else if (x.fail !== h) { const k = i % 30, row = Math.floor(i / 30); dots += `<circle class="rest" cx="${(170 + (k % 15) * 4 + (row % 2) * 2).toFixed(1)}" cy="${(60 + Math.floor(k / 15) * 4 + row * 4).toFixed(1)}" r="1.8"/>`; }
      void done;
    });
    const still = T >= 720 ? fin : race.filter(x => x.loops > h || (x.loops === h && x.fail === h && m < 60)).length;
    $('#lrDots').innerHTML = dots;
    $('#lrProg').setAttribute('stroke-dasharray', `${T} 720`);
    $('#liveClock').textContent = clock(Math.min(T, 720)); $('#liveLoop').textContent = T >= 720 ? 'Arrivée' : `Boucle ${h + 1} · ${plural(inRun, 'coureur')} en piste`;
    $('#liveIn').textContent = still; $('#liveOut').textContent = 150 - still; $('#liveKm').textContent = Math.round(km).toLocaleString('fr-FR');
    $('#lcNow').setAttribute('x1', T / 720 * 400); $('#lcNow').setAttribute('x2', T / 720 * 400);
    range.value = Math.round(T); range.style.setProperty('--v', (T / 720 * 100) + '%');
    $('#liveFeed').innerHTML = events.filter(e => e[0] <= T).slice(-6).reverse().map(e => `<li class="${e[2]}"><time>${clock(e[0])}</time><span>${e[1]}</span></li>`).join('') || '<li class="go"><time>07:45</time><span>Les coureurs entrent dans le sas de départ…</span></li>';
  }
  function stop() { playing = false; cancelAnimationFrame(raf); play.classList.remove('on'); play.setAttribute('aria-label', 'Lancer la démonstration'); }
  function start() { if (T >= 720) T = 0; playing = true; play.classList.add('on'); play.setAttribute('aria-label', 'Mettre en pause'); let last = performance.now(); const step = now => { if (!playing) return; T = Math.min(720, T + (now - last) / 1000 * 24); last = now; draw(); if (T >= 720) stop(); else raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); }
  play.addEventListener('click', () => playing ? stop() : start());
  range.addEventListener('input', () => { stop(); T = +range.value; draw(); });
  new IntersectionObserver(es => { if (es[0].isIntersecting) { if (!playing && T === 0 && ctx.motion()) start(); } else stop(); }, { threshold: .35 }).observe(ring);
  draw();
  results(race);
}
function results(race) {
  const tb = $('#resTable tbody'); if (!tb) return;
  const hms = t => { const sec = Math.round(t * 60), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60; return h ? `${h} h ${String(m).padStart(2, '0')} min ${String(s2).padStart(2, '0')}` : `${m} min ${String(s2).padStart(2, '0')}`; };
  const sorted = ranking(race);
  tb.innerHTML = sorted.map((x, i) => `<tr data-bib="${x.bib}" class="${i === 0 ? 'win' : ''}"><td>${i === 0 ? '1<sup>er</sup> · vainqueur' : i + 1}</td><td><b>${String(x.bib).padStart(3, '0')}</b></td><td class="n">${x.loops}</td><td class="n">${(x.loops * KM).toFixed(1).replace('.', ',')}</td><td class="n">${x.loops ? hms(x.cum) : '—'}</td><td>${x.loops ? '<span class="tagf">Finisher</span>' : ''}</td></tr>`).join('');
  const cert = $('#cert');
  $('#resFind').addEventListener('input', e => {
    const n = parseInt(e.target.value, 10); $$('tr.hit', tb).forEach(r => r.classList.remove('hit'));
    const row = tb.querySelector(`tr[data-bib="${n}"]`); if (!row) { cert.hidden = true; return; }
    row.classList.add('hit'); row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const x = sorted.find(r => r.bib === n), rank = sorted.indexOf(x) + 1;
    cert.hidden = false;
    cert.innerHTML = `<div class="cert-card"><span class="cc-k">Diplôme · démonstration</span><strong>Dossard ${String(x.bib).padStart(3, '0')}</strong><p>${rank === 1 ? 'Vainqueur de la première édition' : x.loops ? `Finisher · ${plural(x.loops, 'boucle')} bouclée${x.loops > 1 ? 's' : ''}` : 'Au départ de la première édition'} · ${rank}<sup>${rank === 1 ? 'er' : 'e'}</sup> sur 150</p><div class="cc-n"><b>${(x.loops * KM).toFixed(1).replace('.', ',')} km</b><b>${x.loops ? hms(x.cum) : '—'}</b></div><span class="cc-f">La Boucle des Copains · 15 mai 2027 · Saint-Georges-d’Espéranche</span></div>`;
  });
}
// Classement : nombre de boucles terminées dans les délais, puis temps cumulé le plus petit
function ranking(race) {
  return race.map(x => ({ ...x, cum: x.times.slice(0, x.loops).reduce((a, b) => a + b, 0) })).sort((a, b) => b.loops - a.loops || a.cum - b.cum);
}

/* ---------- GPX téléchargeable ---------- */
function gpx() {
  const inC = !!(window.claude && typeof window.claude.use === 'function');
  const dlP = inC ? Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))]) : Promise.resolve(null);
  // Sur téléphone : feuille de partage (Garmin Connect, Strava, Fichiers…), préparée à l'avance pour rester dans le geste du doigt
  const mobile = /iP(hone|ad|od)|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let gpxFile = null;
  if (!inC && mobile && navigator.canShare && typeof File === 'function') {
    fetch('la-boucle-des-copains.gpx').then(r => r.ok ? r.text() : Promise.reject()).then(t => {
      const f = new File([t], 'la-boucle-des-copains.gpx', { type: 'application/gpx+xml' });
      try { if (navigator.canShare({ files: [f] })) gpxFile = f; } catch { /* rien */ }
    }).catch(() => { });
  }
  $$('.gpx-dl').forEach(a => a.addEventListener('click', async e => {
    const st = $('#gpxStatus');
    if (!inC) {
      if (gpxFile) {
        e.preventDefault();
        try { await navigator.share({ files: [gpxFile], title: 'La Boucle des Copains · parcours GPX' }); if (st) st.textContent = 'GPX envoyé. Choisis Garmin Connect, Strava, Coros… ou « Enregistrer dans Fichiers ».'; }
        catch (err) { if (err && err.name === 'AbortError') return; location.href = a.getAttribute('href'); }
        return;
      }
      if (st) st.textContent = mobile ? 'GPX téléchargé : retrouve-le dans tes téléchargements (sur iPhone : app Fichiers, dossier Téléchargements).' : 'GPX téléchargé : retrouve-le dans ton dossier Téléchargements, puis importe-le dans ton appli ou ta montre.';
      return;
    }
    e.preventDefault();
    const d = await dlP;
    if (!d) { location.href = a.getAttribute('href'); return; }
    try { const r = await fetch(a.getAttribute('href')); const txt = await r.text(); await d.save({ filename: 'la-boucle-des-copains.gpx', data: new Blob([txt], { type: 'application/gpx+xml' }) }); if (st) st.textContent = 'GPX enregistré. Importe-le dans ton appli ou ta montre.'; }
    catch { if (st) st.textContent = 'Téléchargement impossible ici : réessaie depuis le site en ligne.'; }
  }));
  const M = window.PREVIEW_MODEL;
  if (M && M.kind === 'gpx') { const k = $('#rfKm'); if (k) k.textContent = KM.toFixed(1).replace('.', ',') + ' km'; const dp = $('#rfDp'); if (dp) dp.textContent = '≈ ' + DPLUS + ' m'; }
}

/* ---------- Règlement : copier ---------- */
function rules() {
  const b = $('#rulesCopy'); if (!b) return;
  b.addEventListener('click', async () => {
    const txt = 'La Boucle des Copains · projet de règlement\n\n' + $$('#articles .art').map(a => `${$('summary', a).innerText.replace(/\s+/g, ' ').trim()}\n${$('p', a).innerText.trim()}`).join('\n\n');
    try { await navigator.clipboard.writeText(txt); $('#rulesStatus').textContent = 'Règlement copié.'; } catch { $('#rulesStatus').textContent = 'Copie impossible ici : sélectionne le texte à la main.'; }
  });
}

/* ---------- Statistiques de visite (anonymes, sans cookie publicitaire) ---------- */
function visits() {
  let doc = null, timer = 0, ready = readMine('visites').then(d => { doc = d || { first: Date.now(), jours: {} }; });
  visitHooks.push(page => {
    ready.then(() => {
      if (!doc) return; const j = today(); doc.jours = doc.jours || {}; const day = doc.jours[j] = doc.jours[j] || {};
      day[page] = (day[page] || 0) + 1; doc.last = Date.now();
      clearTimeout(timer); timer = setTimeout(() => saveDoc('visites', doc), 2500);
    });
  });
}
async function stats() {
  const box = $('#statsBody'); if (!box) return;
  let loaded = false;
  const draw = async () => {
    if (loaded) return; loaded = true;
    const D = await getDb();
    if (!D) { box.innerHTML = '<p class="wall-empty">Les statistiques de visite (sans cookie) sont consultables par l’organisation sur cloud.umami.is.</p>'; return; }
    const get = async p => { try { return rows(await D.db.collection(p).get()); } catch { return null; } };
    const [vis, al, mur, bin, ben] = await Promise.all(['visites', 'alertes', 'mur', 'binome', 'benevoles'].map(get));
    if (!vis) { box.innerHTML = '<p class="wall-empty">Cette page est réservée aux organisateurs.</p>'; return; }
    const byPage = {}, byDay = {};
    vis.forEach(v => Object.entries(v.jours || {}).forEach(([d, pages]) => Object.entries(pages).forEach(([p, n]) => { byPage[p] = (byPage[p] || 0) + n; byDay[d] = (byDay[d] || 0) + n; })));
    const views = Object.values(byPage).reduce((a, b) => a + b, 0);
    const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return [k, byDay[k] || 0, d]; });
    const maxD = Math.max(1, ...days.map(d => d[1])), pagesS = Object.entries(byPage).sort((a, b) => b[1] - a[1]), maxP = Math.max(1, ...pagesS.map(p => p[1]));
    const titles = Object.fromEntries($$('.page').map(p => [p.dataset.page, p.dataset.title]));
    box.innerHTML = `<div class="st-kpi"><div><strong>${vis.length}</strong><span>visiteurs</span></div><div><strong>${views}</strong><span>pages vues</span></div><div><strong>${al ? al.length : '—'}</strong><span>alertes d’ouverture</span></div><div><strong>${mur ? mur.length : '—'}</strong><span>sur le mur</span></div><div><strong>${bin ? bin.length : '—'}</strong><span>fiches binôme</span></div><div><strong>${ben ? ben.length : '—'}</strong><span>bénévoles</span></div></div>
      <div class="st-grid"><div class="st-card"><h3>Pages vues, 14 derniers jours</h3><div class="st-days">${days.map(([k, n, d]) => `<div title="${k} : ${n}"><i style="height:${n / maxD * 100}%"></i><span>${d.getDate()}</span></div>`).join('')}</div></div>
      <div class="st-card"><h3>Pages les plus vues</h3><ul class="st-bars">${pagesS.map(([p, n]) => `<li><span>${esc(titles[p] || p)}</span><b>${n}</b><i style="width:${n / maxP * 100}%"></i></li>`).join('') || '<li>Pas encore de visite.</li>'}</ul></div></div>
      ${al && al.length ? `<div class="st-card"><h3>Liste d’alerte (${al.length})</h3><div class="scroll"><table class="res"><thead><tr><th>Prénom</th><th>Ville</th><th>E-mail</th><th class="n">Objectif</th></tr></thead><tbody>${al.map(a => `<tr><td>${esc(a.prenom)}</td><td>${esc(a.ville)}</td><td>${esc(a.email)}</td><td class="n">${+a.objectif || ''}</td></tr>`).join('')}</tbody></table></div><button type="button" class="btn btn-orange sm" id="copyMails">Copier les adresses</button></div>` : ''}
      ${ben && ben.length ? `<div class="st-card"><h3>Bénévoles (${ben.length})</h3><div class="scroll"><table class="res"><thead><tr><th>Prénom</th><th>Contact</th><th>Message</th></tr></thead><tbody>${ben.map(b => `<tr><td>${esc(b.prenom)} ${esc(b.nom || '')}</td><td>${esc(b.contact || '')} ${esc(b.tel || '')} ${esc(b.email || '')}</td><td>${esc(b.message || ((b.creneaux || []).length ? (b.creneaux.length + ' créneau(x)') : ''))}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
      <p class="fine">Aperçu Claude : seules les personnes connectées qui ouvrent le site ici sont comptées. Sur le site hébergé, la mesure d’audience passera par un outil sans cookie.</p>`;
    const cm = $('#copyMails'); if (cm) cm.addEventListener('click', async () => { try { await navigator.clipboard.writeText(al.map(a => a.email).join(', ')); cm.textContent = 'Adresses copiées'; } catch { cm.textContent = 'Copie impossible ici'; } });
  };
  visitHooks.push(p => { if (p === 'stats') { loaded = false; draw(); } });
}

/* ---------- Initialisation ---------- */
export function init(c) {
  ctx = c;
  hideParts(); umami(); cardToggle(); subnav(); faqPage(); gformForms(); try { pack3d(ctx); } catch (e) { console.warn('pack', e); } gpx(); try { bigMap(ctx); } catch (e) { console.warn('carte', e); } dayLab(); signup(); wall(); duo(); crew(); partnersWall(); journal(); weather(); live(); rules(); visits(); stats();
  router();
}
