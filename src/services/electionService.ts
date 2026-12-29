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
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, ELECTION_ID, handleFirestoreError, OperationType } from '../firebase';
import type { AuditLog, Candidate, ElectionConfig, ParticipantRecord } from '../types';
import {
  DEFAULT_CANDIDATES,
  EMPTY_COUNTS,
  hashNormalizedName,
  normalizeFullName,
  sanitizeWhatsApp,
} from '../utils/normalize';

function makeLogId(): string {
  return `log_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function initializeElection(user: User): Promise<void> {
  const email = user.email ?? 'admin';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'config', 'election'), {
      electionId: ELECTION_ID,
      title: 'BOFETE 2027 — Churrasqueiro Oficial',
      subtitle: 'Quem será o mais votado para ser o Churrasqueiro Oficial de Bofete?',
      status: 'open',
      hideResultsUntilClosed: false,
      round: 1,
      updatedAt: serverTimestamp(),
      updatedBy: email,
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
      counts: { ...EMPTY_COUNTS },
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'auditLogs', makeLogId()), {
      action: 'init_election',
      description: 'Eleição BOFETE 2027 inicializada com 5 candidatos e votação aberta.',
      adminEmail: email,
      adminUid: user.uid,
      round: 1,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/election');
  }
}

export async function checkUserVotedInRound(
  uid: string,
  round: number,
): Promise<ParticipantRecord | null> {
  const docId = `${round}_${uid}`;
  try {
    const snap = await getDoc(doc(db, 'participants', docId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ParticipantRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `participants/${docId}`);
  }
}

export interface SubmitVoteInput {
  user: User;
  fullName: string;
  whatsapp: string;
  candidate: Candidate;
  round: number;
}

export type SubmitVoteResult =
  | { ok: true; record: ParticipantRecord }
  | { ok: false; code: 'already_voted' | 'duplicate_name' | 'closed' | 'invalid' | 'error'; message: string };

export async function submitVote(input: SubmitVoteInput): Promise<SubmitVoteResult> {
  const { user, candidate, round } = input;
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

  const nameHash = await hashNormalizedName(normalizedName);
  const voteId = `${round}_${user.uid}`;
  const lockId = `${round}_${nameHash}`;

  const existing = await checkUserVotedInRound(user.uid, round);
  if (existing) {
    return {
      ok: false,
      code: 'already_voted',
      message: `Sua conta já registrou voto em ${existing.candidateName} nesta rodada.`,
    };
  }

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'votes', voteId), {
      round,
      electionId: ELECTION_ID,
      candidateId: candidate.id,
      candidateName: candidate.name,
      ownerUid: user.uid,
      nameHash,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'participants', voteId), {
      round,
      electionId: ELECTION_ID,
      ownerUid: user.uid,
      fullName: trimmedName,
      normalizedName,
      nameHash,
      whatsapp: cleanPhone,
      email: user.email ?? '',
      candidateId: candidate.id,
      candidateName: candidate.name,
      votedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'nameLocks', lockId), {
      round,
      nameHash,
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'tallies', ELECTION_ID), {
      totalVotes: increment(1),
      [`counts.${candidate.id}`]: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      ok: true,
      record: {
        id: voteId,
        round,
        electionId: ELECTION_ID,
        ownerUid: user.uid,
        fullName: trimmedName,
        normalizedName,
        nameHash,
        whatsapp: cleanPhone,
        email: user.email ?? '',
        candidateId: candidate.id,
        candidateName: candidate.name,
        votedAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Vote submission failed:', msg);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('already')) {
      const recheck = await checkUserVotedInRound(user.uid, round).catch(() => null);
      if (recheck) {
        return {
          ok: false,
          code: 'already_voted',
          message: `Sua conta já registrou voto em ${recheck.candidateName} nesta rodada.`,
        };
      }
      return {
        ok: false,
        code: 'duplicate_name',
        message:
          'Não foi possível registrar: este nome completo já votou nesta rodada ou a votação está encerrada.',
      };
    }
    return {
      ok: false,
      code: 'error',
      message: 'Erro ao gravar o voto. Verifique sua conexão e tente novamente.',
    };
  }
}

export async function setVotingStatus(
  user: User,
  config: ElectionConfig,
  status: 'open' | 'closed',
): Promise<void> {
  const email = user.email ?? 'admin';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'config', 'election'), {
      status,
      updatedAt: serverTimestamp(),
      updatedBy: email,
    });
    batch.set(doc(db, 'auditLogs', makeLogId()), {
      action: status === 'open' ? 'open_voting' : 'close_voting',
      description:
        status === 'open'
          ? `Votação reaberta na rodada #${config.round}.`
          : `Votação encerrada oficialmente na rodada #${config.round}.`,
      adminEmail: email,
      adminUid: user.uid,
      round: config.round,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'config/election');
  }
}

export async function setResultsVisibility(
  user: User,
  config: ElectionConfig,
  hideResultsUntilClosed: boolean,
): Promise<void> {
  const email = user.email ?? 'admin';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'config', 'election'), {
      hideResultsUntilClosed,
      updatedAt: serverTimestamp(),
      updatedBy: email,
    });
    batch.set(doc(db, 'auditLogs', makeLogId()), {
      action: 'toggle_visibility',
      description: hideResultsUntilClosed
        ? `Resultados ocultados até o encerramento (rodada #${config.round}).`
        : `Resultados liberados em tempo real (rodada #${config.round}).`,
      adminEmail: email,
      adminUid: user.uid,
      round: config.round,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'config/election');
  }
}

export async function resetVotingRound(
  user: User,
  config: ElectionConfig,
  previousTotalVotes: number,
): Promise<void> {
  const email = user.email ?? 'admin';
  const nextRound = config.round + 1;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'config', 'election'), {
      round: nextRound,
      status: 'open',
      updatedAt: serverTimestamp(),
      updatedBy: email,
    });
    batch.update(doc(db, 'tallies', ELECTION_ID), {
      round: nextRound,
      totalVotes: 0,
      counts: { ...EMPTY_COUNTS },
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', makeLogId()), {
      action: 'reset_voting',
      description: `Votação reiniciada para rodada #${nextRound}. Rodada #${config.round} arquivada com ${previousTotalVotes} votos.`,
      adminEmail: email,
      adminUid: user.uid,
      round: nextRound,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/election');
  }
}

export async function fetchAdminParticipants(round?: number): Promise<ParticipantRecord[]> {
  try {
    const base = collection(db, 'participants');
    const q = round
      ? query(base, where('round', '==', round), orderBy('votedAt', 'desc'), limit(500))
      : query(base, orderBy('votedAt', 'desc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ParticipantRecord, 'id'>) }));
  } catch (error) {
    // Fallback without orderBy if composite index isn't created yet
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
