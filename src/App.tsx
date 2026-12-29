import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Flame,
  Loader2,
  MessageCircle,
  Shield,
  ShieldCheck,
  Vote,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  ELECTION_ID,
  googleProvider,
  testConnection,
} from './firebase';
import type {
  Candidate,
  ElectionConfig,
  ParticipantRecord,
  Tally,
} from './types';
import {
  computeRanking,
  DEFAULT_CANDIDATES,
  EMPTY_COUNTS,
  formatTimestampPtBR,
  formatWhatsAppInput,
  getWhatsAppShareUrl,
} from './utils/normalize';
import { checkUserVotedInRound, submitVote } from './services/electionService';
import { BbqImage } from './components/BbqImage';
import { VoteModal } from './components/VoteModal';
import { OfficialResult } from './components/OfficialResult';
import { ResultsPanel } from './components/ResultsPanel';
import { ShareModal } from './components/ShareModal';
import { AdminPanel } from './components/AdminPanel';

const HERO_IMG = '/src/assets/images/hero_churrasco_1798559870992.jpg';
const BRASA_IMG = '/src/assets/images/brasa_carvao_1798559870895.jpg';
const PICANHA_IMG = '/src/assets/images/picanha_corte_1798559871155.jpg';
const FOGO_IMG = '/src/assets/images/fogo_churrasqueira_1798559872786.jpg';

