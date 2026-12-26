import { HttpStatusMessages } from './../__enums/enum.httpsmessage';
import express, { NextFunction, Request, Response, Application } from "express";
import cors from "cors";
import * as dotenv from 'dotenv'
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import * as fs from 'fs';
import http from 'http';
import * as path from 'path';
import morgan from 'morgan';
import helmet from 'helmet';
import fileUpload from 'express-fileupload'
import { accessValidator } from "../__middlewares/middleware.accessvalidator";
import { routes } from "../__routes/index";
import { ServiceImage } from '../__services/services.images';
import { log } from 'console';
import { rattraperMessages } from '../__services/service.assistant';
import { Server, Socket } from 'socket.io';
import { initAssociations } from '../__models/associations';
import { initializeDatabase, runStartupSeedIfEnabled } from '../__databases/connecte';

// Import all models to register them with Sequelize BEFORE sync
import '../__models/index';

dotenv.config();

// Initialize database connection, associations, and startup seed
async function initializeApp() {
    // Import models first to register them with Sequelize
    // This is done via the import '../__models/index' above

    // Initialiser les associations Sequelize une seule fois au démarrage
    initAssociations();

    await initializeDatabase();

    // Run startup seed after models and associations are loaded
    await runStartupSeedIfEnabled();
}

initializeApp().catch((error) => {
    console.error('Failed to initialize application:', error);
    process.exit(1);
});

const { APP_NAME, APP_PORT, APP_VERSION } = process.env;

const app: Application = express();
const server = http.createServer(app);
const PORT = APP_PORT || 8012;
const ___logAccess = fs.createWriteStream(path.join(__dirname, 'access.log'), { flags: 'a' });
const io = new Server(server, {
    cors: {
        origin: function (origin, callback) {
            if (!origin) return callback(null, true);

            const envAllowedOrigins = process.env.CORS_ORIGIN?.split(',').map(o => o.trim()) || [];

            const allowedOrigins = [
                ...envAllowedOrigins,
                "http://localhost:3000",
                "http://localhost:3001",
                "http://localhost:3002",
                "http://localhost:3003",
                "http://localhost:5000",
                "http://localhost:8081",
                "http://localhost:8082",
                "http://localhost:8083",
                "http://localhost:8084",
                "http://localhost:8085",
                "http://localhost:8086",
                "http://localhost:8088",
                "http://localhost:8089",
                "http://localhost:8092",
                "http://localhost:8093",
                "http://localhost:8095",
                "http://127.0.0.1:3000",
                "http://127.0.0.1:3001",
                "http://127.0.0.1:3002",
                "http://127.0.0.1:3003",
                "http://127.0.0.1:5000",
                "http://127.0.0.1:8081",
                "http://127.0.0.1:8082",
                "http://127.0.0.1:8083",
                "http://127.0.0.1:8084",
                "http://127.0.0.1:8085",
                "http://127.0.0.1:8086",
                "http://127.0.0.1:8088",
                "http://127.0.0.1:8089",
                "http://127.0.0.1:8092",
                "http://127.0.0.1:8093",
                "http://127.0.0.1:8095",
            ];

            if (allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            const ngrokPattern = /^https?:\/\/([a-zA-Z0-9-]+\.)?(ngrok\.io|ngrok-free\.app|ngrok\.app)(:\d+)?$/;
            if (ngrokPattern.test(origin)) {
                return callback(null, true);
            }

            const localhostPattern = /^http:\/\/localhost:\d+$/;
            if (localhostPattern.test(origin)) {
                return callback(null, true);
            }

            const localhostIpPattern = /^http:\/\/127\.0\.0\.1:\d+$/;
            if (localhostIpPattern.test(origin)) {
                return callback(null, true);
            }

            console.warn('[Socket.io CORS] Blocked origin:', origin);
            callback(new Error('Not allowed by CORS'));
        },
        methods: ["GET", "POST"],
        credentials: true
    }
})

// express.json() ne doit pas parser multipart/form-data (laissé à multer)
app.use(express.json({
  verify: (req: Request, res: Response, buf: Buffer, encoding: string) => {
    // Ne pas parser si Content-Type est multipart/form-data
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      throw new Error('MULTIPART_FORM_DATA'); // Sera catché pour skipper le parsing
    }
  }
}));
app.use(express.urlencoded({ extended: true }));
const corsOptions = {
    origin: function (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
        if (!origin) return callback(null, true);

        const envAllowedOrigins = process.env.CORS_ORIGIN?.split(',').map(o => o.trim()) || [];

        const allowedOrigins = [
            ...envAllowedOrigins,
            "http://localhost:3000",
            "http://localhost:3001",
            "http://localhost:3002",
            "http://localhost:3003",
            "http://localhost:5000",
            "http://localhost:8081",
            "http://localhost:8082",
            "http://localhost:8083",
            "http://localhost:8084",
            "http://localhost:8085",
            "http://localhost:8086",
            "http://localhost:8088",
            "http://localhost:8089",
            "http://localhost:8092",
            "http://localhost:8093",
            "http://localhost:8095",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:3001",
            "http://127.0.0.1:3002",
            "http://127.0.0.1:3003",
            "http://127.0.0.1:5000",
            "http://127.0.0.1:8081",
            "http://127.0.0.1:8082",
            "http://127.0.0.1:8083",
            "http://127.0.0.1:8084",
            "http://127.0.0.1:8085",
            "http://127.0.0.1:8086",
            "http://127.0.0.1:8088",
            "http://127.0.0.1:8089",
            "http://127.0.0.1:8092",
            "http://127.0.0.1:8093",
            "http://127.0.0.1:8095",
        ];

        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        const ngrokPattern = /^https?:\/\/([a-zA-Z0-9-]+\.)?(ngrok\.io|ngrok-free\.app|ngrok\.app)(:\d+)?$/;
        if (ngrokPattern.test(origin)) {
            return callback(null, true);
        }

        const localhostPattern = /^http:\/\/localhost:\d+$/;
        if (localhostPattern.test(origin)) {
            return callback(null, true);
        }

        const localhostIpPattern = /^http:\/\/127\.0\.0\.1:\d+$/;
        if (localhostIpPattern.test(origin)) {
            return callback(null, true);
        }

        console.warn('[CORS] Blocked origin:', origin);
        callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin", "x-ecommerce-kgreen-api", "x-ecommerce-mobkgreen-api", "ngrok-skip-browser-warning"],
    optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));

