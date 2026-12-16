import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { Request, NextFunction, Response } from 'express';

dotenv.config();

const { APP_PORT, APP_COOKIESNAME, APP_RATELIMITMAXREQS, APP_RATELIMITTIMING } = process.env;
const msSignin = 5, msVerify = 3, msSignup = 6, msResendcode = 2;

// Default to a sane cap (20 req / window) instead of crashing the whole app
// at import time when APP_RATELIMITMAXREQS/APP_RATELIMITTIMING aren't set.
// This module used to throw here, which is why it was never actually
// imported/mounted anywhere and brute-force protection was effectively absent.
const DEFAULT_MAX_REQS = 20;
const maxReqs = parseInt(APP_RATELIMITMAXREQS || '') || DEFAULT_MAX_REQS;

/**
 * IP du visiteur réel. En production le trafic passe par Cloudflare puis Caddy :
 * req.ip est alors l'adresse du proxy, la MÊME pour tous les visiteurs, et le
 * quota de connexions devenait global (20 tentatives / 5 min pour tout le site).
 * Cloudflare transmet l'IP d'origine dans CF-Connecting-IP, relayée par Caddy en
 * X-Real-IP (voir le bloc Kivugreen du Caddyfile).
 */
export const ipClient = (req: Request): string => {
    const entete = (nom: string) => String((req.headers?.[nom] as string) || '').split(',')[0].trim()
    return entete('cf-connecting-ip') || entete('x-real-ip') || req.ip || 'inconnue'
}

export const rateLimiter = (nrqst: number, { req, res, next }: { req: Request, res: Response, next: NextFunction }): Function => {
    return rateLimit({
        windowMs: (nrqst) * 60 * 1000,
        max: maxReqs,
        keyGenerator: (req: Request) => ipClient(req),
        standardHeaders: false,
        legacyHeaders: false
    })
}

export const createRateLimiter = (time: number): Function => {
    return rateLimit({
        windowMs: (time) * 60 * 1000,
        // BUG FIX: this used to be `max: (time)`, i.e. the request cap was
        // the window duration in minutes (e.g. max 3 requests for /verify),
        // which has nothing to do with how many attempts should be allowed.
        max: maxReqs,
        keyGenerator: (req: Request) => ipClient(req),
        standardHeaders: false,
        legacyHeaders: false,
        message: {
            status: 429,
            message: "Too many requests please try again in " + time + " minutes",
            data: null
        }
    });
};

export const limiterSignin = createRateLimiter(msSignin)
export const limiterResend = createRateLimiter(msResendcode)
export const limiterVerify = createRateLimiter(msVerify)
export const limiterSignup = createRateLimiter(msSignup)