import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Ephemeral signing secret from env with CSPRNG in-memory fallback (never logged or written to disk)
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 4 * 60 * 60 * 1000;

interface StoredHash {
  salt: string;
  hash: string;
}

// One-time claimed fallback hash (used only when process.env.ADMIN_PASSCODE is unset/empty)
let claimedPasscodeHash: StoredHash | null = null;
const revokedTokenIds = new Set<string>();

// Simple in-memory rate limiter for passcode verification (5 failures / 60s per IP)
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_ATTEMPTS = 5;
const attemptMap = new Map<string, { count: number; resetAt: number }>();

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = attemptMap.get(ip);
  if (!entry || now >= entry.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = attemptMap.get(ip);
  if (!entry || now >= entry.resetAt) {
    attemptMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(ip: string): void {
  attemptMap.delete(ip);
}

function hashPasscode(passcode: string, saltHex?: string): StoredHash {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 32).toString('hex');
  return { salt, hash: derived };
}

function verifyAgainstHash(candidate: string, stored: StoredHash): boolean {
  const derived = crypto.scryptSync(candidate, stored.salt, 32);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyAgainstEnv(candidate: string, envPasscode: string): boolean {
  const salt = crypto.createHash('sha256').update(SESSION_SECRET).digest('hex').slice(0, 32);
  const a = crypto.scryptSync(candidate, salt, 32);
  const b = crypto.scryptSync(envPasscode, salt, 32);
  return crypto.timingSafeEqual(a, b);
}

function signToken(): { token: string; expiresAt: number } {
  const jti = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ jti, exp }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt: exp };
}

function parseBearerToken(req: express.Request): { valid: boolean; jti?: string } {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return { valid: false };
  const token = header.slice('Bearer '.length).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return { valid: false };
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      jti?: unknown;
      exp?: unknown;
    };
    if (typeof parsed.jti !== 'string' || typeof parsed.exp !== 'number') {
      return { valid: false };
    }
    if (Date.now() > parsed.exp || revokedTokenIds.has(parsed.jti)) {
      return { valid: false };
    }
    return { valid: true, jti: parsed.jti };
  } catch {
    return { valid: false };
  }
}

function getPasscodeSource(): 'env' | 'claimed' | 'none' {
  if (getEnvPasscode().length > 0) return 'env';
  if (claimedPasscodeHash !== null) return 'claimed';
  return 'none';
}

function isValidPasscodeInput(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 4 && value.trim().length <= 128;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/admin/status', (req, res) => {
    const source = getPasscodeSource();
    const tokenState = parseBearerToken(req);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: source !== 'none',
      source,
      unlocked: tokenState.valid,
    });
  });

  app.post('/api/admin/setup-passcode', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (getPasscodeSource() !== 'none') {
      res.status(409).json({ error: 'A senha do administrador já está configurada.' });
      return;
    }
    const rawPasscode = (req.body as { passcode?: unknown })?.passcode;
    if (!isValidPasscodeInput(rawPasscode)) {
      res.status(400).json({ error: 'Informe uma senha válida (mínimo de 4 caracteres).' });
      return;
    }
    claimedPasscodeHash = hashPasscode(rawPasscode.trim());
    const session = signToken();
    res.status(201).json({
      configured: true,
      source: 'claimed',
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/verify-passcode', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Muitas tentativas. Aguarde ${rate.retryAfterSec}s e tente novamente.`,
      });
      return;
    }

    const source = getPasscodeSource();
    if (source === 'none') {
      res.status(409).json({ error: 'Defina a senha do administrador primeiro.' });
      return;
    }

    const rawPasscode = (req.body as { passcode?: unknown })?.passcode;
    if (typeof rawPasscode !== 'string' || rawPasscode.trim().length === 0 || rawPasscode.length > 128) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }

    const candidate = rawPasscode.trim();
    const ok =
      source === 'env'
        ? verifyAgainstEnv(candidate, getEnvPasscode())
        : claimedPasscodeHash !== null && verifyAgainstHash(candidate, claimedPasscodeHash);

    if (!ok) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }

    clearAttempts(ip);
    const session = signToken();
    res.json({
      unlocked: true,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const tokenState = parseBearerToken(req);
    if (tokenState.valid && tokenState.jti) {
      revokedTokenIds.add(tokenState.jti);
    }
    res.json({ unlocked: false });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Rota não encontrada.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Aplicação ainda não compilada.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BOFETE 2027 server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
