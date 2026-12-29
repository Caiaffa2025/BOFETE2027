import { Trophy } from 'lucide-react';
import type { RankedCandidate } from '../types';
import { BbqImage } from './BbqImage';

const TROPHY_IMG = '/src/assets/images/trofeu_churrasqueiro_1798559871914.jpg';

interface OfficialResultProps {
  ranking: RankedCandidate[];
  totalVotes: number;
  round: number;
}

export function OfficialResult({ ranking, totalVotes, round }: OfficialResultProps) {
  const leaders = ranking.filter((c) => c.isLeader);
  const isTie = leaders.length > 1;
  const winner = leaders[0];

  return (
    <section
      aria-label="Resultado Oficial BOFETE 2027"
      className="rounded-3xl border border-[#F2B705]/35 bg-gradient-to-br from-[#0F2418] via-[#09150E] to-[#171206] overflow-hidden ember-ring"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="relative lg:col-span-5 min-h-[260px] lg:min-h-[380px] bg-[#060B08]">
          <BbqImage
            src={TROPHY_IMG}
            alt="Troféu dourado do Churrasqueiro Oficial de Bofete 2027"
            className="h-full w-full object-cover"
            fallbackLabel="Troféu Oficial"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09150E] via-[#09150E]/20 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#09150E]/20 lg:to-[#09150E]" />
        </div>

        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <p className="text-xs font-medium text-[#F2B705] flex items-center gap-2">
            <Trophy className="h-4 w-4 shrink-0" />
            <span>RESULTADO OFICIAL — BOFETE 2027 · Rodada {round}</span>
          </p>

          {totalVotes === 0 ? (
            <div className="mt-4">
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold text-[#F5F2E9] leading-none text-balance">
                Votação encerrada sem votos
              </h2>
              <p className="mt-3 text-sm text-[#A9B8AC]">
                Nenhum participante registrou voto nesta rodada.
              </p>
            </div>
          ) : isTie ? (
            <div className="mt-4">
              <p className="text-sm font-medium text-[#FFD147]">Empate oficial declarado</p>
              <h2 className="mt-1 font-display text-4xl sm:text-6xl font-extrabold text-[#F2B705] leading-tight text-balance">
                {leaders.map((l) => l.name).join(' & ')}
              </h2>
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#D6E0D8]">
                <span>
                  <strong className="font-mono-num text-[#F5F2E9]">{leaders[0].votes}</strong> votos cada
                </span>
                <span aria-hidden="true" className="text-[#455F4D]">·</span>
                <span>
                  <strong className="font-mono-num text-[#F5F2E9]">
                    {leaders[0].percentage.toFixed(1)}%
                  </strong>{' '}
                  de aprovação
                </span>
                <span aria-hidden="true" className="text-[#455F4D]">·</span>
                <span>
                  <strong className="font-mono-num text-[#F5F2E9]">{totalVotes}</strong> votos totais
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-sm text-[#C7D2C9]">Churrasqueiro Oficial Eleito</p>
              <h2 className="mt-1 font-display text-5xl sm:text-7xl font-extrabold text-[#F2B705] leading-none">
                {winner.name}
              </h2>
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#D6E0D8]">
                <span>
                  <strong className="font-mono-num text-[#F5F2E9] text-lg">{winner.votes}</strong>{' '}
                  {winner.votes === 1 ? 'voto recebido' : 'votos recebidos'}
                </span>
                <span aria-hidden="true" className="text-[#455F4D]">·</span>
                <span>
                  <strong className="font-mono-num text-[#F2B705] text-lg">
                    {winner.percentage.toFixed(1)}%
                  </strong>{' '}
                  de aprovação
                </span>
                <span aria-hidden="true" className="text-[#455F4D]">·</span>
                <span>
                  <strong className="font-mono-num text-[#F5F2E9]">{totalVotes}</strong> no total
                </span>
              </div>
            </div>
          )}

          <div className="mt-8 border-t border-[#203528] pt-6">
            <h3 className="text-xs font-semibold text-[#A9B8AC] mb-4">
              Ranking completo dos cinco candidatos
            </h3>
            <ol className="space-y-3">
              {ranking.map((item) => (
                <li key={item.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <div className="flex items-baseline gap-3 min-w-0">
                      <span className="font-mono-num text-xs text-[#F2B705] w-6 shrink-0">
                        {item.rank}º
                      </span>
                      <span
                        className={`truncate font-semibold ${
                          item.isLeader ? 'text-[#F2B705]' : 'text-[#F5F2E9]'
                        }`}
                      >
                        {item.name}
                      </span>
                      {item.isTied ? (
                        <span className="text-xs text-[#FFD147] shrink-0">Empate</span>
                      ) : item.isLeader ? (
                        <span className="text-xs text-[#FFD147] shrink-0">Campeão</span>
                      ) : null}
                    </div>
                    <div className="flex items-baseline gap-3 shrink-0 font-mono-num text-xs text-[#C7D2C9]">
                      <span>{item.votes} votos</span>
                      <span className="w-12 text-right text-[#F5F2E9] font-semibold">
                        {item.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#13241A] overflow-hidden">
                    <div
                      className={`h-full origin-left rounded-full transition-transform duration-500 ease-out ${
                        item.isLeader ? 'bg-[#F2B705]' : 'bg-[#2C6B43]'
                      }`}
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, item.percentage / 100))})` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
