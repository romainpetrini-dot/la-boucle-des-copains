// Envoi des formulaires vers Netlify Forms (site hébergé chez Netlify).
// Les formulaires « modèles » cachés dans index.html permettent à Netlify de les détecter au dépôt.
// Dans l'aperçu Claude, rien n'est envoyé ici : la base de l'artifact prend le relais.
import { gformOn } from './gform.js';
export const formsOn = inClaude => !inClaude && !gformOn() && /^https?:$/.test(location.protocol);
export async function sendForm(name, fields) {
  const body = new URLSearchParams({ 'form-name': name, 'bot-field': '' });
  Object.entries(fields).forEach(([k, v]) => body.append(k, v == null ? '' : String(v)));
  try {
    const res = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    return res.ok;
  } catch { return false; }
}
