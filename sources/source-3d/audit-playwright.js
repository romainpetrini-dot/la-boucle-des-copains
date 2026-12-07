// Audit complet : film, lisibilité (texte masqué, superposé ou rogné), débordements, boutons, liens, fonctions.
const { chromium } = require('playwright');
const OUT = process.argv[2];
const VPS0 = [['desk', { width: 1440, height: 900 }], ['tab', { width: 1024, height: 768 }], ['mob', { width: 390, height: 844 }], ['small', { width: 360, height: 640 }], ['lap', { width: 1366, height: 650 }], ['mid', { width: 1280, height: 600 }], ['tabp', { width: 768, height: 1024 }]];
const VPS = VPS0.filter(v => !process.argv[3] || process.argv[3].split(',').includes(v[0]));
const report = [];
const log = (...a) => { const s = a.join(' '); report.push(s); console.log(s); };

async function textCheck(p, tag) {
  return p.evaluate(async (tag) => {
    const issues = [];
    const sel = 'main h1,main h2,main h3,main p,main li,main a,main button,main dt,main dd,main summary,main label>span,main small,main strong,main .kpis span,main output,footer summary,footer button,footer a';
    const els = [...document.querySelectorAll(sel)].filter(el => {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false;
      if (el.closest('.chapter') || el.closest('[hidden]') || el.closest('details:not([open]) > :not(summary)')) return false;
      const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && el.textContent.trim().length > 0;
    });
    const header = document.querySelector('header').getBoundingClientRect().bottom;
    for (const el of els) {
      el.scrollIntoView({ block: 'center' });
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const r = el.getBoundingClientRect();
      if (r.top < header || r.bottom > innerHeight) continue; // trop grand ou sous l'en-tête : ignoré
      // opacité effective
      let o = 1, n = el; while (n && n !== document.body) { o *= +getComputedStyle(n).opacity; n = n.parentElement; }
      if (o < .5 && !el.closest('.reveal')) issues.push(`${tag} PEU VISIBLE (opacité ${o.toFixed(2)}) : "${el.textContent.trim().slice(0, 50)}"`);
      const pts = [[.5, .5], [.15, .5], [.85, .5]];
      for (const [fx, fy] of pts) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        if (x < 0 || x >= innerWidth) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit && !(hit === el || el.contains(hit) || hit.contains(el))) { issues.push(`${tag} MASQUÉ : "${el.textContent.trim().slice(0, 50)}" sous <${hit.tagName.toLowerCase()} class="${hit.className}">`); break; }
      }
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible') issues.push(`${tag} ROGNÉ : "${el.textContent.trim().slice(0, 50)}"`);
      if (r.right > innerWidth + 1 || r.left < -1) issues.push(`${tag} HORS ÉCRAN : "${el.textContent.trim().slice(0, 50)}"`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push(`${tag} DÉBORDEMENT HORIZONTAL de la page : ${document.documentElement.scrollWidth}px`);
    return [...new Set(issues)];
  }, tag);
}

