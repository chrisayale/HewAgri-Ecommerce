import { validationResult } from 'express-validator';

jest.mock('../../__services/serives.all', () => ({
    Services: {
        rawRolesAsTableOfIds: jest.fn().mockResolvedValue([1, 2, 3, 4, 5]),
        rawProvincesAsTableOfIds: jest.fn().mockResolvedValue([1]),
        rawTerritoiresAsTableOfIds: jest.fn().mockResolvedValue([]),
    },
}));

import { userModelValidator } from '../middleware.datavalidator';

async function erreurs(body: any): Promise<string[]> {
    const req: any = { body };
    for (const chain of userModelValidator as any[]) await chain.run(req);
    return [...new Set(validationResult(req).array().map((e: any) => e.path))];
}

const membreBase = { nom: 'Kasi', postnom: 'Mwamba', genre: 'M', date_naiss: '01/02/1990', idroles: [4, 5], id_cooperative: 1 };

describe('userModelValidator - enrôlement de membre (POST /users/user/register)', () => {
    it("accepte un membre SANS mot de passe (le PIN est généré par le backend)", async () => {
        expect(await erreurs({ ...membreBase, phone: '0810000201' })).toEqual([]);
    });

    it("accepte un agriculteur sans téléphone (a_telephone=false, proche contrôlé par register)", async () => {
        expect(await erreurs({ ...membreBase, a_telephone: 'false', nom_proche: 'Papa', telephone_proche: '0899000001', lien_proche: 'Père' })).toEqual([]);
    });

    it('exige toujours le téléphone quand l\'agriculteur en a un', async () => {
        expect(await erreurs({ ...membreBase })).toContain('phone');
        expect(await erreurs({ ...membreBase, a_telephone: 'true', phone: 'abc' })).toContain('phone');
    });

    it('exige toujours un mot de passe hors enrôlement (compte staff, sans id_cooperative)', async () => {
        const { id_cooperative, ...staff } = membreBase;
        expect(await erreurs({ ...staff, phone: '0810000202' })).toContain('password');
    });
});
