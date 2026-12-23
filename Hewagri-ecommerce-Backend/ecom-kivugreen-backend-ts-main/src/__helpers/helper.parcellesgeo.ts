/**
 * Géométrie des parcelles : contour GPS relevé en marchant le long des limites
 * (POS mobile, ParcellesManager/TracePolygone), surface et périmètre calculés
 * ici, côté serveur - la surface envoyée par le téléphone n'est jamais crue.
 *
 * Contour : liste de sommets [latitude, longitude] en degrés décimaux (WGS84),
 * dans l'ordre du parcours, sans répéter le premier point à la fin.
 *
 * Surface : aire sphérique d'un anneau (Chamberlain & Duquette, NASA JPL 2007),
 * la même formule que turf.area, rayon 6 378 137 m. Écart avec une mesure
 * géodésique exacte : bien en deçà de la précision d'un GPS de téléphone
 * (3 à 10 m) pour une parcelle agricole.
 */

export type Sommet = [number, number];

export const RAYON_TERRE_M = 6378137;
export const MIN_SOMMETS = 3;
export const MAX_SOMMETS = 3000;
/** En deçà, il s'agit d'une erreur de relevé (10 m²). */
export const SURFACE_MIN_HA = 0.001;
/** Au-delà, ce n'est plus une parcelle (50 km²). */
export const SURFACE_MAX_HA = 5000;
/** Précision GPS moyenne au-delà de laquelle la mesure est signalée comme peu fiable. */
export const PRECISION_FIABLE_M = 15;

const rad = (d: number) => (d * Math.PI) / 180;
const arrondi = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

/** Accepte [[lat, lng]], [{lat, lng}] ou [{latitude, longitude}], ou leur JSON. */
export function lireSommets(entree: unknown): { sommets: Sommet[]; precisions: number[] } {
    let brut: any = entree;
    if (typeof brut === 'string') {
        try { brut = JSON.parse(brut); } catch { return { sommets: [], precisions: [] }; }
    }
    if (!Array.isArray(brut)) return { sommets: [], precisions: [] };
    const sommets: Sommet[] = [];
    const precisions: number[] = [];
    for (const p of brut) {
        const lat = Number(Array.isArray(p) ? p[0] : p?.lat ?? p?.latitude);
        const lng = Number(Array.isArray(p) ? p[1] : p?.lng ?? p?.lon ?? p?.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        sommets.push([lat, lng]);
        const acc = Number(Array.isArray(p) ? p[2] : p?.acc ?? p?.accuracy);
        if (Number.isFinite(acc) && acc > 0) precisions.push(acc);
    }
    return { sommets, precisions };
}

/** Retire les doublons consécutifs et le point de fermeture. */
export function nettoyer(sommets: Sommet[]): Sommet[] {
    const r: Sommet[] = [];
    for (const [lat, lng] of sommets) {
        const p: Sommet = [arrondi(lat, 7), arrondi(lng, 7)];
        const prec = r[r.length - 1];
        if (!prec || prec[0] !== p[0] || prec[1] !== p[1]) r.push(p);
    }
    while (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
    return r;
}

/** Aire en m² (valeur absolue, quel que soit le sens du parcours). */
export function surfaceM2(sommets: Sommet[]): number {
    const n = sommets.length;
    if (n < 3) return 0;
    let total = 0;
    for (let i = 0; i < n; i++) {
        const [lat1, lng1] = sommets[i];
        const [lat2, lng2] = sommets[(i + 1) % n];
        total += rad(lng2 - lng1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)));
    }
    return Math.abs((total * RAYON_TERRE_M * RAYON_TERRE_M) / 2);
}

