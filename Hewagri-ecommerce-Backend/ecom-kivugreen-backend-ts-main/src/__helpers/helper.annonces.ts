/**
 * Règles de l'espace annonceur (aucun accès à la base) :
 *  - demande « Devenir annonceur » (validée par l'administration) ;
 *  - annonces de parcelles et de matériel agricole, à vendre ou à louer ;
 *  - tarifs de visibilité (nombre de mois, prix) réglés dans l'administration ;
 *  - statut affiché d'une annonce, calculé d'après son échéance : aucune tâche
 *    planifiée n'est nécessaire, une annonce échue disparaît d'elle-même.
 * Base : controller.annonces.ts, service.annonces.ts, model.annonces.ts.
 */
import { LIBELLES_CULTURES } from './helper.exploitationcooperative'
import { mesurerParcelle, SURFACE_MAX_HA } from './helper.parcellesgeo'

export const TYPES_ANNONCE: Record<string, string> = { parcelle: 'Parcelles', materiel: 'Matériel agricole' }
export const OPERATIONS: Record<string, string> = { vente: 'À vendre', location: 'À louer' }
export const DEVISES = ['USD', 'CDF']
export const MAX_IMAGES = 3
export const MAX_TARIFS_LOCATION = 12
export const MAX_MOIS_VISIBILITE = 24

/** Unités de location : [singulier, pluriel, durée approximative en heures (pour trier)]. */
export const UNITES_LOCATION: Record<string, Record<string, [string, string, number]>> = {
    parcelle: { saison: ['saison', 'saisons', 4380], annee: ['an', 'ans', 8760] },
    materiel: { heure: ['heure', 'heures', 1], jour: ['jour', 'jours', 24], semaine: ['semaine', 'semaines', 168], mois: ['mois', 'mois', 720], saison: ['saison', 'saisons', 4380] },
}
/** Cultures proposées : celles de l'application, plus les cultures courantes de la région. */
export const CULTURES_ANNONCE: Record<string, string> = {
    ...Object.fromEntries(Object.entries(LIBELLES_CULTURES).filter(([k]) => k !== 'autre')),
    patate_douce: 'Patate douce', sorgho: 'Sorgho', arachide: 'Arachide', ble: 'Blé', canne: 'Canne à sucre', palmier: 'Palmier à huile',
    the: 'Thé', quinquina: 'Quinquina', maraichage: 'Cultures maraîchères', fruitiers: 'Arbres fruitiers', paturage: 'Pâturage / fourrage',
}
export const CATEGORIES_MATERIEL: Record<string, string> = {
    tracteur: 'Tracteur', motoculteur: 'Motoculteur', charrue: 'Charrue, herse, labour', semoir: 'Semoir, planteuse', pulverisateur: 'Pulvérisateur',
    irrigation: 'Motopompe, irrigation', recolte: 'Moissonneuse, batteuse', transformation: 'Décortiqueuse, moulin', transport: 'Remorque, transport',
    stockage: 'Séchage, stockage', outils: 'Outils manuels', autre: 'Autre matériel',
}
export const ETATS_MATERIEL: Record<string, string> = { neuf: 'Neuf', bon: 'Bon état', usage: 'Usagé', a_reparer: 'À réparer' }
export const ACCES_EAU: Record<string, string> = { riviere: 'Rivière ou lac', source: 'Source ou puits', irrigation: 'Irrigation installée', pluie: 'Pluie uniquement' }
export const ACCES_ROUTE: Record<string, string> = { bitumee: 'Route bitumée', camion: 'Piste, accessible au camion', moto: 'Accessible à moto', pied: 'À pied uniquement' }
export const TYPES_SOL: Record<string, string> = { volcanique: 'Volcanique', argileux: 'Argileux', sablonneux: 'Sablonneux', limoneux: 'Limoneux', marecageux: 'Marécageux', inconnu: 'Je ne sais pas' }
export const TITRES_PARCELLE: Record<string, string> = {
    certificat: "Certificat d'enregistrement", contrat: 'Contrat de concession ou de location', coutumier: 'Attestation coutumière', aucun: 'Aucun document pour le moment',
}

