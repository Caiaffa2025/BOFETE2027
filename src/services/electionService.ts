import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, ELECTION_ID, handleFirestoreError, OperationType } from '../firebase';
import type { AuditLog, Candidate, CandidateId, ElectionConfig, ParticipantRecord } from '../types';
import {
  DEFAULT_CANDIDATES,
  EMPTY_COUNTS,
  hashNormalizedName,
  normalizeFullName,
  sanitizeWhatsApp,
} from '../utils/normalize';

const VOTER_COOKIE_NAME = 'bofete_voter_id';
let inMemoryVoterId: string | null = null;

function randomHex32(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const raw = trimmed.slice(prefix.length);
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

function writeCookie(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  try {
    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const secureFlag = isHttps ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${60 * 60 * 24 * 365}${secureFlag}`;
  } catch {
    // Fallback remains in memory if cookies are restricted
  }
}

export function getOrCreateVoterId(): string {
  const fromCookie = readCookie(VOTER_COOKIE_NAME);
  if (fromCookie && /^[a-f0-9]{32}$/.test(fromCookie)) {
    inMemoryVoterId = fromCookie;
    return fromCookie;
  }
  if (inMemoryVoterId && /^[a-f0-9]{32}$/.test(inMemoryVoterId)) {
    return inMemoryVoterId;
  }
  const fresh = randomHex32();
  inMemoryVoterId = fresh;
  writeCookie(VOTER_COOKIE_NAME, fresh);
  return fresh;
}

export async function hashAdminPasscode(passcode: string): Promise<string> {
  const bytes = new TextEncoder().encode(`bofete2027::admin::${passcode.trim()}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashNormalizedPhone(cleanPhone: string): Promise<string> {
  const bytes = new TextEncoder().encode(`bofete2027::phone::${cleanPhone}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 64);
}

function makeLogId(): string {
  return `log_${Date.now()}_${randomHex32().slice(0, 8)}`;
}

export async function ensureElectionInitialized(): Promise<void> {
  const configRef = doc(db, 'config', 'election');
  let snap;
  try {
    snap = await getDoc(configRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'config/election');
  }
  if (snap.exists()) return;

  try {
    const batch = writeBatch(db);
    batch.set(configRef, {
      electionId: ELECTION_ID,
      title: 'BOFETE 2027 — Churrasqueiro Oficial',
      subtitle: 'Quem será o mais votado para ser o Churrasqueiro Oficial de Bofete?',
      status: 'open',
      hideResultsUntilClosed: false,
      round: 1,
      adminConfigured: false,
      updatedAt: serverTimestamp(),
      updatedBy: 'Sistema',
    });

    for (const candidate of DEFAULT_CANDIDATES) {
      batch.set(doc(db, 'candidates', candidate.id), {
        id: candidate.id,
        name: candidate.name,
        specialty: candidate.specialty,
        order: candidate.order,
        active: true,
      });
    }

    batch.set(doc(db, 'tallies', ELECTION_ID), {
      electionId: ELECTION_ID,
      round: 1,
      totalVotes: 0,
      allRoundsVotes: 0,
      lastVoteId: '',
      counts: { ...EMPTY_COUNTS },
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    // Another client may have initialized simultaneously; ignore if config now exists
    const recheck = await getDoc(configRef).catch(() => null);
    if (!recheck?.exists()) {
      handleFirestoreError(error, OperationType.WRITE, 'config/election');
    }
  }
}

export interface MyVoteSummary {
  candidateId: CandidateId;
  candidateName: string;
  round: number;
  votedAt?: { seconds: number; nanoseconds: number } | null;
}

export async function checkDeviceVotedInRound(round: number): Promise<MyVoteSummary | null> {
  const voterId = getOrCreateVoterId();
  const voteId = `${round}_${voterId}`;
  try {
    const snap = await getDoc(doc(db, 'votes', voteId));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      candidateId: CandidateId;
      candidateName: string;
      round: number;
      createdAt?: { seconds: number; nanoseconds: number } | null;
    };
    return {
      candidateId: data.candidateId,
      candidateName: data.candidateName,
      round: data.round,
      votedAt: data.createdAt ?? null,
    };
  } catch (error) {
    console.warn('Could not check existing vote:', error);
    return null;
  }
}

export interface SubmitPublicVoteInput {
  fullName: string;
  whatsapp: string;
  candidate: Candidate;
  round: number;
}

export type SubmitVoteResult =
  | { ok: true; vote: MyVoteSummary }
  | { ok: false; code: 'already_voted' | 'duplicate' | 'closed' | 'invalid' | 'error'; message: string };

export async function submitPublicVote(input: SubmitPublicVoteInput): Promise<SubmitVoteResult> {
  const { candidate, round } = input;
  const trimmedName = input.fullName.trim().replace(/\s+/g, ' ');
  const normalizedName = normalizeFullName(trimmedName);
  const cleanPhone = sanitizeWhatsApp(input.whatsapp);

  if (trimmedName.length < 3 || normalizedName.length < 3 || trimmedName.length > 100) {
    return {
      ok: false,
      code: 'invalid',
      message: 'Informe seu nome completo (mínimo de 3 caracteres).',
    };
  }

  // Ensure initial election documents exist before committing vote batch
  try {
    await ensureElectionInitialized();
  } catch (err) {
    console.error('Initialization error before voting:', err);
    return {
      ok: false,
      code: 'error',
      message: 'Não foi possível preparar o banco de dados. Verifique sua conexão e tente novamente.',
    };
  }

  const voterId = getOrCreateVoterId();
  const existing = await checkDeviceVotedInRound(round);
  if (existing) {
    return {
      ok: false,
      code: 'already_voted',
      message: `Este aparelho já registrou voto em ${existing.candidateName} nesta rodada.`,
    };
  }

  const nameHash = await hashNormalizedName(normalizedName);
  const phoneHash = cleanPhone.length >= 10 ? await hashNormalizedPhone(cleanPhone) : null;
  const voteId = `${round}_${voterId}`;
  const nameLockId = `${round}_${nameHash}`;

  const tallyRef = doc(db, 'tallies', ELECTION_ID);
  const tallySnap = await getDoc(tallyRef).catch(() => null);
  const prevTally = tallySnap?.exists()
    ? (tallySnap.data() as { totalVotes?: number; allRoundsVotes?: number })
    : null;
  const nextAllRoundsVotes = prevTally
    ? (typeof prevTally.allRoundsVotes === 'number'
        ? prevTally.allRoundsVotes
        : (prevTally.totalVotes ?? 0)) + 1
    : null;

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'votes', voteId), {
      round,
      electionId: ELECTION_ID,
      candidateId: candidate.id,
      candidateName: candidate.name,
      ownerUid: voterId,
      nameHash,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'participants', voteId), {
      round,
      electionId: ELECTION_ID,
      ownerUid: voterId,
      fullName: trimmedName,
      normalizedName,
      nameHash,
      whatsapp: cleanPhone,
      email: '',
      candidateId: candidate.id,
      candidateName: candidate.name,
      votedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'nameLocks', nameLockId), {
      round,
      nameHash,
      ownerUid: voterId,
      createdAt: serverTimestamp(),
    });

    if (phoneHash) {
      batch.set(doc(db, 'phoneLocks', `${round}_${phoneHash}`), {
        round,
        phoneHash,
        ownerUid: voterId,
        createdAt: serverTimestamp(),
      });
    }

    const tallyUpdate: Record<string, unknown> = {
      totalVotes: increment(1),
      lastVoteId: voteId,
      [`counts.${candidate.id}`]: increment(1),
      updatedAt: serverTimestamp(),
    };
    if (nextAllRoundsVotes !== null) {
      tallyUpdate.allRoundsVotes = nextAllRoundsVotes;
    }
    batch.update(tallyRef, tallyUpdate);

    await batch.commit();

    return {
      ok: true,
      vote: {
        candidateId: candidate.id,
        candidateName: candidate.name,
        round,
        votedAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Firestore vote submission failed:', msg);

    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('already')) {
      const cfgSnap = await getDoc(doc(db, 'config', 'election')).catch(() => null);
      if (cfgSnap?.exists() && (cfgSnap.data() as ElectionConfig).status === 'closed') {
        return {
          ok: false,
          code: 'closed',
          message: 'A votação está encerrada nesta rodada.',
        };
      }
      const recheck = await checkDeviceVotedInRound(round).catch(() => null);
      if (recheck) {
        return {
          ok: false,
          code: 'already_voted',
          message: `Este aparelho já registrou voto em ${recheck.candidateName} nesta rodada.`,
        };
      }
      return {
        ok: false,
        code: 'duplicate',
        message: 'Já existe um voto registrado com este nome completo ou WhatsApp nesta rodada.',
      };
    }

    return {
      ok: false,
      code: 'error',
      message: 'Erro ao gravar o voto no banco de dados. Verifique sua conexão e tente novamente.',
    };
  }
}

// ---------------------------------------------------------------------------
// Password-Only Admin Actions (Hash verified atomically inside Firestore rules)
// ---------------------------------------------------------------------------

export async function setupAdminPasscode(
  passcode: string,
): Promise<{ ok: true; proof: string } | { ok: false; error: string }> {
  const trimmed = passcode.trim();
  if (trimmed.length < 4 || trimmed.length > 128) {
    return { ok: false, error: 'A senha deve ter pelo menos 4 caracteres.' };
  }
  await ensureElectionInitialized();
  const proof = await hashAdminPasscode(trimmed);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'config', 'adminAuth'), {
      passcodeHash: proof,
      lastProofHash: proof,
      configuredAt: serverTimestamp(),
      lastActionAt: serverTimestamp(),
    });
    batch.update(doc(db, 'config', 'election'), {
      adminConfigured: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, proof };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Admin passcode setup failed:', msg);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('already')) {
      return { ok: false, error: 'A senha do administrador já está configurada.' };
    }
    return { ok: false, error: 'Não foi possível salvar a senha agora. Tente novamente.' };
  }
}

export async function verifyAdminPasscode(
  passcode: string,
): Promise<{ ok: true; proof: string } | { ok: false; error: string }> {
  const trimmed = passcode.trim();
  if (!trimmed) {
    return { ok: false, error: 'Digite a senha do administrador.' };
  }
  const proof = await hashAdminPasscode(trimmed);
  try {
    await updateDoc(doc(db, 'config', 'adminAuth'), {
      lastProofHash: proof,
      lastActionAt: serverTimestamp(),
    });
    return { ok: true, proof };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      return { ok: false, error: 'Senha incorreta.' };
    }
    console.error('Admin passcode check failed:', msg);
    return { ok: false, error: 'Erro de conexão ao verificar a senha.' };
  }
}

export async function setVotingStatusWithProof(
  config: ElectionConfig,
  status: 'open' | 'closed',
  proof: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'config', 'adminAuth'), {
      lastProofHash: proof,
      lastActionAt: serverTimestamp(),
    });
    batch.update(doc(db, 'config', 'election'), {
      status,
      updatedAt: serverTimestamp(),
      updatedBy: 'Administrador',
    });
    batch.set(doc(db, 'auditLogs', makeLogId()), {
      action: status === 'open' ? 'open_voting' : 'close_voting',
      description:
        status === 'open'
          ? `Votação reaberta na rodada #${config.round}.`
          : `Votação encerrada oficialmente na rodada #${config.round}.`,
      adminEmail: 'Administrador',
      adminUid: 'admin',
      round: config.round,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'config/election');
  }
}

export async function setResultsVisibilityWithProof(
  config: ElectionConfig,
  hideResultsUntilClosed: boolean,
  proof: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'config', 'adminAuth'), {
      lastProofHash: proof,
      lastActionAt: serverTimestamp(),
    });
    batch.update(doc(db, 'config', 'election'), {
      hideResultsUntilClosed,
      updatedAt: serverTimestamp(),
      updatedBy: 'Administrador',
    });
    batch.set(doc(db, 'auditLogs', makeLogId()), {
      action: 'toggle_visibility',
      description: hideResultsUntilClosed
        ? `Resultados ocultados até o encerramento (rodada #${config.round}).`
        : `Resultados liberados em tempo real (rodada #${config.round}).`,
      adminEmail: 'Administrador',
      adminUid: 'admin',
      round: config.round,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'config/election');
  }
}

