import * as React from 'react';
import { View, Text, ScrollView, Pressable, Modal, ActivityIndicator, useWindowDimensions } from 'react-native';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import * as Location from 'expo-location';
import { onRunExternalRQST } from '../../services/communications';
import { CustomDropdown } from '../../components/CustomDropdown/CustomDropdown';
import { BANQUES, Bloc, BoutonAjout, Champ, CULTURES, FORMES, Interrupteur, Label, OPERATEURS, Puce, Puces, ROLES, emailValide, telValide } from '../DemandeCooperative/DemandeCooperativeScreen';

// Profil complété par la coopérative après sa validation (demande courte faite
// sur WhatsApp ou sur le site). Règles vérifiées aussi par le backend :
// controller.cooperatives.ts completerProfil().

const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const C = { ink: '#16231C', muted: '#5F6B66', vert: '#037038', ligne: '#E1E8E4', rouge: '#B42318' };
const liste = (v) => { if (Array.isArray(v)) return v; try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch { return []; } };
const enDate = (v) => (v ? String(v).slice(0, 10) : '');

/** Informations encore vides, dans l'ordre du formulaire. */
export const manquants = (p) => [
  !p.id_province ? 'province et territoire' : !p.id_territoire && 'territoire',
  !p.coordonnees_gps && 'position GPS',
  !liste(p.cultures_cultivees).length && 'cultures',
  !liste(p.comite_gestion).some((m) => m.role && m.role !== 'Autre') && 'comité de gestion',
  !liste(p.mobile_money).length && 'compte Mobile Money',
  !p.date_creation && 'date de création',
  Boolean(p.isformel) && !p.forme_juridique && 'forme juridique',
].filter(Boolean);

const TAILLE_LISTE = { inputHeight: 50, labelFontSize: 13, inputFontSize: 14 };
const PARCELLE = { code_parcelle: '', superficie_ha: '', adresse: '', culture: '' };
const Titre = ({ children, aide }) => (
  <View style={{ marginTop: 8, marginBottom: 12 }}>
    <Text accessibilityRole="header" style={{ fontFamily: F.b, fontSize: 15, lineHeight: 22, color: C.ink }}>{children}</Text>
    {aide ? <Text style={{ fontFamily: F.r, fontSize: 13, lineHeight: 19, color: C.muted }}>{aide}</Text> : null}
  </View>
);
const Erreur = ({ children }) => (children ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: C.rouge, marginTop: 6 }}>{children}</Text> : null);

