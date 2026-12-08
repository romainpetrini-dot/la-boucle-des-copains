// Carte satellite du parcours (Leaflet + images IGN Géoplateforme, sans clé, Licence ouverte Etalab 2.0).
// Les images ne se chargent que sur le site hébergé : l'aperçu Claude bloque les images externes.
// Sans images, la carte garde le tracé, les bornes kilométriques et le suivi, sur fond sombre.
import L from 'leaflet';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const WMTS = (layer, fmt) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${fmt}`;
const R = 6371008.8, rad = d => d * Math.PI / 180;
const hav = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

export function satMap(motion) {
  const el = $('#satMap'), M = window.PREVIEW_MODEL; if (!el || !M || !M.latlon) return;
  const pts = M.latlon, cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
  const total = cum[cum.length - 1];
  const at = t => { const d = ((t % 1) + 1) % 1 * total; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const k = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]; };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const map = L.map(el, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, dragging: !coarse, tap: false, zoomSnap: .25, maxZoom: 19, minZoom: 12 });
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(map);
  map.attributionControl.setPrefix(false);
  const attrib = 'Images © <a href="https://geoservices.ign.fr/" target="_blank" rel="noopener noreferrer">IGN</a> · Licence ouverte';
  const sat = L.tileLayer(WMTS('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'), { maxZoom: 19, maxNativeZoom: 19, attribution: attrib, crossOrigin: false });
  const plan = L.tileLayer(WMTS('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'), { maxZoom: 19, maxNativeZoom: 18, attribution: attrib });
  let tilesOk = false, tileErr = 0;
  const note = $('#smNote');
  [sat, plan].forEach(l => { l.on('tileload', () => { tilesOk = true; el.classList.remove('no-tiles'); }); l.on('tileerror', () => { tileErr++; if (!tilesOk && tileErr > 3) { el.classList.add('no-tiles'); note.hidden = false; } }); });
  sat.addTo(map);
  // tracé : halo sombre + ligne orange + sens de course
  const line = pts.map(p => [p[0], p[1]]);
  L.polyline(line, { color: '#01150c', weight: 11, opacity: .55, interactive: false }).addTo(map);
  const done = L.polyline([], { color: '#f6b81c', weight: 7, opacity: 1, interactive: false });
  L.polyline(line, { color: '#ff6a2b', weight: 5, opacity: 1, lineJoin: 'round' }).addTo(map);
  done.addTo(map);
  // bornes kilométriques
  for (let k = 1; k < Math.floor(total / 1000) + (total % 1000 > 200 ? 1 : 0); k++) {
    L.marker(at(k * 1000 / total), { icon: L.divIcon({ className: 'sm-km', html: `<span>${k}</span>`, iconSize: [26, 26] }), keyboard: false, title: `Kilomètre ${k}` }).addTo(map);
  }
  // flèches de sens
  [.25, .42, .58, .75].forEach(t => {
    const a = at(t - 30 / total), b = at(t + 30 / total), ang = Math.atan2((b[1] - a[1]) * Math.cos(rad(a[0])), b[0] - a[0]) * 180 / Math.PI;
    L.marker(at(t), { icon: L.divIcon({ className: 'sm-arrow', html: `<i style="transform:rotate(${ang}deg)"></i>`, iconSize: [22, 22] }), keyboard: false, interactive: false }).addTo(map);
  });
  L.marker(pts[0], { icon: L.divIcon({ className: 'sm-start', html: '<span>Départ · arrivée</span>', iconSize: [130, 30], iconAnchor: [138, 15] }), keyboard: false }).addTo(map);
  const runner = L.marker(pts[0], { icon: L.divIcon({ className: 'sm-runner', html: '<i></i>', iconSize: [22, 22] }), keyboard: false, zIndexOffset: 1000 }).addTo(map);
  const bounds = L.latLngBounds(line);
  const fitAll = () => { const w = el.getBoundingClientRect(), pr = document.querySelector('#smProf'), top = pr ? pr.getBoundingClientRect().bottom - w.top + 16 : 24; map.fitBounds(bounds, { paddingTopLeft: [24, Math.max(24, Math.min(top, w.height * .4))], paddingBottomRight: [24, 24] }); };
  fitAll();
  new ResizeObserver(() => { map.invalidateSize(); if (!touched) fitAll(); }).observe(el);
  let touched = false;
  el.addEventListener('pointerdown', () => { touched = true; });

  // position sur la boucle (synchronisée avec le profil)
  let cur = 0;
  function setPos(t, pan) {
    cur = t; const p = at(t); runner.setLatLng(p);
    const d = t * total; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
    done.setLatLngs(t > 0 ? [...line.slice(0, i), p] : []);
    if (pan) map.panTo(p, { animate: false });
    const lab = $('#smPos'); if (lab) lab.textContent = `km ${(d / 1000).toFixed(1).replace('.', ',')}`;
  }
  const pf = $('#pfRange');
  let quiet = false;
  if (pf) pf.addEventListener('input', () => { if (quiet) return; stopFollow(); setPos(+pf.value / 1000, false); });

  // survol : le point avance, la carte suit à hauteur de rue
  const fb = $('#smFollow'); let raf = 0, following = false;
  function stopFollow() { following = false; cancelAnimationFrame(raf); if (fb) { fb.classList.remove('on'); fb.setAttribute('aria-pressed', 'false'); fb.textContent = 'Parcourir la boucle'; } }
  function startFollow() {
    following = true; fb.classList.add('on'); fb.setAttribute('aria-pressed', 'true'); fb.textContent = 'Arrêter';
    map.setView(at(cur), 17, { animate: false }); let last = performance.now();
    const step = now => { if (!following) return; const dt = Math.min(.05, (now - last) / 1000); last = now; let t = cur + dt / 70; if (t >= 1) t = 0; setPos(t, true); if (pf) { pf.value = Math.round(t * 1000); pf.style.setProperty('--v', t * 100 + '%'); quiet = true; pf.dispatchEvent(new Event('input')); quiet = false; } raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  if (fb) fb.addEventListener('click', () => following ? (stopFollow(), fitAll()) : startFollow());
  const fa = $('#smFit'); if (fa) fa.addEventListener('click', () => { stopFollow(); touched = false; fitAll(); });

  // fonds
  $$('[data-layer]').forEach(b => b.addEventListener('click', () => {
    const want = b.dataset.layer === 'plan' ? plan : sat, other = want === sat ? plan : sat;
    if (!map.hasLayer(want)) { map.removeLayer(other); want.addTo(map); want.bringToBack(); }
    $$('[data-layer]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  }));

  // me localiser : distance au parcours (fonctionne sur le site hébergé, avec l'accord de la personne)
  const lb = $('#smLocate'); let me = null, watch = null;
  if (lb) lb.addEventListener('click', () => {
    const st = $('#smStatus');
    if (!navigator.geolocation) { st.textContent = 'Localisation indisponible sur cet appareil.'; return; }
    if (watch !== null) { navigator.geolocation.clearWatch(watch); watch = null; lb.classList.remove('on'); st.textContent = ''; if (me) { map.removeLayer(me); me = null; } return; }
    st.textContent = 'Recherche de ta position…';
    watch = navigator.geolocation.watchPosition(pos => {
      const p = [pos.coords.latitude, pos.coords.longitude]; lb.classList.add('on');
      if (!me) me = L.marker(p, { icon: L.divIcon({ className: 'sm-me', html: '<i></i>', iconSize: [20, 20] }), zIndexOffset: 2000 }).addTo(map); else me.setLatLng(p);
      let best = 1e12, bi = 0; pts.forEach((q, i) => { const d = hav(p, q); if (d < best) { best = d; bi = i; } });
      st.textContent = best < 60 ? `Tu es sur la boucle, au km ${(cum[bi] / 1000).toFixed(1).replace('.', ',')}.` : best < 5000 ? `Tu es à ${Math.round(best / 10) * 10} m du parcours (point le plus proche : km ${(cum[bi] / 1000).toFixed(1).replace('.', ',')}).` : `Tu es à ${Math.round(best / 1000)} km du parcours.`;
      if (best < 5000) map.fitBounds(L.latLngBounds([p, pts[bi]]).pad(.6), { maxZoom: 17 });
    }, () => { st.textContent = 'Position refusée ou indisponible ici. Sur le site en ligne, autorise la localisation pour te situer sur la boucle.'; watch = null; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
  });

  // téléphone : un doigt fait défiler la page ; on active la carte d'un toucher
  if (coarse) {
    const ov = $('#smTouch');
    if (ov) { ov.hidden = false; ov.addEventListener('click', () => { map.dragging.enable(); map.touchZoom.enable(); ov.hidden = true; el.classList.add('active'); }); }
    map.touchZoom.disable();
    new IntersectionObserver(es => { if (!es[0].isIntersecting && ov) { map.dragging.disable(); map.touchZoom.disable(); ov.hidden = false; el.classList.remove('active'); stopFollow(); } }).observe(el);
  } else { el.addEventListener('click', () => map.scrollWheelZoom.enable()); el.addEventListener('mouseleave', () => map.scrollWheelZoom.disable()); }
  new IntersectionObserver(es => { if (!es[0].isIntersecting) stopFollow(); }).observe(el);
  void motion;
  return map;
}
