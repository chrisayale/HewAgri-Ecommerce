import * as React from 'react'
import { Title } from '../../components/Title/Title';
import { TouchableOpacity, View, TextInput, Text, ScrollView, Platform, KeyboardAvoidingView, Dimensions, StyleSheet } from 'react-native';
import { Colors } from '../../assets/colors/Colors';
import { Dims } from '../../assets/dimensions/Dimemensions';
import Snackbar from 'react-native-snackbar';
import { btn, dropdown, inputGroup } from '../../assets/styles/Styles';
import { onRunExternalRQST } from '../../services/communications';
import Spinner from 'react-native-loading-spinner-overlay';
import { Formik, Form, Field } from 'formik';
import * as Yup from 'yup';
import { CustomDropdown } from '../../components/CustomDropdown/CustomDropdown';
import { Entypo } from '@expo/vector-icons';
import { addDays, belongsToThisCooperative, checkIfExpired, decodeBase64, formatDate, randomLongNumber, randomString, unixToDate } from '../../assets/helper/helper.all';
import { Loader } from '../../components/Loader/comp.loader';
import DialogBox from 'react-native-dialogbox';
import { routes } from '../../assets/helper/helper.routes';
import { BarcodereaderComponenent } from '../../components/Scanner/ScannerComponent';
import DatePicker from 'react-native-date-picker';
import PosPrinter from 'react-native-pos-printer';
import { RefreshControl } from 'react-native';
import { Shadows } from '../../assets/tokens/DesignTokens';

const { width: screenWidth } = Dimensions.get('window');
const isWeb = Platform.OS === 'web';
const isTablet = screenWidth >= 768;
const isDesktop = screenWidth >= 1024;

// Même convention de saison agricole que ParcellesManager.jsx (campagne A/B/C + année).
// Mois indicatifs (agriculture Kivu/Est RDC, saisons bimodales + saison sèche) -
// affichés à titre d'explication, pas une règle stricte.
const SAISON_OPTIONS = [
  { id: 'A', label: 'Saison A', mois: 'Septembre à Janvier' },
  { id: 'B', label: 'Saison B', mois: 'Février à Juin' },
  { id: 'C', label: 'Saison C', mois: 'Juillet à Août' },
];

// Année courante par défaut + 4 années écoulées (rattrapage d'une production passée).
const ANNEE_COURANTE = new Date().getFullYear();
const ANNEES_OPTIONS = [0, 1, 2, 3, 4].map((offset) => ANNEE_COURANTE - offset);

// QR code du reçu : généré en pur JS (paquet `qrcode`, entrée navigateur
// explicitement ciblée - lib/browser.js - pour ne jamais embarquer le
// moteur serveur basé sur `fs`/canvas, incompatible avec Metro/Hermes).
// Retourne un <svg>...</svg> directement embarquable dans le HTML du reçu.
const genererQrCodeSvg = (donnees, taille = 110) => {
  return new Promise((resolve) => {
    try {
      // eslint-disable-next-line global-require
      const QRCode = require('qrcode/lib/browser.js');
      QRCode.toString(donnees, { type: 'svg', width: taille, margin: 1 }, (err, svg) => {
        resolve(err ? '' : svg);
      });
    } catch (e) {
      resolve('');
    }
  });
};

// Responsive container styles
const containerStyle = {
  flex: 1,
  backgroundColor: Colors.backgroundColor || '#F5F7FA',
  paddingHorizontal: isDesktop ? 24 : isTablet ? 20 : 16,
  paddingTop: 16,
  paddingBottom: isWeb ? 120 : 40,
};

const cardStyle = {
  backgroundColor: Colors.whiteColor,
  borderRadius: 16,
  padding: isDesktop ? 24 : 20,
  marginBottom: 16,
  ...Platform.select({
    web: {
      boxShadow: Shadows.boxShadow.md,
      borderWidth: 1,
      borderColor: '#E8EDF2',
    },
    default: {
      ...Shadows.shadow.md,
    },
  }),
};

const formRowStyle = {
  flexDirection: isDesktop ? 'row' : 'column',
  flexWrap: 'wrap',
  gap: 16,
  marginBottom: 8,
};

const formFieldStyle = (fullWidth = false) => ({
  flex: fullWidth || !isDesktop ? 1 : 0,
  minWidth: isDesktop && !fullWidth ? '48%' : '100%',
  marginBottom: isDesktop ? 0 : 16,
});

const primaryButtonStyle = {
  backgroundColor: Colors.primaryColor,
  paddingVertical: 14,
  paddingHorizontal: 24,
  borderRadius: 10,
  alignItems: 'center',
  justifyContent: 'center',
  flexDirection: 'row',
  gap: 8,
  minWidth: 200,
  ...Platform.select({
    web: {
      boxShadow: Shadows.colored.primary.boxShadow,
      cursor: 'pointer',
      transition: 'all 0.15s ease',
    },
    default: {
      ...Shadows.colored.primary,
    },
  }),
};

const secondaryButtonStyle = {
  backgroundColor: Colors.whiteColor,
  borderWidth: 2,
  borderColor: Colors.primaryColor,
  paddingVertical: 14,
  paddingHorizontal: 24,
  borderRadius: 10,
  alignItems: 'center',
  justifyContent: 'center',
  flexDirection: 'row',
  gap: 8,
  minWidth: 160,
  ...Platform.select({
    web: {
      cursor: 'pointer',
      transition: 'all 0.15s ease',
    },
  }),
};

const disabledButtonStyle = {
  opacity: 0.5,
  backgroundColor: Colors.greyColor || '#BDBDBD',
  borderColor: Colors.greyColor || '#BDBDBD',
};

const inputStyle = {
  ...inputGroup.input,
  fontFamily: 'mons',
  backgroundColor: Colors.whiteColor,
  borderWidth: 1,
  borderColor: Colors.borderColor || '#E0E4E8',
  borderRadius: 10,
  paddingHorizontal: 16,
  paddingVertical: 14,
  fontSize: 16,
  color: Colors.textColor,
  ...Platform.select({
    web: {
      outline: 'none',
      transition: 'border-color 0.2s, box-shadow 0.2s',
    },
  }),
};

const inputFocusStyle = {
  borderColor: Colors.primaryColor,
  ...Platform.select({
    web: {
      boxShadow: '0 0 0 3px rgba(46, 125, 50, 0.15)',
    },
  }),
};

const labelStyle = {
  fontFamily: 'mons-b',
  color: Colors.primaryColor,
  marginBottom: 8,
  fontSize: 14,
};

const requiredMark = {
  color: Colors.dangerColor,
  marginLeft: 2,
};

