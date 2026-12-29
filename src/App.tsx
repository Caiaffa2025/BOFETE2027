import { useCallback, useEffect, useMemo, useState } from 'react';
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
import type { Candidate, CandidateId, ElectionConfig, Tally } from './types';
import {
  computeRanking,
  DEFAULT_CANDIDATES,
  EMPTY_COUNTS,
  formatTimestampPtBR,
  formatWhatsAppInput,
  getWhatsAppShareUrl,
} from './utils/normalize';
import { BbqImage } from './components/BbqImage';
import { VoteModal } from './components/VoteModal';
import { OfficialResult } from './components/OfficialResult';
import { ResultsPanel } from './components/ResultsPanel';
import { ShareModal } from './components/ShareModal';
import { AdminPanel } from './components/AdminPanel';
import {
  playEmberSpark,
  playEmberTap,
  playSoftError,
  playVoteConfirm,
  setSoundEnabled,
} from './utils/sounds';

const HERO_IMG = '/src/assets/images/hero_churrasco_1798559870992.jpg';
const BRASA_IMG = '/src/assets/images/brasa_carvao_1798559870895.jpg';
const PICANHA_IMG = '/src/assets/images/picanha_corte_1798559871155.jpg';
const FOGO_IMG = '/src/assets/images/fogo_churrasqueira_1798559872786.jpg';

type ActiveTab = 'vote' | 'results' | 'admin';

interface MyVoteSummary {
  candidateId: CandidateId;
  candidateName: string;
  fullName: string;
  round: number;
  votedAt?: { seconds: number; nanoseconds: number } | null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('vote');
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [config, setConfig] = useState<ElectionConfig | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>(DEFAULT_CANDIDATES);
  const [tally, setTally] = useState<Tally | null>({
    electionId: 'bofete-2027',
    round: 1,
    totalVotes: 0,
    counts: { ...EMPTY_COUNTS },
  });

  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [myVote, setMyVote] = useState<MyVoteSummary | null>(null);

  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [voteErrorReload, setVoteErrorReload] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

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

  const fetchState = useCallback(async (tokenOverride?: string | null) => {
    try {
      const headers: Record<string, string> = {};
      const token = tokenOverride !== undefined ? tokenOverride : adminToken;
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/state', { headers, credentials: 'same-origin' });
      if (!res.ok) return;
      const text = await res.text();
      if (!text) return;
      const data = JSON.parse(text) as {
        config?: ElectionConfig;
        candidates?: Candidate[];
        tally?: Tally | null;
        myVote?: MyVoteSummary | null;
      };
      if (data.config) setConfig(data.config);
      if (Array.isArray(data.candidates) && data.candidates.length > 0) {
        setCandidates(data.candidates);
      }
      if (data.tally !== undefined) setTally(data.tally);
      if (data.myVote !== undefined) setMyVote(data.myVote);
    } catch {
      // Transient fetch error ignored; SSE stream/interval recovers automatically
    }
  }, [adminToken]);

