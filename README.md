# La Boucle des Copains — site web

Site de la course backyard **La Boucle des Copains** (Saint-Georges-d'Espéranche, samedi 15 mai 2027).

- Site statique (HTML/CSS/JS), sans étape de build : Netlify publie la racine du dépôt (`netlify.toml`).
- Chaque modification poussée sur la branche `main` est mise en ligne automatiquement sur https://laboucledescopains.fr.
- `config.js` : les faits affichés (date, tarifs, liens…).
- `app.js` est compilé (esbuild) à partir de `sources/source-3d/main.js` ; `sources/` n'est pas publié.
