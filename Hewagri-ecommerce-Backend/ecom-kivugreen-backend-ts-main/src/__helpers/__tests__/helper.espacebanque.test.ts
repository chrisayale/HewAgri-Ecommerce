import { validerDemandeBanque, suiviDemandeBanque, accesEspaceBanque, decisionConnexionBanque, normaliserConnexionBanque, peutDeciderCredit, filtrerTrierCreditsBanque, optionsFiltresBanque, syntheseBanque, decoderCodeCarte } from '../helper.espacebanque'

const coop = (id: number, nom: string) => ({ id_cooperative: id, __tbl_ecom_cooperative: { cooperative: nom } })
const membre = (id: number, nom: string, postnom: string) => ({ id_user: id, __tbl_ecom_user: { nom, postnom } })
const credits = [
    { id: 1, status: 0, montant: 500000, currency: 'CDF', type_credit: 'member', createdat: '2026-12-10', dscr_snapshot: 0.9, ...coop(1, 'Kivu Café'), ...membre(10, 'Mukendi', 'Jean') },
    { id: 2, status: 1, montant: 300, currency: 'USD', type_credit: 'member', createdat: '2026-11-02', statut_remboursement: 'en_cours', date_echeance: '2026-12-01', ...coop(1, 'Kivu Café'), ...membre(11, 'Ngoma', 'Jeanne') },
    { id: 3, status: 3, montant: 200000, currency: 'CDF', type_credit: 'cooperative', createdat: '2026-12-01', ...coop(2, 'Agri Ituri'), id_user: 3 },
    { id: 4, status: 2, montant: 900000, currency: 'CDF', type_credit: 'member', createdat: '2026-12-12', dscr_snapshot: 1.8, ...coop(2, 'Agri Ituri'), ...membre(12, 'Kasongo', 'André') },
]

describe('demande de partenariat bancaire', () => {
    const existantes = [{ bank: 'Rawbank', email: 'contact@rawbank.cd', phone: '0810000501', statut: 'active' }, { bank: 'TMB', email: 'tmb@tmb.cd', phone: '0820000000', statut: 'en_attente' }, { bank: 'FBN', email: 'fbn@fbn.cd', phone: '0830000000', statut: 'rejetee' }]
    it('valide et normalise une demande correcte', () => {
        const d = validerDemandeBanque({ bank: ' Equity BCDC ', email: 'Credit@Equity.CD', phone: '0991112233', description: '  ', existantes })
        expect(d).toEqual({ valide: true, donnees: { bank: 'Equity BCDC', email: 'credit@equity.cd', phone: '0991112233', description: null } })
    })
    it('refuse les champs invalides', () => {
        expect(validerDemandeBanque({ bank: 'X', email: 'a@b.cd', phone: '0991112233' }).valide).toBe(false)
        expect(validerDemandeBanque({ bank: 'Banque', email: 'pas-un-mail', phone: '0991112233' }).motif_rejet).toMatch(/e-mail/)
        expect(validerDemandeBanque({ bank: 'Banque', email: 'a@b.cd', phone: '12' }).motif_rejet).toMatch(/téléphone/)
    })
    it('refuse un doublon actif ou en attente, accepte de renvoyer après un rejet', () => {
        expect(validerDemandeBanque({ bank: 'Autre', email: 'contact@rawbank.cd', phone: '0990000000', existantes }).motif_rejet).toMatch(/déjà partenaire/)
        expect(validerDemandeBanque({ bank: 'Autre', email: 'x@y.cd', phone: '+243 820 000 000', existantes }).motif_rejet).toMatch(/déjà en cours/)
        expect(validerDemandeBanque({ bank: 'FBN', email: 'fbn@fbn.cd', phone: '0830000000', existantes }).valide).toBe(true)
    })
    it('le suivi public ne révèle ni le responsable ni le motif hors rejet', () => {
        const s = suiviDemandeBanque({ id: 7, bank: 'TMB', statut: 'en_attente', id_responsable: 99, motif_rejet: 'x', createdAt: '2026-12-01' })
        expect(s).toMatchObject({ reference: 'BNK-00007', statut: 'en_attente', motif_rejet: null, compte_cree: false })
        expect(JSON.stringify(s)).not.toContain('99')
        expect(suiviDemandeBanque({ id: 8, statut: 'rejetee', motif_rejet: 'Agrément manquant' }).motif_rejet).toBe('Agrément manquant')
    })
})

