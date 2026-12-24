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
    expect(validerNouveauDocument('statuts', undefined, { mimetype: 'application/pdf', name: 'Statuts.PDF' })).toBeNull();
    expect(validerNouveauDocument('statuts', undefined, { mimetype: 'image/jpeg', name: 'photo.jpeg' })).toBeNull();
  });
  it('rejette un fichier qui n\'est ni PDF ni image, même avec un type MIME falsifié', () => {
    expect(validerNouveauDocument('statuts', undefined, { mimetype: 'text/html', name: 'a.html' })).toMatch(/PDF ou une image/);
    expect(validerNouveauDocument('statuts', undefined, { mimetype: 'application/pdf', name: 'a.html' })).toMatch(/PDF ou une image/);
    expect(validerNouveauDocument('statuts', undefined, { mimetype: 'application/pdf', name: '' })).toMatch(/PDF ou une image/);
    expect(validerNouveauDocument('statuts', undefined, [{ name: 'a.pdf' }, { name: 'b.pdf' }])).toMatch(/Un seul fichier/);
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
      documents: [{ categorie: 'statuts', fichier: 'a.pdf', statut: 'valide' }, { categorie: 'rccm', fichier: 'b.pdf', statut: 'valide' }],
    });
    expect(r.documents_obligatoires).toHaveLength(4);
    expect(r.documents_obligatoires.filter(d => d.satisfait)).toHaveLength(2);
    expect(r.score_documents).toBe(15); // 2/4 * 30 = 15
  });

  it('ajoute 10 pts bonus dès qu\'un document additionnel existe', () => {
    const r = calculerIndiceFormalisation({
      isformel: true, forme_juridique: 'gie',
      documents: [{ categorie: 'autre', type: 'additionnel', fichier: 'x.pdf', statut: 'valide' }],
    });
    expect(r.score_documents).toBe(10); // 0 obligatoire + 10 bonus
    expect(r.nb_documents_additionnels).toBe(1);
  });

  it('attribue 15 pts import-export dès qu\'un document de ce type existe', () => {
    const r = calculerIndiceFormalisation({
      isformel: false, documents: [{ categorie: 'certificat_origine', type: 'import_export', fichier: 'x.pdf', statut: 'valide' }],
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
        { categorie: 'statuts', fichier: 'a.pdf', statut: 'valide' },
        { categorie: 'arrete_ministeriel', fichier: 'b.pdf', statut: 'valide' },
        { categorie: 'id_nat', fichier: 'c.pdf', statut: 'valide' },
        { categorie: 'autre', type: 'additionnel', fichier: 'd.pdf', statut: 'valide' },
        { categorie: 'certificat_origine', type: 'import_export', fichier: 'e.pdf', statut: 'valide' },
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

describe('formes coopératives OHADA (SNCOOP) et document légal de création', () => {
  const { validerDocumentLegalCreation, validerMembresMinimum, calculerIndiceFormalisation: calc, validerFormalisation: vf } = require('../helper.formalisation');

  it('accepte SCOOPS, SCOOP-CA et faîtière comme formes juridiques', () => {
    for (const f of ['scoops', 'scoop_ca', 'faitiere']) expect(vf(1, f)).toBeNull();
  });

  it('exige au moins un document légal (PDF ou image) d\'un type reconnu', () => {
    expect(validerDocumentLegalCreation('statuts', undefined)).toMatch(/document légal/);
    expect(validerDocumentLegalCreation('facture', { mimetype: 'application/pdf' })).toMatch(/invalide/);
    expect(validerDocumentLegalCreation('statuts', { mimetype: 'text/plain' })).toMatch(/PDF ou une image/);
    expect(validerDocumentLegalCreation('certificat_rscoop', { mimetype: 'application/pdf' })).toBeNull();
    expect(validerDocumentLegalCreation('attestation_reconnaissance', { mimetype: 'image/jpeg' })).toBeNull();
  });

  it('impose 5 membres minimum (SCOOPS) et 15 (SCOOP-CA), sans bloquer si non déclaré', () => {
    expect(validerMembresMinimum(1, 'scoops', '4')).toMatch(/au moins 5/);
    expect(validerMembresMinimum(1, 'scoops', '5')).toBeNull();
    expect(validerMembresMinimum(1, 'scoop_ca', '14')).toMatch(/au moins 15/);
    expect(validerMembresMinimum(1, 'scoop_ca', undefined)).toBeNull();
    expect(validerMembresMinimum(0, 'scoops', '2')).toBeNull();
  });

  it('SCOOPS : liste les pièces RSCOOP et recommande les pièces manquantes', () => {
    const r = calc({ isformel: 1, forme_juridique: 'scoops', documents: [{ categorie: 'statuts', type: 'obligatoire', fichier: 'x', statut: 'valide' }] });
    expect(r.documents_obligatoires.map((d: any) => d.categorie)).toEqual(['statuts', 'pv_ag_constitutive', 'liste_comite_gestion', 'liste_cooperateurs', 'certificat_rscoop']);
    expect(r.score_documents).toBe(6); // 1/5 × 30
    expect(r.recommandations.some((t: string) => /Certificat d'immatriculation/.test(t))).toBe(true);
  });

  it('informelle avec un document légal : 5 pts de statut et recommandation d\'immatriculation', () => {
    const r = calc({ isformel: 0, documents: [{ categorie: 'attestation_reconnaissance', type: 'additionnel', fichier: 'x', statut: 'valide' }] });
    expect(r.score_statut).toBe(5);
    expect(r.recommandations[0]).toMatch(/SNCOOP/);
  });
});
