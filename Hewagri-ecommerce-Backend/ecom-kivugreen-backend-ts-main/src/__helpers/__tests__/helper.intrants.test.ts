import fs from 'fs'
import path from 'path'
import { airesDe, calculerMontants, libelleConditionnement, normaliserCommande, normaliserDemande, normaliserFiche, normaliserIntrant, normaliserOffre, offreDisponible, raisonNonVendable } from '../helper.intrants'

const JOUR = '2026-12-25'
const demande = { nom: 'Semences Kivu', structure: 'entreprise', phone: '0991234567', numero_agrement: 'SENASEM 12', id_province: 18, adresse: 'Goma', vend_semences: true }
const ligne = (label: string) => ({ label, valeur: 'x' })
const phyto = {
    famille: 'phyto', numero_homologation: 'H-1', classe_toxicite: 'II', homologation_expire_le: '2027-01-01',
    fiche: [{ titre: 'Utilisation', lignes: ['Cultures', 'Maladies, ravageurs ou herbes visés', 'Dose', 'Délai avant récolte'].map(ligne) }, { titre: 'Sécurité', lignes: ['Équipement de protection', 'Premiers secours'].map(ligne) }],
}
const offre = { contenance: '25', unite: 'kg', prix: '40', devise: 'usd', stock: 10, numero_lot: 'L1', classe_semence: 'r1', numero_certificat: 'C-9' }