  useEffect(() => {
    void fetchState();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchState();
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [fetchState]);

  // Real-time Server-Sent Events stream for all participants
  useEffect(() => {
    const source = new EventSource('/api/stream');
    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as {
          config: ElectionConfig;
          candidates: Candidate[];
          tally: Tally | null;
        };
        setConfig(data.config);
        if (Array.isArray(data.candidates) && data.candidates.length > 0) {
          setCandidates(data.candidates);
        }
        if (data.tally !== null) {
          setTally(data.tally);
        } else if (!adminToken) {
          setTally(null);
        }
        setMyVote((prev) => (prev && prev.round !== data.config.round ? null : prev));
      } catch {
        // Ignore malformed frame
      }
    };
    return () => {
      source.close();
    };
  }, [adminToken]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchState();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchState]);

  const safeTally: Tally = tally ?? {
    electionId: 'bofete-2027',
    round: config?.round ?? 1,
    totalVotes: 0,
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

  const isClosed = config?.status === 'closed';
  const isAdminUnlocked = Boolean(adminToken);
  const hideResultsForVisitor = Boolean(
    config?.hideResultsUntilClosed && !isClosed && !isAdminUnlocked,
  );

  const handleConfirmVote = async () => {
    if (!selectedCandidate) return;
    const trimmedName = fullName.trim().replace(/\s+/g, ' ');
    if (trimmedName.length < 3) {
      playSoftError();
      setVoteError('Informe seu nome completo (mínimo de 3 caracteres).');
      return;
    }

    setSubmittingVote(true);
    setVoteError(null);
    setVoteErrorReload(false);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'bofete-vote',
        },
        body: JSON.stringify({
          fullName: trimmedName,
          whatsapp,
          candidateId: selectedCandidate.id,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();

      if (res.redirected || res.url.includes('__cookie_check') || contentType.includes('text/html')) {
        playSoftError();
        setVoteErrorReload(true);
        setVoteError(
          res.status === 404
            ? 'Serviço de votação indisponível neste endereço (erro 404). Verifique se o app está publicado corretamente.'
            : 'Sua sessão foi interrompida ou redirecionada. Recarregue a página e confirme seu voto novamente.',
        );
        return;
      }

      let data: {
        ok?: boolean;
        tally?: Tally | null;
        myVote?: MyVoteSummary;
        error?: string;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        data = {};
      }

      if (!res.ok || !data.ok || !data.myVote) {
        playSoftError();
        if (data.error) {
          setVoteError(data.error);
        } else {
          setVoteErrorReload(true);
          setVoteError(
            `Não foi possível registrar seu voto (erro HTTP ${res.status || 0}). Recarregue a página e tente novamente.`,
          );
        }
        if (res.status === 409) {
          void fetchState();
        }
        return;
      }
      playVoteConfirm();
      setMyVote(data.myVote);
      if (data.tally !== undefined) {
        setTally(data.tally);
      }
      setSelectedCandidate(null);
      setActiveTab('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      void fetchState();
    } catch (err) {
      playSoftError();
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      setVoteError(
        isAbort
          ? 'O envio demorou mais que o esperado. Verifique sua internet e tente novamente.'
          : 'Erro de conexão ao registrar seu voto. Tente novamente.',
      );
    } finally {
      window.clearTimeout(timeoutId);
      setSubmittingVote(false);
    }
  };

  const jumpToCandidates = () => {
    playEmberSpark();
    setActiveTab('vote');
    window.setTimeout(() => {
      document.getElementById('lista-candidatos')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleAdminDataRefresh = useCallback((nextConfig: ElectionConfig, nextTally: Tally) => {
    setConfig(nextConfig);
    setTally(nextTally);
  }, []);

  return (
    <div className="min-h-screen bg-[#060B08] text-[#F5F2E9] pb-24 md:pb-12">
      {/* Top Bar Contract: 3 zones, 1 row, clean single-line labels */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#192C21] bg-[#060B08]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => switchTab('vote')}
            className="font-display text-2xl font-extrabold tracking-wide text-[#F2B705] whitespace-nowrap shrink-0"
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

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-8">
        {activeTab === 'vote' ? (
          <>
            {isClosed && config ? (
              <OfficialResult
                ranking={ranking}
                totalVotes={safeTally.totalVotes}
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
                <p className="text-xs font-medium text-[#F2B705] flex flex-wrap items-center gap-2">
                  <span>{isClosed ? 'Votação encerrada' : 'Votação aberta'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Rodada {config?.round ?? 1}</span>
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
                <section className="lg:col-span-4 rounded-3xl border border-[#1E3527] bg-[#0B1710] p-6">
                  <p className="text-xs font-medium text-[#F2B705]">Passo 1 · Identificação</p>
                  <h2 className="mt-1 font-display text-3xl font-bold text-[#F5F2E9] leading-none">
                    Seus dados
                  </h2>

                  {myVote ? (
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
                        Apenas um voto por nome normalizado, WhatsApp (quando informado) e
                        aparelho. Seus dados não ficam públicos.
                      </p>
                    </div>
                  )}
                </section>

                {/* The 5 Candidates */}
                <section id="lista-candidatos" className="lg:col-span-8 space-y-4">
                  <div className="flex items-end justify-between gap-4">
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
                      const isMyChoice = myVote?.candidateId === candidate.id;
                      const voteDisabled = Boolean(myVote) || isClosed;
                      const stats = rankingById.get(candidate.id);
                      const votesCount = stats?.votes ?? 0;
                      const pct = stats?.percentage ?? 0;
                      const isLeader = Boolean(stats?.isLeader && safeTally.totalVotes > 0);
                      return (
                        <article
                          key={candidate.id}
                          className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                            isMyChoice
                              ? 'border-[#F2B705]/60 bg-[#122419]'
                              : isLeader
                                ? 'border-[#F2B705]/40 bg-[#0F1F16]'
                                : 'border-[#1E3527] bg-[#0B1710] hover:border-[#2F4F3C]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="font-mono-num text-xs text-[#F2B705]">
                                0{index + 1}.
                                {!hideResultsForVisitor && isLeader
                                  ? stats?.isTied
                                    ? ' · Empate'
                                    : ' · Líder'
                                  : ''}
                              </span>
                              <h3 className="mt-1 font-display text-4xl font-bold text-[#F5F2E9] leading-none">
                                {candidate.name}
                              </h3>
                              <p className="mt-2 text-sm text-[#A9B8AC]">{candidate.specialty}</p>
                            </div>
                            <Flame
                              className={`h-5 w-5 shrink-0 ${
                                isMyChoice || isLeader ? 'text-[#F2B705]' : 'text-[#2D4D39]'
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
                                  className={`h-full origin-left rounded-full transition-transform duration-500 ease-out ${
                                    isLeader ? 'bg-[#F2B705]' : 'bg-[#2E7D4A]'
                                  }`}
                                  style={{
                                    transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`,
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

            <ResultsPanel
              ranking={ranking}
              totalVotes={safeTally.totalVotes}
              isHiddenForUser={hideResultsForVisitor}
              isClosed={isClosed}
              round={config?.round ?? 1}
              isAdminView={Boolean(config?.hideResultsUntilClosed && !isClosed && isAdminUnlocked)}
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
            adminToken={adminToken}
            onAdminTokenChange={setAdminToken}
            config={config}
            ranking={ranking}
            totalVotes={safeTally.totalVotes}
            onAdminDataRefresh={handleAdminDataRefresh}
          />
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 mt-12 pt-6 border-t border-[#18291F] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7E9284]">
        <span>BOFETE 2027 · Eleição Oficial do Churrasqueiro</span>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={toggleSound}
            className="inline-flex items-center gap-1.5 hover:text-[#F2B705] transition-colors whitespace-nowrap"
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
            className="hover:text-[#F2B705] transition-colors whitespace-nowrap"
          >
            Compartilhar link no WhatsApp
          </button>
        </div>
      </footer>

      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-[#1A2E22] bg-[#060B08]/95 backdrop-blur-md grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => switchTab('vote')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'vote' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <Vote className="h-4 w-4" />
          <span>Votar</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab('results')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeTab === 'results' ? 'text-[#F2B705]' : 'text-[#92A598]'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Apuração</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab('admin')}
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
        fullName={fullName}
        whatsapp={whatsapp}
        onFullNameChange={(val) => {
          setFullName(val);
          if (voteError) {
            setVoteError(null);
            setVoteErrorReload(false);
          }
        }}
        onWhatsappChange={(val) => {
          setWhatsapp(val);
          if (voteError) {
            setVoteError(null);
            setVoteErrorReload(false);
          }
        }}
        onConfirm={handleConfirmVote}
        onClose={() => {
          if (!submittingVote) {
            setVoteError(null);
            setVoteErrorReload(false);
            setSelectedCandidate(null);
          }
        }}
        submitting={submittingVote}
        errorMessage={voteError}
        suggestReload={voteErrorReload}
      />

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
