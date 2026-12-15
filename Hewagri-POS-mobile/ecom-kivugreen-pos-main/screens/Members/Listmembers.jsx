import * as React from 'react'
import { Title } from '../../components/Title/Title'
import { FlatList, RefreshControl, Text, View, TextInput, Pressable, Image, Platform, useWindowDimensions } from 'react-native'
import { onRunExternalRQST } from '../../services/communications';
import Snackbar from 'react-native-snackbar';
import { Colors } from '../../assets/colors/Colors';
import { routes } from '../../assets/helper/helper.routes';
import { endpoint } from '../../assets/configs/configs';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';

// ---------------------------------------------------------------------------
// Palette / typographie : même langage visuel que Home et Ajout membre.
// ---------------------------------------------------------------------------
const UI = { bg: '#F3F6F4', vert: '#048343', vertFonce: '#03622F', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF' };
const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };

// Carte PVC payante (distincte de `carte`, le QR gratuit) - même convention
// que helper.cartemembre.ts côté backend (determinerStatutCarte).
const statutCarte = ({ date_achat_carte, date_expiration_carte }) => {
    if (!date_achat_carte || !date_expiration_carte) return { cle: 'a_commander', label: 'Carte à commander', fg: '#B54708', bg: '#FEF3E2' };
    if (new Date(date_expiration_carte).getTime() >= Date.now()) return { cle: 'active', label: 'Carte active', fg: '#067647', bg: '#E7F6EC' };
    return { cle: 'expiree', label: 'Carte expirée', fg: '#B42318', bg: '#FDECEA' };
};

// date_naiss : 'AAAA-MM-JJ' (base) ou 'JJ/MM/AAAA' (saisie POS).
export const ageDepuis = (dateNaiss) => {
    if (!dateNaiss) return null;
    const s = String(dateNaiss);
    let d = null;
    const fr = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (fr) d = new Date(+fr[3], +fr[2] - 1, +fr[1]);
    else d = new Date(s);
    if (isNaN(d.getTime())) return null;
    const n = new Date();
    let a = n.getFullYear() - d.getFullYear();
    if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
    return a >= 0 && a < 120 ? a : null;
};

export const urlMedia = (chemin) => {
    if (!chemin) return null;
    const c = String(chemin).trim();
    if (/^https?:\/\//i.test(c) || c.startsWith('data:')) return c;
    return `${endpoint}/${c}`;
};

const initiales = (nom, postnom) => `${(nom || '?')[0] || ''}${(postnom || '')[0] || ''}`.toUpperCase();
const dateCourte = (d) => { if (!d) return '—'; const x = new Date(d); return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); };
const nombre = (n) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

const FILTRES = [
    { cle: 'tous', label: 'Tous' },
    { cle: 'active', label: 'Carte active' },
    { cle: 'a_commander', label: 'Carte à commander' },
    { cle: 'expiree', label: 'Carte expirée' },
    { cle: 'kyc', label: 'KYC à vérifier' },
    { cle: 'sans_tel', label: 'Sans téléphone' },
];

// ---------------------------------------------------------------------------
// Sous-composants
// ---------------------------------------------------------------------------
const Avatar = ({ photo, nom, postnom, sexe, taille = 46 }) => {
    const [erreur, setErreur] = React.useState(false);
    const fond = sexe === 'F' ? '#FCE7F0' : '#E6F0FA';
    const fg = sexe === 'F' ? '#A3245C' : '#1D4E89';
    if (photo && !erreur) {
        return <Image source={{ uri: photo }} onError={() => setErreur(true)} style={{ width: taille, height: taille, borderRadius: taille / 2, backgroundColor: UI.line }} />;
    }
    return (
        <View style={{ width: taille, height: taille, borderRadius: taille / 2, backgroundColor: fond, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.b, fontSize: taille * 0.34, color: fg }}>{initiales(nom, postnom)}</Text>
        </View>
    );
};

const Pastille = ({ label, fg, bg, icone }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: bg }}>
        {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={11} color={fg} /> : null}
        <Text style={{ fontFamily: F.m, fontSize: 11, color: fg }}>{label}</Text>
    </View>
);

