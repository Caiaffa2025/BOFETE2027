import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Flame,
  MessageCircle,
  Shield,
  Volume2,
  VolumeX,
  Vote,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, BOOTSTRAP_ADMIN_EMAIL, db, ELECTION_ID, testConnection } from './firebase';
import type { Candidate, ElectionConfig, Tally } from './types';
import {
  computeRanking,
  DEFAULT_CANDIDATES,
  EMPTY_COUNTS,
  formatTimestampPtBR,
  formatWhatsAppInput,
  getWhatsAppShareUrl,
  sanitizeWhatsApp,
} from './utils/normalize';
import {
  checkDeviceVotedInRound,
  ensureElectionInitialized,
  submitPublicVote,
  type MyVoteSummary,
} from './services/electionService';
import { BbqImage } from './components/BbqImage';
import { VoteModal } from './components/VoteModal';
import { OfficialResult } from './components/OfficialResult';
import { ResultsPanel } from './components/ResultsPanel';
import { ShareModal } from './components/ShareModal';
import { AdminPanel } from './components/AdminPanel';
import { FireworksCanvas } from './components/FireworksCanvas';
import { BbqMascotStage } from './components/BbqMascotStage';
import { WinnerBanner } from './components/WinnerBanner';
import {
  playEmberSpark,
  playEmberTap,
  playSoftError,
  playVoteConfirm,
  setSoundEnabled,
  unlockAudio,
} from './utils/sounds';

const HERO_IMG = '/src/assets/images/hero_churrasco_1798559870992.jpg';
const BRASA_IMG = '/src/assets/images/brasa_carvao_1798559870895.jpg';
const PICANHA_IMG = '/src/assets/images/picanha_corte_1798559871155.jpg';
const FOGO_IMG = '/src/assets/images/fogo_churrasqueira_1798559872786.jpg';