describe('accès et décision bancaire', () => {
    const banque = { id: 5, statut: 'active' }
    it('réserve l’espace à une banque active', () => {
        expect(accesEspaceBanque(null).autorise).toBe(false)
        expect(accesEspaceBanque({ statut: 'en_attente' }).motif_rejet).toMatch(/examen/)
        expect(accesEspaceBanque({ statut: 'inactive' }).autorise).toBe(false)
        expect(accesEspaceBanque({ statut: 'active' }).autorise).toBe(true)
    })
    it('refuse une décision sur un dossier non adressé, déjà tranché ou sans motif de rejet', () => {
        expect(peutDeciderCredit({ banque, credit: { status: 0, banques_cibles: [9] }, etat: 1 }).code).toBe(403)
        expect(peutDeciderCredit({ banque, credit: { status: 1 }, etat: 3, motif: 'trop risqué' }).code).toBe(409)
        expect(peutDeciderCredit({ banque, credit: { status: 0 }, etat: 3 }).code).toBe(406)
        expect(peutDeciderCredit({ banque, credit: { status: 0 }, etat: 7 }).code).toBe(406)
        expect(peutDeciderCredit({ banque: { id: 5, statut: 'en_attente' }, credit: { status: 0 }, etat: 1 }).code).toBe(403)
        expect(peutDeciderCredit({ banque, credit: null, etat: 1 }).code).toBe(404)
    })
    it('autorise valider, mettre en examen et rejeter avec motif', () => {
        expect(peutDeciderCredit({ banque, credit: { status: 0, banques_cibles: [5] }, etat: '1' }).autorise).toBe(true)
        expect(peutDeciderCredit({ banque, credit: { status: 0 }, etat: 2 }).autorise).toBe(true)
        expect(peutDeciderCredit({ banque, credit: { status: 2 }, etat: 3, motif: 'DSCR insuffisant' }).autorise).toBe(true)
    })
})

describe('filtrage et tri de l’espace banque', () => {
    it('filtre par coopérative, membre, statut, type, devise et recherche', () => {
        expect(filtrerTrierCreditsBanque(credits, { id_cooperative: '1' }).map((c) => c.id)).toEqual([1, 2])
        expect(filtrerTrierCreditsBanque(credits, { id_membre: 12 }).map((c) => c.id)).toEqual([4])
        expect(filtrerTrierCreditsBanque(credits, { status: '0' }).map((c) => c.id)).toEqual([1])
        expect(filtrerTrierCreditsBanque(credits, { type_credit: 'cooperative' }).map((c) => c.id)).toEqual([3])
        expect(filtrerTrierCreditsBanque(credits, { devise: 'USD' }).map((c) => c.id)).toEqual([2])
        expect(filtrerTrierCreditsBanque(credits, { q: 'andre' }).map((c) => c.id)).toEqual([4])
    })
    it('trie par date décroissante par défaut, et par montant, coopérative ou DSCR', () => {
        expect(filtrerTrierCreditsBanque(credits).map((c) => c.id)).toEqual([4, 1, 3, 2])
        expect(filtrerTrierCreditsBanque(credits, { tri: 'montant', ordre: 'asc' }).map((c) => c.id)).toEqual([2, 3, 1, 4])
        expect(filtrerTrierCreditsBanque(credits, { tri: 'cooperative', ordre: 'asc' }).map((c) => c.id)).toEqual([4, 3, 2, 1])
        expect(filtrerTrierCreditsBanque(credits, { tri: 'dscr' }).map((c) => c.id)[0]).toBe(4)
    })
    it('propose les coopératives et les membres présents dans les dossiers', () => {
        const o = optionsFiltresBanque(credits)
        expect(o.cooperatives).toEqual([{ id: 2, nom: 'Agri Ituri', nb: 2 }, { id: 1, nom: 'Kivu Café', nb: 2 }])
        expect(o.membres.map((m) => m.id)).toEqual([12, 10, 11])
    })
})

