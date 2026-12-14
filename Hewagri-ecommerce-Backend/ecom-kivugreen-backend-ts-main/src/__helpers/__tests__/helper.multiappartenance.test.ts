import { determinerRattachementMembre } from '../helper.multiappartenance';

describe('helper.multiappartenance - determinerRattachementMembre', () => {
    it('rejette si le membre est déjà rattaché à cette coopérative', () => {
        const decision = determinerRattachementMembre({
            dejaMembreDeCetteCooperative: true,
            aUneCooperativePrincipale: true,
        });
        expect(decision.autorise).toBe(false);
        expect(decision.motif_rejet).toBeTruthy();
    });

    it('autorise un rattachement SECONDAIRE (est_principale=false) quand le membre a déjà une coopérative principale', () => {
        const decision = determinerRattachementMembre({
            dejaMembreDeCetteCooperative: false,
            aUneCooperativePrincipale: true,
        });
        expect(decision.autorise).toBe(true);
        expect(decision.est_principale).toBe(false);
    });

    it("rattrape en PRINCIPALE un membre qui n'en a encore aucune (cas historique anormal)", () => {
        const decision = determinerRattachementMembre({
            dejaMembreDeCetteCooperative: false,
            aUneCooperativePrincipale: false,
        });
        expect(decision.autorise).toBe(true);
        expect(decision.est_principale).toBe(true);
    });
});
