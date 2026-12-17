/**
 * Catalogue commercial des produits du seed (données de démonstration).
 *
 * - prix_unite : prix producteur indicatif en CDF par unité de base du produit
 *   (kg, litre…). Pour un produit vendu au sac, le prix d'offre est
 *   prix_unite × contenance du sac. Ce sont des ORDRES DE GRANDEUR de marché
 *   (Kivu), pas des cours officiels.
 * - sac_kg : contenance du sac bande rouge POUR CE PRODUIT. Renseignée
 *   uniquement quand la valeur est connue de l'équipe (pomme de terre 170 kg,
 *   haricots 200 kg) ; les autres produits restent vendus à l'unité de base.
 * - image : photo réelle sous licence libre (Wikimedia Commons), créditée dans
 *   la fiche technique (caracteristiques.libres « Crédit photo »).
 */

export const SAC_BANDE_ROUGE = {
    nom: 'Sac bande rouge',
    type: 'sac',
    repere: 'Bande rouge',
    couleur: '#c62828',
    capacite_kg: 170,
    description: 'Sac de référence : 170 kg de pommes de terre. La contenance réelle se règle par produit.',
    ordre: 1,
}

export interface FicheCatalogue {
    prix_unite: number
    sac_kg?: number
    qte_min_commande?: number
    image?: string
    credit_image?: string
    variete?: string
    origine?: string
    qualite?: string
    conservation?: string
}

