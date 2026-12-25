/**
 * Annonces de démonstration : parcelles et matériel, à vendre ou à louer.
 *   node seed-annonces-test.js             ajoute celles qui manquent et relance leur visibilité (30 jours)
 *   node seed-annonces-test.js --retirer   supprime toutes les annonces de démonstration, et rien d'autre
 * Elles se reconnaissent à la référence TEST-AN-… et au titre « [TEST] ». Le
 * numéro affiché est celui du service client ; aucun paiement n'est créé.
 * Validées par les règles réelles (dist/__helpers/helper.annonces.js) : compiler avant.
 * Les photos sont enregistrées une fois dans src/__assets/as_assets (annonce-test-….jpg).
 * Lit .env : DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { normaliserAnnonce } = require(path.resolve(process.env.BACKEND_DIST || path.join(__dirname, 'dist'), '__helpers/helper.annonces'));

const { DB_HOST = 'localhost', DB_PORT = '3306', DB_NAME = 'kivugreen_dev', DB_USER = 'kgreen_dev_user', DB_PASSWORD = '' } = process.env;
const SERVICE_CLIENT = '0825391607';
const ANNONCEUR = { nom: '[TEST] Annonceur de démonstration', email: 'annonceur-test@exemple.invalid' };
const DOSSIER_IMAGES = process.env.DOSSIER_IMAGES || path.join(__dirname, 'src/__assets/as_assets');
const JOUR = 24 * 3600 * 1000;

/** Photos libres de Wikimedia Commons : [adresse, auteur et licence]. */
const PHOTOS = {
    paturage1: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_1.jpg/960px-Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_1.jpg", "Julien Harneis, CC BY-SA 2.0"],
    paturage2: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_2.jpg/960px-Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_2.jpg", "Julien Harneis, CC BY-SA 2.0"],
    paturage3: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_3.jpg/960px-Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_3.jpg", "Julien Harneis, CC BY-SA 2.0"],
    paturage4: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_4.jpg/960px-Changing_land_use_in_the_Masisi_-_Julien_Harneis_-_May_2_2007_-_4.jpg", "Julien Harneis, CC BY-SA 2.0"],
    mais: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Agro_PR_Milho_em_Palotina.jpg/960px-Agro_PR_Milho_em_Palotina.jpg", "Deyvid Aleksandr Raffo Setti, CC BY-SA 3.0"],
    cafe: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/NP_Rwanda_Coffee6_%286283320845%29.jpg/960px-NP_Rwanda_Coffee6_%286283320845%29.jpg", "CIAT, CC BY-SA 2.0"],
    pdt: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/Potatoes_and_eucalyptus.jpg/960px-Potatoes_and_eucalyptus.jpg", "SIBOMANA Constantin, CC BY-SA 4.0"],
    bananeraie1: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/A_banana_plantation_in_Bushenyi_district_next_to_Bushenyi_to_Kasese_road_in_western_Uganda.jpg/960px-A_banana_plantation_in_Bushenyi_district_next_to_Bushenyi_to_Kasese_road_in_western_Uganda.jpg", "BalukuBrian, CC BY-SA 4.0"],
    bananeraie2: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/A_Banana_Plantation_in_Masaka.jpg/960px-A_Banana_Plantation_in_Masaka.jpg", "Emma Oruk, CC BY-SA 4.0"],
    cafebanane: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Coffee_and_banana_plantation_in_Uganda.jpg/960px-Coffee_and_banana_plantation_in_Uganda.jpg", "Kateregga1, CC BY-SA 4.0"],
    the1: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Tea_plantation%2C_Western_Rwanda.jpg/960px-Tea_plantation%2C_Western_Rwanda.jpg", "Synkubito, CC0"],
    the2: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Rwanda_Tea_Plantations.jpg/960px-Rwanda_Tea_Plantations.jpg", "Ivan Mucyo, CC BY-SA 4.0"],
    tracteur: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/2012-04_%C5%81agosz%C3%B3w_Wielki_20.jpg/960px-2012-04_%C5%81agosz%C3%B3w_Wielki_20.jpg", "Ralf Lotys (Sicherlich), CC BY 3.0"],
    motoculteur: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9f/Power_tiller_or_cultivator.jpg/960px-Power_tiller_or_cultivator.jpg", "சு.பத்மா, CC BY-SA 4.0"],
    remorque: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Rotary_tiller_2010_korea.JPG/960px-Rotary_tiller_2010_korea.JPG", "Jjw, CC BY-SA 3.0"],
    cultivateur: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Tandeg.jpg/960px-Tandeg.jpg", "Rasbak, CC BY-SA 3.0"],
    charrue: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Disk%2C_Oak_Glen%2C_CA_1-19-13_%288501703218%29.jpg/960px-Disk%2C_Oak_Glen%2C_CA_1-19-13_%288501703218%29.jpg", "inkknife_2000, CC BY-SA 2.0"],
    pulverisateur: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Field_Sprayer_Display_on_Ground_20121006.jpg/960px-Field_Sprayer_Display_on_Ground_20121006.jpg", "玄史生, CC0"],
    sechoir: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/MarabaCoffeeDryingRacks.jpg/960px-MarabaCoffeeDryingRacks.jpg", "Amakuru, CC BY-SA 3.0"],
    houe1: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Hoe_1.jpg/960px-Hoe_1.jpg", "Izvora, CC BY-SA 4.0"],
    houe2: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/Hoe_2.jpg/960px-Hoe_2.jpg", "Izvora, CC BY-SA 4.0"],
};

