/**
 * Règles pures (aucun accès DB) de l'espace banque partenaire (e-commerce) -
 * voir controller.banks.ts et controller.credits.ts (listPourBanque,
 * dashboardBanque, detailPourBanque, deciderPourBanque).
 */
import { estVisiblePourBanque } from './helper.creditrequest'

export const STATUTS_CREDIT: Record<number, string> = { 0: 'en_attente', 1: 'validee', 2: 'en_examen', 3: 'rejetee' }

// ---------------------------------------------------------------------------
// Demande de partenariat
// ---------------------------------------------------------------------------
export interface DecisionDemandeBanque {
    valide: boolean
    motif_rejet?: string
    donnees?: { bank: string, email: string, phone: string, description: string | null }
}

const normaliserTel = (t: string) => String(t || '').replace(/[^\d]/g, '').replace(/^243/, '0')

/**
 * Valide une demande publique de partenariat et refuse un doublon : une
 * banque déjà active ou une demande encore en attente avec le même e-mail,
 * le même téléphone ou le même nom. Une demande rejetée peut être renvoyée.
 */
export function validerDemandeBanque({ bank, email, phone, description, existantes = [] }: {
    bank?: string, email?: string, phone?: string, description?: string,
    existantes?: { bank?: string, email?: string, phone?: string, statut?: string }[],
}): DecisionDemandeBanque {
    const nom = String(bank || '').trim()
    const mail = String(email || '').trim().toLowerCase()
    const tel = String(phone || '').trim()
    if (nom.length < 2) return { valide: false, motif_rejet: "Le nom de l'établissement est requis." }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { valide: false, motif_rejet: "L'adresse e-mail est invalide." }
    if (normaliserTel(tel).length < 9) return { valide: false, motif_rejet: 'Le numéro de téléphone est invalide.' }
    const doublon = existantes.find((b) => b.statut !== 'rejetee' && (
        String(b.email || '').toLowerCase() === mail ||
        (b.phone && normaliserTel(b.phone) === normaliserTel(tel)) ||
        String(b.bank || '').trim().toLowerCase() === nom.toLowerCase()))
    if (doublon) {
        return {
            valide: false,
            motif_rejet: doublon.statut === 'en_attente'
                ? 'Une demande est déjà en cours pour cet établissement. Suivez son avancement avec votre e-mail et votre téléphone.'
                : 'Cet établissement est déjà partenaire. Connectez-vous à votre espace banque.',
        }
    }
    return { valide: true, donnees: { bank: nom, email: mail, phone: tel, description: String(description || '').trim() || null } }
}

/** Projection publique (suivi de demande) - jamais l'id du responsable. */
export function suiviDemandeBanque(b: any) {
    const etapes: Record<string, string> = {
        en_attente: "Demande reçue, en cours d'examen par l'équipe KivuGreen.",
        active: 'Partenariat validé : vos identifiants de connexion ont été envoyés par SMS.',
        inactive: 'Partenariat suspendu. Contactez KivuGreen.',
        rejetee: 'Demande non retenue.',
    }
    return {
        reference: `BNK-${String(b.id).padStart(5, '0')}`,
        bank: b.bank,
        statut: b.statut,
        message: etapes[b.statut] || b.statut,
        motif_rejet: b.statut === 'rejetee' ? b.motif_rejet || null : null,
        date_demande: b.createdAt || null,
        compte_cree: !!b.id_responsable && b.statut === 'active',
    }
}

// ---------------------------------------------------------------------------
// Accès et décision
// ---------------------------------------------------------------------------
export interface DecisionAcces { autorise: boolean, code?: 403 | 404 | 406 | 409, motif_rejet?: string }

/** Seule une banque ACTIVE accède aux dossiers (pas en attente, suspendue ou rejetée). */
export function accesEspaceBanque(banque?: { statut?: string } | null): DecisionAcces {
    if (!banque) return { autorise: false, code: 403, motif_rejet: 'Aucune banque partenaire associée à votre compte.' }
    if (banque.statut !== 'active') {
        const m: Record<string, string> = {
            en_attente: "Votre demande de partenariat est en cours d'examen.",
            inactive: 'Votre accès banque partenaire est suspendu.',
            rejetee: "Votre demande de partenariat n'a pas été retenue.",
        }
        return { autorise: false, code: 403, motif_rejet: m[banque.statut || ''] || 'Accès banque partenaire non actif.' }
    }
    return { autorise: true }
}

