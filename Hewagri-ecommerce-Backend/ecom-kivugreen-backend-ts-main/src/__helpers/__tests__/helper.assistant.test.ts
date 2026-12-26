import { T, avancerCoop, chiffres, criteresDe, debutCoop, ecrituresNumero, estQuestion, ficheProduit, ficheRecolte, filtrerRecoltes, intentionDe, listeCommandes, listeRecoltes, menu, motsUtiles, regrouperRecoltes, texteRapport, texteWhatsApp, veutAcheter, veutSemer, cultureDite, legendeMeteo, TM, lieuDemande, texteCulture, texteGuide, texteMeteo } from '../helper.assistant'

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

describe("inscription d'une coopérative", () => {
    const geo = { provinces: [{ id: 1, nom: 'Nord-Kivu' }, { id: 2, nom: 'Haut-Lomami' }, { id: 3, nom: 'Tanganyika' }, { id: 4, nom: 'Lomami' }, { id: 5, nom: 'Kinshasa' }], territoires: [{ id: 10, nom: 'Masisi', id_province: 1 }, { id: 11, nom: 'Manono', id_province: 2 }, { id: 12, nom: 'Manono', id_province: 3 }, { id: 13, nom: 'Lomami', id_province: 4 }, { id: 14, nom: 'Nord-Kivu', id_province: 1 }] }
    const NUM = '0990000001'
    const suivre = (...r: string[]) => r.reduce((x: any, rep) => avancerCoop(x.fiche, rep, geo, NUM), debutCoop(NUM) as any)
    it('six réponses donnent une demande complète', () => {
        const x = suivre('Coopérative *Umoja*', 'Masisi, Kitchanga', 'environ 1 200 membres', '2', 'Kahindo Mbale Alice', '1')
        expect(x.fiche).toMatchObject({ etape: 'verification', nom: 'Coopérative Umoja', id_province: 1, id_territoire: 10, adresse: 'Masisi, Kitchanga', membres: 1200, formelle: false, responsable: 'Kahindo Mbale Alice', telephone: NUM })
        expect(avancerCoop(x.fiche, '1', geo, NUM).envoyer).toBe(true)
        expect(avancerCoop(x.fiche, '2', geo, NUM).fiche.etape).toBe('nom')
    })
    it('lieu : homonyme à choisir, ville sans territoire, lieu inconnu, province composée', () => {
        expect(suivre('Umoja', 'Manono').fiche.choix).toHaveLength(2)
        expect(suivre('Umoja', 'Manono', '2').fiche).toMatchObject({ etape: 'membres', id_territoire: 12 })
        expect(suivre('Umoja', 'Goma, quartier Himbi').fiche).toMatchObject({ etape: 'membres', id_province: 1, id_territoire: null, lieu: 'Goma, Nord-Kivu' })
        expect(suivre('Umoja', 'Kibati centre').fiche.etape).toBe('province')
        expect(suivre('Umoja', 'Kibati centre', 'haut lomami').fiche).toMatchObject({ etape: 'membres', id_province: 2, adresse: 'Kibati centre' })
    })
    it('réponse invalide : la question est reposée', () => {
        expect(suivre('12').fiche.etape).toBe('nom')
        expect(suivre('Umoja', 'Masisi', 'beaucoup').fiche.etape).toBe('membres')
        expect(suivre('Umoja', 'Masisi', '40', 'je ne sais pas').fiche.etape).toBe('statut')
        expect(suivre('Umoja', 'Masisi', '40', 'informelle').fiche.formelle).toBe(false)
        expect(suivre('Umoja', 'Masisi', '40', '1', 'Alice', '+250788123456').fiche.etape).toBe('telephone')
        expect(suivre('Umoja', 'Masisi', '40', '1', 'Alice', '+243 81 234 56 78').fiche.telephone).toBe('0812345678')
    })
    it('reconnaît la demande', () => { expect(intentionDe('je veux créer une coopérative').type).toBe('cooperative'); expect(intentionDe('coopérative de Masisi').type).toBe('autre') })
})