const fichier = (cle) => `annonce-test-${cle}.jpg`;

/** Télécharge les photos absentes, une par une : Wikimedia limite le rythme. */
async function telechargerPhotos() {
    for (const [cle, [url]] of Object.entries(PHOTOS)) {
        const chemin = path.join(DOSSIER_IMAGES, fichier(cle));
        if (fs.existsSync(chemin)) continue;
        for (let essai = 1; ; essai++) {
            const r = await fetch(url, { headers: { 'user-agent': 'sample-image-fetch/1.0' } });
            const contenu = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
            if (contenu && contenu[0] === 0xff && contenu[1] === 0xd8) { fs.writeFileSync(chemin, contenu); break; }
            if (essai === 4) throw new Error(`photo « ${cle} » indisponible (${r.status})`);
            await new Promise((ok) => setTimeout(ok, Math.min(Number(r.headers.get('retry-after')) || 10 * essai, 60) * 1000));
        }
        await new Promise((ok) => setTimeout(ok, 1000));
    }
}

const parcelle = (o) => ({ type: 'parcelle', ...o });
const materiel = (o) => ({ type: 'materiel', ...o });
const loc = (...t) => t.map(([quantite, unite, prix]) => ({ quantite, unite, prix }));
const c = (...ids) => ids.map((id) => ({ id: id.replace('*', ''), reussie: id.endsWith('*') })); // * = a bien donné

