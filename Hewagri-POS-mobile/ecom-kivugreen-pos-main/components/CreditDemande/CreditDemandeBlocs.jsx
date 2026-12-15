/**
 * Blocs du formulaire « Demande de crédit agricole » (POS) :
 * - BlocSection : carte numérotée d'une étape du formulaire ;
 * - SelecteurMotifs : objet du financement, multi-sélection + « Autre » ;
 * - SelecteurGaranties : question Oui/Non puis garanties multiples
 *   (valeur estimée facultative) + « Autre » ;
 * - RecapDemande : résumé avant confirmation.
 *
 * Les référentiels viennent du backend (GET /credits/referentiel/motifs-garanties,
 * voir helper.creditmotifs.ts) ; REFERENTIEL_SECOURS sert hors-ligne. Les
 * codes doivent rester identiques à ceux du backend.
 */
import * as React from "react";
import { Text, TextInput, TouchableOpacity, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Spacing, BorderRadius } from "../../assets/styles/Styles";

export const CODE_AUTRE = "autre";

export const REFERENTIEL_SECOURS = {
  motifs: [
    { code: "semences", libelle: "Semences et plants", groupe: "Intrants", aide: "Semences améliorées, boutures, plants" },
    { code: "engrais", libelle: "Engrais et amendements", groupe: "Intrants", aide: "NPK, urée, chaux, compost" },
    { code: "phytosanitaires", libelle: "Produits phytosanitaires", groupe: "Intrants", aide: "Traitements contre maladies et ravageurs" },
    { code: "preparation_sol", libelle: "Préparation du sol et labour", groupe: "Production", aide: "Défrichage, labour, billonnage" },
    { code: "main_oeuvre", libelle: "Main-d'œuvre agricole", groupe: "Production", aide: "Plantation, sarclage, récolte" },
    { code: "location_terre", libelle: "Location ou extension de terre", groupe: "Production" },
    { code: "irrigation", libelle: "Irrigation et eau", groupe: "Équipement", aide: "Pompe, tuyaux, arrosage" },
    { code: "materiel", libelle: "Petit matériel agricole", groupe: "Équipement", aide: "Houes, machettes, pulvérisateurs" },
    { code: "post_recolte", libelle: "Séchage, stockage et conditionnement", groupe: "Après récolte", aide: "Bâches, sacs, magasin" },
    { code: "transformation", libelle: "Transformation des produits", groupe: "Après récolte", aide: "Moulin, décortiqueuse, presse" },
    { code: "transport", libelle: "Transport et commercialisation", groupe: "Après récolte" },
    { code: "elevage", libelle: "Élevage", groupe: "Diversification", aide: "Animaux, aliments, soins vétérinaires" },
    { code: "certification", libelle: "Certification et qualité", groupe: "Diversification", aide: "Bio, commerce équitable, analyses" },
    { code: "fonds_roulement", libelle: "Fonds de roulement / collecte", groupe: "Diversification", aide: "Préfinancement de la collecte" },
  ],
  garanties: [
    { code: "caution_cooperative", libelle: "Caution de la coopérative", groupe: "Cautions" },
    { code: "caution_solidaire", libelle: "Caution solidaire (groupe de membres)", groupe: "Cautions" },
    { code: "avaliste", libelle: "Aval d'une personne (avaliste)", groupe: "Cautions" },
    { code: "epargne_bloquee", libelle: "Épargne bloquée / dépôt de garantie", groupe: "Financières" },
    { code: "domiciliation_ventes", libelle: "Domiciliation des ventes à la coopérative", groupe: "Financières", aide: "Remboursement prélevé sur les livraisons" },
    { code: "recolte_future", libelle: "Nantissement de la récolte à venir", groupe: "Production" },
    { code: "warrantage", libelle: "Warrantage (stock entreposé)", groupe: "Production" },
    { code: "materiel", libelle: "Nantissement de matériel ou équipement", groupe: "Biens" },
    { code: "betail", libelle: "Bétail", groupe: "Biens" },
    { code: "titre_foncier", libelle: "Titre foncier / certificat d'enregistrement", groupe: "Foncier" },
    { code: "foncier_coutumier", libelle: "Attestation foncière coutumière", groupe: "Foncier" },
  ],
};