const lireJSON = (v: any) => { if (typeof v === 'string') { try { return JSON.parse(v) } catch { return null } } return v }
const texte = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const texteLong = (v: any, max: number) => String(v ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max)
const nombre = (v: any): number | null => {
    if (v === null || v === undefined || v === '') return null
    const x = Number(String(v).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.'))
    return Number.isFinite(x) ? x : null
}
const choix = (v: any, liste: Record<string, string>): string | null => (Object.prototype.hasOwnProperty.call(liste, String(v ?? '')) ? String(v) : null)
const identifiant = (v: any): number | null => { const x = nombre(v); return x && Number.isInteger(x) && x > 0 ? x : null }
const telephone = (v: any) => String(v ?? '').replace(/[^\d+]/g, '')
const telephoneValide = (v: string) => /^\+?\d{9,15}$/.test(v)

/* ------------------------------------------------------------------ */
/*  Demande « Devenir annonceur »                                      */
/* ------------------------------------------------------------------ */

export interface DemandeAnnonceur { nom: string, contact_nom: string | null, phone: string, email: string | null, adresse: string | null, activite: string }

/** `site_web` est le champ piège anti-robots. */
export function normaliserDemandeAnnonceur(body: any): { erreur?: string, robot?: boolean, demande?: DemandeAnnonceur } {
    const nom = texte(body?.nom, 120)
    if (nom.length < 2) return { erreur: "Indiquez votre nom ou celui de votre entreprise." }
    const phone = telephone(body?.phone)
    if (!telephoneValide(phone)) return { erreur: 'Indiquez un numéro de téléphone valide (9 à 15 chiffres).' }
    const email = texte(body?.email, 160).toLowerCase()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { erreur: "L'adresse email n'est pas valide." }
    const activite = texteLong(body?.activite, 600)
    if (activite.length < 5) return { erreur: 'Dites en une phrase ce que vous voulez publier (parcelles, tracteurs, outils…).' }
    return {
        robot: Boolean(texte(body?.site_web, 200)),
        demande: { nom, contact_nom: texte(body?.contact_nom, 120) || null, phone, email: email || null, adresse: texte(body?.adresse, 200) || null, activite },
    }
}

export function messageCompteAnnonceur({ nom, identifiant, pin }: { nom: string, identifiant: string, pin?: string | null }): string {
    return pin
        ? `Bonjour ${nom}, votre compte annonceur HewAgri est activé. Connectez-vous sur kivugreen.cd/espace-annonceur avec votre numéro ${identifiant} et votre code PIN ${pin}. Ne le communiquez à personne.`
        : `Bonjour ${nom}, votre compte annonceur HewAgri est activé. Connectez-vous sur kivugreen.cd/espace-annonceur avec votre numéro ${identifiant} et votre code PIN habituel.`
}

/* ------------------------------------------------------------------ */
/*  Annonce                                                            */
/* ------------------------------------------------------------------ */

export interface TarifLocation { quantite: number, unite: string, prix: number }
export interface CultureAnnonce { id: string, reussie: boolean }

export const libelleDuree = (type: string, t: { quantite: number, unite: string }) => {
    const u = UNITES_LOCATION[type]?.[t.unite]
    return `${t.quantite} ${u ? (t.quantite > 1 ? u[1] : u[0]) : t.unite}`
}

function lirePrix(v: any, devise: string): number | null {
    const p = nombre(v)
    if (p === null || p <= 0 || p > 1e12) return null
    return devise === 'CDF' ? Math.round(p) : Math.round(p * 100) / 100
}

export function normaliserTarifsLocation(type: string, entree: any, devise: string): { erreur?: string, tarifs?: TarifLocation[] } {
    const liste = lireJSON(entree)
    if (!Array.isArray(liste) || !liste.length) return { erreur: 'Indiquez au moins une durée de location avec son prix.' }
    if (liste.length > MAX_TARIFS_LOCATION) return { erreur: `${MAX_TARIFS_LOCATION} durées de location au plus.` }
    const tarifs: TarifLocation[] = []
    for (const t of liste) {
        const unite = String(t?.unite ?? '')
        if (!UNITES_LOCATION[type]?.[unite]) return { erreur: 'Durée de location inconnue.' }
        const quantite = nombre(t?.quantite)
        if (!quantite || !Number.isInteger(quantite) || quantite < 1 || quantite > 99) return { erreur: 'La durée de location est un nombre entier entre 1 et 99.' }
        const prix = lirePrix(t?.prix, devise)
        if (prix === null) return { erreur: `Indiquez le prix pour ${libelleDuree(type, { quantite, unite })}.` }
        if (tarifs.some((x) => x.unite === unite && x.quantite === quantite)) return { erreur: `La durée « ${libelleDuree(type, { quantite, unite })} » est saisie deux fois.` }
        tarifs.push({ quantite, unite, prix })
    }
    const heures = (t: TarifLocation) => t.quantite * UNITES_LOCATION[type][t.unite][2]
    return { tarifs: tarifs.sort((a, b) => heures(a) - heures(b)) }
}

export function normaliserCultures(entree: any): CultureAnnonce[] {
    const liste = lireJSON(entree)
    if (!Array.isArray(liste)) return []
    const vues = new Map<string, CultureAnnonce>()
    for (const c of liste) {
        const id = choix(typeof c === 'string' ? c : c?.id, CULTURES_ANNONCE)
        if (id) vues.set(id, { id, reussie: Boolean(c?.reussie) })
    }
    return Array.from(vues.values())
}

/**
 * Valide le formulaire d'une annonce et renvoie les colonnes à enregistrer.
 * Le type et l'opération sont figés après le premier paiement (`fige`) : on ne
 * remplace pas une annonce payée par une autre.
 */
export function normaliserAnnonce(body: any, fige?: { type: string, operation: string }): { erreur?: string, champs?: Record<string, any> } {
    const type = fige?.type ?? choix(body?.type, TYPES_ANNONCE)
    if (!type) return { erreur: 'Choisissez : parcelle ou matériel agricole.' }
    const operation = fige?.operation ?? choix(body?.operation, OPERATIONS)
    if (!operation) return { erreur: 'Choisissez : à vendre ou à louer.' }
    const titre = texte(body?.titre, 140)
    if (titre.length < 5) return { erreur: "Donnez un titre à l'annonce (5 caractères au moins)." }
    const description = texteLong(body?.description, 3000)
    const devise = String(body?.devise ?? '').toUpperCase()
    if (!DEVISES.includes(devise)) return { erreur: 'Choisissez la devise : USD ou CDF.' }

    let prix: number | null
    let tarifs_location: TarifLocation[] | null = null
    if (operation === 'location') {
        const r = normaliserTarifsLocation(type, body?.tarifs_location, devise)
        if (r.erreur) return { erreur: r.erreur }
        tarifs_location = r.tarifs!
        // Prix « à partir de » : sert à l'affichage de la liste et au tri.
        prix = Math.min(...tarifs_location.map((t) => t.prix))
    } else {
        prix = lirePrix(body?.prix, devise)
        if (prix === null) return { erreur: 'Indiquez le prix de vente.' }
    }

    const id_province = identifiant(body?.id_province)
    const adresse = texte(body?.adresse, 200)
    if (!id_province) return { erreur: 'Choisissez la province.' }
    if (adresse.length < 3) return { erreur: "Indiquez l'adresse ou le lieu (village, quartier, repère)." }
    const phone_contact = telephone(body?.phone_contact)
    if (!telephoneValide(phone_contact)) return { erreur: 'Indiquez le numéro que les personnes intéressées peuvent appeler.' }

    const champs: Record<string, any> = {
        type, operation, titre, description: description || null, devise, prix, tarifs_location, negociable: Boolean(body?.negociable),
        id_province, id_territoire: identifiant(body?.id_territoire), adresse, phone_contact, whatsapp: Boolean(body?.whatsapp),
        superficie_ha: null, superficie_mesuree: false, gps_polygone: null, perimetre_m: null, gps_latitude: null, gps_longitude: null,
        cultures: null, culture_autre: null, categorie_materiel: null, details: null,
    }
    const d = lireJSON(body?.details) || {}

    if (type === 'parcelle') {
        const contour = lireJSON(body?.gps_polygone)
        if (Array.isArray(contour) && contour.length) {
            const { mesure, erreur } = mesurerParcelle(contour)
            if (erreur) return { erreur }
            Object.assign(champs, {
                superficie_ha: mesure!.superficie_ha, superficie_mesuree: true, gps_polygone: mesure!.gps_polygone,
                perimetre_m: mesure!.perimetre_m, gps_latitude: mesure!.gps_latitude, gps_longitude: mesure!.gps_longitude,
            })
        } else {
            const ha = nombre(body?.superficie_ha)
            if (!ha || ha <= 0 || ha > SURFACE_MAX_HA) return { erreur: 'Indiquez la surface en hectares, ou tracez le contour de la parcelle.' }
            champs.superficie_ha = Math.round(ha * 10000) / 10000
            Object.assign(champs, positionDeclaree(body))
        }
        champs.cultures = normaliserCultures(body?.cultures)
        champs.culture_autre = texte(body?.culture_autre, 160) || null
        if (!champs.cultures.length && !champs.culture_autre) return { erreur: 'Choisissez au moins une culture, ou précisez-la dans « Autre ».' }
        champs.details = {
            acces_eau: choix(d.acces_eau, ACCES_EAU), acces_route: choix(d.acces_route, ACCES_ROUTE),
            type_sol: choix(d.type_sol, TYPES_SOL), titre_parcelle: choix(d.titre_parcelle, TITRES_PARCELLE),
        }
    } else {
        champs.categorie_materiel = choix(body?.categorie_materiel, CATEGORIES_MATERIEL)
        if (!champs.categorie_materiel) return { erreur: 'Choisissez la catégorie du matériel.' }
        Object.assign(champs, positionDeclaree(body))
        const annee = nombre(d.annee)
        const quantite = nombre(d.quantite)
        champs.details = {
            marque: texte(d.marque, 80) || null, modele: texte(d.modele, 80) || null,
            annee: annee && Number.isInteger(annee) && annee >= 1950 && annee <= new Date().getFullYear() + 1 ? annee : null,
            etat: choix(d.etat, ETATS_MATERIEL),
            quantite: quantite && Number.isInteger(quantite) && quantite > 0 && quantite <= 10000 ? quantite : 1,
            avec_operateur: operation === 'location' && Boolean(d.avec_operateur), carburant_inclus: operation === 'location' && Boolean(d.carburant_inclus),
            livraison_possible: Boolean(d.livraison_possible),
        }
    }
    return { champs }
}

function positionDeclaree(body: any) {
    const la = nombre(body?.gps_latitude), ln = nombre(body?.gps_longitude)
    return la !== null && ln !== null && Math.abs(la) <= 90 && Math.abs(ln) <= 180 ? { gps_latitude: la, gps_longitude: ln } : {}
}

/* ------------------------------------------------------------------ */
/*  Visibilité payante                                                 */
/* ------------------------------------------------------------------ */

export function normaliserTarifVisibilite(body: any): { erreur?: string, champs?: { mois: number, prix: number, devise: string, actif: boolean } } {
    const mois = nombre(body?.mois)
    if (!mois || !Number.isInteger(mois) || mois < 1 || mois > MAX_MOIS_VISIBILITE) return { erreur: `La durée est un nombre entier de mois, de 1 à ${MAX_MOIS_VISIBILITE}.` }
    const devise = String(body?.devise ?? '').toUpperCase()
    if (!DEVISES.includes(devise)) return { erreur: 'Choisissez la devise : USD ou CDF.' }
    const actif = Boolean(body?.actif)
    const prix = nombre(body?.prix) ?? 0
    if (prix < 0) return { erreur: 'Le prix ne peut pas être négatif.' }
    // Minimum accepté par le paiement mobile (même règle que les commandes en USD).
    if (actif && devise === 'USD' && prix < 1) return { erreur: 'Le prix minimum est de 1 USD : le paiement mobile refuse les montants inférieurs.' }
    if (actif && devise === 'CDF' && prix < 100) return { erreur: 'Le prix minimum est de 100 CDF.' }
    return { champs: { mois, devise, actif, prix: devise === 'CDF' ? Math.round(prix) : Math.round(prix * 100) / 100 } }
}

/** Ajoute des mois calendaires ; le 31 janvier + 1 mois donne le dernier jour de février. */
export function ajouterMois(date: Date, mois: number): Date {
    const r = new Date(date.getTime())
    const jour = r.getUTCDate()
    r.setUTCDate(1)
    r.setUTCMonth(r.getUTCMonth() + mois)
    const dernier = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate()
    r.setUTCDate(Math.min(jour, dernier))
    return r
}

/** Période achetée : elle prolonge la visibilité en cours, ou commence maintenant. */
export function calculerPeriode(expirationActuelle: Date | string | null | undefined, mois: number, maintenant = new Date()): { debut: Date, fin: Date } {
    const exp = expirationActuelle ? new Date(expirationActuelle) : null
    const debut = exp && exp.getTime() > maintenant.getTime() ? exp : maintenant
    return { debut, fin: ajouterMois(debut, mois) }
}

export const LIBELLES_STATUTS_ANNONCE: Record<string, string> = {
    brouillon: 'Non publiée', en_attente_paiement: 'Paiement en attente', publiee: 'En ligne', expiree: 'Expirée', suspendue: "Suspendue par l'administration", conclue: 'Vendue ou louée',
}

/** Statut affiché : la base ne garde que brouillon / publiee / suspendue. */
export function statutEffectif(a: { statut: string, conclue?: any, date_expiration?: Date | string | null }, paiementEnAttente = false, maintenant = new Date()): string {
    if (a.statut === 'suspendue') return 'suspendue'
    const enLigne = a.statut === 'publiee' && !!a.date_expiration && new Date(a.date_expiration).getTime() > maintenant.getTime()
    if (enLigne) return a.conclue ? 'conclue' : 'publiee'
    if (paiementEnAttente) return 'en_attente_paiement'
    return a.statut === 'publiee' ? 'expiree' : 'brouillon'
}

/** Raison qui empêche de payer (donc de publier), ou null. */
export function raisonNonPublicible(a: { statut: string, images: any[] }): string | null {
    if (a.statut === 'suspendue') return "Cette annonce est suspendue par l'administration : contactez HewAgri."
    if (!a.images.length) return 'Ajoutez au moins une photo avant de publier.'
    return null
}

export const lireListeJSON = (v: any): any[] => { const x = lireJSON(v); return Array.isArray(x) ? x : [] }
export const lireObjetJSON = (v: any): Record<string, any> => { const x = lireJSON(v); return x && typeof x === 'object' && !Array.isArray(x) ? x : {} }

export const TRIS: Record<string, string> = {
    recentes: 'Plus récentes', prix_asc: 'Prix croissant', prix_desc: 'Prix décroissant', surface_desc: 'Plus grande surface', surface_asc: 'Plus petite surface',
}
export const referenceAnnonce = (id: number, d = new Date()) => `AN-${d.getUTCFullYear()}-${String(id).padStart(6, '0')}`
