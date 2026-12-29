import type { Candidate, CandidateId, RankedCandidate, TallyCounts } from '../types';

export const DEFAULT_CANDIDATES: Candidate[] = [
  { id: 'sidao', name: 'Sidão', specialty: 'Mestre da brasa lenta e costela', order: 1, active: true },
  { id: 'gabriel', name: 'Gabriel', specialty: 'Ponto perfeito na picanha', order: 2, active: true },
  { id: 'thiago', name: 'Thiago', specialty: 'Especialista em fogo alto', order: 3, active: true },
  { id: 'cesar', name: 'Cesar', specialty: 'Sal grosso e corte preciso', order: 4, active: true },
  { id: 'matheus', name: 'Matheus', specialty: 'Linguiça, pão de alho e ritmo', order: 5, active: true },
];

export const EMPTY_COUNTS: TallyCounts = {
  sidao: 0,
  gabriel: 0,
  thiago: 0,
  cesar: 0,
  matheus: 0,
};

export function normalizeFullName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export async function hashNormalizedName(normalized: string): Promise<string> {
  const bytes = new TextEncoder().encode(`bofete2027::${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export function sanitizeWhatsApp(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 11);
}

export function formatWhatsAppInput(raw: string): string {
  const digits = sanitizeWhatsApp(raw);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function computeRanking(
  candidates: Candidate[],
  counts: TallyCounts | null,
  totalVotes: number,
): RankedCandidate[] {
  const safeCounts = counts ?? EMPTY_COUNTS;
  const maxVotes = Math.max(0, ...candidates.map((c) => safeCounts[c.id as CandidateId] ?? 0));
  const leaderCount = maxVotes > 0 ? candidates.filter((c) => (safeCounts[c.id] ?? 0) === maxVotes).length : 0;

  const sorted = [...candidates]
    .map((c) => {
      const votes = safeCounts[c.id] ?? 0;
      const percentage = totalVotes > 0 ? (votes / totalVotes) * 100 : 0;
      const isLeader = maxVotes > 0 && votes === maxVotes;
      return {
        ...c,
        votes,
        percentage,
        rank: 1,
        isLeader,
        isTied: isLeader && leaderCount > 1,
      };
    })
    .sort((a, b) => {
      if (b.votes !== a.votes) return b.votes - a.votes;
      return a.order - b.order;
    });

  let currentRank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.votes < sorted[idx - 1].votes) {
      currentRank = idx + 1;
    }
    return { ...item, rank: currentRank };
  });
}

export function formatTimestampPtBR(ts?: { seconds: number; nanoseconds: number } | null): string {
  if (!ts || typeof ts.seconds !== 'number') return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts.seconds * 1000));
}

export function getWhatsAppShareUrl(customUrl?: string): string {
  const targetUrl =
    customUrl ||
    (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  const message = [
    '🔥🥩 BOFETE 2027 — ELEIÇÃO OFICIAL!',
    '',
    'Quem será o nosso CHURRASQUEIRO OFICIAL?',
    'Sidão, Gabriel, Thiago, Cesar ou Matheus?',
    '',
    'Entre no link, informe seu nome e vote!',
    targetUrl,
    '',
    '🏆 Que vença o melhor churrasqueiro!',
  ].join('\n');
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}

export function getWhatsAppShareText(customUrl?: string): string {
  const targetUrl =
    customUrl ||
    (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  return [
    '🔥🥩 BOFETE 2027 — ELEIÇÃO OFICIAL!',
    'Quem será o nosso CHURRASQUEIRO OFICIAL?',
    'Sidão, Gabriel, Thiago, Cesar ou Matheus?',
    'Entre no link, informe seu nome e vote!',
    targetUrl,
    '🏆 Que vença o melhor churrasqueiro!',
  ].join('\n');
}