const ICONES_MOTIFS = {
  semences: "leaf-outline", engrais: "flask-outline", phytosanitaires: "bug-outline",
  preparation_sol: "construct-outline", main_oeuvre: "people-outline", location_terre: "map-outline",
  irrigation: "water-outline", materiel: "hammer-outline", post_recolte: "cube-outline",
  transformation: "cog-outline", transport: "bus-outline", elevage: "paw-outline",
  certification: "ribbon-outline", fonds_roulement: "wallet-outline",
};
const ICONES_GARANTIES = {
  caution_cooperative: "business-outline", caution_solidaire: "people-circle-outline", avaliste: "person-add-outline",
  epargne_bloquee: "lock-closed-outline", domiciliation_ventes: "swap-horizontal-outline",
  recolte_future: "leaf-outline", warrantage: "file-tray-stacked-outline", materiel: "hammer-outline",
  betail: "paw-outline", titre_foncier: "document-text-outline", foncier_coutumier: "reader-outline",
};

const VERT = Colors.primary[500];
const grouper = (liste) =>
  liste.reduce((acc, it) => {
    (acc[it.groupe] = acc[it.groupe] || []).push(it);
    return acc;
  }, {});

export const formatMontant = (n) =>
  isFinite(n) ? Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "";

/* ------------------------------------------------------------------ */
export const BlocSection = ({ numero, icone, titre, sousTitre, droite, erreur, children }) => (
  <View style={[s.carte, erreur && { borderColor: Colors.danger.main + "80" }]}>
    <View style={s.carteEntete}>
      <View style={s.pastille}>
        {numero ? <Text style={s.pastilleTexte}>{numero}</Text> : <Ionicons name={icone} size={16} color={VERT} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.carteTitre}>{titre}</Text>
        {!!sousTitre && <Text style={s.carteSousTitre}>{sousTitre}</Text>}
      </View>
      {droite}
    </View>
    {children}
    {!!erreur && (
      <View style={s.erreurLigne}>
        <Ionicons name="alert-circle" size={14} color={Colors.danger.main} />
        <Text style={s.erreurTexte}>{erreur}</Text>
      </View>
    )}
  </View>
);

export const Compteur = ({ n, libelle }) =>
  n > 0 ? (
    <View style={s.compteur}>
      <Text style={s.compteurTexte}>{n} {libelle}{n > 1 ? "s" : ""}</Text>
    </View>
  ) : null;

const Coche = ({ actif }) => (
  <View style={[s.coche, actif && s.cocheActive]}>
    {actif && <Ionicons name="checkmark" size={13} color={Colors.whiteColor} />}
  </View>
);

/* ------------------------------------------------------------------ */
export const SelecteurMotifs = ({ referentiel, motifs, motifAutre, onChange, desactive }) => {
  const groupes = React.useMemo(() => grouper(referentiel || []), [referentiel]);
  const basculer = (code) =>
    onChange({
      motifs: motifs.includes(code) ? motifs.filter((c) => c !== code) : [...motifs, code],
      motifAutre,
    });
  const autreActif = motifs.includes(CODE_AUTRE);

  return (
    <View>
      {Object.keys(groupes).map((g) => (
        <View key={g} style={{ marginBottom: Spacing.md }}>
          <Text style={s.groupe}>{g}</Text>
          <View style={s.grilleChips}>
            {groupes[g].map((m) => {
              const actif = motifs.includes(m.code);
              return (
                <TouchableOpacity
                  key={m.code}
                  disabled={desactive}
                  onPress={() => basculer(m.code)}
                  activeOpacity={0.85}
                  style={[s.chipMotif, actif && s.chipMotifActif]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: actif }}
                >
                  <View style={[s.chipIcone, actif && { backgroundColor: Colors.whiteColor }]}>
                    <Ionicons name={ICONES_MOTIFS[m.code] || "pricetag-outline"} size={16} color={VERT} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.chipLibelle, actif && { color: Colors.primary[700] }]} numberOfLines={2}>
                      {m.libelle}
                    </Text>
                    {!!m.aide && <Text style={s.chipAide} numberOfLines={1}>{m.aide}</Text>}
                  </View>
                  <Coche actif={actif} />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}

      <TouchableOpacity
        disabled={desactive}
        onPress={() => basculer(CODE_AUTRE)}
        activeOpacity={0.85}
        style={[s.chipMotif, s.chipAutre, autreActif && s.chipMotifActif]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: autreActif }}
      >
        <View style={[s.chipIcone, autreActif && { backgroundColor: Colors.whiteColor }]}>
          <Ionicons name="create-outline" size={16} color={VERT} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.chipLibelle, autreActif && { color: Colors.primary[700] }]}>Autre motif</Text>
          <Text style={s.chipAide}>Un besoin qui n'est pas dans la liste</Text>
        </View>
        <Coche actif={autreActif} />
      </TouchableOpacity>
      {autreActif && (
        <TextInput
          value={motifAutre}
          onChangeText={(t) => onChange({ motifs, motifAutre: t })}
          placeholder="Ex. achat de ruches, construction d'un séchoir…"
          placeholderTextColor={Colors.text.placeholder}
          maxLength={200}
          editable={!desactive}
          style={s.champ}
        />
      )}
    </View>
  );
};

