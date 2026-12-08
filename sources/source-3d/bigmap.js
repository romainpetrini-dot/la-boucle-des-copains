// Grande carte du parcours : vue satellite IGN (ou Plan IGN) en 3D avec le relief, survol au ras du tracé,
// bornes kilométriques, profil synchronisé, « Me localiser ». MapLibre est chargé seulement à l'approche de la carte.
// Images IGN Géoplateforme sans clé (Licence ouverte Etalab 2.0), relief : tuiles d'altitude libres (Terrarium, AWS Open Data).
// Les images externes ne s'affichent que sur le site hébergé : l'aperçu Claude les bloque (le tracé reste visible).
// Si MapLibre ou WebGL est indisponible, on revient à la carte 2D Leaflet (satmap.js).
import { satMap } from './satmap.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const WMTS = (layer, fmt) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${fmt}`;
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const R = 6371008.8, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const hav = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const bearing = (a, b) => { const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0])), x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1])); return (deg(Math.atan2(y, x)) + 360) % 360; };
const fmtKm = m => (m / 1000).toFixed(1).replace('.', ',');

function loadLib() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return new Promise((ok, ko) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/maplibre-gl.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'vendor/maplibre-gl-csp.js'; s.async = true;
    s.onload = () => window.maplibregl ? ok(window.maplibregl) : ko(new Error('maplibre'));
    s.onerror = ko; document.head.appendChild(s);
  });
}
function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }

