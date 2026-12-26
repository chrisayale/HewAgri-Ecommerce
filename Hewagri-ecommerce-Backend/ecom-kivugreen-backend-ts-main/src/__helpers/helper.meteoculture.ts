/**
 * Météo par culture : règles pures (aucun réseau, aucune base).
 * Saison en cours, conseils adaptés à la culture et choix des variétés.
 *
 * Source des conseils : « Rapport de validation des itinéraires techniques simplifiés
 * pour les cultures vivrières et maraîchères », Goma, mars 2021. Ses dates de semis
 * valent pour le Nord-Kivu : ailleurs, la page le dit et ne les applique pas.
 * Les doses de pesticides du rapport ne sont pas reprises (produit et homologation à
 * vérifier), ni deux quantités à confirmer : le fumier de la tomate (« 30-35 kg/ha »)
 * et l'urée du chou (« un flacon par plant »).
 */
import { airesDe, lireListe, valeurFiche } from './helper.intrants'
import { cleLieu, Conseil, Heure, Jour } from './helper.meteo'

export const SOURCE_CULTURES = "Conseils validés à Goma en mars 2021 par des agronomes de la province, dans le projet FARM de Mercy Corps, avec KivuGreen."
const PROVINCE_VALIDEE = 'nord-kivu'

/** Période de semis, « mois-jour ». Pour « mi-août », le rapport ne donne pas de bornes : 10 jours avant et après le 15. */
interface Fenetre { de: string, a: string, dit: string }
interface Guide { titre: string, points: string[] }
interface Fiche {
    mode: string
    temp: [number, number], temp_dit: string, tolerance: number
    altitude?: [number, number], altitude_dit?: string
    eau_dit?: string
    fenetres: Fenetre[]
    /** Préférence de saison quand le rapport ne donne pas de dates. */
    saison_dit?: string
    semis: string
    engrais: string
    recolte?: { titre: string, detail: string, pluie?: boolean }
    mildiou?: string
    semence: string
    guide: Guide[]
}
export interface Culture { cle: string, nom: string, article: string, categorie: string | null, fiche: Fiche | null }