/* `etat` : en ligne par défaut ; les autres ne se voient que dans l'administration. */
const ANNONCES = [
    parcelle({ operation: 'vente', titre: 'Pâturage de 25 hectares sur les collines du Masisi', prix: 62500, devise: 'USD', negociable: true, territoire: 'Masisi', adresse: 'Environs de Mushaki', superficie_ha: 25, cultures: c('paturage*'), details: { acces_eau: 'source', acces_route: 'camion', type_sol: 'volcanique', titre_parcelle: 'certificat' }, photos: ['paturage1', 'paturage2'], texte: "Grand pâturage d'un seul tenant, herbe toute l'année. Une source coule au bas de la colline. Convient à un élevage laitier." }),
    parcelle({ operation: 'location', titre: 'Pâturage à louer, 12 hectares, avec point d\'eau', tarifs_location: loc([1, 'saison', 480], [1, 'annee', 850]), devise: 'USD', territoire: 'Masisi', adresse: 'Environs de Kitchanga', superficie_ha: 12, cultures: c('paturage*'), details: { acces_eau: 'riviere', acces_route: 'moto', type_sol: 'volcanique', titre_parcelle: 'coutumier' }, photos: ['paturage4', 'paturage3'], texte: 'Capacité de 20 à 25 vaches. Limites marquées par des haies.' }),
    parcelle({ operation: 'vente', titre: 'Plantation de thé en production, 6 hectares', prix: 27000, devise: 'USD', negociable: true, territoire: 'Lubero', adresse: 'Environs de Butuhe', superficie_ha: 6, cultures: c('the*'), details: { acces_eau: 'pluie', acces_route: 'camion', type_sol: 'argileux', titre_parcelle: 'certificat' }, photos: ['the1', 'the2'], texte: 'Théiers adultes, entretenus et récoltés régulièrement. Chemin praticable par camion jusqu\'à la parcelle.' }),
    parcelle({ operation: 'vente', titre: 'Champ de café arabica, 1,5 hectare', prix: 5400, devise: 'USD', territoire: 'Rutshuru', adresse: 'Environs de Jomba', superficie_ha: 1.5, cultures: c('cafe*', 'haricot'), details: { acces_eau: 'pluie', acces_route: 'moto', type_sol: 'volcanique', titre_parcelle: 'contrat' }, photos: ['cafe'], texte: 'Caféiers en pleine production. Haricot possible entre les lignes.' }),
    parcelle({ operation: 'location', titre: 'Terrain plat pour le maïs, 3 hectares', tarifs_location: loc([1, 'saison', 420000], [2, 'saison', 780000]), devise: 'CDF', negociable: true, territoire: 'Rutshuru', adresse: 'Environs de Kiwanja', superficie_ha: 3, cultures: c('mais*', 'soja', 'haricot*'), details: { acces_eau: 'riviere', acces_route: 'camion', type_sol: 'limoneux', titre_parcelle: 'contrat' }, photos: ['mais'], texte: 'Terrain déjà labouré la saison dernière. Accès facile pour charger la récolte.' }),
    parcelle({ operation: 'location', titre: 'Parcelle de pomme de terre près de Goma, 80 ares', tarifs_location: loc([1, 'saison', 160], [1, 'annee', 290]), devise: 'USD', territoire: 'Nyiragongo', adresse: 'Environs de Kibumba', superficie_ha: 0.8, cultures: c('patate*', 'maraichage'), details: { acces_eau: 'pluie', acces_route: 'bitumee', type_sol: 'volcanique', titre_parcelle: 'coutumier' }, photos: ['pdt'], texte: 'Terre volcanique, à quelques minutes de la route bitumée.' }),
    parcelle({ operation: 'vente', titre: 'Bananeraie de 2 hectares au bord de la route', prix: 7800, devise: 'USD', negociable: true, territoire: 'Kalehe', adresse: 'Environs de Minova', superficie_ha: 2, cultures: c('banane*', 'manioc'), details: { acces_eau: 'source', acces_route: 'bitumee', type_sol: 'argileux', titre_parcelle: 'certificat' }, photos: ['bananeraie1', 'bananeraie2'], texte: 'Bananiers bien entretenus, récolte toute l\'année.' }),
    materiel({ operation: 'location', titre: 'Tracteur avec chauffeur pour le labour', tarifs_location: loc([1, 'heure', 35], [1, 'jour', 220], [1, 'semaine', 1200]), devise: 'USD', territoire: 'Rutshuru', adresse: 'Rutshuru centre', categorie_materiel: 'tracteur', details: { etat: 'bon', avec_operateur: true, carburant_inclus: false, livraison_possible: true }, photos: ['tracteur'], texte: 'Labour et hersage. Réservez une semaine à l\'avance en début de saison.' }),
    materiel({ operation: 'vente', titre: 'Motoculteur à essence, peu utilisé', prix: 1450, devise: 'USD', negociable: true, territoire: 'Nyiragongo', adresse: 'Kanyarucinya', categorie_materiel: 'motoculteur', details: { annee: 2023, etat: 'bon', quantite: 1, livraison_possible: true }, photos: ['motoculteur'], texte: 'Démarre au premier coup. Vendu avec ses outils de travail du sol.' }),
    materiel({ operation: 'location', titre: 'Motoculteur avec remorque pour transporter la récolte', tarifs_location: loc([1, 'jour', 110000], [1, 'semaine', 600000]), devise: 'CDF', territoire: 'Masisi', adresse: 'Sake', categorie_materiel: 'transport', details: { etat: 'bon', avec_operateur: true, carburant_inclus: true, livraison_possible: false }, photos: ['remorque'], texte: 'Jusqu\'à 800 kg par voyage. Passe sur les pistes étroites.' }),
    materiel({ operation: 'vente', titre: 'Cultivateur porté à dents pour tracteur', prix: 680, devise: 'USD', territoire: 'Lubero', adresse: 'Lubero centre', categorie_materiel: 'charrue', details: { etat: 'usage', quantite: 1, livraison_possible: false }, photos: ['cultivateur'], texte: 'Attelage trois points. Structure solide, quelques dents à remplacer.' }),
    materiel({ operation: 'vente', titre: 'Pulvérisateur à dos à moteur, 20 litres', prix: 185, devise: 'USD', territoire: 'Beni', adresse: 'Oicha', categorie_materiel: 'pulverisateur', details: { etat: 'neuf', quantite: 6, livraison_possible: true }, photos: ['pulverisateur'], texte: 'Neufs, avec lance réglable. Prix à l\'unité.' }),
    materiel({ operation: 'location', titre: 'Tables de séchage pour le café', tarifs_location: loc([1, 'mois', 45], [1, 'saison', 160]), devise: 'USD', territoire: 'Kabare', adresse: 'Katana', categorie_materiel: 'stockage', details: { etat: 'bon', quantite: 10, livraison_possible: false }, photos: ['sechoir'], texte: 'Dix tables surélevées avec filet. Prix par table.' }),
    materiel({ operation: 'vente', titre: 'Lot de 40 houes pour coopérative', prix: 240, devise: 'USD', territoire: 'Walikale', adresse: 'Walikale centre', categorie_materiel: 'outils', details: { etat: 'neuf', quantite: 40, livraison_possible: true }, photos: ['houe1', 'houe2'], texte: 'Manches en bois dur.', etat: 'conclue' }),
    parcelle({ operation: 'vente', titre: 'Champ de café et de bananiers, 1 hectare', prix: 3900, devise: 'USD', territoire: 'Beni', adresse: 'Environs de Mavivi', superficie_ha: 1, cultures: c('cafe', 'banane*'), details: { acces_eau: 'pluie', acces_route: 'moto', type_sol: 'argileux', titre_parcelle: 'coutumier' }, photos: ['cafebanane'], texte: 'Cultures associées, à côté du village.', etat: 'expiree' }),
    materiel({ operation: 'vente', titre: 'Ancienne charrue à disques à réparer', prix: 150, devise: 'USD', territoire: 'Rutshuru', adresse: 'Kiwanja', categorie_materiel: 'charrue', details: { etat: 'a_reparer', quantite: 1 }, photos: ['charrue'], texte: 'Trois disques, à remettre en état.', etat: 'suspendue' }),
];

