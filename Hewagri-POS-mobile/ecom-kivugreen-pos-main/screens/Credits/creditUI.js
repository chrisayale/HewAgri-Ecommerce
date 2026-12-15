import * as React from 'react';
import { View, Text, Platform } from 'react-native';
import { onRunExternalRQST } from '../../services/communications';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';

/** Briques partagées par la liste et le détail des demandes de crédit (POS). */

export const UI = { bg: '#F3F6F4', vert: '#048343', vertPale: '#E9F6EF', ink: '#17251D', muted: '#5F6B66', soft: '#8A968F', line: '#E3EAE6', champ: '#D5DED9', blanc: '#FFFFFF', piste: '#EDF2EF' };
export const F = { r: 'mons-a', m: 'mons-m', b: 'mons' };
export const ombre = Platform.OS === 'web' ? { boxShadow: '0 1px 2px rgba(16,40,28,0.05), 0 4px 14px rgba(16,40,28,0.04)' } : { elevation: 1 };
export const STATUT = {
  bon: { fg: '#067647', bg: '#E7F6EC' },
  attention: { fg: '#B54708', bg: '#FEF3E2' },
  critique: { fg: '#B42318', bg: '#FDECEA' },
  info: { fg: '#1D4E89', bg: '#E6F0FA' },
  neutre: { fg: '#5F6B66', bg: '#EEF2F0' },
};

// status : 0 en attente, 1 validée, 2 en examen, 3 rejetée (model.credits.ts)
export const ETATS_CREDIT = {
  0: { label: 'En attente', court: 'En attente', ton: 'attention', icone: 'hourglass-outline' },
  2: { label: 'En examen', court: 'En examen', ton: 'info', icone: 'search-outline' },
  1: { label: 'Validée', court: 'Validées', ton: 'bon', icone: 'checkmark-circle-outline' },
  3: { label: 'Rejetée', court: 'Rejetées', ton: 'critique', icone: 'close-circle-outline' },
};
export const REMBOURSEMENT = {
  en_cours: { label: 'Remboursement en cours', ton: 'info', icone: 'time-outline' },
  solde: { label: 'Soldé', ton: 'bon', icone: 'checkmark-done-outline' },
  defaut: { label: 'En défaut', ton: 'critique', icone: 'alert-circle-outline' },
};
export const NIVEAU_DSCR = {
  solide: { label: 'Capacité solide', ton: 'bon', aide: 'Le cash flow couvre largement l’échéance (≥ 1,5).' },
  modere: { label: 'Capacité modérée', ton: 'attention', aide: 'Le cash flow couvre l’échéance avec une faible marge (1,1 à 1,5).' },
  tendu: { label: 'Capacité tendue', ton: 'critique', aide: 'Le cash flow ne couvre pas, ou à peine, l’échéance (< 1,1).' },
};

export const nombre = (n, dec = 0) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: dec });
export const montant = (n, devise = 'CDF') => `${nombre(n, devise === 'USD' ? 2 : 0)} ${devise || 'CDF'}`;
export const dateCourte = (d) => {
  const x = new Date(d);
  return d && !isNaN(x.getTime()) ? x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
};
export const duree = (mois) => {
  const m = Number(mois) || 0;
  if (!m) return '—';
  const a = Math.floor(m / 12), r = m % 12;
  return [a ? `${a} an${a > 1 ? 's' : ''}` : '', r ? `${r} mois` : ''].filter(Boolean).join(' et ');
};
export const nomComplet = (u) => [u?.nom, u?.postnom, u?.prenom].filter(Boolean).join(' ');
export const initiales = (t) => String(t || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
export const normaliser = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const estMembre = (c) => c?.type_credit === 'member' || (c?.type_credit !== 'cooperative' && c?.id_user != null);
export const enListe = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v.trim().startsWith('[')) { try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch { return []; } }
  return [];
};
export const enObjet = (v) => {
  if (v && typeof v === 'object') return v;
  if (typeof v === 'string' && v.trim().startsWith('{')) { try { return JSON.parse(v); } catch { return null; } }
  return null;
};

/** « CRD-00STXR3C | Préparation du sol » → { reference, objet } */
export const decouperMotif = (motif) => {
  const m = String(motif || '').match(/^\s*(CRD-[A-Z0-9]+)\s*\|\s*(.*)$/i);
  return m ? { reference: m[1].toUpperCase(), objet: m[2].trim() } : { reference: null, objet: String(motif || '').trim() };
};
export const referenceCredit = (c) => decouperMotif(c?.motif).reference || `CRD-${String(c?.id || 0).padStart(5, '0')}`;

/** Échéance théorique : date de validation (sinon de la demande) + durée. */
export const echeanceTheorique = (c) => {
  if (c?.date_echeance) return new Date(c.date_echeance);
  const base = new Date(c?.date_validation || c?.createdat || c?.created_at);
  if (isNaN(base.getTime()) || !c?.periode_remboursement) return null;
  base.setMonth(base.getMonth() + Number(c.periode_remboursement));
  return base;
};

// Référentiel motifs / garanties (codes → libellés), chargé une fois.
let cacheReferentiel = null;
export const useReferentielCredit = () => {
  const [ref, setRef] = React.useState(cacheReferentiel || { motifs: [], garanties: [] });
  React.useEffect(() => {
    if (cacheReferentiel) return;
    onRunExternalRQST({ method: 'GET', url: '/credits/referentiel/motifs-garanties' }, (err, done) => {
      if (done && done.status === 200 && done.data) { cacheReferentiel = done.data; setRef(done.data); }
    });
  }, []);
  return ref;
};
export const libelleMotif = (ref, code, autre) => (code === 'autre' ? (autre ? `Autre : ${autre}` : 'Autre') : (ref.motifs || []).find((m) => m.code === code)?.libelle || code);
export const libelleGarantie = (ref, g) => g?.libelle || (ref.garanties || []).find((x) => x.code === g?.code)?.libelle || g?.code || 'Garantie';

/** Motifs lisibles : référentiel si renseigné, sinon texte libre de la demande. */
export const motifsLisibles = (ref, c) => {
  const codes = enListe(c?.motifs);
  if (codes.length) return codes.map((code) => libelleMotif(ref, code, c?.motif_autre));
  const { objet } = decouperMotif(c?.motif);
  return objet ? [objet] : [];
};

export const Pastille = ({ label, ton = 'neutre', icone }) => {
  const c = STATUT[ton];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.bg, alignSelf: 'flex-start' }}>
      {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={12} color={c.fg} /> : null}
      <Text style={{ fontFamily: F.m, fontSize: 11.5, color: c.fg }}>{label}</Text>
    </View>
  );
};
