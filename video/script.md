# HewAgri AI — « Cultiver, vendre, financer. »

Vidéo explicative en motion design 2D · **1 min 57 s (117 s)** · 1920 × 1080 · 30 i/s · français.
Une histoire vraie incarnée par trois productrices de RDC :

| Personnage | Culture | Signes visuels |
|---|---|---|
| **Amina** | Maïs | foulard or, robe wax vert forêt à motifs or, épis de maïs |
| **Espérance** | Café | foulard rouge cerise, robe wax brun café à motifs ambre, cerises de café |
| **Nadine** | Cacao | foulard violet, robe wax brun cacao, boucles d'oreilles dorées, cabosses de cacao |

**Palette** : vert forêt `#1F6B45`, ambre `#E8A33D`, or récolte `#F2C14E`, brun café `#6B3E26`, brun cacao `#9A4E24`, bleu banque `#1E4E8C`, fond crème `#FBF5E9`.
**Typographie** : Nunito (900 pour les titres, 700 pour les sous-titres).
**Éléments permanents** :
- une barre de chapitres en haut (5 étapes, progression animée) ;
- les sous-titres synchronisés en bas ;
- le filigrane « HewAgri AI ».

**Musique** : composition originale d'inspiration africaine (kalimba, djembé, shaker, basse façon marimba), générée par `scripts/musique.py`. Elle suit l'arc de l'histoire : intro chaleureuse → tension en mineur → groove qui monte → cassure « intermédiaires » → groove complet → envol → finale lumineuse.

**Voix off** : 251 mots, débit de 2,3 à 2,6 mots/s par réplique (≈ 2,15 mots/s en moyenne avec les respirations). Le texte ci-dessous est la référence de l'enregistrement ; les sous-titres en sont la copie exacte (`src/timeline.ts`).

---

## Scène 1 — Une histoire vraie, trois visages, un même défi (0:00 – 0:21)

| Timecode | Voix off | À l'écran | Texte à l'écran |
|---|---|---|---|
| 0:00.8 – 0:06.6 | Amina cultive le maïs, Espérance le café, Nadine le cacao. Ici, en RDC. | Ciel clair, collines, sol labouré. Les trois femmes apparaissent l'une après l'autre (0:00.9 / 0:02.6 / 0:04.3), font un signe de la main ; leurs cultures poussent autour d'elles. Étiquette nom + culture au-dessus de chacune. | « Une histoire vraie, en RDC » |
| 0:06.9 – 0:12.0 | Mais le climat a changé : les pluies arrivent trop tôt… ou trop tard. | Le ciel vire au gris, nuages d'orage, pluie battante, éclair (flash blanc). Puis canicule : ciel ocre, soleil orange, sol craquelé, plants fanés. Visages inquiets. | « Un climat imprévisible » |
| 0:12.3 – 0:17.0 | Quand planter ? Où ? Comment ? Quelle semence pour leur sol ? | Bulles de questions au-dessus des trois femmes. | « Quand planter ? » · « Où ? » · « Comment ? » · « Quelle semence ? » |
| 0:17.3 – 0:20.7 | Résultat : plus de 60 % de pertes. | Fond assombri. Carte centrale : compteur 0 → **−60 %**, histogramme « rendement restant » par culture qui s'effondre. | « −60 % » · « Pertes de rendement » |

## Scène 2 — HewAgri AI & alertes au quotidien (0:21 – 0:51)

