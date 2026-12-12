// Timeout court pour tout ce fichier (lu au chargement du module), pour que
// le test de timeout n'attende pas la vraie valeur par défaut (60s).
process.env.KIVUGREEN_RAPPORT_TIMEOUT_MS = '50';
process.env.KIVUGREEN_RAPPORT_PATH = 'C:/fake/kivugreen_rapport_credit';

import { EventEmitter } from 'events';

jest.mock('child_process', () => ({ spawn: jest.fn() }));
jest.mock('fs', () => {
  const actual = jest.requireActual('fs');
  // mkdtempSync/writeFileSync/rmSync restent réels (répertoire temp OS,
  // sans effet de bord notable) ; readFileSync est entièrement mocké car
  // le sous-processus Python simulé n'écrit jamais vraiment resume.json.
  return { ...actual, readFileSync: jest.fn() };
});

import { spawn } from 'child_process';
import * as fs from 'fs';
import { genererDossier, GenerationDossierError } from '../helper.kivugreenRapport';

function fakeChild({ code, stderr = '', neverCloses = false }: { code?: number; stderr?: string; neverCloses?: boolean }) {
  const child: any = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = jest.fn();
  if (!neverCloses) {
    setImmediate(() => {
      if (stderr) child.stderr.emit('data', Buffer.from(stderr, 'utf8'));
      child.emit('close', code);
    });
  }
  return child;
}

const RESUME_OK = JSON.stringify({
  reference: 'DC-MBR-2026-0001', score: 71, classe: 'B', empreinte: 'AAAA-BBBB',
  recommandation: { niveau: 'favorable_suivi', texte: '...' },
});

describe('genererDossier', () => {
  const PATH_ORIGINAL = process.env.KIVUGREEN_RAPPORT_PATH;

  beforeEach(() => {
    (spawn as jest.Mock).mockReset();
    (fs.readFileSync as jest.Mock).mockReset();
    process.env.KIVUGREEN_RAPPORT_PATH = PATH_ORIGINAL;
  });

  it("refuse (code 'config') quand KIVUGREEN_RAPPORT_PATH n'est pas configuré", async () => {
    delete process.env.KIVUGREEN_RAPPORT_PATH;
    await expect(genererDossier({ donnees: {}, format: 'json' })).rejects.toMatchObject({ code: 'config' });
  });

  it('format json : un seul appel au script, renvoie les métadonnées + le contenu', async () => {
    (spawn as jest.Mock).mockReturnValue(fakeChild({ code: 0 }));
    (fs.readFileSync as jest.Mock).mockReturnValue(RESUME_OK);

    const r = await genererDossier({ donnees: { reference: 'X' }, format: 'json' });

    expect(spawn).toHaveBeenCalledTimes(1);
    expect(r.format).toBe('json');
    expect(r.encodage).toBe('utf8');
    expect(r.score).toBe(71);
    expect(r.empreinte).toBe('AAAA-BBBB');
  });

  it('format html : deux appels (json pour les métadonnées, puis html pour l\'artefact)', async () => {
    // mockImplementation (pas mockReturnValue) : chaque appel à spawn() doit
    // créer un NOUVEL émetteur, sinon le second appel réutilise un
    // EventEmitter dont le seul événement 'close' a déjà été consommé par
    // le premier appel.
    (spawn as jest.Mock).mockImplementation(() => fakeChild({ code: 0 }));
    (fs.readFileSync as jest.Mock)
      .mockReturnValueOnce(RESUME_OK)
      .mockReturnValueOnce('<html>dossier</html>');

    const r = await genererDossier({ donnees: { reference: 'X' }, format: 'html' });

    expect(spawn).toHaveBeenCalledTimes(2);
    expect(r.format).toBe('html');
    expect(r.encodage).toBe('utf8');
    expect(r.contenu).toBe('<html>dossier</html>');
  });

  it('format pdf : encode le contenu en base64 (binaire)', async () => {
    (spawn as jest.Mock).mockImplementation(() => fakeChild({ code: 0 }));
    (fs.readFileSync as jest.Mock)
      .mockReturnValueOnce(RESUME_OK)
      .mockReturnValueOnce(Buffer.from('%PDF-1.4...'));

    const r = await genererDossier({ donnees: { reference: 'X' }, format: 'pdf' });

    expect(r.encodage).toBe('base64');
    expect(r.contenu).toBe(Buffer.from('%PDF-1.4...').toString('base64'));
  });

  it("propage DonneesInvalides (exit code 2) avec le code 'donnees_invalides'", async () => {
    (spawn as jest.Mock).mockReturnValue(fakeChild({ code: 2, stderr: "Dossier invalide : Champ obligatoire manquant : 'demande'." }));

    await expect(genererDossier({ donnees: {}, format: 'json' })).rejects.toMatchObject({
      code: 'donnees_invalides',
      message: expect.stringContaining('Champ obligatoire manquant'),
    });
  });

  it("détecte l'absence de Playwright/Chromium (code 'pdf_indisponible')", async () => {
    // code 1, pas 2 : une RuntimeError Playwright/Node non attrapée dans
    // generer_dossier.py sort avec le code d'erreur Python générique (1),
    // le code 2 étant réservé à DonneesInvalides/JSONDecodeError.
    (spawn as jest.Mock)
      .mockReturnValueOnce(fakeChild({ code: 0 })) // appel json (métadonnées), ok
      .mockReturnValueOnce(fakeChild({ code: 1, stderr: "Le paquet Node 'playwright' est introuvable" })); // appel pdf
    (fs.readFileSync as jest.Mock).mockReturnValueOnce(RESUME_OK);

    await expect(genererDossier({ donnees: {}, format: 'pdf' })).rejects.toMatchObject({ code: 'pdf_indisponible' });
  });

  it("code 'erreur' générique sur un échec non identifié", async () => {
    (spawn as jest.Mock).mockReturnValue(fakeChild({ code: 1, stderr: 'Une erreur Python inattendue' }));

    await expect(genererDossier({ donnees: {}, format: 'json' })).rejects.toMatchObject({ code: 'erreur' });
  });

  it("code 'timeout' quand le sous-processus ne se termine jamais", async () => {
    (spawn as jest.Mock).mockReturnValue(fakeChild({ neverCloses: true }));

    await expect(genererDossier({ donnees: {}, format: 'json' })).rejects.toMatchObject({ code: 'timeout' });
  });
});