const Kpi = ({ icone, valeur, label, detail, teinte, large }) => (
    <View style={{ flex: 1, minWidth: large ? 0 : '46%', backgroundColor: UI.blanc, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: UI.line, ...ombre }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: teinte.bg, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
            <SafeIcon IconComponent={Ionicons} name={icone} size={18} color={teinte.fg} />
        </View>
        <Text style={{ fontFamily: F.b, fontSize: 22, color: UI.ink }}>{valeur}</Text>
        <Text style={{ fontFamily: F.m, fontSize: 12.5, color: UI.ink, marginTop: 2 }}>{label}</Text>
        {detail ? <Text style={{ fontFamily: F.r, fontSize: 11.5, color: UI.muted, marginTop: 2 }}>{detail}</Text> : null}
    </View>
);

const Meta = ({ icone, texte }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={UI.soft} />
        <Text style={{ fontFamily: F.r, fontSize: 12, color: UI.muted }}>{texte}</Text>
    </View>
);

const LigneSquelette = () => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line, marginBottom: 10 }}>
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#EEF2EF' }} />
        <View style={{ flex: 1, gap: 8 }}>
            <View style={{ width: '45%', height: 12, borderRadius: 6, backgroundColor: '#EEF2EF' }} />
            <View style={{ width: '70%', height: 10, borderRadius: 5, backgroundColor: '#F3F6F4' }} />
        </View>
    </View>
);