/**
 * Normalise ce que la banque saisit : e-mail en minuscules ; téléphone sans
 * espaces, points, tirets ni parenthèses (« 0997 000 111 ») ; PIN sans
 * espaces (copier-coller du SMS, remplissage automatique du navigateur).
 */
export function normaliserConnexionBanque({ identifiant, pin }: { identifiant?: any, pin?: any }) {
    const brut = String(identifiant ?? '').trim()
    const estEmail = brut.includes('@')
    return {
        identifiant: estEmail ? brut.toLowerCase() : brut.replace(/[\s.\-()]/g, ''),
        estEmail,
        pin: String(pin ?? '').replace(/\s/g, ''),
    }
}

/**
 * Connexion à l'espace banque : identifiant (téléphone ou e-mail) + code PIN
 * reçu par SMS à la création du compte. Le même message couvre « compte
 * inconnu » et « PIN faux » pour ne pas révéler quels identifiants existent.
 */
export interface DecisionConnexion { autorise: boolean, code?: 403 | 406, message?: string }
export function decisionConnexionBanque({ compte, motDePasseValide, banque }: {
    compte?: { isvalidated?: number } | null, motDePasseValide: boolean, banque?: { statut?: string } | null,
}): DecisionConnexion {
    if (!compte || !motDePasseValide) return { autorise: false, code: 403, message: 'Identifiant ou code PIN incorrect.' }
    if (compte.isvalidated !== 1) return { autorise: false, code: 406, message: "Ce compte n'est pas encore validé. Contactez l'équipe KivuGreen." }
    if (!banque) return { autorise: false, code: 403, message: "Ce compte n'est rattaché à aucune banque partenaire." }
    const acces = accesEspaceBanque(banque)
    if (!acces.autorise) return { autorise: false, code: 403, message: acces.motif_rejet }
    return { autorise: true }
}

/**
 * Décision bancaire sur une demande de crédit : 1 valider, 2 mettre en
 * examen, 3 rejeter (motif obligatoire). Le dossier doit être adressé à la
 * banque (banques_cibles) et ne pas être déjà tranché (validé ou rejeté).
 */
export function peutDeciderCredit({ banque, credit, etat, motif }: {
    banque: { id: number, statut?: string }, credit: { status?: number, banques_cibles?: number[] | null } | null,
    etat: any, motif?: string,
}): DecisionAcces {
    const acces = accesEspaceBanque(banque)
    if (!acces.autorise) return acces
    if (!credit) return { autorise: false, code: 404, motif_rejet: 'Demande de crédit introuvable.' }
    if (!estVisiblePourBanque({ banques_cibles: credit.banques_cibles, id_bank: banque.id })) {
        return { autorise: false, code: 403, motif_rejet: "Cette demande n'est pas adressée à votre banque." }
    }
    const e = parseInt(etat, 10)
    if (![1, 2, 3].includes(e)) return { autorise: false, code: 406, motif_rejet: 'Décision invalide (1 valider, 2 mettre en examen, 3 rejeter).' }
    if (credit.status === 1 || credit.status === 3) {
        return { autorise: false, code: 409, motif_rejet: `Ce dossier est déjà ${credit.status === 1 ? 'validé' : 'rejeté'}.` }
    }
    if (credit.status === e) return { autorise: false, code: 409, motif_rejet: 'Ce dossier est déjà dans cet état.' }
    if (e === 3 && String(motif || '').trim().length < 3) return { autorise: false, code: 406, motif_rejet: 'Le motif du rejet est obligatoire.' }
    return { autorise: true }
}

// ---------------------------------------------------------------------------
// Liste : filtres et tri
// ---------------------------------------------------------------------------
export const nomMembreCredit = (c: any) => [c?.__tbl_ecom_user?.nom, c?.__tbl_ecom_user?.postnom, c?.__tbl_ecom_user?.prenom].filter(Boolean).join(' ')
export const dateCredit = (c: any) => { const t = new Date(c?.createdat || c?.created_at || 0).getTime(); return Number.isFinite(t) ? t : 0 }