type ActiveTab = 'vote' | 'results' | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('vote');
  const [adminProof, setAdminProof] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [config, setConfig] = useState<ElectionConfig | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>(DEFAULT_CANDIDATES);
  const [tally, setTally] = useState<Tally | null>({
    electionId: ELECTION_ID,
    round: 1,
    totalVotes: 0,
    allRoundsVotes: 0,
    lastVoteId: '',
    counts: { ...EMPTY_COUNTS },
  });

  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [myVote, setMyVote] = useState<MyVoteSummary | null>(null);

  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [fireworkSalvo, setFireworkSalvo] = useState(0);

  const isFirebaseOwner = Boolean(
    firebaseUser?.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL,
  );

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) {
        playEmberTap();
      }
      return next;
    });
  };

  const switchTab = (tab: ActiveTab) => {
    playEmberTap();
    setActiveTab(tab);
  };

  const handleLaunchFireworks = () => {
    if (!soundOn) {
      setSoundOn(true);
      setSoundEnabled(true);
    }
    unlockAudio();
    setFireworkSalvo((prev) => prev + 1);
  };

  // Unlock Web Audio on first user gesture so firework sounds work on every browser
  useEffect(() => {
    const handleUnlock = () => {
      if (unlockAudio()) {
        window.removeEventListener('pointerdown', handleUnlock);
        window.removeEventListener('touchstart', handleUnlock);
        window.removeEventListener('keydown', handleUnlock);
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('touchstart', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock);
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // Track optional Firebase owner session (used only inside Admin PII tabs)
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => setFirebaseUser(u));
  }, []);

  // Validate Firestore connectivity & bootstrap default election once
  useEffect(() => {
    void testConnection();
    void ensureElectionInitialized().catch((err) => {
      console.error('Could not initialize election in Firestore:', err);
    });
  }, []);

  // Real-time election config listener
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'config', 'election'),
      (snap) => {
        if (!snap.exists()) return;
        const nextConfig = snap.data() as ElectionConfig;
        setConfig(nextConfig);
        setMyVote((prev) => (prev && prev.round !== nextConfig.round ? null : prev));
      },
      (err) => {
        console.error('Config listener error:', err);
      },
    );
    return unsub;
  }, []);

  // Real-time candidates listener (bounded)
  useEffect(() => {
    const q = query(collection(db, 'candidates'), orderBy('order', 'asc'), limit(20));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        const list = snap.docs
          .map((d) => d.data() as Candidate)
          .filter((c) => c.active !== false);
        if (list.length > 0) setCandidates(list);
      },
      (err) => {
        console.error('Candidates listener error:', err);
      },
    );
    return unsub;
  }, []);

  const activeRound = config?.round ?? 1;
  const isClosed = config?.status === 'closed';
  const hideResultsForVisitor = Boolean(
    config?.hideResultsUntilClosed && !isClosed && !isFirebaseOwner,
  );
  const canSubscribeTally = Boolean(!config || isClosed || !config.hideResultsUntilClosed || isFirebaseOwner);

  // Real-time aggregate tally listener (respects hide-until-closed rules)
  useEffect(() => {
    if (!canSubscribeTally) {
      setTally(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'tallies', ELECTION_ID),
      (snap) => {
        if (!snap.exists()) return;
        setTally(snap.data() as Tally);
      },
      (err) => {
        console.warn('Tally listener error:', err);
      },
    );
    return unsub;
  }, [canSubscribeTally]);

  // Restore current device vote summary (non-PII) for the active round
  useEffect(() => {
    let active = true;
    void checkDeviceVotedInRound(activeRound).then((found) => {
      if (active) setMyVote(found);
    });
    return () => {
      active = false;
    };
  }, [activeRound]);

  const safeTally: Tally = tally ?? {
    electionId: ELECTION_ID,
    round: activeRound,
    totalVotes: 0,
    allRoundsVotes: 0,
    lastVoteId: '',
    counts: { ...EMPTY_COUNTS },
  };

  const ranking = useMemo(
    () => computeRanking(candidates, safeTally.counts, safeTally.totalVotes),
    [candidates, safeTally.counts, safeTally.totalVotes],
  );

  const rankingById = useMemo(
    () => new Map(ranking.map((item) => [item.id, item])),
    [ranking],
  );

  const handleConfirmVote = async () => {
    if (!selectedCandidate) return;
    const trimmedName = fullName.trim().replace(/\s+/g, ' ');
    if (trimmedName.length < 3) {
      playSoftError();
      setVoteError('Informe seu nome completo (mínimo de 3 caracteres).');
      return;
    }
    const cleanPhone = sanitizeWhatsApp(whatsapp);
    if (cleanPhone.length < 10 || cleanPhone.length > 11) {
      playSoftError();
      setVoteError('Informe seu número de telefone/WhatsApp com DDD (10 ou 11 dígitos).');
      return;
    }

    setSubmittingVote(true);
    setVoteError(null);
    try {
      const result = await submitPublicVote({
        fullName: trimmedName,
        whatsapp,
        candidate: selectedCandidate,
        round: activeRound,
      });

      if (!result.ok) {
        playSoftError();
        setVoteError(result.message);
        if (result.code === 'already_voted') {
          const found = await checkDeviceVotedInRound(activeRound);
          if (found) setMyVote(found);
        }
        return;
      }

      playVoteConfirm();
      setMyVote(result.vote);
      setSelectedCandidate(null);
      setActiveTab('results');
      window.scrollTo(0, 0);
    } catch {
      playSoftError();
      setVoteError('Erro de conexão ao registrar seu voto. Tente novamente.');
    } finally {
      setSubmittingVote(false);
    }
  };

  const jumpToCandidates = () => {
    playEmberSpark();
    setActiveTab('vote');
    window.setTimeout(() => {
      document.getElementById('lista-candidatos')?.scrollIntoView();
    }, 0);
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#060B08] text-[#F5F2E9] pb-24 md:pb-12">
      <FireworksCanvas active={activeTab === 'vote'} salvoTrigger={fireworkSalvo} />
      {/* Top Bar */}
      <header className="w-full border-b border-[#192C21] bg-[#060B08]">
        <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between gap-3 sm:gap-6 md:gap-8 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => switchTab('vote')}
            className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F2B705] whitespace-nowrap shrink-0"
          >
            BOFETE 2027
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => switchTab('vote')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'vote'
                  ? 'text-[#F2B705]'
                  : 'text-[#C7D2C9] hover:text-[#F5F2E9]'
              }`}
            >
              Votar
            </button>
            <button
              type="button"
              onClick={() => switchTab('results')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'results'
                  ? 'text-[#F2B705]'
                  : 'text-[#C7D2C9] hover:text-[#F5F2E9]'
              }`}
            >
              Apuração
            </button>
            <button
              type="button"
              onClick={() => switchTab('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'admin'
                  ? 'text-[#F2B705]'
                  : 'text-[#C7D2C9] hover:text-[#F5F2E9]'
              }`}
            >
              Admin
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                playEmberTap();
                setShareOpen(true);
              }}
              className="min-h-[38px] rounded-xl bg-[#F2B705] px-4 py-1.5 text-xs font-bold text-[#06110A] hover:bg-[#FFD147] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Compartilhar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 lg:pt-8 space-y-6 sm:space-y-8">
        {activeTab === 'vote' ? (
          <>
            {/* Giant Official Closing Banner: Tiago Churrasqueiro Oficial · 5 Votos */}
            <WinnerBanner
              soundOn={soundOn}
              onToggleSound={toggleSound}
              onLaunchFireworks={handleLaunchFireworks}
            />

            {isClosed && config ? (
              <OfficialResult
                ranking={ranking}
                totalVotes={safeTally.totalVotes}
                round={config.round}
              />
            ) : null}

            {/* Static Responsive BBQ Hero */}
            <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-[#1E3527] bg-[#09150E]">
              <div className="absolute inset-0">
                <BbqImage
                  src={HERO_IMG}
                  alt="Churrasqueira com picanha dourando na brasa em Bofete"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060B08] via-[#060B08]/78 to-[#060B08]/45 sm:bg-gradient-to-r sm:from-[#060B08]/95 sm:via-[#060B08]/75 sm:to-[#060B08]/35" />
              </div>

              <div className="relative px-5 py-8 sm:px-8 sm:py-12 lg:px-10 lg:py-16 max-w-2xl">
                <p className="text-xs font-medium text-[#F2B705] flex flex-wrap items-center gap-2">
                  <span>Votação encerrada</span>
                  <span aria-hidden="true">·</span>
                  <span>Rodada {activeRound}</span>
                  {!hideResultsForVisitor ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {safeTally.totalVotes}{' '}
                        {safeTally.totalVotes === 1 ? 'voto' : 'votos'}
                      </span>
                    </>
                  ) : null}
                </p>

                <h1 className="mt-3 font-display text-3xl min-[400px]:text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[0.98] text-[#F5F2E9] text-balance">
                  🥩 BOFETE 2027 🔥
                  <span className="block text-[#F2B705] mt-1">CHURRASQUEIRO OFICIAL</span>
                </h1>

                <p className="mt-4 text-sm sm:text-base font-medium text-[#DCE4DD] leading-relaxed max-w-xl">
                  QUEM SERÁ O MAIS VOTADO PARA SER O CHURRASQUEIRO OFICIAL DE BOFETE?
                </p>

                <div className="mt-6 sm:mt-7 flex flex-col sm:flex-row gap-3">
                  {!isClosed ? (
                    <button
                      type="button"
                      onClick={jumpToCandidates}
                      className="min-h-[50px] rounded-xl bg-[#F2B705] px-6 sm:px-7 py-3 text-sm font-bold text-[#06110A] hover:bg-[#FFD147] flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <Vote className="h-4 w-4 shrink-0" />
                      Votar agora
                    </button>
                  ) : null}
                  <a
                    href={getWhatsAppShareUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[50px] rounded-xl border border-[#2C4B38] bg-[#0B1C12]/90 px-5 sm:px-6 py-3 text-sm font-semibold text-[#F5F2E9] hover:border-[#F2B705]/60 flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4 text-[#F2B705] shrink-0" />
                    <span className="truncate">COMPARTILHAR NO WHATSAPP</span>
                  </a>
                </div>
              </div>
            </section>

            {/* Walking BBQ Mascot + Sign + Fireworks Trigger */}
            <BbqMascotStage
              soundOn={soundOn}
              onToggleSound={toggleSound}
              onLaunchFireworks={handleLaunchFireworks}
            />

            {/* Voter Identification & Candidates */}
            {!isClosed ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
                <section className="md:col-span-5 lg:col-span-4 min-w-0 rounded-2xl sm:rounded-3xl border border-[#1E3527] bg-[#0B1710] p-5 sm:p-6">
                  <p className="text-xs font-medium text-[#F2B705]">Passo 1 · Identificação</p>
                  <h2 className="mt-1 font-display text-3xl font-bold text-[#F5F2E9] leading-none">
                    Seus dados
                  </h2>

                  {myVote ? (
                    <div className="mt-5 rounded-2xl border border-[#2E7D4A]/50 bg-[#0D2115] p-5">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="h-5 w-5 text-[#F2B705] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-[#F5F2E9]">Voto registrado em sigilo</p>
                          <p className="mt-1 text-sm text-[#D6E0D8]">
                            Seu voto foi gravado no sistema com segurança. A escolha permanece oculta.
                          </p>
                          <p className="mt-2 text-xs text-[#9BB0A1] font-mono-num">
                            {formatTimestampPtBR(myVote.votedAt)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('results')}
                        className="mt-4 w-full min-h-[44px] rounded-xl bg-[#F2B705] px-4 py-2.5 text-xs font-bold text-[#06110A] hover:bg-[#FFD147] transition-colors"
                      >
                        Acompanhar apuração ao vivo
                      </button>
                    </div>
                  ) : (
                    <div className="mt-5 space-y-4">
                      <div>
                        <label
                          htmlFor="voter-fullname"
                          className="block text-xs font-medium text-[#C7D2C9] mb-1.5"
                        >
                          Nome completo *
                        </label>
                        <input
                          id="voter-fullname"
                          type="text"
                          autoComplete="name"
                          maxLength={100}
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Seu nome e sobrenome"
                          className="w-full min-h-[48px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="voter-whatsapp"
                          className="block text-xs font-medium text-[#C7D2C9] mb-1.5"
                        >
                          Telefone / WhatsApp *
                        </label>
                        <input
                          id="voter-whatsapp"
                          type="tel"
                          inputMode="tel"
                          required
                          maxLength={16}
                          value={whatsapp}
                          onChange={(e) => setWhatsapp(formatWhatsAppInput(e.target.value))}
                          placeholder="(14) 99999-9999"
                          className="w-full min-h-[48px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25 font-mono-num"
                        />
                      </div>

                      <p className="text-xs text-[#8E9E92] leading-relaxed">
                        Apenas 1 voto por pessoa (validado por nome completo, telefone e aparelho).
                        A votação é secreta: ninguém vê em quem você votou.
                      </p>
                    </div>
                  )}
                </section>

                {/* The 5 Candidates */}
                <section id="lista-candidatos" className="md:col-span-7 lg:col-span-8 min-w-0 space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#F2B705]">Passo 2 · Escolha única</p>
                      <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#F5F2E9] leading-none">
                        Candidatos oficiais
                      </h2>
                    </div>
                    <span className="font-mono-num text-xs text-[#F2B705]">
                      {hideResultsForVisitor
                        ? '5 concorrentes'
                        : `${safeTally.totalVotes} ${safeTally.totalVotes === 1 ? 'voto' : 'votos'}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {candidates.map((candidate, index) => {
                      const voteDisabled = Boolean(myVote) || isClosed;
                      const stats = rankingById.get(candidate.id);
                      const votesCount = stats?.votes ?? 0;
                      const pct = stats?.percentage ?? 0;
                      const isLeader = Boolean(stats?.isLeader && safeTally.totalVotes > 0);
                      const isOddLast =
                        candidates.length % 2 === 1 && index === candidates.length - 1;
                      return (
                        <article
                          key={candidate.id}
                          className={`min-w-0 rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                            isOddLast ? 'sm:col-span-2' : ''
                          } ${
                            isLeader && !hideResultsForVisitor
                              ? 'border-[#F2B705]/40 bg-[#0F1F16]'
                              : 'border-[#1E3527] bg-[#0B1710]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <span className="font-mono-num text-xs text-[#F2B705]">
                                0{index + 1}.
                                {!hideResultsForVisitor && isLeader
                                  ? stats?.isTied
                                    ? ' · Empate'
                                    : ' · Líder'
                                  : ''}
                              </span>
                              <h3 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#F5F2E9] leading-none truncate">
                                {candidate.name}
                              </h3>
                              <p className="mt-2 text-sm text-[#A9B8AC]">{candidate.specialty}</p>
                            </div>
                            <Flame
                              className={`h-5 w-5 shrink-0 ${
                                isLeader && !hideResultsForVisitor ? 'text-[#F2B705]' : 'text-[#2D4D39]'
                              }`}
                            />
                          </div>

                          {!hideResultsForVisitor ? (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs font-mono-num">
                                <span className="text-[#C7D2C9]">
                                  {votesCount} {votesCount === 1 ? 'voto' : 'votos'}
                                </span>
                                <span className="text-[#F2B705] font-semibold">
                                  {pct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-[#13241A] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    isLeader ? 'bg-[#F2B705]' : 'bg-[#2E7D4A]'
                                  }`}
                                  style={{
                                    width: `${Math.max(0, Math.min(100, pct))}%`,
                                  }}
                                />
                              </div>
                            </div>
                          ) : null}

                          <button
                            type="button"
                            disabled={voteDisabled}
                            onClick={() => {
                              playEmberSpark();
                              setVoteError(null);
                              setSelectedCandidate(candidate);
                            }}
                            className={`w-full min-h-[50px] rounded-xl text-sm font-bold tracking-wide flex items-center justify-center gap-2 ${
                              myVote
                                ? 'bg-[#122018] text-[#8FA294] border border-[#1E3527] cursor-not-allowed'
                                : voteDisabled
                                  ? 'bg-[#122018] text-[#66786B] cursor-not-allowed'
                                  : 'bg-[#F2B705] text-[#06110A] hover:bg-[#FFD147]'
                            }`}
                          >
                            {myVote ? (
                              <>
                                <CheckCircle2 className="h-4 w-4 text-[#2E7D4A]" />
                                VOTO REGISTRADO
                              </>
                            ) : (
                              'VOTAR'
                            )}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : null}

            <ResultsPanel
              ranking={ranking}
              totalVotes={safeTally.totalVotes}
              isHiddenForUser={hideResultsForVisitor}
              isClosed={isClosed}
              round={activeRound}
              isAdminView={Boolean(config?.hideResultsUntilClosed && !isClosed && isFirebaseOwner)}
            />

            <section
              aria-label="Clima do churrasco BOFETE 2027"
              className="grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <figure className="relative overflow-hidden rounded-2xl border border-[#1E3527] aspect-[4/3]">
                <BbqImage
                  src={BRASA_IMG}
                  alt="Carvão em brasa aceso na churrasqueira"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                <figcaption className="absolute bottom-3 left-4 text-sm font-semibold text-[#F5F2E9]">
                  Brasa no ponto certo
                </figcaption>
              </figure>
              <figure className="relative overflow-hidden rounded-2xl border border-[#1E3527] aspect-[4/3]">
                <BbqImage
                  src={PICANHA_IMG}
                  alt="Picanha fatiada na tábua com sal grosso"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                <figcaption className="absolute bottom-3 left-4 text-sm font-semibold text-[#F5F2E9]">
                  Corte alto e sal grosso
                </figcaption>
              </figure>
              <figure className="relative overflow-hidden rounded-2xl border border-[#1E3527] aspect-[4/3]">
                <BbqImage
                  src={FOGO_IMG}
                  alt="Fogo alto assando carnes e linguiças na grelha"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                <figcaption className="absolute bottom-3 left-4 text-sm font-semibold text-[#F5F2E9]">
                  Resenha garantida em Bofete
                </figcaption>
              </figure>
            </section>
          </>
        ) : activeTab === 'results' ? (
          <div className="space-y-6">
            <WinnerBanner
              soundOn={soundOn}
              onToggleSound={toggleSound}
              onLaunchFireworks={handleLaunchFireworks}
            />
            {isClosed && config ? (
              <OfficialResult
                ranking={ranking}
                totalVotes={safeTally.totalVotes}
                round={config.round}
              />
            ) : null}
            <ResultsPanel
              ranking={ranking}
              totalVotes={safeTally.totalVotes}
              isHiddenForUser={hideResultsForVisitor}
              isClosed={isClosed}
              round={activeRound}
              isAdminView={Boolean(config?.hideResultsUntilClosed && !isClosed && isFirebaseOwner)}
            />
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              {!isClosed && !myVote ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('vote')}
                  className="min-h-[48px] rounded-xl bg-[#F2B705] px-7 py-3 text-sm font-bold text-[#06110A] hover:bg-[#FFD147] transition-colors"
                >
                  Voltar para votar
                </button>
              ) : null}
              <a
                href={getWhatsAppShareUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] rounded-xl bg-[#1D8C48] px-7 py-3 text-sm font-bold text-white hover:bg-[#23A656] transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="h-4 w-4" />
                COMPARTILHAR NO WHATSAPP
              </a>
            </div>
          </div>
        ) : (
          <AdminPanel
            adminProof={adminProof}
            onAdminProofChange={setAdminProof}
            firebaseUser={firebaseUser}
            isFirebaseOwner={isFirebaseOwner}
            config={config}
            ranking={ranking}
            totalVotes={safeTally.totalVotes}
            allRoundsVotes={safeTally.allRoundsVotes ?? safeTally.totalVotes}
          />
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 mt-10 sm:mt-12 pt-6 border-t border-[#18291F] flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left text-xs text-[#7E9284]">
        <span>BOFETE 2027 · Eleição Oficial do Churrasqueiro</span>
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
          <button
            type="button"
            onClick={toggleSound}
            className="inline-flex items-center gap-1.5 hover:text-[#F2B705] whitespace-nowrap"
            aria-label={soundOn ? 'Silenciar efeitos sonoros' : 'Ativar efeitos sonoros'}
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5 text-[#F2B705]" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{soundOn ? 'Som ativo' : 'Som desligado'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playEmberTap();
              setShareOpen(true);
            }}
            className="hover:text-[#F2B705] whitespace-nowrap"
          >
            Compartilhar link no WhatsApp
          </button>
        </div>
      </footer>

      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#1A2E22] bg-[#060B08] pb-[env(safe-area-inset-bottom)] grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => switchTab('vote')}
          className={`h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'vote' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <Vote className="h-4 w-4" />
          <span>Votar</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab('results')}
          className={`h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'results' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Apuração</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab('admin')}
          className={`h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeTab === 'admin' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <Shield className="h-4 w-4" />
          <span>Admin</span>
        </button>
      </nav>

      <VoteModal
        candidate={selectedCandidate}
        fullName={fullName}
        whatsapp={whatsapp}
        onFullNameChange={(val) => {
          setFullName(val);
          if (voteError) setVoteError(null);
        }}
        onWhatsappChange={(val) => {
          setWhatsapp(val);
          if (voteError) setVoteError(null);
        }}
        onConfirm={handleConfirmVote}
        onClose={() => {
          if (!submittingVote) {
            setVoteError(null);
            setSelectedCandidate(null);
          }
        }}
        submitting={submittingVote}
        errorMessage={voteError}
      />

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