// ---------------------------------------------------------------------------
// Écran
// ---------------------------------------------------------------------------
export const Memberslist = ({ route, navigation }) => {
    const [membres, setMembres] = React.useState([]);
    const [recherche, setRecherche] = React.useState('');
    const [filtre, setFiltre] = React.useState('tous');
    const [tri, setTri] = React.useState('recents');
    const [chargement, setChargement] = React.useState(true);
    const [rafraichit, setRafraichit] = React.useState(false);
    const [erreur, setErreur] = React.useState(null);
    const { idcooperative } = global;
    const { width } = useWindowDimensions();
    const large = width >= 900;
    const mobile = width < 520;

    const charger = React.useCallback((silencieux) => {
        if (!silencieux) setChargement(true);
        setErreur(null);
        onRunExternalRQST({ method: 'GET', url: `/members/list/bycooperative/${idcooperative}` }, (err, done) => {
            setChargement(false);
            setRafraichit(false);
            if (done && done.status === 200) {
                const rows = (done.data && done.data.rows) || [];
                setMembres(rows.filter(r => r && r.__tbl_ecom_user).map(r => {
                    const u = r.__tbl_ecom_user;
                    const carte = statutCarte(r);
                    return {
                        // Identité (même format que le flux QR / tableau de bord membre)
                        id: u.id, nom: u.nom, postnom: u.postnom, prenom: u.prenom, phone: u.phone, email: u.email,
                        sexe: u.sexe, date_naiss: u.date_naiss, a_telephone: u.a_telephone, telephone_proche: u.telephone_proche,
                        hectare_cultive: parseFloat(u.hectare_cultive) || 0,
                        statut_verification: u.statut_verification, kyc_completion: u.kyc_completion,
                        cooperative_principale_id: u.cooperative_principale_id,
                        photo: urlMedia(u.extra && u.extra.photo_kyc),
                        // Adhésion à CETTE coopérative
                        numero: r.id, carte_qr: r.carte, statut_adhesion: r.statut, est_principale: r.est_principale,
                        adhesion: r.date_adhesion || r.createdAt, carte,
                        __tbl_ecom_hasmember: {
                            id: r.id, carte: r.carte, date_expiration: r.date_expiration, date_expiration_unix: r.date_expiration_unix,
                            createdAt: r.createdAt, updatedAt: r.updatedAt, is_payed: r.is_payed,
                        },
                    };
                }));
            } else {
                setErreur("Impossible de charger les membres. Vérifiez la connexion puis réessayez.");
                Snackbar.show({ text: "Erreur de chargement des membres, réessayez.", duration: Snackbar.LENGTH_LONG, backgroundColor: Colors.dangerColor });
            }
        });
    }, [idcooperative]);

    React.useEffect(() => { charger(); }, [charger]);

    // --- Indicateurs (sur TOUS les membres, indépendamment du filtre)
    const stats = React.useMemo(() => {
        const debutMois = new Date(); debutMois.setDate(1); debutMois.setHours(0, 0, 0, 0);
        const total = membres.length;
        const femmes = membres.filter(m => m.sexe === 'F').length;
        return {
            total,
            nouveaux: membres.filter(m => m.adhesion && new Date(m.adhesion) >= debutMois).length,
            femmes,
            pctFemmes: total ? Math.round((femmes / total) * 100) : 0,
            hectares: membres.reduce((s, m) => s + (m.hectare_cultive || 0), 0),
            cartesActives: membres.filter(m => m.carte.cle === 'active').length,
            parFiltre: {
                tous: total,
                active: membres.filter(m => m.carte.cle === 'active').length,
                a_commander: membres.filter(m => m.carte.cle === 'a_commander').length,
                expiree: membres.filter(m => m.carte.cle === 'expiree').length,
                kyc: membres.filter(m => m.statut_verification !== 'verifie').length,
                sans_tel: membres.filter(m => m.a_telephone === false).length,
            },
        };
    }, [membres]);

    const visibles = React.useMemo(() => {
        const q = recherche.trim().toLowerCase();
        let l = membres.filter(m => {
            if (filtre === 'active' || filtre === 'a_commander' || filtre === 'expiree') { if (m.carte.cle !== filtre) return false; }
            if (filtre === 'kyc' && m.statut_verification === 'verifie') return false;
            if (filtre === 'sans_tel' && m.a_telephone !== false) return false;
            if (!q) return true;
            return [m.nom, m.postnom, m.prenom, m.phone, m.telephone_proche, m.carte_qr, String(m.numero)]
                .filter(Boolean).some(v => String(v).toLowerCase().includes(q));
        });
        if (tri === 'alpha') l = [...l].sort((a, b) => `${a.nom} ${a.postnom}`.localeCompare(`${b.nom} ${b.postnom}`, 'fr'));
        else l = [...l].sort((a, b) => new Date(b.adhesion || 0) - new Date(a.adhesion || 0));
        return l;
    }, [membres, recherche, filtre, tri]);

    const ouvrir = (m) => navigation.navigate(routes['memberdashboard'], { memberData: m });

    // --- Ligne membre
    const LigneMembre = ({ m }) => {
        const age = ageDepuis(m.date_naiss);
        const secondaire = m.est_principale === false && m.cooperative_principale_id && String(m.cooperative_principale_id) !== String(idcooperative);
        const kycOk = m.statut_verification === 'verifie';
        return (
            <Pressable
                onPress={() => ouvrir(m)}
                style={({ pressed, hovered }) => ({
                    flexDirection: 'row', alignItems: 'center', gap: 12,
                    paddingVertical: 12, paddingHorizontal: 14, marginBottom: 10,
                    backgroundColor: hovered ? '#FBFDFC' : UI.blanc, borderRadius: 16,
                    borderWidth: 1, borderColor: hovered ? '#CFE3D7' : UI.line,
                    opacity: pressed ? 0.9 : 1, ...ombre,
                    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
                })}
                accessibilityRole="button"
                accessibilityLabel={`Ouvrir le profil de ${m.nom} ${m.postnom}`}
            >
                <Avatar photo={m.photo} nom={m.nom} postnom={m.postnom} sexe={m.sexe} taille={mobile ? 42 : 48} />

                <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text numberOfLines={1} style={{ fontFamily: F.b, fontSize: 15, color: UI.ink, flexShrink: 1 }}>
                            {`${m.nom || ''} ${m.postnom || ''}`.trim()}<Text style={{ fontFamily: F.r, color: UI.muted }}>{m.prenom ? ` ${m.prenom}` : ''}</Text>
                        </Text>
                        {kycOk ? <SafeIcon IconComponent={Ionicons} name="shield-checkmark" size={14} color={UI.vert} /> : null}
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 2, marginTop: 3 }}>
                        <Meta icone={m.a_telephone === false ? 'people-outline' : 'call-outline'} texte={m.a_telephone === false ? `Via proche · ${m.telephone_proche || '—'}` : (m.phone || '—')} />
                        <Meta icone="id-card-outline" texte={`N° ${m.numero}`} />
                        {!mobile ? <Meta icone="calendar-outline" texte={`Depuis ${dateCourte(m.adhesion)}`} /> : null}
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        <Pastille label={m.carte.label} fg={m.carte.fg} bg={m.carte.bg} />
                        {m.sexe ? <Pastille label={`${m.sexe === 'F' ? 'Femme' : 'Homme'}${age !== null ? ` · ${age} ans` : ''}`} fg="#3C4A43" bg="#F1F4F2" /> : null}
                        {m.hectare_cultive > 0 ? <Pastille icone="leaf-outline" label={`${nombre(m.hectare_cultive)} ha`} fg={UI.vertFonce} bg={UI.vertPale} /> : null}
                        {!kycOk ? <Pastille label="KYC à vérifier" fg="#6941C6" bg="#F4F0FD" /> : null}
                        {secondaire ? <Pastille label="Coop. secondaire" fg="#1D4E89" bg="#E6F0FA" /> : null}
                    </View>
                </View>

                <SafeIcon IconComponent={Ionicons} name="chevron-forward" size={18} color={UI.soft} />
            </Pressable>
        );
    };

    // --- En-tête de liste (KPI, recherche, filtres)
    const entete = (
        <View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <Kpi large={large} icone="people" teinte={{ fg: UI.vert, bg: UI.vertPale }} valeur={stats.total} label="Membres" detail={stats.nouveaux ? `+${stats.nouveaux} ce mois` : 'Aucun nouveau ce mois'} />
                <Kpi large={large} icone="woman" teinte={{ fg: '#A3245C', bg: '#FCE7F0' }} valeur={`${stats.pctFemmes}%`} label="Femmes" detail={`${stats.femmes} sur ${stats.total}`} />
                <Kpi large={large} icone="leaf" teinte={{ fg: '#3B7D23', bg: '#EEF7E8' }} valeur={`${nombre(stats.hectares)} ha`} label="Superficie déclarée" detail={stats.total ? `${nombre(stats.hectares / stats.total)} ha / membre` : '—'} />
                <Kpi large={large} icone="card" teinte={{ fg: '#B54708', bg: '#FEF3E2' }} valeur={stats.cartesActives} label="Cartes PVC actives" detail={`${stats.parFiltre.a_commander} à commander`} />
            </View>

            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: UI.blanc, borderWidth: 1, borderColor: recherche ? UI.vert : UI.champ }}>
                    <SafeIcon IconComponent={Ionicons} name="search" size={18} color={recherche ? UI.vert : UI.soft} />
                    <TextInput
                        value={recherche}
                        onChangeText={setRecherche}
                        placeholder={mobile ? 'Nom, téléphone, carte…' : 'Rechercher par nom, téléphone, N° de membre ou de carte…'}
                        placeholderTextColor={UI.muted}
                        enterKeyHint="search"
                        autoCorrect={false}
                        style={{ flex: 1, height: '100%', fontFamily: F.r, fontSize: 14, color: UI.ink, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }}
                    />
                    {recherche ? (
                        <Pressable onPress={() => setRecherche('')} hitSlop={8} accessibilityLabel="Effacer la recherche">
                            <SafeIcon IconComponent={Ionicons} name="close-circle" size={18} color={UI.soft} />
                        </Pressable>
                    ) : null}
                </View>
                <Pressable
                    onPress={() => navigation.navigate(routes['addmember'])}
                    style={{ height: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: mobile ? 14 : 18, borderRadius: 14, backgroundColor: UI.vert }}
                    accessibilityLabel="Ajouter un membre"
                >
                    <SafeIcon IconComponent={Ionicons} name="person-add" size={17} color="#FFFFFF" />
                    {!mobile ? <Text style={{ fontFamily: F.b, fontSize: 14, color: '#FFFFFF' }}>Ajouter</Text> : null}
                </Pressable>
            </View>

            <FlatList
                horizontal
                data={FILTRES}
                keyExtractor={f => f.cle}
                showsHorizontalScrollIndicator={false}
                style={{ marginTop: 12, flexGrow: 0 }}
                contentContainerStyle={{ gap: 8, paddingRight: 8 }}
                renderItem={({ item: f }) => {
                    const actif = filtre === f.cle;
                    const n = stats.parFiltre[f.cle];
                    return (
                        <Pressable
                            onPress={() => setFiltre(f.cle)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: actif ? UI.ink : UI.blanc, borderWidth: 1, borderColor: actif ? UI.ink : UI.champ }}
                        >
                            <Text style={{ fontFamily: actif ? F.m : F.r, fontSize: 12.5, color: actif ? '#FFFFFF' : '#3C4A43' }}>{f.label}</Text>
                            <View style={{ minWidth: 20, paddingHorizontal: 6, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: actif ? 'rgba(255,255,255,0.18)' : '#F1F4F2' }}>
                                <Text style={{ fontFamily: F.m, fontSize: 11, color: actif ? '#FFFFFF' : UI.muted }}>{n}</Text>
                            </View>
                        </Pressable>
                    );
                }}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 10 }}>
                <Text style={{ fontFamily: F.m, fontSize: 13, color: UI.muted }}>
                    {visibles.length} membre{visibles.length > 1 ? 's' : ''}{visibles.length !== stats.total ? ` sur ${stats.total}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', backgroundColor: '#E9EEEB', borderRadius: 10, padding: 3 }}>
                    {[{ cle: 'recents', label: 'Récents' }, { cle: 'alpha', label: 'A → Z' }].map(t => (
                        <Pressable key={t.cle} onPress={() => setTri(t.cle)} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: tri === t.cle ? UI.blanc : 'transparent' }}>
                            <Text style={{ fontFamily: tri === t.cle ? F.m : F.r, fontSize: 12, color: tri === t.cle ? UI.ink : UI.muted }}>{t.label}</Text>
                        </Pressable>
                    ))}
                </View>
            </View>
        </View>
    );

    const vide = chargement ? (
        <View>{[0, 1, 2, 3, 4].map(i => <LigneSquelette key={i} />)}</View>
    ) : erreur ? (
        <EtatVide icone="cloud-offline-outline" titre="Chargement impossible" texte={erreur} action="Réessayer" onAction={() => charger()} />
    ) : membres.length === 0 ? (
        <EtatVide icone="people-outline" titre="Aucun membre pour l'instant" texte="Enregistrez le premier agriculteur de la coopérative." action="Ajouter un membre" onAction={() => navigation.navigate(routes['addmember'])} />
    ) : (
        <EtatVide icone="search-outline" titre="Aucun résultat" texte="Aucun membre ne correspond à cette recherche ou à ce filtre." action="Réinitialiser" onAction={() => { setRecherche(''); setFiltre('tous'); }} />
    );

    return (
        <View style={{ backgroundColor: UI.bg, flex: 1 }}>
            <Title navigation={navigation} title={`Membres (${stats.total})`} subtitle={"Liste des membres"} />
            <FlatList
                data={chargement ? [] : visibles}
                keyExtractor={m => String(m.numero)}
                renderItem={({ item }) => <LigneMembre m={item} />}
                ListHeaderComponent={entete}
                ListEmptyComponent={vide}
                initialNumToRender={12}
                windowSize={7}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={{ flex: 1 }}
                contentContainerStyle={{ width: '100%', maxWidth: 1040, alignSelf: 'center', padding: mobile ? 12 : 20, paddingBottom: 48 }}
                refreshControl={<RefreshControl colors={[UI.vert]} refreshing={rafraichit} onRefresh={() => { setRafraichit(true); charger(true); }} />}
            />
        </View>
    );
};

const EtatVide = ({ icone, titre, texte, action, onAction }) => (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20, backgroundColor: UI.blanc, borderRadius: 16, borderWidth: 1, borderColor: UI.line }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: UI.vertPale, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <SafeIcon IconComponent={Ionicons} name={icone} size={26} color={UI.vert} />
        </View>
        <Text style={{ fontFamily: F.b, fontSize: 16, color: UI.ink }}>{titre}</Text>
        <Text style={{ fontFamily: F.r, fontSize: 13, color: UI.muted, textAlign: 'center', marginTop: 4, maxWidth: 360 }}>{texte}</Text>
        {action ? (
            <Pressable onPress={onAction} style={{ marginTop: 16, height: 40, paddingHorizontal: 18, borderRadius: 12, backgroundColor: UI.vert, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.b, fontSize: 13.5, color: '#FFFFFF' }}>{action}</Text>
            </Pressable>
        ) : null}
    </View>
);