const CONSERVER_GRAINS = 'Gardez les grains bien secs dans des sacs PICS, fermés, dans un magasin propre et sur des palettes.'
export const CULTURES: Culture[] = [
    {
        cle: 'mais', nom: 'Maïs', article: 'le maïs', categorie: 'mais', fiche: {
            mode: 'Semer', temp: [25, 25], temp_dit: 'environ 25 °C en moyenne', tolerance: 5, eau_dit: 'Il lui faut environ 600 mm de pluie pour tout le cycle.',
            fenetres: [{ de: '02-05', a: '02-25', dit: 'vers la mi-février' }, { de: '08-05', a: '08-25', dit: 'vers la mi-août' }],
            semis: 'En lignes, 80 cm sur 50 cm, 2 à 3 graines par trou, à 3 à 5 cm de profondeur.',
            engrais: 'Au semis : DAP ou NPK 17-17-17, 3 g par trou (un bouchon de Fanta). Urée : 100 kg par hectare, 30 à 45 jours après le semis.',
            recolte: { titre: 'Sécher le maïs', detail: 'Récoltez quand les spathes ont la couleur de la paille. Séchez les épis puis les grains sur une bâche, jamais à même le sol.' },
            semence: 'Prenez une semence certifiée et adaptée à votre milieu. Pour la petite saison, choisissez une variété précoce.',
            guide: [
                { titre: 'Choisir et préparer le terrain', points: ['Terrain à faible pente, sol meuble, bien drainé et riche en matière organique. Le maïs n’aime pas l’ombre.', 'De préférence après une légumineuse (haricot, soja).', 'Labour de 20 à 30 cm, puis hersage. En pente, faites des billons en travers de la pente.'] },
                { titre: 'Semer', points: ['Semez tôt.', 'En lignes de 80 cm sur 50 cm, 2 à 3 graines par trou, à 3 à 5 cm de profondeur.', 'Avec une légumineuse : 1 m sur 50 cm.'] },
                { titre: 'Nourrir le sol', points: ['Enfouissez les restes de culture et changez de culture à chaque saison.', 'DAP ou NPK 17-17-17 au semis : 3 g par trou, soit 150 à 300 kg par hectare.', 'Urée : 100 kg par hectare, 30 à 45 jours après le semis, quand le plant arrive au genou.'] },
                { titre: 'Entretenir', points: ['15 jours après le semis : démariage et premier sarclage.', 'Sarclez ensuite selon les mauvaises herbes, puis buttez.'] },
                { titre: 'Surveiller', points: ['Lignes blanches sur les feuilles, pourriture des épis, chenille légionnaire.', 'Striga : arrachez-la avant sa floraison.', 'Pour limiter les attaques : semer tôt, variétés précoces, rotation.'] },
                { titre: 'Récolter et conserver', points: ['Récoltez dès la maturité complète. Séchez, égrenez, séchez encore, puis vannez.', CONSERVER_GRAINS] },
            ],
        },
    },
    {
        cle: 'haricot', nom: 'Haricot', article: 'le haricot', categorie: 'haricot', fiche: {
            mode: 'Semer', temp: [25, 25], temp_dit: 'environ 25 °C', tolerance: 5, altitude: [800, 9999], altitude_dit: 'à partir de 800 m', eau_dit: 'Il lui faut environ 400 mm de pluie pour tout le cycle.',
            fenetres: [{ de: '03-01', a: '03-15', dit: 'du 1er au 15 mars' }, { de: '09-01', a: '09-15', dit: 'du 1er au 15 septembre' }],
            semis: 'Haricot nain : 40 cm sur 20 cm, 2 graines par trou. Volubile : 50 cm sur 20 cm.',
            engrais: 'DAP : 100 kg par hectare au semis, sans que l’engrais touche la graine.',
            recolte: { titre: 'Sécher le haricot', detail: 'Récoltez quand les gousses sont brunes et sèches, par temps frais. Séchez les gousses, battez, vannez, puis séchez les graines.' },
            semence: 'Prenez une semence certifiée et adaptée à votre milieu. Pour la petite saison, choisissez une variété précoce.',
            guide: [
                { titre: 'Choisir et préparer le terrain', points: ['Terrain plat ou à faible pente, sol meuble et bien drainé, un peu acide (pH 5,5).', 'Pas de légumineuse sur ce champ la saison d’avant. Évitez les champs boisés d’eucalyptus.', 'Labour de 20 à 30 cm, puis hersage. En pente, faites des billons en travers.'] },
                { titre: 'Semer', points: ['Haricot nain : 40 cm sur 20 cm, 2 graines par trou.', 'Haricot volubile : 50 cm sur 20 cm.', 'Semez au vrai retour des pluies.'] },
                { titre: 'Nourrir le sol', points: ['Enfouissez les restes de culture et changez de culture à chaque saison.', 'DAP : 100 kg par hectare au semis, sans contact avec la graine.'] },
                { titre: 'Entretenir', points: ['Remplacez les plants manquants.', 'Deux sarclages : 15 à 30 jours, puis 40 à 60 jours après le semis.', 'Buttez quand le plant a 4 feuilles.', 'Volubile : un tuteur pour 4 plants dès l’apparition des vrilles.'] },
                { titre: 'Surveiller', points: ['Taches anguleuses sur les feuilles, plants qui fanent à la levée, lésions noires sur les nervures et les gousses (anthracnose).', 'Pucerons noirs sur les jeunes feuilles. Mouche du haricot : le buttage à 4 feuilles aide à la combattre.'] },
                { titre: 'Récolter et conserver', points: ['Triez les graines bien sèches avant de les emballer.', 'Contre les bruches (Nundwe) : sacs PICS, ou à défaut cendre, huile de palme ou neem.', 'Tenez le magasin propre et posez les sacs sur des palettes.'] },
            ],
        },
    },
    {
        cle: 'pomme-de-terre', nom: 'Pomme de terre', article: 'la pomme de terre', categorie: 'pomme-de-terre', fiche: {
            mode: 'Planter', temp: [16, 20], temp_dit: 'entre 16 et 20 °C', tolerance: 2, altitude: [1300, 2500], altitude_dit: 'entre 1 300 et 2 500 m', eau_dit: 'Il lui faut 500 à 700 mm d’eau pour tout le cycle.',
            fenetres: [{ de: '02-15', a: '03-31', dit: 'de la mi-février à fin mars' }, { de: '08-15', a: '09-30', dit: 'de la mi-août à fin septembre' }],
            semis: 'Tubercules bien prégermés, 70 à 80 cm sur 30 cm, à 8 à 12 cm de profondeur.',
            engrais: 'Fumier : 20 tonnes par hectare. DAP ou NPK 17-17-17 : 7 à 10 g par trou, sans toucher les tubercules.',
            recolte: { titre: 'Récolter la pomme de terre', pluie: true, detail: 'Ne récoltez pas sous la pluie et ne lavez pas les tubercules. Ne les laissez pas plus de 2 heures au soleil.' },
            mildiou: 'Regardez le dessous des feuilles et retirez les plants malades. Le mildiou se prévient avant les taches : demandez à un agronome quel fongicide homologué utiliser, et suivez l’étiquette.',
            semence: 'Prenez des plants certifiés et sains, avec une bonne part de gros tubercules.',
            guide: [
                { titre: 'Choisir et préparer le terrain', points: ['Pas de pomme de terre, tomate, aubergine ou piment sur ce champ depuis 2 à 3 ans.', 'Sol léger, profond, riche en matière organique, un peu acide.', 'Labour de 20 à 30 cm et billons. En pente, plantez en suivant les courbes de niveau.'] },
                { titre: 'Préparer les plants', points: ['Faites prégermer les tubercules sur des étagères, en couche fine, à la lumière du jour sans soleil direct.', 'S’il n’y a qu’un seul germe, enlevez-le pour en faire sortir d’autres.'] },
                { titre: 'Planter', points: ['Écartement : 70 à 80 cm sur 30 cm.', 'Profondeur : 8 à 12 cm.'] },
                { titre: 'Nourrir le sol', points: ['Matière organique : 20 tonnes par hectare.', 'DAP ou NPK 17-17-17 : 7 à 10 g par trou, sans contact avec les tubercules.'] },
                { titre: 'Entretenir', points: ['À la levée : sarclez et ameublissez le sol.', 'Un mois après la levée : buttez bien.', 'Après la floraison : deuxième sarclage à la main. Arrachez les plants malades.', 'À la floraison, marquez les plus beaux plants pour la semence.'] },
                { titre: 'Surveiller', points: ['Mildiou, flétrissement bactérien, jambe noire, maladies à virus, taupins, vers gris.'] },
                { titre: 'Récolter et conserver', points: ['Coupez les fanes, attendez 2 semaines, puis récoltez à la main.', 'Laissez d’abord en vrac pour que la peau durcisse, puis triez : gros pour la vente, moyens pour la semence.', 'Contrôlez le lot souvent. En stock, surveillez la teigne et l’acarien rouge.'] },
            ],
        },
    },
    {
        cle: 'tomate', nom: 'Tomate', article: 'la tomate', categorie: null, fiche: {
            mode: 'Repiquer', temp: [10, 30], temp_dit: 'entre 10 et 30 °C', tolerance: 0, fenetres: [], saison_dit: 'La tomate se cultive de préférence en saison sèche.',
            semis: 'Plants de 20 à 30 cm avec 3 à 5 vraies feuilles, 4 à 6 semaines après le semis en pépinière. Écartement : 60 à 80 cm sur 40 à 50 cm.',
            engrais: 'Fumier bien décomposé dans chaque trou. NPK 17-17-17 pendant la croissance : 300 à 400 kg par hectare.',
            mildiou: 'Retirez les plants malades et détruisez-les hors du champ. Tuteurez et paillez pour que les feuilles ne touchent pas le sol. Pour un fongicide, demandez à un agronome et suivez l’étiquette.',
            semence: 'Prenez une semence certifiée d’une variété améliorée qui se conserve bien.',
            guide: [
                { titre: 'Préparer la pépinière', points: ['Près d’un point d’eau : moitié sable, moitié compost tamisé.', 'Sillons espacés de 10 cm. Couvrez de paille, puis faites une ombrière.', '200 g de semences suffisent pour 1 hectare.'] },
                { titre: 'Choisir et préparer le terrain', points: ['Pas de tomate, pomme de terre, aubergine ou piment sur ce champ depuis 2 à 3 ans.', 'Sol profond, bien drainé et riche en humus. Labour de 20 à 30 cm.', 'En forte pente : labour léger, ou billons qui suivent les courbes de niveau.'] },
                { titre: 'Repiquer', points: ['Quand le plant a 3 à 5 vraies feuilles et 20 à 30 cm, après 4 à 6 semaines.', 'Écartement : 60 à 80 cm sur 40 à 50 cm.'] },
                { titre: 'Entretenir', points: ['Sarclez, paillez et tuteurez : feuilles et fruits ne doivent pas toucher le sol.', 'Enlevez les gourmands pour avoir de beaux fruits.'] },
                { titre: 'Surveiller', points: ['Mildiou en zone humide, flétrissement bactérien, alternariose.', 'Acariens, mouches blanches, nématodes, mouche mineuse.', 'Arrachez les plants attaqués et détruisez-les hors du champ.'] },
                { titre: 'Récolter et conserver', points: ['Récoltez quand le fruit passe du vert au rouge, et au moins 2 semaines après le dernier traitement.', 'Se garde 3 à 5 jours à température ambiante, plus longtemps au frais (3 à 13 °C).'] },
            ],
        },
    },
    {
        cle: 'oignon', nom: 'Oignon', article: "l'oignon", categorie: null, fiche: {
            mode: 'Repiquer', temp: [13, 28], temp_dit: 'entre 13 et 28 °C', tolerance: 0, fenetres: [],
            semis: 'Plants de 15 à 20 cm, après 45 à 60 jours de pépinière. Écartement : 15 à 20 cm sur 10 à 15 cm, un plant par trou.',
            engrais: 'Fumier : 20 tonnes par hectare. NPK 17-17-17 : 300 kg par hectare.',
            recolte: { titre: "Récolter et sécher l'oignon", detail: 'Récoltez quand la moitié des feuilles sont fanées. Gardez 1 à 2 cm de feuilles, puis rangez les bulbes au sec sans qu’ils se touchent.' },
            semence: 'Prenez une variété certifiée, adaptée à votre zone et demandée par votre marché.',
            guide: [
                { titre: 'Choisir et préparer le terrain', points: ['Terrain plat, sol léger et riche en humus (pH 5,5 à 7,1). Changez de culture à chaque saison.', 'Labour profond, hersage, puis sol bien émietté et nivelé. En pente, protégez le sol de l’érosion.'] },
                { titre: 'Pépinière et repiquage', points: ['Semez 5 g par m² en pépinière et gardez les plants 45 à 60 jours.', 'Repiquez à 15 à 20 cm sur 10 à 15 cm, un plant par trou.', 'Prévoyez 50 g de semences par are.'] },
                { titre: 'Nourrir le sol', points: ['Fumier : 20 tonnes par hectare. NPK 17-17-17 : 300 kg par hectare.', 'La cendre convient au jardin de case.'] },
                { titre: 'Entretenir', points: ['Sarclez dès que les mauvaises herbes sortent.', 'Dégagez la terre autour des bulbes.'] },
                { titre: 'Surveiller', points: ['Feuilles jaunes qui sèchent, base des feuilles pourrie, taches noires sur le bulbe.', 'Mouche de l’oignon, thrips, nématodes, chenilles.', 'Arrachez les plants malades et brûlez-les hors du champ. Ramassez les insectes.'] },
                { titre: 'Récolter et conserver', points: ['Récoltez assez tôt, avant que les bulbes repoussent.', 'Rangez sur des claies, dans un magasin propre et frais.'] },
            ],
        },
    },
    {
        cle: 'chou', nom: 'Chou', article: 'le chou', categorie: null, fiche: {
            mode: 'Repiquer', temp: [15, 18], temp_dit: 'entre 15 et 18 °C', tolerance: 2, eau_dit: 'Le chou demande beaucoup d’eau.', fenetres: [],
            saison_dit: 'En saison sèche, cultivez le chou dans les marais ou sur une parcelle irriguée.',
            semis: 'Repiquez par temps frais des plants de 3 à 4 feuilles, à 50 cm sur 50 cm, enterrés jusqu’aux premières feuilles.',
            engrais: 'Compost : 1,5 à 3 kg par m². Urée : 3 à 7 semaines après le repiquage. Demandez la dose par plant à votre agronome.',
            semence: 'Les pommes de taille moyenne se vendent le mieux, par exemple la variété Copenhagen.',
            guide: [
                { titre: 'Préparer la pépinière', points: ['Près d’un point d’eau, sol labouré et mélangé à du fumier ou du compost bien décomposé.', 'Lignes espacées de 10 cm, une graine tous les 1 à 2 cm, à 1 cm de profondeur.', 'Les plants y restent 4 à 5 semaines. Prévoyez 200 à 400 g de semences par hectare.'] },
                { titre: 'Choisir et préparer le terrain', points: ['Zone fraîche, sol profond, argileux, bien drainé et riche en matière organique.', 'Pas après un autre chou ou une plante de la même famille.', 'Labour de 20 à 25 cm. Enlevez cailloux et mauvaises herbes, puis nivelez.'] },
                { titre: 'Repiquer', points: ['Par temps frais, à 50 cm sur 50 cm, quand le plant a 3 à 4 feuilles.', 'Raccourcissez les racines, enterrez jusqu’aux premières feuilles et tassez au pied.'] },
                { titre: 'Entretenir', points: ['Remplacez les plants manquants et sarclez régulièrement.', 'Buttez souvent dès que la pomme se forme.', 'Arrosez au pied, tôt le matin, pour éviter la pourriture du cœur.'] },
                { titre: 'Surveiller', points: ['Par temps frais : mildiou, cercosporiose et alternariose. Regardez les taches, le jaunissement et les chenilles.', 'Évitez les semis trop serrés.'] },
                { titre: 'Récolter et conserver', points: ['Environ 80 jours après le repiquage, quand la pomme est bien dure.', 'Coupez au collet et gardez 3 à 4 feuilles autour pour la protéger.', 'Entreposez sous un hangar propre et aéré.'] },
            ],
        },
    },
    // Variétés au catalogue national, mais pas encore d'itinéraire validé.
    ...([['manioc', 'Manioc', 'le manioc'], ['riz', 'Riz', 'le riz'], ['arachide', 'Arachide', "l'arachide"], ['soja', 'Soja', 'le soja'], ['niebe', 'Niébé', 'le niébé'], ['patate-douce', 'Patate douce', 'la patate douce'], ['bananier', 'Bananier', 'le bananier']] as const)
        .map(([cle, nom, article]): Culture => ({ cle, nom, article, categorie: cle, fiche: null })),
]
export const cultureDe = (cle: any) => CULTURES.find((c) => c.cle === String(cle ?? '')) || null
/** Culture d'une parcelle (« patate » y désigne la pomme de terre). */
const DE_PARCELLE: Record<string, string> = { patate: 'pomme-de-terre', banane: 'bananier' }
export function cultureDeParcelle(culture: any, libre: any): string | null {
    const k = cleLieu(libre) || cleLieu(culture)
    return cultureDe(DE_PARCELLE[k] || k)?.cle || cultureDe(k.replace(/s$/, ''))?.cle || null
}

