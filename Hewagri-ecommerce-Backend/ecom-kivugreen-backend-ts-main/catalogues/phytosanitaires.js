/**
 * Fiches de départ par matière active, importées par migrate-intrants.js.
 * Ce ne sont PAS des produits commerciaux : aucune n'est vendable en l'état.
 * L'administration complète, d'après l'étiquette et l'homologation du produit
 * réellement vendu : numéro d'homologation, cultures, dose, délai avant récolte.
 * Classe : OMS, « Recommended Classification of Pesticides by Hazard », 2019
 * (matière active technique). Groupes de résistance : FRAC, IRAC, HRAC.
 */
const CATEGORIES = {
    Fongicides: 'Contre les maladies causées par des champignons : mildiou, rouille, anthracnose…',
    Insecticides: 'Contre les insectes : chenilles, pucerons, mouches, charançons…',
    Acaricides: 'Contre les acariens.',
    Herbicides: 'Contre les mauvaises herbes.',
    'Biopesticides': "D'origine naturelle : bactéries, extraits de plantes.",
    'Traitement des semences': 'Protègent la graine et la jeune plante au semis.',
    'Protection des récoltes stockées': 'Contre les insectes des greniers et des entrepôts.',
};
// [catégorie, matière active, classe OMS, mode d'action, cibles, à savoir]
const PRODUITS = [
    ['Fongicides', 'Mancozèbe', 'U', 'Contact, plusieurs sites (FRAC M03)', 'Mildiou, alternariose, taches foliaires', "N'est plus autorisé dans l'Union européenne : à éviter sur les récoltes destinées à l'exportation vers l'Europe."],
    ['Fongicides', 'Métalaxyl', 'II', 'Systémique, phénylamide (FRAC 4)', 'Mildiou', 'La résistance apparaît vite : à alterner et à associer à un fongicide de contact.'],
    ['Fongicides', 'Hydroxyde de cuivre', 'II', 'Contact, plusieurs sites (FRAC M01)', 'Mildiou, bactérioses, anthracnose', "Le cuivre s'accumule dans le sol : limiter le nombre de traitements."],
    ['Fongicides', 'Azoxystrobine', 'U', 'Pénétrant, strobilurine (FRAC 11)', 'Rouille, taches foliaires, oïdium, anthracnose', 'Risque élevé de résistance : ne pas répéter plusieurs fois de suite.'],
    ['Fongicides', 'Difénoconazole', 'II', 'Systémique, triazole (FRAC 3)', 'Rouille, taches foliaires, alternariose', ''],
    ['Fongicides', 'Tébuconazole', 'II', 'Systémique, triazole (FRAC 3)', 'Rouille, taches foliaires', ''],
    ['Insecticides', 'Lambda-cyhalothrine', 'II', 'Contact et ingestion, pyréthrinoïde (IRAC 3A)', 'Chenilles, pucerons, coléoptères', 'Très toxique pour les abeilles et les poissons.'],
    ['Insecticides', 'Cyperméthrine', 'II', 'Contact et ingestion, pyréthrinoïde (IRAC 3A)', 'Chenilles, pucerons, coléoptères', 'Très toxique pour les abeilles et les poissons.'],
    ['Insecticides', 'Acétamipride', 'II', 'Systémique, néonicotinoïde (IRAC 4A)', 'Pucerons, mouches blanches, cochenilles', 'Dangereux pour les abeilles : ne pas traiter pendant la floraison.'],
    ['Insecticides', 'Émamectine benzoate', 'II', 'Ingestion, avermectine (IRAC 6)', "Chenilles, dont la chenille légionnaire d'automne", 'Très toxique pour les abeilles et la faune aquatique.'],
    ['Insecticides', 'Chlorantraniliprole', 'U', 'Ingestion, diamide (IRAC 28)', "Chenilles, dont la chenille légionnaire d'automne", 'Très toxique pour la faune aquatique.'],
    ['Acaricides', 'Bifénazate', 'U', 'Contact (IRAC 20D)', 'Acariens', ''],
    ['Herbicides', 'Glyphosate', 'III', 'Systémique, non sélectif (HRAC 9)', 'Herbes annuelles et vivaces, avant le semis', 'Détruit aussi la culture : ne jamais pulvériser sur les plantes cultivées.'],
    ['Herbicides', 'Nicosulfuron', 'U', 'Systémique, sélectif du maïs (HRAC 2)', 'Graminées et certaines herbes à feuilles larges dans le maïs', 'Certaines variétés de maïs sont sensibles : lire l\'étiquette.'],
    ['Herbicides', 'Pendiméthaline', 'II', 'Prélevée, racinaire (HRAC 3)', 'Graminées annuelles et certaines herbes à feuilles larges, avant la levée', ''],
    ['Biopesticides', 'Bacillus thuringiensis (Bt)', 'III', 'Ingestion, bactérie (IRAC 11A)', 'Jeunes chenilles', 'Agit surtout sur les jeunes chenilles ; traiter en fin de journée, car le soleil le dégrade.'],
    ['Biopesticides', 'Spinosad', 'III', 'Contact et ingestion, origine bactérienne (IRAC 5)', 'Chenilles, thrips, mouches mineuses', 'Toxique pour les abeilles tant que la pulvérisation est humide.'],
    ['Traitement des semences', 'Thirame', 'II', 'Contact, plusieurs sites (FRAC M03)', 'Fontes de semis, champignons portés par la graine', 'Une semence traitée ne se mange pas et ne se donne pas aux animaux.'],
    ['Protection des récoltes stockées', 'Pirimiphos-méthyl', 'II', 'Contact, organophosphoré (IRAC 1B)', 'Charançons, bruches et autres insectes des grains stockés', "Respecter la dose et le délai avant de consommer les grains traités."],
];
const fiche = ([, matiere, , mode, cibles, savoir]) => [
    { titre: 'Identification', lignes: [{ label: 'Matière active', valeur: matiere }, { label: "Mode d'action", valeur: mode }] },
    { titre: 'Utilisation', lignes: [{ label: 'Maladies, ravageurs ou herbes visés', valeur: cibles }] },
    { titre: 'Sécurité', lignes: [
        { label: 'Équipement de protection', valeur: "Gants résistants aux produits chimiques, masque, lunettes, combinaison à manches longues et bottes, pendant la préparation comme pendant l'application." },
        { label: 'Premiers secours', valeur: "Peau : enlever les vêtements touchés et laver longuement à l'eau et au savon. Yeux : rincer à l'eau propre pendant 15 minutes. Produit avalé : ne pas faire vomir. Dans tous les cas, aller au centre de santé avec l'étiquette du produit." },
        { label: 'Eau, abeilles et bétail', valeur: "Ne pas traiter près d'un cours d'eau ou d'un puits, ni quand il y a du vent ou pendant la floraison. Tenir le bétail à l'écart du champ traité." },
        { label: 'Stockage', valeur: "Dans l'emballage d'origine, sous clé, loin des enfants, des aliments et des animaux." },
        { label: 'Emballages vides', valeur: 'Rincer trois fois, percer et ne jamais réutiliser pour de l\'eau ou des aliments.' },
    ] },
    { titre: 'Conseils', lignes: [{ label: 'Éviter la résistance', valeur: "Alterner avec des produits d'un autre mode d'action et respecter la dose de l'étiquette." }, ...(savoir ? [{ label: 'À savoir', valeur: savoir }] : [])] },
];
module.exports = {
    CATEGORIES,
    PRODUITS: PRODUITS.map((p) => ({ categorie: p[0], nom: p[1], matiere_active: p[1], classe_toxicite: p[2], resume: `${p[3].split(' (')[0]}. Cible : ${p[4].charAt(0).toLowerCase()}${p[4].slice(1)}.`, fiche: fiche(p) })),
};
