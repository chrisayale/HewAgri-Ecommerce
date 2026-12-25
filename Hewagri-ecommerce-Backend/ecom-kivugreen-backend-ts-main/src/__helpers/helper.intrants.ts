/**
 * Règles des semences et produits phytosanitaires (aucun accès à la base) :
 * demande des semenciers, fiches techniques, offres, commandes.
 * Base : controller.intrants.ts, service.intrants.ts, model.intrants.ts.
 */
export const FAMILLES: Record<string, string> = { semence: 'Semences', phyto: 'Produits phytosanitaires' }
export const STRUCTURES: Record<string, string> = {
    entreprise: 'Entreprise semencière', cooperative: 'Coopérative ou groupement', ong: 'ONG ou projet', recherche: 'Institut de recherche',
    phytopharmacie: 'Vendeur de produits phytosanitaires', autre: 'Autre organisation',
}
export const CLASSES_SEMENCE: Record<string, string> = {
    prebase: 'Pré-base', base: 'Base', r1: 'Certifiée R1', r2: 'Certifiée R2', declaree: 'Qualité déclarée', plant_sain: 'Plant sain ou vitroplant',
}
/** [singulier, pluriel]. */
export const UNITES: Record<string, [string, string]> = {
    kg: ['kg', 'kg'], g: ['g', 'g'], l: ['l', 'l'], ml: ['ml', 'ml'], bouture: ['bouture', 'boutures'], plant: ['plant', 'plants'], piece: ['pièce', 'pièces'],
}
/** Classification OMS des pesticides par risque, édition 2019. */
export const CLASSES_TOXICITE: Record<string, string> = {
    Ia: 'Ia : extrêmement dangereux', Ib: 'Ib : très dangereux', II: 'II : modérément dangereux', III: 'III : peu dangereux', U: 'U : danger aigu peu probable en usage normal',
}
/** Trop dangereux pour une vente en ligne au grand public. */
export const TOXICITE_INTERDITE = ['Ia', 'Ib']
export const DEVISES = ['USD', 'CDF']
/** Montant minimum accepté par le paiement mobile. */
export const MINIMUM: Record<string, number> = { USD: 1, CDF: 100 }
export const MAX_LIGNES = 20
export const MAX_IMAGES = 3
export const LIBELLES_COMMANDE: Record<string, string> = {
    a_payer: 'À payer', payee: 'Payée', prete: 'Prête', expediee: 'En livraison', livree: 'Remise au client', annulee: 'Annulée',
}
/** Étapes que le semencier fait avancer, jamais en arrière. */
export const SUITE_COMMANDE: Record<string, string[]> = { payee: ['prete', 'expediee', 'livree'], prete: ['expediee', 'livree'], expediee: ['livree'] }

export interface LigneFiche { label: string, valeur: string }
export interface SectionFiche { titre: string, lignes: LigneFiche[] }

/** Lignes sans lesquelles un produit phytosanitaire ne peut pas être vendu. */
export const LIGNES_PHYTO_OBLIGATOIRES = ['Cultures', 'Maladies, ravageurs ou herbes visés', 'Dose', 'Délai avant récolte', 'Équipement de protection', 'Premiers secours']
/** Fiche proposée à la création d'un produit : [titre, libellés]. */
export const MODELES_FICHE: Record<string, [string, string[]][]> = {
    semence: [
        ['Identification', ['Origine géographique', 'Origine génétique', 'Obtenteur', 'Responsable de la maintenance']],
        ['Rendement', ['Milieu contrôlé', 'Milieu réel']],
        ['Caractères agronomiques', ['Durée semis-floraison', 'Durée semis-maturité (cycle)', 'Poids de 1000 graines', 'Résistance aux maladies', 'Résistance aux insectes']],
        ['Aires de culture', ['']], ['Recommandations', ['Densité de semis', '']], ['Faiblesses', ['']],
    ],
    phyto: [
        ['Identification', ['Teneur en matière active', 'Formulation', "Mode d'action", 'Fabricant ou importateur']],
        ['Utilisation', ['Cultures', 'Maladies, ravageurs ou herbes visés', 'Dose', "Volume d'eau", "Nombre maximal d'applications", 'Intervalle entre applications', 'Délai avant récolte', 'Délai avant de rentrer dans le champ']],
        ['Sécurité', ['Équipement de protection', 'Premiers secours', 'Eau, abeilles et bétail', 'Stockage', 'Emballages vides']],
        ['Conseils', ['Éviter la résistance', 'Mélanges à éviter']],
    ],
}