function ligne(a, i, lieux) {
    const { photos, texte, etat, territoire, ...reste } = a;
    const lieu = lieux.get(territoire);
    if (!lieu) throw new Error(`Territoire introuvable : ${territoire}`);
    const credits = [...new Set(photos.map((p) => PHOTOS[p][1]))].join(' ; ');
    const description = `${texte}\n\nAnnonce de démonstration : ce bien n'est pas réellement proposé.\nPhotos d'illustration : ${credits} (Wikimedia Commons).`;
    const { erreur, champs } = normaliserAnnonce({ ...reste, titre: `[TEST] ${a.titre}`, description, id_province: lieu.idprovince, id_territoire: lieu.id, phone_contact: SERVICE_CLIENT });
    if (erreur) throw new Error(`${a.titre} : ${erreur}`);
    if ((a.cultures || []).length !== (champs.cultures || []).length) throw new Error(`${a.titre} : culture inconnue`);
    const publication = new Date(Date.now() - (i * 7 + 2) * 3600 * 1000 - (etat === 'expiree' ? 40 * JOUR : 0));
    return {
        ...champs, reference: `TEST-AN-${String(i + 1).padStart(3, '0')}`, images: photos.map((p) => `__assets/as_assets/${fichier(p)}`),
        statut: etat === 'suspendue' ? 'suspendue' : 'publiee', motif_suspension: etat === 'suspendue' ? 'Exemple de suspension (donnée de test).' : null, conclue: etat === 'conclue' ? 1 : 0,
        date_publication: publication, date_expiration: new Date(Date.now() + (etat === 'expiree' ? -10 : 30) * JOUR), deletedAt: null,
    };
}
const valeur = (v) => (v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : typeof v === 'boolean' ? Number(v) : v);