describe('demande des semenciers', () => {
    it('accepte une demande complète et exige un agrément et une activité', () => {
        expect(normaliserDemande(demande).champs).toMatchObject({ nom: 'Semences Kivu', vend_semences: true, vend_phyto: false })
        expect(normaliserDemande({ ...demande, numero_agrement: '' }).erreur).toMatch(/agrément/)
        expect(normaliserDemande({ ...demande, vend_semences: false }).erreur).toMatch(/ce que vous vendez/)
        expect(normaliserDemande({ ...demande, site_web: 'x' }).robot).toBe(true)
    })
})
describe('mise en vente', () => {
    it('une semence a seulement besoin d’une fiche', () => {
        expect(raisonNonVendable({ famille: 'semence', fiche: [] })).toMatch(/vide/)
        expect(raisonNonVendable({ famille: 'semence', fiche: JSON.stringify([{ titre: 'a', lignes: [ligne('b')] }]) })).toBeNull()
    })
    it('un produit phytosanitaire exige homologation, danger acceptable et fiche de sécurité', () => {
        expect(raisonNonVendable(phyto, JOUR)).toBeNull()
        expect(raisonNonVendable({ ...phyto, numero_homologation: null }, JOUR)).toMatch(/homologation/)
        expect(raisonNonVendable({ ...phyto, homologation_expire_le: '2026-12-24' }, JOUR)).toMatch(/expiré/)
        expect(raisonNonVendable({ ...phyto, classe_toxicite: 'Ib' }, JOUR)).toMatch(/trop dangereux/)
        expect(raisonNonVendable({ ...phyto, fiche: [phyto.fiche[0]] }, JOUR)).toMatch(/Équipement de protection, Premiers secours/)
    })
    it('nettoie la fiche et exige la matière active', () => {
        expect(normaliserFiche([{ titre: 'A', lignes: [{ label: ' b ', valeur: ' c ' }, { label: 'vide', valeur: ' ' }] }, { titre: '', lignes: [ligne('x')] }])).toEqual([{ titre: 'A', lignes: [{ label: 'b', valeur: 'c' }] }])
        expect(normaliserIntrant({ nom: 'Produit' }, 'phyto').erreur).toMatch(/matière active/)
        expect(normaliserIntrant({ nom: 'Maïs X', numero_homologation: 'faux' }, 'semence').champs!.numero_homologation).toBeNull()
    })
})
describe('offres', () => {
    it('exige lot, classe, et certificat pour une semence certifiée', () => {
        expect(normaliserOffre(offre, 'semence', JOUR).champs).toMatchObject({ contenance: 25, prix: 40, devise: 'USD', stock: 10 })
        expect(normaliserOffre({ ...offre, numero_lot: '' }, 'semence', JOUR).erreur).toMatch(/lot/)
        expect(normaliserOffre({ ...offre, numero_certificat: '' }, 'semence', JOUR).erreur).toMatch(/certificat/)
        expect(normaliserOffre({ ...offre, numero_certificat: '', classe_semence: 'declaree' }, 'semence', JOUR).erreur).toBeUndefined()
        expect(normaliserOffre({ ...offre, prix: '0,4', devise: 'CDF' }, 'semence', JOUR).erreur).toMatch(/prix/)
    })
    it('refuse un lot périmé et exige la péremption d’un produit phytosanitaire', () => {
        expect(normaliserOffre({ ...offre, date_expiration: JOUR }, 'semence', JOUR).erreur).toMatch(/périmé/)
        expect(normaliserOffre({ ...offre, date_expiration: '2027-02-30' }, 'semence', JOUR).erreur).toMatch(/pas valide/)
        expect(normaliserOffre(offre, 'phyto', JOUR).erreur).toMatch(/péremption/)
    })
    it('ne vend que ce qui est en ligne, en stock, non suspendu et non périmé', () => {
        const o = { en_ligne: 1, suspendue: 0, stock: 3, date_expiration: null }
        expect(offreDisponible(o, JOUR)).toBe(true)
        for (const x of [{ en_ligne: 0 }, { suspendue: 1 }, { stock: 0 }, { date_expiration: JOUR }]) expect(offreDisponible({ ...o, ...x }, JOUR)).toBe(false)
    })
    it('écrit le conditionnement', () => {
        expect(libelleConditionnement({ contenance: '0.500', unite: 'l' })).toBe('0,5 l')
        expect(libelleConditionnement({ contenance: 100, unite: 'bouture' })).toBe('100 boutures')
    })
})
describe('commande', () => {
    const c = { nom: 'Client', phone: '0991234567', remise: 'retrait', lignes: [{ id_offre: 1, qte: 2 }, { id_offre: 1, qte: 1 }] }
    it('regroupe les lignes et exige une adresse pour une livraison', () => {
        expect(normaliserCommande(c).lignes).toEqual([{ id_offre: 1, qte: 3 }])
        expect(normaliserCommande({ ...c, remise: 'livraison' }).erreur).toMatch(/adresse/)
        expect(normaliserCommande({ ...c, lignes: [{ id_offre: 1, qte: 1.5 }] }).erreur).toMatch(/quantité/)
        expect(normaliserCommande({ ...c, lignes: [] }).erreur).toMatch(/vide/)
    })
    it('calcule total et commission selon la devise', () => {
        expect(calculerMontants([{ prix: '12.35', qte: 3 }], 'USD', 5)).toEqual({ total: 37.05, commission: 1.85 })
        expect(calculerMontants([{ prix: 1501, qte: 1 }], 'CDF', 2.5)).toEqual({ total: 1501, commission: 38 })
    })
})
describe('catalogue national importé', () => {
    const { varietes } = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../catalogues/senasem-2019.json'), 'utf8'))
    it('contient les 214 variétés annoncées par le SENASEM, chacune vendable et sans doublon', () => {
        const n: Record<string, number> = {}
        varietes.forEach((v: any) => { n[v.culture] = (n[v.culture] || 0) + 1; expect(raisonNonVendable({ famille: 'semence', fiche: v.fiche })).toBeNull() })
        expect(n).toEqual({ 'Maïs': 27, Riz: 23, Haricot: 54, Arachide: 15, 'Niébé': 15, Soja: 6, Manioc: 35, 'Patate douce': 10, 'Pomme de terre': 8, Bananier: 21 })
        expect(new Set(varietes.map((v: any) => v.slug)).size).toBe(214)
    })
    it('classe chaque variété par aire de culture, sans rien supposer', () => {
        const a = (slug: string) => airesDe(varietes.find((v: any) => v.slug === slug).fiche)
        expect(a('mais-amani')).toEqual({ provinces: ['nord-kivu', 'sud-kivu'], tout_le_pays: false, altitudes: ['basse', 'moyenne', 'haute'] })
        expect(a('mais-kipopo-1')).toEqual({ provinces: ['haut-katanga'], tout_le_pays: false, altitudes: ['moyenne'] })
        expect(a('niebe-muyaya').provinces).toEqual(['kasai', 'kasai-central', 'kasai-oriental', 'kongo-central', 'lomami', 'sankuru'])
        expect(a('mais-mus-angana-1').provinces).toEqual(expect.arrayContaining(['haut-uele', 'bas-uele', 'nord-ubangi', 'sud-ubangi', 'mai-ndombe', 'lomami']))
        expect(a('mais-babungo-3').provinces).not.toContain('lomami')
        expect(a('arachide-cg-7').provinces).toEqual(['haut-katanga', 'haut-lomami', 'lualaba', 'tanganyika'])
        expect(a('haricot-ndonambah').altitudes).toEqual(['moyenne', 'haute'])
        expect(a('haricot-m-mafutala').altitudes).toEqual(['moyenne'])
        expect(a('haricot-binja').altitudes).toEqual(['haute'])
        expect(a('patate-douce-kabare-2').altitudes).toEqual(['moyenne', 'haute'])
        expect(a('patate-douce-japon')).toMatchObject({ altitudes: ['moyenne', 'haute'] })
        expect(a('pomme-de-terre-gahinga').altitudes).toEqual(['haute'])
        expect(a('pomme-de-terre-seszeni').altitudes).toEqual(['haute'])
        expect(a('manioc-mayombe').altitudes).toEqual(['basse', 'moyenne', 'haute'])
        expect(a('riz-yangambi-1').altitudes).toEqual(['basse'])
        expect(a('manioc-kizimbani').altitudes).toEqual(['basse', 'haute'])
        expect(a('manioc-butamu').altitudes).toEqual([]) // 1000 mm de pluie n'est pas une altitude
        for (const s of ['arachide-a-65', 'arachide-sivi', 'riz-jasmine', 'manioc-vimpi', 'arachide-bubanji']) expect(a(s).tout_le_pays).toBe(true)
        expect(a('manioc-lumonu')).toEqual({ provinces: [], tout_le_pays: false, altitudes: [] })
    })
    it('aucune fiche phytosanitaire de départ n’est vendable sans être complétée', () => {
        const { PRODUITS } = require('../../../catalogues/phytosanitaires')
        PRODUITS.forEach((p: any) => expect(raisonNonVendable({ ...p, famille: 'phyto' })).toMatch(/homologation/))
    })
})