export const lireJSON = (v: any) => { if (typeof v === 'string') { try { return JSON.parse(v) } catch { return null } } return v ?? null }
export const lireListe = (v: any): any[] => { const x = lireJSON(v); return Array.isArray(x) ? x : [] }
const texte = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const nombre = (v: any): number | null => {
    if (v === null || v === undefined || v === '') return null
    const x = Number(String(v).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.'))
    return Number.isFinite(x) ? x : null
}
const entier = (v: any): number | null => { const x = nombre(v); return x !== null && Number.isInteger(x) && x > 0 ? x : null }
const cle = (v: any, liste: Record<string, any>): string | null => (Object.prototype.hasOwnProperty.call(liste, String(v ?? '')) ? String(v) : null)
const jourISO = (v: any): string | null => {
    const s = String(v ?? '').slice(0, 10)
    return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s) ? s : null
}
export const aujourdhui = (d = new Date()) => d.toISOString().slice(0, 10)
export const arrondir = (x: number, devise: string) => (devise === 'CDF' ? Math.round(x) : Math.round(x * 100) / 100)
export const slugifier = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90)

/* --------------------- Demande « Devenir semencier » --------------------- */

/** `site_web` est le champ piège anti-robots. */
export function normaliserDemande(body: any): { erreur?: string, robot?: boolean, champs?: Record<string, any> } {
    const nom = texte(body?.nom, 120)
    if (nom.length < 2) return { erreur: "Indiquez le nom de l'entreprise ou de l'organisation." }
    const structure = cle(body?.structure, STRUCTURES)
    if (!structure) return { erreur: "Choisissez le type d'organisation." }
    const vend_semences = Boolean(body?.vend_semences), vend_phyto = Boolean(body?.vend_phyto)
    if (!vend_semences && !vend_phyto) return { erreur: 'Choisissez ce que vous vendez : semences, produits phytosanitaires, ou les deux.' }
    const phone = String(body?.phone ?? '').replace(/[^\d+]/g, '')
    if (!/^\+?\d{9,15}$/.test(phone)) return { erreur: 'Indiquez un numéro de téléphone valide (9 à 15 chiffres).' }
    const email = texte(body?.email, 160).toLowerCase()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { erreur: "L'adresse email n'est pas valide." }
    const numero_agrement = texte(body?.numero_agrement, 120)
    if (numero_agrement.length < 2) return { erreur: "Indiquez le numéro de votre agrément ou de votre autorisation de vente : HewAgri le vérifie." }
    const id_province = entier(body?.id_province), adresse = texte(body?.adresse, 200)
    if (!id_province) return { erreur: 'Choisissez la province.' }
    if (adresse.length < 3) return { erreur: "Indiquez l'adresse du point de vente." }
    return {
        robot: Boolean(texte(body?.site_web, 200)),
        champs: {
            nom, structure, contact_nom: texte(body?.contact_nom, 120) || null, phone, email: email || null, numero_agrement, id_province,
            id_territoire: entier(body?.id_territoire), adresse, presentation: texte(body?.presentation, 600) || null, vend_semences, vend_phyto,
        },
    }
}

export const messageCompte = ({ nom, phone, pin }: { nom: string, phone: string, pin: string | null }) =>
    `Bonjour ${nom}, votre compte semencier HewAgri est activé. Connectez-vous sur kivugreen.cd/espace-semencier avec votre numéro ${phone} et votre code PIN ${pin ? `${pin}. Ne le communiquez à personne.` : 'habituel.'}`

/* --------------------------- Produit et fiche --------------------------- */

/** Garde les sections et les lignes remplies ; un libellé vide est un simple paragraphe. */
export function normaliserFiche(entree: any): SectionFiche[] {
    return lireListe(entree).slice(0, 20).map((s) => ({
        titre: texte(s?.titre, 80),
        lignes: lireListe(s?.lignes).slice(0, 60).map((l) => ({ label: texte(l?.label, 120), valeur: texte(l?.valeur, 1500) })).filter((l) => l.valeur),
    })).filter((s) => s.titre && s.lignes.length)
}
export const valeurFiche = (fiche: SectionFiche[], label: string): string | null => {
    const n = slugifier(label)
    for (const s of fiche) for (const l of s.lignes) if (slugifier(l.label) === n) return l.valeur
    return null
}

/* ----------------------------- Aire de culture ----------------------------- */

