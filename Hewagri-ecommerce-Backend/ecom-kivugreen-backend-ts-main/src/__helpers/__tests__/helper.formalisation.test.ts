import { calculerIndiceFormalisation, validerFormalisation, validerNouveauDocument } from '../helper.formalisation';

describe('validerFormalisation', () => {
  it('accepte une coopérative informelle sans forme juridique', () => {
    expect(validerFormalisation(false, undefined)).toBeNull();
    expect(validerFormalisation(0, undefined)).toBeNull();
  });

  it('exige une forme juridique valide si formelle', () => {
    expect(validerFormalisation(true, undefined)).not.toBeNull();
    expect(validerFormalisation(1, 'autre_truc')).not.toBeNull();
    expect(validerFormalisation('1', 'societe')).toBeNull();
    expect(validerFormalisation(true, 'gie')).toBeNull();
    expect(validerFormalisation(true, 'asbl_ong')).toBeNull();
  });
});

describe('validerNouveauDocument', () => {
  it('rejette une categorie manquante', () => {
    expect(validerNouveauDocument('', 'obligatoire', 'x.pdf')).not.toBeNull();
  });
  it('rejette un type invalide', () => {
    expect(validerNouveauDocument('statuts', 'inconnu', 'x.pdf')).not.toBeNull();
  });
  it('rejette un fichier manquant', () => {
    expect(validerNouveauDocument('statuts', 'obligatoire', undefined)).not.toBeNull();
  });
  it('accepte un document valide, type optionnel', () => {
    expect(validerNouveauDocument('statuts', undefined, 'x.pdf')).toBeNull();
    expect(validerNouveauDocument('statuts', 'additionnel', 'x.pdf')).toBeNull();
  });
});

describe('calculerIndiceFormalisation', () => {
  it('score 0 pour une coopérative informelle sans aucune pièce', () => {
    const r = calculerIndiceFormalisation({ isformel: false, forme_juridique: null, documents: [] });
    expect(r.score_total).toBe(0);
    expect(r.palier).toBe('Informel');
  });

  it('30 pts pour le statut formel + forme juridique, sans documents', () => {
    const r = calculerIndiceFormalisation({ isformel: true, forme_juridique: 'societe', documents: [] });
    expect(r.score_statut).toBe(30);
    expect(r.score_documents).toBe(0);
    expect(r.score_total).toBe(30);
  });

  it('15 pts de statut seulement si formel sans forme juridique encore choisie', () => {
    const r = calculerIndiceFormalisation({ isformel: true, forme_juridique: null, documents: [] });
    expect(r.score_statut).toBe(15);
  });

  it('calcule la complétude des documents obligatoires (société: 4 catégories)', () => {
    const r = calculerIndiceFormalisation({
      isformel: true, forme_juridique: 'societe',
      documents: [{ categorie: 'statuts', fichier: 'a.pdf' }, { categorie: 'rccm', fichier: 'b.pdf' }],
    });
    expect(r.documents_obligatoires).toHaveLength(4);
    expect(r.documents_obligatoires.filter(d => d.satisfait)).toHaveLength(2);
    expect(r.score_documents).toBe(15); // 2/4 * 30 = 15
  });

  it('ajoute 10 pts bonus dès qu\'un document additionnel existe', () => {
    const r = calculerIndiceFormalisation({
      isformel: true, forme_juridique: 'gie',
      documents: [{ categorie: 'autre', type: 'additionnel', fichier: 'x.pdf' }],
    });
    expect(r.score_documents).toBe(10); // 0 obligatoire + 10 bonus
    expect(r.nb_documents_additionnels).toBe(1);
  });

  it('attribue 15 pts import-export dès qu\'un document de ce type existe', () => {
    const r = calculerIndiceFormalisation({
      isformel: false, documents: [{ categorie: 'certificat_origine', type: 'import_export', fichier: 'x.pdf' }],
    });
    expect(r.score_import_export).toBe(15);
    expect(r.nb_documents_import_export).toBe(1);
  });

  it('attribue 15 pts RIB si un compte bancaire est déclaré', () => {
    const r = calculerIndiceFormalisation({ isformel: false, comptes_bancaires: [{ banque: 'Equity', numero_compte: '123' }] });
    expect(r.score_rib).toBe(15);
  });

  it('attribue aussi 15 pts RIB si compte_mobile_money_business est vrai, sans compte bancaire', () => {
    const r = calculerIndiceFormalisation({ isformel: false, comptes_bancaires: [], compte_mobile_money_business: true });
    expect(r.score_rib).toBe(15);
  });

  it('score 0 RIB sans compte bancaire ni mobile money business', () => {
    const r = calculerIndiceFormalisation({ isformel: false, comptes_bancaires: [], compte_mobile_money_business: false });
    expect(r.score_rib).toBe(0);
  });

  it('calcule un score total = 100 et palier "Formalisé" quand tout est complet', () => {
    const r = calculerIndiceFormalisation({
      isformel: true,
      forme_juridique: 'asbl_ong',
      documents: [
        { categorie: 'statuts', fichier: 'a.pdf' },
        { categorie: 'arrete_ministeriel', fichier: 'b.pdf' },
        { categorie: 'id_nat', fichier: 'c.pdf' },
        { categorie: 'autre', type: 'additionnel', fichier: 'd.pdf' },
        { categorie: 'certificat_origine', type: 'import_export', fichier: 'e.pdf' },
      ],
      comptes_bancaires: [{ banque: 'Equity' }],
    });
    expect(r.score_total).toBe(100);
    expect(r.palier).toBe('Formalisé');
  });

  it('gère proprement isformel=1 (entier, multipart) comme vrai', () => {
    expect(calculerIndiceFormalisation({ isformel: 1, forme_juridique: 'societe' }).score_statut).toBe(30);
  });
});
