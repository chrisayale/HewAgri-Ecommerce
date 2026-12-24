/**
 * Chiffrement d'un secret gardé en base (AES-256-GCM). La clé de chiffrement est
 * dérivée d'APP_APAPPACCESKEY (.env du serveur) : une copie de la base seule ne
 * permet pas de lire le secret. Si cette variable change, il faut le ressaisir.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto'

const deriver = (sel: Buffer) => {
    const maitre = process.env.APP_APAPPACCESKEY
    if (!maitre) throw new Error('APP_APAPPACCESKEY absente')
    return scryptSync(maitre, sel, 32)
}

export function chiffrer(clair: string): string {
    const sel = randomBytes(16), iv = randomBytes(12)
    const c = createCipheriv('aes-256-gcm', deriver(sel), iv)
    const corps = Buffer.concat([c.update(clair, 'utf8'), c.final()])
    return ['v1', sel, iv, c.getAuthTag(), corps].map((x) => (typeof x === 'string' ? x : x.toString('base64'))).join(':')
}

/** null si le texte est abîmé ou chiffré avec une autre clé. */
export function dechiffrer(texte?: string | null): string | null {
    try {
        const [version, ...reste] = String(texte || '').split(':')
        if (version !== 'v1' || reste.length !== 4) return null
        const [sel, iv, sceau, corps] = reste.map((x) => Buffer.from(x, 'base64'))
        if (sceau.length !== 16) return null
        const d = createDecipheriv('aes-256-gcm', deriver(sel), iv)
        d.setAuthTag(sceau)
        return Buffer.concat([d.update(corps), d.final()]).toString('utf8')
    } catch { return null }
}