/** Les 26 provinces, avec les écritures du catalogue national (texte sans accents ni tirets). */
const PROVINCES: [string, string, RegExp][] = [
    ['bas-uele', 'Bas-Uélé', /\bbas uele\b/], ['equateur', 'Équateur', /\bequateur\b/], ['haut-katanga', 'Haut-Katanga', /\bhaut katanga\b/], ['haut-lomami', 'Haut-Lomami', /\bhaut lomami\b/],
    ['haut-uele', 'Haut-Uélé', /\bhaut uele\b/], ['ituri', 'Ituri', /\bituri\b/], ['kasai', 'Kasaï', /\bkasai\b(?! (central|oriental))/], ['kasai-central', 'Kasaï-Central', /\bkasai central\b/],
    ['kasai-oriental', 'Kasaï-Oriental', /\bkasai oriental\b/], ['kinshasa', 'Kinshasa', /\bkinshasa\b/], ['kongo-central', 'Kongo-Central', /\bkongo central\b/], ['kwango', 'Kwango', /\bkwango\b/],
    ['kwilu', 'Kwilu', /\bkwilu\b/], ['lomami', 'Lomami', /(?<!haut )\blomami\b/], ['lualaba', 'Lualaba', /\blualaba\b/], ['mai-ndombe', 'Maï-Ndombe', /\bma(i|yi) ?ndombe\b/],
    ['maniema', 'Maniema', /\bmaniema\b/], ['mongala', 'Mongala', /\bmongala\b/], ['nord-kivu', 'Nord-Kivu', /\bnord kivu\b/], ['nord-ubangi', 'Nord-Ubangi', /\bnord ubangi\b/],
    ['sankuru', 'Sankuru', /\bsankuru\b/], ['sud-kivu', 'Sud-Kivu', /\bsud kivu\b/], ['sud-ubangi', 'Sud-Ubangi', /\bsud ubangi\b/], ['tanganyika', 'Tanganyika', /\btanganyika\b/],
    ['tshopo', 'Tshopo', /\btshopo\b/], ['tshuapa', 'Tshuapa', /\btshuapa\b/],
]
export const PROVINCES_CULTURE: Record<string, string> = Object.fromEntries(PROVINCES.map(([k, l]) => [k, l]))
/** Les bornes en mètres ne servent que si la fiche donne un chiffre sans dire basse, moyenne ou haute. */
export const ALTITUDES: Record<string, string> = { basse: 'Basse (moins de 1 000 m)', moyenne: 'Moyenne (1 000 à 1 500 m)', haute: 'Haute (plus de 1 500 m)' }
const BORNES: [string, number, number][] = [['basse', 0, 1000], ['moyenne', 1000, 1500], ['haute', 1500, 9999]]

export interface Aires { provinces: string[], tout_le_pays: boolean, altitudes: string[] }
/** Lit la section « Aires de culture » de la fiche. Ce qu'elle ne dit pas reste vide : rien n'est supposé. */
export function airesDe(fiche: any): Aires {
    const brut = lireListe(fiche).filter((s) => /^aires? /i.test(String(s?.titre))).flatMap((s) => lireListe(s.lignes).map((l) => `${l?.label ?? ''} ${l?.valeur ?? ''}`)).join(' . ')
    const t = brut.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d)[. ](\d{3})(?!\d)/g, '$1$2').replace(/\d+\s*(-\s*\d+\s*)?mm\b/g, ' ').replace(/[^a-z0-9]+/g, ' ')
        .replace(/\bnord (et )?sud (kivu|ubangi)\b/g, 'nord $2 sud $2').replace(/\bhaut et bas uele\b/g, 'haut uele bas uele').replace(/\bgrand katanga\b/g, 'haut katanga haut lomami lualaba tanganyika')
    const tout_le_pays = /\btoutes les (provinces|ecologies|zones rizicoles) (de la |en )(rdc|rd congo|r d congo|republique)/.test(t)
    const provinces = tout_le_pays ? PROVINCES.map(([k]) => k) : PROVINCES.filter(([, , r]) => r.test(t)).map(([k]) => k)
    let altitudes = [['basse', /(?<!plus )\bbasses?\b|\bbase altitude/], ['moyenne', /\bmoyennes?\b/], ['haute', /\bhautes?\b/]].filter(([, r]) => (r as RegExp).test(t)).map(([k]) => k as string)
    if (!altitudes.length && /altitude|\d{3,4} ?m\b/.test(t)) {
        const plage = t.match(/(\d{3,4}) ?m? (?:a|et|jusqu a) (\d{3,4}) ?m\b/), seul = t.match(/(\d{3,4}) ?(?:m|metres)\b/)
        let bas = 0, haut = 0
        if (plage) { bas = Number(plage[1]); haut = Number(plage[2]) }
        else if (seul) { if (/jusqu a|moins de/.test(t)) haut = Number(seul[1]); else { bas = Number(seul[1]); haut = 9999 } }
        altitudes = BORNES.filter(([, min, max]) => bas < max && haut > min).map(([k]) => k)
    }
    return { provinces, tout_le_pays, altitudes }
}