| Timecode | Voix off | À l'écran | Texte à l'écran |
|---|---|---|---|
| 0:21.4 – 0:26.4 | Toutes les trois s'inscrivent sur le POS HewAgri de leur coopérative. | Bâtiment « Coopérative ». Tablette « HewAgri POS · Inscription membre » : trois fiches s'ajoutent (Amina, Espérance, Nadine) avec coche verte. Les trois femmes attendent à droite. | « Inscription au POS » |
| 0:26.7 – 0:31.4 | Chaque champ est tracé au GPS, et l'abonnement mensuel est activé. | Vue satellite stylisée : les trois champs se dessinent en polygones GPS (sommets, tracé blanc, remplissage couleur culture), avec surface (1,2 ha / 0,8 ha / 1,5 ha) et coordonnées GPS. Badge « Abonnement mensuel actif ✓ ». | « Chaque champ cartographié » |
| 0:31.7 – 0:36.6 | Matin et soir, une alerte arrive par SMS ou WhatsApp, dans leur langue. | Carte « Deux alertes par jour » : soleil 06:00 → lune 18:00. Icônes WhatsApp et SMS (« même sans smartphone »). Puces langues : Swahili, Lingala, Kikongo, Tshiluba, Français. | « Dans leur langue » |
| 0:36.9 – 0:42.4 | Pour Amina : « Demain, semez le maïs avec la variété adaptée à votre zone. » | Amina, téléphone en main. Écran WhatsApp « HewAgri AI » : conseil de semis (+ traduction swahili), « Pluie utile demain · Sol prêt à semer ». Carte « Recommandation IA » : date de semis, variété, zone, pluie à 72 h. Le maïs pousse. | « Semer au bon moment » |
| 0:42.7 – 0:48.2 | Pour Espérance et Nadine : « Pas de pulvérisation aujourd'hui, pluie prévue dans 30 minutes. » | Espérance (café) et Nadine (cacao), téléphones en main ; nuage de pluie qui approche. Grand SMS : message + compte à rebours 30 → 20 min + pulvérisateur barré + puces Café / Cacao. | « Protéger chaque traitement » |
| 0:48.5 – 0:50.7 | Et les récoltes reviennent, abondantes. | Plein soleil : rangées de maïs, caféiers chargés de cerises, cacaoyers couverts de cabosses. Les trois femmes rayonnantes, bras levés. | « Récoltes abondantes » |

## Scène 3 — Fin des intermédiaires, coopérative & carte PVC/NFC (0:51 – 1:13)

| Timecode | Voix off | À l'écran | Texte à l'écran |
|---|---|---|---|
| 0:51.3 – 0:55.4 | Mais au marché, les intermédiaires imposent des prix trop bas. | Étal de marché ; l'intermédiaire (chapeau, sourire rusé) tend la main, étiquette « Prix proposé −40 % » qui se balance. Les trois femmes, inquiètes, avec leurs sacs. | « Des prix imposés » |
| 0:55.6 – 0:59.0 | Alors elles vendent ensemble, via leur coopérative digitalisée. | Les trois femmes convergent vers la coopérative, bras levés. Badge « 100 % digitalisée ». | « Vendre ensemble » |
| 0:59.2 – 1:02.7 | Chacune reçoit sa carte NFC, avec un QR code. | Trois cartes membres PVC (logo, nom, culture, n° HWG-KV-0041/42/43, QR, puce, ondes NFC) arrivent en éventail. Coches : Puce NFC · QR code · Identité membre. | « Une carte par membre » |
| 1:02.9 – 1:07.9 | À chaque apport, la carte est scannée et le lot stocké en entrepôt. | Trois apports successifs (maïs, café, cacao) : la carte vole vers le POS (ondes NFC), « carte lue ✓ », pesée 0 → 50 / 30 / 40 kg, le sac part dans « Entrepôt Coop. », le compteur de stock monte. | « Scanné, pesé, stocké » |
| 1:08.1 – 1:12.4 | Le POS imprime un reçu QR pour réclamer le paiement. | Le POS imprime un reçu « Reçu d'apport » (membre, lot, entrepôt, QR « Scanner pour réclamer le paiement »). Puces : Traçabilité du lot · Paiement réclamable · Zéro papier perdu. | « Un reçu QR sécurisé » |

## Scène 4 — Marketplace, transport & Mobile Money (1:13 – 1:36)

