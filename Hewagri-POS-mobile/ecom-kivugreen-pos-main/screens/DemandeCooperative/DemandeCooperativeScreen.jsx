import * as React from 'react';
import { View, Text, TextInput, ScrollView, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Colors, Shadows } from '../../assets/styles/Styles';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { onRunExternalRQST } from '../../services/communications';
import { routes } from '../../assets/helper/helper.routes';

// Demande d'adhésion d'une coopérative, en plusieurs étapes.
// Ne crée JAMAIS une coopérative active : le backend force statut='en_attente'
// (controller.cooperatives.ts demande()) ; seul le super_admin la valide après
// vérification. Mêmes règles de validation que le backend
// (validerMoyensPaiement, validerComiteGestion, validerCulturesCultivees,
// validerParcellesCommunautaires, validerFormalisation).

export const OPERATEURS = ['Airtel Money', 'M-Pesa', 'Orange Money', 'Afrimoney'];
export const BANQUES = ['Equity BCDC', 'Rawbank', 'Trust Merchant Bank (TMB)', 'FIBANK', 'Ecobank', 'Autre'];
export const ROLES = ['Président/Coordonnateur', 'Vice-président/Vice-coordonnateur', 'Secrétaire général', 'Comptable/Trésorerie', 'Conseiller/Conseillère', 'Opérateur POS/Informaticien', 'Autre'];
export const CULTURES = ['Manioc', 'Maïs', 'Haricot', 'Riz', 'Café', 'Cacao', 'Banane', 'Arachide', 'Palmier à huile', 'Légumes maraîchers'];
// Formes juridiques - Acte uniforme OHADA sur les sociétés coopératives
// (AUSCOOP) et Manuel des procédures du SNCOOP (Ministère du Développement
// Rural, Registre des Sociétés Coopératives). Mêmes clés et mêmes pièces que
// helper.formalisation.ts (CATEGORIES_DOCUMENTS) côté backend.
export const FORMES = [
  { id: 'scoops', label: 'Coopérative simplifiée (SCOOPS)', desc: 'Gérée par un comité de gestion. Constituée en assemblée générale constitutive.', min: 5, obligatoires: ['statuts', 'pv_ag_constitutive', 'liste_comite_gestion', 'liste_cooperateurs', 'certificat_rscoop'] },
  { id: 'scoop_ca', label: "Coopérative avec conseil d'administration (SCOOP-CA)", desc: "Administrée par un conseil d'administration ; apports déposés dans une institution financière.", min: 15, obligatoires: ['statuts', 'pv_ag_constitutive', 'liste_conseil_administration', 'liste_cooperateurs', 'attestation_depot_apports', 'certificat_rscoop'] },
  { id: 'faitiere', label: 'Coopérative faîtière', desc: 'Union, fédération ou confédération regroupant plusieurs coopératives.', obligatoires: ['statuts', 'pv_ag_constitutive', 'liste_cooperatives_membres', 'certificat_rscoop'] },
  { id: 'societe', label: 'Société (SARL / SA)', desc: 'Ancien cadre, pour les structures déjà enregistrées.', autre: true, obligatoires: ['statuts', 'rccm', 'id_nat', 'attestation_fiscale'] },
  { id: 'gie', label: "Groupement d'intérêt économique", desc: 'Ancien cadre, pour les structures déjà enregistrées.', autre: true, obligatoires: ['statuts', 'attestation_enregistrement', 'id_nat'] },
  { id: 'asbl_ong', label: 'ASBL / ONG', desc: 'Ancien cadre, pour les structures déjà enregistrées.', autre: true, obligatoires: ['statuts', 'arrete_ministeriel', 'id_nat'] },
];
const DOCS = {
  statuts: 'Statuts',
  pv_ag_constitutive: "PV de l'assemblée générale constitutive",
  liste_comite_gestion: 'Liste du comité de gestion',
  liste_conseil_administration: "Liste du conseil d'administration",
  liste_cooperateurs: 'Liste des coopérateurs et apports',
  liste_cooperatives_membres: 'Liste des coopératives membres',
  attestation_depot_apports: 'Attestation de dépôt des apports',
  certificat_rscoop: "Certificat d'immatriculation (RSCOOP)",
  recepisse_depot_rscoop: 'Récépissé de dépôt SNCOOP',
  attestation_reconnaissance: 'Attestation de reconnaissance',
  agrement_tutelle: 'Agrément de tutelle',
  rccm: 'RCCM',
  attestation_enregistrement: "Attestation d'enregistrement",
  arrete_ministeriel: 'Arrêté ministériel',
  id_nat: 'Id. Nat.',
  attestation_fiscale: 'Attestation fiscale',
};
// Pièces acceptées comme document légal au dépôt (backend : CATEGORIES_DOCUMENT_LEGAL_CREATION).
const DOCS_LEGAUX_FORMELLE = ['certificat_rscoop', 'statuts', 'pv_ag_constitutive', 'recepisse_depot_rscoop', 'agrement_tutelle', 'rccm', 'attestation_enregistrement', 'arrete_ministeriel', 'id_nat'];
const DOCS_LEGAUX_INFORMELLE = ['attestation_reconnaissance', 'pv_ag_constitutive', 'statuts', 'recepisse_depot_rscoop'];
const TYPES_FICHIER = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const TAILLE_MAX = 10 * 1024 * 1024;
const ETAPES = [
  { titre: 'Identité', sous: 'Présentez votre coopérative', icon: 'leaf-outline' },
  { titre: 'Contact', sous: 'Où vous joindre et vous trouver', icon: 'location-outline' },
  { titre: 'Statut', sous: 'Forme juridique et document légal', icon: 'ribbon-outline' },
  { titre: 'Activités', sous: 'Cultures et parcelles', icon: 'nutrition-outline' },
  { titre: 'Comité', sous: 'Les responsables de la coopérative', icon: 'people-outline' },
  { titre: 'Paiements', sous: 'Comptes pour recevoir les fonds', icon: 'wallet-outline' },
  { titre: 'Validation', sous: 'Code PIN et envoi de la demande', icon: 'shield-checkmark-outline' },
];

// Estimation de la cote de formalisation au dépôt (même barème que
// helper.formalisation.ts calculerIndiceFormalisation : statut 30,
// documents 40, import-export 15, compte bancaire / Mobile Money pro 15).
const estimerCote = ({ formelle, forme, docCategorie, aBanque }) => {
  const f = FORMES.find(x => x.id === forme);
  const statut = formelle ? (f ? 30 : 15) : (docCategorie ? 5 : 0);
  const oblig = formelle && f ? f.obligatoires : [];
  const ratio = oblig.length && docCategorie && oblig.includes(docCategorie) ? 1 / oblig.length : 0;
  const additionnel = docCategorie && !oblig.includes(docCategorie) ? 10 : 0;
  const total = Math.round(statut + ratio * 30 + additionnel + (aBanque ? 15 : 0));
  const palier = total >= 75 ? 'Formalisé' : total >= 50 ? 'Partiellement formalisé' : total >= 25 ? 'En cours de formalisation' : 'Informel';
  const manquants = oblig.filter(c => c !== docCategorie);
  return { total, palier, manquants };
};

