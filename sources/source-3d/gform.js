// Formulaire Google unique : toutes les demandes du site (bénévoles, alerte, t-shirt, partenaire, binôme, question)
// arrivent dans un seul Google Form, et donc dans un seul Google Sheets.
// Réglage dans config.js : googleForm.url (lien « Envoyer » du formulaire) et googleForm.motifEntry (ex. entry.123456789,
// tiré du lien prérempli). Tant que l'url est vide, le site garde son fonctionnement actuel.
const G = (window.EVENT_CONFIG && window.EVENT_CONFIG.googleForm) || {};
// Les libellés doivent être EXACTEMENT ceux des choix de la 1re question du Google Form.
export const MOTIFS = {
  benevole: 'Devenir bénévole',
  inscriptions: 'Alerte ouverture des inscriptions',
  tshirt: 'Commander un t-shirt',
  partenaire: 'Devenir partenaire',
  binome: 'Trouver un binôme',
  question: 'Poser une question'
};
const ok = /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)/.test(G.url || '');
export const gformOn = () => ok;
export function gformUrl(kind) {
  if (!ok) return null;
  const u = new URL(G.url);
  if (G.motifEntry && u.hostname === 'docs.google.com') {
    u.pathname = u.pathname.replace(/\/(viewform|formResponse)?\/?$/, '/viewform');
    u.searchParams.set('usp', 'pp_url');
    u.searchParams.set(G.motifEntry, MOTIFS[kind] || MOTIFS.question);
  }
  return u.toString();
}
