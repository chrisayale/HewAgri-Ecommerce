import { evaluerConformite, statutPaiementApres, peutProgrammerPaiement, peutDecaisserCooperative, marquerAnomalieResolue, toutesAnomaliesResolues } from '../helper.controlequalite';

describe('evaluerConformite', () => {
  it('conforme si quantité reçue >= attendue et aucune anomalie', () => {
    expect(evaluerConformite({ quantite_attendue: 100, quantite_recue: 100, anomalies: [] })).toBe('conforme');
    expect(evaluerConformite({ quantite_attendue: 100, quantite_recue: 120, anomalies: [] })).toBe('conforme');
  });

  it('non conforme si quantité reçue insuffisante', () => {
    expect(evaluerConformite({ quantite_attendue: 100, quantite_recue: 80, anomalies: [] })).toBe('non_conforme');
  });

  it("non conforme si une anomalie est signalée, même avec la quantité correcte", () => {
    expect(evaluerConformite({ quantite_attendue: 100, quantite_recue: 100, anomalies: [{ description: 'Sacs humides', resolu: false }] })).toBe('non_conforme');
  });

  it('en_attente si la quantité reçue est absente', () => {
    expect(evaluerConformite({ quantite_attendue: 100, quantite_recue: undefined, anomalies: [] })).toBe('en_attente');
  });
});

describe('statutPaiementApres', () => {
  it('autorise immédiatement si conforme', () => {
    expect(statutPaiementApres({ statut_conformite: 'conforme' })).toBe('autorise');
  });

  it('bloque si non conforme sans pénalité actée', () => {
    expect(statutPaiementApres({ statut_conformite: 'non_conforme', anomalies: [{ description: 'x', resolu: true }] })).toBe('bloque');
  });

  it('bloque si non conforme avec pénalité mais anomalies non résolues', () => {
    expect(statutPaiementApres({ statut_conformite: 'non_conforme', penalite_montant: 5000, anomalies: [{ description: 'x', resolu: false }] })).toBe('bloque');
  });

  it('autorise si non conforme, pénalité actée ET toutes les anomalies résolues', () => {
    expect(statutPaiementApres({ statut_conformite: 'non_conforme', penalite_montant: 5000, anomalies: [{ description: 'x', resolu: true }] })).toBe('autorise');
  });
});

describe('peutProgrammerPaiement', () => {
  it('refuse si le paiement n\'est pas autorisé', () => {
    const d = peutProgrammerPaiement({ statut_paiement: 'bloque', date_paiement_prevue: new Date() });
    expect(d.autorise).toBe(false);
  });

  it('refuse sans date de paiement', () => {
    const d = peutProgrammerPaiement({ statut_paiement: 'autorise' });
    expect(d.autorise).toBe(false);
  });

  it('autorise quand le paiement est autorisé et une date est fournie', () => {
    const d = peutProgrammerPaiement({ statut_paiement: 'autorise', date_paiement_prevue: new Date() });
    expect(d.autorise).toBe(true);
  });
});

describe('peutDecaisserCooperative', () => {
  it('refuse si au moins un contrôle bloquant existe', () => {
    expect(peutDecaisserCooperative({ nombreControlesBloquants: 2 }).autorise).toBe(false);
  });

  it('autorise sans contrôle bloquant', () => {
    expect(peutDecaisserCooperative({ nombreControlesBloquants: 0 }).autorise).toBe(true);
  });
});

describe('marquerAnomalieResolue / toutesAnomaliesResolues', () => {
  it('marque uniquement l\'anomalie visée comme résolue', () => {
    const anomalies = [{ description: 'A', resolu: false }, { description: 'B', resolu: false }];
    const maj = marquerAnomalieResolue(anomalies, 0);
    expect(maj[0].resolu).toBe(true);
    expect(maj[1].resolu).toBe(false);
    expect(toutesAnomaliesResolues(maj)).toBe(false);
    expect(toutesAnomaliesResolues(marquerAnomalieResolue(maj, 1))).toBe(true);
  });
});
