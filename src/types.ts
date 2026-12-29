export type CandidateId = 'sidao' | 'gabriel' | 'thiago' | 'cesar' | 'matheus';

export interface ElectionConfig {
  electionId: 'bofete-2027';
  title: string;
  subtitle: string;
  status: 'open' | 'closed';
  hideResultsUntilClosed: boolean;
  round: number;
  adminConfigured?: boolean;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
  updatedBy: string;
}

export interface Candidate {
  id: CandidateId;
  name: string;
  specialty: string;
  order: number;
  active: boolean;
}

export interface TallyCounts {
  sidao: number;
  gabriel: number;
  thiago: number;
  cesar: number;
  matheus: number;
}

export interface Tally {
  electionId: 'bofete-2027';
  round: number;
  totalVotes: number;
  allRoundsVotes?: number;
  lastVoteId?: string;
  counts: TallyCounts;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export interface ParticipantRecord {
  id: string;
  round: number;
  electionId: string;
  ownerUid: string;
  fullName: string;
  normalizedName: string;
  nameHash: string;
  phoneHash?: string;
  whatsapp: string;
  email: string;
  candidateId?: CandidateId;
  candidateName?: string;
  votedAt?: { seconds: number; nanoseconds: number } | null;
}

export type AuditAction =
  | 'init_election'
  | 'open_voting'
  | 'close_voting'
  | 'toggle_visibility'
  | 'reset_voting'
  | 'add_admin';

export interface AuditLog {
  id: string;
  action: AuditAction;
  description: string;
  adminEmail: string;
  adminUid: string;
  round: number;
  createdAt?: { seconds: number; nanoseconds: number } | null;
}

export interface RankedCandidate extends Candidate {
  votes: number;
  percentage: number;
  rank: number;
  isLeader: boolean;
  isTied: boolean;
}