// helmet was installed as a dependency but never actually mounted.
// contentSecurityPolicy is disabled: this server only serves JSON + static
// assets (no HTML views), so a CSP meant for HTML pages has no use here.
// crossOriginResourcePolicy is relaxed because /assets, /__assets and /src
// are fetched directly (e.g. <img src=...>) from the other kivugreen.cd
// subdomains (admin., pos., www.) which are different origins.
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// fileUpload middleware retiré du niveau global pour éviter les conflits avec multer
// Il sera appliqué seulement sur les routes qui en ont besoin via middleware spécifique

app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'OPTIONS') {
        const { url, method, body, query, params, ip, ips } = req
        // Ne jamais journaliser de secrets en clair (mots de passe, PIN, OTP...).
        const SECRETS = /^(password|oldpassword|newpassword|pin|code|otp|token|cle_api)$/i
        const bodyMasque = body && typeof body === 'object' && !Array.isArray(body)
            ? Object.fromEntries(Object.entries(body).map(([k, v]) => [k, SECRETS.test(k) ? '***' : v]))
            : body
        log("::: Req ::: ", JSON.stringify({
            url,
            method,
            body: bodyMasque,
            query,
            params,
            ip,
            ips
        }))
    }
    next();
});

app.use(morgan("combined", { stream: ___logAccess }));

io.on('connection', (socket: Socket) => {
    console.log('A user connected', socket.id);
    io.emit('pairingdone', socket.id);

    socket.on('scanned', (data) => {
        log(data)
    })

    socket.on('message', (msg) => {
        console.log('Received message:', msg);
        socket.send('Message received');
    });

    socket.on('disconnect', () => {
        console.log('A user disconnected');
    });
});

// Error handler for express.json() verify - skip parsing for multipart/form-data
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  if (err.message === 'MULTIPART_FORM_DATA') {
    // Skip express.json() parsing for this request, let multer handle it
    return next();
  }
  next(err);
});

app.get('/', (req: Request, res: Response, next: NextFunction) => {
    return Responder(res, HttpStatusCode.Ok, { ...HttpStatusMessages })
});
app.use("/__assets", routes);
app.use("/assets", routes);
app.use("/src", routes);
app.use('/api', accessValidator, routes);

app.use((req: Request, res: Response, next: NextFunction) => {
    const { url, method, body } = req
    return Responder(res, HttpStatusCode.NotFound, {
        url,
        method,
        body
    })
});

server.listen(PORT, () => {
    console.log(`< ========== > ${APP_NAME} TEST APP ON ${APP_PORT} < ========== >`);
    // Assistant WhatsApp : personnes restées sans réponse à la fin d'une pause.
    setInterval(() => { rattraperMessages() }, 60 * 1000).unref();
});