/* ------------------------------- Saison ------------------------------- */

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export interface Saison { code: 'A' | 'B' | 'C', nom: string, periode: string, validee: boolean }
/** Même découpage que les dossiers de crédit (determinerSaison), lu sur la date du lieu et non sur l'heure du serveur. */
export function saisonDe(date: string, province: string | null): Saison {
    const annee = Number(date.slice(0, 4)), mois = Number(date.slice(5, 7)), validee = cleLieu(province) === PROVINCE_VALIDEE
    if (mois >= 2 && mois <= 6) return { code: 'B', nom: 'Saison B', periode: `février à juin ${annee}`, validee }
    if (mois === 7 || mois === 8) return { code: 'C', nom: 'Saison C', periode: `juillet et août ${annee}`, validee }
    const debut = mois === 1 ? annee - 1 : annee
    return { code: 'A', nom: 'Saison A', periode: `septembre ${debut} à janvier ${debut + 1}`, validee }
}

export interface PeriodeSemis { etat: 'ouverte' | 'bientot' | 'fermee', dit: string, debut: string, fin: string, dans: number }
const JOUR = 86400000
/** Période de semis en cours, sinon la prochaine. « Bientôt » : dans les 30 jours. */
export function periodeSemis(f: { fenetres: Fenetre[] }, date: string): PeriodeSemis | null {
    const an = Number(date.slice(0, 4))
    const p = [an, an + 1].flatMap((a) => f.fenetres.map((x) => ({ debut: `${a}-${x.de}`, fin: `${a}-${x.a}`, dit: `${x.dit} ${a}` }))).filter((x) => x.fin >= date).sort((x, y) => x.debut.localeCompare(y.debut))[0]
    if (!p) return null
    const dans = Math.max(0, Math.round((Date.parse(p.debut) - Date.parse(date)) / JOUR))
    return { ...p, dans, etat: p.debut <= date ? 'ouverte' : dans <= 30 ? 'bientot' : 'fermee' }
}

