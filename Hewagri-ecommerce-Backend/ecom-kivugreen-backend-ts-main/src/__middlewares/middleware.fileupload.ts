import { Request, Response, NextFunction } from 'express';
import fileUpload from 'express-fileupload';
import { Responder } from '../__helpers/helper.responseserver';
import { HttpStatusCode } from '../__enums/enum.httpsstatuscode';

interface FileUploadOptions {
  /** Taille max en octets (défaut: 10MB) */
  maxFileSize?: number;
  /** Types MIME autorisés */
  allowedMimeTypes?: string[];
  /** Extensions autorisées */
  allowedExtensions?: string[];
  /** Nom(s) du/des champ(s) fichier attendu(s) - pour validation */
  expectedFields?: string[];
  /** Utiliser temp files au lieu de memory (pour gros fichiers) */
  useTempFiles?: boolean;
  /** Dossier temp pour useTempFiles */
  tempFileDir?: string;
  /** Conserver l'extension du fichier original */
  preserveExtension?: boolean;
  /** Créer les dossiers parents si nécessaire */
  createParentPath?: boolean;
}

/**
 * Middleware express-fileupload configurable pour des routes spécifiques
 * Évite les conflits avec multer utilisé sur d'autres routes
 */
export const createFileUploadMiddleware = (options: FileUploadOptions = {}) => {
  const {
    maxFileSize = 10 * 1024 * 1024, // 10MB par défaut
    allowedMimeTypes,
    allowedExtensions,
    expectedFields,
    useTempFiles = false,
    tempFileDir = '/tmp/',
    preserveExtension = true,
    createParentPath = true,
  } = options;

  // Configuration express-fileupload
  const uploadMiddleware = fileUpload({
    limits: { fileSize: maxFileSize },
    useTempFiles,
    tempFileDir,
    preserveExtension,
    createParentPath,
    // Gestion des erreurs de taille
    limitHandler: (req: Request, res: Response, next: NextFunction) => {
      return Responder(res, HttpStatusCode.PayloadTooLarge, `Fichier trop volumineux. Taille max: ${maxFileSize / (1024 * 1024)}MB`);
    },
    // Validation des types MIME
    abortOnLimit: true,
  });

  // Middleware de validation supplémentaire après upload
  const validationMiddleware = (req: Request, res: Response, next: NextFunction) => {
    try {
      // Si pas de fichiers attendus, passer
      if (!expectedFields || expectedFields.length === 0) {
        return next();
      }

      const files = req.files as { [fieldname: string]: any } | undefined;

      // Vérifier la présence des champs attendus
      for (const field of expectedFields) {
        if (!files || !files[field]) {
          return Responder(res, HttpStatusCode.NotAcceptable, `Champ fichier requis manquant: ${field}`);
        }
      }

      // Valider les types MIME si configuré
      if (allowedMimeTypes && allowedMimeTypes.length > 0 && files) {
        for (const field of expectedFields) {
          const fileArray = files[field];
          const filesToCheck = Array.isArray(fileArray) ? fileArray : [fileArray];

          for (const file of filesToCheck) {
            if (file && !allowedMimeTypes.includes(file.mimetype)) {
              return Responder(res, HttpStatusCode.NotAcceptable,
                `Type de fichier non autorisé pour ${field}: ${file.mimetype}. Types acceptés: ${allowedMimeTypes.join(', ')}`
              );
            }
          }
        }
      }

      // Valider les extensions si configuré
      if (allowedExtensions && allowedExtensions.length > 0 && files) {
        for (const field of expectedFields) {
          const fileArray = files[field];
          const filesToCheck = Array.isArray(fileArray) ? fileArray : [fileArray];

          for (const file of filesToCheck) {
            if (file) {
              const ext = '.' + file.name.split('.').pop()?.toLowerCase();
              if (!allowedExtensions.includes(ext)) {
                return Responder(res, HttpStatusCode.NotAcceptable,
                  `Extension non autorisée pour ${field}: ${ext}. Extensions acceptées: ${allowedExtensions.join(', ')}`
                );
              }
            }
          }
        }
      }

      next();
    } catch (error) {
      return Responder(res, HttpStatusCode.InternalServerError, 'Erreur lors de la validation du fichier');
    }
  };

  // Retourner les deux middlewares en chaîne
  return [uploadMiddleware, validationMiddleware];
};