const F = { r: 'mons-a', m: 'mons-b', s: 'mons' };
const VERT = '#048343';
const VERT_FONCE = '#037038';
const INK = '#16231C';
const MUTED = '#6B7770';
const LINE = '#E1E8E4';
const SOFT = '#F5F8F6';

export const telValide = (t) => /^\+?\d{9,15}$/.test(String(t || '').replace(/[\s.-]/g, ''));
export const emailValide = (e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// ---------- Petits composants de présentation ----------
export const Label = ({ children, requis }) => (
  <Text style={{ fontFamily: F.m, fontSize: 13, lineHeight: 18, color: '#2F3A35', marginBottom: 8 }}>
    {children}{requis ? <Text style={{ color: '#D92D20' }}> *</Text> : null}
  </Text>
);

export const Champ = ({ label, requis, icon, erreur, hint, multiline, style, ...props }) => {
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={[{ marginBottom: 16 }, style]}>
      {label ? <Label requis={requis}>{label}</Label> : null}
      <View style={{
        flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', minHeight: multiline ? 96 : 50,
        backgroundColor: focus ? '#FFFFFF' : SOFT, borderRadius: 12, borderWidth: 1.5,
        borderColor: erreur ? '#F04438' : focus ? VERT : LINE,
      }}>
        {icon ? (
          <View style={{ width: 44, alignItems: 'center', paddingTop: multiline ? 14 : 0 }}>
            <SafeIcon IconComponent={Ionicons} name={icon} size={18} color={focus ? VERT : '#8A968F'} />
          </View>
        ) : <View style={{ width: 14 }} />}
        <TextInput
          placeholderTextColor="#A3ADA8"
          multiline={multiline}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={{ flex: 1, minWidth: 0, paddingRight: 14, paddingVertical: multiline ? 12 : 0, minHeight: multiline ? 96 : 50, fontFamily: F.r, fontSize: 15, color: INK, textAlignVertical: multiline ? 'top' : 'center', outlineStyle: 'none' }}
          {...props}
        />
      </View>
      {erreur ? <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: '#D92D20', marginTop: 6 }}>{erreur}</Text>
        : hint ? <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: '#8A968F', marginTop: 6 }}>{hint}</Text> : null}
    </View>
  );
};

export const Puce = ({ label, actif, onPress, icon }) => (
  <Pressable
    onPress={onPress}
    role="checkbox"
    aria-checked={actif}
    style={({ pressed }) => [{
      flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999,
      borderWidth: 1.5, borderColor: actif ? VERT : LINE, backgroundColor: actif ? '#EAF6EF' : '#FFFFFF',
    }, pressed && { opacity: 0.75 }]}
  >
    {actif ? <SafeIcon IconComponent={Ionicons} name="checkmark" size={15} color={VERT} /> : icon ? <SafeIcon IconComponent={Ionicons} name={icon} size={15} color={MUTED} /> : null}
    <Text style={{ fontFamily: actif ? F.s : F.m, fontSize: 13, lineHeight: 18, color: actif ? VERT_FONCE : '#4A5650' }}>{label}</Text>
  </Pressable>
);

export const Puces = ({ children }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;

export const Bloc = ({ titre, onSupprimer, children }) => (
  <View style={{ borderWidth: 1, borderColor: LINE, borderRadius: 14, padding: 14, marginBottom: 12, backgroundColor: '#FBFCFB' }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <Text style={{ fontFamily: F.s, fontSize: 14, lineHeight: 20, color: INK }}>{titre}</Text>
      {onSupprimer ? (
        <Pressable onPress={onSupprimer} hitSlop={8} aria-label="Retirer" style={({ pressed }) => [{ padding: 4 }, pressed && { opacity: 0.6 }]}>
          <SafeIcon IconComponent={Ionicons} name="trash-outline" size={18} color="#D92D20" />
        </Pressable>
      ) : null}
    </View>
    {children}
  </View>
);

export const BoutonAjout = ({ label, onPress }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#9ED3B4', backgroundColor: '#F4FBF7' }, pressed && { opacity: 0.75 }]}>
    <SafeIcon IconComponent={Ionicons} name="add-circle-outline" size={18} color={VERT} />
    <Text style={{ fontFamily: F.m, fontSize: 14, lineHeight: 20, color: VERT }}>{label}</Text>
  </Pressable>
);

export const Interrupteur = ({ valeur, onChange, oui = 'Oui', non = 'Non' }) => (
  <View style={{ flexDirection: 'row', backgroundColor: '#EEF3F0', borderRadius: 12, padding: 4, marginBottom: 16 }}>
    {[[true, oui], [false, non]].map(([v, l]) => (
      <Pressable key={l} onPress={() => onChange(v)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 9, backgroundColor: valeur === v ? '#FFFFFF' : 'transparent', ...(valeur === v ? Shadows.shadow.sm : {}) }}>
        <Text style={{ fontFamily: valeur === v ? F.s : F.m, fontSize: 14, lineHeight: 20, color: valeur === v ? VERT_FONCE : MUTED }}>{l}</Text>
      </Pressable>
    ))}
  </View>
);

const SaisiePin = ({ valeur, onChange, erreur, label }) => {
  const ref = React.useRef(null);
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={{ marginBottom: 16 }}>
      <Label requis>{label}</Label>
      <Pressable onPress={() => ref.current?.focus()} style={{ position: 'relative', flexDirection: 'row', gap: 10 }}>
        {[0, 1, 2, 3].map(i => {
          const ch = valeur[i];
          const courant = focus && (i === valeur.length || (valeur.length === 4 && i === 3));
          return (
            <View key={i} style={{ width: 54, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: ch ? '#EAF6EF' : SOFT, borderWidth: courant ? 2 : 1.5, borderColor: erreur ? '#F04438' : courant ? VERT : ch ? '#9ED3B4' : LINE }}>
              {ch ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: INK }} /> : courant ? <View style={{ width: 2, height: 22, backgroundColor: VERT }} /> : null}
            </View>
          );
        })}
        <TextInput
          ref={ref}
          value={valeur}
          onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 4))}
          maxLength={4}
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="off"
          caretHidden
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          aria-label={label}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, color: 'transparent', outlineStyle: 'none' }}
        />
      </Pressable>
      {erreur ? <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: '#D92D20', marginTop: 6 }}>{erreur}</Text> : null}
    </View>
  );
};

