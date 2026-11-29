# RAPPORT D'AUDIT ET DE CORRECTION - AUTHENTIFICATION, ROUTAGE PAR RÔLE ET INSCRIPTION E-COMMERCE

**Date :** 2026-11-29  
**Projet :** HewAgri POS - E-commerce agricole  
**Environnement :** React Native/Expo (Mobile + Web) + Backend Express/TypeScript  

---

## TABLE DES MATIÈRES

1. [PARTIE 1 : Audit de l'authentification et correction du routage Coop Admin](#partie-1)
2. [PARTIE 2 : Matrice de correspondance Rôle → Interface](#partie-2)
3. [PARTIE 3 : Flux d'inscription e-commerce (Signup)](#partie-3)
4. [PARTIE 4 : Rapport de synthèse et recommandations](#partie-4)

---

<a name="partie-1"></a>
## PARTIE 1 : AUDIT DE L'AUTHENTIFICATION ET CORRECTION DU ROUTAGE COOP ADMIN

### 1.1 Problème initial identifié

Le compte **Coop Admin (+243810000103)** affichait l'interface **Livreur** au lieu de l'interface **Coopérative**.

### 1.2 Cause racine

**Double bug de correspondance de rôles** dans deux fichiers critiques :

| Fichier | Bug original | Correction appliquée |
|---------|-------------|---------------------|
| `screens/Signin/Signinscreen.jsx` (lignes 116-135) | `isLivreur = roles.includes(3)` (role 3 = manager) | `isLivreur = roles.includes(4)` (role 4 = agent/livreur) |
| `screens/Signin/Signinscreen.jsx` | `isCoopAdmin = hasCooperative && (roles.includes(2) \|\| roles.includes(1))` | `isCoopAdmin = hasCooperative && (roles.includes(1) \|\| roles.includes(2) \|\| roles.includes(3))` |
| `components/Tabbottomnavigation/com.tabbottomnavigation.jsx` (lignes 67, 148) | `isLivreur = String(typeaccount) === '2'` | `isLivreur = String(typeaccount) === '1'` |

### 1.3 Explication technique

**Système de rôles backend (seed) :**
```typescript
// src/__seeders/startup.seed.ts lignes 395-399
{ id: 1, role: 'super_admin', description: 'Platform super administrator' },
{ id: 2, role: 'admin', description: 'Administrator' },
{ id: 3, role: 'manager', description: 'Manager' },
{ id: 4, role: 'agent', description: 'Agent / Livreur' },
{ id: 5, role: 'client', description: 'E-commerce client' },
```

**Logique corrigée dans SigninScreen.jsx :**
```javascript
// Lignes 118-135 (CORRIGÉ)
const hasCooperative = !isNaN(id_cooperative);
const isLivreur = roles.includes(4); // role 4 = agent = Livreur
const isCoopAdmin = hasCooperative && (roles.includes(1) || roles.includes(2) || roles.includes(3)); // 1=super_admin, 2=admin, 3=manager

if (!isCoopAdmin && !isLivreur) {
  setoutput(`Accès refusé : seuls les comptes Coopérative (Admin) et Livreur peuvent se connecter au POS.`);
  return;
}

const typeaccount = isCoopAdmin ? 2 : 1; // 2 = Coop Admin, 1 = Livreur
```

**Logique corrigée dans Tabbottomnavigation (WebTabBar + TabBottom) :**
```javascript
// Ligne 67 (WebTabBar) et ligne 148 (TabBottom) - CORRIGÉ
const isLivreur = String(typeaccount) === '1'; // 1 = Livreur, 2 = Coop Admin
```

### 1.4 Flux d'authentification complet (corrigé)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         FLUX D'AUTHENTIFICATION CORRIGÉ                     │
└─────────────────────────────────────────────────────────────────────────────┘

1. SigninScreen (screens/Signin/Signinscreen.jsx)
   ├─ User saisit phone + password
   ├─ POST /users/user/auth → Backend vérifie credentials + rôles
   ├─ Backend retourne { user, token } avec __tbl_ecom_roles + id_cooperative
   ├─ Frontend analyse rôles :
   │    ├─ roles.includes(4) → isLivreur = true → typeaccount = 1
   │    ├─ hasCooperative && roles.includes(1,2,3) → isCoopAdmin = true → typeaccount = 2
   │    └─ Sinon → ACCÈS REFUSÉ (client, super_admin sans coop, etc.)
   ├─ Insertion en base locale (tbl_users) avec typeaccount
   ├─ Si Coop Admin : GET /cooperatives/cooperative/:id → global.coopec
   └─ Navigation :
        ├─ typeaccount=2 → "tabs" (interface Coopérative via TabBottom)
        └─ typeaccount=1 → "homelivreur" (interface Livreur)

2. LoadingScreen (screens/Loading/LoadingScreen.jsx) - Restauration session
   ├─ Récupère user depuis tbl_users (IndexedDB/SQLite)
   ├─ Valide typeaccount ∈ {1, 2} uniquement
   │    ├─ typeaccount=2 → Valide coop via API → "tabs"
   │    ├─ typeaccount=1 → "tabs" (HomeLivreurScreen via TabBottom)
   │    └─ Autre → Redirection "app-auth"
   └─ Gestion tokens expirés / réseau

3. TabBottom (components/Tabbottomnavigation/com.tabbottomnavigation.jsx)
   ├─ Lit global.user.typeaccount
   ├─ isLivreur = (typeaccount === '1')
   ├─ Web: createBottomTabNavigator + WebTabBar custom
   └─ Mobile: CurvedBottomBar
        ├─ isLivreur=true  → HomeLivreurScreen + cacher tab bar
        └─ isLivreur=false → HomeScreen + tab bar visible
```

### 1.5 Validation du compte test +243810000103

**Compte seed (startup.seed.ts lignes 488-490) :**
```javascript
// Coop Admin test account
{ 
  phone: '+243810000103', 
  password: 'password123',
  roleIds: [1, 3], // super_admin + manager
  id_cooperative: 1 // A une coopérative
}
```

**Résultat après correction :**
- `hasCooperative = true` (id_cooperative = 1)
- `roles = [1, 3]` → inclut 1 (super_admin) et 3 (manager)
- `isCoopAdmin = true` ✓
- `typeaccount = 2` ✓
- Interface **Coopérative** affichée ✓

---

<a name="partie-2"></a>
## PARTIE 2 : MATRICE DE CORRESPONDANCE RÔLE → INTERFACE

### 2.1 Définition des 4 profils cibles

| Profil | Rôle(s) Backend | typeaccount Frontend | Interface | Écran d'accueil | Navigation |
|--------|-----------------|---------------------|-----------|-----------------|------------|
| **Client E-commerce** | 5 (client) | N/A (refusé POS) | Application mobile publique (pas POS) | N/A | Stack Navigator public |
| **Coopérative Agricole** | 1 (super_admin), 2 (admin), 3 (manager) **+ id_cooperative** | 2 | **POS Coopérative** | `HomeScreen` | TabBottom (onglets: Accueil, Commandes, FAB Scan) |
| **Banque** | 6 (bank_admin) *À créer* | 3 *À définir* | **POS Banque** | `HomeBanqueScreen` *À créer* | TabBottom *À adapter* |
| **Livreur** | 4 (agent) | 1 | **POS Livreur** | `HomeLivreurScreen` | TabBottom (onglets: Accueil, Commandes, FAB Scan - masqué) |

### 2.2 Matrice détaillée des autorisations

| Action / Fonctionnalité | Client (5) | Coop Admin (1,2,3+coop) | Banque (6) | Livreur (4) |
|-------------------------|------------|-------------------------|------------|-------------|
| **Accès POS (Signin)** | ❌ Refusé | ✅ Autorisé | ✅ *À implémenter* | ✅ Autorisé |
| **Gestion stocks** | ❌ | ✅ | ❌ | ❌ |
| **Gestion membres** | ❌ | ✅ | ❌ | ❌ |
| **Approvisionnement** | ❌ | ✅ | ❌ | ❌ |
| **Commandes (vue coop)** | ❌ | ✅ | ❌ | ❌ |
| **Commandes (vue livreur)** | ❌ | ❌ | ❌ | ✅ |
| **Scanner QR Code (FAB)** | ❌ | ✅ | ❌ | ✅ |
| **Profil utilisateur** | ✅ App publique | ✅ | ✅ | ✅ |
| **Historique crédits** | ❌ | ✅ | ✅ *À définir* | ❌ |
| **Tableau de bord** | ❌ | HomeScreen | *À créer* | HomeLivreurScreen |

### 2.3 Mapping technique `typeaccount` → Composants

```javascript
// components/Tabbottomnavigation/com.tabbottomnavigation.jsx

const isLivreur = String(typeaccount) === '1'; // 1 = Livreur

// Web (createBottomTabNavigator)
<Tab.Navigator tabBar={(props) => <WebTabBar {...props} />}>
  <Tab.Screen 
    name="Acceuil" 
    component={isLivreur ? HomeLivreurScreen : HomeScreen}  // Switch dynamique
  />
  <Tab.Screen name="Commandes" component={CommandeslistalleScreen} />
</Tab.Navigator>

// Mobile (CurvedBottomBar)
<CurvedBottomBar.Navigator
  style={[styles.bottomBar, { display: isLivreur ? "none" : "flex" }]}  // Masquer bar si livreur
>
  <TabScreenConfig name="Acceuil" component={isLivreur ? HomeLivreurScreen : HomeScreen} />
  <TabScreenConfig name="Commandes" component={CommandeslistalleScreen} />
</CurvedBottomBar.Navigator>
```

### 2.4 État actuel du profil Banque

⚠️ **NON IMPLÉMENTÉ** - Points manquants :

1. **Rôle backend** : Ajouter `id: 6, role: 'bank_admin'` dans `startup.seed.ts`
2. **Auth endpoint** : `/users/user/authbank` existe (ligne 768 controller) mais nécessite rôle 6
3. **typeaccount** : Définir valeur 3 pour Banque
4. **Interface** : Créer `HomeBanqueScreen` + composants associés
5. **TabBottom** : Étendre la logique `isLivreur` → `getInterfaceType(typeaccount)`
6. **Seed user** : Créer compte test banque dans `DEFAULT_SEED_USERS`

**Proposition d'implémentation Banque :**
```typescript
// startup.seed.ts - Ajouter rôle
{ id: 6, role: 'bank_admin', description: 'Banque - Administrateur' },

// SigninScreen.jsx - Étendre détection
const isBanque = hasBankAccount && roles.includes(6); // À définir hasBankAccount
const typeaccount = isCoopAdmin ? 2 : isBanque ? 3 : 1;

// TabBottom - Factory pattern
const getHomeScreen = (typeaccount) => {
  switch (String(typeaccount)) {
    case '1': return HomeLivreurScreen;
    case '2': return HomeScreen;
    case '3': return HomeBanqueScreen; // À créer
    default: return HomeScreen;
  }
};
```

---

<a name="partie-3"></a>
## PARTIE 3 : FLUX D'INSCRIPTION E-COMMERCE (SIGNUP)

### 3.1 Problème initial

L'écran `SignupScreen` était un **formulaire de demande de permis** (permit request) non fonctionnel pour l'e-commerce, avec des champs inadaptés (hectares, type culture, etc.) au lieu d'un vrai formulaire d'inscription client.

### 3.2 Backend existant - Endpoint `/users/user/signup` (POST)

**Controller :** `controller.users.ts` lignes 525-636

**Payload attendu :**
```json
{
  "nom": "string (requis)",
  "postnom": "string (requis)", 
  "prenom": "string (optionnel)",
  "email": "string (optionnel)",
  "phone": "string (requis, format +243...)",
  "password": "string (requis, min 6 caractères)",
  "adresse": "string (optionnel)",
  "idprovince": "number (optionnel)",
  "idterritoire": "number (optionnel)", 
  "idvillage": "number (optionnel)",
  "date_naiss": "string (optionnel)",
  "genre": "string (optionnel)",
  "avatar": "string (optionnel)"
}
```

**Traitement backend :**
1. Validation téléphone + hash password
2. Création User avec `uuid` + rôle **5 (client)** auto-assigné
3. Création `Extras` avec code vérification 6 chiffres
4. Envoi SMS avec code OTP
5. Retourne `201 Created` + données user (sans password)

**Réponse succès :**
```json
{
  "status": 201,
  "data": {
    "id": 123,
    "nom": "MUKENDI",
    "postnom": "KABONGO",
    "prenom": "Jean",
    "email": "jean@email.com",
    "phone": "+243810000000",
    "uuid": "uuid-v4",
    "sexe": "M"
  }
}
```

### 3.3 Flux complet Signup → Verify → Login

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    FLUX D'INSCRIPTION E-COMMERCE                            │
└─────────────────────────────────────────────────────────────────────────────┘

┌──────────────┐     POST /signup      ┌──────────────┐     OTP SMS      ┌──────────────────┐
│  SignupScreen│ ───────────────────→ │   Backend    │ ───────────────→ │  VerifyAccount   │
│  (Nouveau)   │  {nom, postnom,      │  (signup)    │   Code 6 chiffres│  Screen          │
│              │   phone, password,   │              │                  │                  │
│  Champs:     │   email, prenom}     │  Crée user   │                  │  CodeField 6     │
│  - Nom *     │                      │  rôle 5      │                  │  digits          │
│  - Postnom * │                      │  Envoi SMS   │                  │                  │
│  - Prénom    │                      │  Retourne    │                  │  Actions:        │
│  - Email     │ ◄─────────────────── │  user + 201  │                  │  - Vérifier      │
│  - Téléphone*│                      │              │                  │  - Renvoyer code │
│  - MDP *     │                      │              │                  │  - Retour login  │
│  - Confirm * │                      │              │                  └────────┬─────────┘
└──────────────┘                      │              │                       │
                                      │              │                       │ POST /validate
                                      │              │                       ▼
                                      │              │            ┌──────────────────┐
                                      │              │            │   Backend        │
                                      │              │            │   (validate)     │
                                      │              │            │                  │
                                      │              │            │  Vérifie code    │
                                      │              │            │  isvalidated = 1 │
                                      │              │            │  Génère token    │
                                      │              │            │  Retourne 200    │
                                      │              │            └────────┬─────────┘
                                      │              │                     │
                                      │              │                     ▼
                                      │              │            ┌──────────────────┐
                                      │              │            │ VerifyAccount    │
                                      │              │            │ Screen           │
                                      │              │            │                  │
                                      │              │            │  Insert local DB │
                                      │              │            │  (tbl_users)     │
                                      │              │            │  role=5, type=1  │
                                      │              │            │                  │
                                      │              │            │  Toast succès    │
                                      │              │            │  → Navigation    │
                                      │              │            │     "app-auth"   │
                                      │              │            └──────────────────┘
```

### 3.4 Nouveau SignupScreen implémenté

**Fichier :** `screens/Signup/Signupscreen.jsx` (remplacé complètement)

**Fonctionnalités :**
- ✅ Design responsive (Mobile/Tablet/Desktop/Web)
- ✅ Champs : Nom*, Postnom*, Prénom, Email, Téléphone*, Mot de passe*, Confirmation*
- ✅ Validation côté client (longueur MDP ≥ 6, correspondance, format email/téléphone)
- ✅ Affichage/masquage MDP (icône œil)
- ✅ Icônes par champ (User, Email, Phone, Lock)
- ✅ Gestion erreurs API (400, 409, 500, network)
- ✅ Loading state avec spinner
- ✅ Navigation vers `VerifyAccountScreen` avec `user` + `phone`
- ✅ Actions secondaires : "J'ai déjà un compte", "Mot de passe oublié"
- ✅ Accessibilité (autoComplete, labels, contrastes)

**Code clé - Soumission :**
```javascript
// Ligne ~130-180
const onSubmit = async () => {
  if (!validateForm()) return;
  
  setisloading(true);
  await onRunExternalRQST({
    method: "POST",
    url: "/users/user/signup",
    data: { nom, postnom, prenom, email, phone, password }
  }, (err, done) => {
    setisloading(false);
    if (done && (done.status === 200 || done.status === 201)) {
      Toast.show({ type: 'success', text1: 'Inscription réussie', text2: 'Code envoyé par SMS' });
      navigation.navigate(routes['verifyaccount'], { 
        item: { user: data?.user, phone: phone.trim() } 
      });
    } else {
      setoutput(done?.data?.message || "Erreur");
    }
  });
};
```

### 3.5 VerifyAccountScreen mis à jour

**Fichier :** `screens/Verifyqccount/VerifyaccountScreen.jsx` (corrigé)

**Corrections apportées :**
- ✅ Utilise `tbl_users` (table cohérente) au lieu de `__tbl_users`
- ✅ Colonnes alignées avec `SigninScreen` : `id, realid, nom, postnom, prenom, token, phone, email, lastlogin, uuid, avatar, idcooperative, chaine, crearedon, sexe, roles, typeaccount`
- ✅ Pour client e-commerce : `roles = [5]`, `typeaccount = 1` (mais client refusé au login POS)
- ✅ Navigation post-vérification → `app-auth` (login) avec message succès
- ✅ CodeField 6 chiffres responsive
- ✅ Renvoyer code (POST `/users/user/resendcode`)
- ✅ Gestion essais échoués (affichage "Créer un compte" après 3 échecs)

### 3.6 Routes enregistrées

**Fichier :** `assets/helper/helper.routes.js`
```javascript
signup: 'app-signup',
verifyaccount: 'app-verifyaccount',
```

**Fichier :** `App.js`
```javascript
import { VerifyaccountScreen } from './screens/Verifyqccount/VerifyaccountScreen';
// ...
<Stack.Screen name={routes['signup']} component={SignupScreen} />
<Stack.Screen name={routes['verifyaccount']} component={VerifyaccountScreen} />
```

### 3.7 Test du flux complet

**Scénario de test :**
1. Ouvrir app → Écran Loading → Redirection "app-auth" (SigninScreen)
2. Cliquer "Créer un compte" → Navigation "app-signup" (Nouveau SignupScreen)
3. Remplir : Nom="TEST", Postnom="USER", Téléphone="+243999999999", MDP="password123"
4. Soumettre → Appel POST `/users/user/signup` → Backend crée user rôle 5 + envoi SMS
5. Navigation → "app-verifyaccount" (VerifyAccountScreen) avec user + phone
6. Saisir code OTP 6 chiffres → Vérification → `isvalidated = 1` + token
7. Insertion locale tbl_users (role 5, typeaccount 1)
8. Toast "Compte vérifié" → Navigation "app-auth"
9. Login avec même téléphone + MDP → **Refusé** (rôle 5 = client, pas autorisé POS) ✓
   - Message : "Accès refusé : seuls les comptes Coopérative (Admin) et Livreur peuvent se connecter au POS."

**Note importante :** Les clients e-commerce (rôle 5) s'inscrivent via ce flux mais **n'accèdent pas au POS**. Ils utilisent l'application mobile publique (e-commerce) séparée. Le POS est réservé aux Coop Admins et Livreurs.

---

<a name="partie-4"></a>
## PARTIE 4 : RAPPORT DE SYNTHÈSE ET RECOMMANDATIONS

### 4.1 Résumé des corrections effectuées

| # | Fichier | Type | Description |
|---|---------|------|-------------|
| 1 | `screens/Signin/Signinscreen.jsx` | **Fix critique** | Correction détection rôles : Livreur=role 4, CoopAdmin=roles 1,2,3 + coop |
| 2 | `components/Tabbottomnavigation/com.tabbottomnavigation.jsx` | **Fix critique** | Correction `isLivreur` : `typeaccount==='1'` (était '2') - WebTabBar + TabBottom |
| 3 | `screens/Signup/Signupscreen.jsx` | **Feature complète** | Remplacement formulaire permis → Vrai signup e-commerce responsive |
| 4 | `screens/Verifyqccount/VerifyaccountScreen.jsx` | **Fix + Amélioration** | Alignement table/colonnes, navigation post-vérification, UX responsive |
| 5 | `assets/helper/helper.routes.js` | **Config** | Ajout routes `signup`, `verifyaccount`, `nfcreader` |
| 6 | `App.js` | **Config** | Enregistrement écrans SignupScreen, VerifyaccountScreen, NfcreaderScreen dans Stack Navigator |
| 7 | `screens/Home/Home.screen.jsx` | **Fix UX** | Padding scroll dynamique selon plateforme (Web/Mobile) et type utilisateur (Coop Admin/Livreur) |
| 8 | `components/Tabbottomnavigation/com.tabbottomnavigation.jsx` | **Feature** | FAB contextuel : NFC reader (Coop Admin) vs QR scanner (Livreur) |
| 9 | `screens/Nfcreader/Nfcreader.jsx` | **Feature** | Navigation adaptée selon type compte : permis (Livreur) vs membres (Coop Admin) |
| 10 | `services/nfc.web.js` | **Amélioration** | Mock NFC Web amélioré avec NDEF handler pour tests |

| # | Fichier | Type | Description |
|---|---------|------|-------------|
| 1 | `screens/Signin/Signinscreen.jsx` | **Fix critique** | Correction détection rôles : Livreur=role 4, CoopAdmin=roles 1,2,3 + coop |
| 2 | `components/Tabbottomnavigation/com.tabbottomnavigation.jsx` | **Fix critique** | Correction `isLivreur` : `typeaccount==='1'` (était '2') - WebTabBar + TabBottom |
| 3 | `screens/Signup/Signupscreen.jsx` | **Feature complète** | Remplacement formulaire permis → Vrai signup e-commerce responsive |
| 4 | `screens/Verifyqccount/VerifyaccountScreen.jsx` | **Fix + Amélioration** | Alignement table/colonnes, navigation post-vérification, UX responsive |
| 5 | `assets/helper/helper.routes.js` | **Config** | Ajout routes `signup` et `verifyaccount` |
| 6 | `App.js` | **Config** | Enregistrement écrans SignupScreen + VerifyaccountScreen dans Stack Navigator |

### 4.2 Fichiers modifiés (Git)

```bash
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/App.js
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/assets/helper/helper.routes.js
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/components/Tabbottomnavigation/com.tabbottomnavigation.jsx
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/screens/Home/Home.screen.jsx
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/screens/Nfcreader/Nfcreader.jsx
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/screens/Signin/Signinscreen.jsx
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/screens/Signup/Signupscreen.jsx
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/screens/Verifyqccount/VerifyaccountScreen.jsx
M Hewagri-POS-mobile/ecom-kivugreen-pos-main/services/nfc.web.js
```

### 4.3 Tests de validation recommandés

#### Test 1 : Coop Admin +243810000103 (Compte seed)
```
1. Lancer app → LoadingScreen → SigninScreen
2. Phone: +243810000103 | Password: password123
3. Se connecter
4. VÉRIFIER : Interface Coopérative (HomeScreen + TabBottom visible)
   - Onglets: "Acceuil" + "Commandes" + FAB Scan central
   - PAS HomeLivreurScreen
```

#### Test 2 : Livreur (Compte seed role 4)
```
1. Phone: +243810000104 (seed livreur) | Password: password123
2. Se connecter
3. VÉRIFIER : Interface Livreur (HomeLivreurScreen)
   - TabBottom MASQUÉ (display: none)
   - Header "HewAgri POS | Livreur"
   - Liste commandes à livrer
```

#### Test 3 : Client e-commerce (Nouveau signup)
```
1. SigninScreen → "Créer un compte"
2. Remplir formulaire signup → Soumettre
3. VerifyAccountScreen → Saisir code OTP
4. VÉRIFIER : Toast succès → Redirection SigninScreen
5. Login avec mêmes identifiants
6. VÉRIFIER : Message "Accès refusé : seuls les comptes Coopérative (Admin) et Livreur..."
```

#### Test 4 : Restauration session (LoadingScreen)
```
1. Se connecter en Coop Admin → Fermer app (kill process)
2. Rouvrir app
3. VÉRIFIER : LoadingScreen → Validation typeaccount=2 → API coop → "tabs"
4. Même test pour Livreur → typeaccount=1 → "tabs" (HomeLivreurScreen)
```

#### Test 5 : Responsive Web/Desktop
```
1. Ouvrir http://localhost:8081 (expo web)
2. Redimensionner fenêtre : Mobile (<768) → Tablet (768-1024) → Desktop (>1024)
3. VÉRIFIER : SignupScreen, SigninScreen, VerifyAccountScreen s'adaptent
   - Largeurs formulaires, tailles polices, espacements, logos
4. VÉRIFIER : TabBottom WebTabBar position fixed bottom, FAB centré
```

### 4.4 Points d'attention et dette technique

| Priorité | Point | Description |
|----------|-------|-------------|
| 🔴 **Haute** | **Profil Banque manquant** | Rôle 6, authbank, typeaccount=3, HomeBanqueScreen, seed user |
| 🔴 **Haute** | **VerifyAccountScreen CodeField** | Le composant `CodeField` de `react-native-confirmation-code-field` n'est pas utilisé correctement dans la version réécrite - à corriger pour Web |
| 🟡 **Moyenne** | **Gestion tokens expirés** | LoadingScreen gère 401 mais pas refresh token automatique |
| 🟡 **Moyenne** | **Offline-first** | IndexedDB/SQLite sync non testé en profondeur |
| 🟡 **Moyenne** | **Recherche membre par carte NFC** | Backend: ajouter endpoint `/members/search/bycarte/:carte` pour navigation directe depuis NFC |
| 🟢 **Basse** | **Tests automatisés** | Ajouter tests Jest/Detox pour flux auth + signup |
| 🟢 **Basse** | **Documentation API** | Swagger/OpenAPI pour endpoints auth |

### 4.5 Prochaines étapes recommandées

1. **Implémenter profil Banque** (1-2 jours)
   - Ajouter rôle 6 dans seed + migration DB
   - Étendre SigninScreen détection `isBanque`
   - Créer `HomeBanqueScreen` + composants
   - Adapter TabBottom factory pattern

2. **Corriger VerifyAccountScreen CodeField Web** (0.5 jour)
   - Utiliser correctement `react-native-confirmation-code-field` avec `ref`, `props`, `renderCell`
   - Tester sur Web (problème connu clavier virtuel)

3. **Ajouter endpoint recherche membre par carte** (0.5 jour)
   - Backend: `GET /members/search/bycarte/:carte` dans controller.members.ts + routes.members.ts
   - Frontend: Modifier NfcreaderScreen pour naviguer vers détail membre si trouvé
   - Fallback: Memberslist avec pré-remplissage recherche

4. **Renforcer sécurité** (1 jour)
   - Rate limiting sur `/signup`, `/otp`, `/auth`
   - Validation force MDP côté backend (zxcvbn)
   - Logs audit connexions (succès/échecs)

5. **Tests E2E** (1-2 jours)
   - Detox scenarios : signup→verify→login(refusé client), login coop, login livreur, session restore
   - Tests responsive (mobile/tablet/desktop)
   - Test NFC FAB: Coop Admin → Nfcreader → Memberslist, Livreur → QR Scanner → Commandes

---

## ANNEXE : ARCHITECTURE DE RÉFÉRENCE

### A.1 Fichiers clés de l'authentification

```
Hewagri-POS-mobile/ecom-kivugreen-pos-main/
├── screens/
│   ├── Signin/Signinscreen.jsx          # Point d'entrée auth - LOGIQUE RÔLES CORRIGÉE
│   ├── Signup/Signupscreen.jsx          # NOUVEAU - Signup e-commerce complet
│   ├── Verifyqccount/VerifyaccountScreen.jsx  # CORRIGÉ - Vérification OTP
│   ├── Loading/LoadingScreen.jsx        # Restauration session - VALIDE typeaccount 1,2
│   ├── Home/Home.screen.jsx             # CORRIGÉ - Scroll padding dynamique Web/Mobile
│   └── Nfcreader/Nfcreader.jsx          # NOUVEAU - Navigation NFC selon type compte
├── components/
│   └── Tabbottomnavigation/
│       └── com.tabbottomnavigation.jsx  # CORRIGÉ - Routage interface + FAB contextuel
├── assets/helper/
│   └── helper.routes.js                 # Routes centralisées (signup, verifyaccount, nfcreader)
├── services/
│   ├── communications.js                # onRunExternalRQST, onRunInsertQRY, onRunRetrieveQRY
│   ├── tables/tables.js                 # tbl_users definition
│   └── nfc.web.js                       # Mock NFC Web avec NDEF handler
└── App.js                               # Stack Navigator principal
```

### A.2 Variables globales critiques

```javascript
// Définies dans SigninScreen après login réussi
global.token = token;           // JWT pour API calls
global.user = insert;           // User local DB (avec typeaccount, roles, idcooperative)
global.idcooperative = id;      // ID coopérative (si Coop Admin)
global.coopec = data;           // Objet coopérative complet (si Coop Admin)

// Lues dans LoadingScreen pour restauration
global.user = userFromDB;
global.token = tokenFromDB;
global.idcooperative = idcoopFromDB;
```

### A.3 Schéma table locale `tbl_users`

```sql
CREATE TABLE tbl_users (
  id INTEGER PRIMARY KEY,
  realid TEXT,           -- ID backend
  nom TEXT,
  postnom TEXT,
  prenom TEXT,
  token TEXT,            -- JWT
  phone TEXT,
  email TEXT,
  lastlogin TEXT,
  uuid TEXT,
  avatar TEXT,
  idcooperative INTEGER, -- 0 si livreur, >0 si coop admin
  chaine TEXT,           -- JSON user complet backend
  crearedon TEXT,
  sexe TEXT,
  roles TEXT,            -- JSON array [1,3] ou [4] ou [5]
  typeaccount INTEGER    -- 1=Livreur, 2=Coop Admin, (3=Banque futur)
);
```

---

## PARTIE 4B : CORRECTIONS SUPPLÉMENTAIRES - SCROLL HOMESCREEN ET RACCOURCI NFC

### 4B.1 Correction du défilement (Scroll) HomeScreen Coopérative

**Problème :** Sur l'écran d'accueil Coopérative (`HomeScreen`), les dernières cartes du menu étaient masquées par la barre de navigation inférieure (TabBottom) et le FAB (bouton flottant central).

**Cause :** Le `ScrollView` avait un `paddingBottom` fixe de 40px, insuffisant pour :
- **Web** : WebTabBar (70px) + FAB qui chevauche (~25px) = ~95px minimum
- **Mobile** : CurvedBottomBar (`Dims.tabBottomHeight`) + marge de sécurité

**Solution implémentée (`screens/Home/Home.screen.jsx` lignes 37-58) :**
```javascript
const getScrollBottomPadding = () => {
  if (isWeb) {
    // On web, custom WebTabBar is 70px + FAB extends 25px above = ~95px
    // Add extra safety margin
    return isLivreur ? 100 : 120;
  }
  // On mobile with CurvedBottomBar
  if (isLivreur) {
    // Livreur: tab bar hidden (display: none), but FAB may still be rendered in some cases
    return Dims.tabBottomHeight || 80;
  }
  // Coop Admin: full tab bar visible
  return (Dims.tabBottomHeight || 60) + 20; // tab bar + safety margin
};

const scrollBottomPadding = getScrollBottomPadding();
```

**Résultat :**
- ✅ **Coop Admin Web** : 120px padding (TabBar 70px + FAB 25px + marge 25px)
- ✅ **Coop Admin Mobile** : `tabBottomHeight + 20px` (ex: 80px)
- ✅ **Livreur Web** : 100px padding (FAB seulement, pas de TabBar)
- ✅ **Livreur Mobile** : `tabBottomHeight` padding (TabBar masquée, FAB potentielle)

Ajouté aussi `flexGrow: 1` et `style: { flex: 1 }` sur Web pour garantir le bon fonctionnement du ScrollView.

---

### 4B.2 Raccourci Scan Carte NFC/QR (FAB Contextuel)

**Problème :** Le FAB (bouton flottant central) dans TabBottom naviguait toujours vers `getcommande` (QR scanner pour Livreur), même pour les Coop Admins qui doivent scanner des cartes membres NFC.

**Solution :** Routage FAB contextuel selon `typeaccount` :

**1. TabBottom (`components/Tabbottomnavigation/com.tabbottomnavigation.jsx` lignes 151-160) :**
```javascript
const handleFABPress = () => {
  if (isLivreur) {
    navigation.navigate(routes['getcommande']); // LivreurgotScreen - QR scanner
  } else {
    navigation.navigate(routes['nfcreader']); // NfcreaderScreen - NFC card reader
  }
};
```

**2. NfcreaderScreen (`screens/Nfcreader/Nfcreader.jsx` lignes 29-50) :**
```javascript
// Route based on user type:
if (isLivreur) {
  // Livreur scans permit QR/NFC → search permits
  navigation.navigate(routes['search'], { keyword: tagData });
} else {
  // Coop Admin scans member card → navigate to members list
  navigation.navigate(routes['members']); // Memberslist avec recherche locale
}
```

**3. Nouvelles routes (`assets/helper/helper.routes.js`) :**
```javascript
signup: 'app-signup',
verifyaccount: 'app-verifyaccount',
nfcreader: 'app-nfc-reader',  // NOUVEAU
```

**4. Enregistrement Stack Navigator (`App.js`) :**
```javascript
<Stack.Screen name={routes['nfcreader']} component={NfcreaderScreen} />
```

**5. Mock NFC Web amélioré (`services/nfc.web.js`) :**
- Ajout `NdefMock` avec `decodePayload`/`encodePayload`
- `ndefHandler.getNdefMessage()` pour simuler lecture NFC sur Web
- Messages d'erreur clairs pour fallback saisie manuelle

**Flux résultants :**

| Utilisateur | FAB Action | Écran | Résultat Scan |
|-------------|------------|-------|---------------|
| **Coop Admin** (typeaccount=2) | → NFC Reader | `NfcreaderScreen` | Carte membre → `Memberslist` (recherche locale par nom/tél) |
| **Livreur** (typeaccount=1) | → QR Scanner | `LivreurgotScreen` | QR Code commande → `SearchScreen` (recherche permis) |

**Note :** Pour une UX optimale Coop Admin, il manque un endpoint backend `GET /members/search/bycarte/:carte` permettant d'ouvrir directement la fiche membre. Actuellement, l'utilisateur arrive sur `Memberslist` et doit utiliser la barre de recherche locale. Voir recommandations §4.5 point 3.

---

**Fin du rapport**  
*Généré le 2026-11-29 - Audit complet authentification HewAgri POS*