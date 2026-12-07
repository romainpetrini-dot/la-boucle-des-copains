// Test de tous les boutons d'action : mails, calendrier, liens externes.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [tag, vp, claude] of [['desk', { width: 1440, height: 900 }, false], ['mob', { width: 390, height: 844 }, false], ['mob-claude', { width: 390, height: 844 }, true]]) {
    const ctx = await b.newContext({ viewport: vp, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], hasTouch: tag !== 'desk', isMobile: tag !== 'desk' });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    if (claude) await p.addInitScript(() => { window.claude = { use: async () => null }; });
    await p.goto('http://localhost:8765/index.html#t'); await p.waitForTimeout(1200);
    await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}.reveal{opacity:1!important;transform:none!important}' });
    const mails = await p.$$eval('a[href^="mailto:"], [data-mail]', els => els.length);
    const res = [];
    for (let i = 0; i < mails; i++) {
      const el = (await p.$$('a[href^="mailto:"]:not(#mailApp), [data-mail]'))[i]; if (!el) continue;
      const label = (await el.textContent()).trim().slice(0, 30);
      await el.scrollIntoViewIfNeeded(); await el.click();
      await p.waitForTimeout(250);
      const st = await p.evaluate(() => ({ open: document.querySelector('#mailDialog').open, sub: document.querySelector('#mailSubject').textContent, app: document.querySelector('#mailApp').href, gm: document.querySelector('#mailGmail').href.slice(0, 60), url: location.href.slice(-12) }));
      res.push(`${label} → ${st.open ? 'fenêtre OK' : 'PAS DE FENÊTRE'} · objet « ${st.sub} »`);
      if (i === 0) {
        await p.click('#copyAddr'); await p.waitForTimeout(200);
        res.push('copie : ' + await p.textContent('#mailStatus') + ' | presse-papiers = ' + await p.evaluate(() => navigator.clipboard.readText().catch(() => '?')));
        res.push('liens : ' + st.app + ' | ' + st.gm);
      }
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      if (await p.evaluate(() => document.querySelector('#mailDialog').open)) res.push('Échap ne ferme pas');
    }
    // calendrier
    await p.click('#calBtn'); await p.waitForTimeout(200);
    const cal = await p.evaluate(() => ({ open: document.querySelector('#calDialog').open, g: document.querySelector('#gCal').href, o: document.querySelector('#oCal').href.slice(0, 70), m: document.querySelector('#mCal').href.slice(0, 70), note: document.querySelector('#calNote').textContent.slice(0, 60) }));
    res.push('calendrier : ' + (cal.open ? 'fenêtre OK' : 'PAS DE FENÊTRE') + ' | note : ' + cal.note);
    if (tag === 'desk') {
      const g = new URL(cal.g); res.push('Google : ' + [...g.searchParams].map(([k, v]) => k + '=' + v).join(' ; '));
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('#icsLink')]);
      if (dl) { const path = await dl.path(); res.push('.ics téléchargé : ' + dl.suggestedFilename() + '\n' + require('fs').readFileSync(path, 'utf8')); } else res.push('.ics : pas de téléchargement');
      await p.screenshot({ path: 'geo/cal-dialog.png' });
    }
    await p.click('#calDialog .sheet-x button'); await p.waitForTimeout(150);
    res.push('fermeture × : ' + !(await p.evaluate(() => document.querySelector('#calDialog').open)));
    if (tag === 'mob') { await p.click('a[href^="mailto:"] >> nth=0'); await p.waitForTimeout(200); await p.screenshot({ path: 'geo/mail-dialog-mob.png' }); }
    console.log('==', tag, '\n  ' + res.join('\n  ') + '\n  erreurs : ' + (errs.join(' | ') || 'aucune'));
    await ctx.close();
  }
  await b.close();
})();
