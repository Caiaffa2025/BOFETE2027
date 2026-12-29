import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Ephemeral signing secret from env with CSPRNG in-memory fallback (never logged or written to disk)
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 4 * 60 * 60 * 1000;
const DATA_DIR = path.resolve(import.meta.dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'bofete-2027.json');
const BACKUP_PATH = path.join(DATA_DIR, 'bofete-2027.backup.json');
const VOTER_COOKIE_NAME = 'bofete_voter_id';

type CandidateId = 'sidao' | 'gabriel' | 'thiago' | 'cesar' | 'matheus';
type AuditAction =
  | 'init_election'
  | 'open_voting'
  | 'close_voting'
  | 'toggle_visibility'
  | 'reset_voting';

interface StoredHash {
  salt: string;
  hash: string;
}

interface CandidateRecord {
  id: CandidateId;
  name: string;
  specialty: string;
  order: number;
  active: boolean;
}

interface TallyCounts {
  sidao: number;
  gabriel: number;
  thiago: number;
  cesar: number;
  matheus: number;
}

interface ElectionConfigRecord {
  electionId: 'bofete-2027';
  title: string;
  subtitle: string;
  status: 'open' | 'closed';
  hideResultsUntilClosed: boolean;
  round: number;
  updatedAt: { seconds: number; nanoseconds: number };
  updatedBy: string;
}

interface ParticipantEntry {
  id: string;
  round: number;
  electionId: 'bofete-2027';
  ownerUid: string;
  fullName: string;
  normalizedName: string;
  nameHash: string;
  whatsapp: string;
  email: string;
  candidateId: CandidateId;
  candidateName: string;
  votedAt: { seconds: number; nanoseconds: number };
}

interface AuditEntry {
  id: string;
  action: AuditAction;
  description: string;
  adminEmail: string;
  adminUid: string;
  round: number;
  createdAt: { seconds: number; nanoseconds: number };
}

interface PersistedStore {
  config: ElectionConfigRecord;
  candidates: CandidateRecord[];
  participants: ParticipantEntry[];
  auditLogs: AuditEntry[];
  claimedPasscodeHash: StoredHash | null;
}

const VALID_CANDIDATE_IDS: CandidateId[] = ['sidao', 'gabriel', 'thiago', 'cesar', 'matheus'];

const DEFAULT_CANDIDATES: CandidateRecord[] = [
  { id: 'sidao', name: 'Sidão', specialty: 'Mestre da brasa lenta e costela', order: 1, active: true },
  { id: 'gabriel', name: 'Gabriel', specialty: 'Ponto perfeito na picanha', order: 2, active: true },
  { id: 'thiago', name: 'Thiago', specialty: 'Especialista em fogo alto', order: 3, active: true },
  { id: 'cesar', name: 'Cesar', specialty: 'Sal grosso e corte preciso', order: 4, active: true },
  { id: 'matheus', name: 'Matheus', specialty: 'Linguiça, pão de alho e ritmo', order: 5, active: true },
];

function nowTs(): { seconds: number; nanoseconds: number } {
  return { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 };
}

function createInitialStore(): PersistedStore {
  return {
    config: {
      electionId: 'bofete-2027',
      title: 'BOFETE 2027 — Churrasqueiro Oficial',
      subtitle: 'Quem será o mais votado para ser o Churrasqueiro Oficial de Bofete?',
      status: 'open',
      hideResultsUntilClosed: false,
      round: 1,
      updatedAt: nowTs(),
      updatedBy: 'Administrador',
    },
    candidates: DEFAULT_CANDIDATES.map((c) => ({ ...c })),
    participants: [],
    auditLogs: [
      {
        id: `log_${Date.now()}_init`,
        action: 'init_election',
        description: 'Eleição BOFETE 2027 aberta automaticamente com 5 candidatos oficiais.',
        adminEmail: 'Administrador',
        adminUid: 'admin',
        round: 1,
        createdAt: nowTs(),
      },
    ],
    claimedPasscodeHash: null,
  };
}

function readStoreFile(filePath: string): PersistedStore | null {
  if (!fs.existsSync(filePath)) return null;
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<PersistedStore>;
  if (parsed && parsed.config && Array.isArray(parsed.candidates) && Array.isArray(parsed.participants)) {
    return {
      config: parsed.config,
      candidates: parsed.candidates,
      participants: parsed.participants,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      claimedPasscodeHash: parsed.claimedPasscodeHash ?? null,
    };
  }
  return null;
}