async function chapterCheck(p, tag) {
  // Récit 3D : à chaque chapitre, le texte ne doit pas passer sous l'en-tête ni sous le HUD
  const H = await p.evaluate(() => document.querySelector('#accueil').offsetHeight - innerHeight);
  const res = [];
  for (const f of [0, .38, .62, .9]) {
    await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), H * f); await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const ch = document.querySelector('.chapter.is-on'); if (!ch) return 'aucun chapitre actif';
      const c = ch.getBoundingClientRect(), h = document.querySelector('header').getBoundingClientRect(), hud = document.querySelector('.stage-hud').getBoundingClientRect();
      const out = [];
      if (c.top < h.bottom) out.push(`chapitre ${ch.dataset.ch} passe sous l'en-tête (${Math.round(c.top)} < ${Math.round(h.bottom)})`);
      if (c.bottom > innerHeight) out.push(`chapitre ${ch.dataset.ch} dépasse en bas`);
      const inter = !(hud.right < c.left || hud.left > c.right || hud.bottom < c.top || hud.top > c.bottom);
      if (inter && getComputedStyle(document.querySelector('.stage-hud')).display !== 'none') out.push(`chapitre ${ch.dataset.ch} chevauche l'heure simulée`);
      return out.join(' ; ');
    });
    if (r) res.push(`${tag} ${r}`);
    await p.screenshot({ path: `${OUT}/${tag}-story-${f}.png` });
  }
  return res;
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [tag, vp] of VPS) {
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1, isMobile: tag === 'mob' || tag === 'small', hasTouch: tag === 'mob' || tag === 'small' });
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.goto('http://localhost:8765/index.html');
    // Film : démarre seul ?
    await p.waitForTimeout(600);
    const f0 = await p.evaluate(() => ({ on: document.querySelector('#film').classList.contains('on'), muted: document.querySelector('#filmVideo').muted, paused: document.querySelector('#filmVideo').paused, unmute: !document.querySelector('#filmUnmute').hidden }));
    log(tag, 'FILM au chargement :', JSON.stringify(f0));
    if (tag === 'desk' || tag === 'small') for (const t of [1.5, 4.6, 7.8, 11.2, 12.9]) {
      await p.evaluate(t => { const v = document.querySelector('#filmVideo'); v.currentTime = t; }, t); await p.waitForTimeout(1100);
      const n = await p.evaluate(() => document.querySelectorAll('#filmLines .scene:not(.out)').length);
      if (n > 1) log(tag, `FILM t=${t}: ${n} scènes superposées`);
      const clip = await p.evaluate(() => [...document.querySelectorAll('#filmLines .scene:not(.out) .ln')].filter(l => l.scrollWidth > l.clientWidth + 2 || l.firstChild.getBoundingClientRect().height > l.getBoundingClientRect().height + 4).map(l => l.textContent));
      if (clip.length) log(tag, `FILM t=${t}: ligne rognée/coupée`, clip.join(' | '));
      await p.screenshot({ path: `${OUT}/${tag}-film-${t}.png` });
    }
    // Premier geste = son
    await p.mouse.click(vp.width / 2, vp.height / 3);
    await p.waitForTimeout(300);
    log(tag, 'FILM après un geste : muted =', await p.evaluate(() => document.querySelector('#filmVideo').muted));
    await p.click('#filmSkip'); await p.waitForTimeout(1500);
    log(tag, 'FILM fermé :', await p.evaluate(() => !document.querySelector('#film').classList.contains('on')));
    (await chapterCheck(p, tag)).forEach(x => log(x));
    (await textCheck(p, tag)).forEach(x => log(x));
    // Liens
    const links = await p.evaluate(() => [...document.querySelectorAll('a')].map(a => ({ t: a.textContent.trim().slice(0, 40), h: a.getAttribute('href') || '', ok: (a.getAttribute('href') || '').startsWith('#') ? !!document.querySelector(a.getAttribute('href') === '#' ? 'body' : a.getAttribute('href')) : !!a.getAttribute('href') })));
    links.filter(l => !l.ok).forEach(l => log(tag, 'LIEN CASSÉ', l.t, l.h));
    if (tag === 'desk') { const ext = [...new Set(links.filter(l => /^https?:/.test(l.h)).map(l => l.h))]; log('Liens externes :', ext.length, '\n  ' + ext.map(h => h.slice(0, 110)).join('\n  ')); log('Liens mailto :', links.filter(l => l.h.startsWith('mailto')).length, '· liens internes :', links.filter(l => l.h.startsWith('#')).length); }
    // Fonctions
    const fx = await p.evaluate(async () => {
      const $ = s => document.querySelector(s), w = ms => new Promise(r => setTimeout(r, ms)), r = {};
      const click = s => { $(s).scrollIntoView({ block: 'center' }); $(s).click(); };
      document.querySelectorAll('.presets button')[2].click(); await w(50); r.presetAmbitieux = $('#kLoops').textContent + ' boucles / ' + $('#verdict').textContent.slice(0, 60);
      document.querySelectorAll('.presets button')[0].click(); await w(50); r.presetDecouverte = $('#kLoops').textContent + ' boucles, ' + $('#kKm').textContent + ' km, arrivée ' + $('#kEnd').textContent;
      $('#goal').value = 12; $('#pace').value = 59; $('#fat').value = 5; $('#goal').dispatchEvent(new Event('input')); await w(50); r.horsDelai = $('#verdict').textContent.slice(0, 70);
      $('#cardName').value = 'Camille'; click('#makeCard'); await w(1500); r.carte = ($('#cardImg').src || '').slice(0, 22) + ' visible=' + !$('#cardImg').hidden;
      click('#copyMsg'); await w(300); r.copie = $('#cardStatus').textContent.slice(0, 50);
      $('#pfRange').value = 500; $('#pfRange').dispatchEvent(new Event('input')); r.profil = $('#pfKm').textContent + ' ' + $('#pfAlt').textContent;
      click('#exFly'); await w(1200); r.survol = $('#exFly').getAttribute('aria-pressed') + ' pos=' + $('#pfRange').value; click('#exFly');
      click('#exTop'); await w(200); click('#exReset'); await w(200); r.vues = 'ok';
      const d = document.querySelector('.faq details'); d.querySelector('summary').click(); await w(50); r.faq = d.open;
      click('#motionBtn'); r.anim = $('#motionBtn').textContent; click('#motionBtn'); r.anim += ' → ' + $('#motionBtn').textContent;
      r.cal = ['#gCal', '#oCal', '#mCal'].map(s => !!$(s).href).join(',');
      r.compteur = [...document.querySelectorAll('#countdown .fd b')].map(b => b.textContent).join('');
      r.dossards = document.querySelectorAll('#bibs i').length;
      return r;
    });
    log(tag, 'FONCTIONS', JSON.stringify(fx));
    if (await p.isVisible('#menuBtn')) {
      await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.click('#menuBtn'); await p.waitForTimeout(300);
      const open = await p.evaluate(() => !document.querySelector('#mobileNav').hidden);
      await p.screenshot({ path: `${OUT}/${tag}-menu.png` });
      await p.click('#mobileNav a[href="#infos"]'); await p.waitForTimeout(1500);
      log(tag, 'MENU mobile ouvert =', open, '· après clic : fermé =', await p.evaluate(() => document.querySelector('#mobileNav').hidden), '· arrivé sur Infos =', await p.evaluate(() => { const r = document.querySelector('#infos').getBoundingClientRect(); return r.top < 200 && r.bottom > 0; }));
    } else {
      await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(400);
      await p.click('header nav a[href="#parcours"]'); await p.waitForTimeout(1500);
      log(tag, 'NAV → Parcours :', await p.evaluate(() => Math.round(document.querySelector('#parcours').getBoundingClientRect().top)));
    }
    // Revoir le film
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(500);
    await p.click('#replayFilm'); await p.waitForTimeout(1200);
    log(tag, 'REVOIR LE FILM : ouvert =', await p.evaluate(() => document.querySelector('#film').classList.contains('on')), 'son =', await p.evaluate(() => !document.querySelector('#filmVideo').muted));
    await p.click('#filmSound'); log(tag, 'Bouton son :', await p.evaluate(() => document.querySelector('#filmSound').textContent));
    await p.click('#filmSkip'); await p.waitForTimeout(1300);
    for (const id of ['format', 'simulateur', 'parcours', 'inscriptions', 'esprit', 'partenaires', 'infos', 'communaute']) {
      await p.evaluate(id => document.getElementById(id).scrollIntoView(), id); await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/${tag}-s-${id}.png` });
    }
    log(tag, 'ERREURS JS :', errs.length ? errs.join(' | ') : 'aucune');
    await p.close();
  }
  await b.close();
  require('fs').writeFileSync(OUT + '/report.txt', report.join('\n'));
})();
