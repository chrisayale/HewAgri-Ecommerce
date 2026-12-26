import * as React from 'react';
import { ActivityIndicator, Platform, Pressable, Text } from 'react-native';
import { SafeIcon, Ionicons } from '../../components/Icon/Icon';
import { UI, F, STATUT } from '../Credits/creditUI';

export const champ = { minHeight: 48, borderWidth: 1, borderColor: UI.champ, borderRadius: 12, paddingHorizontal: 12, fontFamily: F.m, fontSize: 14, color: UI.ink, backgroundColor: UI.blanc, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) };

/** « 2 500,5 » → 2500.5 ; texte vide ou illisible → NaN */
export const lireNombre = (t) => { const s = String(t ?? '').replace(/\s/g, '').replace(',', '.'); return s ? Number(s) : NaN; };
export const arrondi = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const messageErreur = (done, defaut) => (typeof done?.data === 'string' && done.data ? done.data : defaut);

export const Bouton = ({ label, icone, onPress, secondaire, danger, charge, inactif, style }) => {
  const couleur = danger ? STATUT.critique.fg : secondaire ? UI.vert : UI.blanc;
  return (
    <Pressable onPress={onPress} disabled={charge || inactif} accessibilityRole="button" accessibilityState={{ disabled: Boolean(charge || inactif) }}
      style={({ pressed }) => [{ minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: danger ? '#F3C6C1' : secondaire ? '#B9DDC9' : UI.vert, backgroundColor: danger || secondaire ? UI.blanc : UI.vert }, (pressed || inactif) && { opacity: inactif ? 0.45 : 0.8 }, style]}>
      {charge ? <ActivityIndicator color={couleur} /> : icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={18} color={couleur} /> : null}
      <Text style={{ fontFamily: F.b, fontSize: 14, color: couleur }}>{label}</Text>
    </Pressable>
  );
};

export const Choix = ({ label, icone, actif, onPress, style }) => (
  <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: actif }}
    style={({ pressed }) => [{ minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: actif ? UI.vert : UI.line, backgroundColor: actif ? UI.vertPale : UI.blanc }, pressed && { opacity: 0.75 }, style]}>
    {icone ? <SafeIcon IconComponent={Ionicons} name={icone} size={17} color={actif ? UI.vert : UI.muted} /> : null}
    <Text style={{ fontFamily: actif ? F.b : F.m, fontSize: 13, color: actif ? UI.vert : UI.ink }}>{label}</Text>
  </Pressable>
);