(async () => {
    const retirer = process.argv.includes('--retirer');
    if (!retirer) await telechargerPhotos();
    const db = await mysql.createConnection({ host: DB_HOST, port: parseInt(DB_PORT, 10), user: DB_USER, password: DB_PASSWORD, database: DB_NAME, charset: 'utf8mb4', timezone: 'Z' });
    await db.beginTransaction();
    try {
        if (retirer) {
            const [a] = await db.execute("DELETE FROM __tbl_ecom_annonces WHERE reference LIKE 'TEST-AN-%'");
            const [b] = await db.execute('DELETE FROM __tbl_ecom_annonceurs WHERE email = ? AND id_user IS NULL AND id NOT IN (SELECT id_annonceur FROM __tbl_ecom_annonces)', [ANNONCEUR.email]);
            console.log(`Retiré : ${a.affectedRows} annonce(s) et ${b.affectedRows} annonceur de démonstration.`);
        } else {
            const [territoires] = await db.execute('SELECT id, territoire, idprovince FROM __tbl_ecom_territoires');
            const lieux = new Map(territoires.map((t) => [t.territoire, t]));
            const lignes = ANNONCES.map((a, i) => ligne(a, i, lieux));
            const now = new Date();
            let [[annonceur]] = await db.execute('SELECT id FROM __tbl_ecom_annonceurs WHERE email = ?', [ANNONCEUR.email]);
            if (!annonceur) {
                const [r] = await db.execute("INSERT INTO __tbl_ecom_annonceurs (nom, phone, email, adresse, activite, statut, date_traitement, createdAt, updatedAt) VALUES (?, ?, ?, 'Goma', 'Données de démonstration : parcelles et matériel agricole.', 'active', ?, ?, ?)", [ANNONCEUR.nom, SERVICE_CLIENT, ANNONCEUR.email, now, now, now]);
                annonceur = { id: r.insertId };
            }
            let ajoutees = 0, relancees = 0;
            for (const l of lignes) {
                const champs = { ...l, id_annonceur: annonceur.id, updatedAt: now };
                const [[deja]] = await db.execute('SELECT id FROM __tbl_ecom_annonces WHERE reference = ?', [l.reference]);
                if (!deja) champs.createdAt = now;
                const cles = Object.keys(champs), v = cles.map((k) => valeur(champs[k]));
                if (deja) { await db.execute(`UPDATE __tbl_ecom_annonces SET ${cles.map((k) => `\`${k}\` = ?`).join(', ')} WHERE id = ?`, [...v, deja.id]); relancees++; }
                else { await db.execute(`INSERT INTO __tbl_ecom_annonces (${cles.map((k) => `\`${k}\``).join(', ')}) VALUES (${cles.map(() => '?').join(', ')})`, v); ajoutees++; }
            }
            console.log(`Annonces de démonstration : ${ajoutees} ajoutée(s), ${relancees} remise(s) à jour, ${ANNONCES.filter((a) => !a.etat).length} visibles sur le site.`);
        }
        await db.commit();
        if (retirer) Object.keys(PHOTOS).forEach((cle) => fs.rmSync(path.join(DOSSIER_IMAGES, fichier(cle)), { force: true }));
    } catch (e) { await db.rollback(); throw e; }
    await db.end();
})().catch((e) => { console.error('Échec, rien n\'a été modifié :', e.message); process.exit(1); });