/** `famille` vient de la catégorie choisie, jamais du navigateur. */
export function normaliserIntrant(body: any, famille: string): { erreur?: string, champs?: Record<string, any> } {
    const nom = texte(body?.nom, 140)
    if (nom.length < 2) return { erreur: 'Indiquez le nom du produit.' }
    const champs: Record<string, any> = {
        famille, nom, code: texte(body?.code, 80) || null, type_variete: texte(body?.type_variete, 120) || null, resume: texte(body?.resume, 400) || null,
        fiche: normaliserFiche(body?.fiche), source: texte(body?.source, 200) || null,
        matiere_active: null, classe_toxicite: null, numero_homologation: null, homologation_expire_le: null,
    }
    if (famille === 'phyto') {
        champs.type_variete = null
        champs.matiere_active = texte(body?.matiere_active, 200)
        if (!champs.matiere_active) return { erreur: 'Indiquez la matière active.' }
        champs.classe_toxicite = cle(body?.classe_toxicite, CLASSES_TOXICITE)
        champs.numero_homologation = texte(body?.numero_homologation, 80) || null
        champs.homologation_expire_le = jourISO(body?.homologation_expire_le)
        if (body?.homologation_expire_le && !champs.homologation_expire_le) return { erreur: "La date de fin d'homologation n'est pas valide." }
    }
    return { champs }
}

/** Raison qui empêche de proposer un produit à la vente, ou null. */
export function raisonNonVendable(p: any, jour = aujourdhui()): string | null {
    const fiche = normaliserFiche(p.fiche)
    if (!fiche.length) return 'La fiche technique est vide.'
    if (p.famille !== 'phyto') return null
    if (!p.numero_homologation) return "Le numéro d'homologation manque."
    if (p.homologation_expire_le && String(p.homologation_expire_le) < jour) return "L'homologation a expiré."
    if (!p.classe_toxicite) return 'La classe de danger (OMS) manque.'
    if (TOXICITE_INTERDITE.includes(p.classe_toxicite)) return `Un produit de classe ${p.classe_toxicite} est trop dangereux pour être vendu en ligne.`
    const manque = LIGNES_PHYTO_OBLIGATOIRES.filter((l) => !valeurFiche(fiche, l))
    return manque.length ? `À compléter dans la fiche : ${manque.join(', ')}.` : null
}

/* --------------------------------- Offre --------------------------------- */

const quantite = (x: number) => String(Math.round(x * 1000) / 1000).replace('.', ',')
/** « 25 kg », « 100 boutures ». */
export const libelleConditionnement = (o: { contenance: any, unite: string }) => {
    const n = Number(o.contenance), u = UNITES[o.unite] || [o.unite, o.unite]
    return `${quantite(n)} ${n > 1 ? u[1] : u[0]}`
}

