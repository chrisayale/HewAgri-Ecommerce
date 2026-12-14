import * as React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { Spacing, BorderRadius, Shadows } from '../../assets/styles/Styles';
import { SafeIcon, Ionicons } from '../Icon/Icon';
import { trucString, formatDate } from '../../assets/helper/helper.all';

// Même génération QR que MemberCardComponent.jsx (paquet `qrcode`, entrée
// navigateur explicite pour rester compatible Metro/Hermes).
const genererQrCodeSvg = (donnees, taille = 90) => {
  return new Promise((resolve) => {
    try {
      // eslint-disable-next-line global-require
      const QRCode = require('qrcode/lib/browser.js');
      QRCode.toString(donnees, { type: 'svg', width: taille, margin: 1 }, (err, svg) => {
        resolve(err ? '' : svg);
      });
    } catch (_e) {
      resolve('');
    }
  });
};

const NOM_LONGUEUR_MAX = 22;

// Titre affiché sur la carte : le sigle s'il existe, sinon le nom de la
// coopérative tronqué proprement - jamais les deux, et jamais aucune autre
// information identifiante (voir controller.cartecooperative.ts statut()).
const titreCarte = ({ sigle, cooperative }) => {
  if (sigle && sigle.trim()) return sigle.trim();
  return trucString({ nomItem: (cooperative || '---').trim(), longueurMax: NOM_LONGUEUR_MAX });
};

/**
 * Carte coopérative PVC - recto/verso, orientation verticale/horizontale.
 * QR = Cooperatives.num_enregistrement (déjà unique, généré à la création -
 * voir controller.cartecooperative.ts). Mêmes dimensions carte PVC standard
 * que la carte membre (voir MemberCardComponent.jsx).
 */
export const generateCooperativeCardHTML = async ({ sigle, cooperative, carte_qr, date_achat, date_expiration, orientation = 'horizontal' }) => {
  const titre = titreCarte({ sigle, cooperative });
  const qrSvg = await genererQrCodeSvg(carte_qr || '---', 110);
  const estVertical = orientation === 'vertical';
  const largeur = estVertical ? '54mm' : '85.6mm';
  const hauteur = estVertical ? '85.6mm' : '54mm';

  return `
<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<style>
  @page { size: auto; margin: 4mm; }
  body { font-family: Arial, sans-serif; margin: 0; }
  .carte {
    width: ${largeur}; height: ${hauteur};
    border-radius: 3mm; position: relative; overflow: hidden;
    box-shadow: 0 0 2px rgba(0,0,0,.3);
    page-break-after: always; margin-bottom: 6mm;
    display: flex; flex-direction: ${estVertical ? 'column' : 'row'};
  }
  .recto { background: linear-gradient(135deg, #0D47A1, #1565C0); color: #fff; width: 100%; height: 100%; padding: 3mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; }
  .verso { background: #F5F7FA; color: #222; width: 100%; height: 100%; padding: 3mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; font-size: 7px; }
  .titre-carte { font-size: 8px; letter-spacing: 1px; opacity: .85; text-transform: uppercase; }
  .nom-coop { font-size: ${estVertical ? '12px' : '14px'}; font-weight: bold; margin-top: 2mm; }
  .ligne { display: flex; justify-content: space-between; align-items: flex-end; }
  .qr-zone { background: #fff; padding: 1mm; border-radius: 1mm; }
  .dates { font-size: 7px; }
  .mentions { font-size: 6px; line-height: 1.4; color: #555; }
  .btn-print { margin: 6mm; padding: 10px 16px; background: #1565C0; color: #fff; border: none; border-radius: 6px; font-size: 14px; }
  @media print { .no-print { display: none; } }
</style></head>
<body>
  <div class="carte">
    <div class="recto">
      <div class="titre-carte">Carte Coopérative</div>
      <div class="ligne">
        <div>
          <div class="nom-coop">${titre}</div>
          <div class="dates">
            Délivrée le : ${date_achat ? formatDate({ date: date_achat }) : '---'}<br/>
            Valide jusqu'au : ${date_expiration ? formatDate({ date: date_expiration }) : '---'}
          </div>
        </div>
        <div class="qr-zone">${qrSvg}</div>
      </div>
    </div>
    <div class="verso">
      <div>
        <strong>Conditions d'utilisation</strong>
        <p class="mentions">
          Cette carte atteste l'enregistrement de la coopérative sur la plateforme
          KivuGreen-HewAgri. Elle est valable un (1) an à compter de sa date d'achat
          et doit être présentée pour toute vérification (banque partenaire,
          contrôle terrain, etc.). En cas d'expiration, le renouvellement se fait
          via une nouvelle commande.
        </p>
      </div>
      <div class="dates">ID: ${carte_qr || '---'}</div>
    </div>
  </div>
  <button class="btn-print no-print" onclick="window.print()">Imprimer la carte (recto/verso)</button>
</body></html>`;
};

