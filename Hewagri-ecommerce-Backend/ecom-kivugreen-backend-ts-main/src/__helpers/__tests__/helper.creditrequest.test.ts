import { resoudreCooperativeCible, determinerTypeCredit, validerDemandeCredit, normaliserBanquesCibles, estVisiblePourBanque } from '../helper.creditrequest';

describe('helper.creditrequest', () => {
    describe('resoudreCooperativeCible', () => {
        it("force la coopérative de l'appelant pour un non-super_admin, ignore le body", () => {
            const d = resoudreCooperativeCible({ callerIdCooperative: 5, bodyIdCooperative: 999, isSuperAdmin: false });
            expect(d.autorise).toBe(true);
            expect(d.id_cooperative).toBe(5);
        });

        it('rejette un non-super_admin sans coopérative associée', () => {
            const d = resoudreCooperativeCible({ callerIdCooperative: undefined, isSuperAdmin: false });
            expect(d.autorise).toBe(false);
        });

        it('laisse un super_admin préciser explicitement la coopérative', () => {
            const d = resoudreCooperativeCible({ callerIdCooperative: 5, bodyIdCooperative: 7, isSuperAdmin: true });
            expect(d.id_cooperative).toBe(7);
        });
    });

    describe('determinerTypeCredit', () => {
        it('sans id_member -> cooperative', () => {
            expect(determinerTypeCredit({ id_member: null })).toEqual({ type_credit: 'cooperative', id_membre_final: null });
        });
        it('avec id_member -> member', () => {
            expect(determinerTypeCredit({ id_member: 42 })).toEqual({ type_credit: 'member', id_membre_final: 42 });
        });
        it("type_credit='cooperative' explicite force cooperative même si id_member fourni", () => {
            expect(determinerTypeCredit({ id_member: 42, type_credit: 'cooperative' })).toEqual({ type_credit: 'cooperative', id_membre_final: null });
        });
    });

    describe('validerDemandeCredit', () => {
        it('rejette un montant <= 0', () => {
            expect(validerDemandeCredit({ montant: 0, periode_remboursement: 6 }).valide).toBe(false);
        });
        it('rejette une période <= 0', () => {
            expect(validerDemandeCredit({ montant: 1000, periode_remboursement: 0 }).valide).toBe(false);
        });
        it('accepte des valeurs valides', () => {
            expect(validerDemandeCredit({ montant: 1000, periode_remboursement: 6 }).valide).toBe(true);
        });
    });

    describe('normaliserBanquesCibles', () => {
        it('absent/null -> null (toutes les banques)', () => {
            expect(normaliserBanquesCibles({}).banques_cibles).toBeNull();
            expect(normaliserBanquesCibles({ banques_cibles: null }).banques_cibles).toBeNull();
        });
        it('tableau vide -> null (toutes les banques)', () => {
            expect(normaliserBanquesCibles({ banques_cibles: [] }).banques_cibles).toBeNull();
        });
        it('tableau de ids -> normalisé (dédupliqué, entiers)', () => {
            const d = normaliserBanquesCibles({ banques_cibles: [3, '5', 3] });
            expect(d.valide).toBe(true);
            expect(d.banques_cibles).toEqual([3, 5]);
        });
        it("rejette une valeur qui n'est pas un tableau", () => {
            expect(normaliserBanquesCibles({ banques_cibles: 'toutes' }).valide).toBe(false);
        });
        it('rejette un id invalide (0, négatif, non numérique)', () => {
            expect(normaliserBanquesCibles({ banques_cibles: [3, -1] }).valide).toBe(false);
            expect(normaliserBanquesCibles({ banques_cibles: [3, 'x'] }).valide).toBe(false);
        });
    });

    describe('estVisiblePourBanque', () => {
        it('toujours visible si banques_cibles est null/vide (toutes les banques)', () => {
            expect(estVisiblePourBanque({ banques_cibles: null, id_bank: 7 })).toBe(true);
            expect(estVisiblePourBanque({ banques_cibles: [], id_bank: 7 })).toBe(true);
        });
        it("visible uniquement si l'id de la banque figure dans le ciblage", () => {
            expect(estVisiblePourBanque({ banques_cibles: [3, 7], id_bank: 7 })).toBe(true);
            expect(estVisiblePourBanque({ banques_cibles: [3, 9], id_bank: 7 })).toBe(false);
        });
    });
});