const errorTextStyle = {
  fontFamily: 'mons-e',
  color: Colors.dangerColor,
  marginTop: 6,
  fontSize: 12,
};

const subtitleStyle = {
  fontFamily: 'mons-e',
  color: Colors.greyColor,
  fontSize: 13,
};

export const ApprovionnementScreen = ({ route, navigation }) => {
  const { params } = route;
  const { item, products: as_product_list } = params;

  const [isloading, setisloading] = React.useState(false);
  const [, updateState] = React.useState();
  const forceUpdate = React.useCallback(() => updateState({}), []);
  const [output, setoutput] = React.useState('');
  const [products, setproducts] = React.useState(as_product_list || []);
  const [unity, setunity] = React.useState('');
  const [items, setitems] = React.useState({});
  const ref = React.useRef();
  const { idcooperative, user, token } = global;
  const { num_enregistrement, sigle, cooperative, adresse, __tbl_ecom_users } = global.coopec || {};
  const { nom, postnom, phone, realid } = user;
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState(new Date());
  const [rescann, setrescann] = React.useState(false);
  const [customer, setcustomer] = React.useState({});
  const [memberAssociated, setMemberAssociated] = React.useState(false);
  const [webDate, setWebDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [expiredon, id_customer, id_cooperative] = String(item).split('.');
  // Saison agricole de CET approvisionnement (un seul lot/transaction, voir handleApprovisionnement).
  const [saison, setSaison] = React.useState('A');
  const [anneeSaison, setAnneeSaison] = React.useState(String(new Date().getFullYear()));

  // Validation schema with proper type handling - coerce strings to numbers
  const itemSchema = Yup.object().shape({
    qte: Yup.number()
      .transform((value, originalValue) => {
        if (originalValue === '' || originalValue === null || originalValue === undefined) return undefined;
        const parsed = Number(originalValue);
        return isNaN(parsed) ? undefined : parsed;
      })
      .min(1, 'La quantité doit être supérieure à 0')
      .max(49999, 'La quantité doit être inférieure à 50000')
      .required('La quantité est obligatoire'),
    produit: Yup.number()
      .transform((value, originalValue) => {
        if (originalValue === '' || originalValue === null || originalValue === undefined) return undefined;
        const parsed = Number(originalValue);
        return isNaN(parsed) ? undefined : parsed;
      })
      .min(1, 'Veuillez sélectionner un produit')
      .required('Le produit est obligatoire'),
    prix_unitaire: Yup.number()
      .transform((value, originalValue) => {
        if (originalValue === '' || originalValue === null || originalValue === undefined) return undefined;
        const parsed = Number(originalValue);
        return isNaN(parsed) ? undefined : parsed;
      })
      .min(1, 'Le prix doit être supérieur à 0')
      .required('Le prix est obligatoire'),
    currency: Yup.string()
      .required('La devise est obligatoire'),
    date_production: Yup.string()
      .required('La date de production est obligatoire'),
  });

  // Calculate subtotal for live display
  const calculateSubtotal = (qte, prix) => {
    const qty = Number(qte) || 0;
    const price = Number(prix) || 0;
    return qty * price;
  };

  // Calculate totals for summary
  const calculateTotals = () => {
    const itemList = Object.values(items);
    const totalItems = itemList.length;
    const totalQuantity = itemList.reduce((sum, item) => sum + Number(item.qte || 0), 0);
    const totalAmount = itemList.reduce((sum, item) => {
      const itemTotal = Number(item.qte || 0) * Number(item.prix_unitaire || 0);
      return sum + itemTotal;
    }, 0);
    return { totalItems, totalQuantity, totalAmount };
  };

  const handleApprovisionnement = () => {
    const _items = Object.values(items);
    const memberId = customer?.id || id_customer;

    if (!memberId) {
      Snackbar.show({
        text: 'Aucun membre associé à cet approvisionnement',
        duration: Snackbar.LENGTH_LONG,
        backgroundColor: Colors.dangerColor,
      });
      return;
    }

    if (_items.length === 0) {
      Snackbar.show({
        text: 'Veuillez ajouter au moins un produit',
        duration: Snackbar.LENGTH_SHORT,
        backgroundColor: Colors.dangerColor,
      });
      return;
    }

    // Debug logging
    const payload = {
      id_ccoperative: idcooperative,
      id_cooperative: idcooperative,
      date_production: formatDate({ date: new Date() }),
      date_expiration: formatDate({ date: addDays({ plusDays: 5 }) }),
      campagne: saison,
      annee: anneeSaison ? parseInt(anneeSaison) : undefined,
      approv_by: realid,
      description: `Approvisonnement par ${nom}-${postnom}-${phone} de ${_items.length} produits pour le membre ${customer?.nom || ''} ${customer?.postnom || ''} en date du ${formatDate({ date: new Date() })}`,
      items: Array.from(_items).map(item => ({ ...item, id_member: parseInt(memberId) })),
      token,
    };
    console.log('[handleApprovisionnement] Payload:', JSON.stringify(payload, null, 2));

    setisloading(true);
    onRunExternalRQST({
      data: payload,
      method: 'POST',
      url: `/stocks/stock/in`,
    }, (err, done) => {
      setisloading(false);
      if (done) {
        const { data, status, message } = done;
        if (status === 200) {
          const { createdAt, transaction, valorisation, produits } = data;
          const item_ = { ...data, __tbl_ecom_cooperative: global.coopec, 'derictly-printed': true, membre: customer };

          // Attempt to print receipt (non-blocking, errors won't break the success flow)
          confirmAndPrint({ item: item_ })
            .then((msg) => console.log('[confirmAndPrint] Success:', msg))
            .catch((err) => console.warn('[confirmAndPrint] Failed (non-blocking):', err?.message || err));

          Snackbar.show({
            text: 'Opération d\'approvisionnement réussie avec succès !',
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.primaryColor,
          });
          // Clear items after successful submission
          setitems({});
          forceUpdate();
        } else {
          // Show detailed error from backend
          const errorMessage = data?.message || data?.error || message || 'Une erreur est survenue lors du traitement !';
          console.error('Approvisionnement error:', done);
          Snackbar.show({
            text: errorMessage,
            duration: Snackbar.LENGTH_LONG,
            backgroundColor: Colors.dangerColor,
          });
        }
      } else {
        Snackbar.show({
          text: 'Erreur de connexion au serveur',
          duration: Snackbar.LENGTH_LONG,
          backgroundColor: Colors.dangerColor,
        });
      }
    });
  };

  const handleSubmit = (values, { setFieldValue, setErrors, resetForm }) => {
    // Ensure values is always an object with defaults
    const safeValues = values || { currency: 'CDF', date_production: '', prix_unitaire: '', produit: '', qte: '' };
    const { currency, date_production, prix_unitaire, produit, qte } = safeValues;

    // Debug logging
    console.log('[handleSubmit] values:', safeValues);
    console.log('[handleSubmit] currency:', currency, 'date_production:', date_production, 'prix_unitaire:', prix_unitaire, 'produit:', produit, 'qte:', qte);

    // Helper to get today's date in both formats
    const today = new Date();
    const todayDDMMYYYY = formatDate({ date: today }); // DD-MM-YYYY for form
    const todayYYYYMMDD = today.toISOString().split('T')[0]; // YYYY-MM-DD for web input

    const resetFormValues = {
      qte: '',
      produit: '',
      prix_unitaire: '',
      currency: 'CDF',
      date_production: todayDDMMYYYY,
    };

    // Convert string values to numbers (Formik/Yup transform handles this but double-check)
    const qty = Number(qte);
    const price = Number(prix_unitaire);
    const prodId = Number(produit);

    // Safety check - should not happen if Yup validation passes
    if (!prodId || isNaN(prodId) || !qty || isNaN(qty) || qty < 1 || !price || isNaN(price) || price < 1 || !date_production) {
      console.log('[handleSubmit] Validation failed:', { prodId, qty, price, date_production });
      Snackbar.show({
        text: 'Veuillez remplir tous les champs obligatoires',
        duration: Snackbar.LENGTH_SHORT,
        backgroundColor: Colors.dangerColor,
      });
      return;
    }

    if (qty > 49999) {
      setErrors({ qte: 'Quantité maximale : 49999' });
      return;
    }

    // Find product details for display
    const selectedProduct = products.find(p => p.id === prodId);
    const productName = selectedProduct ? selectedProduct.produit : `Produit #${prodId}`;
    const productUnity = selectedProduct?.__tbl_ecom_unitesmesure?.unity || unity;

    const newItem = {
      id: Date.now() + Math.random(),
      key: Object.keys(items).length,
      id_produit: prodId,
      produit_name: productName,
      qte: qty,
      id_member: parseInt(customer['id'] || id_customer),
      prix_unitaire: price,
      currency: String(currency).toUpperCase().trim(),
      date_production: date_production,
      unity: productUnity,
      subtotal: qty * price,
    };

    setitems(prev => ({ ...prev, [newItem.id]: newItem }));
    forceUpdate();

    // Success feedback
    Snackbar.show({
      text: `✓ "${productName}" ajouté à la liste (${qty} ${productUnity} × ${price} ${currency})`,
      duration: Snackbar.LENGTH_SHORT,
      backgroundColor: Colors.successColor || '#2E7D32',
      action: {
        text: 'Annuler',
        textColor: 'white',
        onPress: () => removeItem(newItem.id),
      },
    });

    // Reset form for next product entry - keep currency as CDF, set date to today
    // today, todayDDMMYYYY, todayYYYYMMDD already declared at function start
    // Use resetForm to properly reset all Formik state including validation
    resetForm({
      values: resetFormValues,
    });
    setWebDate(todayYYYYMMDD); // Update web date input
    // Also reset native date picker state
    setDate(new Date());
    setOpen(false);
  };

  const loadCustomer = async ({ id_customer, memberData }) => {
    setisloading(true);

    if (memberData) {
      setcustomer(memberData);
      setMemberAssociated(true);
      setisloading(false);
      return;
    }

    await onRunExternalRQST({
      method: 'GET',
      url: `/users/user/${id_customer}`,
    }, (err, done) => {
      setisloading(false);
      if (done) {
        const { status, message, data } = done;
        if (status === 200) {
          setcustomer(data);
        } else {
          ref.current.confirm({
            title: 'Carte non autorisée',
            content: `Cette carte appartient à une autre coopérative (${cooperative}).`,
            ok: {
              text: 'Réessayer',
              style: { fontFamily: 'mons', color: Colors.primaryColor },
              callback: () => setrescann(true),
            },
            cancel: {
              text: 'Annuler',
              style: { fontFamily: 'mons-e', color: Colors.primaryColor },
              callback: () => navigation.navigate(routes['home']),
            },
          });
        }
      } else {
        ref.current.confirm({
          title: 'Erreur',
          content: 'Impossible de vérifier la carte. Vérifiez votre connexion.',
          ok: {
            text: 'Réessayer',
            style: { fontFamily: 'mons', color: Colors.primaryColor },
            callback: () => setrescann(true),
          },
          cancel: {
            text: 'Annuler',
            style: { fontFamily: 'mons-e', color: Colors.primaryColor },
            callback: () => navigation.navigate(routes['home']),
          },
        });
      }
    });
  };

  // Generate HTML receipt for Web printing
  // Construit le contenu d'UNE copie du reçu (appelé 2 fois - Agriculteur
  // puis Coopérative - voir generateReceiptHTML). `qrSvg` est un <svg>...</svg>
  // déjà généré (voir genererQrCodeSvg), identique sur les 2 copies.
  const construireCopieRecu = ({ titreCopie, infos, lignesProduits, qrSvg, dernierePage }) => {
    const {
      coopName, coopAddress, coopPhone, coopNumEnreg,
      memberName, memberPhone, memberCard, date, transaction,
      saisonLabel, operateur,
      totalBrut, totalCommissionKivugreen, totalCommissionCooperative, totalRetenue, totalNet,
    } = infos;

    return `
  <div class="copie" style="${dernierePage ? '' : 'page-break-after: always;'}">
    <div class="copie-tag">${titreCopie}</div>
    <div class="header">
      <h2>${coopName}</h2>
      ${coopAddress ? `<p>${coopAddress}</p>` : ''}
      ${coopPhone ? `<p>Tél: ${coopPhone}</p>` : ''}
      ${coopNumEnreg ? `<p>N° Enreg: ${coopNumEnreg}</p>` : ''}
    </div>

    <div class="divider"></div>

    <div class="info-row"><span class="info-label">REÇU APPROVISIONNEMENT</span><span class="info-value">#${transaction || 'N/A'}</span></div>
    <div class="info-row"><span class="info-label">Date</span><span class="info-value">${date}</span></div>
    <div class="info-row"><span class="info-label">Saison</span><span class="info-value">${saisonLabel}</span></div>
    <div class="info-row"><span class="info-label">Membre</span><span class="info-value">${memberName}</span></div>
    ${memberPhone ? `<div class="info-row"><span class="info-label">Tél</span><span class="info-value">${memberPhone}</span></div>` : ''}
    ${memberCard ? `<div class="info-row"><span class="info-label">Carte</span><span class="info-value">#${memberCard}</span></div>` : ''}
    <div class="info-row"><span class="info-label">Opérateur</span><span class="info-value">${operateur}</span></div>

    <div class="divider"></div>

    <table>
      <thead><tr><th>#</th><th>Produit</th><th>Qté</th><th>P.U.</th><th>Total</th></tr></thead>
      <tbody>${lignesProduits || '<tr><td colspan="5" style="text-align:center;padding:10px;">Aucun produit</td></tr>'}</tbody>
    </table>

    <div class="divider"></div>

    <div class="info-row"><span class="info-label">Montant brut</span><span class="info-value">${totalBrut.toLocaleString()} CDF</span></div>
    <div class="info-row"><span class="info-label">- Commission KivuGreen-HewAgri</span><span class="info-value">- ${totalCommissionKivugreen.toLocaleString()} CDF</span></div>
    <div class="info-row"><span class="info-label">- Commission coopérative</span><span class="info-value">- ${totalCommissionCooperative.toLocaleString()} CDF</span></div>
    ${totalRetenue > 0 ? `<div class="info-row"><span class="info-label">- Retenue(s) éventuelle(s)</span><span class="info-value">- ${totalRetenue.toLocaleString()} CDF</span></div>` : ''}

    <div class="total-row"><span>MONTANT NET À PERCEVOIR</span><span>${totalNet.toLocaleString()} CDF</span></div>

    <div class="divider"></div>

    <div class="mention">
      KivuGreen procède au paiement après réception des produits et validation de la qualité et de la quantité, dans un délai maximum d'une semaine (7 jours) après validation.
    </div>
    <div class="mention mention-nb">
      NB : Lors du paiement, présentez-vous avec ce reçu à la coopérative. La coopérative est responsable du paiement à l'agriculteur. KivuGreen-HewAgri est responsable du paiement à la coopérative ainsi que des frais de transfert ou de retrait.
    </div>

    ${qrSvg ? `<div class="qr-wrap">${qrSvg}</div>` : ''}

    <div class="divider"></div>

    <div class="signatures">
      <div class="signature-box">
        <div class="signature-line"></div>
        <div class="signature-label">Signature Agriculteur</div>
      </div>
      <div class="signature-box">
        <div class="signature-line"></div>
        <div class="signature-label">Signature Coopérative</div>
      </div>
    </div>

    <div class="footer">
      <p>Merci pour votre confiance</p>
      <p>Powered by KivuGreen-HewAgri</p>
    </div>
  </div>
    `;
  };

  const generateReceiptHTML = async ({ item }) => {
    const {
      createdAt,
      transaction,
      produits,
      __tbl_ecom_cooperative,
      membre,
      campagne,
      annee,
    } = item;

    const coopec = __tbl_ecom_cooperative || {};
    const memberName = membre
      ? `${membre.nom || ''} ${membre.postnom || ''} ${membre.prenom || ''}`.trim()
      : 'Client non identifié';

    const date = createdAt ? new Date(createdAt).toLocaleString('fr-FR') : new Date().toLocaleString('fr-FR');
    const saisonOpt = SAISON_OPTIONS.find((o) => o.id === campagne);
    const saisonLabel = campagne ? `${campagne} ${annee || ''} (${saisonOpt?.mois || ''})` : 'Non renseignée';

    const lignesProduits = (produits || []).map((p, idx) => {
      const name = p.produit || `Produit #${p.id_produit}`;
      const qte = Number(p.qte || 0);
      const unity = p.unity || p.__tbl_ecom_unitesmesure?.unity || 'UN';
      const unitPrice = Number(p.prix_unitaire || 0);
      const total = qte * unitPrice;
      return `
        <tr>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: center;">${idx + 1}</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee;">${name}</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: center;">${qte} ${unity}</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: right;">${unitPrice.toLocaleString()} CDF</td>
          <td style="padding: 4px 8px; border-bottom: 1px solid #eee; text-align: right; font-weight: bold;">${total.toLocaleString()} CDF</td>
        </tr>
      `;
    }).join('');

    // Déductions : sommées depuis `deductions` calculé par le backend pour
    // CHAQUE produit (voir controller.stocks.ts in() /
    // helper.deductionsapprovisionnement.ts) - jamais recalculées côté mobile.
    const sommeDeduction = (champ) => (produits || []).reduce((s, p) => s + Number(p.deductions?.[champ] || 0), 0);
    const totalBrut = sommeDeduction('montant_brut');
    const totalCommissionKivugreen = sommeDeduction('montant_commission_kivugreen');
    const totalCommissionCooperative = sommeDeduction('montant_commission_cooperative');
    const totalRetenue = sommeDeduction('retenue');
    const totalNet = sommeDeduction('montant_net');

    const infos = {
      coopName: coopec.cooperative || coopec.sigle || 'COOPÉRATIVE',
      coopAddress: coopec.adresse || '',
      coopPhone: coopec.phone || '',
      coopNumEnreg: coopec.num_enregistrement || '',
      memberName,
      memberPhone: membre?.phone || '',
      memberCard: membre?.__tbl_ecom_hasmember?.id || '',
      date,
      transaction,
      saisonLabel,
      operateur: `${global.user?.nom || ''} ${global.user?.postnom || ''}`,
      totalBrut, totalCommissionKivugreen, totalCommissionCooperative, totalRetenue, totalNet,
    };

    // QR du reçu : référence compacte, pas la totalité des données sensibles.
    const qrSvg = await genererQrCodeSvg(`${transaction}.${membre?.id || ''}.${coopec.id || ''}.${Math.round(totalNet)}`);

    const copieAgriculteur = construireCopieRecu({ titreCopie: 'COPIE AGRICULTEUR', infos, lignesProduits, qrSvg, dernierePage: false });
    const copieCooperative = construireCopieRecu({ titreCopie: 'COPIE COOPÉRATIVE', infos, lignesProduits, qrSvg, dernierePage: true });

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Reçu Approvisionnement - ${transaction}</title>
  <style>
    @media print {
      @page { margin: 0; size: 80mm auto; }
      body { margin: 0; padding: 10px; }
      .no-print { display: none !important; }
    }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      line-height: 1.4;
      max-width: 300px;
      margin: 0 auto;
      padding: 10px;
    }
    .copie { margin-bottom: 20px; }
    .copie-tag {
      text-align: center;
      font-weight: bold;
      font-size: 12px;
      background: #000;
      color: #fff;
      padding: 4px;
      margin-bottom: 8px;
      letter-spacing: 1px;
    }
    .header { text-align: center; margin-bottom: 10px; }
    .header h2 { margin: 0 0 4px 0; font-size: 14px; font-weight: bold; }
    .header p { margin: 2px 0; font-size: 10px; }
    .divider { border-top: 1px dashed #000; margin: 8px 0; }
    .info-row { display: flex; justify-content: space-between; margin: 4px 0; font-size: 10px; gap: 8px; }
    .info-label { color: #666; }
    .info-value { font-weight: bold; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    th {
      text-align: left;
      padding: 4px 8px;
      border-bottom: 1px solid #000;
      font-size: 10px;
      font-weight: bold;
    }
    th:nth-child(1), td:nth-child(1) { width: 30px; text-align: center; }
    th:nth-child(3), td:nth-child(3) { width: 60px; text-align: center; }
    th:nth-child(4), td:nth-child(4) { width: 80px; text-align: right; }
    th:nth-child(5), td:nth-child(5) { width: 80px; text-align: right; }
    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      font-weight: bold;
      margin-top: 10px;
      padding-top: 8px;
      border-top: 2px solid #000;
    }
    .mention { font-size: 9px; color: #333; margin-top: 8px; line-height: 1.5; text-align: justify; }
    .mention-nb { font-weight: bold; margin-top: 6px; }
    .qr-wrap { text-align: center; margin: 12px 0; }
    .signatures { display: flex; justify-content: space-between; margin-top: 24px; gap: 16px; }
    .signature-box { flex: 1; text-align: center; }
    .signature-line { border-top: 1px solid #000; margin-bottom: 4px; height: 36px; }
    .signature-label { font-size: 9px; color: #333; }
    .footer { text-align: center; margin-top: 15px; font-size: 9px; color: #666; }
    .btn-print {
      display: block;
      width: 100%;
      padding: 12px;
      background: #2E7D32;
      color: white;
      border: none;
      border-radius: 4px;
      font-size: 14px;
      font-weight: bold;
      cursor: pointer;
      margin-top: 20px;
    }
    .btn-print:hover { background: #1B5E20; }
  </style>
</head>
<body>
  ${copieAgriculteur}
  ${copieCooperative}

  <button class="btn-print no-print" onclick="window.print()">🖨 Imprimer / Enregistrer PDF (2 copies)</button>

  <script>
    // Auto-trigger print dialog on load
    window.addEventListener('load', () => {
      setTimeout(() => window.print(), 300);
    });
  </script>
</body>
</html>
    `;
  };

  const confirmAndPrint = async ({ item }) => {
    // Web platform: generate HTML receipt and use window.print()
    if (Platform.OS === 'web') {
      try {
        const html = await generateReceiptHTML({ item });

        // Open new window for printing
        const printWindow = window.open('', '_blank', 'width=400,height=600');
        if (!printWindow) {
          console.warn('[confirmAndPrint] Popup blocked, falling back to current window');
          // Fallback: replace current document (less ideal but works)
          document.write(html);
          document.close();
          window.print();
          // Restore original content after print
          setTimeout(() => location.reload(), 1000);
          return Promise.resolve('Reçu généré dans la fenêtre actuelle (fallback)');
        }

        printWindow.document.write(html);
        printWindow.document.close();

        // Handle case where print dialog is cancelled
        return new Promise((resolve) => {
          const checkPrint = setInterval(() => {
            if (printWindow.closed) {
              clearInterval(checkPrint);
              resolve('Fenêtre d\'impression fermée');
            }
          }, 500);

          // Also resolve after a reasonable time (print dialog shown)
          setTimeout(() => {
            clearInterval(checkPrint);
            resolve('Reçu ouvert pour impression (Web)');
          }, 2000);
        });
      } catch (e) {
        console.warn('[confirmAndPrint] Web print failed:', e);
        return Promise.resolve('Erreur impression Web (non-bloquant)');
      }
    }

    // Native platform: use PosPrinter
    return new Promise((resolve, reject) => {
      try {
        PosPrinter.connectDevice('IposPrinter-00:AA:11:BB:22:CC')
          .then((res) => {
            // Clean up item for printing
            const printItem = { ...item };
            delete printItem.__tbl_ecom_cooperative?.__tbl_ecom_users;
            delete printItem.__tbl_ecom_cooperative?.__tbl_ecom_territoire;
            delete printItem.__tbl_ecom_cooperative?.__tbl_ecom_province;

            let current_item = JSON.stringify(printItem);
            PosPrinter.printTestReceipt(current_item)
              .then((res) => resolve('Printer MACADDRESSE: `IposPrinter-00:AA:11:BB:22:CC`'))
              .catch((err) => {
                console.warn('[confirmAndPrint] Print failed:', err);
                reject(err);
              });
          })
          .catch((err) => {
            console.warn('[confirmAndPrint] Connect failed:', err);
            reject(err);
          });
      } catch (e) {
        console.warn('[confirmAndPrint] Unexpected error:', e);
        reject(e);
      }
    });
  };

  const removeItem = (itemId) => {
    setitems(prev => {
      const newItems = { ...prev };
      delete newItems[itemId];
      return newItems;
    });
    forceUpdate();
    Snackbar.show({
      text: 'Produit retiré de la liste',
      duration: Snackbar.LENGTH_SHORT,
      backgroundColor: Colors.warningColor || '#F57F17',
    });
  };

  const clearForm = ({ setFieldValue, resetForm }) => {
    const today = new Date();
    const todayDDMMYYYY = formatDate({ date: today });
    const todayYYYYMMDD = today.toISOString().split('T')[0];

    const resetFormValues = {
      qte: '',
      produit: '',
      prix_unitaire: '',
      currency: 'CDF',
      date_production: todayDDMMYYYY,
    };

    // Use resetForm to properly reset all Formik state including validation
    resetForm({
      values: resetFormValues,
    });
    setWebDate(todayYYYYMMDD); // Update web date input
    // Also reset native date picker state
    setDate(new Date());
    setOpen(false);
  };

  React.useEffect(() => {
    const { customer: routeCustomer } = route.params || {};
    loadCustomer({ id_customer: id_customer, memberData: routeCustomer });
    PosPrinter.init(false)
      .then((res) => { })
      .catch((err) => console.log(err));
  }, []);

  const totals = calculateTotals();

  return (
    <>
      <Title
        navigation={navigation}
        action={() => navigation.replace('tabs')}
        title={'Nouvel approvisionnement'}
        subtitle={customer?.nom ? `Membre : ${customer.nom} ${customer.postnom || ''} ${customer.prenom || ''}` : 'Sélectionnez un membre'}
      />
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: Colors.backgroundColor || '#F5F7FA' }}
        behavior={isWeb ? 'padding' : 'height'}
        keyboardVerticalOffset={isWeb ? 0 : 90}
      >
        <ScrollView
          contentContainerStyle={containerStyle}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode='interactive'
          keyboardShouldPersistTaps='handled'
          refreshControl={
            <RefreshControl
              refreshing={isloading}
              onRefresh={() => loadCustomer({ id_customer: 9 })}
              colors={[Colors.primaryColor]}
            />
          }
        >
          {!isloading && (
            <>
              {/* === MEMBER CARD === */}
              {Object.keys(customer).length > 0 && (
                <View style={[cardStyle, { backgroundColor: Colors.primaryColor, marginTop: isWeb ? 8 : 0 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Entypo name='user' size={28} color={Colors.whiteColor} />
                      <View>
                        <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor, fontSize: 18 }}>Membre associé</Text>
                        <Text style={{ fontFamily: 'mons-e', color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>
                          {customer?.__tbl_ecom_hasmember ? `Carte #${customer.__tbl_ecom_hasmember.id}` : 'Saisie manuelle'}
                        </Text>
                      </View>
                    </View>
                    {memberAssociated && (
                      <View style={{ paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20 }}>
                        <Entypo name='edit' size={14} color={Colors.whiteColor} />
                        <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor, fontSize: 11, marginLeft: 4 }}>Saisie manuelle</Text>
                      </View>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 8 }}>
                    <View style={{ flex: 1, minWidth: 180 }}>
                      <Text style={{ fontFamily: 'mons-e', color: 'rgba(255,255,255,0.7)', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>Nom complet</Text>
                      <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor, fontSize: 17, marginTop: 2 }}>
                        {customer?.nom || ''} {customer?.postnom || ''} {customer?.prenom || ''}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <Text style={{ fontFamily: 'mons-e', color: 'rgba(255,255,255,0.7)', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>Téléphone</Text>
                      <Text style={{ fontFamily: 'mons-b', color: Colors.whiteColor, fontSize: 16, marginTop: 2 }}>{customer?.phone || '---'}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 200 }}>
                      <Text style={{ fontFamily: 'mons-e', color: 'rgba(255,255,255,0.7)', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>Email</Text>
                      <Text style={{ fontFamily: 'mons-e', color: Colors.whiteColor, fontSize: 15, marginTop: 2 }}>{customer?.email || '---'}</Text>
                    </View>
                  </View>
                </View>
              )}

              {Object.keys(customer).length === 0 && (
                <View style={[cardStyle, { alignItems: 'center', padding: 32, backgroundColor: '#FFF8E1', borderColor: '#FFD54F' }]}>
                  <Entypo name='add-user' size={48} color={Colors.warningColor || '#F57F17' } />
                  <Text style={{ fontFamily: 'mons-b', color: Colors.textColor, marginTop: 12, fontSize: 16 }}>Aucun membre sélectionné</Text>
                  <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, marginTop: 4, textAlign: 'center' }}>
                    Revenez à l\'écran précédent et sélectionnez un membre via QR code, code ou nom.
                  </Text>
                </View>
              )}

              {/* === SAISON AGRICOLE (campagne) === */}
              <View style={cardStyle}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                  <Entypo name='leaf' size={22} color={Colors.primaryColor} />
                  <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 18 }}>Saison agricole</Text>
                </View>
                <View style={formRowStyle}>
                  <View style={formFieldStyle(true)}>
                    <Text style={labelStyle}>Campagne <Text style={requiredMark}>*</Text></Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {SAISON_OPTIONS.map((opt) => (
                        <TouchableOpacity
                          key={opt.id}
                          onPress={() => setSaison(opt.id)}
                          style={{
                            flex: 1,
                            paddingVertical: 12,
                            borderRadius: 10,
                            alignItems: 'center',
                            borderWidth: 1,
                            backgroundColor: saison === opt.id ? Colors.primaryColor : Colors.whiteColor,
                            borderColor: saison === opt.id ? Colors.primaryColor : (Colors.borderColor || '#E0E4E8'),
                          }}
                        >
                          <Text style={{ fontFamily: 'mons-b', color: saison === opt.id ? Colors.whiteColor : Colors.textColor }}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12, marginTop: 6 }}>
                      {`Saison ${saison} ${anneeSaison} : couvre indicativement ${SAISON_OPTIONS.find(o => o.id === saison)?.mois || ''}`}
                    </Text>
                  </View>
                </View>
                <View style={formRowStyle}>
                  <View style={formFieldStyle(true)}>
                    <Text style={labelStyle}>Année <Text style={requiredMark}>*</Text></Text>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      {ANNEES_OPTIONS.map((an) => (
                        <TouchableOpacity
                          key={an}
                          onPress={() => setAnneeSaison(String(an))}
                          style={{
                            paddingVertical: 10,
                            paddingHorizontal: 16,
                            borderRadius: 10,
                            borderWidth: 1,
                            backgroundColor: anneeSaison === String(an) ? Colors.primaryColor : Colors.whiteColor,
                            borderColor: anneeSaison === String(an) ? Colors.primaryColor : (Colors.borderColor || '#E0E4E8'),
                          }}
                        >
                          <Text style={{ fontFamily: 'mons-b', color: anneeSaison === String(an) ? Colors.whiteColor : Colors.textColor }}>
                            {an}{an === ANNEE_COURANTE ? ' (en cours)' : ''}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12, marginTop: 6 }}>
                      Rattrapage possible d'une production d'une saison déjà écoulée.
                    </Text>
                  </View>
                </View>
              </View>

              {/* === NEW PRODUCT FORM === */}
              <Formik
                initialValues={{
                  qte: '',
                  produit: '',
                  prix_unitaire: '',
                  currency: 'CDF',
                  date_production: formatDate({ date: new Date() }), // Default to today's date
                }}
                validationSchema={itemSchema}
                onSubmit={handleSubmit}
                validateOnMount={true}
                validateOnChange={true}
                validateOnBlur={true}
              >
                {({ handleChange, handleBlur, handleSubmit: formikHandleSubmit, values, errors, setFieldValue, setErrors, isSubmitting, isValid, resetForm }) => {
                  // Live subtotal
                  const subtotal = calculateSubtotal(values.qte, values.prix_unitaire);
                  const selectedProduct = products.find(p => p.id === Number(values.produit));
                  const currentUnity = selectedProduct?.__tbl_ecom_unitesmesure?.unity || unity;

                  // Manual validation check as fallback for isValid
                  // Check that all required fields have values and no validation errors
                  const requiredFields = ['produit', 'qte', 'prix_unitaire', 'currency', 'date_production'];
                  const hasAllValues = requiredFields.every(field => {
                    const val = values[field];
                    return val !== undefined && val !== null && String(val).trim() !== '';
                  });
                  const hasNoErrors = requiredFields.every(field => !errors[field]);
                  const isFormValid = hasAllValues && hasNoErrors;

                  const handleFormSubmit = () => {
                    // Trigger Formik validation and submit
                    formikHandleSubmit();
                  };

                  return (
                    <View style={cardStyle}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Entypo name='plus' size={24} color={Colors.primaryColor} />
                          <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 18 }}>Nouveau produit</Text>
                        </View>
                        {/* Live Subtotal Badge */}
                        {subtotal > 0 && (
                          <View style={{
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                            backgroundColor: '#E8F5E9',
                            borderRadius: 20,
                            borderWidth: 1,
                            borderColor: '#C8E6C9',
                          }}>
                            <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 15 }}>
                              Sous-total : {subtotal.toLocaleString()} CDF
                            </Text>
                          </View>
                        )}
                      </View>

                      <View style={formRowStyle}>
                        {/* PRODUIT - Full width on mobile, 50% on desktop */}
                        <View style={formFieldStyle(true)}>
                          <Text style={labelStyle}>
                            Produit <Text style={requiredMark}>*</Text>
                          </Text>
                          <CustomDropdown
                            data={products}
                            value={values.produit}
                            onChange={(val) => {
                              const selectedProduct = products.find(p => p.id === val);
                              if (selectedProduct) {
                                const { __tbl_ecom_unitesmesure } = selectedProduct;
                                const { unity: asunity } = __tbl_ecom_unitesmesure;
                                setunity(asunity);
                              }
                              handleChange('produit')(`${val}`);
                            }}
                            placeholder="Sélectionner un produit"
                            itemKey="id"
                            itemLabel="produit"
                            inputHeight={56}
                            inputFontSize={16}
                            labelFontSize={14}
                            required
                            disabled={isloading}
                            searchable={true}
                            dropdownStyle={{
                              maxHeight: 240,
                            }}
                          />
                          {errors.produit && <Text style={errorTextStyle}>{errors.produit}</Text>}
                        </View>

                        {/* QUANTITÉ */}
                        <View style={formFieldStyle(false)}>
                          <Text style={labelStyle}>
                            Quantité <Text style={requiredMark}>*</Text>
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{
                              ...inputStyle,
                              width: isDesktop ? 80 : '30%',
                              minWidth: 70,
                              textAlign: 'center',
                              backgroundColor: '#F5F7FA',
                              borderColor: '#E0E4E8',
                            }}>
                              <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 16 }}>{currentUnity || 'UN'}</Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <TextInput
                                placeholder='1'
                                maxLength={5}
                                keyboardType='numeric'
                                value={values.qte}
                                onChangeText={(t) => handleChange('qte')(`${t}`)}
                                onBlur={handleBlur('qte')}
                                style={{
                                  ...inputStyle,
                                  borderColor: errors.qte ? Colors.dangerColor : (values.qte ? Colors.primaryColor : Colors.borderColor || '#E0E4E8'),
                                }}
                              />
                              {errors.qte && <Text style={errorTextStyle}>{errors.qte}</Text>}
                            </View>
                          </View>
                        </View>

                        {/* PRIX UNITAIRE */}
                        <View style={formFieldStyle(false)}>
                          <Text style={labelStyle}>
                            Prix unitaire / {currentUnity || 'UN'} <Text style={requiredMark}>*</Text>
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{
                              ...inputStyle,
                              width: isDesktop ? 100 : '35%',
                              minWidth: 90,
                              textAlign: 'center',
                              backgroundColor: '#F5F7FA',
                              borderColor: '#E0E4E8',
                            }}>
                              <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 16 }}>CDF</Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <TextInput
                                placeholder='1000'
                                maxLength={10}
                                keyboardType='numeric'
                                value={values.prix_unitaire}
                                onChangeText={(t) => handleChange('prix_unitaire')(`${t}`)}
                                onBlur={handleBlur('prix_unitaire')}
                                style={{
                                  ...inputStyle,
                                  borderColor: errors.prix_unitaire ? Colors.dangerColor : (values.prix_unitaire ? Colors.primaryColor : Colors.borderColor || '#E0E4E8'),
                                }}
                              />
                              {(errors.prix_unitaire || errors.currency) && <Text style={errorTextStyle}>{errors.prix_unitaire || errors.currency}</Text>}
                            </View>
                          </View>
                        </View>

                        {/* DATE DE PRODUCTION */}
                        <View style={formFieldStyle(true)}>
                          <Text style={labelStyle}>
                            Date de production <Text style={requiredMark}>*</Text>
                          </Text>
                          {isWeb ? (
                            <input
                              type='date'
                              value={webDate}
                              onChange={(e) => {
                                const newDate = e.target.value || '';
                                setWebDate(newDate);
                                if (newDate) {
                                  const [year, month, day] = newDate.split('-');
                                  if (year && month && day) {
                                    handleChange('date_production')(`${day}-${month}-${year}`);
                                  } else {
                                    handleChange('date_production')('');
                                  }
                                } else {
                                  handleChange('date_production')('');
                                }
                              }}
                              onBlur={handleBlur('date_production')}
                              style={{
                                ...inputStyle,
                                width: '100%',
                                boxSizing: 'border-box',
                                borderColor: errors.date_production ? Colors.dangerColor : (values.date_production ? Colors.primaryColor : Colors.borderColor || '#E0E4E8'),
                              }}
                            />
                          ) : (
                            <>
                              <DatePicker
                                key={randomString({ length: 12 })}
                                title={null}
                                modal
                                mode='date'
                                open={open}
                                date={date}
                                cancelText='Annuler'
                                confirmText='Confirmer'
                                onConfirm={(date) => {
                                  setOpen(false);
                                  handleChange('date_production')(`${formatDate({ date })}`);
                                }}
                                onCancel={() => setOpen(false)}
                              />
                              <TouchableOpacity
                                onPress={() => setOpen(!open)}
                                style={{
                                  ...inputStyle,
                                  width: '100%',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  borderColor: errors.date_production ? Colors.dangerColor : (values.date_production ? Colors.primaryColor : Colors.borderColor || '#E0E4E8'),
                                }}
                              >
                                <Text style={{ fontFamily: 'mons-e', color: values.date_production ? Colors.textColor : Colors.greyColor, fontSize: 16 }}>
                                  {values.date_production || 'Sélectionner une date'}
                                </Text>
                                <Entypo name='calendar' size={22} color={values.date_production ? Colors.primaryColor : Colors.greyColor} />
                              </TouchableOpacity>
                            </>
                          )}
                          {errors.date_production && <Text style={errorTextStyle}>{errors.date_production}</Text>}
                        </View>
                      </View>

                      {/* ACTION BUTTONS */}
                      <View style={{ flexDirection: 'row', gap: 12, marginTop: 24, flexWrap: 'wrap' }}>
                        <TouchableOpacity
                          onPress={handleFormSubmit}
                          disabled={isloading || isSubmitting || !isValid || !isFormValid}
                          activeOpacity={0.9}
                          style={[
                            primaryButtonStyle,
                            (isloading || isSubmitting || !isValid || !isFormValid) && disabledButtonStyle,
                          ]}
                        >
                          <Entypo name='plus' size={20} color={Colors.whiteColor} />
                          <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b', fontSize: 16 }}>Ajouter à la liste</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => clearForm({ setFieldValue, resetForm })}
                          disabled={isloading}
                          activeOpacity={0.9}
                          style={[
                            secondaryButtonStyle,
                            isloading && disabledButtonStyle,
                          ]}
                        >
                          <Entypo name='ccw' size={20} color={Colors.primaryColor} />
                          <Text style={{ color: Colors.primaryColor, fontFamily: 'mons-b', fontSize: 16 }}>Réinitialiser</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                }}
              </Formik>

              {/* === PRODUCTS LIST === */}
              <View style={cardStyle}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Entypo name='list' size={24} color={Colors.primaryColor} />
                    <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 18 }}>
                      Produits ajoutés ({totals.totalItems})
                    </Text>
                  </View>
                  {totals.totalItems > 0 && (
                    <View style={{
                      paddingHorizontal: 14,
                      paddingVertical: 6,
                      backgroundColor: '#E8F5E9',
                      borderRadius: 20,
                      borderWidth: 1,
                      borderColor: '#C8E6C9',
                    }}>
                      <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 13 }}>
                        {totals.totalQuantity} articles • {totals.totalAmount.toLocaleString()} CDF
                      </Text>
                    </View>
                  )}
                </View>

                {totals.totalItems > 0 ? (
                  <>
                    {/* Items List */}
                    <View style={{ maxHeight: 400 }}>
                      {Object.values(items).map((item, idx) => (
                        <View
                          key={item.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingVertical: 14,
                            paddingHorizontal: 4,
                            borderBottomWidth: idx < Object.values(items).length - 1 ? 1 : 0,
                            borderBottomColor: Colors.borderColor || '#E8EDF2',
                            backgroundColor: idx % 2 === 0 ? 'transparent' : '#FAFAFA',
                            marginHorizontal: -12,
                            paddingHorizontal: 16,
                            borderRadius: 8,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0, marginRight: 12 }}>
                            <Text style={{ fontFamily: 'mons-b', color: Colors.textColor, fontSize: 15 }}>{item.produit_name}</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 }}>
                              <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12 }}>
                                {item.qte} {item.unity}
                              </Text>
                              <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12 }}>
                                {Number(item.prix_unitaire).toLocaleString()} {item.currency}/{item.unity}
                              </Text>
                              <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 12 }}>
                                {item.date_production}
                              </Text>
                              <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 13 }}>
                                {Number(item.subtotal || (item.qte * item.prix_unitaire)).toLocaleString()} CDF
                              </Text>
                            </View>
                          </View>
                          <TouchableOpacity
                            onPress={() => removeItem(item.id)}
                            activeOpacity={0.7}
                            style={{ padding: 8, borderRadius: 8, backgroundColor: '#FFEBEE' }}
                          >
                            <Entypo name='trash' size={20} color={Colors.dangerColor} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>

                    {/* Summary Totals */}
                    <View style={{
                      marginTop: 20,
                      padding: 20,
                      backgroundColor: '#F5F7FA',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#E8EDF2',
                    }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                        <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 14 }}>Nombre de produits différents</Text>
                        <Text style={{ fontFamily: 'mons-b', color: Colors.textColor, fontSize: 16 }}>{totals.totalItems}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                        <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, fontSize: 14 }}>Quantité totale</Text>
                        <Text style={{ fontFamily: 'mons-b', color: Colors.textColor, fontSize: 16 }}>{totals.totalQuantity} unités</Text>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E0E4E8' }}>
                        <Text style={{ fontFamily: 'mons-b', color: Colors.textColor, fontSize: 16 }}>Montant total</Text>
                        <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor, fontSize: 20 }}>{totals.totalAmount.toLocaleString()} CDF</Text>
                      </View>
                    </View>

                    {/* FINAL VALIDATE BUTTON */}
                    <TouchableOpacity
                      onPress={() => {
                        ref.current.confirm({
                          title: 'Confirmer l\'approvisionnement',
                          content: `Valider l'entrée de ${totals.totalItems} produit(s) (${totals.totalQuantity} unités, ${totals.totalAmount.toLocaleString()} CDF) pour ${customer?.nom || ''} ${customer?.postnom || ''} ?`,
                          ok: {
                            text: 'Confirmer',
                            style: { color: Colors.primaryColor, fontFamily: 'mons-b' },
                            callback: handleApprovisionnement,
                          },
                          cancel: {
                            text: 'Annuler',
                            style: { color: Colors.darkColor, fontFamily: 'mons-e' },
                          },
                        });
                      }}
                      disabled={isloading}
                      activeOpacity={0.9}
                      style={[primaryButtonStyle, { marginTop: 20, width: '100%' }]}
                    >
                      {isloading ? <Loader /> : (
                        <>
                          <Entypo name='check' size={20} color={Colors.whiteColor} />
                          <Text style={{ color: Colors.whiteColor, fontFamily: 'mons-b', fontSize: 16 }}>Valider l\'approvisionnement</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={{ padding: 32, alignItems: 'center', backgroundColor: '#FAFAFA', borderRadius: 12, borderWidth: 1, borderColor: '#E8EDF2', borderStyle: 'dashed' }}>
                    <Entypo name='box' size={48} color={Colors.greyColor} />
                    <Text style={{ fontFamily: 'mons-b', color: Colors.textColor, marginTop: 12, fontSize: 16 }}>Aucun produit ajouté</Text>
                    <Text style={{ fontFamily: 'mons-e', color: Colors.greyColor, marginTop: 4, textAlign: 'center', maxWidth: 300 }}>
                      Remplissez le formulaire ci-dessus et appuyez sur <Text style={{ fontFamily: 'mons-b', color: Colors.primaryColor }}>« Ajouter à la liste »</Text> pour commencer.
                    </Text>
                  </View>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <DialogBox ref={ref} isOverlayClickClose={true} />
    </>
  );
};