export const CompleterProfil = ({ visible, profil, idcooperative, onFermer, onEnregistre }) => {
  const { width } = useWindowDimensions();
  const large = width >= 760;
  const [f, setF] = React.useState({});
  const [autre, setAutre] = React.useState('');
  const [e, setE] = React.useState({});
  const [envoi, setEnvoi] = React.useState(false);
  const aPaiement = liste(profil.mobile_money).length > 0, aBanque = liste(profil.comptes_bancaires).length > 0;
  const [provinces, setProvinces] = React.useState([]);
  const [territoires, setTerritoires] = React.useState([]);
  const [gps, setGps] = React.useState(false);
  const lieuFixe = Boolean(profil.id_province && profil.id_territoire);
  React.useEffect(() => {
    if (!visible || profil.id_province) return;
    onRunExternalRQST({ method: 'GET', url: '/provinces/list' }, (err, done) => { if (done?.status === 200) setProvinces([...(done.data?.rows || [])].sort((a, b) => String(a.province).localeCompare(String(b.province), 'fr'))); });
  }, [visible]);
  React.useEffect(() => {
    setTerritoires([]);
    if (!visible || lieuFixe || !f.province) return undefined;
    let actif = true;
    onRunExternalRQST({ method: 'GET', url: `/territoires/listbyprovince/${f.province}` }, (err, done) => { if (actif && done?.status === 200) setTerritoires(done.data?.rows || []); });
    return () => { actif = false; };
  }, [visible, f.province]);
  const localiser = async () => {
    setGps(true); setE((x) => ({ ...x, gps: undefined }));
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setE((x) => ({ ...x, gps: "Autorisez l'accès à la position pour ce téléphone, puis réessayez." })); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setF((x) => ({ ...x, gps: `${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}` }));
    } catch { setE((x) => ({ ...x, gps: 'Position introuvable. Activez le GPS, sortez à ciel ouvert, puis réessayez.' })); } finally { setGps(false); }
  };

  React.useEffect(() => {
    if (!visible) return;
    const comite = liste(profil.comite_gestion).map((m) => ({ nom: m.nom || '', role: m.role || 'Autre', autre_role: m.autre_role || '', telephone: m.telephone || '' }));
    setF({
      sigle: profil.sigle || '', date_creation: enDate(profil.date_creation), membres: profil.nombre_membres_declares ? String(profil.nombre_membres_declares) : '', description: profil.description || '',
      email: profil.email || '', adresse: profil.adresse || '', forme: profil.forme_juridique || '', cultures: liste(profil.cultures_cultivees),
      comite: comite.length ? comite : [{ nom: '', role: ROLES[0], autre_role: '', telephone: '' }], momo: [{ operateur: '', numero: '', nom_compte: '' }],
      province: profil.id_province || null, territoire: profil.id_territoire || null, gps: profil.coordonnees_gps || '', banques: [],
      aParcelles: Boolean(profil.a_parcelles_communautaires), parcelles: liste(profil.parcelles_communautaires).map((p) => ({ ...p, code_parcelle: p.code_parcelle || '', superficie_ha: String(p.superficie_ha ?? ''), adresse: p.adresse || '', culture: p.culture || '' })),
    });
    setE({}); setAutre('');
    // Seulement à l'ouverture : une actualisation du profil ne doit pas effacer la saisie.
  }, [visible]);

  if (!visible || !f.comite) return null;
  const maj = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const majLigne = (k, i, c, v) => setF((x) => ({ ...x, [k]: x[k].map((l, j) => (j === i ? { ...l, [c]: v } : l)) }));
  const retirer = (k, i) => setF((x) => ({ ...x, [k]: x[k].filter((_, j) => j !== i) }));
  const ajouterCulture = () => { const v = autre.trim(); if (v && !f.cultures.includes(v)) maj('cultures')([...f.cultures, v]); setAutre(''); };
  const momoSaisi = !aPaiement && f.momo.some((m) => m.operateur || m.numero || m.nom_compte);

  const enregistrer = () => {
    const x = {};
    if (f.adresse.trim().length < 3) x.adresse = "Indiquez l'adresse.";
    if (!emailValide(f.email.trim())) x.email = 'Adresse e-mail invalide.';
    if (f.date_creation && !/^\d{4}-\d{2}-\d{2}$/.test(f.date_creation)) x.date_creation = 'Écrivez la date ainsi : 2019-05-30.';
    if (!/^\d+$/.test(f.membres) || Number(f.membres) < 1) x.membres = 'Indiquez un nombre.';
    f.comite.forEach((m, i) => { if (m.nom.trim().length < 2) x[`c${i}`] = 'Indiquez le nom.'; else if (m.role === 'Autre' && !m.autre_role.trim()) x[`c${i}`] = 'Précisez le rôle.'; else if (m.telephone && !telValide(m.telephone)) x[`c${i}`] = 'Le numéro est invalide.'; });
    if (momoSaisi) f.momo.forEach((m, i) => { if (!m.operateur || !telValide(m.numero) || m.nom_compte.trim().length < 2) x[`m${i}`] = "Choisissez l'opérateur, puis indiquez le numéro et le titulaire."; });
    if (!lieuFixe && f.province && territoires.length && !f.territoire) x.lieu = 'Choisissez aussi le territoire.';
    if (f.aParcelles) f.parcelles.forEach((p, i) => { if (!p.code_parcelle.trim() || !(Number(p.superficie_ha.replace(',', '.')) > 0)) x[`p${i}`] = 'Indiquez le nom et la superficie en hectares.'; });
    f.banques.forEach((b, i) => { if (!(b.banque === 'Autre' ? b.banque_autre.trim() : b.banque) || !b.numero_compte.trim() || b.nom_compte.trim().length < 2) x[`b${i}`] = 'Choisissez la banque, puis indiquez le numéro et le titulaire.'; });
    if (Object.keys(x).length) { setE({ ...x, general: 'Corrigez les champs signalés en rouge.' }); return; }
    setE({}); setEnvoi(true);
    onRunExternalRQST({
      method: 'PUT', url: `/cooperatives/cooperative/${idcooperative}/profil`,
      data: {
        sigle: f.sigle, description: f.description, email: f.email.trim(), adresse: f.adresse, nombre_membres_declares: Number(f.membres), cultures_cultivees: f.cultures,
        comite_gestion: f.comite.map(({ autre_role, telephone, ...m }) => ({ ...m, ...(m.role === 'Autre' ? { autre_role } : {}), ...(telephone ? { telephone } : {}) })),
        ...(f.date_creation ? { date_creation: f.date_creation } : {}), ...(profil.isformel && f.forme && f.forme !== profil.forme_juridique ? { forme_juridique: f.forme } : {}), ...(momoSaisi ? { mobile_money: f.momo } : {}),
        ...(!lieuFixe && f.province ? { id_province: f.province, ...(f.territoire ? { id_territoire: f.territoire } : {}) } : {}), ...(f.gps && f.gps !== profil.coordonnees_gps ? { coordonnees_gps: f.gps } : {}),
        ...(f.banques.length ? { comptes_bancaires: f.banques.map((b) => ({ banque: b.banque === 'Autre' ? b.banque_autre : b.banque, numero_compte: b.numero_compte, nom_compte: b.nom_compte })) } : {}),
        a_parcelles_communautaires: f.aParcelles, parcelles_communautaires: f.aParcelles ? f.parcelles.map((p) => ({ ...p, superficie_ha: Number(p.superficie_ha.replace(',', '.')) })) : [],
      },
    }, (err, done) => {
      setEnvoi(false);
      if (done && done.status === 200) onEnregistre();
      else setE({ general: (typeof done?.data === 'string' && done.data) || done?.data?.message || "Le profil n'a pas été enregistré. Vérifiez la connexion et réessayez." });
    });
  };
  const deux = (a, b) => <View style={{ flexDirection: large ? 'row' : 'column', gap: large ? 14 : 0 }}><View style={{ flex: large ? 1 : undefined }}>{a}</View><View style={{ flex: large ? 1 : undefined }}>{b}</View></View>;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onFermer}>
      <View style={{ flex: 1, backgroundColor: 'rgba(10,30,20,0.55)', alignItems: 'center', justifyContent: large ? 'center' : 'flex-end' }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 760, maxHeight: '94%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: large ? 20 : 0, borderBottomRightRadius: large ? 20 : 0, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.ligne }}>
            <Text style={{ flex: 1, fontFamily: F.b, fontSize: 17, lineHeight: 24, color: C.ink }}>Compléter le profil</Text>
            <Pressable onPress={onFermer} hitSlop={8} aria-label="Fermer" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><SafeIcon IconComponent={Ionicons} name="close" size={22} color={C.muted} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20 }}>
            <Titre>Identité</Titre>
            {deux(<Champ label="Sigle" placeholder="Ex. COOPAK" value={f.sigle} onChangeText={maj('sigle')} />, <Champ label="Date de création" placeholder="AAAA-MM-JJ" value={f.date_creation} onChangeText={maj('date_creation')} erreur={e.date_creation} />)}
            {deux(<Champ label="Nombre de membres" requis value={f.membres} onChangeText={maj('membres')} inputMode="numeric" keyboardType="number-pad" erreur={e.membres} />, <Champ label="E-mail" placeholder="Facultatif" value={f.email} onChangeText={maj('email')} inputMode="email" autoCapitalize="none" erreur={e.email} />)}
            <Champ label="Adresse" requis value={f.adresse} onChangeText={maj('adresse')} erreur={e.adresse} />
            <Champ label="Présentation" placeholder="Ce que fait la coopérative, en une ou deux phrases" value={f.description} onChangeText={maj('description')} multiline maxLength={250} />
            {profil.isformel ? <View style={{ marginBottom: 16 }}><Label>Forme juridique</Label><Puces>{FORMES.map((x) => <Puce key={x.id} label={x.label} actif={f.forme === x.id} onPress={() => maj('forme')(x.id)} />)}</Puces></View> : null}

            <Titre aide={lieuFixe ? 'Pour changer la province ou le territoire, contactez HewAgri.' : 'Une fois enregistrés, seul HewAgri peut changer la province et le territoire.'}>Localisation</Titre>
            {lieuFixe ? <Text style={{ fontFamily: F.m, fontSize: 14, lineHeight: 22, color: C.ink, marginBottom: 12 }}>{[profil.__tbl_ecom_territoire?.territoire, profil.__tbl_ecom_province?.province].filter(Boolean).join(', ')}</Text> : (
              <View style={{ marginBottom: 16 }}>
                {deux(
                  profil.id_province ? <View><Label>Province</Label><Text style={{ fontFamily: F.m, fontSize: 14, lineHeight: 22, color: C.ink, marginBottom: 12 }}>{profil.__tbl_ecom_province?.province}</Text></View>
                    : <CustomDropdown {...TAILLE_LISTE} label="Province" data={provinces} itemLabel="province" searchable value={f.province} placeholder="Choisir" onChange={(id) => setF((x) => ({ ...x, province: id, territoire: null }))} />,
                  <CustomDropdown {...TAILLE_LISTE} label="Territoire" data={territoires} itemLabel="territoire" searchable value={f.territoire} disabled={!f.province} placeholder={f.province ? 'Choisir' : "Choisissez d'abord la province"} onChange={(id) => { maj('territoire')(id); setE((x) => ({ ...x, lieu: undefined })); }} />,
                )}
                <Erreur>{e.lieu}</Erreur>
              </View>
            )}
            <Label>Position GPS du siège</Label>
            <Pressable onPress={localiser} disabled={gps} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: f.gps ? '#9ED3B4' : C.ligne, backgroundColor: f.gps ? '#F2FAF5' : '#FFFFFF' }, pressed && { opacity: 0.8 }]}>
              {gps ? <ActivityIndicator color={C.vert} /> : <SafeIcon IconComponent={Ionicons} name={f.gps ? 'checkmark-circle' : 'locate-outline'} size={20} color={C.vert} />}
              <Text style={{ flex: 1, fontFamily: F.m, fontSize: 14, lineHeight: 20, color: C.ink }}>{gps ? 'Recherche de la position…' : f.gps ? `${f.gps.replace(',', ', ')} · toucher pour refaire` : 'Je suis au siège : prendre ma position'}</Text>
            </Pressable>
            <Erreur>{e.gps}</Erreur>
            <View style={{ height: 16 }} />

            <Titre aide="Touchez toutes les cultures pratiquées par vos membres.">Cultures</Titre>
            <Puces>{Array.from(new Set([...CULTURES, ...f.cultures])).map((x) => <Puce key={x} label={x} actif={f.cultures.includes(x)} onPress={() => maj('cultures')(f.cultures.includes(x) ? f.cultures.filter((y) => y !== x) : [...f.cultures, x])} />)}</Puces>
            <Champ style={{ marginTop: 12 }} label="Autre culture" placeholder="Écrivez puis validez" value={autre} onChangeText={setAutre} onSubmitEditing={ajouterCulture} onEndEditing={ajouterCulture} />

            <Titre aide="Des champs qui appartiennent à la coopérative elle-même, pas à un membre.">Parcelles communautaires</Titre>
            <Interrupteur valeur={f.aParcelles} onChange={(v) => setF((x) => ({ ...x, aParcelles: v, parcelles: v && !x.parcelles.length ? [PARCELLE] : x.parcelles }))} />
            {f.aParcelles ? (
              <>
                {f.parcelles.map((p, i) => (
                  <Bloc key={i} titre={p.code_parcelle || `Parcelle ${i + 1}`} onSupprimer={f.parcelles.length > 1 ? () => retirer('parcelles', i) : null}>
                    {deux(<Champ label="Nom ou code" requis value={p.code_parcelle} onChangeText={(v) => majLigne('parcelles', i, 'code_parcelle', v)} />, <Champ label="Superficie (ha)" requis placeholder="Ex. 2,5" value={p.superficie_ha} onChangeText={(v) => majLigne('parcelles', i, 'superficie_ha', v.replace(/[^\d.,]/g, ''))} inputMode="decimal" keyboardType="decimal-pad" />)}
                    {deux(<Champ label="Adresse" placeholder="Facultatif" value={p.adresse} onChangeText={(v) => majLigne('parcelles', i, 'adresse', v)} />, <Champ label="Culture" placeholder="Facultatif" value={p.culture} onChangeText={(v) => majLigne('parcelles', i, 'culture', v)} />)}
                    <Erreur>{e[`p${i}`]}</Erreur>
                  </Bloc>
                ))}
                {f.parcelles.length < 10 ? <BoutonAjout label="Ajouter une parcelle" onPress={() => maj('parcelles')([...f.parcelles, PARCELLE])} /> : null}
                <View style={{ height: 16 }} />
              </>
            ) : null}

            <Titre aide="Les personnes qui dirigent la coopérative.">Comité de gestion</Titre>
            {f.comite.map((m, i) => (
              <Bloc key={i} titre={m.nom || `Personne ${i + 1}`} onSupprimer={f.comite.length > 1 ? () => retirer('comite', i) : null}>
                {deux(<Champ label="Nom complet" requis value={m.nom} onChangeText={(v) => majLigne('comite', i, 'nom', v)} />, <Champ label="Téléphone" placeholder="Facultatif" value={m.telephone} onChangeText={(v) => majLigne('comite', i, 'telephone', v)} inputMode="tel" keyboardType="phone-pad" />)}
                <Label requis>Rôle</Label>
                <Puces>{ROLES.map((r) => <Puce key={r} label={r.split('/')[0]} actif={m.role === r} onPress={() => majLigne('comite', i, 'role', r)} />)}</Puces>
                {m.role === 'Autre' ? <Champ style={{ marginTop: 12, marginBottom: 0 }} label="Précisez le rôle" value={m.autre_role} onChangeText={(v) => majLigne('comite', i, 'autre_role', v)} /> : null}
                <Erreur>{e[`c${i}`]}</Erreur>
              </Bloc>
            ))}
            {f.comite.length < 10 ? <BoutonAjout label="Ajouter une personne" onPress={() => maj('comite')([...f.comite, { nom: '', role: 'Secrétaire général', autre_role: '', telephone: '' }])} /> : null}

            <View style={{ height: 16 }} />
            <Titre aide={aPaiement ? 'Déjà enregistré. Pour le changer, contactez HewAgri.' : "Pour recevoir l'argent de vos ventes. Une fois enregistré, seul HewAgri peut le changer."}>Compte Mobile Money</Titre>
            {aPaiement ? liste(profil.mobile_money).map((m, i) => <Text key={i} style={{ fontFamily: F.m, fontSize: 14, lineHeight: 22, color: C.ink }}>{[m.operateur, m.numero, m.nom_compte].filter(Boolean).join(', ')}</Text>) : (
              <>
                {f.momo.map((m, i) => (
                  <Bloc key={i} titre={`Compte ${i + 1}`} onSupprimer={f.momo.length > 1 ? () => retirer('momo', i) : null}>
                    <Label>Opérateur</Label>
                    <View style={{ marginBottom: 12 }}><Puces>{OPERATEURS.map((o) => <Puce key={o} label={o} actif={m.operateur === o} onPress={() => majLigne('momo', i, 'operateur', o)} />)}</Puces></View>
                    {deux(<Champ label="Numéro du compte" value={m.numero} onChangeText={(v) => majLigne('momo', i, 'numero', v)} inputMode="tel" keyboardType="phone-pad" />, <Champ label="Titulaire du compte" value={m.nom_compte} onChangeText={(v) => majLigne('momo', i, 'nom_compte', v)} />)}
                    <Erreur>{e[`m${i}`]}</Erreur>
                  </Bloc>
                ))}
                {f.momo.length < 4 ? <BoutonAjout label="Ajouter un compte" onPress={() => maj('momo')([...f.momo, { operateur: '', numero: '', nom_compte: '' }])} /> : null}
              </>
            )}

            <View style={{ height: 16 }} />
            <Titre aide={aBanque ? 'Déjà enregistré. Pour le changer, contactez HewAgri.' : 'Facultatif. Une fois enregistré, seul HewAgri peut le changer.'}>Compte bancaire</Titre>
            {aBanque ? liste(profil.comptes_bancaires).map((b, i) => <Text key={i} style={{ fontFamily: F.m, fontSize: 14, lineHeight: 22, color: C.ink }}>{[b.banque, b.numero_compte, b.nom_compte].filter(Boolean).join(', ')}</Text>) : (
              <>
                {f.banques.map((b, i) => (
                  <Bloc key={i} titre={`Compte bancaire ${i + 1}`} onSupprimer={() => retirer('banques', i)}>
                    <Label>Banque</Label>
                    <View style={{ marginBottom: 12 }}><Puces>{BANQUES.map((o) => <Puce key={o} label={o} actif={b.banque === o} onPress={() => majLigne('banques', i, 'banque', o)} />)}</Puces></View>
                    {b.banque === 'Autre' ? <Champ label="Nom de la banque" value={b.banque_autre} onChangeText={(v) => majLigne('banques', i, 'banque_autre', v)} /> : null}
                    {deux(<Champ label="Numéro de compte" value={b.numero_compte} onChangeText={(v) => majLigne('banques', i, 'numero_compte', v)} />, <Champ label="Titulaire du compte" value={b.nom_compte} onChangeText={(v) => majLigne('banques', i, 'nom_compte', v)} />)}
                    <Erreur>{e[`b${i}`]}</Erreur>
                  </Bloc>
                ))}
                {f.banques.length < 4 ? <BoutonAjout label="Ajouter un compte bancaire" onPress={() => maj('banques')([...f.banques, { banque: '', banque_autre: '', numero_compte: '', nom_compte: '' }])} /> : null}
              </>
            )}
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderTopColor: C.ligne }}>
            {e.general ? <Text accessibilityRole="alert" style={{ fontFamily: F.m, fontSize: 13, lineHeight: 19, color: C.rouge, marginBottom: 10 }}>{e.general}</Text> : null}
            <Pressable onPress={enregistrer} disabled={envoi} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 50, borderRadius: 12, backgroundColor: C.vert, alignItems: 'center', justifyContent: 'center' }, (pressed || envoi) && { opacity: 0.85 }]}>
              {envoi ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ fontFamily: F.b, fontSize: 15, lineHeight: 22, color: '#FFFFFF' }}>Enregistrer</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};
