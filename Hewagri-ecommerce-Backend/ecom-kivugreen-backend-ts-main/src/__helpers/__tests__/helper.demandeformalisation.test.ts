/**
 * Vérification des documents (helper.formalisation.ts) et demandes de
 * formalisation au Guichet unique (helper.demandeformalisation.ts).
 */
import { calculerIndiceFormalisation, appliquerVerification, normaliserDocuments, idDocument, compterDocuments } from '../helper.formalisation';
import { validerNouvelleDemande, verifierAction, statutApres, referenceDemande, avancementDemande } from '../helper.demandeformalisation';

describe('vérification des documents', () => {
  const docs = [
    { categorie: 'statuts', fichier: '__assets/as_docs/a.pdf' },
    { id: 'u-2', categorie: 'rccm', fichier: '__assets/as_docs/b.pdf', statut: 'valide' },
    { id: 'u-3', categorie: 'id_nat', fichier: '__assets/as_docs/c.pdf', statut: 'rejete', motif_rejet: 'Illisible' },
  ];

  it('une pièce sans statut est en attente ; seules les pièces validées comptent', () => {
    expect(normaliserDocuments(docs).map((d) => d.statut)).toEqual(['en_attente', 'valide', 'rejete']);
    expect(compterDocuments(docs)).toEqual({ en_attente: 1, valide: 1, rejete: 1 });
    const r = calculerIndiceFormalisation({ isformel: true, forme_juridique: 'societe', documents: docs as any });
    expect(r.documents_obligatoires.filter((d) => d.satisfait).map((d) => d.categorie)).toEqual(['rccm']);
  });

  it("identifiant stable pour une pièce ancienne (dérivé du fichier)", () => {
    expect(idDocument(docs[0])).toBe(idDocument({ ...docs[0] }));
    expect(idDocument(docs[0])).not.toBe(idDocument({ fichier: '__assets/as_docs/z.pdf' }));
    expect(idDocument(docs[1])).toBe('u-2');
  });

  it('valide, rejette avec motif obligatoire, refuse une pièce inconnue', () => {
    const id = idDocument(docs[0]);
    const ok = appliquerVerification(docs, id, { decision: 'valide', par: 1, date: '2026-12-23T10:00:00.000Z' });
    expect(ok.document).toMatchObject({ id, statut: 'valide', verifie_par: 1, motif_rejet: null });
    expect(ok.documents).toHaveLength(3);
    expect(appliquerVerification(docs, 'u-2', { decision: 'rejete', motif: '' }).code).toBe(406);
    expect(appliquerVerification(docs, 'u-2', { decision: 'rejete', motif: 'Document expiré' }).document).toMatchObject({ statut: 'rejete', motif_rejet: 'Document expiré' });
    expect(appliquerVerification(docs, 'absent', { decision: 'valide' }).code).toBe(404);
    expect(appliquerVerification(docs, 'u-2', { decision: 'peut-etre' }).code).toBe(406);
  });
});

describe('demandes de formalisation', () => {
  it('valide la sélection de documents', () => {
    expect(validerNouvelleDemande({}).erreur).toMatch(/au moins un document/);
    expect(validerNouvelleDemande({ documents_demandes: ['statuts'] }).erreur).toMatch(/non délivré/);
    expect(validerNouvelleDemande({ documents_demandes: ['rccm'], forme_juridique_visee: 'xyz' }).erreur).toMatch(/Forme juridique/);
    expect(validerNouvelleDemande({ documents_demandes: '["rccm","id_nat","rccm"]', forme_juridique_visee: 'scoops', message: ' Urgent ' }).valeurs)
      .toEqual({ documents_demandes: ['rccm', 'id_nat'], forme_juridique_visee: 'scoops', message: 'Urgent' });
  });

  it('respecte le cycle de vie', () => {
    expect(verifierAction('prendre_en_charge', 'soumise')).toBeNull();
    expect(statutApres('prendre_en_charge', 'soumise')).toBe('en_cours');
    expect(verifierAction('terminer', 'soumise')).toMatch(/impossible/);
    expect(verifierAction('demander_complement', 'en_cours', '')).toMatch(/compléter/);
    expect(verifierAction('rejeter', 'en_cours', 'ok')).toMatch(/motif/);
    expect(verifierAction('annuler', 'en_cours')).toMatch(/impossible/);
    expect(verifierAction('annuler', 'soumise')).toBeNull();
    expect(statutApres('repondre', 'complement_demande')).toBe('en_cours');
    expect(verifierAction('delivrer', 'completee')).toMatch(/impossible/);
  });

  it('référence et avancement', () => {
    expect(referenceDemande(12, new Date('2026-12-23'))).toBe('GU-2026-000012');
    const av = avancementDemande({ reference: 'GU-2026-000012', documents_demandes: ['rccm', 'id_nat'] }, [
      { id: 'x', categorie: 'rccm', fichier: 'f.pdf', source: 'guichet', demande_reference: 'GU-2026-000012', numero: 'CD/GOM/RCCM/26-A-1' },
      { id: 'y', categorie: 'id_nat', fichier: 'g.pdf', source: 'cooperative' },
    ]);
    expect(av).toMatchObject({ delivres: 1, total: 2, pourcentage: 50 });
    expect(av.pieces[0].document?.numero).toBe('CD/GOM/RCCM/26-A-1');
    expect(av.pieces[1].delivre).toBe(false);
  });
});