describe('synthèse du tableau de bord bancaire', () => {
    const s = syntheseBanque(credits, { maintenant: new Date('2026-12-15T10:00:00') })
    it('compte et totalise par statut et par devise', () => {
        expect(s.total).toBe(4)
        expect(s.a_traiter).toBe(2)
        expect(s.par_statut_compte).toEqual({ en_attente: 1, validees: 1, en_examen: 1, rejetees: 1 })
        expect(s.montants_valides).toEqual({ CDF: 0, USD: 300 })
        expect(s.montants_a_traiter).toEqual({ CDF: 1400000, USD: 0 })
        expect(s.taux_acceptation_pct).toBe(50)
        expect(s.nouveaux_ce_mois).toBe(3)
    })
    it('calcule le DSCR moyen, les dossiers à risque et les retards', () => {
        expect(s.dscr).toEqual({ moyen: 1.35, dossiers_avec_dscr: 2, a_risque_a_traiter: 1 })
        expect(s.remboursement).toMatchObject({ en_cours: 1, en_retard: 1 })
        expect(s.par_cooperative[0]).toMatchObject({ id: 1, a_traiter: 1, validees: 1, USD: 300 })
    })
})

describe('décodage des QR de carte', () => {
    it('reconnaît une carte membre POS (base64)', () => {
        const qr = Buffer.from('1798761600.34.1').toString('base64')
        expect(decoderCodeCarte(qr)).toEqual({ type: 'membre_id', expiration: 1798761600, id_membre: 34, id_cooperative: 1 })
    })
    it('reconnaît une coopérative par identifiant et laisse passer les codes bruts', () => {
        expect(decoderCodeCarte('coop:12')).toEqual({ type: 'cooperative_id', id_cooperative: 12 })
        expect(decoderCodeCarte('RG-2024-PLAT-001')).toEqual({ type: 'brut', code: 'RG-2024-PLAT-001' })
        expect(decoderCodeCarte(' 702937607212 ')).toEqual({ type: 'brut', code: '702937607212' })
        expect(decoderCodeCarte('ABCDEFGHIJ')).toEqual({ type: 'brut', code: 'ABCDEFGHIJ' })
    })
})

describe('connexion à l’espace banque', () => {
    const compte = { isvalidated: 1 }
    test('identifiant inconnu ou PIN faux : même message, sans révéler le compte', () => {
        const a = decisionConnexionBanque({ compte: null, motDePasseValide: false, banque: null })
        const b = decisionConnexionBanque({ compte, motDePasseValide: false, banque: { statut: 'active' } })
        expect(a).toEqual({ autorise: false, code: 403, message: 'Identifiant ou code PIN incorrect.' })
        expect(b).toEqual(a)
    })
    test('compte non validé ou sans banque refusé', () => {
        expect(decisionConnexionBanque({ compte: { isvalidated: 0 }, motDePasseValide: true, banque: { statut: 'active' } }).code).toBe(406)
        expect(decisionConnexionBanque({ compte, motDePasseValide: true, banque: null }).message).toMatch(/aucune banque/)
    })
    test('banque en attente, suspendue ou rejetée refusée avec le motif', () => {
        expect(decisionConnexionBanque({ compte, motDePasseValide: true, banque: { statut: 'en_attente' } }).message).toMatch(/en cours d'examen/)
        expect(decisionConnexionBanque({ compte, motDePasseValide: true, banque: { statut: 'inactive' } }).message).toMatch(/suspendu/)
        expect(decisionConnexionBanque({ compte, motDePasseValide: true, banque: { statut: 'rejetee' } }).autorise).toBe(false)
    })
    test('banque active acceptée', () => {
        expect(decisionConnexionBanque({ compte, motDePasseValide: true, banque: { statut: 'active' } })).toEqual({ autorise: true })
    })
})

describe('saisie de connexion banque', () => {
    test('numéro avec espaces, points ou tirets et PIN avec espaces', () => {
        expect(normaliserConnexionBanque({ identifiant: ' 0997 000 111 ', pin: '649 487 ' })).toEqual({ identifiant: '0997000111', estEmail: false, pin: '649487' })
        expect(normaliserConnexionBanque({ identifiant: '+243 (997) 000-111', pin: '1' }).identifiant).toBe('+243997000111')
    })
    test('e-mail en minuscules, sans toucher aux points', () => {
        expect(normaliserConnexionBanque({ identifiant: ' Credit.Agri@Banque.CD ', pin: '1' })).toEqual({ identifiant: 'credit.agri@banque.cd', estEmail: true, pin: '1' })
    })
    test('champs absents', () => {
        expect(normaliserConnexionBanque({})).toEqual({ identifiant: '', estEmail: false, pin: '' })
    })
})
