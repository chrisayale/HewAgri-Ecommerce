/**
 * Appelle le générateur Python kivugreen_rapport_credit (générer_dossier.py)
 * en sous-processus, pour produire le JSON/HTML/PDF final à partir d'un
 * dossier déjà complété (brouillon + champs saisis - voir
 * helper.dossierscredit.ts `appliquerCompletion`/`verifierCompletudeGeneration`).
 *
 * Sous-processus plutôt que micro-service HTTP dédié : kivugreen_rapport_credit
 * n'est pas encore déployé comme service autonome (voir le rapport de
 * préparation bancaire) - ce wrapper reste la bascule la plus simple.
 */
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export type FormatDossier = 'pdf' | 'html' | 'json';

export type CodeErreurGeneration = 'config' | 'donnees_invalides' | 'pdf_indisponible' | 'timeout' | 'erreur';

export class GenerationDossierError extends Error {
    constructor(message: string, public readonly code: CodeErreurGeneration) {
        super(message);
    }
}

export interface ResultatGeneration {
    reference: string;
    score: number;
    classe: string;
    empreinte: string;
    recommandation: any;
    format: FormatDossier;
    // 'utf8' pour json/html, 'base64' pour pdf (binaire).
    encodage: 'utf8' | 'base64';
    contenu: string;
}

const PYTHON_BIN = process.env.KIVUGREEN_RAPPORT_PYTHON || 'python';
const TIMEOUT_MS = parseInt(process.env.KIVUGREEN_RAPPORT_TIMEOUT_MS || '') || 60000;

function executerScript(args: string[], cwd: string): Promise<{ code: number; stdout: string; stderr: string; timedOut: boolean }> {
    return new Promise((resolve) => {
        let stdout = '';
        let stderr = '';
        let resolu = false;

        const child = spawn(PYTHON_BIN, args, {
            cwd,
            // PYTHONIOENCODING en plus du correctif déjà présent dans
            // generer_dossier.py (sys.stdout.reconfigure) : défense en
            // profondeur si ce script est un jour appelé sans ce correctif.
            env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        });

        const minuteur = setTimeout(() => {
            // Résout immédiatement plutôt que d'attendre un éventuel 'close'
            // après le kill() : si le process tué ne se termine pas
            // proprement (ou pas assez vite), la promesse ne doit jamais
            // rester bloquée indéfiniment.
            if (resolu) return;
            resolu = true;
            child.kill();
            resolve({ code: -1, stdout, stderr, timedOut: true });
        }, TIMEOUT_MS);

        child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
        child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
        child.on('error', (err) => {
            if (resolu) return;
            resolu = true;
            clearTimeout(minuteur);
            resolve({ code: -1, stdout, stderr: `${stderr}\n${err.message}`, timedOut: false });
        });
        child.on('close', (code) => {
            if (resolu) return;
            resolu = true;
            clearTimeout(minuteur);
            resolve({ code: code ?? -1, stdout, stderr, timedOut: false });
        });
    });
}

/**
 * `donnees` doit déjà avoir passé `verifierCompletudeGeneration()` (aucune
 * erreur) - ce module ne revalide pas, il délègue à generer_dossier.py qui
 * refusera quand même via DonneesInvalides en dernier recours.
 */
export async function genererDossier({ donnees, format }: { donnees: Record<string, any>; format: FormatDossier }): Promise<ResultatGeneration> {
    const racine = process.env.KIVUGREEN_RAPPORT_PATH;
    if (!racine) {
        throw new GenerationDossierError("KIVUGREEN_RAPPORT_PATH n'est pas configuré sur ce serveur.", 'config');
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kivugreen-dossier-'));
    try {
        const donneesPath = path.join(tmpDir, 'donnees.json');
        fs.writeFileSync(donneesPath, JSON.stringify(donnees), 'utf8');

        // Toujours produire le JSON (léger, pas de Node/Chromium requis) pour
        // récupérer score/classe/empreinte, même quand le format final demandé
        // est html/pdf - generer_dossier.py n'imprime pas ces métadonnées en
        // clair hors de ce format.
        const jsonPath = path.join(tmpDir, 'resume.json');
        const rJson = await executerScript(['generer_dossier.py', donneesPath, '--format', 'json', '-o', jsonPath], racine);
        verifierResultat(rJson, 'json');
        const resume = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

        let contenu: string;
        let encodage: 'utf8' | 'base64';

        if (format === 'json') {
            contenu = fs.readFileSync(jsonPath, 'utf8');
            encodage = 'utf8';
        } else {
            const outPath = path.join(tmpDir, `dossier.${format}`);
            const rArtefact = await executerScript(['generer_dossier.py', donneesPath, '--format', format, '-o', outPath], racine);
            verifierResultat(rArtefact, format);
            if (format === 'pdf') {
                contenu = fs.readFileSync(outPath).toString('base64');
                encodage = 'base64';
            } else {
                contenu = fs.readFileSync(outPath, 'utf8');
                encodage = 'utf8';
            }
        }

        return {
            reference: resume.reference,
            score: resume.score,
            classe: resume.classe,
            empreinte: resume.empreinte,
            recommandation: resume.recommandation,
            format,
            encodage,
            contenu,
        };
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
}

function verifierResultat(r: { code: number; stdout: string; stderr: string; timedOut: boolean }, format: FormatDossier): void {
    if (r.timedOut) {
        throw new GenerationDossierError(`Génération ${format} interrompue après ${TIMEOUT_MS}ms (timeout).`, 'timeout');
    }
    if (r.code === 2) {
        // generer_dossier.py : DonneesInvalides ou JSON illisible, message déjà clair.
        throw new GenerationDossierError(r.stderr.trim() || 'Dossier invalide.', 'donnees_invalides');
    }
    if (r.code !== 0) {
        const message = r.stderr.trim() || r.stdout.trim() || `Échec (code ${r.code}).`;
        const indisponible = /playwright|chromium|node\.js introuvable/i.test(message);
        throw new GenerationDossierError(`Échec de la génération ${format} :\n${message}`, indisponible ? 'pdf_indisponible' : 'erreur');
    }
}