// Middlewares prédéfinis pour les cas courants
export const fileUploadMiddlewares = {
  // Pour carousel (image)
  carousel: createFileUploadMiddleware({
    maxFileSize: 5 * 1024 * 1024, // 5MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
    expectedFields: ['carousel'],
  }),
  // Modification d'une bannière : image facultative (type vérifié dans le contrôleur).
  carouselOptionnel: createFileUploadMiddleware({
    maxFileSize: 5 * 1024 * 1024, // 5MB
  }),

  // Pour cooperative (logo image + fichier doc)
  cooperative: createFileUploadMiddleware({
    maxFileSize: 10 * 1024 * 1024, // 10MB
    allowedMimeTypes: [
      'image/jpeg', 'image/png', 'image/webp', // logo
      'application/pdf', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' // docs
    ],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.doc', '.docx'],
    expectedFields: ['logo'], // file est optionnel selon la logique métier
  }),

  // Pour cooperative - logo FACULTATIF (voir demande()/updateLogo() dans
  // controller.cooperatives.ts) : contrairement à `cooperative` ci-dessus
  // (utilisé par add(), réservé super_admin, où le logo est obligatoire),
  // expectedFields=[] n'impose aucun champ - req.files reste peuplé si un
  // logo est quand même envoyé.
  cooperativeLogoOptionnel: createFileUploadMiddleware({
    maxFileSize: 10 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    expectedFields: [],
  }),

  // Demande de création de coopérative (route publique, voir demande()) :
  // logo facultatif + document légal OBLIGATOIRE (PDF ou image) - le
  // contrôleur vérifie la présence et le type du document.
  demandeCooperative: createFileUploadMiddleware({
    maxFileSize: 10 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.pdf'],
    expectedFields: [],
  }),

  // Enrôlement d'un membre (POS) : photo KYC et photo de la carte
  // d'identité, facultatives côté API - le contrôleur valide leur format.
  enrolementMembre: createFileUploadMiddleware({
    maxFileSize: 8 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    expectedFields: [],
  }),

  // Pour user avatar (image)
  avatar: createFileUploadMiddleware({
    maxFileSize: 2 * 1024 * 1024, // 2MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    expectedFields: ['avatar'],
  }),

  // Pour produit (image)
  product: createFileUploadMiddleware({
    maxFileSize: 5 * 1024 * 1024, // 5MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    expectedFields: [], // Le contrôleur vérifie lui-même
  }),

  // Générique permissif (pour routes qui font leur propre validation)
  generic: createFileUploadMiddleware({
    maxFileSize: 20 * 1024 * 1024, // 20MB
  }),

  // Capture d'écran OBLIGATOIRE d'un règlement manuel coopérative (voir
  // controller.reversements.ts creerManuel() / helper.reversement.ts).
  reversementCapture: createFileUploadMiddleware({
    maxFileSize: 5 * 1024 * 1024, // 5MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    expectedFields: ['capture_ecran'],
  }),

  // Caisse de rétribution membre (voir controller.retributions.ts) :
  // capture_ecran (mobile money), piece_jointe_recu (facultatif, les deux
  // modes), photo_mandataire/image_procuration (cash + retrait par un
  // tiers) - aucun n'est imposé ici, chaque route vérifie elle-même les
  // champs requis selon le mode (conditionnel, voir
  // helper.retributionmembre.ts).
  retributionPieces: createFileUploadMiddleware({
    maxFileSize: 5 * 1024 * 1024, // 5MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    expectedFields: [],
  }),
};