import { validerJustification, detecterDoublon, detecterIncoherenceStatut, serialiserSnapshot } from '../helper.auditlog';

describe('validerJustification', () => {
  it('rejette une justification absente', () => {
    expect(validerJustification({}).autorise).toBe(false);
  });

  it('rejette une justification trop courte (< 5 caractères)', () => {
    expect(validerJustification({ justification: 'abc' }).autorise).toBe(false);
  });

  it('autorise une justification suffisante', () => {
    expect(validerJustification({ justification: 'Quantité manquante constatée' }).autorise).toBe(true);
  });
});

describe('detecterDoublon', () => {
  it('rejette si déjà existant', () => {
    expect(detecterDoublon({ dejaExistant: true }).autorise).toBe(false);
  });

  it('autorise si pas de doublon', () => {
    expect(detecterDoublon({ dejaExistant: false }).autorise).toBe(true);
  });
});

describe('detecterIncoherenceStatut', () => {
  it('rejette une transition hors de la liste autorisée', () => {
    const d = detecterIncoherenceStatut({ statutActuel: 'ouverture_confirmee', statutsDepartAutorises: ['en_attente'] });
    expect(d.autorise).toBe(false);
  });

  it('autorise une transition valide', () => {
    const d = detecterIncoherenceStatut({ statutActuel: 'en_attente', statutsDepartAutorises: ['en_attente'] });
    expect(d.autorise).toBe(true);
  });
});

describe('serialiserSnapshot', () => {
  it('retourne null pour null/undefined', () => {
    expect(serialiserSnapshot(null)).toBeNull();
    expect(serialiserSnapshot(undefined)).toBeNull();
  });

  it('sérialise un objet en JSON', () => {
    expect(serialiserSnapshot({ a: 1 })).toBe('{"a":1}');
  });
});
