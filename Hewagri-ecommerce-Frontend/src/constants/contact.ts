/**
 * Coordonnées publiques de HewAgri, utilisées partout sur le site (en-tête,
 * page contact, documents de commande). Les changer ici uniquement.
 */
export const CONTACT = {
  telephone: "+243825391607",
  telephoneAffiche: "+243 825 391 607",
  email: "kivugreencorp@gmail.com",
  adresse: "136 La Frontière, Katindo, Goma — RDC",
};

export const lienWhatsApp = (texte?: string) =>
  `https://wa.me/${CONTACT.telephone.replace(/\D/g, "")}${texte ? `?text=${encodeURIComponent(texte)}` : ""}`;
