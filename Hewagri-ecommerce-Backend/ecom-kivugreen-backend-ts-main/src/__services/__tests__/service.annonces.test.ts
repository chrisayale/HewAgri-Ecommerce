/** Publication après paiement : FlexPay fait foi, un paiement ne compte qu'une fois. */
jest.mock('../../__databases/connecte', () => ({ connect: { transaction: (f: any) => f({ LOCK: { UPDATE: 'UPDATE' } }) } }))
jest.mock('../../__models/model.annonces', () => ({
    Annonces: { findOne: jest.fn() }, Annonceurs: { findOne: jest.fn() }, PaiementsAnnonces: { findOne: jest.fn(), update: jest.fn() },
}))
jest.mock('../services.payements', () => ({ Payements: { checkBrut: jest.fn() } }))
jest.mock('../serives.all', () => ({ Services: { onSendSMS: jest.fn(() => Promise.resolve()) } }))

import { Annonces, PaiementsAnnonces } from '../../__models/model.annonces'
import { Payements } from '../services.payements'
import { verifierPaiementAnnonce } from '../service.annonces'

const A = Annonces as any, P = PaiementsAnnonces as any, check = Payements.checkBrut as jest.Mock
const modele = (v: any) => { const m: any = { v, toJSON: () => ({ ...m.v }), update: jest.fn(async (x: any) => { m.v = { ...m.v, ...x } }) }; return m }
const flexpay = (asstatut: any) => check.mockResolvedValue({ code: 200, data: { asstatut, paiement: { update: jest.fn(() => Promise.resolve()) } } })

beforeEach(() => jest.clearAllMocks())

describe('verifierPaiementAnnonce', () => {
    it('confirmé : publie une seule fois, même appelé deux fois', async () => {
        const p = modele({ reference: 'AN1', id_annonce: 3, mois: 1, statut: 'en_attente' }), a = modele({ id: 3, statut: 'brouillon', date_expiration: null })
        P.findOne.mockResolvedValue(p); A.findOne.mockResolvedValue(a); flexpay('0')
        expect(await verifierPaiementAnnonce({ reference: 'AN1', statut: 'en_attente' })).toEqual({ etat: 'paye', nouveau: true })
        expect(a.v.statut).toBe('publiee')
        const fin = a.v.date_expiration
        expect(await verifierPaiementAnnonce({ reference: 'AN1', statut: 'en_attente' })).toEqual({ etat: 'paye', nouveau: false })
        expect(a.v.date_expiration).toBe(fin)
        expect(a.update).toHaveBeenCalledTimes(1)
    })
    it.each(['2', undefined])('statut FlexPay %s : rien n’est publié', async (s) => {
        flexpay(s)
        expect((await verifierPaiementAnnonce({ reference: 'AN1', statut: 'en_attente' })).etat).toBe('en_attente')
        expect(P.findOne).not.toHaveBeenCalled()
    })
    it('refusé : le paiement est marqué échoué', async () => {
        flexpay('1')
        expect((await verifierPaiementAnnonce({ reference: 'AN1', statut: 'en_attente' })).etat).toBe('echoue')
        expect(P.update).toHaveBeenCalledWith({ statut: 'echoue' }, { where: { reference: 'AN1', statut: 'en_attente' } })
    })
    it('annonce suspendue : la période est comptée, l’annonce reste masquée', async () => {
        const p = modele({ reference: 'AN1', id_annonce: 3, mois: 2, statut: 'en_attente' }), a = modele({ id: 3, statut: 'suspendue', date_expiration: null })
        P.findOne.mockResolvedValue(p); A.findOne.mockResolvedValue(a); flexpay(0)
        await verifierPaiementAnnonce({ reference: 'AN1', statut: 'en_attente' })
        expect(a.v.statut).toBe('suspendue')
        expect(a.v.date_expiration).toBeInstanceOf(Date)
    })
})
