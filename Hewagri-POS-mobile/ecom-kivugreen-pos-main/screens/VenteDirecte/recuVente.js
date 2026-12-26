import { Linking, Platform } from 'react-native';
import PosPrinter from 'react-native-pos-printer';
import { montant, nombre } from '../Credits/creditUI';

/** Reçu d'une vente directe : impression 80 mm (navigateur ou imprimante du POS) et envoi WhatsApp. */

export const LIBELLE_MODE = { cash: 'Espèces', mobile_money: 'Mobile Money' };
export const dateHeure = (d) => new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const echapper = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const paiement = (v) => (v.mode === 'cash'
  ? [['Paiement', 'Espèces'], ['Reçu', montant(v.montant_recu, v.currency)], ['Monnaie rendue', montant(v.monnaie_rendue, v.currency)]]
  : [['Paiement', `Mobile Money ${v.operateur || ''}`.trim()], ['Transaction', v.numero_transaction]]);

const html = (v, cooperative) => {
  const rangee = ([a, b]) => `<div class="l"><span>${echapper(a)}</span><b>${echapper(b)}</b></div>`;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Reçu ${echapper(v.reference)}</title><style>
@page{size:80mm auto;margin:4mm}body{font:12px/1.45 'Courier New',monospace;max-width:300px;margin:0 auto;padding:10px;color:#000}
h1{font-size:15px;text-align:center;margin:0 0 2px}.c{text-align:center}.l{display:flex;justify-content:space-between;gap:10px;margin:3px 0}.l b{text-align:right}
hr{border:0;border-top:1px dashed #000;margin:8px 0}.t{font-size:15px;font-weight:bold}.a{border:2px solid #000;text-align:center;font-weight:bold;padding:4px;margin:6px 0}
button{width:100%;padding:12px;margin-top:16px;background:#048343;color:#fff;border:0;border-radius:6px;font-weight:bold}@media print{button{display:none}}</style></head><body>
<h1>${echapper(cooperative)}</h1><div class="c">Reçu de vente</div>${v.statut === 'annulee' ? '<div class="a">VENTE ANNULÉE</div>' : ''}<hr>
${rangee(['N°', v.reference])}${rangee(['Date', dateHeure(v.createdAt)])}${v.client_nom ? rangee(['Client', v.client_nom]) : ''}<hr>
${v.lignes.map((l) => `<div>${echapper(l.produit)}</div>${rangee([`${nombre(l.qte)} ${l.unite || ''} x ${montant(l.prix_unitaire, v.currency)}`, montant(l.total, v.currency)])}`).join('')}<hr>
<div class="l t"><span>TOTAL</span><span>${echapper(montant(v.total, v.currency))}</span></div>${paiement(v).map(rangee).join('')}<hr>
<div class="c">Merci de votre achat</div><button onclick="window.print()">Imprimer</button>
<script>window.addEventListener('load',function(){setTimeout(function(){window.print()},300)})</script></body></html>`;
};

/** Renvoie un message d'erreur lisible, ou null si l'impression est partie. */
export const imprimerRecu = async (v, cooperative) => {
  if (Platform.OS === 'web') {
    const w = window.open('', '_blank', 'width=400,height=640');
    if (!w) return 'Le navigateur a bloqué la fenêtre du reçu. Autorisez les fenêtres pour ce site, puis réessayez.';
    w.document.write(html(v, cooperative));
    w.document.close();
    return null;
  }
  try {
    await PosPrinter.connectDevice('IposPrinter-00:AA:11:BB:22:CC');
    await PosPrinter.printTestReceipt(JSON.stringify({
      'out-singgle-product': true, document: 'Reçu de vente', reference: v.reference, cooperative, client: v.client_nom || '',
      montant: v.total, currency: v.currency, mode: LIBELLE_MODE[v.mode], date: dateHeure(v.createdAt),
      items: v.lignes.map((l) => ({ produit: l.produit, qte: l.qte, unity: l.unite, prix_unitaire: l.prix_unitaire, total: l.total })),
    }));
    return null;
  } catch { return 'Imprimante introuvable. La vente est bien enregistrée : vous pourrez réimprimer depuis le journal.'; }
};

export const envoyerWhatsApp = (v, cooperative) => {
  const n = String(v.client_phone || '').replace(/\D/g, '').replace(/^00/, '');
  const numero = n.startsWith('243') ? n : n ? `243${n.replace(/^0/, '')}` : '';
  const texte = [`*${cooperative}*`, `Reçu ${v.reference}, ${dateHeure(v.createdAt)}`, '',
    ...v.lignes.map((l) => `• ${l.produit} : ${nombre(l.qte)} ${l.unite || ''} x ${montant(l.prix_unitaire, v.currency)} = ${montant(l.total, v.currency)}`), '',
    `*Total payé : ${montant(v.total, v.currency)}* (${LIBELLE_MODE[v.mode]})`, 'Merci de votre achat.'].join('\n');
  return Linking.openURL(`https://wa.me/${numero}?text=${encodeURIComponent(texte)}`);
};
