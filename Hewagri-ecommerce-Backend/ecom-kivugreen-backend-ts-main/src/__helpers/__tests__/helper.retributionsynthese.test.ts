import { syntheseCaisseCooperative } from '../helper.retributionmembre'

describe('syntheseCaisseCooperative', () => {
    const membres = [{ id: 1, nom: 'A' }, { id: 2, nom: 'B' }, { id: 3, nom: 'C' }, { id: 4, nom: 'D' }]
    const r = syntheseCaisseCooperative({
        membres,
        livraisons: [
            { TblEcomUserId: 1, montant_net_producteur: 10000, currency: 'CDF' },
            { TblEcomUserId: 1, montant_net_producteur: 5, currency: 'USD' },
            { TblEcomUserId: 2, montant_net_producteur: 3000, currency: 'CDF' },
            { TblEcomUserId: 3, montant_net_producteur: null, currency: 'CDF', qte: 10, prix_unitaire: 800 },
        ],
        retributions: [
            { id_membre: 1, montant: 4000, currency: 'CDF', statut: 'reussi', createdAt: new Date().toISOString() },
            { id_membre: 2, montant: 3000, currency: 'CDF', statut: 'reussi' },
            { id_membre: 1, montant: 999, currency: 'CDF', statut: 'en_attente' },
        ],
    })

    it('calcule le solde par membre et par devise, trié du plus dû au moins dû', () => {
        expect(r.membres.map((m) => [m.id, m.statut])).toEqual([[1, 'a_payer'], [3, 'a_regulariser'], [2, 'a_jour'], [4, 'sans_livraison']])
        expect(r.membres[0].recapitulatif.CDF.solde_restant).toBe(6000)
        expect(r.membres[0].recapitulatif.USD.solde_restant).toBe(5)
        expect(r.membres[0].paiements_en_attente).toBe(1)
    })
    it('totalise par devise et signale les livraisons sans montant net', () => {
        expect(r.totaux.CDF).toEqual({ total_du: 13000, total_deja_paye: 7000, solde_restant: 6000 })
        expect(r.membres_a_payer).toBe(1)
        expect(r.livraisons_sans_net).toBe(1)
        expect(r.membres[1].brut_non_compte).toEqual({ CDF: 8000 })
        expect(r.paye_ce_mois).toEqual({ CDF: 4000 })
        expect(r.paiements_en_attente).toBe(1)
    })
})