type ActiveTab = 'vote' | 'results' | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('vote');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [config, setConfig] = useState<ElectionConfig | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>(DEFAULT_CANDIDATES);
  const [tally, setTally] = useState<Tally>({
    electionId: ELECTION_ID,
    round: 1,
    totalVotes: 0,
    counts: { ...EMPTY_COUNTS },
  });

  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [myVote, setMyVote] = useState<ParticipantRecord | null>(null);
  const [checkingVote, setCheckingVote] = useState(false);

  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  // Startup connection check
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener & admin role resolution
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser?.displayName) {
        setFullName((prev) => (prev.trim() ? prev : nextUser.displayName ?? ''));
      }
      if (!nextUser || !nextUser.emailVerified) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      if (nextUser.email === BOOTSTRAP_ADMIN_EMAIL) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }
      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdmin(adminSnap.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // Public election config live subscription
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'config', 'election'),
      (snap) => {
        if (snap.exists()) {
          setConfig(snap.data() as ElectionConfig);
        } else {
          setConfig(null);
        }
        setConfigLoaded(true);
      },
      (err) => {
        console.error('Erro ao ler configuração:', err.message);
        setConfigLoaded(true);
      },
    );
    return unsub;
  }, []);

  // Public candidates live subscription
  useEffect(() => {
    const q = query(collection(db, 'candidates'), orderBy('order', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          setCandidates(snap.docs.map((d) => d.data() as Candidate));
        }
      },
      (err) => {
        console.error('Erro ao ler candidatos:', err.message);
      },
    );
    return unsub;
  }, []);

  const isAdminUnlocked = isAdmin && Boolean(adminToken);

  const canReadTally = useMemo(() => {
    if (!config) return false;
    if (isAdminUnlocked) return true;
    return config.status === 'closed' || !config.hideResultsUntilClosed;
  }, [config, isAdminUnlocked]);

  // Live tally subscription (strictly gated when hidden)
  useEffect(() => {
    if (!canReadTally || !authReady) return;
    const unsub = onSnapshot(
      doc(db, 'tallies', ELECTION_ID),
      (snap) => {
        if (snap.exists()) {
          setTally(snap.data() as Tally);
        }
      },
      (err) => {
        console.error('Erro ao ler apuração:', err.message);
      },
    );
    return unsub;
  }, [canReadTally, authReady]);

  // Check if current verified user already voted in the active round
  const activeRound = config?.round ?? 1;
  const userUid = user?.uid;
  useEffect(() => {
    if (!authReady || !userUid || !config) {
      setMyVote(null);
      return;
    }
    let cancelled = false;
    setCheckingVote(true);
    checkUserVotedInRound(userUid, activeRound)
      .then((rec) => {
        if (!cancelled) setMyVote(rec);
      })
      .catch(() => {
        if (!cancelled) setMyVote(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingVote(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, userUid, activeRound, config]);

  const ranking = useMemo(
    () => computeRanking(candidates, tally.counts, tally.totalVotes),
    [candidates, tally.counts, tally.totalVotes],
  );

  const isClosed = config?.status === 'closed';
  const hideResultsForVisitor = Boolean(
    config?.hideResultsUntilClosed && !isClosed && !isAdminUnlocked,
  );

  const handleSignIn = async () => {
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') return;
      setAuthNotice('Não foi possível concluir a verificação com o Google. Tente novamente.');
    }
  };

  const handleSignOut = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // Ignore network errors on sign-out cleanup
      }
    }
    setAdminToken(null);
    await signOut(auth);
    setMyVote(null);
  };

  const handleConfirmVote = async () => {
    if (!selectedCandidate || !user || !config) return;
    setSubmittingVote(true);
    setVoteError(null);
    const result = await submitVote({
      user,
      fullName,
      whatsapp,
      candidate: selectedCandidate,
      round: config.round,
    });
    setSubmittingVote(false);
    if (result.ok) {
      setMyVote(result.record);
      setSelectedCandidate(null);
      setActiveTab('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setVoteError(result.message);
    }
  };

  const jumpToCandidates = () => {
    setActiveTab('vote');
    window.setTimeout(() => {
      document.getElementById('lista-candidatos')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  return (
    <div className="min-h-screen bg-[#060B08] text-[#F5F2E9] pb-24 md:pb-12">
      {/* Top Bar Contract: 3 zones, 1 row, clean single-line labels */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#192C21] bg-[#060B08]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('vote')}
            className="font-display text-2xl font-extrabold tracking-wide text-[#F2B705] whitespace-nowrap shrink-0"
          >
            BOFETE 2027
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('vote')}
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
              onClick={() => setActiveTab('results')}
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
              onClick={() => setActiveTab('admin')}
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
              onClick={() => setShareOpen(true)}
              className="min-h-[38px] rounded-xl bg-[#F2B705] px-4 py-1.5 text-xs font-bold text-[#06110A] hover:bg-[#FFD147] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Compartilhar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-8">
        {authNotice ? (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">
            {authNotice}
          </div>
        ) : null}

        {configLoaded && !config && activeTab !== 'admin' ? (
          <div className="rounded-2xl border border-[#F2B705]/35 bg-[#0F2116] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#F2B705]">
                Votação aguardando abertura oficial
              </p>
              <p className="text-xs text-[#C7D2C9] mt-1">
                O administrador precisa acessar o painel e clicar em “Inicializar eleição oficial”
                para liberar os votos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className="min-h-[44px] rounded-xl bg-[#F2B705] px-5 py-2.5 text-xs font-bold text-[#06110A] hover:bg-[#FFD147] transition-colors whitespace-nowrap shrink-0"
            >
              Ir para o painel Admin
            </button>
          </div>
        ) : null}

        {activeTab === 'vote' ? (
          <>
            {/* Official Closed Result Banner */}
            {isClosed && config ? (
              <OfficialResult
                ranking={ranking}
                totalVotes={tally.totalVotes}
                round={config.round}
              />
            ) : null}

            {/* Cinematic BBQ Hero */}
            <section className="relative rounded-3xl overflow-hidden border border-[#1E3527] bg-[#09150E]">
              <div className="absolute inset-0">
                <BbqImage
                  src={HERO_IMG}
                  alt="Churrasqueira com picanha dourando na brasa em Bofete"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060B08] via-[#060B08]/75 to-[#060B08]/45 sm:bg-gradient-to-r sm:from-[#060B08]/95 sm:via-[#060B08]/75 sm:to-[#060B08]/35" />
              </div>

              <div className="relative px-6 py-10 sm:px-10 sm:py-14 lg:py-16 max-w-2xl">
                <p className="text-xs font-medium text-[#F2B705] flex items-center gap-2">
                  <span>
                    {isClosed ? 'Votação encerrada' : 'Votação aberta'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Rodada {config?.round ?? 1}</span>
                </p>

                <h1 className="mt-3 font-display text-4xl sm:text-6xl font-extrabold leading-[0.98] text-[#F5F2E9] text-balance">
                  🥩 BOFETE 2027 🔥
                  <span className="block text-[#F2B705] mt-1">CHURRASQUEIRO OFICIAL</span>
                </h1>

                <p className="mt-4 text-sm sm:text-base font-medium text-[#DCE4DD] leading-relaxed max-w-xl">
                  QUEM SERÁ O MAIS VOTADO PARA SER O CHURRASQUEIRO OFICIAL DE BOFETE?
                </p>

                <div className="mt-7 flex flex-col sm:flex-row gap-3">
                  {!isClosed ? (
                    <button
                      type="button"
                      onClick={jumpToCandidates}
                      className="min-h-[50px] rounded-xl bg-[#F2B705] px-7 py-3 text-sm font-bold text-[#06110A] hover:bg-[#FFD147] active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <Vote className="h-4 w-4" />
                      Votar agora
                    </button>
                  ) : null}
                  <a
                    href={getWhatsAppShareUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[50px] rounded-xl border border-[#2C4B38] bg-[#0B1C12]/90 px-6 py-3 text-sm font-semibold text-[#F5F2E9] hover:border-[#F2B705]/60 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4 text-[#F2B705]" />
                    COMPARTILHAR NO WHATSAPP
                  </a>
                </div>
              </div>
            </section>

            {/* Voter Identification & Candidates */}
            {!isClosed ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Voter Identification */}
                <section className="lg:col-span-4 rounded-3xl border border-[#1E3527] bg-[#0B1710] p-6">
                  <p className="text-xs font-medium text-[#F2B705]">Passo 1 · Identificação</p>
                  <h2 className="mt-1 font-display text-3xl font-bold text-[#F5F2E9] leading-none">
                    Seus dados
                  </h2>

                  {checkingVote ? (
                    <div className="mt-6 flex items-center gap-2 text-sm text-[#A9B8AC]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#F2B705]" />
                      Verificando seu registro...
                    </div>
                  ) : myVote ? (
                    <div className="mt-5 rounded-2xl border border-[#2E7D4A]/50 bg-[#0D2115] p-5">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="h-5 w-5 text-[#F2B705] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-[#F5F2E9]">Voto confirmado</p>
                          <p className="mt-1 text-sm text-[#D6E0D8]">
                            Você votou em{' '}
                            <strong className="text-[#F2B705]">{myVote.candidateName}</strong>.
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
                      {!user ? (
                        <button
                          type="button"
                          onClick={() => void handleSignIn()}
                          className="w-full min-h-[46px] rounded-xl bg-[#F5F2E9] px-4 py-2.5 text-sm font-semibold text-[#06110A] hover:bg-white transition-colors flex items-center justify-center gap-2"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          Verificar conta Google
                        </button>
                      ) : (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1E3B29] bg-[#0F2418] px-3.5 py-2.5 text-xs text-[#C8EBD2]">
                          <span className="truncate">{user.email}</span>
                          <button
                            type="button"
                            onClick={() => void handleSignOut()}
                            className="text-[#F2B705] hover:underline shrink-0 font-medium"
                          >
                            Trocar
                          </button>
                        </div>
                      )}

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
                          WhatsApp (opcional)
                        </label>
                        <input
                          id="voter-whatsapp"
                          type="tel"
                          inputMode="tel"
                          maxLength={16}
                          value={whatsapp}
                          onChange={(e) => setWhatsapp(formatWhatsAppInput(e.target.value))}
                          placeholder="(11) 99999-9999"
                          className="w-full min-h-[48px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25 font-mono-num"
                        />
                      </div>

                      <p className="text-xs text-[#8E9E92] leading-relaxed">
                        A verificação por conta Google impede votos duplicados e nomes falsos. Seu
                        e-mail e telefone ficam privados.
                      </p>
                    </div>
                  )}
                </section>

                {/* Right Column: The 5 Candidates */}
                <section id="lista-candidatos" className="lg:col-span-8 space-y-4">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-[#F2B705]">Passo 2 · Escolha única</p>
                      <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#F5F2E9] leading-none">
                        Candidatos oficiais
                      </h2>
                    </div>
                    <span className="font-mono-num text-xs text-[#A9B8AC]">5 concorrentes</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {candidates.map((candidate, index) => {
                      const isMyChoice = myVote?.candidateId === candidate.id;
                      const voteDisabled = !config || Boolean(myVote) || isClosed;
                      return (
                        <article
                          key={candidate.id}
                          className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 transition-colors ${
                            isMyChoice
                              ? 'border-[#F2B705]/60 bg-[#122419]'
                              : 'border-[#1E3527] bg-[#0B1710] hover:border-[#2F4F3C]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="font-mono-num text-xs text-[#F2B705]">
                                0{index + 1}.
                              </span>
                              <h3 className="mt-1 font-display text-4xl font-bold text-[#F5F2E9] leading-none">
                                {candidate.name}
                              </h3>
                              <p className="mt-2 text-sm text-[#A9B8AC]">{candidate.specialty}</p>
                            </div>
                            <Flame
                              className={`h-5 w-5 shrink-0 ${
                                isMyChoice ? 'text-[#F2B705]' : 'text-[#2D4D39]'
                              }`}
                            />
                          </div>

                          <button
                            type="button"
                            disabled={voteDisabled}
                            onClick={() => {
                              setVoteError(null);
                              setSelectedCandidate(candidate);
                            }}
                            className={`w-full min-h-[50px] rounded-xl text-sm font-bold tracking-wide transition-all flex items-center justify-center gap-2 ${
                              isMyChoice
                                ? 'bg-[#173523] text-[#F2B705] border border-[#F2B705]/40'
                                : voteDisabled
                                  ? 'bg-[#122018] text-[#66786B] cursor-not-allowed'
                                  : 'bg-[#F2B705] text-[#06110A] hover:bg-[#FFD147] active:scale-[0.98]'
                            }`}
                          >
                            {isMyChoice ? (
                              <>
                                <CheckCircle2 className="h-4 w-4" />
                                SEU VOTO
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

            {/* Live Results Preview right below voting */}
            <ResultsPanel
              ranking={ranking}
              totalVotes={tally.totalVotes}
              isHiddenForUser={hideResultsForVisitor}
              isClosed={isClosed}
              round={config?.round ?? 1}
              isAdminView={Boolean(config?.hideResultsUntilClosed && !isClosed && isAdminUnlocked)}
            />

            {/* Thematic BBQ Photography Trio */}
            <section aria-label="Clima do churrasco BOFETE 2027" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            {isClosed && config ? (
              <OfficialResult
                ranking={ranking}
                totalVotes={tally.totalVotes}
                round={config.round}
              />
            ) : null}
            <ResultsPanel
              ranking={ranking}
              totalVotes={tally.totalVotes}
              isHiddenForUser={hideResultsForVisitor}
              isClosed={isClosed}
              round={config?.round ?? 1}
              isAdminView={Boolean(config?.hideResultsUntilClosed && !isClosed && isAdminUnlocked)}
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
            user={user}
            isAdmin={isAdmin}
            adminToken={adminToken}
            onAdminTokenChange={setAdminToken}
            config={config}
            ranking={ranking}
            totalVotes={tally.totalVotes}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 mt-12 pt-6 border-t border-[#18291F] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7E9284]">
        <span>BOFETE 2027 · Eleição Oficial do Churrasqueiro</span>
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="hover:text-[#F2B705] transition-colors"
        >
          Compartilhar link no WhatsApp
        </button>
      </footer>

      {/* Mobile Bottom Navigation Bar (Compact: h-14, keeps total sticky < 15% of viewport) */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-[#1A2E22] bg-[#060B08]/95 backdrop-blur-md grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => setActiveTab('vote')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'vote' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <Vote className="h-4 w-4" />
          <span>Votar</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('results')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'results' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Apuração</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('admin')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'admin' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <Shield className="h-4 w-4" />
          <span>Admin</span>
        </button>
      </nav>

      <VoteModal
        candidate={selectedCandidate}
        user={user}
        fullName={fullName}
        whatsapp={whatsapp}
        onFullNameChange={setFullName}
        onWhatsappChange={setWhatsapp}
        onSignIn={handleSignIn}
        onConfirm={handleConfirmVote}
        onClose={() => {
          if (!submittingVote) setSelectedCandidate(null);
        }}
        submitting={submittingVote}
        errorMessage={voteError}
      />

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
