// Audit strict de mise en page : en-tête + accueil + chapitres sur une grille de tailles d'écran.
const { chromium } = require('playwright');
const W = [1920, 1536, 1440, 1366, 1280, 1180, 1024, 900, 768], H = [1080, 900, 768, 700, 650, 600, 540];
const extra = [[390, 844], [360, 640], [414, 896], [375, 667], [820, 1180]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const sizes = []; for (const w of W) for (const h of H) sizes.push([w, h]); sizes.push(...extra);
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('http://localhost:8765/index.html#accueil-test'); // hash : pas de film, test direct
  await p.waitForTimeout(1500);
  let bad = 0;
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
    const total = await p.evaluate(() => document.querySelector('#accueil').offsetHeight - innerHeight);
    const issues = [];
    for (const f of [0, .38, .62, .9]) {
      await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), total * f); await p.waitForTimeout(f === 0 ? 350 : 250);
      const r = await p.evaluate(() => {
        const out = [], hb = document.querySelector('header').getBoundingClientRect().bottom;
        // en-tête
        for (const el of document.querySelectorAll('header .brand, header nav a, header .head-cta, header .menu-btn')) {
          const cs = getComputedStyle(el); if (cs.display === 'none' || getComputedStyle(el.parentElement).display === 'none') continue;
          const r = el.getBoundingClientRect(); if (r.right > innerWidth + 0.5 || r.left < 0) out.push('en-tête déborde : ' + (el.textContent.trim() || el.className));
        }
        const nav = document.querySelector('header nav'), brand = document.querySelector('.brand').getBoundingClientRect();
        if (getComputedStyle(nav).display !== 'none' && nav.getBoundingClientRect().left < brand.right) out.push('menu sur le logo');
        // chapitre actif : chaque élément visible doit être entre l'en-tête et le bas de l'écran
        const ch = document.querySelector('.chapter.is-on'); if (!ch) return ['pas de chapitre'];
        for (const el of ch.querySelectorAll('*')) {
          const r = el.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(el).display === 'none') continue;
          if (!el.children.length || el.matches('.digits,.btn')) {
            if (r.top < hb - 1) { out.push(`ch${ch.dataset.ch} sous l'en-tête : "${el.textContent.trim().slice(0, 30)}"`); break; }
            if (r.bottom > innerHeight + 1) { out.push(`ch${ch.dataset.ch} coupé en bas : "${el.textContent.trim().slice(0, 30)}"`); break; }
            if (r.right > innerWidth + 1) { out.push(`ch${ch.dataset.ch} coupé à droite : "${el.textContent.trim().slice(0, 30)}"`); break; }
          }
        }
        const hud = document.querySelector('.stage-hud'), hs = getComputedStyle(hud);
        if (hs.opacity > .1 && hs.display !== 'none') { const a = hud.getBoundingClientRect(), c = ch.getBoundingClientRect(); for (const el of ch.querySelectorAll('h1,h2,p,.btn,.when,.flap')) { const e = el.getBoundingClientRect(); if (!(a.right < e.left || a.left > e.right || a.bottom < e.top || a.top > e.bottom)) { out.push(`ch${ch.dataset.ch} touche l'heure simulée`); break; } } }
        const cue = document.querySelector('.scroll-cue'); if (getComputedStyle(cue).display !== 'none' && +getComputedStyle(cue).opacity > .1) { const a = cue.getBoundingClientRect(); for (const el of ch.querySelectorAll('.btn,.fine,.flap')) { const e = el.getBoundingClientRect(); if (e.width && !(a.right < e.left || a.left > e.right || a.bottom < e.top || a.top > e.bottom)) { out.push('« Fais défiler » touche ' + el.className); break; } } }
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('débordement horizontal');
        return out;
      });
      issues.push(...r);
    }
    const u = [...new Set(issues)];
    if (u.length) { bad++; console.log(`${w}x${h} :`, u.join(' | ')); await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(300); await p.screenshot({ path: `geo/${w}x${h}.png` }); }
  }
  console.log(`Tailles testées : ${sizes.length}, avec problème : ${bad}`);
  await b.close();
})();
