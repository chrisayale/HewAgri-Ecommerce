/** Transforme une carte météo (helper.cartemeteo.ts) en JPEG prêt pour WhatsApp. */
import { readFile } from 'fs/promises'
import { basename, join } from 'path'
import sharp from 'sharp'
import { Carte } from '../__helpers/helper.cartemeteo'

export interface ImageWhatsApp { image: string, miniature: string, largeur: number, hauteur: number }
const DOSSIER_IMAGES = 'src/__assets/as_assets'

export async function rendreCarte({ svg, l, h }: Carte): Promise<ImageWhatsApp> {
    const image = await sharp(Buffer.from(svg), { limitInputPixels: 40e6 }).flatten({ background: '#ffffff' }).jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer()
    const miniature = await sharp(image).resize(96).jpeg({ quality: 50 }).toBuffer()
    return { image: image.toString('base64'), miniature: miniature.toString('base64'), largeur: l, hauteur: h }
}
/** Photo d'une variété, réduite ; null si elle manque : la carte dessine alors une feuille. */
export async function photoCarte(chemin: string | null | undefined): Promise<string | null> {
    if (!chemin || /^https?:/.test(chemin)) return null
    try { return `data:image/jpeg;base64,${(await sharp(await readFile(join(DOSSIER_IMAGES, basename(chemin)))).rotate().resize(288, 288, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer()).toString('base64')}` } catch { return null }
}
