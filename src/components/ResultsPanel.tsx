import { EyeOff, Trophy } from 'lucide-react';
import type { RankedCandidate } from '../types';

interface ResultsPanelProps {
  ranking: RankedCandidate[];
  totalVotes: number;
  isHiddenForUser: boolean;
  isClosed: boolean;
  round: number;
  isAdminView?: boolean;
}

export function ResultsPanel({
  ranking,
  totalVotes,
  isHiddenForUser,
  isClosed,
  round,
  isAdminView = false,
}: ResultsPanelProps) {
  const leaders = ranking.filter((c) => c.isLeader);
  const isTie = leaders.length > 1;

  return (
    <section
      id="apuracao"
      aria-label="Apuração em tempo real"
      className="rounded-3xl border border-[#1E3527] bg-[#0B1710] p-6 sm:p-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#1B2F23] pb-6">
        <div>
          <p className="text-xs font-medium text-[#F2B705]">
            {isClosed ? 'Apuração finalizada' : 'Atualização em tempo real'} · Rodada {round}
          </p>
          <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#F5F2E9] leading-none">
            Apuração dos votos
          </h2>
        </div>

        <div className="flex items-baseline gap-2.5">
          <span className="font-mono-num text-4xl font-bold text-[#F2B705] leading-none">
            {isHiddenForUser ? '—' : totalVotes}
          </span>
          <span className="text-sm text-[#A9B8AC]">
            {totalVotes === 1 ? 'voto contabilizado' : 'votos contabilizados'}
          </span>
        </div>
      </div>

      {isHiddenForUser ? (
        <div className="py-12 flex flex-col items-center justify-center text-center">
          <div className="h-14 w-14 rounded-2xl bg-[#102218] border border-[#223A2B] flex items-center justify-center text-[#F2B705]">
            <EyeOff className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-[#F5F2E9]">
            Resultados ocultos até o encerramento
          </h3>
          <p className="mt-2 max-w-md text-sm text-[#A9B8AC] leading-relaxed">
            O administrador optou por revelar a apuração oficial somente após o término da votação.
            Registre seu voto e acompanhe a divulgação no grupo.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          {isAdminView ? (
            <p className="mb-5 text-xs text-[#C7D2C9]">
              Visão exclusiva do administrador — os participantes continuam vendo o placar oculto
              enquanto a votação estiver aberta.
            </p>
          ) : null}

          {totalVotes > 0 ? (
            <div className="mb-6 flex flex-wrap items-center gap-2.5 text-sm text-[#D6E0D8]">
              <Trophy className="h-4 w-4 text-[#F2B705] shrink-0" />
              {isTie ? (
                <span>
                  <strong className="text-[#FFD147]">Empate na liderança:</strong>{' '}
                  {leaders.map((l) => l.name).join(', ')} ({leaders[0].votes}{' '}
                  {leaders[0].votes === 1 ? 'voto' : 'votos'} cada)
                </span>
              ) : (
                <span>
                  <strong className="text-[#FFD147]">
                    {isClosed ? 'Vencedor oficial:' : 'Na liderança:'}
                  </strong>{' '}
                  {leaders[0].name} com{' '}
                  <strong className="font-mono-num text-[#F5F2E9]">
                    {leaders[0].percentage.toFixed(1)}%
                  </strong>
                </span>
              )}
            </div>
          ) : (
            <p className="mb-6 text-sm text-[#A9B8AC]">
              Ainda não há votos registrados nesta rodada. Seja o primeiro a votar!
            </p>
          )}

          <ol className="space-y-4">
            {ranking.map((candidate) => (
              <li
                key={candidate.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  candidate.isLeader && totalVotes > 0
                    ? 'border-[#F2B705]/45 bg-[#112116]'
                    : 'border-[#1B2F23] bg-[#08120C]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span
                      className={`font-mono-num text-sm font-bold shrink-0 ${
                        candidate.isLeader && totalVotes > 0 ? 'text-[#F2B705]' : 'text-[#829688]'
                      }`}
                    >
                      {candidate.rank}º
                    </span>
                    <span className="font-display text-2xl font-bold text-[#F5F2E9] truncate leading-none">
                      {candidate.name}
                    </span>
                    {candidate.isTied ? (
                      <span className="text-xs font-medium text-[#FFD147] shrink-0">Empate</span>
                    ) : candidate.isLeader && totalVotes > 0 ? (
                      <span className="text-xs font-medium text-[#FFD147] shrink-0">
                        {isClosed ? 'Campeão' : 'Líder'}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-baseline gap-3 shrink-0 font-mono-num">
                    <span className="text-xs text-[#A9B8AC]">
                      {candidate.votes} {candidate.votes === 1 ? 'voto' : 'votos'}
                    </span>
                    <span className="w-14 text-right text-base font-bold text-[#F5F2E9]">
                      {candidate.percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>

                <div className="mt-3 h-2.5 w-full rounded-full bg-[#13241A] overflow-hidden">
                  <div
                    className={`h-full origin-left rounded-full transition-transform duration-500 ease-out ${
                      candidate.isLeader && totalVotes > 0 ? 'bg-[#F2B705]' : 'bg-[#2E7D4A]'
                    }`}
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(1, candidate.percentage / 100))})`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
