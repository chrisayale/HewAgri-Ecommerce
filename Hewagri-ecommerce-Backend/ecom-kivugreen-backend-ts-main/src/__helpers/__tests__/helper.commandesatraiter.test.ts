import { assemblerCommandesATraiter, etatTransaction, phaseCommande } from '../helper.commandesatraiter';

const L = (id: number, transaction: string, state: number, prix_total: number, extra: any = {}) =>
  ({ id, transaction, state, prix_total, currency: 'CDF', id_cooperative: 1, createdAt: '2026-11-23T10:00:00Z', ...extra });

describe('helper.commandesatraiter', () => {
  it("inclut une commande en livraison SANS expédition (cas compté à l'accueil mais invisible avant)", () => {
    const { rows, synthese } = assemblerCommandesATraiter({ preparations: [], lignes: [L(41, 'T41', 2, 8060)] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: null, transaction: 'T41', phase: 'livraison', a_traiter: true, montant_total: 8060, nb_produits: 1 });
    expect(synthese.a_traiter).toBe(1);
  });

  it("n'ajoute pas les commandes livrées sans expédition", () => {
    const { rows } = assemblerCommandesATraiter({ preparations: [], lignes: [L(1, 'T1', 4, 100)] });
    expect(rows).toHaveLength(0);
  });

  it("rattache les lignes à l'expédition et dérive la phase de l'étape", () => {
    const { rows } = assemblerCommandesATraiter({
      preparations: [{ id: 9, transaction: 'T2', etape: 'acceptee', id_cooperative: 1 }],
      lignes: [L(2, 'T2', 3, 500), L(3, 'T2', 3, 300), L(4, 'T2', 1, 999)],
    });
    expect(rows[0]).toMatchObject({ id: 9, phase: 'preparation', montant_total: 800, nb_produits: 2, etat_commande: 3 });
    expect(rows[0].lignes).toHaveLength(3);
  });

  it('trie les commandes à traiter avant les terminées, la plus urgente en premier', () => {
    const { rows } = assemblerCommandesATraiter({
      preparations: [
        { id: 1, transaction: 'A', etape: 'en_route' },
        { id: 2, transaction: 'B', etape: 'nouvelle' },
        { id: 3, transaction: 'C', etape: 'refusee' },
      ],
      lignes: [L(1, 'A', 3, 1), L(2, 'B', 3, 1), L(3, 'C', 3, 1)],
    });
    expect(rows.map((r) => r.phase)).toEqual(['nouvelle', 'transfert', 'refusee']);
  });

  it('état et phase de transaction', () => {
    expect(etatTransaction([1, 1])).toBe(1);
    expect(etatTransaction([4, 1])).toBe(4);
    expect(etatTransaction([4, 2])).toBe(2);
    expect(phaseCommande(null, 3)).toBe('a_livrer');
    expect(phaseCommande('nouvelle', 0)).toBe('nouvelle');
    expect(phaseCommande(null, 0)).toBe('non_payee');
  });
});