/* ------------------------------------------------------------------ */
const LigneGarantie = ({ code, libelle, aide, icone, sel, garantieAutre, desactive, onToggle, onValeur, onAutre }) => (
  <View style={[s.ligneGarantie, sel && s.ligneGarantieActive]}>
    <TouchableOpacity
      disabled={desactive}
      onPress={() => onToggle(code)}
      activeOpacity={0.85}
      style={s.ligneGarantieHaut}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!sel }}
    >
      <Ionicons name={icone} size={18} color={sel ? VERT : Colors.text.secondary} />
      <View style={{ flex: 1 }}>
        <Text style={[s.chipLibelle, sel && { color: Colors.primary[700] }]}>{libelle}</Text>
        {!!aide && <Text style={s.chipAide}>{aide}</Text>}
      </View>
      <Coche actif={!!sel} />
    </TouchableOpacity>
    {!!sel && (
      <View style={s.ligneGarantieBas}>
        {code === CODE_AUTRE && (
          <TextInput
            value={garantieAutre}
            onChangeText={onAutre}
            placeholder="Décrivez la garantie (ex. moto, maison, parcelle…)"
            placeholderTextColor={Colors.text.placeholder}
            maxLength={200}
            editable={!desactive}
            style={[s.champ, { marginTop: 0, marginBottom: Spacing.sm }]}
          />
        )}
        <View style={s.valeurLigne}>
          <Text style={s.valeurLibelle}>Valeur estimée</Text>
          <View style={s.valeurChamp}>
            <TextInput
              value={sel.valeur_cdf}
              onChangeText={(t) => onValeur(code, t)}
              placeholder="Facultatif"
              placeholderTextColor={Colors.text.placeholder}
              keyboardType="numeric"
              maxLength={13}
              editable={!desactive}
              style={s.valeurInput}
            />
            <Text style={s.valeurDevise}>CDF</Text>
          </View>
        </View>
      </View>
    )}
  </View>
);