const COULEUR_PRINCIPALE = '#1565C0';

/**
 * Aperçu natif (sans HTML) de la carte coopérative - recto/verso en
 * onglets, orientation verticale/horizontale. Même pattern que
 * MemberCardPreview (MemberCardComponent.jsx).
 */
export const CooperativeCardPreview = ({ cooperative, sigle, carteInfo, orientation, face, onToggleOrientation, onToggleFace }) => {
  const { carte_qr, date_achat_carte, date_expiration_carte } = carteInfo || {};
  const titre = titreCarte({ sigle, cooperative });
  const estVertical = orientation === 'vertical';
  const largeur = estVertical ? 180 : 300;
  const hauteur = estVertical ? 300 : 180;

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md }}>
        <TouchableOpacity onPress={onToggleFace} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: BorderRadius.full, backgroundColor: Colors.surface?.primary || '#eee' }}>
          <Text style={{ fontFamily: 'mons-b', fontSize: 12 }}>{face === 'verso' ? 'Voir Recto' : 'Voir Verso'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onToggleOrientation} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: BorderRadius.full, backgroundColor: Colors.surface?.primary || '#eee' }}>
          <Text style={{ fontFamily: 'mons-b', fontSize: 12 }}>{estVertical ? 'Horizontal' : 'Vertical'}</Text>
        </TouchableOpacity>
      </View>

      <View style={{
        width: largeur, height: hauteur, borderRadius: 12, overflow: 'hidden', ...Shadows.shadow.lg,
        backgroundColor: face === 'verso' ? '#F5F7FA' : COULEUR_PRINCIPALE,
        padding: Spacing.md, justifyContent: 'space-between',
      }}>
        {face === 'verso' ? (
          <>
            <Text style={{ fontFamily: 'mons-b', fontSize: 12 }}>Conditions d'utilisation</Text>
            <Text style={{ fontFamily: 'mons', fontSize: 9, color: '#555', lineHeight: 13 }}>
              Carte strictement liée à la coopérative, valable 1 an à compter de sa
              date d'achat. À présenter pour toute vérification.
            </Text>
            <Text style={{ fontFamily: 'mons-e', fontSize: 9 }}>ID: {carte_qr || '---'}</Text>
          </>
        ) : (
          <>
            <Text style={{ fontFamily: 'mons-e', fontSize: 10, color: '#fff', opacity: .85, letterSpacing: 1 }}>CARTE COOPÉRATIVE</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                <Text style={{ fontFamily: 'mons-b', fontSize: 14, color: '#fff' }}>{titre || '---'}</Text>
                <Text style={{ fontFamily: 'mons', fontSize: 9, color: '#fff', marginTop: 4 }}>
                  Délivrée: {date_achat_carte ? formatDate({ date: date_achat_carte }) : '---'}
                </Text>
                <Text style={{ fontFamily: 'mons', fontSize: 9, color: '#fff' }}>
                  Expire: {date_expiration_carte ? formatDate({ date: date_expiration_carte }) : '---'}
                </Text>
              </View>
              <SafeIcon IconComponent={Ionicons} name="qr-code-outline" size={44} color={'#fff'} />
            </View>
          </>
        )}
      </View>
    </View>
  );
};