/** Distance entre deux points (haversine), en mètres. */
export function distanceM(a: Sommet, b: Sommet): number {
    const dLat = rad(b[0] - a[0]);
    const dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * RAYON_TERRE_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Périmètre du contour fermé, en mètres. */
export function perimetreM(sommets: Sommet[]): number {
    if (sommets.length < 2) return 0;
    let p = 0;
    for (let i = 0; i < sommets.length; i++) p += distanceM(sommets[i], sommets[(i + 1) % sommets.length]);
    return p;
}

/** Centre de gravité de la surface (projection locale), à défaut moyenne des sommets. */
export function centroide(sommets: Sommet[]): Sommet | null {
    if (!sommets.length) return null;
    const lat0 = sommets.reduce((s, p) => s + p[0], 0) / sommets.length;
    const lng0 = sommets.reduce((s, p) => s + p[1], 0) / sommets.length;
    const k = Math.cos(rad(lat0));
    const xy = sommets.map(([lat, lng]) => [(lng - lng0) * k, lat - lat0]);
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < xy.length; i++) {
        const [x1, y1] = xy[i];
        const [x2, y2] = xy[(i + 1) % xy.length];
        const c = x1 * y2 - x2 * y1;
        a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c;
    }
    if (Math.abs(a) < 1e-15) return [arrondi(lat0, 7), arrondi(lng0, 7)];
    return [arrondi(lat0 + cy / (3 * a), 7), arrondi(lng0 + cx / (3 * a) / k, 7)];
}

const orient = (a: number[], b: number[], c: number[]) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const segmentsSeCroisent = (p1: number[], p2: number[], q1: number[], q2: number[]) =>
    orient(p1, p2, q1) * orient(p1, p2, q2) < 0 && orient(q1, q2, p1) * orient(q1, q2, p2) < 0;

/** Vrai si deux côtés non voisins se croisent (contour « en 8 »). */
export function seCroise(sommets: Sommet[]): boolean {
    const n = sommets.length;
    if (n < 4) return false;
    const pts = sommets.map(([lat, lng]) => [lng, lat]);
    for (let i = 0; i < n; i++) {
        const a1 = pts[i], a2 = pts[(i + 1) % n];
        for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1) continue; // côtés voisins par la fermeture
            if (segmentsSeCroisent(a1, a2, pts[j], pts[(j + 1) % n])) return true;
        }
    }
    return false;
}

export interface MesureParcelle {
    gps_polygone: Sommet[];
    superficie_ha: number;
    perimetre_m: number;
    gps_latitude: number;
    gps_longitude: number;
    gps_nb_points: number;
    gps_precision_moy: number | null;
    fiable: boolean;
}

/**
 * Valide un contour et calcule la mesure. Renvoie un message d'erreur lisible
 * (pour l'agent sur le terrain) quand le contour n'est pas exploitable.
 */
export function mesurerParcelle(entree: unknown): { mesure?: MesureParcelle; erreur?: string } {
    const { sommets: bruts, precisions } = lireSommets(entree);
    const sommets = nettoyer(bruts);
    if (bruts.length && bruts.length !== (Array.isArray(entree) ? entree.length : bruts.length)) {
        return { erreur: 'Contour illisible : certains points n\'ont pas de coordonnées valides.' };
    }
    if (sommets.length < MIN_SOMMETS) return { erreur: `Contour incomplet : il faut au moins ${MIN_SOMMETS} points distincts.` };
    if (sommets.length > MAX_SOMMETS) return { erreur: `Contour trop détaillé : ${MAX_SOMMETS} points au plus.` };
    if (sommets.some(([lat, lng]) => lat < -90 || lat > 90 || lng < -180 || lng > 180)) return { erreur: 'Contour invalide : coordonnées hors limites.' };
    if (seCroise(sommets)) return { erreur: 'Contour invalide : le tracé se croise. Refaites le tour de la parcelle dans un seul sens.' };
    const ha = surfaceM2(sommets) / 10000;
    if (ha < SURFACE_MIN_HA) return { erreur: 'Surface trop petite (moins de 10 m²) : le tour de la parcelle n\'a pas été fait.' };
    if (ha > SURFACE_MAX_HA) return { erreur: `Surface trop grande (plus de ${SURFACE_MAX_HA} ha) : vérifiez le relevé.` };
    const c = centroide(sommets)!;
    const precision = precisions.length ? arrondi(precisions.reduce((s, x) => s + x, 0) / precisions.length, 2) : null;
    return {
        mesure: {
            gps_polygone: sommets,
            superficie_ha: arrondi(ha, 4),
            perimetre_m: arrondi(perimetreM(sommets), 2),
            gps_latitude: c[0],
            gps_longitude: c[1],
            gps_nb_points: sommets.length,
            gps_precision_moy: precision,
            fiable: precision === null || precision <= PRECISION_FIABLE_M,
        },
    };
}

