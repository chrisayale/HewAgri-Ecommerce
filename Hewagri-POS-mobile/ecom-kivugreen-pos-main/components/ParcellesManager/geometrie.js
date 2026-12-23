/**
 * Géométrie des parcelles côté POS : calculs EN DIRECT pendant que l'agent
 * fait le tour de la parcelle. Mêmes formules que le serveur
 * (backend src/__helpers/helper.parcellesgeo.ts), qui recalcule de toute façon
 * la surface à l'enregistrement : celle-ci ne sert qu'à l'affichage.
 *
 * Un sommet = [latitude, longitude] (degrés décimaux, WGS84).
 */

export const RAYON_TERRE_M = 6378137
/** Précision GPS au-delà de laquelle un point n'est pas enregistré automatiquement. */
export const PRECISION_MAX_AUTO_M = 20
/** Précision moyenne au-delà de laquelle la mesure est signalée comme peu fiable. */
export const PRECISION_FIABLE_M = 15
/** Distance minimale entre deux points enregistrés en marchant. */
export const PAS_MIN_M = 3

const rad = (d) => (d * Math.PI) / 180

export function distanceM(a, b) {
  const dLat = rad(b[0] - a[0])
  const dLng = rad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2
  return 2 * RAYON_TERRE_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Aire sphérique d'un anneau (formule de turf.area), en m². */
export function surfaceM2(sommets) {
  const n = sommets.length
  if (n < 3) return 0
  let total = 0
  for (let i = 0; i < n; i++) {
    const [lat1, lng1] = sommets[i]
    const [lat2, lng2] = sommets[(i + 1) % n]
    total += rad(lng2 - lng1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)))
  }
  return Math.abs((total * RAYON_TERRE_M * RAYON_TERRE_M) / 2)
}

/** Périmètre du contour fermé (ferme = true) ou de la ligne parcourue, en m. */
export function longueurM(sommets, ferme = true) {
  let p = 0
  for (let i = 0; i + 1 < sommets.length; i++) p += distanceM(sommets[i], sommets[i + 1])
  if (ferme && sommets.length > 2) p += distanceM(sommets[sommets.length - 1], sommets[0])
  return p
}

const orient = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
const croise = (p1, p2, q1, q2) => orient(p1, p2, q1) * orient(p1, p2, q2) < 0 && orient(q1, q2, p1) * orient(q1, q2, p2) < 0

/** Vrai si deux côtés non voisins se croisent (tracé « en 8 »). */
export function seCroise(sommets) {
  const n = sommets.length
  if (n < 4) return false
  const pts = sommets.map(([lat, lng]) => [lng, lat])
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (croise(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true
    }
  }
  return false
}

/**
 * Projection locale en mètres puis mise à l'échelle dans un cadre
 * largeur × hauteur (pour le dessin SVG). Nord en haut.
 */
export function projeter(sommets, largeur, hauteur, marge = 12, extra = []) {
  const tous = [...sommets, ...extra]
  if (!tous.length) return { pts: [], extra: [], echelle: 1 }
  const lat0 = tous.reduce((s, p) => s + p[0], 0) / tous.length
  const k = Math.cos(rad(lat0)) * 111319.49
  const m = (p) => [p[1] * k, p[0] * 111319.49]
  const xy = tous.map(m)
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1])
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const w = Math.max(maxX - minX, 10), h = Math.max(maxY - minY, 10)
  const echelle = Math.min((largeur - 2 * marge) / w, (hauteur - 2 * marge) / h)
  const ox = (largeur - w * echelle) / 2, oy = (hauteur - h * echelle) / 2
  const vers = ([x, y]) => [ox + (x - minX) * echelle, hauteur - (oy + (y - minY) * echelle)]
  return { pts: xy.slice(0, sommets.length).map(vers), extra: xy.slice(sommets.length).map(vers), echelle }
}

export const formatHa = (ha) => {
  if (!ha) return '0 ha'
  if (ha < 0.1) return `${Math.round(ha * 10000).toLocaleString('fr-FR')} m²`
  return `${ha.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: ha < 10 ? 3 : 2 })} ha`
}
export const formatM = (m) => (m >= 1000 ? `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km` : `${Math.round(m)} m`)

/** Résumé d'un relevé (points [lat, lng, précision]). */
export function resumerReleve(points) {
  const sommets = points.map((p) => [p[0], p[1]])
  const precisions = points.map((p) => p[2]).filter((x) => Number.isFinite(x) && x > 0)
  const precision = precisions.length ? precisions.reduce((s, x) => s + x, 0) / precisions.length : null
  return {
    surface_ha: surfaceM2(sommets) / 10000,
    perimetre_m: longueurM(sommets, true),
    nb_points: sommets.length,
    precision_moy: precision,
    fiable: precision === null || precision <= PRECISION_FIABLE_M,
    croise: seCroise(sommets),
  }
}
