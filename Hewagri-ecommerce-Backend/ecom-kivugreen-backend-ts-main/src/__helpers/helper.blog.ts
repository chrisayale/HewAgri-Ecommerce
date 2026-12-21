/**
 * Règles du blog de l'e-commerce (voir controller.blog.ts) : catégories,
 * adresse lisible (slug) et validation d'un article saisi dans l'admin.
 * Fonctions pures, testées dans __tests__/helper.blog.test.ts.
 */

export const CATEGORIES_BLOG: Record<string, string> = {
    conseils: 'Conseils agricoles',
    actualites: 'Actualités HewAgri',
    guides: 'Guides',
}

export const STATUTS_BLOG = ['brouillon', 'publie'] as const
export type StatutBlog = typeof STATUTS_BLOG[number]

export const LIMITES_BLOG = { titre: 200, resume: 400, contenu: 60000, auteur: 120 }

export interface ArticleSaisi {
    titre: string
    categorie: string
    resume: string
    contenu: string
    auteur: string | null
    statut: StatutBlog
}

/** « Récolte & stockage : 5 conseils » -> « recolte-stockage-5-conseils ». */
export const slugifier = (texte: string): string =>
    String(texte || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)
        .replace(/-+$/g, '') || 'article'

/** Première adresse libre : slug, slug-2, slug-3… */
export const slugLibre = (base: string, pris: string[]): string => {
    const occupes = new Set(pris)
    if (!occupes.has(base)) return base
    let n = 2
    while (occupes.has(`${base}-${n}`)) n++
    return `${base}-${n}`
}

/** Minutes de lecture estimées (200 mots par minute, au moins 1). */
export const tempsLecture = (contenu: string): number => {
    const mots = String(contenu || '').trim().split(/\s+/).filter(Boolean).length
    return Math.max(1, Math.round(mots / 200))
}

const texte = (v: any): string => (v === undefined || v === null ? '' : String(v)).trim()

/** Valide le formulaire de l'admin (JSON ou multipart : tout arrive en chaîne). */
export const normaliserArticle = (body: any): { article: ArticleSaisi, erreur?: undefined } | { article?: undefined, erreur: string } => {
    const titre = texte(body?.titre)
    const categorie = texte(body?.categorie)
    const contenu = texte(body?.contenu)
    const auteur = texte(body?.auteur)
    const statut = texte(body?.statut) || 'brouillon'
    let resume = texte(body?.resume)

    if (!titre) return { erreur: 'Le titre est obligatoire.' }
    if (titre.length > LIMITES_BLOG.titre) return { erreur: `Le titre dépasse ${LIMITES_BLOG.titre} caractères.` }
    if (!CATEGORIES_BLOG[categorie]) return { erreur: `Catégorie inconnue : choisissez ${Object.values(CATEGORIES_BLOG).join(', ')}.` }
    if (!contenu) return { erreur: "Le contenu de l'article est obligatoire." }
    if (contenu.length > LIMITES_BLOG.contenu) return { erreur: `Le contenu dépasse ${LIMITES_BLOG.contenu} caractères.` }
    if (!(STATUTS_BLOG as readonly string[]).includes(statut)) return { erreur: 'Statut inconnu : brouillon ou publie.' }
    if (auteur.length > LIMITES_BLOG.auteur) return { erreur: `Le nom de l'auteur dépasse ${LIMITES_BLOG.auteur} caractères.` }

    // Résumé facultatif : sinon le début du texte, sans la mise en forme.
    if (!resume) {
        const brut = contenu.replace(/[#>*_`\[\]]|\(https?:[^)]*\)/g, '').replace(/^\s*[-\d.]+\s+/gm, '').replace(/\s+/g, ' ').trim()
        resume = brut.length > 220 ? `${brut.slice(0, 217).replace(/\s+\S*$/, '')}…` : brut
    }
    if (resume.length > LIMITES_BLOG.resume) return { erreur: `Le résumé dépasse ${LIMITES_BLOG.resume} caractères.` }

    return { article: { titre, categorie, resume, contenu, auteur: auteur || null, statut: statut as StatutBlog } }
}