describe('produits agricoles', () => {
    const o = (id: number, nom: string, prix: number, cooperative: string, province = 'Nord-Kivu') => ({ id, nom, categorie: 'Céréales', prix, devise: 'CDF', unite: 'kg', quantite: 50, cooperative, province })
    const offres = [o(1, 'Maïs grain blanc', 900, 'A'), o(2, 'Maïs grain blanc', 800, 'B', 'Sud-Kivu'), o(3, 'Riz paddy long grain', 1200, 'A')]
    it('regroupe les vendeurs, le moins cher en premier', () => {
        const g = regrouperRecoltes(filtrerRecoltes(offres, { mots: motsUtiles('je veux acheter du maïs') }))
        expect(g).toHaveLength(1); expect(g[0].offres.map((x) => x.id)).toEqual([2, 1])
        expect(listeRecoltes({ groupes: g, page: 1, titre: 'maïs' })).toMatch(/dès 800 CDF \/ kg, 2 vendeurs/)
        expect(ficheRecolte(g[0].nom, g[0].offres)).toMatch(/\/produits\/2[\s\S]*\/produits\/1/)
    })
    it('filtre par province et distingue récolte et semence', () => {
        expect(filtrerRecoltes(offres, { mots: ['mai'], province: 'sud-kivu' }).map((x) => x.id)).toEqual([2])
        expect(veutSemer('semences de maïs')).toBe(true); expect(veutAcheter('acheter 2 sacs de riz')).toBe(true); expect(veutSemer('maïs')).toBe(false)
    })
})