export function bigMap(ctx) {
  const el = $('#satMap'), M = window.PREVIEW_MODEL; if (!el || !M || !M.latlon) return;
  let started = false;
  const io = new IntersectionObserver(es => {
    if (!es[0].isIntersecting || started) return; started = true; io.disconnect();
    if (!webgl()) { satMap(ctx.motion); return; }
    loadLib().then(ml => start(ml)).catch(e => { console.warn('carte 3D indisponible, carte 2D', e); el.innerHTML = ''; satMap(ctx.motion); });
  }, { rootMargin: '400px 0px' });
  io.observe(el);

  function start(ml) {
    ml.setWorkerUrl('vendor/maplibre-gl-csp-worker.js');
    const pts = M.latlon.map(p => [p[0], p[1]]), cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
    const total = cum[cum.length - 1];
    const idxAt = d => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; return i; };
    const at = t => { const d = ((t % 1) + 1) % 1 * total, i = idxAt(d), k = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]; };
    const ll = p => [p[1], p[0]];
    const coarse = matchMedia('(pointer: coarse)').matches;
    const lons = pts.map(p => p[1]), lats = pts.map(p => p[0]);
    const bounds = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
    // quadrillage discret (repère de mouvement quand les images ne sont pas disponibles, caché sous la photo sinon)
    const grid = [], [[w0, s0], [e0, n0]] = [[bounds[0][0] - .03, bounds[0][1] - .02], [bounds[1][0] + .03, bounds[1][1] + .02]];
    for (let y = Math.ceil(s0 / .001) * .001; y < n0; y += .001) grid.push([[w0, y], [e0, y]]);
    for (let x = Math.ceil(w0 / .0014) * .0014; x < e0; x += .0014) grid.push([[x, s0], [x, n0]]);
    const attrib = 'Images © <a href="https://geoservices.ign.fr/" target="_blank" rel="noopener noreferrer">IGN</a> · relief © <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener noreferrer">Mapzen / AWS</a>';
    const map = new ml.Map({
      container: el, attributionControl: false, maxPitch: 78, minZoom: 11, maxZoom: 19.5,
      bounds, fitBoundsOptions: { padding: 40 }, cooperativeGestures: true,
      locale: { 'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl + molette pour zoomer la carte', 'CooperativeGesturesHandler.MacHelpText': '⌘ + molette pour zoomer la carte', 'CooperativeGesturesHandler.MobileHelpText': 'Deux doigts pour déplacer la carte', 'NavigationControl.ZoomIn': 'Zoomer', 'NavigationControl.ZoomOut': 'Dézoomer', 'NavigationControl.ResetBearing': 'Remettre le nord en haut' },
      style: {
        version: 8,
        sources: {
          sat: { type: 'raster', tiles: [WMTS('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg')], tileSize: 256, maxzoom: 19, attribution: attrib },
          plan: { type: 'raster', tiles: [WMTS('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png')], tileSize: 256, maxzoom: 18, attribution: attrib },
          dem: { type: 'raster-dem', tiles: [DEM], tileSize: 256, maxzoom: 14, encoding: 'terrarium' },
          grid: { type: 'geojson', data: { type: 'Feature', geometry: { type: 'MultiLineString', coordinates: grid } } },
          route: { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: pts.map(ll) } } },
          done: { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } } }
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#0a2416' } },
          { id: 'grid', type: 'line', source: 'grid', paint: { 'line-color': '#9fd7b4', 'line-opacity': .09, 'line-width': 1 } },
          { id: 'shade', type: 'hillshade', source: 'dem', paint: { 'hillshade-shadow-color': '#000', 'hillshade-highlight-color': '#3c7a55', 'hillshade-exaggeration': .5 } },
          { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': .08, 'raster-contrast': .06, 'raster-fade-duration': 200 } },
          { id: 'plan', type: 'raster', source: 'plan', layout: { visibility: 'none' } },
          { id: 'casing', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#01150c', 'line-opacity': .6, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 6, 16, 11, 19, 20] } },
          { id: 'line', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ff6a2b', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3, 16, 5.5, 19, 11] } },
          { id: 'done', type: 'line', source: 'done', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#f6b81c', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3.5, 16, 6.5, 19, 12] } }
        ]
      }
    });
    map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-right');
    let relief = true, loaded = false, dead = false;
    // filet de sécurité : si la carte 3D ne démarre pas (navigateur, sécurité de la page), carte 2D à la place
    const guard = setTimeout(() => {
      if (loaded) return; dead = true; try { map.remove(); } catch (e) { /* rien */ }
      const wrap = el.parentNode;
      ['#smFollow', '#smView', '#smFit', '#smLocate'].forEach(q => { const b = $(q, wrap); if (b) b.replaceWith(b.cloneNode(true)); });
      $$('[data-layer]', wrap).forEach(b => b.replaceWith(b.cloneNode(true)));
      el.innerHTML = ''; el.className = 'sm-map'; const v = $('#smView'); if (v) v.hidden = true; satMap(ctx.motion);
    }, 10000);
    map.on('load', () => { loaded = true; clearTimeout(guard); try { map.setTerrain({ source: 'dem', exaggeration: 1.6 }); } catch (e) { relief = false; } overview(false); });

    // images indisponibles (aperçu Claude) : on le dit, le tracé reste
    const note = $('#smNote'); let tilesOk = false, errs = 0;
    map.on('sourcedata', e => { if ((e.sourceId === 'sat' || e.sourceId === 'plan') && e.tile && e.isSourceLoaded) { tilesOk = true; note.hidden = true; } });
    map.on('error', e => {
      const id = e.sourceId || (e.source && e.source.id);
      if (id === 'dem' && !tilesOk) { try { map.setTerrain(null); } catch (x) { /* rien */ } relief = false; }
      if ((id === 'sat' || id === 'plan') && !tilesOk && ++errs > 3) note.hidden = false;
    });

    // repères : bornes km, départ, coureur
    const marks = [];
    const mk = (html, cls, lngLat, opts = {}) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; const m = new ml.Marker({ element: d, ...opts }).setLngLat(lngLat).addTo(map); marks.push(m); return m; };
    // Les repères HTML ne suivent pas tout seuls le relief quand ses tuiles arrivent après coup (iPhone) :
    // on les recale à chaque arrivée de relief et quand la carte se pose, sinon ils restent décalés jusqu'au premier toucher.
    let reRaf = 0;
    const refresh = () => { if (reRaf) return; reRaf = requestAnimationFrame(() => { reRaf = 0; try { map.triggerRepaint(); } catch (e) { /* rien */ } marks.forEach(m => { try { m.setLngLat(m.getLngLat()); } catch (e) { /* rien */ } }); }); };
    // l'image du relief n'est pas toujours redessinée quand ses tuiles arrivent : on force un nouveau rendu à quelques reprises
    map.once('load', () => [600, 1500, 3000, 6000, 10000].forEach(ms => setTimeout(refresh, ms)));
    map.on('sourcedata', e => { if (e.sourceId === 'dem' || e.sourceId === 'sat' || e.sourceId === 'plan') refresh(); });
    map.on('terrain', refresh); map.on('idle', refresh); map.on('resize', refresh);
    // et à chaque image dessinée (une dizaine de repères : coût négligeable), pour qu'ils collent toujours au tracé
    map.on('render', () => marks.forEach(m => { try { m.setLngLat(m.getLngLat()); } catch (e) { /* rien */ } }));
    for (let k = 1; k < Math.floor(total / 1000) + (total % 1000 > 200 ? 1 : 0); k++) mk(`<span>${k}</span>`, 'sm-km', ll(at(k * 1000 / total))).getElement().title = `Kilomètre ${k}`;
    // flèches de sens de course : l'icône pointe vers le haut (nord), on la tourne du cap du tracé (mesuré sur ± 30 m).
    // Placées hors du tronçon commun départ/arrivée (parcouru dans les deux sens).
    const dd = 30 / total;
    [.25, .42, .58, .75].forEach(t => mk('<i></i>', 'sm-arrow', ll(at(t)), { rotation: bearing(at(t - dd), at(t + dd)), rotationAlignment: 'map', pitchAlignment: 'map' }));
    // étiquette posée au-dessus du point de départ (rien du tracé n'est au nord du départ) : elle ne cache plus le parcours
    mk('<span>Départ · arrivée</span>', 'sm-start', ll(pts[0]), { anchor: 'bottom', offset: [0, -16] });
    const runner = mk('<i></i>', 'sm-runner', ll(pts[0]));

    // position (synchronisée avec le profil)
    const pf = $('#pfRange'), lab = $('#smPos'); let cur = 0, quiet = false;
    function setPos(t) {
      cur = ((t % 1) + 1) % 1; const p = at(cur), d = cur * total, i = idxAt(d);
      runner.setLngLat(ll(p));
      map.getSource('done') && map.getSource('done').setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: cur > 0 ? [...pts.slice(0, i), p].map(ll) : [] } });
      if (lab) lab.textContent = `km ${fmtKm(d)} · ${Math.round(M.altitude ? M.altitude(cur) : 0)} m`;
    }
    const syncProfile = () => { if (!pf) return; quiet = true; pf.value = Math.round(cur * 1000); pf.style.setProperty('--v', cur * 100 + '%'); pf.dispatchEvent(new Event('input')); quiet = false; };
    if (pf) pf.addEventListener('input', () => { if (quiet || dead) return; stopFly(); setPos(+pf.value / 1000); map.easeTo({ center: ll(at(cur)), duration: 300 }); });

    // vues
    const fb = $('#smFollow'), vb = $('#smView'); let tilt = true;
    let touched = false;
    // marges laissées libres par le profil (en haut) et les boutons (en bas)
    function pads() {
      const w = el.getBoundingClientRect(), pr = $('#smProf'), ac = $('.sm-actions', el.parentNode);
      const top = pr ? pr.getBoundingClientRect().bottom - w.top + 24 : 90, bot = ac ? w.bottom - ac.getBoundingClientRect().top + 30 : 110;
      const side = w.width < 600 ? 24 : 50;
      return { top: Math.min(top, w.height * .4), bottom: Math.min(bot, w.height * .35), left: side, right: side + 70 };   // à droite : place pour l'étiquette « Départ · arrivée »
    }
    function overview(anim = true) {
      const flat = map.cameraForBounds(bounds, { padding: pads() });
      if (!flat) return;
      const cam = { center: flat.center, zoom: flat.zoom - (tilt ? .25 : 0), pitch: tilt ? 50 : 0, bearing: tilt ? -25 : 0 };
      if (anim) map.flyTo({ ...cam, duration: 1600, essential: true }); else map.jumpTo(cam);
    }
    map.once('idle', () => { if (!touched && !flying) overview(false); });
    new ResizeObserver(() => { if (!touched && !flying) { map.resize(); overview(false); } }).observe(el);
    el.addEventListener('pointerdown', () => { touched = true; });
    // survol : la caméra suit le coureur, au ras du tracé, dans le sens de la course
    let flying = false, raf = 0, brg = 0;
    function stopFly() { if (!flying) return; flying = false; cancelAnimationFrame(raf); fb.classList.remove('on'); fb.setAttribute('aria-pressed', 'false'); fb.textContent = 'Survoler la boucle'; }
    function startFly() {
      flying = true; fb.classList.add('on'); fb.setAttribute('aria-pressed', 'true'); fb.textContent = 'Arrêter le survol';
      brg = map.getBearing(); let last = performance.now(), age = 0;
      const step = now => {
        if (!flying) return;
        const dt = Math.min(.05, (now - last) / 1000); last = now; age += dt;
        // la caméra rejoint d'abord le coureur, puis le suit au ras du tracé
        if (age > 1.2) setPos(cur + dt * 55 / total * Math.min(1, (age - 1.2) / 1.5));     // ≈ 55 m/s : la boucle en moins de 2 minutes
        const want = bearing(at(cur), at(cur + 90 / total)), k = 1 - Math.pow(age < 1.2 ? .08 : .25, dt);
        brg = (brg + ((((want - brg + 540) % 360) - 180) * k) + 360) % 360;
        const c = map.getCenter(), t = ll(at(cur + 25 / total)), kc = age < 1.6 ? 1 - Math.pow(.02, dt) : 1;
        map.jumpTo({ center: [c.lng + (t[0] - c.lng) * kc, c.lat + (t[1] - c.lat) * kc], bearing: brg, zoom: map.getZoom() + (16.7 - map.getZoom()) * (1 - Math.pow(.1, dt)), pitch: map.getPitch() + ((tilt ? 66 : 0) - map.getPitch()) * (1 - Math.pow(.1, dt)) });
        syncProfile();
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    fb.addEventListener('click', () => flying ? (stopFly(), overview()) : startFly());
    $('#smFit').addEventListener('click', () => { stopFly(); touched = false; overview(); });
    if (vb) vb.addEventListener('click', () => {
      tilt = !tilt; vb.textContent = tilt ? 'Vue du dessus' : 'Vue en relief'; vb.setAttribute('aria-pressed', String(!tilt));
      if (!flying) overview(); else map.easeTo({ pitch: tilt ? 66 : 0 });
    });
    ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'].forEach(ev => map.on(ev, e => { if (e.originalEvent) stopFly(); }));

    // fonds de carte
    $$('[data-layer]').forEach(b => b.addEventListener('click', () => {
      const plan = b.dataset.layer === 'plan';
      map.setLayoutProperty('plan', 'visibility', plan ? 'visible' : 'none'); map.setLayoutProperty('sat', 'visibility', plan ? 'none' : 'visible');
      $$('[data-layer]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    }));

    // me localiser
    const lb = $('#smLocate'), st = $('#smStatus'); let me = null, watch = null;
    lb.addEventListener('click', () => {
      if (!navigator.geolocation) { st.textContent = 'Localisation indisponible sur cet appareil.'; return; }
      if (watch !== null) { navigator.geolocation.clearWatch(watch); watch = null; lb.classList.remove('on'); st.textContent = ''; if (me) { me.remove(); me = null; } return; }
      st.textContent = 'Recherche de ta position…';
      watch = navigator.geolocation.watchPosition(pos => {
        const p = [pos.coords.latitude, pos.coords.longitude]; lb.classList.add('on'); stopFly();
        if (!me) me = mk('<i></i>', 'sm-me', ll(p)); else me.setLngLat(ll(p));
        let best = 1e12, bi = 0; pts.forEach((q, i) => { const d = hav(p, q); if (d < best) { best = d; bi = i; } });
        st.textContent = best < 60 ? `Tu es sur la boucle, au km ${fmtKm(cum[bi])}.` : best < 5000 ? `Tu es à ${Math.round(best / 10) * 10} m du parcours (point le plus proche : km ${fmtKm(cum[bi])}).` : `Tu es à ${Math.round(best / 1000)} km du parcours.`;
        if (best < 5000) map.fitBounds([[Math.min(p[1], pts[bi][1]), Math.min(p[0], pts[bi][0])], [Math.max(p[1], pts[bi][1]), Math.max(p[0], pts[bi][0])]], { padding: 120, maxZoom: 17, pitch: 0 });
      }, () => { st.textContent = 'Position refusée ou indisponible ici. Sur le site en ligne, autorise la localisation pour te situer sur la boucle.'; watch = null; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
    });

    new IntersectionObserver(es => { if (!es[0].isIntersecting) stopFly(); }).observe(el);
    setPos(0);
    el.classList.add('is-3d');
    if (/[?&]mapdebug/.test(location.search)) window.__map = { map, setPos, startFly, stopFly, overview, get relief() { return relief; } };
    void coarse;
  }
}
