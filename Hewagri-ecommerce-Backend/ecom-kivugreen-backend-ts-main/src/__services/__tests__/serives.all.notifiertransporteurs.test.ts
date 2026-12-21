/**
 * Services.notifierTransporteursCommande : au paiement confirmé, chaque
 * transporteur choisi au panier reçoit un message (trajet, prix convenu,
 * délai, lieu de remise) - une seule fois, même si le webhook FlexPay et la
 * vérification périodique confirment tous deux le paiement.
 */
jest.mock('../../__databases/connecte', () => ({ connect: { define: jest.fn(() => class {}), transaction: jest.fn() } }));
jest.mock('../../__models/model.livraisons', () => ({ Livraisons: { findOne: jest.fn() } }));
jest.mock('../../__models/model.zoneslivraison', () => ({ ZonesLivraison: { findOne: jest.fn() } }));
jest.mock('../../__models/model.preparationscommande', () => ({ PreparationsCommande: { update: jest.fn().mockResolvedValue([1]) } }));

import { Services } from '../serives.all';
import { Livraisons } from '../../__models/model.livraisons';
import { ZonesLivraison } from '../../__models/model.zoneslivraison';
import { PreparationsCommande } from '../../__models/model.preparationscommande';

const trajet = (extra: any = {}) => ({
  origine: 'Beni', destination: 'Goma', mode: 'transporteur', cooperatives: ['COOP Beni'], id_transporteur: 21, transporteur: 'Kivu Trans',
  telephone_transporteur: '0810000009', ids_cooperatives: [4], montant_cdf: 8000, calcul: '100 kg × 80 CDF/kg', delai_libelle: '2 jours', poids_kg: 100, ...extra,
});

// Livraison en mémoire : save() conserve detail_frais, comme la base.
function livraison(trajets: any[]) {
  const l: any = { id_zone: 1, zone_ville: 'Goma', detail_frais: { lignes: [], trajets }, changed: jest.fn(), save: jest.fn(async () => l) };
  return l;
}

let envoi: jest.SpyInstance;
beforeEach(() => {
  envoi = jest.spyOn(Services, 'onSendSMS').mockResolvedValue({ code: 200, message: 'ok' });
  (ZonesLivraison.findOne as jest.Mock).mockResolvedValue({ toJSON: () => ({ ville: 'Goma', est_entrepot: true, nom_entrepot: 'Entrepôt Goma', adresse_entrepot: 'Av. du Lac', telephone: '0825391607' }) });
});
afterEach(() => envoi.mockRestore());

describe('Services.notifierTransporteursCommande', () => {
  it('prévient le transporteur choisi, une seule fois même si le paiement est confirmé deux fois', async () => {
    const l = livraison([trajet(), trajet({ origine: 'Bukavu', mode: 'kivugreen', telephone_transporteur: null })]);
    (Livraisons.findOne as jest.Mock).mockResolvedValue(l);

    expect(await Services.notifierTransporteursCommande({ transaction: 'TRX-1' })).toBe(1);
    expect(await Services.notifierTransporteursCommande({ transaction: 'TRX-1' })).toBe(0);

    expect(envoi).toHaveBeenCalledTimes(1);
    const { to, content, nature, contexte, reference } = envoi.mock.calls[0][0];
    expect(to).toMatch(/810000009$/);
    expect({ nature, contexte, reference }).toEqual({ nature: 'notification', contexte: 'transporteur_commande', reference: 'TRX-1' });
    expect(content).toContain('Beni → Goma, 100 kg');
    expect(content).toContain('Prix convenu : 8 000 CDF');
    expect(content).toContain('Déchargement : Entrepôt Goma, Av. du Lac (tél. 0825391607)');
    expect(l.detail_frais.trajets[0].transporteur_prevenu_le).toEqual(expect.any(String));
    expect(l.detail_frais.trajets[1].transporteur_prevenu_le).toBeUndefined();
    // Pré-attribution : la commande apparaît dans l'espace du transporteur, sans écraser un choix existant.
    expect(PreparationsCommande.update).toHaveBeenCalledWith({ id_transporteur: 21 }, { where: { transaction: 'TRX-1', id_cooperative: [4], id_transporteur: null } });
  });

  it("retire la marque si l'envoi échoue, pour réessayer à la prochaine confirmation", async () => {
    const l = livraison([trajet()]);
    (Livraisons.findOne as jest.Mock).mockResolvedValue(l);
    envoi.mockRejectedValueOnce({ code: 503, message: 'indisponible' });

    expect(await Services.notifierTransporteursCommande({ transaction: 'TRX-2' })).toBe(0);
    expect(l.detail_frais.trajets[0].transporteur_prevenu_le).toBeNull();
    expect(await Services.notifierTransporteursCommande({ transaction: 'TRX-2' })).toBe(1);
  });

  it('sans livraison ou sans transporteur : rien, et jamais d’exception', async () => {
    (Livraisons.findOne as jest.Mock).mockResolvedValueOnce(null);
    expect(await Services.notifierTransporteursCommande({ transaction: 'X' })).toBe(0);
    (Livraisons.findOne as jest.Mock).mockRejectedValueOnce(new Error('base indisponible'));
    expect(await Services.notifierTransporteursCommande({ transaction: 'X' })).toBe(0);
    expect(envoi).not.toHaveBeenCalled();
  });
});