describe('météo', () => {
    it.each([
        ['bonjour météo Goma', 'meteo', 'Goma'], ['Météo', 'meteo', ''], ['quelle est la météo à Kitchanga, Masisi demain ?', 'meteo', 'Kitchanga, Masisi'], ['va-t-il pleuvoir à Mbanza-Ngungu cette semaine ?', 'meteo', 'Mbanza-Ngungu'],
        ["quel temps fera-t-il aujourd'hui au village de Kibati", 'meteo', 'Kibati'], ['pluie Goma', 'meteo', 'Goma'], ['hali ya hewa Uvira kesho', 'meteo', 'Uvira'],
    ])('« %s » → %s « %s »', (t, type, lieu) => { expect(intentionDe(t).type).toBe(type); expect(lieuDemande(t)).toBe(lieu) })
    it.each([['quand semer le maïs s\'il va pleuvoir ?', 'autre'], ['la pluie a détruit mon champ de haricot', 'autre'], ['mes feuilles ont des taches après la pluie', 'diagnostic'], ['maïs pour le Nord-Kivu', 'autre']])('« %s » n\'est pas une demande de météo', (t, type) => expect(intentionDe(t).type).toBe(type))
    it('message : jours nommés, alerte, créneau et lien', () => {
        const j = (date: string, pluie: number): any => ({ date, max: 24, min: 14, pluie, vent: 10, hr_jour: 60, ciel: pluie ? 'pluie' : 'soleil', complet: true, et0: 4 })
        const x = texteMeteo({
            lieu: { id: 'village-12', nom: 'Kitchanga', detail: 'Village, Masisi, Nord-Kivu' }, altitude: 1778.4, heures: [{ t: 0, heure: 9, date: '2026-12-26', temp: 18, hr: 80, vent: 6, pluie: 0, ciel: 'couvert' }],
            jours: [j('2026-12-26', 0), j('2026-12-27', 35.5), j('2026-12-28', 0)], alertes: [{ cle: 'pluie', niveau: 'attention', dates: ['2026-12-27'], titre: 'Fortes pluies : 36 mm', conseil: 'Ouvrez les rigoles.' }],
            conseils: [{ cle: 'traitement', titre: 'Traiter les cultures', avis: 'favorable', resume: 'Bons moments prévus.', detail: '', creneaux: [{ date: '2026-12-27', de: 6, a: 10 }, { date: '2026-12-27', de: 15, a: 17 }] }, { cle: 'eau', titre: 'Arroser', avis: 'favorable', resume: 'La pluie suffit.', detail: '' }],
        })
        expect(x).toMatch(/Village, Masisi, Nord-Kivu · 1778 m/); expect(x).toMatch(/\*Aujourd'hui\* : 14 à 24 °C, sans pluie\n🌧️ \*Demain\* : 14 à 24 °C, pluie 35,5 mm\n☀️ \*Lundi 28\*/)
        expect(x).toMatch(/Fortes pluies : 36 mm\* \(demain\)/); expect(x).toMatch(/Demain de 6 h à 10 h et de 15 h à 17 h\./); expect(x).toMatch(/\/meteo\?lieu=village-12/); expect(x).not.toMatch(/Arroser/)
    })
})

describe('météo par culture', () => {
    it.each([
        ['météo maïs Goma', 'mais', 'Goma'], ['météo pour la pomme de terre à Butembo', 'pomme-de-terre', 'Butembo'], ['météo Kibumba, Nyiragongo haricots', 'haricot', 'Kibumba, Nyiragongo'], ['météo tomates', 'tomate', ''],
        ['météo banane Beni', 'bananier', 'Beni'], ['météo patate douce', 'patate-douce', ''], ['météo Kabirizi', null, 'Kabirizi'], ['météo Mai Ndombe', null, 'Mai Ndombe'], ['météo Goma', null, 'Goma'],
    ])('« %s » → %s, « %s »', (t, culture, reste) => expect(cultureDite(lieuDemande(t))).toEqual({ culture, reste }))
    const variete = { nom: 'Kitoko', slug: 'mais-kitoko', en_vente: false, cycle: '125-130 jours', a_partir_de: null, raisons: ['province'] }
    const c: any = {
        culture: { cle: 'mais', nom: 'Maïs', article: 'le maïs', validee: true }, saison: { code: 'A', nom: 'Saison A', periode: 'septembre 2026 à janvier 2027', validee: true }, periode: { etat: 'fermee', dit: 'vers la mi-février 2027', dans: 41 },
        conseils: [{ cle: 'semis', titre: 'Semer le maïs', avis: 'defavorable', resume: "Ce n'est pas la période.", detail: 'Préparez le fumier.' }, { cle: 'eau', titre: 'Arroser', avis: 'favorable', resume: 'La pluie suffit.', detail: '' }],
        guide: [{ titre: 'Semer', points: ['Semez tôt.'] }], source: 'Conseils validés à Goma par des agronomes de la province.', semences: { conseil: 'Semence certifiée.', au_catalogue: 27, total: 1, rows: [variete] },
    }
    const ecrire = (x: any) => texteCulture({ c: x, lieu: { id: 'ville-goma', nom: 'Goma' }, jours: [] })
    it('saison, conseil, semence sans lien mort et guide', () => {
        const x = ecrire(c)
        expect(x).toMatch(/Saison A, septembre 2026 à janvier 2027\nProchain semis dans 41 jours/); expect(x).toMatch(/⛔ Semer le maïs : Ce n'est pas la période\.\n_Préparez le fumier\._/); expect(x).not.toMatch(/Arroser/)
        expect(x).toMatch(/\*Kitoko\*, 125-130 jours\nPas encore vendue sur HewAgri/); expect(x).not.toMatch(/semences\/mais-kitoko/); expect(x).toMatch(/lieu=ville-goma&culture=mais/); expect(x).toMatch(/\*suite\*/)
        expect(texteGuide(c)).toMatch(/1\uFE0F\u20E3 \*Semer\*\n• Semez tôt\./)
    })
    it('variété en vente : prix et lien', () => expect(ecrire({ ...c, semences: { ...c.semences, rows: [{ ...variete, en_vente: true, a_partir_de: { prix: 5000, devise: 'CDF', conditionnement: 'sac de 2 kg' } }] } })).toMatch(/dès 5 000 CDF \(sac de 2 kg\)\n {2}https:\/\/kivugreen\.cd\/semences\/mais-kitoko/))
    it('culture sans fiche validée ou sans variété : dit clairement', () => {
        const x = ecrire({ ...c, culture: { ...c.culture, validee: false }, guide: [], periode: null, semences: { conseil: null, au_catalogue: 0, total: 0, rows: [] } })
        expect(x).toMatch(/pas encore validé de conseils pour le maïs/); expect(x).toMatch(/pas encore de variété/); expect(x).not.toMatch(/\*suite\*/); expect(texteGuide({ ...c, guide: [] })).toMatch(/pas encore de guide validé/)
    })
})

it('position partagée : la légende nomme le lieu proche, la question explique comment envoyer sa position', () => {
    const l = legendeMeteo({ lieu: { id: 'gps--1.68,29.22', nom: 'Votre position', detail: 'Près de Kibati, Nyiragongo, Nord-Kivu' }, jours: [], alertes: [] })
    expect(l).toMatch(/^🌦️ \*Météo : Votre position\*\n📍 Près de Kibati, Nyiragongo, Nord-Kivu\n\n/); expect(l.length).toBeLessThan(1000)
    expect(TM.lieu([])).toMatch(/📎.*\*Localisation\*/)
})

describe('numéros en emoji', () => {
    it('menu et longues listes', () => { expect(menu()).toContain('1\uFE0F\u20E3 Acheter'); expect(menu()).toContain('9\uFE0F\u20E3 Météo'); expect(menu()).not.toMatch(/\*\d\*/); expect(chiffres(12)).toBe('1\uFE0F\u20E32\uFE0F\u20E3') })
    it('une réponse en emoji vaut le chiffre', () => { expect(intentionDe('2\uFE0F\u20E3')).toEqual({ type: 'nombre', nombre: 2 }); expect(intentionDe('1\uFE0F\u20E32\uFE0F\u20E3')).toEqual({ type: 'nombre', nombre: 12 }); expect(intentionDe('0\uFE0F\u20E3').type).toBe('menu') })
})

it("aucun produit en vente : l'acheteur sait quoi faire", () => expect(T.ferme).toMatch(/aucun produit en vente[\s\S]*\*conseiller\*, puis le produit, la quantité et votre ville/))