/* ------------------------------ Conseils ------------------------------ */

const rond = (v: number) => Math.round(v) + 0
const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
type ConseilCulture = Omit<Conseil, 'cle'> & { cle: Conseil['cle'] | 'climat' | 'engrais' | 'recolte' }

/**
 * Conseils de la météo (`base`, conseilsDe) repris pour une culture. Rien n'est ajouté
 * à ce que dit le rapport : sans fiche validée, les conseils généraux restent tels quels.
 */
export function conseilsCulture(c: Culture, l: { base: Conseil[], heures: Heure[], jours: Jour[], date: string, altitude: number | null, province: string | null, pluie_forte: number }): ConseilCulture[] {
    const f = c.fiche
    if (!f) return l.base
    const de = (cle: Conseil['cle']) => l.base.find((x) => x.cle === cle), ici = cleLieu(l.province) === PROVINCE_VALIDEE
    const liste: ConseilCulture[] = [], pleins = l.jours.filter((j) => j.complet)

    const semis = de('semis'), p = ici ? periodeSemis(f, l.date) : null, titre = `${f.mode} ${c.article}`
    const ailleurs = !ici && f.fenetres.length ? ' Les dates de semis validées concernent le Nord-Kivu : demandez celles de votre zone à un agronome.' : ''
    if (p && p.etat !== 'ouverte') {
        liste.push({
            cle: 'semis', titre, avis: p.etat === 'bientot' ? 'prudence' : 'defavorable',
            resume: p.etat === 'bientot' ? `La période commence dans ${p.dans} jour${p.dans > 1 ? 's' : ''} : ${p.dit}.` : `Ce n'est pas la période. La prochaine : ${p.dit}.`,
            detail: p.etat === 'bientot' ? `Préparez le terrain et achetez la semence maintenant. ${f.semis}` : 'Profitez-en pour choisir le terrain, préparer le fumier et réserver une semence certifiée.',
        })
    } else if (semis || p) {
        const pluie = semis?.resume || "La prévision de pluie n'est pas complète."
        liste.push({ cle: 'semis', titre, avis: semis?.avis || 'prudence', resume: p ? `C'est la période : ${p.dit}. ${pluie}` : pluie, detail: `${semis?.avis === 'defavorable' ? `${semis.detail} ` : ''}${f.semis}${f.saison_dit ? ` ${f.saison_dit}` : ''}${ailleurs}` })
    }

    const trois = pleins.slice(0, 3), cinq = pleins.slice(0, 5)
    if (cinq.length >= 3) {
        const t = cinq.reduce((s, j) => s + (j.max + j.min) / 2, 0) / cinq.length, [bas, haut] = f.temp
        const froid = t < bas - f.tolerance, chaud = t > haut + f.tolerance, hors = f.altitude && l.altitude !== null && (l.altitude < f.altitude[0] || l.altitude > f.altitude[1])
        liste.push({
            cle: 'climat', titre: 'Climat du lieu', avis: froid || chaud || hors ? 'prudence' : 'favorable',
            resume: `${rond(t)} °C en moyenne sur ${cinq.length} jours${froid ? ' : un peu froid' : chaud ? ' : un peu chaud' : ''}. ${maj(c.article)} préfère ${f.temp_dit}.`,
            detail: [f.altitude_dit ? `Altitude conseillée : ${f.altitude_dit}${l.altitude !== null ? ` (ici ${rond(l.altitude)} m)` : ''}.` : '', froid || chaud || hors ? 'Choisissez une variété adaptée à votre altitude et demandez conseil avant de semer en grand.' : ''].filter(Boolean).join(' '),
        })
    }

    if (trois.length === 3) {
        const forte = trois.some((j) => j.pluie >= l.pluie_forte), eau = trois.reduce((s, j) => s + j.pluie, 0)
        liste.push({
            cle: 'engrais', titre: "Mettre l'engrais", avis: forte ? 'defavorable' : eau < 5 ? 'prudence' : 'favorable',
            resume: forte ? "De fortes pluies sont prévues : l'eau emporterait l'engrais." : eau < 5 ? "Presque pas de pluie en 3 jours : l'engrais fondra mal si le sol est sec." : "Pluie modérée prévue : l'engrais peut fondre sans être emporté.",
            detail: f.engrais,
        })
    }
    const eau = de('eau')
    if (eau) liste.push({ ...eau, detail: [eau.detail, f.eau_dit].filter(Boolean).join(' ') })
    const mildiou = de('maladies')
    if (mildiou && f.mildiou) liste.push({ ...mildiou, resume: mildiou.avis === 'prudence' ? `Temps favorable au mildiou de ${c.article}.` : mildiou.resume, detail: f.mildiou })
    const traitement = de('traitement')
    if (traitement) liste.push(traitement)
    const sechage = de('sechage')
    if (f.recolte?.pluie && trois.length === 3) {
        const secs = trois.filter((j) => j.pluie < 1).length
        liste.push({ cle: 'recolte', titre: f.recolte.titre, avis: secs >= 2 ? 'favorable' : secs ? 'prudence' : 'defavorable', resume: secs ? `${secs} jour${secs > 1 ? 's' : ''} sans pluie sur les 3 prochains.` : 'De la pluie est prévue chaque jour.', detail: f.recolte.detail })
    } else if (f.recolte && sechage) liste.push({ ...sechage, titre: f.recolte.titre, detail: f.recolte.detail })
    return liste
}