export async function resetVotingRoundWithProof(
  config: ElectionConfig,
  previousTotalVotes: number,
  proof: string,
): Promise<number> {
  const nextRound = config.round + 1;
  const tallyRef = doc(db, 'tallies', ELECTION_ID);
  const tallySnap = await getDoc(tallyRef).catch(() => null);
  const prevTally = tallySnap?.exists() ? (tallySnap.data() as { totalVotes?: number; allRoundsVotes?: number }) : null;
  const keepAllRoundsVotes =
    typeof prevTally?.allRoundsVotes === 'number'
      ? prevTally.allRoundsVotes
      : (prevTally?.totalVotes ?? previousTotalVotes);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'config', 'adminAuth'), {
      lastProofHash: proof,
      lastActionAt: serverTimestamp(),
    });
    batch.update(doc(db, 'config', 'election'), {
      round: nextRound,
      status: 'open',
      updatedAt: serverTimestamp(),
      updatedBy: 'Administrador',
    });
    batch.update(tallyRef, {
      round: nextRound,
      totalVotes: 0,
      allRoundsVotes: keepAllRoundsVotes,
      lastVoteId: '',
      counts: { ...EMPTY_COUNTS },
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', makeLogId()), {
      action: 'reset_voting',
      description: `Votação reiniciada para rodada #${nextRound}. Rodada #${config.round} arquivada com ${previousTotalVotes} votos.`,
      adminEmail: 'Administrador',
      adminUid: 'admin',
      round: nextRound,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return nextRound;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/election');
  }
}

// ---------------------------------------------------------------------------
// Owner-Only Private PII Reads (Strict Firestore isAdmin() gate)
// ---------------------------------------------------------------------------

export async function fetchAdminParticipants(round?: number): Promise<ParticipantRecord[]> {
  try {
    const base = collection(db, 'participants');
    const q = round
      ? query(base, where('round', '==', round), orderBy('votedAt', 'desc'), limit(500))
      : query(base, orderBy('votedAt', 'desc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ParticipantRecord, 'id'>) }));
  } catch {
    try {
      const base = collection(db, 'participants');
      const q = round ? query(base, where('round', '==', round), limit(500)) : query(base, limit(500));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ParticipantRecord, 'id'>),
      }));
      return list.sort((a, b) => (b.votedAt?.seconds ?? 0) - (a.votedAt?.seconds ?? 0));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'participants');
    }
  }
}

export async function fetchAdminAuditLogs(): Promise<AuditLog[]> {
  try {
    const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}