| Timecode | Voix off | À l'écran | Texte à l'écran |
|---|---|---|---|
| 1:13.4 – 1:17.4 | Les stocks réunis sont mis en ligne sur la marketplace. | Ordinateur « HewAgri Marketplace · En ligne » : trois fiches produit (Maïs 12 t, Café 4,2 t, Cacao 6,5 t, prix au kg), le curseur clique « Commander » sur le café. | « Stocks réunis, en ligne » |
| 1:17.6 – 1:21.0 | Les acheteurs commandent et paient par Mobile Money. | L'acheteur, téléphone « Mobile Money » : commande Café 500 kg, 1 900 $, « Payer » → « Payé ✓ », « Fonds sécurisés par HewAgri ». Puces M-Pesa · Orange Money · Airtel Money. | « Paiement Mobile Money » |
| 1:21.2 – 1:25.2 | Un transporteur partenaire récupère les sacs au point de collecte. | Route : « Point de collecte » (coopérative) → camion « HewAgri · Transporteur partenaire » chargé de sacs → « Entrepôt HewAgri ». Carte de suivi « Trajet Beni → Goma » 0 → 100 %. | « Transporteur partenaire » |
| 1:25.4 – 1:30.0 | Après le contrôle qualité à l'entrepôt HewAgri, la coopérative est payée… | Fiche « Contrôle qualité » : Poids · Humidité · Calibre · Traçabilité cochés → « Qualité validée ». Flux Mobile Money : Acheteur → HewAgri → Coopérative (pièces animées). | « Chacune est payée » |
| 1:30.2 – 1:33.0 | … et elle paie Amina, Espérance et Nadine. | Trois flèches partent de la coopérative vers Amina, Espérance et Nadine, qui lèvent le bras. | « Mobile Money » |
| 1:33.2 – 1:35.8 | L'acheteur est prévenu : retrait ou livraison. | Téléphone de l'acheteur, WhatsApp « Commande prête ✓ · Contrôle qualité OK · Retrait : Entrepôt Goma ou livraison » + QR de retrait. Puces Retrait / Livraison. | « Retrait ou livraison » |

## Scène 5 — Passeport de données & crédit scoring (1:36 – 1:57)

| Timecode | Voix off | À l'écran | Texte à l'écran |
|---|---|---|---|
| 1:36.4 – 1:40.2 | Avec leur coopérative, elles se rendent ensuite à la banque. | Façade « Banque ». Le représentant de la coopérative et les trois femmes avancent ensemble. | « Banque partenaire » |
| 1:40.5 – 1:45.6 | Le conseiller scanne leur carte : ventes, dépenses, volumes, trésorerie, tout est là. | Le conseiller (costume, lunettes) scanne la carte (faisceau rouge). Tableau de bord « Passeport de données » : 4 indicateurs (ventes 12 mois, dépenses, cash-flow net, volumes livrés), barres de volumes par culture, courbe de trésorerie sur 12 mois. Mention « Données d'illustration ». | — |
| 1:45.9 – 1:49.4 | Leur historique devient un score de crédit fiable. | Indicateurs cochés (ventes régulières, historique 24 mois, 0 impayé). Jauge de score 300 → **782 / 850**, badge « Risque faible ». | « Score de crédit » |
| 1:49.7 – 1:51.4 | Crédit approuvé ! | Tampon « CRÉDIT APPROUVÉ » qui s'écrase sur le tableau de bord + confettis. | « CRÉDIT APPROUVÉ » |
| 1:52.4 – 1:56.4 | HewAgri AI. Cultiver, vendre, financer. | Outro : halo blanc, logo HewAgri, « HewAgri AI », signature « Cultiver, vendre, financer. » (vert / ambre / bleu), icônes maïs · café · cacao. Fondu musical final. | « HewAgri AI » · « Cultiver, vendre, financer. » |

---

## Notes de réalisation

- **Chiffres affichés** : surfaces, stocks, prix, montants et score sont des **valeurs d'illustration** (signalées à l'écran sur le tableau de bord). Ils se modifient dans `src/Scenes.tsx`.
- **Enregistrer la voix off** : lire le texte ci-dessus, réplique par réplique, en respectant les timecodes. Déposer le fichier dans `public/voix-off.m4a` (voir README).
- **Modifier le minutage** : tout est dans `src/timeline.ts`. Le rendu refuse toute durée supérieure à 120 s.