function loadStore(): PersistedStore {
  for (const candidatePath of [STORE_PATH, BACKUP_PATH]) {
    try {
      const loaded = readStoreFile(candidatePath);
      if (loaded) {
        if (candidatePath === BACKUP_PATH) {
          saveStore(loaded);
        }
        return loaded;
      }
    } catch (err) {
      console.error(`Failed to read election store (${path.basename(candidatePath)}):`, err);
    }
  }
  const initial = createInitialStore();
  saveStore(initial);
  return initial;
}

function saveStore(data: PersistedStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const serialized = JSON.stringify(data, null, 2);
  const tmpPath = `${STORE_PATH}.tmp`;
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeFileSync(fd, serialized, 'utf8');
    try {
      fs.fsyncSync(fd);
    } catch {
      // Some container overlay filesystems do not support fsync on temp files
    }
  } finally {
    fs.closeSync(fd);
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      fs.copyFileSync(STORE_PATH, BACKUP_PATH);
    } catch {
      // Keep proceeding with atomic rename
    }
  }
  fs.renameSync(tmpPath, STORE_PATH);
}

let store: PersistedStore = loadStore();
const revokedTokenIds = new Set<string>();
const sseClients = new Set<express.Response>();

// Rate limiter for passcode verification (5 failures / 60s per IP)
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_ATTEMPTS = 5;
const attemptMap = new Map<string, { count: number; resetAt: number }>();

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function getPasscodeSource(): 'env' | 'claimed' | 'none' {
  if (getEnvPasscode().length > 0) return 'env';
  if (store.claimedPasscodeHash !== null) return 'claimed';
  return 'none';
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
  if (!entry || now >= entry.resetAt) return { allowed: true, retryAfterSec: 0 };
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

function hashPasscode(passcode: string): StoredHash {
  const salt = crypto.randomBytes(16).toString('hex');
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
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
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
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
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

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const tokenState = parseBearerToken(req);
  if (!tokenState.valid) {
    res.status(401).json({ error: 'Acesso não autorizado. Digite a senha do administrador.' });
    return;
  }
  next();
}

function normalizeFullName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function hashNormalizedName(normalized: string): string {
  return crypto
    .createHash('sha256')
    .update(`bofete2027::${normalized}`)
    .digest('hex')
    .slice(0, 32);
}

function sanitizeWhatsApp(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\D/g, '').slice(0, 15);
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function verifySameOriginOrHeader(req: express.Request): boolean {
  if (req.headers['x-requested-with'] === 'bofete-vote') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0].trim() || req.headers.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function computeTally(round: number): {
  electionId: 'bofete-2027';
  round: number;
  totalVotes: number;
  counts: TallyCounts;
  updatedAt: { seconds: number; nanoseconds: number };
} {
  const counts: TallyCounts = { sidao: 0, gabriel: 0, thiago: 0, cesar: 0, matheus: 0 };
  let total = 0;
  for (const p of store.participants) {
    if (p.round === round && VALID_CANDIDATE_IDS.includes(p.candidateId)) {
      counts[p.candidateId] += 1;
      total += 1;
    }
  }
  return {
    electionId: 'bofete-2027',
    round,
    totalVotes: total,
    counts,
    updatedAt: store.config.updatedAt,
  };
}

function buildPublicState(includeHiddenTally: boolean) {
  const hideForPublic = store.config.hideResultsUntilClosed && store.config.status === 'open';
  return {
    config: store.config,
    candidates: store.candidates,
    tally: includeHiddenTally || !hideForPublic ? computeTally(store.config.round) : null,
  };
}

function broadcastState(): void {
  const payload = `data: ${JSON.stringify(buildPublicState(false))}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function appendAuditLog(action: AuditAction, description: string, round: number): void {
  store.auditLogs.unshift({
    id: `log_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    action,
    description: description.slice(0, 300),
    adminEmail: 'Administrador',
    adminUid: 'admin',
    round,
    createdAt: nowTs(),
  });
  if (store.auditLogs.length > 200) {
    store.auditLogs = store.auditLogs.slice(0, 200);
  }
}

function isValidPasscodeInput(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 4 && value.trim().length <= 128;
}

function getVoterDeviceId(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const val = cookies[VOTER_COOKIE_NAME];
  if (val && /^[a-f0-9]{32}$/.test(val)) return val;
  return null;
}