// ---------- Écran ----------
export const DemandeCooperativeScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const large = width >= 760;
  const deuxCol = (gauche, droite) => (
    <View style={{ flexDirection: large ? 'row' : 'column', gap: large ? 14 : 0 }}>
      <View style={{ flex: large ? 1 : undefined, minWidth: 0 }}>{gauche}</View>
      <View style={{ flex: large ? 1 : undefined, minWidth: 0 }}>{droite}</View>
    </View>
  );

  const [etape, setEtape] = React.useState(0);
  // Étapes déjà ouvertes : sert à afficher une coche (complète) ou un « ! »
  // (à compléter) sur l'indicateur, qui permet de naviguer librement.
  const [vues, setVues] = React.useState([0]);
  const [erreurs, setErreurs] = React.useState({});
  const [envoi, setEnvoi] = React.useState(false);
  const [erreurServeur, setErreurServeur] = React.useState('');
  const [resultat, setResultat] = React.useState(null);
  const scrollRef = React.useRef(null);

  // Étape 1
  const [cooperative, setCooperative] = React.useState('');
  const [sigle, setSigle] = React.useState('');
  const [dateCreation, setDateCreation] = React.useState('');
  const [nbMembres, setNbMembres] = React.useState('');
  const [description, setDescription] = React.useState('');
  // Étape 2
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [provinces, setProvinces] = React.useState([]);
  const [territoires, setTerritoires] = React.useState([]);
  const [idProvince, setIdProvince] = React.useState(null);
  const [idTerritoire, setIdTerritoire] = React.useState(null);
  const [adresse, setAdresse] = React.useState('');
  // Étape 3
  const [formelle, setFormelle] = React.useState(false);
  const [forme, setForme] = React.useState('');
  const [docCategorie, setDocCategorie] = React.useState('');
  const [docFichier, setDocFichier] = React.useState(null);
  const [cultures, setCultures] = React.useState([]);
  const [cultureLibre, setCultureLibre] = React.useState('');
  const [aParcelles, setAParcelles] = React.useState(false);
  const [parcelles, setParcelles] = React.useState([]);
  // Étape 4
  const [comite, setComite] = React.useState([{ nom: '', role: 'Président/Coordonnateur', autre_role: '', telephone: '' }]);
  // Étape 5
  const [mobileMoney, setMobileMoney] = React.useState([{ operateur: '', numero: '', nom_compte: '' }]);
  const [banques, setBanques] = React.useState([]);
  // Étape 6
  const [pin, setPin] = React.useState('');
  const [pin2, setPin2] = React.useState('');
  const [certifie, setCertifie] = React.useState(false);

  React.useEffect(() => {
    onRunExternalRQST({ method: 'GET', url: '/provinces/list' }, (err, done) => {
      if (done?.status === 200) setProvinces((done.data?.rows || []).slice().sort((a, b) => String(a.province).localeCompare(String(b.province), 'fr')));
    });
    onRunExternalRQST({ method: 'GET', url: '/territoires/list' }, (err, done) => {
      if (done?.status === 200) setTerritoires(done.data?.rows || []);
    });
  }, []);

  const territoiresProvince = React.useMemo(
    () => territoires.filter(t => t.idprovince === idProvince).sort((a, b) => String(a.territoire).localeCompare(String(b.territoire), 'fr')),
    [territoires, idProvince]
  );

  const maj = (setter) => (i, k, v) => setter(list => list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const majComite = maj(setComite);
  const majMM = maj(setMobileMoney);
  const majBanque = maj(setBanques);
  const majParcelle = maj(setParcelles);

  // Validation par étape - mêmes règles que le backend.
  const erreursEtape = (n) => {
    const e = {};
    if (n === 0) {
      if (cooperative.trim().length < 3) e.cooperative = 'Indiquez le nom complet de la coopérative.';
      if (nbMembres && !/^\d+$/.test(nbMembres)) e.nbMembres = 'Nombre entier attendu.';
      if (dateCreation && !/^\d{4}-\d{2}-\d{2}$/.test(dateCreation)) e.dateCreation = 'Format AAAA-MM-JJ.';
    }
    if (n === 1) {
      if (!telValide(phone)) e.phone = 'Numéro de téléphone invalide.';
      if (!emailValide(email)) e.email = 'Adresse e-mail invalide.';
      if (!idProvince) e.province = 'Choisissez une province.';
      if (adresse.trim().length < 5) e.adresse = "Précisez l'adresse (avenue, quartier, village…).";
    }
    if (n === 2) {
      const f = FORMES.find(x => x.id === forme);
      if (formelle && !f) e.forme = 'Choisissez la forme juridique.';
      else if (formelle && f.min && nbMembres && parseInt(nbMembres, 10) < f.min) e.forme = `Une ${f.label} compte au moins ${f.min} membres (vous en déclarez ${nbMembres}).`;
      if (!docCategorie) e.docCategorie = 'Choisissez le type de document joint.';
      if (!docFichier) e.docFichier = 'Joignez au moins un document légal (PDF ou photo).';
    }
    if (n === 3) {
      if (aParcelles) {
        if (parcelles.length < 1) e.parcelles = 'Ajoutez au moins une parcelle.';
        parcelles.forEach((p, i) => {
          if (!p.code_parcelle.trim()) e[`parcelle_code_${i}`] = 'Nom ou code requis.';
          if (!/^\d+([.,]\d+)?$/.test(String(p.superficie_ha).trim())) e[`parcelle_sup_${i}`] = 'Superficie en hectares.';
        });
      }
    }
    if (n === 4) {
      if (comite.length < 1) e.comite = 'Ajoutez au moins un responsable.';
      comite.forEach((m, i) => {
        if (m.nom.trim().length < 2) e[`comite_nom_${i}`] = 'Nom requis.';
        if (m.role === 'Autre' && !m.autre_role.trim()) e[`comite_autre_${i}`] = 'Précisez le rôle.';
        if (m.telephone && !telValide(m.telephone)) e[`comite_tel_${i}`] = 'Numéro invalide.';
      });
    }
    if (n === 5) {
      if (mobileMoney.length < 1) e.mm = 'Au moins un compte Mobile Money est requis.';
      mobileMoney.forEach((m, i) => {
        if (!m.operateur) e[`mm_op_${i}`] = "Choisissez l'opérateur.";
        if (!telValide(m.numero)) e[`mm_num_${i}`] = 'Numéro invalide.';
        if (m.nom_compte.trim().length < 2) e[`mm_nom_${i}`] = 'Nom du titulaire requis.';
      });
      banques.forEach((b, i) => {
        if (!b.banque || (b.banque === 'Autre' && !b.banque_autre.trim())) e[`b_banque_${i}`] = 'Indiquez la banque.';
        if (b.numero_compte.trim().length < 4) e[`b_num_${i}`] = 'Numéro de compte requis.';
        if (b.nom_compte.trim().length < 2) e[`b_nom_${i}`] = 'Intitulé du compte requis.';
      });
    }
    if (n === 6) {
      if (!/^\d{4}$/.test(pin)) e.pin = 'Le code PIN doit comporter 4 chiffres.';
      else if (/^(\d)\1{3}$/.test(pin) || ['1234', '4321', '0123', '9876'].includes(pin)) e.pin = 'Code trop facile à deviner, choisissez-en un autre.';
      if (pin2 !== pin) e.pin2 = 'Les deux codes ne correspondent pas.';
      if (!certifie) e.certifie = 'Veuillez certifier l’exactitude des informations.';
    }
    return e;
  };
  const valider = (n) => {
    const e = erreursEtape(n);
    setErreurs(e);
    return Object.keys(e).length === 0;
  };

  const allerA = (n) => { setEtape(n); setErreurs({}); setErreurServeur(''); setVues(v => (v.includes(n) ? v : [...v, n])); scrollRef.current?.scrollTo?.({ y: 0, animated: true }); };
  const suivant = () => { if (valider(etape)) allerA(etape + 1); };
  const precedent = () => { setErreurs({}); etape === 0 ? navigation.goBack() : allerA(etape - 1); };

  const envoyer = () => {
    for (let n = 0; n < ETAPES.length; n++) {
      const e = erreursEtape(n);
      if (Object.keys(e).length) {
        if (n !== etape) allerA(n);
        setErreurs(e);
        setErreurServeur(n !== etape ? `Complétez l'étape « ${ETAPES[n].titre} » avant d'envoyer.` : '');
        return;
      }
    }
    setEnvoi(true); setErreurServeur('');
    const nettoyerTel = (t) => String(t || '').replace(/[\s.-]/g, '');
    const champs = {
      cooperative: cooperative.trim(),
      sigle: sigle.trim() || undefined,
      description: description.trim() || undefined,
      date_creation: dateCreation || undefined,
      nombre_membres_declares: nbMembres ? parseInt(nbMembres, 10) : undefined,
      phone: nettoyerTel(phone),
      email: email.trim() || undefined,
      id_province: idProvince || undefined,
      id_territoire: idTerritoire || undefined,
      adresse: adresse.trim(),
      isformel: formelle ? 1 : 0,
      forme_juridique: formelle ? forme : undefined,
      cultures_cultivees: cultures,
      a_parcelles_communautaires: aParcelles,
      parcelles_communautaires: aParcelles ? parcelles.map(p => ({ code_parcelle: p.code_parcelle.trim(), superficie_ha: parseFloat(String(p.superficie_ha).replace(',', '.')), adresse: p.adresse.trim() || undefined, culture: p.culture.trim() || undefined })) : [],
      comite_gestion: comite.map(m => ({ nom: m.nom.trim(), role: m.role, ...(m.role === 'Autre' ? { autre_role: m.autre_role.trim() } : {}), ...(m.telephone ? { telephone: nettoyerTel(m.telephone) } : {}) })),
      mobile_money: mobileMoney.map(m => ({ operateur: m.operateur, numero: nettoyerTel(m.numero), nom_compte: m.nom_compte.trim() })),
      comptes_bancaires: banques.map(b => ({ banque: b.banque === 'Autre' ? b.banque_autre.trim() : b.banque, numero_compte: b.numero_compte.trim(), nom_compte: b.nom_compte.trim() })),
      pin,
      document_categorie: docCategorie,
    };
    // Multipart : le document légal est obligatoire (voir backend demande()).
    const fd = new FormData();
    Object.entries(champs).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return;
      fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    });
    if (docFichier?.web) fd.append('document', docFichier.web, docFichier.name);
    else if (docFichier) fd.append('document', { uri: docFichier.uri, type: docFichier.type, name: docFichier.name });
    onRunExternalRQST({
      method: 'POST',
      url: '/cooperatives/cooperative/demande',
      data: fd,
    }, (err, done) => {
      setEnvoi(false);
      if (done?.status === 200) { setResultat(done.data || {}); scrollRef.current?.scrollTo?.({ y: 0, animated: false }); return; }
      const msg = done && typeof done.data === 'string' && done.data.trim() ? done.data
        : done?.status === 429 ? 'Trop de tentatives. Réessayez dans quelques minutes.'
          : !done ? 'Serveur injoignable. Vérifiez votre connexion et réessayez.'
            : "La demande n'a pas pu être envoyée. Vérifiez les informations et réessayez.";
      setErreurServeur(msg);
    });
  };

  // ---------- Contenu des étapes ----------
  const provinceNom = provinces.find(p => p.id === idProvince)?.province;
  const territoireNom = territoires.find(t => t.id === idTerritoire)?.territoire;

  const etape1 = (
    <>
      <Champ label="Nom de la coopérative" requis icon="leaf-outline" placeholder="Nom officiel" value={cooperative} onChangeText={setCooperative} erreur={erreurs.cooperative} maxLength={120} />
      {deuxCol(
        <Champ label="Sigle" icon="pricetag-outline" placeholder="Facultatif" value={sigle} onChangeText={setSigle} maxLength={20} autoCapitalize="characters" />,
        <Champ label="Nombre de membres" icon="people-outline" placeholder="Ex. 120" value={nbMembres} onChangeText={t => setNbMembres(t.replace(/\D/g, ''))} inputMode="numeric" keyboardType="number-pad" erreur={erreurs.nbMembres} />
      )}
      <Champ label="Date de création" icon="calendar-outline" placeholder="AAAA-MM-JJ" value={dateCreation} onChangeText={setDateCreation} maxLength={10} erreur={erreurs.dateCreation} hint="Facultatif" />
      <Champ label="Présentation" multiline placeholder="Activités principales, zone d'intervention, objectifs…" value={description} onChangeText={setDescription} maxLength={600} hint={`${description.length}/600`} />
    </>
  );

  const etape2 = (
    <>
      {deuxCol(
        <Champ label="Téléphone de la coopérative" requis icon="call-outline" placeholder="+243 …" value={phone} onChangeText={setPhone} inputMode="tel" keyboardType="phone-pad" erreur={erreurs.phone} hint="Servira aussi d'identifiant de connexion" />,
        <Champ label="E-mail" icon="mail-outline" placeholder="Facultatif" value={email} onChangeText={setEmail} inputMode="email" keyboardType="email-address" autoCapitalize="none" erreur={erreurs.email} />
      )}
      <Label requis>Province</Label>
      {provinces.length === 0 ? <ActivityIndicator color={VERT} style={{ alignSelf: 'flex-start', marginBottom: 16 }} /> : (
        <View style={{ marginBottom: 16 }}>
          <Puces>
            {provinces.map(p => <Puce key={p.id} label={p.province} actif={idProvince === p.id} onPress={() => { setIdProvince(p.id); setIdTerritoire(null); }} />)}
          </Puces>
          {erreurs.province ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginTop: 6 }}>{erreurs.province}</Text> : null}
        </View>
      )}
      {idProvince && territoiresProvince.length > 0 ? (
        <View style={{ marginBottom: 16 }}>
          <Label>Territoire</Label>
          <Puces>
            {territoiresProvince.map(t => <Puce key={t.id} label={t.territoire} actif={idTerritoire === t.id} onPress={() => setIdTerritoire(idTerritoire === t.id ? null : t.id)} />)}
          </Puces>
        </View>
      ) : null}
      <Champ label="Adresse du siège" requis icon="home-outline" placeholder="Avenue, quartier, village…" value={adresse} onChangeText={setAdresse} erreur={erreurs.adresse} maxLength={200} />
    </>
  );

  const cote = estimerCote({ formelle, forme, docCategorie, aBanque: banques.length > 0 });
  const formeChoisie = FORMES.find(x => x.id === forme);
  const docsLegaux = formelle ? DOCS_LEGAUX_FORMELLE : DOCS_LEGAUX_INFORMELLE;

  const choisirDocument = async () => {
    const accepter = (fichier) => {
      if (fichier.type && !TYPES_FICHIER.includes(fichier.type)) { setErreurs(e => ({ ...e, docFichier: 'Format accepté : PDF, JPG, PNG ou WEBP.' })); return; }
      if (fichier.size && fichier.size > TAILLE_MAX) { setErreurs(e => ({ ...e, docFichier: 'Fichier trop lourd (10 Mo maximum).' })); return; }
      setDocFichier(fichier);
      setErreurs(e => ({ ...e, docFichier: undefined }));
    };
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = TYPES_FICHIER.join(',');
      input.onchange = () => {
        const f = input.files && input.files[0];
        if (f) accepter({ web: f, name: f.name, size: f.size, type: f.type });
      };
      input.click();
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setErreurs(e => ({ ...e, docFichier: "Autorisez l'accès aux photos pour joindre le document." })); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    accepter({ uri: a.uri, name: a.fileName || `document-${Date.now()}.jpg`, size: a.fileSize, type: a.mimeType || 'image/jpeg' });
  };

  const tailleLisible = (o) => (!o ? '' : o > 1024 * 1024 ? `${(o / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`);

  const etape3 = (
    <>
      <Label>La coopérative est-elle immatriculée ou en cours d'immatriculation ?</Label>
      <Interrupteur valeur={formelle} onChange={(v) => { setFormelle(v); if (!v) setForme(''); setDocCategorie(''); }} oui="Oui, formelle" non="Non, informelle" />

      {formelle ? (
        <View style={{ marginBottom: 18 }}>
          <Label requis>Forme juridique</Label>
          <View style={{ gap: 10 }}>
            {FORMES.filter(f => !f.autre || forme === f.id).map(f => {
              const actif = forme === f.id;
              return (
                <Pressable key={f.id} onPress={() => setForme(f.id)} role="radio" aria-checked={actif}
                  style={({ pressed }) => [{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 14, borderWidth: actif ? 2 : 1.5, borderColor: actif ? VERT : LINE, backgroundColor: actif ? '#F2FAF5' : '#FFFFFF' }, pressed && { opacity: 0.85 }]}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: actif ? VERT : '#B8C4BE', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
                    {actif ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: VERT }} /> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontFamily: F.s, fontSize: 14, lineHeight: 20, color: INK }}>{f.label}</Text>
                    <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: MUTED, marginTop: 2 }}>{f.desc}</Text>
                    {f.min ? <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 17, color: VERT_FONCE, marginTop: 4 }}>{f.min} membres minimum</Text> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          {!formeChoisie?.autre ? (
            <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#8A968F', marginTop: 10 }}>
              Structure déjà enregistrée sous un autre cadre ?{' '}
              {FORMES.filter(f => f.autre).map((f, k) => (
                <Text key={f.id} onPress={() => setForme(f.id)} style={{ fontFamily: F.m, color: VERT }}>{k ? ' · ' : ''}{f.label}</Text>
              ))}
            </Text>
          ) : null}
          {erreurs.forme ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginTop: 8 }}>{erreurs.forme}</Text> : null}

          {formeChoisie ? (
            <View style={{ marginTop: 14, backgroundColor: SOFT, borderRadius: 14, padding: 14 }}>
              <Text style={{ fontFamily: F.s, fontSize: 13, lineHeight: 19, color: INK, marginBottom: 8 }}>Pièces du dossier de formalisation</Text>
              {formeChoisie.obligatoires.map(c => {
                const ok = c === docCategorie && !!docFichier;
                return (
                  <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                    <SafeIcon IconComponent={Ionicons} name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={17} color={ok ? VERT : '#A3ADA8'} />
                    <Text style={{ flex: 1, fontFamily: ok ? F.m : F.r, fontSize: 13, lineHeight: 18, color: ok ? VERT_FONCE : '#4A5650' }}>{DOCS[c]}</Text>
                  </View>
                );
              })}
              <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#8A968F', marginTop: 6 }}>Une pièce suffit pour déposer la demande ; les autres s'ajoutent ensuite depuis l'espace coopérative.</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10, backgroundColor: '#FFF8EB', borderRadius: 12, padding: 12, marginBottom: 18 }}>
          <SafeIcon IconComponent={Ionicons} name="information-circle-outline" size={18} color="#B54708" />
          <Text style={{ flex: 1, fontFamily: F.r, fontSize: 12, lineHeight: 18, color: '#7A2E0E' }}>
            Une organisation informelle peut déposer sa demande avec une attestation de reconnaissance (autorité locale ou Développement rural). L'immatriculation au Registre des Sociétés Coopératives (SNCOOP) améliorera sa cote.
          </Text>
        </View>
      )}

      {/* Document légal obligatoire */}
      <Label requis>Document légal à joindre</Label>
      <Puces>{docsLegaux.map(c => <Puce key={c} label={DOCS[c]} actif={docCategorie === c} onPress={() => setDocCategorie(c)} />)}</Puces>
      {erreurs.docCategorie ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginTop: 6 }}>{erreurs.docCategorie}</Text> : null}

      <View style={{ height: 12 }} />
      {docFichier ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#9ED3B4', backgroundColor: '#F2FAF5' }}>
          <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
            <SafeIcon IconComponent={Ionicons} name={docFichier.type === 'application/pdf' ? 'document-text-outline' : 'image-outline'} size={20} color={VERT} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: F.m, fontSize: 13, lineHeight: 18, color: INK }}>{docFichier.name}</Text>
            <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: MUTED }}>{[docCategorie ? DOCS[docCategorie] : null, tailleLisible(docFichier.size)].filter(Boolean).join(' · ')}</Text>
          </View>
          <Pressable onPress={choisirDocument} hitSlop={6} style={({ pressed }) => [{ paddingHorizontal: 8, paddingVertical: 6 }, pressed && { opacity: 0.6 }]}>
            <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 16, color: VERT }}>Changer</Text>
          </Pressable>
          <Pressable onPress={() => setDocFichier(null)} hitSlop={6} aria-label="Retirer le document" style={({ pressed }) => [{ padding: 4 }, pressed && { opacity: 0.6 }]}>
            <SafeIcon IconComponent={Ionicons} name="close" size={18} color="#6B7770" />
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={choisirDocument}
          style={({ pressed }) => [{ alignItems: 'center', gap: 6, paddingVertical: 22, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: erreurs.docFichier ? '#F04438' : '#9ED3B4', backgroundColor: '#F7FCF9' }, pressed && { opacity: 0.8 }]}>
          <SafeIcon IconComponent={Ionicons} name="cloud-upload-outline" size={28} color={VERT} />
          <Text style={{ fontFamily: F.s, fontSize: 14, lineHeight: 20, color: VERT_FONCE }}>Joindre le document</Text>
          <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: '#8A968F' }}>{Platform.OS === 'web' ? 'PDF, JPG, PNG ou WEBP · 10 Mo max.' : 'Photo du document · 10 Mo max.'}</Text>
        </Pressable>
      )}
      {erreurs.docFichier ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginTop: 6 }}>{erreurs.docFichier}</Text> : null}

      {/* Cote de formalisation estimée */}
      <View style={{ marginTop: 20, borderRadius: 14, borderWidth: 1, borderColor: LINE, padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <Text style={{ fontFamily: F.s, fontSize: 13, lineHeight: 19, color: INK }}>Cote de formalisation estimée</Text>
          <Text style={{ fontFamily: F.s, fontSize: 15, lineHeight: 20, color: cote.total >= 50 ? VERT_FONCE : '#B54708' }}>{cote.total}/100</Text>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#EEF3F0', overflow: 'hidden' }}>
          <View style={{ width: `${Math.min(100, cote.total)}%`, height: '100%', borderRadius: 4, backgroundColor: cote.total >= 50 ? VERT : '#F79009' }} />
        </View>
        <Text style={{ fontFamily: F.m, fontSize: 12, lineHeight: 17, color: MUTED, marginTop: 8 }}>{cote.palier}</Text>
        {cote.manquants.length ? (
          <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#8A968F', marginTop: 2 }}>
            Pour progresser, ajoutez ensuite : {cote.manquants.slice(0, 3).map(c => DOCS[c]).join(', ')}{cote.manquants.length > 3 ? '…' : '.'}
          </Text>
        ) : !formelle ? (
          <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#8A968F', marginTop: 2 }}>L'immatriculation SNCOOP (SCOOPS ou SCOOP-CA) est la prochaine étape pour progresser.</Text>
        ) : null}
      </View>
    </>
  );

  const etapeActivites = (
    <>
      <Label>Cultures pratiquées</Label>
      <Puces>
        {[...CULTURES, ...cultures.filter(c => !CULTURES.includes(c))].map(c => (
          <Puce key={c} label={c} actif={cultures.includes(c)} onPress={() => setCultures(l => l.includes(c) ? l.filter(x => x !== c) : [...l, c])} />
        ))}
      </Puces>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 18 }}>
        <Champ style={{ flex: 1, marginBottom: 0 }} placeholder="Autre culture…" value={cultureLibre} onChangeText={setCultureLibre} maxLength={40}
          onSubmitEditing={() => { const c = cultureLibre.trim(); if (c && !cultures.includes(c)) setCultures(l => [...l, c]); setCultureLibre(''); }} />
        <Pressable onPress={() => { const c = cultureLibre.trim(); if (c && !cultures.includes(c)) setCultures(l => [...l, c]); setCultureLibre(''); }}
          style={({ pressed }) => [{ width: 50, height: 50, borderRadius: 12, backgroundColor: VERT, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.8 }]} aria-label="Ajouter la culture">
          <SafeIcon IconComponent={Ionicons} name="add" size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      <Label>Possède-t-elle des parcelles communautaires ?</Label>
      <Interrupteur valeur={aParcelles} onChange={(v) => { setAParcelles(v); if (v && parcelles.length === 0) setParcelles([{ code_parcelle: '', superficie_ha: '', adresse: '', culture: '' }]); }} />
      {aParcelles ? (
        <>
          {parcelles.map((p, i) => (
            <Bloc key={i} titre={`Parcelle ${i + 1}`} onSupprimer={parcelles.length > 1 ? () => setParcelles(l => l.filter((_, j) => j !== i)) : null}>
              {deuxCol(
                <Champ label="Nom ou code" requis placeholder="Ex. Champ communautaire A" value={p.code_parcelle} onChangeText={v => majParcelle(i, 'code_parcelle', v)} erreur={erreurs[`parcelle_code_${i}`]} />,
                <Champ label="Superficie (ha)" requis placeholder="Ex. 2,5" value={String(p.superficie_ha)} onChangeText={v => majParcelle(i, 'superficie_ha', v.replace(/[^\d.,]/g, ''))} inputMode="decimal" keyboardType="decimal-pad" erreur={erreurs[`parcelle_sup_${i}`]} />
              )}
              {deuxCol(
                <Champ label="Localisation" placeholder="Facultatif" value={p.adresse} onChangeText={v => majParcelle(i, 'adresse', v)} style={{ marginBottom: 0 }} />,
                <Champ label="Culture principale" placeholder="Facultatif" value={p.culture} onChangeText={v => majParcelle(i, 'culture', v)} style={{ marginBottom: 0 }} />
              )}
            </Bloc>
          ))}
          {erreurs.parcelles ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginBottom: 8 }}>{erreurs.parcelles}</Text> : null}
          {parcelles.length < 10 ? <BoutonAjout label="Ajouter une parcelle" onPress={() => setParcelles(l => [...l, { code_parcelle: '', superficie_ha: '', adresse: '', culture: '' }])} /> : null}
        </>
      ) : null}
    </>
  );

  const etape4 = (
    <>
      <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: MUTED, marginBottom: 14 }}>
        Indiquez au moins le président ou coordonnateur. Ces personnes pourront être contactées lors de la vérification.
      </Text>
      {comite.map((m, i) => (
        <Bloc key={i} titre={`Responsable ${i + 1}`} onSupprimer={comite.length > 1 ? () => setComite(l => l.filter((_, j) => j !== i)) : null}>
          {deuxCol(
            <Champ label="Nom complet" requis icon="person-outline" placeholder="Nom, postnom, prénom" value={m.nom} onChangeText={v => majComite(i, 'nom', v)} erreur={erreurs[`comite_nom_${i}`]} />,
            <Champ label="Téléphone" icon="call-outline" placeholder="Facultatif" value={m.telephone} onChangeText={v => majComite(i, 'telephone', v)} inputMode="tel" keyboardType="phone-pad" erreur={erreurs[`comite_tel_${i}`]} />
          )}
          <Label requis>Rôle</Label>
          <Puces>{ROLES.map(r => <Puce key={r} label={r.split('/')[0]} actif={m.role === r} onPress={() => majComite(i, 'role', r)} />)}</Puces>
          {m.role === 'Autre' ? <Champ style={{ marginTop: 12, marginBottom: 0 }} placeholder="Précisez le rôle" value={m.autre_role} onChangeText={v => majComite(i, 'autre_role', v)} erreur={erreurs[`comite_autre_${i}`]} /> : null}
        </Bloc>
      ))}
      {erreurs.comite ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginBottom: 8 }}>{erreurs.comite}</Text> : null}
      {comite.length < 10 ? <BoutonAjout label="Ajouter un responsable" onPress={() => setComite(l => [...l, { nom: '', role: 'Secrétaire général', autre_role: '', telephone: '' }])} /> : null}
    </>
  );

  const etape5 = (
    <>
      <Text style={{ fontFamily: F.s, fontSize: 15, lineHeight: 22, color: INK, marginBottom: 4 }}>Mobile Money <Text style={{ color: '#D92D20' }}>*</Text></Text>
      <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#8A968F', marginBottom: 12 }}>De 1 à 4 comptes, pour recevoir le paiement des ventes.</Text>
      {mobileMoney.map((m, i) => (
        <Bloc key={i} titre={`Compte ${i + 1}`} onSupprimer={mobileMoney.length > 1 ? () => setMobileMoney(l => l.filter((_, j) => j !== i)) : null}>
          <Label requis>Opérateur</Label>
          <Puces>{OPERATEURS.map(o => <Puce key={o} label={o} actif={m.operateur === o} onPress={() => majMM(i, 'operateur', o)} />)}</Puces>
          {erreurs[`mm_op_${i}`] ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginTop: 6 }}>{erreurs[`mm_op_${i}`]}</Text> : null}
          <View style={{ height: 12 }} />
          {deuxCol(
            <Champ label="Numéro" requis icon="phone-portrait-outline" placeholder="+243 …" value={m.numero} onChangeText={v => majMM(i, 'numero', v)} inputMode="tel" keyboardType="phone-pad" erreur={erreurs[`mm_num_${i}`]} style={{ marginBottom: large ? 0 : 16 }} />,
            <Champ label="Titulaire du compte" requis icon="person-outline" placeholder="Nom enregistré" value={m.nom_compte} onChangeText={v => majMM(i, 'nom_compte', v)} erreur={erreurs[`mm_nom_${i}`]} style={{ marginBottom: 0 }} />
          )}
        </Bloc>
      ))}
      {mobileMoney.length < 4 ? <BoutonAjout label="Ajouter un compte Mobile Money" onPress={() => setMobileMoney(l => [...l, { operateur: '', numero: '', nom_compte: '' }])} /> : null}

      <Text style={{ fontFamily: F.s, fontSize: 15, lineHeight: 22, color: INK, marginTop: 24, marginBottom: 4 }}>Comptes bancaires</Text>
      <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#8A968F', marginBottom: 12 }}>Facultatif, jusqu'à 4 comptes.</Text>
      {banques.map((b, i) => (
        <Bloc key={i} titre={`Compte bancaire ${i + 1}`} onSupprimer={() => setBanques(l => l.filter((_, j) => j !== i))}>
          <Label requis>Banque</Label>
          <Puces>{BANQUES.map(o => <Puce key={o} label={o} actif={b.banque === o} onPress={() => majBanque(i, 'banque', o)} />)}</Puces>
          {b.banque === 'Autre' ? <Champ style={{ marginTop: 12, marginBottom: 0 }} placeholder="Nom de la banque" value={b.banque_autre} onChangeText={v => majBanque(i, 'banque_autre', v)} /> : null}
          {erreurs[`b_banque_${i}`] ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginTop: 6 }}>{erreurs[`b_banque_${i}`]}</Text> : null}
          <View style={{ height: 12 }} />
          {deuxCol(
            <Champ label="Numéro de compte" requis icon="card-outline" placeholder="N° de compte" value={b.numero_compte} onChangeText={v => majBanque(i, 'numero_compte', v)} erreur={erreurs[`b_num_${i}`]} style={{ marginBottom: large ? 0 : 16 }} />,
            <Champ label="Intitulé du compte" requis icon="person-outline" placeholder="Nom du titulaire" value={b.nom_compte} onChangeText={v => majBanque(i, 'nom_compte', v)} erreur={erreurs[`b_nom_${i}`]} style={{ marginBottom: 0 }} />
          )}
        </Bloc>
      ))}
      {banques.length < 4 ? <BoutonAjout label="Ajouter un compte bancaire" onPress={() => setBanques(l => [...l, { banque: '', banque_autre: '', numero_compte: '', nom_compte: '' }])} /> : null}
    </>
  );

  const ligneRecap = (k, v) => (
    <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#EEF3F0' }}>
      <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: MUTED }}>{k}</Text>
      <Text style={{ fontFamily: F.m, fontSize: 13, lineHeight: 19, color: INK, flexShrink: 1, textAlign: 'right' }}>{v}</Text>
    </View>
  );

  const etape6 = (
    <>
      <View style={{ backgroundColor: SOFT, borderRadius: 14, padding: 16, marginBottom: 20 }}>
        <Text style={{ fontFamily: F.s, fontSize: 14, lineHeight: 20, color: INK, marginBottom: 6 }}>Récapitulatif</Text>
        {ligneRecap('Coopérative', `${cooperative}${sigle ? ` (${sigle})` : ''}`)}
        {ligneRecap('Téléphone', phone || '—')}
        {ligneRecap('Localisation', [territoireNom, provinceNom].filter(Boolean).join(', ') || '—')}
        {ligneRecap('Statut', formelle ? (formeChoisie?.label || 'Formelle') : 'Informelle')}
        {ligneRecap('Document légal', docFichier ? DOCS[docCategorie] || docFichier.name : '—')}
        {ligneRecap('Cote estimée', `${cote.total}/100 · ${cote.palier}`)}
        {ligneRecap('Cultures', cultures.length ? cultures.join(', ') : '—')}
        {ligneRecap('Responsables', String(comite.length))}
        {ligneRecap('Mobile Money', mobileMoney.map(m => m.operateur).filter(Boolean).join(', ') || '—')}
      </View>

      <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: MUTED, marginBottom: 14 }}>
        Ce code servira à la coopérative pour se connecter au POS, une fois la demande validée.
      </Text>
      <SaisiePin label="Code PIN" valeur={pin} onChange={setPin} erreur={erreurs.pin} />
      <SaisiePin label="Confirmez le code PIN" valeur={pin2} onChange={setPin2} erreur={erreurs.pin2} />

      <Pressable onPress={() => setCertifie(!certifie)} role="checkbox" aria-checked={certifie} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 4 }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: erreurs.certifie ? '#F04438' : certifie ? VERT : '#B8C4BE', backgroundColor: certifie ? VERT : '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
          {certifie ? <SafeIcon IconComponent={Ionicons} name="checkmark" size={15} color="#FFFFFF" /> : null}
        </View>
        <Text style={{ flex: 1, fontFamily: F.r, fontSize: 13, lineHeight: 19, color: '#2F3A35' }}>
          Je certifie que ces informations sont exactes et j'accepte qu'elles soient vérifiées par l'équipe HewAgri.
        </Text>
      </Pressable>
      {erreurs.certifie ? <Text style={{ fontFamily: F.r, fontSize: 12, color: '#D92D20', marginTop: 6, marginLeft: 34 }}>{erreurs.certifie}</Text> : null}
    </>
  );

  const contenus = [etape1, etape2, etape3, etapeActivites, etape4, etape5, etape6];
  const derniere = etape === ETAPES.length - 1;

  // ---------- Écran de confirmation ----------
  if (resultat) {
    return (
      <View style={{ flex: 1, backgroundColor: VERT_FONCE }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}>
          <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 22, padding: 28, alignItems: 'center', ...Shadows.shadow.xl }}>
            <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#EAF6EF', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
              <SafeIcon IconComponent={Ionicons} name="checkmark-circle" size={48} color={VERT} />
            </View>
            <Text style={{ fontFamily: F.s, fontSize: 22, lineHeight: 30, color: INK, textAlign: 'center' }}>Demande envoyée</Text>
            <Text style={{ fontFamily: F.r, fontSize: 14, lineHeight: 21, color: MUTED, textAlign: 'center', marginTop: 8 }}>
              La demande de « {cooperative.trim()} » est en cours d'examen. Vous serez contacté au {phone} après vérification.
            </Text>
            {resultat.num_enregistrement ? (
              <View style={{ alignSelf: 'stretch', backgroundColor: SOFT, borderRadius: 14, padding: 16, marginTop: 20, alignItems: 'center' }}>
                <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 16, color: MUTED }}>Référence de la demande</Text>
                <Text selectable style={{ fontFamily: F.s, fontSize: 20, lineHeight: 28, color: INK, letterSpacing: 1, marginTop: 4 }}>{resultat.num_enregistrement}</Text>
                <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 17, color: '#8A968F', textAlign: 'center', marginTop: 6 }}>Conservez-la : elle pourra servir d'identifiant avec votre code PIN.</Text>
              </View>
            ) : null}
            <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 20 }}>
              {['Vérification des informations par l\'équipe HewAgri', 'Validation par l\'administrateur', 'Connexion au POS avec votre code PIN'].map((t, i) => (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: i === 0 ? VERT : '#EEF3F0', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.s, fontSize: 12, lineHeight: 16, color: i === 0 ? '#FFFFFF' : MUTED }}>{i + 1}</Text>
                  </View>
                  <Text style={{ flex: 1, fontFamily: F.m, fontSize: 13, lineHeight: 19, color: '#2F3A35' }}>{t}</Text>
                </View>
              ))}
            </View>
            <Pressable onPress={() => navigation.navigate(routes['auth'])} style={({ pressed }) => [{ alignSelf: 'stretch', marginTop: 26, minHeight: 52, borderRadius: 12, backgroundColor: VERT, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.88 }]}>
              <Text style={{ fontFamily: F.s, fontSize: 15, lineHeight: 22, color: '#FFFFFF' }}>Retour à la connexion</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---------- Assistant ----------
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#EEF3F0' }}>
      {/* En-tête */}
      <View style={{ backgroundColor: VERT_FONCE, paddingTop: 18, paddingBottom: 56, paddingHorizontal: 20 }}>
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={precedent} hitSlop={10} aria-label="Retour" style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.7 }]}>
              <SafeIcon IconComponent={Ionicons} name="arrow-back" size={20} color="#FFFFFF" />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: F.s, fontSize: 18, lineHeight: 26, color: '#FFFFFF' }}>Devenir coopérative partenaire</Text>
              <Text numberOfLines={1} style={{ fontFamily: F.r, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.8)' }}>Étape {etape + 1} sur {ETAPES.length} · {ETAPES[etape].titre}</Text>
            </View>
          </View>
          {/* Indicateur d'étapes - cliquable pour consulter n'importe quelle étape */}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 22 }}>
            {ETAPES.map((e, i) => {
              const actif = i === etape;
              const vue = vues.includes(i) && !actif;
              const complete = vue && Object.keys(erreursEtape(i)).length === 0;
              const fait = complete;
              const aCompleter = vue && !complete;
              return (
                <React.Fragment key={e.titre}>
                  <Pressable
                    onPress={() => !actif && allerA(i)}
                    aria-label={`Étape ${i + 1} : ${e.titre}${complete ? ' (complète)' : aCompleter ? ' (à compléter)' : ''}`}
                    hitSlop={8}
                    style={({ pressed, hovered }) => [{ alignItems: 'center', gap: 6, cursor: actif ? 'default' : 'pointer' }, (pressed || hovered) && !actif && { opacity: 0.8, transform: [{ scale: 1.06 }] }]}
                  >
                    <View style={{ width: actif ? 38 : 32, height: actif ? 38 : 32, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: actif || fait ? '#FFFFFF' : 'rgba(255,255,255,0.16)', borderWidth: actif ? 3 : 1, borderColor: actif ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.25)' }}>
                      {fait ? <SafeIcon IconComponent={Ionicons} name="checkmark" size={17} color={VERT} />
                        : <SafeIcon IconComponent={Ionicons} name={e.icon} size={actif ? 18 : 16} color={actif ? VERT : 'rgba(255,255,255,0.9)'} />}
                      {aCompleter ? (
                        <View style={{ position: 'absolute', top: -3, right: -3, width: 14, height: 14, borderRadius: 7, backgroundColor: '#F79009', borderWidth: 2, borderColor: VERT_FONCE, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontFamily: F.s, fontSize: 8, lineHeight: 10, color: '#FFFFFF' }}>!</Text>
                        </View>
                      ) : null}
                    </View>
                    {width >= 600 ? <Text style={{ fontFamily: actif ? F.s : F.m, fontSize: 11, lineHeight: 14, color: actif || fait ? '#FFFFFF' : 'rgba(255,255,255,0.75)' }}>{e.titre}</Text> : null}
                  </Pressable>
                  {i < ETAPES.length - 1 ? <View style={{ flex: 1, height: 2, marginHorizontal: 6, marginBottom: width >= 600 ? 20 : 0, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 1 }} /> : null}
                </React.Fragment>
              );
            })}
          </View>
        </View>
      </View>

      <ScrollView ref={scrollRef} style={{ flex: 1, marginTop: -40 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, padding: large ? 28 : 20, ...Shadows.shadow.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: '#EAF6EF', alignItems: 'center', justifyContent: 'center' }}>
              <SafeIcon IconComponent={Ionicons} name={ETAPES[etape].icon} size={22} color={VERT} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.s, fontSize: 18, lineHeight: 25, color: INK }}>{ETAPES[etape].titre}</Text>
              <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 18, color: MUTED }}>{ETAPES[etape].sous}</Text>
            </View>
          </View>

          {contenus[etape]}

          {erreurServeur ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FDECEC', borderRadius: 10, padding: 12, marginTop: 18 }}>
              <SafeIcon IconComponent={Ionicons} name="alert-circle-outline" size={20} color="#D92D20" />
              <Text style={{ flex: 1, fontFamily: F.r, fontSize: 13, lineHeight: 19, color: '#B42318' }}>{erreurServeur}</Text>
            </View>
          ) : null}

          {/* Navigation */}
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 26 }}>
            <Pressable onPress={precedent} disabled={envoi} style={({ pressed }) => [{ flex: large ? 0 : 1, minWidth: 130, minHeight: 52, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1.5, borderColor: LINE, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }, pressed && { backgroundColor: SOFT }]}>
              <SafeIcon IconComponent={Ionicons} name="chevron-back" size={18} color="#4A5650" />
              <Text style={{ fontFamily: F.m, fontSize: 15, lineHeight: 22, color: '#4A5650' }}>{etape === 0 ? 'Annuler' : 'Précédent'}</Text>
            </Pressable>
            <Pressable onPress={derniere ? envoyer : suivant} disabled={envoi} role="button" style={({ pressed }) => [{ flex: 1, minHeight: 52, borderRadius: 12, backgroundColor: VERT, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, ...Shadows.shadow.md }, (pressed || envoi) && { opacity: 0.85 }]}>
              {envoi ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}
              <Text style={{ fontFamily: F.s, fontSize: 15, lineHeight: 22, color: '#FFFFFF' }}>{envoi ? 'Envoi…' : derniere ? 'Envoyer la demande' : 'Continuer'}</Text>
              {!envoi ? <SafeIcon IconComponent={Ionicons} name={derniere ? 'send' : 'chevron-forward'} size={17} color="#FFFFFF" /> : null}
            </Pressable>
          </View>
        </View>
        <Text style={{ fontFamily: F.r, fontSize: 12, lineHeight: 18, color: '#8A968F', textAlign: 'center', marginTop: 16 }}>
          Votre demande sera examinée par l'équipe HewAgri avant activation.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
