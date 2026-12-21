/**
 * Calculs/textes purs (aucun accès DB) partagés par controller.banks.ts et
 * controller.partenaires.ts - création de compte (PIN + SMS) à la
 * validation d'une demande de partenariat (banque ou autre partenaire).
 */

export interface DecisionTransitionStatut {
    autorise: boolean
    motif_rejet?: string
}

// Seules les demandes 'en_attente' peuvent être validées/rejetées - jamais
// une ligne déjà 'active'/'rejetee'/'inactive' (évite un double traitement).
export function peutTraiterDemande({ statut }: { statut: string }): DecisionTransitionStatut {
    if (statut !== 'en_attente') {
        return { autorise: false, motif_rejet: `Cette demande a déjà été traitée (statut actuel : ${statut}).` }
    }
    return { autorise: true }
}

export function construireMessageCompteCree({ identifiant, pin, nom }: { identifiant: string, pin: string, nom: string }): string {
    return `Bonjour ${nom}, votre compte partenaire KivuGreen-HewAgri a été créé. Identifiant : ${identifiant}, code PIN : ${pin}. Connectez-vous puis changez votre mot de passe dès que possible.`
}

/** SMS d'ouverture d'un compte transporteur : connexion par numéro + code PIN à 4 chiffres. */
export function construireMessageCompteTransporteur({ identifiant, pin, nom }: { identifiant: string, pin: string, nom: string }): string {
    return `Bonjour ${nom}, votre compte transporteur HewAgri est activé. Connectez-vous sur kivugreen.cd avec votre numéro ${identifiant} et votre code PIN ${pin}. Ne le communiquez à personne.`
}

/* ------------------------------------------------------------------ */
/*  Demande « Devenir transporteur » : trajets et tarifs               */
/* ------------------------------------------------------------------ */

/** Unité de facturation d'un trajet : au kilo ou au sac. */
export const UNITES_TARIF: Record<string, string> = { kg: 'kg', sac: 'sac' }
export const DEVISES_TARIF = ['USD', 'CDF']
export const MAX_TRAJETS = 20
/** Unité du délai de livraison d'un trajet (libellés au singulier / pluriel). */
export const UNITES_DELAI: Record<string, [string, string]> = {
    heure: ['heure', 'heures'],
    jour: ['jour', 'jours'],
    semaine: ['semaine', 'semaines'],
    mois: ['mois', 'mois'],
}
export const MAX_DELAI = 999

export interface TrajetTarif {
    /** Trajet défini par l'administrateur (helper.centres.ts) ; départ, arrivée et délai en sont recopiés. */
    id_trajet?: number,
    depart: string,
    arrivee: string,
    prix: number,
    unite: 'kg' | 'sac',
    devise: 'USD' | 'CDF',
    /** Délai de livraison : `delai` unités de `delai_unite`. */
    delai: number,
    delai_unite: 'heure' | 'jour' | 'semaine' | 'mois',
    /**
     * Le transporteur peut mettre un trajet en pause (pas de véhicule…) :
     * actif === false => absent des options de transport du panier.
     * Absent ou true => actif (anciens trajets).
     */
    actif?: boolean,
    motif_pause?: string | null,
    pause_le?: string | null,
}

/** Raisons proposées au transporteur pour mettre un trajet en pause. */
export const MOTIFS_PAUSE_TRAJET: Record<string, string> = {
    pas_de_vehicule: 'Pas de véhicule disponible',
    vehicule_en_panne: 'Véhicule en panne ou en entretien',
    complet: 'Capacité complète pour le moment',
    indisponible: 'Indisponible (congé, route coupée…)',
}

export const trajetEstActif = (t: Partial<TrajetTarif> | null | undefined) => !!t && t.actif !== false

/** Clé d'un tarif dans la liste d'un transporteur : un trajet peut avoir un prix au kg ET au sac. */
const cleTarif = (t: Partial<TrajetTarif>) => `${Number(t?.id_trajet)}|${String(t?.unite ?? '')}`

/**
 * Met en pause ou réactive UN tarif du transporteur (trajet + unité).
 * Renvoie la liste complète mise à jour, ou une erreur lisible.
 */
export function basculerTrajet(trajets: TrajetTarif[], { id_trajet, unite, actif, motif, maintenant }: {
    id_trajet: unknown, unite: unknown, actif: unknown, motif?: unknown, maintenant: string,
}): { erreur?: string, trajets?: TrajetTarif[], tarif?: TrajetTarif } {
    const cle = cleTarif({ id_trajet: Number(id_trajet), unite: String(unite ?? '') as any })
    const i = (trajets || []).findIndex((t) => cleTarif(t) === cle)
    if (i < 0) return { erreur: "Ce trajet n'est pas dans votre liste." }
    if (typeof actif !== 'boolean') return { erreur: 'Indiquez si le trajet est actif ou en pause.' }
    let tarif: TrajetTarif
    if (actif) {
        const { motif_pause, pause_le, ...reste } = trajets[i]
        tarif = { ...reste, actif: true }
    } else {
        const code = String(motif ?? '')
        if (!MOTIFS_PAUSE_TRAJET[code]) return { erreur: 'Choisissez la raison de la pause.' }
        tarif = { ...trajets[i], actif: false, motif_pause: code, pause_le: maintenant }
    }
    const liste = trajets.map((t, j) => (j === i ? tarif : t))
    return { trajets: liste, tarif }
}