export interface FiltresBanque {
    status?: any, id_cooperative?: any, id_membre?: any, type_credit?: string, devise?: string, q?: string, tri?: string, ordre?: string
}

export function filtrerTrierCreditsBanque(rows: any[], f: FiltresBanque = {}) {
    const q = String(f.q || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    const nombre = (v: any) => (v === undefined || v === null || v === '' ? null : parseInt(v, 10))
    const status = nombre(f.status), idCoop = nombre(f.id_cooperative), idMembre = nombre(f.id_membre)
    const liste = rows.filter((c) => {
        if (status !== null && c.status !== status) return false
        if (idCoop !== null && Number(c.id_cooperative) !== idCoop) return false
        if (idMembre !== null && Number(c.id_user) !== idMembre) return false
        if (f.type_credit && c.type_credit !== f.type_credit) return false
        if (f.devise && (c.currency === 'USD' ? 'USD' : 'CDF') !== f.devise) return false
        if (q) {
            const t = `${c.id} ${c.__tbl_ecom_cooperative?.cooperative || ''} ${c.__tbl_ecom_cooperative?.sigle || ''} ${nomMembreCredit(c)} ${c.motif || ''} ${c.campagne || ''}`
                .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
            if (!t.includes(q)) return false
        }
        return true
    })
    const sens = f.ordre === 'asc' ? 1 : -1
    const cle: Record<string, (c: any) => any> = {
        date: dateCredit,
        montant: (c) => Number(c.montant) || 0,
        statut: (c) => c.status ?? 0,
        cooperative: (c) => String(c.__tbl_ecom_cooperative?.cooperative || ''),
        membre: (c) => nomMembreCredit(c),
        dscr: (c) => (c.dscr_snapshot == null ? -Infinity : Number(c.dscr_snapshot)),
    }
    const k = cle[f.tri || 'date'] || cle.date
    return [...liste].sort((a, b) => {
        const x = k(a), y = k(b)
        const r = typeof x === 'string' ? x.localeCompare(y, 'fr') : x - y
        return r !== 0 ? r * sens : (b.id - a.id)
    })
}

/** Options des filtres (coopératives et membres présents dans les dossiers visibles). */
export function optionsFiltresBanque(rows: any[]) {
    const coops = new Map<number, { id: number, nom: string, nb: number }>()
    const membres = new Map<number, { id: number, nom: string, id_cooperative: number | null, nb: number }>()
    for (const c of rows) {
        if (c.id_cooperative) {
            const o = coops.get(c.id_cooperative) || { id: c.id_cooperative, nom: c.__tbl_ecom_cooperative?.cooperative || `Coopérative #${c.id_cooperative}`, nb: 0 }
            o.nb++; coops.set(c.id_cooperative, o)
        }
        if (c.id_user && c.type_credit !== 'cooperative') {
            const o = membres.get(c.id_user) || { id: c.id_user, nom: nomMembreCredit(c) || `Membre #${c.id_user}`, id_cooperative: c.id_cooperative || null, nb: 0 }
            o.nb++; membres.set(c.id_user, o)
        }
    }
    const tri = (a: any, b: any) => a.nom.localeCompare(b.nom, 'fr')
    return { cooperatives: [...coops.values()].sort(tri), membres: [...membres.values()].sort(tri) }
}

// ---------------------------------------------------------------------------
// Tableau de bord
// ---------------------------------------------------------------------------
export function syntheseBanque(rows: any[], { maintenant = new Date() }: { maintenant?: Date } = {}) {
    const devise = (c: any) => (c.currency === 'USD' ? 'USD' : 'CDF')
    const vide = () => ({ nombre: 0, CDF: 0, USD: 0 })
    const parStatut: Record<string, { nombre: number, CDF: number, USD: number }> = { en_attente: vide(), en_examen: vide(), validee: vide(), rejetee: vide() }
    const parCoop = new Map<number, any>()
    const remboursement = { en_cours: 0, solde: 0, defaut: 0, en_retard: 0 }
    let dscrSomme = 0, dscrNb = 0, dscrFaible = 0
    const debutMois = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1).getTime()
    let nouveauxMois = 0

    for (const c of rows) {
        const s = STATUTS_CREDIT[c.status] || 'en_attente'
        const m = Number(c.montant) || 0
        parStatut[s].nombre++; parStatut[s][devise(c)] += m
        if (dateCredit(c) >= debutMois) nouveauxMois++
        if (c.dscr_snapshot != null && Number.isFinite(Number(c.dscr_snapshot))) {
            dscrSomme += Number(c.dscr_snapshot); dscrNb++
            if (Number(c.dscr_snapshot) < 1.1 && (c.status === 0 || c.status === 2)) dscrFaible++
        }
        if (c.status === 1) {
            const r = c.statut_remboursement as keyof typeof remboursement
            if (r && r in remboursement) remboursement[r]++
            if (r === 'en_cours' && c.date_echeance && new Date(c.date_echeance).getTime() < maintenant.getTime()) remboursement.en_retard++
        }
        if (c.id_cooperative) {
            const o = parCoop.get(c.id_cooperative) || { id: c.id_cooperative, nom: c.__tbl_ecom_cooperative?.cooperative || `Coopérative #${c.id_cooperative}`, total: 0, a_traiter: 0, validees: 0, CDF: 0, USD: 0 }
            o.total++
            if (c.status === 0 || c.status === 2) o.a_traiter++
            if (c.status === 1) { o.validees++; o[devise(c)] += m }
            parCoop.set(c.id_cooperative, o)
        }
    }
    const tranchees = parStatut.validee.nombre + parStatut.rejetee.nombre
    return {
        total: rows.length,
        a_traiter: parStatut.en_attente.nombre + parStatut.en_examen.nombre,
        nouveaux_ce_mois: nouveauxMois,
        par_statut: parStatut,
        // compatibilité avec l'ancien format du tableau de bord
        par_statut_compte: { en_attente: parStatut.en_attente.nombre, validees: parStatut.validee.nombre, en_examen: parStatut.en_examen.nombre, rejetees: parStatut.rejetee.nombre },
        montants_valides: { CDF: parStatut.validee.CDF, USD: parStatut.validee.USD },
        montants_a_traiter: { CDF: parStatut.en_attente.CDF + parStatut.en_examen.CDF, USD: parStatut.en_attente.USD + parStatut.en_examen.USD },
        taux_acceptation_pct: tranchees ? Math.round((parStatut.validee.nombre / tranchees) * 1000) / 10 : null,
        dscr: { moyen: dscrNb ? Math.round((dscrSomme / dscrNb) * 100) / 100 : null, dossiers_avec_dscr: dscrNb, a_risque_a_traiter: dscrFaible },
        remboursement,
        par_cooperative: [...parCoop.values()].sort((a, b) => b.a_traiter - a.a_traiter || b.total - a.total),
    }
}

