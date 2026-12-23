import { Router } from 'express';
import multer from 'multer';
import { cooperativeIsolation } from '../__middlewares/middleware.cooperativeIsolation';
import { importLocalitiesFromExcel, getImportStatus, getHierarchy, downloadTemplate, startAsyncImport, getAsyncImportStatus } from '../__controllers/controller.localities';

const router = Router();

// Configure multer for file upload (memory storage)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024 // 100MB limit for large imports
    },
    fileFilter: (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
        const allowedTypes = [
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
            'application/vnd.ms-excel', // .xls
            'text/csv', // .csv
            'application/csv', // .csv alternative
            'text/plain' // .csv fallback
        ];
        const allowedExtensions = ['.xlsx', '.xls', '.csv'];
        const ext = file.originalname.toLowerCase().split('.').pop();

        if (allowedTypes.includes(file.mimetype) || (ext && allowedExtensions.includes(`.${ext}`))) {
            cb(null, true);
        } else {
            cb(new Error('Type de fichier non supporté. Utilisez .xlsx, .xls ou .csv'));
        }
    }
});

// POST /api/localities/import - Import localities from Excel/CSV file (sync with extended timeout)
// Increased timeout for large imports (90k+ rows)
router.post('/import', cooperativeIsolation.platformAdminOnly, upload.single('file'), importLocalitiesFromExcel);

// POST /api/localities/import-async - Start async import (returns job ID immediately)
// Better for very large files (>50k rows)
router.post('/import-async', cooperativeIsolation.platformAdminOnly, upload.single('file'), startAsyncImport);

// Import réservé à l'admin plateforme : il réécrit la géographie de tout le pays.
// GET /api/localities/import-status/:jobId - Get async import job status
router.get('/import-status/:jobId', cooperativeIsolation.platformAdminOnly, getAsyncImportStatus);

// GET /api/localities/status - Get import status/counts
router.get('/status', getImportStatus);

// GET /api/localities/hierarchy - Get hierarchical data for selectors
router.get('/hierarchy', getHierarchy);

// GET /api/localities/template - Download Excel template
router.get('/template', downloadTemplate);

export default router;