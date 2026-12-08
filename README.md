# La Boucle des Copains — site web

Site de la course backyard **La Boucle des Copains** (Saint-Georges-d'Espéranche, samedi 15 mai 2027).

- Site statique (HTML/CSS/JS), sans étape de build : Netlify publie le dossier `dist/` (`netlify.toml`).
- Chaque modification poussée sur la branche `main` est mise en ligne automatiquement sur https://laboucledescopains.fr.
- `dist/config.js` : les faits affichés (date, tarifs, liens…).
- `dist/app.js` est compilé (esbuild) à partir de `sources/source-3d/main.js` ; `sources/` n'est pas publié.
- Si le dossier de publication est réglé dans l'interface Netlify, il doit être `dist`.
- Le dépôt est public : c'est nécessaire pour que Netlify accepte les mises à jour faites par Claude (offre gratuite).

## Mettre à jour le site
Netlify publie la branche `claude/project-thread-dikh6q` (branche par défaut du dépôt). Pousser chaque modification sur cette branche **et** sur `main` pour les garder identiques. Chaque mise en ligne coûte 15 crédits Netlify (offre gratuite).