export const CATALOGUE: Record<string, FicheCatalogue> = {
    // CÉRÉALES
    'Maïs grain blanc': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/Liat_Portal_for_Foodie_Disorder_-_Fresh_Corn_on_the_Cob.jpg/960px-Liat_Portal_for_Foodie_Disorder_-_Fresh_Corn_on_the_Cob.jpg', credit_image: 'HaJunkiyada — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 1200, variete: 'Maïs blanc local', origine: 'Nord-Kivu (Rutshuru)', qualite: 'Grain sec, humidité ≤ 13 %', conservation: 'Au sec, sur palettes, à l\'abri des charançons' },
    'Maïs grain jaune': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Mais.jpg/960px-Mais.jpg', credit_image: 'Decius — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 1250, variete: 'Maïs jaune', origine: 'Sud-Kivu (Ruzizi)', qualite: 'Grain sec, humidité ≤ 13 %', conservation: 'Au sec, sur palettes' },
    'Riz paddy long grain': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fc/Ripening_rice_plants_in_paddy_field%2C_Indonesia.jpg/960px-Ripening_rice_plants_in_paddy_field%2C_Indonesia.jpg', credit_image: 'Undeka 11 — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 1500, variete: 'Long grain', origine: 'Plaine de la Ruzizi', qualite: 'Paddy non décortiqué, propre', conservation: 'Au sec, ventilé' },
    'Riz blanc parfumé': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Uncooked_ST25_rice_on_bamboo_surface.jpg/960px-Uncooked_ST25_rice_on_bamboo_surface.jpg', credit_image: 'VinhNguyen.1257 — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 3500, variete: 'Parfumé', origine: 'Plaine de la Ruzizi', qualite: 'Décortiqué, trié, ≤ 5 % de brisures', conservation: 'Au sec, sacs fermés' },
    'Sorgho blanc': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/dc/A_plate_of_sorghum_grain.jpg/960px-A_plate_of_sorghum_grain.jpg', credit_image: 'Salil Kumar Mukherjee — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 1300, variete: 'Sorgho blanc', origine: 'Nord-Kivu', qualite: 'Grain sec et vanné', conservation: 'Au sec' },
    'Mil perle': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e8/Food_grain_pearl_millet_1.jpg/960px-Food_grain_pearl_millet_1.jpg', credit_image: 'Sengai Podhuvan — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 1600, variete: 'Mil perle', origine: 'Ituri', qualite: 'Grain sec et vanné', conservation: 'Au sec' },
    // LÉGUMINEUSES
    'Haricot rouge sec': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/62/Red_kidney_beans_2024-11-27.jpg/960px-Red_kidney_beans_2024-11-27.jpg', credit_image: 'Bean appreciator — CC0, via Wikimedia Commons', prix_unite: 3000, sac_kg: 200, variete: 'Haricot rouge', origine: 'Nord-Kivu (Masisi)', qualite: 'Grain sec, trié, humidité ≤ 14 %', conservation: 'Au sec, traité contre les bruches' },
    'Haricot blanc sec': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/93/Phaseolus_vulgaris_white_beans%2C_witte_boon.jpg/960px-Phaseolus_vulgaris_white_beans%2C_witte_boon.jpg', credit_image: 'Rasbak — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 3200, sac_kg: 200, variete: 'Haricot blanc', origine: 'Sud-Kivu (Kabare)', qualite: 'Grain sec, trié', conservation: 'Au sec, traité contre les bruches' },
    'Graines de soja': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/62/Multi_colored_soybeans.jpg/960px-Multi_colored_soybeans.jpg', credit_image: 'Scott Bauer, U.S. Department of Agriculture — Public domain, via Wikimedia Commons', prix_unite: 2200, variete: 'Soja', origine: 'Nord-Kivu', qualite: 'Graines sèches, triées', conservation: 'Au sec' },
    'Arachide décortiquée': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fb/Peanuts_%28Arachis_hypogaea%29_-_in_shell%2C_shell_cracked_open%2C_shelled%2C_peeled.jpg/960px-Peanuts_%28Arachis_hypogaea%29_-_in_shell%2C_shell_cracked_open%2C_shelled%2C_peeled.jpg', credit_image: 'Ivar Leidus — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 4500, variete: 'Arachide rouge', origine: 'Ituri', qualite: 'Décortiquée, triée, sans moisissure', conservation: 'Au frais et au sec (risque d\'aflatoxines)' },
    'Arachide en coque': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/Roasted_Peanuts_with_shell.jpg/960px-Roasted_Peanuts_with_shell.jpg', credit_image: 'Sanjay Acharya — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 2500, variete: 'Arachide en coque', origine: 'Ituri', qualite: 'Coques sèches', conservation: 'Au sec' },
    'Niébé (haricot à œil noir)': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d0/BlackEyedPeas.JPG/960px-BlackEyedPeas.JPG', credit_image: 'Toby Hudson — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 2800, sac_kg: 200, variete: 'Niébé', origine: 'Nord-Kivu', qualite: 'Grain sec, trié', conservation: 'Au sec, traité contre les bruches' },
    // TUBERCULES
    'Manioc frais': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Cassava_tubers_being_cleaned.jpg/960px-Cassava_tubers_being_cleaned.jpg', credit_image: 'BishopNana — CC BY 4.0, via Wikimedia Commons', prix_unite: 600, variete: 'Manioc doux', origine: 'Nord-Kivu (Beni)', qualite: 'Racines fraîches, récolte < 48 h', conservation: 'À vendre sous 2 à 3 jours' },
    'Pomme de terre de table': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Patates.jpg/960px-Patates.jpg', credit_image: 'Scott Bauer, USDA ARS — Public domain, via Wikimedia Commons', prix_unite: 1200, sac_kg: 170, variete: 'Kinigi', origine: 'Nord-Kivu (Rutshuru, Masisi)', qualite: 'Calibre moyen, sans germes', conservation: 'Au frais, à l\'obscurité, ventilé' },
    'Patate douce chair orange': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/An_image_of_peeled_orange_fleshed_sweet_potatoe.jpg/960px-An_image_of_peeled_orange_fleshed_sweet_potatoe.jpg', credit_image: 'Advent Favour — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 900, variete: 'Chair orange', origine: 'Sud-Kivu', qualite: 'Tubercules sains', conservation: 'Au frais et ventilé' },
    'Igname blanche': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/Yam_at_monday_market_kaduna_state_01.jpg/960px-Yam_at_monday_market_kaduna_state_01.jpg', credit_image: 'Dorcas Atule — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 1500, variete: 'Igname blanche', origine: 'Ituri', qualite: 'Tubercules entiers', conservation: 'Au frais et ventilé' },
    // FRUITS & LÉGUMES
    'Carottes fraîches': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Bunch_of_carrots.jpg/960px-Bunch_of_carrots.jpg', credit_image: 'BazzaDaRambler — CC BY 2.0, via Wikimedia Commons', prix_unite: 1500, origine: 'Nord-Kivu (Rutshuru)', qualite: 'Fraîches, calibrées', conservation: 'Au frais' },
    'Banane plantain verte': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Green_Plantains_%28Unsplash%29.jpg/960px-Green_Plantains_%28Unsplash%29.jpg', credit_image: 'Henry Doe henrydoe — CC0, via Wikimedia Commons', prix_unite: 1000, origine: 'Nord-Kivu (Beni)', qualite: 'Régimes verts', conservation: 'Température ambiante' },
    'Banane douce (dessert)': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Bunch_of_bananas_on_sale.jpg/960px-Bunch_of_bananas_on_sale.jpg', credit_image: 'Wilfredo Rodríguez (Wilfredor) — CC0, via Wikimedia Commons', prix_unite: 1200, origine: 'Nord-Kivu', qualite: 'Mûrissement contrôlé', conservation: 'Température ambiante' },
    'Ananas Cayenne': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/%E0%B4%95%E0%B5%88%E0%B4%A4%E0%B4%9A%E0%B5%8D%E0%B4%9A%E0%B4%95%E0%B5%8D%E0%B4%95.jpg/960px-%E0%B4%95%E0%B5%88%E0%B4%A4%E0%B4%9A%E0%B5%8D%E0%B4%9A%E0%B4%95%E0%B5%8D%E0%B4%95.jpg', credit_image: 'Suniltg at Malayalam Wikipedia — CC BY 3.0, via Wikimedia Commons', prix_unite: 1500, variete: 'Cayenne lisse', origine: 'Nord-Kivu', qualite: 'Fruits mûrs', conservation: 'Température ambiante, 5 jours' },
    'Mangue Kent': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Mangos_-_single_and_halved.jpg/960px-Mangos_-_single_and_halved.jpg', credit_image: 'Ivar Leidus — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 2000, variete: 'Kent', origine: 'Ituri', qualite: 'Fruits mûrs à point', conservation: 'Température ambiante' },
    'Avocat Hass': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c9/Avocado_Hass_-_single_and_halved.jpg/960px-Avocado_Hass_-_single_and_halved.jpg', credit_image: 'Ivar Leidus — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 2000, variete: 'Hass', origine: 'Sud-Kivu', qualite: 'Fruits fermes', conservation: 'Température ambiante puis frais' },
    'Papaye solo': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/09/Papaya_-_longitudinal_section.jpg/960px-Papaya_-_longitudinal_section.jpg', credit_image: 'Ivar Leidus — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 1200, variete: 'Solo', origine: 'Nord-Kivu', qualite: 'Fruits mûrs', conservation: 'Au frais' },
    'Oranges douces': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/Oranges_-_whole-halved-segment.jpg/960px-Oranges_-_whole-halved-segment.jpg', credit_image: 'Ivar Leidus — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 1500, origine: 'Sud-Kivu', qualite: 'Fruits juteux', conservation: 'Au frais' },
    'Tomates rondes': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Tomato_je.jpg/960px-Tomato_je.jpg', credit_image: 'Softeis — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 2000, origine: 'Nord-Kivu (Rutshuru)', qualite: 'Fermes, calibrées', conservation: 'Au frais, 1 semaine' },
    'Tomates cerises': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/39/Cherry-Tomatoes-in-Pack.jpg/960px-Cherry-Tomatoes-in-Pack.jpg', credit_image: 'Evan-Amos — CC0, via Wikimedia Commons', prix_unite: 4000, origine: 'Nord-Kivu', qualite: 'Calibrées', conservation: 'Au frais' },
    'Chou pommé blanc': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/Cabbages_-_Harbourside_Market%2C_Wellington%2C_New_Zealand_-_DSC09800.jpg/960px-Cabbages_-_Harbourside_Market%2C_Wellington%2C_New_Zealand_-_DSC09800.jpg', credit_image: 'Daderot — CC0, via Wikimedia Commons', prix_unite: 800, origine: 'Nord-Kivu (Masisi)', qualite: 'Pommes serrées', conservation: 'Au frais' },
    'Oignons jaunes': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Mixed_onions.jpg/960px-Mixed_onions.jpg', credit_image: 'Colin — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 2500, origine: 'Nord-Kivu', qualite: 'Bulbes secs', conservation: 'Au sec et ventilé' },
    'Amarante (Lengalenga) fraîche': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/98/Starr_040527-9001_Amaranthus_dubius.jpg/960px-Starr_040527-9001_Amaranthus_dubius.jpg', credit_image: 'Forest & Kim Starr — CC BY 3.0, via Wikimedia Commons', prix_unite: 1500, origine: 'Nord-Kivu (Goma)', qualite: 'Feuilles fraîches', conservation: 'À vendre dans la journée' },
    'Poivrons rouges': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5c/Red_bell_pepper.jpg/960px-Red_bell_pepper.jpg', credit_image: 'AntanO — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 4000, origine: 'Nord-Kivu', qualite: 'Fermes, brillants', conservation: 'Au frais' },
    // CULTURES DE RENTE
    'Café Arabica lavé (grains verts)': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/10/Green_Coffee_Beans_%284075921494%29.jpg/960px-Green_Coffee_Beans_%284075921494%29.jpg', credit_image: 'Michael Allen Smith@INeedCoffee from Seattle, USA — CC BY-SA 2.0, via Wikimedia Commons', prix_unite: 12000, variete: 'Arabica (Bourbon)', origine: 'Sud-Kivu (Kalehe, Idjwi)', qualite: 'Lavé, grade A', conservation: 'Au sec, sacs jute' },
    'Café Robusta lavé (grains verts)': { image: 'https://upload.wikimedia.org/wikipedia/commons/9/90/Raw_coffee_beans.jpg', credit_image: 'Kızıldeniz — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 8000, variete: 'Robusta', origine: 'Nord-Kivu (Beni)', qualite: 'Lavé', conservation: 'Au sec, sacs jute' },
    'Fèves de cacao fermentées': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b4/Cocoa_beans_in_a_sack.jpg/960px-Cocoa_beans_in_a_sack.jpg', credit_image: 'Ei\'eke — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 9000, origine: 'Nord-Kivu (Beni, Mutwanga)', qualite: 'Fermentées et séchées', conservation: 'Au sec, sacs jute' },
    'Thé noir en vrac': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Ceylon-lumbini.jpg/960px-Ceylon-lumbini.jpg', credit_image: 'Oraola — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 10000, origine: 'Sud-Kivu', qualite: 'Feuilles entières', conservation: 'Au sec, à l\'abri de la lumière' },
    'Gousses de vanille noire': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/06/Vanilla_6beans_%28rot._90_deg.%29.JPG/960px-Vanilla_6beans_%28rot._90_deg.%29.JPG', credit_image: 'B.navez (œuvre dérivée) — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 300000, origine: 'Nord-Kivu (Beni)', qualite: 'Gousses noires, souples', conservation: 'Boîte hermétique' },
    // ÉPICES
    'Gingembre frais': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/Ginger_rhizomes.jpg/960px-Ginger_rhizomes.jpg', credit_image: 'Judethedeus — CC0, via Wikimedia Commons', prix_unite: 3000, origine: 'Nord-Kivu', qualite: 'Rhizomes frais', conservation: 'Au frais' },
    'Piment fort (oiseau)': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Thai_peppers.jpg/960px-Thai_peppers.jpg', credit_image: 'Daniel Risacher — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 5000, origine: 'Nord-Kivu', qualite: 'Séché', conservation: 'Au sec' },
    'Ail violet': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Garlic_bulbs_and_cloves.jpg/960px-Garlic_bulbs_and_cloves.jpg', credit_image: 'Ivar Leidus — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 6000, origine: 'Nord-Kivu', qualite: 'Bulbes secs', conservation: 'Au sec et ventilé' },
    'Curcuma en poudre': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5b/Curcuma_longa_roots.jpg/960px-Curcuma_longa_roots.jpg', credit_image: 'Simon A. Eugster — CC BY-SA 3.0, via Wikimedia Commons', prix_unite: 8000, origine: 'Sud-Kivu', qualite: 'Poudre fine', conservation: 'Boîte hermétique' },
    // TRANSFORMÉS
    'Farine de manioc (fufu)': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Cassava_on_the_Sawla_market.jpg/960px-Cassava_on_the_Sawla_market.jpg', credit_image: 'CIAT c/o:Neil Palmer — CC BY-SA 2.0, via Wikimedia Commons', prix_unite: 1500, origine: 'Nord-Kivu', qualite: 'Mouture fine', conservation: 'Au sec' },
    'Farine de maïs blanc': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/Shandong_Tai%27an_corn_flour.jpg/960px-Shandong_Tai%27an_corn_flour.jpg', credit_image: 'François Nguyen — CC BY 2.0, via Wikimedia Commons', prix_unite: 1800, origine: 'Nord-Kivu', qualite: 'Mouture fine', conservation: 'Au sec' },
    'Huile de palme rouge': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Palm_oil.jpg/960px-Palm_oil.jpg', credit_image: 'Achim Raschka — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 4000, origine: 'Nord-Kivu (Beni)', qualite: 'Pressée artisanalement', conservation: 'À l\'abri de la lumière' },
    'Miel pur de fleurs': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cc/Runny_hunny.jpg/960px-Runny_hunny.jpg', credit_image: 'Scott Bauer, USDA ARS — Public domain, via Wikimedia Commons', prix_unite: 12000, origine: 'Sud-Kivu', qualite: 'Miel brut filtré', conservation: 'Pot fermé, température ambiante' },
    'Confiture de mangue artisanale': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/21/Fruits_jam_variants.jpg/960px-Fruits_jam_variants.jpg', credit_image: '毒島みるく — CC0, via Wikimedia Commons', prix_unite: 8000, origine: 'Ituri', qualite: 'Artisanale', conservation: 'Au frais après ouverture' },
    'Jus de mangue 100% pur': { image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/af/Mango_fruit_Nam_Dok_Mai.jpg/960px-Mango_fruit_Nam_Dok_Mai.jpg', credit_image: 'Ivar Leidus — CC BY-SA 4.0, via Wikimedia Commons', prix_unite: 5000, origine: 'Ituri', qualite: 'Sans sucre ajouté', conservation: 'Au frais après ouverture' },
}

/** Fiche technique (format validé par controller.produits.ts) à partir du catalogue. */
export const caracteristiquesCatalogue = (f: FicheCatalogue) => {
    const c: any = {}
    for (const k of ['variete', 'origine', 'qualite', 'conservation'] as const) if (f[k]) c[k] = f[k]
    if (f.sac_kg) c.conditionnement = `Sac bande rouge de ${f.sac_kg} kg`
    if (f.credit_image) c.libres = [{ cle: 'Crédit photo', valeur: f.credit_image }]
    return c
}

/** Prix d'offre déterministe (variation ±10 % selon une clé), par unité de vente. */
export const prixOffre = (f: FicheCatalogue, cle: number) => {
    const variation = 0.9 + ((cle * 37) % 21) / 100
    return Math.round((f.prix_unite * (f.sac_kg || 1) * variation) / 10) * 10
}
