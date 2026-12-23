import { codeParcelle, lirePolygoneStocke, mesurerParcelle, nettoyer, perimetreM, seCroise, surfaceM2, Sommet } from '../helper.parcellesgeo';

/** Carré de `cote` mètres dont le coin sud-ouest est (lat, lng). */
const carre = (lat: number, lng: number, cote: number): Sommet[] => {
    const dLat = cote / 111319.49;
    const dLng = cote / (111319.49 * Math.cos((lat * Math.PI) / 180));
    return [[lat, lng], [lat, lng + dLng], [lat + dLat, lng + dLng], [lat + dLat, lng]];
};
const GOMA: [number, number] = [-1.6792, 29.2228];

describe('helper.parcellesgeo', () => {
    it("un carré de 100 m de côté mesure 1 ha et 400 m de tour (à 0,5 % près)", () => {
        const c = carre(...GOMA, 100);
        expect(surfaceM2(c) / 10000).toBeCloseTo(1, 2);
        expect(Math.abs(perimetreM(c) - 400)).toBeLessThan(2);
    });

    it('la surface ne dépend ni du sens du parcours ni du point de fermeture répété', () => {
        const c = carre(...GOMA, 250);
        const a = surfaceM2(c);
        expect(surfaceM2([...c].reverse())).toBeCloseTo(a, 3);
        // nettoyer arrondit à 7 décimales (1 cm) : écart de quelques m² sur 6 ha.
        expect(Math.abs(surfaceM2(nettoyer([...c, c[0]])) - a) / a).toBeLessThan(0.0001);
        expect(a / 10000).toBeCloseTo(6.25, 1);
    });

    it('mesurerParcelle : surface, périmètre, centre, nombre de points et précision', () => {
        const c = carre(...GOMA, 100).map(([lat, lng], i) => ({ lat, lng, acc: [4, 6, 5, 5][i] }));
        const { mesure, erreur } = mesurerParcelle(c);
        expect(erreur).toBeUndefined();
        expect(mesure!.superficie_ha).toBeCloseTo(1, 2);
        expect(mesure!.gps_nb_points).toBe(4);
        expect(mesure!.gps_precision_moy).toBe(5);
        expect(mesure!.fiable).toBe(true);
        expect(mesure!.gps_latitude).toBeCloseTo(GOMA[0] + 50 / 111319.49, 5);
        expect(mesure!.gps_longitude).toBeGreaterThan(GOMA[1]);
    });

    it('accepte le JSON stocké et signale une précision médiocre', () => {
        const c = carre(...GOMA, 60).map(([lat, lng]) => [lat, lng, 25]);
        const { mesure } = mesurerParcelle(JSON.stringify(c));
        expect(mesure!.fiable).toBe(false);
        expect(lirePolygoneStocke(JSON.stringify(mesure!.gps_polygone))).toHaveLength(4);
        expect(lirePolygoneStocke(null)).toBeNull();
    });

    it('refuse un tracé qui se croise, incomplet, trop petit ou illisible', () => {
        const [a, b, c, d] = carre(...GOMA, 100);
        expect(seCroise([a, c, b, d])).toBe(true);
        expect(mesurerParcelle([a, c, b, d]).erreur).toMatch(/se croise/);
        expect(mesurerParcelle([a, b]).erreur).toMatch(/au moins 3/);
        expect(mesurerParcelle(carre(...GOMA, 2)).erreur).toMatch(/trop petite/);
        expect(mesurerParcelle([a, b, { lat: 'x', lng: 2 }]).erreur).toMatch(/illisible/);
        expect(mesurerParcelle('pas du json').erreur).toMatch(/au moins 3/);
    });

    it('code parcelle unique : préfixé par le membre, idempotent', () => {
        expect(codeParcelle(42, 'PAR-001', 0)).toBe('M42-PAR-001');
        expect(codeParcelle(42, 'M42-PAR-001', 0)).toBe('M42-PAR-001');
        expect(codeParcelle(7, '', 2)).toBe('M7-PAR-003');
        expect(codeParcelle(7, ' par 9/x ', 0)).toBe('M7-PAR9X');
    });
});