/**
 * Code de parcelle unique dans toute la base : le POS numérote PAR-001,
 * PAR-002… pour chaque membre, on préfixe donc par l'identifiant du membre.
 */
export function codeParcelle(idUser: number, codeLocal: string | undefined, rang: number): string {
    const local = String(codeLocal || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20)
        || `PAR-${String(rang + 1).padStart(3, '0')}`;
    const prefixe = `M${idUser}-`;
    return local.startsWith(prefixe) ? local : `${prefixe}${local}`;
}

/** Contour stocké (TEXT JSON) → tableau, tolérant aux valeurs vides. */
export function lirePolygoneStocke(v: unknown): Sommet[] | null {
    if (!v) return null;
    const { sommets } = lireSommets(v);
    return sommets.length >= MIN_SOMMETS ? sommets : null;
}

const nombre = (v: unknown) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

/**
 * Champs géométriques d'une parcelle envoyée par le POS (inscription d'un
 * membre ou ajout) : contour → surface MESURÉE ; sans contour → surface
 * déclarée, signalée comme telle (mode_mesure = 'declaratif').
 */
export interface ChampsGeoParcelle {
    code_parcelle: string;
    superficie_ha: number;
    superficie_declaree_ha: number | null;
    mode_mesure: 'polygone' | 'declaratif';
    gps_polygone: string | null;
    perimetre_m: number | null;
    gps_nb_points: number | null;
    gps_precision_moy: number | null;
    gps_latitude: number | null;
    gps_longitude: number | null;
}

export function preparerParcelle(p: any, idUser: number, rang: number): { erreur?: string; champs?: ChampsGeoParcelle } {
    const code = codeParcelle(idUser, p?.code_parcelle, rang);
    const declaree = nombre(p?.superficie_declaree_ha) ?? null;
    const aContour = p?.gps_polygone && lireSommets(p.gps_polygone).sommets.length > 0;
    if (aContour) {
        const { mesure, erreur } = mesurerParcelle(p.gps_polygone);
        if (erreur) return { erreur: `Parcelle ${rang + 1} (${code}) : ${erreur}` };
        return {
            champs: {
                code_parcelle: code,
                superficie_ha: mesure!.superficie_ha,
                superficie_declaree_ha: declaree,
                mode_mesure: 'polygone',
                gps_polygone: JSON.stringify(mesure!.gps_polygone),
                perimetre_m: mesure!.perimetre_m,
                gps_nb_points: mesure!.gps_nb_points,
                gps_precision_moy: mesure!.gps_precision_moy,
                gps_latitude: mesure!.gps_latitude,
                gps_longitude: mesure!.gps_longitude,
            },
        };
    }
    const ha = nombre(p?.superficie_ha) ?? declaree;
    if (!ha || ha <= 0 || ha > SURFACE_MAX_HA) {
        return { erreur: `Parcelle ${rang + 1} (${code}) : mesurez la parcelle en faisant le tour de ses limites, ou indiquez sa surface.` };
    }
    const lat = nombre(p?.gps_latitude), lng = nombre(p?.gps_longitude);
    return {
        champs: {
            code_parcelle: code,
            superficie_ha: Math.round(ha * 10000) / 10000,
            superficie_declaree_ha: Math.round(ha * 10000) / 10000,
            mode_mesure: 'declaratif',
            gps_polygone: null, perimetre_m: null, gps_nb_points: null, gps_precision_moy: null,
            gps_latitude: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
            gps_longitude: lng !== null && lng >= -180 && lng <= 180 ? lng : null,
        },
    };
}
