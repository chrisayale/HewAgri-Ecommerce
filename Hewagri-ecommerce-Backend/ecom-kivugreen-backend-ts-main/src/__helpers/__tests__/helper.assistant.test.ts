import { criteresDe, ecrituresNumero, estQuestion, ficheProduit, intentionDe, listeCommandes, menu, texteRapport, texteWhatsApp } from '../helper.assistant'

const categories = [{ id: 1, nom: 'Maïs', famille: 'semence' }, { id: 2, nom: 'Haricot', famille: 'semence' }, { id: 3, nom: 'Pomme de terre', famille: 'semence' }, { id: 4, nom: 'Fongicides', famille: 'phyto' }, { id: 5, nom: 'Riz', famille: 'semence' }]
const lire = (t: string) => criteresDe(t, categories)

describe('comprendre un message', () => {
    it.each([
        ['Bonjour', 'menu'], ['MENU', 'menu'], ['0', 'menu'], ['2', 'nombre'], ['stop', 'stop'], ['Merci beaucoup', 'politesse'], ['suite', 'suite'],
        ['je veux parler à un conseiller', 'humain'], ['mes feuilles de maïs ont des taches', 'diagnostic'], ['où en est ma commande ?', 'commande'], ['je veux vendre mes semences', 'vendre'],
        ['maïs pour le Nord-Kivu', 'autre'], ['fongicide contre les taches', 'autre'], ['maïs tolérant aux maladies', 'autre'], ['bonjour je cherche du haricot à Goma', 'autre'],
    ])('« %s » → %s', (t, type) => expect(intentionDe(t).type).toBe(type))
    it('reconnaît une référence de commande', () => expect(intentionDe('ma ref se1234567890123 svp')).toEqual({ type: 'commande', reference: 'SE1234567890123' }))
    it('reconnaît une question', () => { expect(estQuestion('quand semer le maïs')).toBe(true); expect(estQuestion('maïs Nord-Kivu')).toBe(false) })
})

describe('recherche au catalogue', () => {
    it('trouve culture, province, ville et altitude', () => {
        expect(lire('Bonjour, je cherche du maïs pour le Nord-Kivu')).toEqual({ categorie: 1, famille: 'semence', aire: 'nord-kivu' })
        expect(lire('haricots à Bukavu en haute altitude')).toEqual({ categorie: 2, famille: 'semence', aire: 'sud-kivu', altitude: 'haute' })
        expect(lire('semences de pommes de terre')).toEqual({ categorie: 3, famille: 'semence' })
        expect(lire('un fongicide svp')).toEqual({ categorie: 4, famille: 'phyto' })
    })
    it('garde le nom de variété et ne confond pas un mot voisin', () => {
        expect(lire('Samaru')).toEqual({ q: 'samaru' })
        expect(lire('prix')).toEqual({})
    })
})

describe('réponses', () => {
    it('compare toutes les écritures du numéro', () => {
        expect(ecrituresNumero('243990000001')).toEqual(['0990000001', '243990000001', '+243990000001', '990000001'])
        expect(ecrituresNumero('')).toEqual([])
    })
    it('un nom de profil ne casse pas la mise en forme', () => expect(menu('*Jean*\n_x_')).toMatch(/^Bonjour Jean x 🌱/))
    it('fiche : prix, vendeur et lien, avec le rappel de sécurité pour un phyto', () => {
        const p = { nom: 'Mancozèbe', famille: 'phyto', slug: 'mancozebe', aires: { provinces: [], altitudes: [], tout_le_pays: false }, offres: [{ prix: 12, devise: 'USD', conditionnement: 'sac de 1 kg', semencier: { nom: 'Kivu', province: 'Nord-Kivu' } }] }
        expect(ficheProduit(p)).toMatch(/sac de 1 kg : 12 USD, chez Kivu \(Nord-Kivu\)[\s\S]*étiquette[\s\S]*\/semences\/mancozebe/)
        expect(ficheProduit({ ...p, offres: [] })).toMatch(/Aucun vendeur/)
    })
    it("diagnostic : la dose écrite par le modèle n'est jamais transmise", () => {
        const t = { type: 'conventionnel', nom: 'Produit X', matiere_active: 'Matière Y', mode_emploi: '50 g par litre', frequence: '', delai_attente: '', precautions: '' }
        const r: any = { categorie: 'plante', diagnostic: 'Mildiou', espece: 'Tomate', etat: 'malade', confiance: 40, resume: 'r', actions_immediates: ['a'], traitements: [{ ...t, id_catalogue: null }], avertissement: 'av' }
        expect(texteRapport(r)).toMatch(/Matière Y/); expect(texteRapport(r)).not.toMatch(/50 g/); expect(texteRapport(r)).toMatch(/incertain/)
        expect(texteRapport({ ...r, traitements: [{ ...t, id_catalogue: 3 }] })).toMatch(/50 g/)
    })
    it('commande introuvable et mise en forme WhatsApp', () => {
        expect(listeCommandes([], 'SE1234567890123')).toMatch(/Je ne trouve pas/)
        expect(texteWhatsApp('# Titre\n**gras**\n- un')).toBe('Titre\n*gras*\n• un')
    })
})
