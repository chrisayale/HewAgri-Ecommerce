/**
 * Formulaire « Nous contacter » de l'e-commerce (voir controller.contact.ts) :
 * validation du message et contenu du courriel envoyé à l'équipe.
 * Fonctions pures, testées dans __tests__/helper.contact.test.ts.
 */

export const CONTACT_HEWAGRI = {
    email: 'kivugreencorp@gmail.com',
    telephone: '+243825391607',
}

export const SUJETS_CONTACT: Record<string, string> = {
    commande: 'Commande ou livraison',
    cooperative: 'Coopérative ou point de vente',
    agriculteur: 'Espace agriculteur',
    partenariat: 'Partenariat ou financement',
    autre: 'Autre question',
}

export const LIMITES_CONTACT = { nom: 120, email: 160, telephone: 20, message: 3000 }

export interface MessageSaisi {
    nom: string
    email: string
    telephone: string | null
    sujet: string
    message: string
}

const texte = (v: any): string => (v === undefined || v === null ? '' : String(v)).trim()

/** Valide le formulaire public. `robot` : le champ piège (invisible) a été rempli. */
export const normaliserMessage = (body: any): { message: MessageSaisi, robot: boolean, erreur?: undefined } | { message?: undefined, robot?: undefined, erreur: string } => {
    const nom = texte(body?.nom).replace(/\s+/g, ' ')
    const email = texte(body?.email).toLowerCase()
    const telephone = texte(body?.telephone).replace(/[^\d+]/g, '')
    const sujet = texte(body?.sujet) || 'autre'
    const message = texte(body?.message)

    if (nom.length < 2) return { erreur: 'Indiquez votre nom.' }
    if (nom.length > LIMITES_CONTACT.nom) return { erreur: 'Votre nom est trop long.' }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > LIMITES_CONTACT.email) return { erreur: 'Indiquez une adresse email valide.' }
    if (telephone && !/^\+?\d{9,15}$/.test(telephone)) return { erreur: 'Numéro de téléphone invalide (9 à 15 chiffres).' }
    if (!SUJETS_CONTACT[sujet]) return { erreur: 'Choisissez le sujet de votre message.' }
    if (message.length < 10) return { erreur: 'Votre message est trop court (10 caractères au moins).' }
    if (message.length > LIMITES_CONTACT.message) return { erreur: `Votre message dépasse ${LIMITES_CONTACT.message} caractères.` }

    return {
        message: { nom, email, telephone: telephone || null, sujet, message },
        robot: texte(body?.site_web).length > 0,
    }
}

const echapper = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** Courriel envoyé à l'équipe : sujet, texte brut et HTML (toutes les saisies échappées). */
export const courrielNotification = (m: MessageSaisi, id: number) => {
    const sujet = SUJETS_CONTACT[m.sujet] || m.sujet
    const lignes: [string, string][] = [
        ['Nom', m.nom],
        ['Email', m.email],
        ['Téléphone', m.telephone || '—'],
        ['Sujet', sujet],
    ]
    return {
        subject: `[HewAgri] ${sujet} — ${m.nom}`.slice(0, 180),
        text: `${lignes.map(([k, v]) => `${k} : ${v}`).join('\n')}\n\n${m.message}\n\nMessage n° ${id} — à retrouver dans l'admin (Paramètres > Messages de contact).`,
        html: `<div style="font-family:Arial,sans-serif;max-width:620px;color:#1f2937">
<div style="background:#068443;color:#fff;padding:18px 22px;border-radius:10px 10px 0 0;font-size:17px;font-weight:bold">Nouveau message — kivugreen.cd</div>
<div style="border:1px solid #e5e7eb;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px">
<table style="border-collapse:collapse;font-size:14px;margin-bottom:16px">${lignes.map(([k, v]) => `<tr><td style="padding:4px 14px 4px 0;color:#6b7280">${k}</td><td style="padding:4px 0;font-weight:600">${echapper(v)}</td></tr>`).join('')}</table>
<div style="white-space:pre-wrap;font-size:15px;line-height:1.6;background:#f9fafb;border-radius:8px;padding:14px 16px">${echapper(m.message)}</div>
<p style="font-size:12px;color:#6b7280;margin-top:18px">Répondez directement à cet email pour écrire à ${echapper(m.nom)}. Message n° ${id}, aussi visible dans l'admin (Paramètres &gt; Messages de contact).</p>
</div></div>`,
    }
}

/**
 * Inscription à la newsletter (pied de page de kivugreen.cd) : adresse
 * nettoyée (minuscules, sans espaces) pour qu'une même personne ne soit pas
 * inscrite deux fois ; `site_web` est le champ piège anti-robots.
 */
export const normaliserAbonnement = (body: any): { email: string, robot: boolean, erreur?: undefined } | { email?: undefined, robot?: undefined, erreur: string } => {
    const email = String(body?.email ?? '').trim().toLowerCase()
    if (!email || email.length > LIMITES_CONTACT.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
        return { erreur: 'Indiquez une adresse email valide.' }
    return { email, robot: String(body?.site_web ?? '').trim() !== '' }
}

