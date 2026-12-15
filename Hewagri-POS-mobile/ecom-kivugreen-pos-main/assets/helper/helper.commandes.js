// Helpers d'affichage/recherche partagés par les listes de commandes
// (Commandesall, Commandesin, Commandebystate).

const pad = (n) => String(n).padStart(2, '0');

// "2026-11-23T10:02:26.000Z" -> "23/11/2026 10:02" (heure locale).
export const formatDateHeure = (valeur) => {
    if (!valeur) return 'Date inconnue';
    const d = new Date(valeur);
    if (Number.isNaN(d.getTime())) return String(valeur);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const estVide = (v) => v === undefined || v === null || String(v).trim() === '' || String(v).trim() === '---';

// Lieu de livraison vide : retrait sur place si le type l'indique, sinon "Non précisé".
export const libelleLieuLivraison = (lieux, type) => {
    if (!estVide(lieux)) return String(lieux);
    return /retrait|sur place|enl[eè]vement/i.test(String(type || '')) ? 'Retrait sur place' : 'Non précisé';
};

export const valeurOuDefaut = (v, defaut = 'Non précisé') => (estVide(v) ? defaut : String(v));

// Recherche par ID commande/transaction, produit, client (nom/téléphone) et téléphone de paiement.
export const filtrerCommandes = (rows, keyword) => {
    const k = String(keyword || '').trim().toLowerCase();
    if (!k) return rows || [];
    return (rows || []).filter((row) => {
        const produit = row?.__tbl_ecom_produit || {};
        const client = row?.__tbl_ecom_user || {};
        return [
            row?.id, row?.transaction, row?.payament_phone,
            produit.produit,
            client.nom, client.postnom, client.prenom, client.phone, client.email,
        ].some((v) => v !== undefined && v !== null && String(v).toLowerCase().includes(k));
    });
};