// ---------------------------------------------------------------------------
// Scan QR : formats de carte acceptés
// ---------------------------------------------------------------------------
export type CodeCarte =
    | { type: 'cooperative_id', id_cooperative: number }
    | { type: 'membre_id', id_membre: number, id_cooperative: number | null, expiration: number | null }
    | { type: 'brut', code: string }

/**
 * Décode le contenu d'un QR de carte : « coop:ID » / « cooperative:ID »,
 * carte membre POS (base64 de « expiration.idMembre.idCoop »), sinon code
 * brut (n° d'enregistrement de la coopérative ou n° de carte agriculteur).
 */
export function decoderCodeCarte(code: string): CodeCarte {
    const brut = String(code || '').trim()
    const m = brut.match(/^(?:coop|cooperative)[:#-](\d+)$/i)
    if (m) return { type: 'cooperative_id', id_cooperative: parseInt(m[1], 10) }
    if (/^[A-Za-z0-9+/]{8,}={0,2}$/.test(brut) && !/^\d+$/.test(brut)) {
        try {
            const txt = Buffer.from(brut, 'base64').toString('utf8')
            const p = txt.split('.')
            if (p.length >= 2 && p.slice(0, 3).every((x) => /^\d+$/.test(x))) {
                return { type: 'membre_id', expiration: p[0] ? parseInt(p[0], 10) : null, id_membre: parseInt(p[1], 10), id_cooperative: p[2] ? parseInt(p[2], 10) : null }
            }
        } catch { /* pas du base64 exploitable */ }
    }
    return { type: 'brut', code: brut }
}