export function normaliserOffre(body: any, famille: string, jour = aujourdhui()): { erreur?: string, champs?: Record<string, any> } {
    const contenance = nombre(body?.contenance), unite = cle(body?.unite, UNITES)
    if (!contenance || contenance <= 0 || contenance > 100000 || !unite) return { erreur: "Indiquez le contenu d'un emballage, par exemple 25 kg." }
    const devise = String(body?.devise ?? '').toUpperCase()
    if (!DEVISES.includes(devise)) return { erreur: 'Choisissez la devise : USD ou CDF.' }
    const prix = nombre(body?.prix)
    if (prix === null || prix <= 0 || prix > 1e10 || arrondir(prix, devise) <= 0) return { erreur: "Indiquez le prix d'un emballage." }
    const stock = nombre(body?.stock)
    if (stock === null || !Number.isInteger(stock) || stock < 0 || stock > 1e7) return { erreur: "Indiquez le nombre d'emballages en stock." }
    const numero_lot = texte(body?.numero_lot, 80)
    if (!numero_lot) return { erreur: 'Indiquez le numéro du lot : il permet de retrouver un produit en cas de problème.' }
    for (const [k, l] of [['date_production', 'de production'], ['date_expiration', 'de péremption']]) {
        if (body?.[k] && !jourISO(body[k])) return { erreur: `La date ${l} n'est pas valide.` }
    }
    const date_production = jourISO(body?.date_production), date_expiration = jourISO(body?.date_expiration)
    if (date_production && date_production > jour) return { erreur: 'La date de production est dans le futur.' }
    if (date_expiration && date_expiration <= jour) return { erreur: 'Ce lot est périmé : il ne peut pas être vendu.' }
    const champs: Record<string, any> = {
        contenance, unite, prix: arrondir(prix, devise), devise, stock, numero_lot, date_production, date_expiration, en_ligne: body?.en_ligne !== false,
        classe_semence: null, taux_germination: null, numero_certificat: null,
    }
    if (famille === 'phyto') {
        if (!date_expiration) return { erreur: 'Indiquez la date de péremption inscrite sur le produit.' }
        return { champs }
    }
    champs.classe_semence = cle(body?.classe_semence, CLASSES_SEMENCE)
    if (!champs.classe_semence) return { erreur: 'Choisissez la classe de la semence.' }
    champs.numero_certificat = texte(body?.numero_certificat, 80) || null
    if (['prebase', 'base', 'r1', 'r2'].includes(champs.classe_semence) && !champs.numero_certificat) return { erreur: 'Une semence certifiée doit avoir son numéro de certificat SENASEM.' }
    const germination = nombre(body?.taux_germination)
    if (germination !== null && (germination <= 0 || germination > 100)) return { erreur: 'Le taux de germination est compris entre 1 et 100 %.' }
    champs.taux_germination = germination
    return { champs }
}

/** Une offre se vend si elle est en ligne, non suspendue, en stock et non périmée. */
export const offreDisponible = (o: any, jour = aujourdhui()) =>
    Boolean(o.en_ligne) && !o.suspendue && Number(o.stock) > 0 && (!o.date_expiration || String(o.date_expiration) > jour)

/* -------------------------------- Commande -------------------------------- */

export function normaliserCommande(body: any): { erreur?: string, champs?: Record<string, any>, lignes?: { id_offre: number, qte: number }[], phyto_accepte?: boolean } {
    const acheteur_nom = texte(body?.nom, 120)
    if (acheteur_nom.length < 2) return { erreur: 'Indiquez votre nom.' }
    const phone = String(body?.phone ?? '').replace(/[^\d+]/g, '')
    if (!/^\+?\d{9,15}$/.test(phone)) return { erreur: 'Indiquez un numéro de téléphone valide.' }
    const remise = body?.remise === 'livraison' ? 'livraison' : body?.remise === 'retrait' ? 'retrait' : null
    if (!remise) return { erreur: 'Choisissez : retrait chez le vendeur ou livraison.' }
    const adresse = texte(body?.adresse, 300)
    if (remise === 'livraison' && adresse.length < 5) return { erreur: "Indiquez l'adresse de livraison." }
    const vues = new Map<number, number>()
    for (const l of lireListe(body?.lignes)) {
        const id = entier(l?.id_offre), qte = entier(l?.qte)
        if (!id || !qte || qte > 100000) return { erreur: 'Une quantité du panier est invalide.' }
        vues.set(id, (vues.get(id) || 0) + qte)
    }
    if (!vues.size) return { erreur: 'Votre panier est vide.' }
    if (vues.size > MAX_LIGNES) return { erreur: `${MAX_LIGNES} produits au plus par commande.` }
    return {
        champs: { acheteur_nom, acheteur_phone: phone, remise, adresse: remise === 'livraison' ? adresse : null },
        lignes: Array.from(vues, ([id_offre, qte]) => ({ id_offre, qte })), phyto_accepte: Boolean(body?.phyto_accepte),
    }
}

/** Montants calculés sur les prix de la base. */
export function calculerMontants(lignes: { prix: any, qte: number }[], devise: string, taux: any): { total: number, commission: number } {
    const total = arrondir(lignes.reduce((t, l) => t + Number(l.prix) * l.qte, 0), devise)
    const t = Math.min(100, Math.max(0, Number(taux) || 0))
    return { total, commission: arrondir((total * t) / 100, devise) }
}
