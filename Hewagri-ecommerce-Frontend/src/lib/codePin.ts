/**
 * Règles du code PIN à 4 chiffres, identiques à celles du serveur
 * (helper.verroupin.ts pinTropSimple) : vérifiées ici pour prévenir
 * l'utilisateur tout de suite, sans attendre la réponse de l'API.
 */
export const estPin4 = (pin: string) => /^\d{4}$/.test(pin);

/** Quatre chiffres identiques (0000, 1111…) ou qui se suivent (1234, 4321…). */
export function pinTropSimple(pin: string): boolean {
  if (!estPin4(pin)) return false;
  if (/^(\d)\1{3}$/.test(pin)) return true;
  const d = pin.split("").map(Number);
  const pas = d[1] - d[0];
  return (pas === 1 || pas === -1) && d.every((c, i) => i === 0 || c - d[i - 1] === pas);
}

export const MESSAGE_PIN_TROP_SIMPLE =
  "Ce code PIN est trop facile à deviner (chiffres identiques ou qui se suivent). Choisissez-en un autre.";

/** Message d'erreur pour un nouveau PIN et sa confirmation, ou "" si tout va bien. */
export function erreurNouveauPin(pin: string, confirmation: string): string {
  if (!estPin4(pin)) return "Choisissez un code PIN de 4 chiffres.";
  if (pinTropSimple(pin)) return MESSAGE_PIN_TROP_SIMPLE;
  if (pin !== confirmation) return "Les deux codes PIN ne sont pas identiques.";
  return "";
}
