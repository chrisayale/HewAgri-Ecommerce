import { regrouperLotsParProduit } from '../helper.stockparproduit';

describe('helper.stockparproduit - regrouperLotsParProduit', () => {
    const lots = [
        { id: 1, qte: 100, date_entree: '2025-01-10', date_expiration: '2025-06-01', campagne: 'A', annee: 2025 },
        { id: 2, qte: 50, date_entree: '2025-03-01', date_expiration: '2025-04-01', campagne: 'B', annee: 2025 },
        { id: 3, qte: 0, date_entree: '2025-02-01', date_expiration: '2025-05-01', campagne: 'A', annee: 2025 }, // épuisé, exclu
    ];

    it('additionne la quantité totale disponible en excluant les lots épuisés', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FIFO', equival_kgs: 1 });
        expect(r.qte_totale_disponible).toBe(150);
        expect(r.lots.length).toBe(2);
    });

    it('convertit en équivalence kg via le facteur unité', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FIFO', equival_kgs: 0.5 });
        expect(r.qte_totale_disponible_kg).toBe(75);
    });

    it('FIFO : le lot prioritaire est le plus ANCIEN (date_entree)', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FIFO', equival_kgs: 1 });
        expect(r.lot_prioritaire?.id).toBe(1); // 2025-01-10, le plus ancien
    });

    it('FEFO : le lot prioritaire est celui qui EXPIRE le plus tôt', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots, methode: 'FEFO', equival_kgs: 1 });
        expect(r.lot_prioritaire?.id).toBe(2); // expire 2025-04-01, le plus proche
    });

    it('lot_prioritaire=null si aucun lot disponible', () => {
        const r = regrouperLotsParProduit({ id_produit: 7, lots: [lots[2]], methode: 'FIFO', equival_kgs: 1 });
        expect(r.lot_prioritaire).toBeNull();
        expect(r.qte_totale_disponible).toBe(0);
    });
});