export const SelecteurGaranties = ({ referentiel, aGarantie, garanties, garantieAutre, onChange, desactive }) => {
  const groupes = React.useMemo(() => grouper(referentiel || []), [referentiel]);
  const selection = (code) => garanties.find((g) => g.code === code);
  const maj = (patch) => onChange({ aGarantie, garanties, garantieAutre, ...patch });
  const basculer = (code) =>
    maj({
      garanties: selection(code) ? garanties.filter((g) => g.code !== code) : [...garanties, { code, valeur_cdf: "" }],
    });
  const fixerValeur = (code, v) =>
    maj({ garanties: garanties.map((g) => (g.code === code ? { ...g, valeur_cdf: v.replace(/[^0-9]/g, "") } : g)) });

  return (
    <View>
      <Text style={s.question}>Le demandeur propose-t-il une garantie ?</Text>
      <View style={s.ouiNon}>
        {[
          { v: true, t: "Oui", d: "Il apporte une ou plusieurs garanties", i: "shield-checkmark-outline" },
          { v: false, t: "Non", d: "Aucune garantie proposée", i: "close-circle-outline" },
        ].map((o) => {
          const actif = aGarantie === o.v;
          return (
            <TouchableOpacity
              key={o.t}
              disabled={desactive}
              onPress={() => maj({ aGarantie: o.v })}
              activeOpacity={0.85}
              style={[s.ouiNonCarte, actif && s.ouiNonActive]}
              accessibilityRole="radio"
              accessibilityState={{ selected: actif }}
            >
              <View style={[s.radio, actif && s.radioActif]}>{actif && <View style={s.radioPoint} />}</View>
              <Ionicons name={o.i} size={20} color={actif ? VERT : Colors.text.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={[s.ouiNonTitre, actif && { color: Colors.primary[700] }]}>{o.t}</Text>
                <Text style={s.chipAide}>{o.d}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {aGarantie === false && (
        <View style={s.info}>
          <Ionicons name="information-circle-outline" size={16} color={Colors.info.main} />
          <Text style={s.infoTexte}>
            Sans garantie, la banque s'appuiera surtout sur l'historique de livraisons et la capacité de remboursement.
          </Text>
        </View>
      )}

      {aGarantie === true && (
        <View style={{ marginTop: Spacing.md }}>
          {Object.keys(groupes).map((g) => (
            <View key={g} style={{ marginBottom: Spacing.sm }}>
              <Text style={s.groupe}>{g}</Text>
              {groupes[g].map((x) => (
                <LigneGarantie key={x.code} sel={selection(x.code)} garantieAutre={garantieAutre} desactive={desactive} onToggle={basculer} onValeur={fixerValeur} onAutre={(t) => maj({ garantieAutre: t })} code={x.code} libelle={x.libelle} aide={x.aide} icone={ICONES_GARANTIES[x.code] || "shield-outline"} />
              ))}
            </View>
          ))}
          <Text style={s.groupe}>Autre</Text>
          <LigneGarantie sel={selection(CODE_AUTRE)} garantieAutre={garantieAutre} desactive={desactive} onToggle={basculer} onValeur={fixerValeur} onAutre={(t) => maj({ garantieAutre: t })} code={CODE_AUTRE} libelle="Autre garantie" aide="Un bien ou une sûreté qui n'est pas dans la liste" icone="create-outline" />
        </View>
      )}
    </View>
  );
};

/* ------------------------------------------------------------------ */
export const RecapDemande = ({ lignes }) => (
  <View style={s.recap}>
    {lignes.map((l, i) => (
      <View key={l.libelle} style={[s.recapLigne, i > 0 && s.recapSeparateur]}>
        <Text style={s.recapLibelle}>{l.libelle}</Text>
        <Text style={[s.recapValeur, !l.valeur && { color: Colors.text.placeholder }]} numberOfLines={3}>
          {l.valeur || "—"}
        </Text>
      </View>
    ))}
  </View>
);

/* ------------------------------------------------------------------ */
const s = StyleSheet.create({
  carte: {
    backgroundColor: Colors.whiteColor,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6ECE8",
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  carteEntete: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: Spacing.md },
  pastille: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: Colors.primary[50],
    alignItems: "center", justifyContent: "center",
  },
  pastilleTexte: { fontFamily: "mons", fontSize: 13, color: VERT },
  carteTitre: { fontFamily: "mons", fontSize: 15, color: Colors.text.primary },
  carteSousTitre: { fontFamily: "mons-a", fontSize: 12, color: Colors.text.secondary, marginTop: 2 },
  erreurLigne: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: Spacing.sm },
  erreurTexte: { fontFamily: "mons-m", fontSize: 12, color: Colors.danger.main, flex: 1 },
  compteur: { backgroundColor: Colors.primary[50], borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  compteurTexte: { fontFamily: "mons-m", fontSize: 11, color: Colors.primary[700] },
  groupe: {
    fontFamily: "mons-m", fontSize: 11, color: Colors.text.secondary, letterSpacing: 0.6,
    textTransform: "uppercase", marginBottom: 8,
  },
  grilleChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chipMotif: {
    flexGrow: 1, flexBasis: 240, flexDirection: "row", alignItems: "center", gap: 10,
    borderWidth: 1, borderColor: "#DDE5E0", borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12,
    backgroundColor: Colors.whiteColor,
  },
  chipMotifActif: { borderColor: VERT, backgroundColor: "#F1F8F3" },
  chipAutre: { flexBasis: "auto" },
  chipIcone: {
    width: 32, height: 32, borderRadius: 8, backgroundColor: Colors.primary[50],
    alignItems: "center", justifyContent: "center",
  },
  chipLibelle: { fontFamily: "mons-m", fontSize: 13, color: Colors.text.primary },
  chipAide: { fontFamily: "mons-a", fontSize: 11, color: Colors.text.secondary, marginTop: 2 },
  coche: {
    width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: "#B9C4BE",
    alignItems: "center", justifyContent: "center",
  },
  cocheActive: { backgroundColor: VERT, borderColor: VERT },
  champ: {
    marginTop: Spacing.sm, borderWidth: 1, borderColor: Colors.border.main, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 12, fontFamily: "mons-a", fontSize: 14,
    color: Colors.text.primary, backgroundColor: Colors.whiteColor,
  },
  question: { fontFamily: "mons-m", fontSize: 13, color: Colors.text.primary, marginBottom: 10 },
  ouiNon: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  ouiNonCarte: {
    flexGrow: 1, flexBasis: 220, flexDirection: "row", alignItems: "center", gap: 10,
    borderWidth: 1, borderColor: "#DDE5E0", borderRadius: 12, padding: 14,
  },
  ouiNonActive: { borderColor: VERT, backgroundColor: "#F1F8F3" },
  ouiNonTitre: { fontFamily: "mons", fontSize: 14, color: Colors.text.primary },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: "#B9C4BE",
    alignItems: "center", justifyContent: "center",
  },
  radioActif: { borderColor: VERT },
  radioPoint: { width: 10, height: 10, borderRadius: 5, backgroundColor: VERT },
  info: {
    flexDirection: "row", gap: 8, alignItems: "flex-start", marginTop: Spacing.md,
    backgroundColor: "#EEF6FD", borderRadius: 10, padding: 12,
  },
  infoTexte: { fontFamily: "mons-a", fontSize: 12, color: "#24496B", flex: 1, lineHeight: 18 },
  ligneGarantie: { borderWidth: 1, borderColor: "#DDE5E0", borderRadius: 12, marginBottom: 8, backgroundColor: Colors.whiteColor },
  ligneGarantieActive: { borderColor: VERT, backgroundColor: "#F7FBF8" },
  ligneGarantieHaut: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
  ligneGarantieBas: { paddingHorizontal: 12, paddingBottom: 12, paddingTop: 2 },
  valeurLigne: { flexDirection: "row", alignItems: "center", gap: 10 },
  valeurLibelle: { fontFamily: "mons-a", fontSize: 12, color: Colors.text.secondary },
  valeurChamp: {
    flex: 1, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: Colors.border.light,
    borderRadius: 8, backgroundColor: Colors.whiteColor, paddingHorizontal: 10,
  },
  valeurInput: { flex: 1, paddingVertical: 8, fontFamily: "mons-a", fontSize: 13, color: Colors.text.primary },
  valeurDevise: { fontFamily: "mons-m", fontSize: 12, color: Colors.text.secondary },
  recap: { borderRadius: 12, backgroundColor: "#F6F8F7", paddingHorizontal: 14 },
  recapLigne: { flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 10 },
  recapSeparateur: { borderTopWidth: 1, borderTopColor: "#E6ECE8" },
  recapLibelle: { fontFamily: "mons-a", fontSize: 12, color: Colors.text.secondary },
  recapValeur: { fontFamily: "mons-m", fontSize: 13, color: Colors.text.primary, flex: 1, textAlign: "right" },
});
