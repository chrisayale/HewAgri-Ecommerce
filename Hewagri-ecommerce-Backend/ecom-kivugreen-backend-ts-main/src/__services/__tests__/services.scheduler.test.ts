/** Vérification différée : un paiement en attente reste en attente. */
jest.mock('../../__models/model.payements', () => ({ Paiements: { findAll: jest.fn() } }))
jest.mock('../service.annonces', () => ({ trouverPaiementAnnonce: jest.fn(), verifierPaiementAnnonce: jest.fn(), notifierPublication: jest.fn() }))
jest.mock('../service.intrants', () => ({ trouverPaiementIntrant: jest.fn(), verifierPaiementIntrant: jest.fn(), notifierPaiementIntrant: jest.fn() }))
jest.mock('../service.paiementcommande', () => ({ confirmerPaiementCommande: jest.fn() }))

import { Paiements } from '../../__models/model.payements'
import { notifierPublication, trouverPaiementAnnonce, verifierPaiementAnnonce } from '../service.annonces'
import { notifierPaiementIntrant, trouverPaiementIntrant, verifierPaiementIntrant } from '../service.intrants'
import { confirmerPaiementCommande } from '../service.paiementcommande'
import { Scheduler, verifierPaiementsEnAttente } from '../services.scheduler'

const liste = Paiements.findAll as jest.Mock, confirmer = confirmerPaiementCommande as jest.Mock
const trouver = trouverPaiementAnnonce as jest.Mock, verifier = verifierPaiementAnnonce as jest.Mock
const paiement = (realref: string, ageMin = 2) => ({ toJSON: () => ({ realref, createdAt: new Date(Date.now() - ageMin * 60000) }), update: jest.fn() })

beforeEach(() => { jest.resetAllMocks(); trouver.mockResolvedValue(null); (trouverPaiementIntrant as jest.Mock).mockResolvedValue(null) })

it("en attente chez FlexPay : rien n'est modifié, il reste à suivre", async () => {
    const p = paiement('T1'); liste.mockResolvedValue([p]); confirmer.mockResolvedValue('non_confirme')
    expect(await verifierPaiementsEnAttente()).toBe(true)
    expect(p.update).not.toHaveBeenCalled()
})
it.each(['traite', 'echoue', 'deja_traite'])('%s : plus rien à suivre', async (r) => {
    liste.mockResolvedValue([paiement('T1')]); confirmer.mockResolvedValue(r)
    expect(await verifierPaiementsEnAttente()).toBe(false)
})
it("une erreur réseau n'arrête pas les paiements suivants", async () => {
    liste.mockResolvedValue([paiement('T1'), paiement('T2')]); confirmer.mockRejectedValueOnce(new Error('réseau')).mockResolvedValueOnce('traite')
    expect(await verifierPaiementsEnAttente()).toBe(true)
    expect(confirmer).toHaveBeenCalledTimes(2)
})
it("plus d'une heure : pas de nouvelle relance", async () => {
    liste.mockResolvedValue([paiement('T1', 90)]); confirmer.mockResolvedValue('non_confirme')
    expect(await verifierPaiementsEnAttente()).toBe(false)
})
it("paiement d'une annonce : publié par le service des annonces, pas comme une commande", async () => {
    liste.mockResolvedValue([paiement('AN1')]); trouver.mockResolvedValue({ reference: 'AN1' }); verifier.mockResolvedValue({ etat: 'paye', nouveau: true })
    expect(await verifierPaiementsEnAttente()).toBe(false)
    expect(notifierPublication).toHaveBeenCalledWith('AN1'); expect(confirmer).not.toHaveBeenCalled()
})
it("commande de semences : suivie par son service, pas comme une commande de récoltes", async () => {
    liste.mockResolvedValue([paiement('SP1')]); (trouverPaiementIntrant as jest.Mock).mockResolvedValue({ reference: 'SP1' });
    (verifierPaiementIntrant as jest.Mock).mockResolvedValueOnce({ etat: 'en_attente', nouveau: false }).mockResolvedValueOnce({ etat: 'paye', nouveau: true })
    expect(await verifierPaiementsEnAttente()).toBe(true); expect(notifierPaiementIntrant).not.toHaveBeenCalled()
    expect(await verifierPaiementsEnAttente()).toBe(false); expect(notifierPaiementIntrant).toHaveBeenCalledWith('SP1')
    expect(confirmer).not.toHaveBeenCalled()
})
it('relances toutes les 3 minutes tant que le paiement attend, une seule minuterie pour plusieurs commandes', async () => {
    jest.useFakeTimers()
    liste.mockResolvedValue([paiement('T1')]); confirmer.mockResolvedValueOnce('non_confirme').mockResolvedValue('traite')
    Scheduler.checkPayement({ munites: 1, secondes: 45 }); Scheduler.checkPayement({ munites: 1, secondes: 45 })
    await jest.advanceTimersByTimeAsync(104_000); expect(liste).toHaveBeenCalledTimes(0)
    await jest.advanceTimersByTimeAsync(2_000); expect(liste).toHaveBeenCalledTimes(1)
    await jest.advanceTimersByTimeAsync(180_000); expect(liste).toHaveBeenCalledTimes(2)
    await jest.advanceTimersByTimeAsync(3_600_000); expect(liste).toHaveBeenCalledTimes(2)
    jest.useRealTimers()
})