function setVoterDeviceCookie(res: express.Response, deviceId: string): void {
  res.setHeader(
    'Set-Cookie',
    `${VOTER_COOKIE_NAME}=${encodeURIComponent(deviceId)}; Path=/; Max-Age=${60 * 60 * 24 * 365}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use(
    (err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
      const errType =
        err && typeof err === 'object' && 'type' in err
          ? (err as { type?: string }).type
          : undefined;
      if (errType === 'entity.parse.failed') {
        res.status(400).json({ error: 'Formato de dados inválido.' });
        return;
      }
      if (errType === 'entity.too.large') {
        res.status(413).json({ error: 'Dados enviados excedem o tamanho permitido.' });
        return;
      }
      if (req.path.startsWith('/api/')) {
        console.error('API middleware error:', err);
        res.status(500).json({ error: 'Erro interno no servidor ao processar a solicitação.' });
        return;
      }
      next(err);
    },
  );

  // -------------------------------------------------------------------------
  // Public state & live SSE stream (zero PII exposed)
  // -------------------------------------------------------------------------
  app.get('/api/state', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const isAdmin = parseBearerToken(req).valid;
    const deviceId = getVoterDeviceId(req);
    const myVoteEntry = deviceId
      ? store.participants.find(
          (p) => p.round === store.config.round && p.ownerUid === deviceId,
        ) ?? null
      : null;

    res.json({
      ...buildPublicState(isAdmin),
      myVote: myVoteEntry
        ? {
            candidateId: myVoteEntry.candidateId,
            candidateName: myVoteEntry.candidateName,
            votedAt: myVoteEntry.votedAt,
            fullName: myVoteEntry.fullName,
            round: myVoteEntry.round,
          }
        : null,
    });
  });

  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify(buildPublicState(false))}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // -------------------------------------------------------------------------
  // Public vote submission (duplicate name, WhatsApp & device cookie guards)
  // -------------------------------------------------------------------------
  app.post('/api/vote', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ error: 'Origem da requisição inválida.' });
      return;
    }

    if (store.config.status !== 'open') {
      res.status(409).json({ error: 'A votação está encerrada nesta rodada.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      fullName?: unknown;
      whatsapp?: unknown;
      candidateId?: unknown;
    };

    const rawName = typeof body?.fullName === 'string' ? body.fullName.trim().replace(/\s+/g, ' ') : '';
    const normalizedName = normalizeFullName(rawName);
    if (rawName.length < 3 || normalizedName.length < 3 || rawName.length > 100) {
      res.status(400).json({ error: 'Informe seu nome completo (mínimo de 3 caracteres).' });
      return;
    }

    const candidateId = body?.candidateId as CandidateId;
    const candidate = store.candidates.find((c) => c.id === candidateId && VALID_CANDIDATE_IDS.includes(c.id));
    if (!candidate) {
      res.status(400).json({ error: 'Candidato inválido.' });
      return;
    }

    const cleanPhone = sanitizeWhatsApp(body?.whatsapp);
    const nameHash = hashNormalizedName(normalizedName);
    const activeRound = store.config.round;

    const existingDeviceId = getVoterDeviceId(req);
    if (existingDeviceId) {
      const priorByDevice = store.participants.find(
        (p) => p.round === activeRound && p.ownerUid === existingDeviceId,
      );
      if (priorByDevice) {
        res.status(409).json({
          error: `Este aparelho já registrou voto em ${priorByDevice.candidateName} nesta rodada.`,
        });
        return;
      }
    }

    const priorByName = store.participants.find(
      (p) => p.round === activeRound && p.nameHash === nameHash,
    );
    if (priorByName) {
      res.status(409).json({
        error: 'Já existe um voto registrado com este nome completo nesta rodada.',
      });
      return;
    }

    if (cleanPhone.length >= 10) {
      const priorByPhone = store.participants.find(
        (p) => p.round === activeRound && p.whatsapp === cleanPhone,
      );
      if (priorByPhone) {
        res.status(409).json({
          error: 'Já existe um voto registrado com este número de WhatsApp nesta rodada.',
        });
        return;
      }
    }

    const voterDeviceId = existingDeviceId || crypto.randomBytes(16).toString('hex');
    const votedAt = nowTs();
    const record: ParticipantEntry = {
      id: `${activeRound}_${voterDeviceId}`,
      round: activeRound,
      electionId: 'bofete-2027',
      ownerUid: voterDeviceId,
      fullName: rawName,
      normalizedName,
      nameHash,
      whatsapp: cleanPhone,
      email: '',
      candidateId: candidate.id,
      candidateName: candidate.name,
      votedAt,
    };

    const previousUpdatedAt = store.config.updatedAt;
    try {
      store.participants.unshift(record);
      store.config.updatedAt = votedAt;
      saveStore(store);
    } catch (err) {
      store.participants = store.participants.filter((p) => p.id !== record.id);
      store.config.updatedAt = previousUpdatedAt;
      console.error('Failed to persist vote:', err);
      res.status(500).json({ error: 'Não foi possível gravar seu voto agora. Tente novamente.' });
      return;
    }

    setVoterDeviceCookie(res, voterDeviceId);
    broadcastState();

    const hideForPublic = store.config.hideResultsUntilClosed && store.config.status === 'open';
    res.status(201).json({
      ok: true,
      tally: hideForPublic ? null : computeTally(activeRound),
      myVote: {
        candidateId: record.candidateId,
        candidateName: record.candidateName,
        votedAt: record.votedAt,
        fullName: record.fullName,
        round: record.round,
      },
    });
  });

  // -------------------------------------------------------------------------
  // Admin Password Authentication (NO Google email required)
  // -------------------------------------------------------------------------
  app.get('/api/admin/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const source = getPasscodeSource();
    const tokenState = parseBearerToken(req);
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
    store.claimedPasscodeHash = hashPasscode(rawPasscode.trim());
    saveStore(store);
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
        : store.claimedPasscodeHash !== null && verifyAgainstHash(candidate, store.claimedPasscodeHash);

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

  // -------------------------------------------------------------------------
  // Protected Admin Endpoints (strict Bearer verification required)
  // -------------------------------------------------------------------------
  app.get('/api/admin/overview', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const roundParam = req.query.round;
    const filterRound =
      typeof roundParam === 'string' && /^[0-9]+$/.test(roundParam)
        ? Number(roundParam)
        : null;

    const participants =
      filterRound !== null
        ? store.participants.filter((p) => p.round === filterRound)
        : store.participants;

    res.json({
      config: store.config,
      tally: computeTally(store.config.round),
      totalAllRoundsVotes: store.participants.length,
      participants: participants.slice(0, 500),
      auditLogs: store.auditLogs.slice(0, 100),
    });
  });

  app.get('/api/admin/backup', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'attachment; filename="bofete-2027-backup.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      config: store.config,
      candidates: store.candidates,
      totalVotesSaved: store.participants.length,
      participants: store.participants,
      auditLogs: store.auditLogs,
    });
  });

  app.post('/api/admin/voting-status', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const nextStatus = (req.body as { status?: unknown })?.status;
    if (nextStatus !== 'open' && nextStatus !== 'closed') {
      res.status(400).json({ error: 'Status inválido.' });
      return;
    }
    store.config.status = nextStatus;
    store.config.updatedAt = nowTs();
    appendAuditLog(
      nextStatus === 'open' ? 'open_voting' : 'close_voting',
      nextStatus === 'open'
        ? `Votação reaberta na rodada #${store.config.round}.`
        : `Votação encerrada oficialmente na rodada #${store.config.round}.`,
      store.config.round,
    );
    saveStore(store);
    broadcastState();
    res.json({ config: store.config });
  });

  app.post('/api/admin/visibility', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const hide = (req.body as { hideResultsUntilClosed?: unknown })?.hideResultsUntilClosed;
    if (typeof hide !== 'boolean') {
      res.status(400).json({ error: 'Parâmetro inválido.' });
      return;
    }
    store.config.hideResultsUntilClosed = hide;
    store.config.updatedAt = nowTs();
    appendAuditLog(
      'toggle_visibility',
      hide
        ? `Resultados ocultados até o encerramento (rodada #${store.config.round}).`
        : `Resultados liberados em tempo real (rodada #${store.config.round}).`,
      store.config.round,
    );
    saveStore(store);
    broadcastState();
    res.json({ config: store.config });
  });

  app.post('/api/admin/reset', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const confirmText = (req.body as { confirm?: unknown })?.confirm;
    if (typeof confirmText !== 'string' || confirmText.trim().toUpperCase() !== 'REINICIAR') {
      res.status(400).json({ error: 'Digite REINICIAR para confirmar.' });
      return;
    }
    const prevRound = store.config.round;
    const prevVotes = store.participants.filter((p) => p.round === prevRound).length;
    const nextRound = prevRound + 1;
    store.config.round = nextRound;
    store.config.status = 'open';
    store.config.updatedAt = nowTs();
    appendAuditLog(
      'reset_voting',
      `Votação reiniciada para rodada #${nextRound}. Rodada #${prevRound} arquivada com ${prevVotes} votos.`,
      nextRound,
    );
    saveStore(store);
    broadcastState();
    res.json({ config: store.config, tally: computeTally(nextRound) });
  });

  // Ensure no /api/* request ever falls through to HTML index.html
  app.all('/api/vote', (req, res, next) => {
    if (req.method === 'POST') {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ error: 'Use o formulário de votação para enviar seu voto (POST).' });
  });

  app.all('/api/*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ error: 'Rota da API não encontrada.' });
  });

  app.use(
    (err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.path.startsWith('/api/')) {
        console.error('Unhandled API error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Erro interno ao registrar dados. Tente novamente.' });
        }
        return;
      }
      next(err);
    },
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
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