/**
 * Après une modification du formulaire (qui ne connaît pas l'état de pause),
 * chaque tarif garde l'état qu'il avait avant (même trajet, même unité).
 */
export function conserverPauses(nouveaux: TrajetTarif[], anciens: TrajetTarif[]): TrajetTarif[] {
    const avant = new Map((anciens || []).map((t) => [cleTarif(t), t]))
    return (nouveaux || []).map((t) => {
        const a = avant.get(cleTarif(t))
        return a && a.actif === false ? { ...t, actif: false, motif_pause: a.motif_pause ?? null, pause_le: a.pause_le ?? null } : t
    })
}

/** Trajet de l'administrateur proposé au transporteur (voir helper.centres.ts TrajetResolu). */
export interface TrajetDisponible {
    id: number,
    depart: string,
    arrivee: string,
    delai: number,
    delai_unite: TrajetTarif['delai_unite'],
    actif: boolean,
}

export interface DemandeTransporteur {
    nom: string,
    contact_nom: string | null,
    phone: string,
    email: string | null,
    description: string | null,
    trajets: TrajetTarif[],
}

const propre = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/**
 * Valide et nettoie le formulaire public « Devenir transporteur ».
 * Au moins un trajet avec son prix (par kg ou par sac) est exigé : c'est
 * ce que l'administrateur examine avant de valider le transporteur.
 * `site_web` est le champ piège anti-robots.
 */
export function normaliserDemandeTransporteur(body: any, reseau: TrajetDisponible[] = []): { demande: DemandeTransporteur, robot: boolean, erreur?: undefined } | { demande?: undefined, robot?: undefined, erreur: string } {
    const nom = propre(body?.nom, 120)
    if (nom.length < 2) return { erreur: "Indiquez le nom du transporteur ou de l'entreprise." }
    const phone = String(body?.phone ?? '').replace(/[^\d+]/g, '')
    if (!/^\+?\d{9,15}$/.test(phone)) return { erreur: 'Indiquez un numéro de téléphone valide (9 à 15 chiffres).' }
    const email = propre(body?.email, 160).toLowerCase()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { erreur: "L'adresse email n'est pas valide." }

    const brut = Array.isArray(body?.trajets) ? body.trajets : []
    if (!brut.length) return { erreur: 'Choisissez au moins un trajet et indiquez votre prix.' }
    if (brut.length > MAX_TRAJETS) return { erreur: `${MAX_TRAJETS} trajets au maximum par demande.` }
    // Le transporteur ne crée pas de trajet : il choisit parmi ceux définis par
    // l'administrateur et fixe seulement son prix (départ, arrivée et délai recopiés).
    const disponibles = new Map((reseau || []).filter((t) => t.actif).map((t) => [Number(t.id), t]))
    const trajets: TrajetTarif[] = []
    const vus = new Set<string>()
    for (let i = 0; i < brut.length; i++) {
        const t = brut[i] ?? {}
        const n = `Trajet ${i + 1}`
        const ref = disponibles.get(Number(t.id_trajet))
        if (!ref) return { erreur: `${n} : choisissez un trajet dans la liste (celui-ci n'est plus proposé).` }
        const prix = Math.round(Number(String(t.prix ?? '').replace(',', '.')) * 100) / 100
        if (!Number.isFinite(prix) || prix <= 0 || prix > 10_000_000) return { erreur: `${n} : indiquez un prix valide.` }
        const unite = String(t.unite ?? '')
        if (!UNITES_TARIF[unite]) return { erreur: `${n} : choisissez un prix par kg ou par sac.` }
        const devise = String(t.devise ?? 'USD').toUpperCase()
        if (!DEVISES_TARIF.includes(devise)) return { erreur: `${n} : devise non prise en charge.` }
        const cle = `${ref.id}|${unite}`
        if (vus.has(cle)) return { erreur: `${n} : ce trajet est déjà dans la liste avec un prix ${unite === 'kg' ? 'au kg' : 'au sac'}.` }
        vus.add(cle)
        trajets.push({
            id_trajet: Number(ref.id),
            depart: ref.depart, arrivee: ref.arrivee, prix,
            unite: unite as TrajetTarif['unite'],
            devise: devise as TrajetTarif['devise'],
            delai: ref.delai,
            delai_unite: ref.delai_unite,
        })
    }

    return {
        demande: {
            nom,
            contact_nom: propre(body?.contact_nom, 120) || null,
            phone,
            email: email || null,
            description: propre(body?.description, 255) || null,
            trajets,
        },
        robot: String(body?.site_web ?? '').trim() !== '',
    }
}

/** Relit la colonne `trajets` (JSON en texte) sans jamais lever d'erreur. */
export function lireTrajets(brut: any): TrajetTarif[] {
    if (Array.isArray(brut)) return brut
    if (typeof brut !== 'string' || !brut.trim()) return []
    try {
        const v = JSON.parse(brut)
        return Array.isArray(v) ? v : []
    } catch {
        return []
    }
}

/** « 3 jours », « 1 semaine »… (chaîne vide si le délai manque). */
export function libelleDelai(t: Partial<TrajetTarif>): string {
    const u = UNITES_DELAI[String(t?.delai_unite ?? '')]
    const n = Number(t?.delai)
    if (!u || !Number.isFinite(n) || n < 1) return ''
    return `${n} ${n > 1 ? u[1] : u[0]}`
}