/* ------------------------------ Semences ------------------------------ */

export interface Variete { nom: string, slug: string, code: string | null, resume: string | null, images: string[], en_vente: boolean, fiche: any, offres: number, a_partir_de: any }
/** Texte de l'aire de culture, sans accents, « 1.500 » écrit 1500. */
const texteAire = (fiche: any) => lireListe(fiche).filter((s) => /^aires? /i.test(String(s?.titre))).flatMap((s) => lireListe(s.lignes).map((l) => `${l?.label ?? ''} ${l?.valeur ?? ''}`)).join(' . ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d)[. ](\d{3})(?!\d)/g, '$1$2')
/** Bornes d'altitude écrites en mètres dans la fiche : « entre 1500 et 1850 m », « à partir de 2000 mètres », « jusqu'à 1730 m ». Les millimètres de pluie sont ignorés. */
export function bornesAltitude(fiche: any): [number, number] | null {
    const t = texteAire(fiche), M = '(\\d{3,4}) ?m(?!m)', lire = (r: string) => t.match(new RegExp(r))
    const deux = lire(`(\\d{3,4}) ?m? ?(?:a|et|-|jusqu'a) ?${M}`)
    if (deux) return [Number(deux[1]), Number(deux[2])]
    const min = lire(`(?:a partir de|superieures? a|plus de) ${M}`), max = lire(`(?:jusqu'a|moins de|inferieures? a) ${M}`)
    return min || max ? [min ? Number(min[1]) : 0, max ? Number(max[1]) : 9999] : null
}
/** Zones que airesDe ne rattache à aucune province : la fiche vise un autre milieu. */
const AUTRE_MILIEU = /cuvette centrale/
const trancheDe = (m: number) => (m < 1000 ? 'basse' : m < 1500 ? 'moyenne' : 'haute')
const joursCycle = (t: string | null) => { const m = t?.match(/\d{2,3}/); return m ? Number(m[0]) : 999 }

/**
 * Variétés dont la fiche nationale cite la province ou l'altitude du lieu, sans contredire l'autre.
 * Une fiche muette sur les deux n'est pas proposée. D'abord les deux critères, puis ce qui est en stock, puis le cycle le plus court.
 */
export function choisirVarietes(varietes: Variete[], lieu: { province: string | null, altitude: number | null }, max = 6) {
    const province = cleLieu(lieu.province), tranche = lieu.altitude === null ? null : trancheDe(lieu.altitude)
    const retenues = varietes.flatMap((v) => {
        const a = airesDe(v.fiche), bornes = bornesAltitude(v.fiche), cite = a.provinces.includes(province)
        if (!cite && (a.provinces.length || AUTRE_MILIEU.test(texteAire(v.fiche)))) return []
        // Les mètres écrits dans la fiche comptent plus que « basse, moyenne ou haute ».
        if (lieu.altitude !== null && (bornes ? lieu.altitude < bornes[0] || lieu.altitude > bornes[1] : a.altitudes.length && !a.altitudes.includes(tranche!))) return []
        const altitude = tranche !== null && (bornes !== null || a.altitudes.length > 0)
        if (!cite && !altitude) return []
        const f = lireListe(v.fiche), cycle = valeurFiche(f, 'Durée semis-maturité (cycle)') || valeurFiche(f, 'Cycle cultural')
        return [{
            nom: v.nom, slug: v.slug, code: v.code, image: v.images[0] || null, en_vente: v.en_vente, offres: v.offres, a_partir_de: v.a_partir_de, cycle,
            rendement: valeurFiche(f, 'Milieu réel'), secheresse: valeurFiche(f, 'Résistance à la sécheresse'),
            raisons: [cite ? 'province' : '', altitude ? 'altitude' : ''].filter(Boolean),
        }]
    }).sort((x, y) => y.raisons.length - x.raisons.length || Number(y.offres > 0) - Number(x.offres > 0) || joursCycle(x.cycle) - joursCycle(y.cycle) || x.nom.localeCompare(y.nom, 'fr'))
    return { rows: retenues.slice(0, max), total: retenues.length }
}
