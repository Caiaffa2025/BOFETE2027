import { Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';

interface WinnerBannerProps {
  onLaunchFireworks: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
}

export function WinnerBanner({
  onLaunchFireworks,
  soundOn,
  onToggleSound,
}: WinnerBannerProps) {
  return (
    <section
      aria-label="Banner oficial: Votação encerrada - Churrasqueiro Oficial Tiago com 5 votos"
      className="relative overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-[#F2B705] bg-gradient-to-br from-[#0F2A1A] via-[#08170E] to-[#1D1504] ember-ring"
    >
      {/* Subtle festive background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#F2B705]/18"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#16A34A]/20"
      />

      {/* Top festive lights bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 flex items-center justify-between px-4 py-2.5 opacity-80"
      >
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor:
                i % 3 === 0 ? '#F2B705' : i % 3 === 1 ? '#22C55E' : '#EF4444',
            }}
          />
        ))}
      </div>

      <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 items-center gap-6 md:gap-4 px-4 pt-9 pb-7 sm:px-8 sm:pt-11 sm:pb-9 lg:px-12 lg:py-12">
        {/* Left: Giant closing announcement */}
        <div className="md:col-span-7 text-center md:text-left min-w-0">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#F2B705]/60 bg-[#2A1D04]/90 px-3.5 sm:px-4 py-1.5 text-[11px] sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#FFD147]">
            <Trophy className="h-4 w-4 text-[#F2B705] shrink-0" />
            <span>Votação encerrada</span>
          </div>

          <p className="mt-4 font-display text-lg min-[400px]:text-xl sm:text-2xl lg:text-3xl font-bold uppercase tracking-wider text-[#C7E8D0] text-balance">
            Churrasqueiro Oficial · BOFETE 2027
          </p>

          <h2 className="mt-1 font-display text-6xl min-[400px]:text-7xl md:text-7xl lg:text-[7.2rem] font-extrabold leading-[0.88] tracking-tight text-[#F2B705]">
            TIAGO
          </h2>

          <div className="mt-5 flex flex-col sm:flex-row items-center justify-center md:justify-start gap-3 sm:gap-4 flex-wrap">
            <div className="inline-flex items-baseline gap-2.5 rounded-2xl border-2 border-[#22C55E] bg-[#0B2315] px-5 sm:px-6 py-2.5 sm:py-3">
              <span className="font-mono-num text-4xl sm:text-5xl font-extrabold text-[#F5F2E9] leading-none">
                5
              </span>
              <span className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-[#4ADE80] leading-none">
                Votos
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onLaunchFireworks}
                className="min-h-[46px] flex-1 sm:flex-none justify-center rounded-xl bg-[#F2B705] px-4 sm:px-5 py-2.5 text-sm font-extrabold text-[#06110A] hover:bg-[#FFD147] flex items-center gap-2 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                Soltar fogos
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                className="min-h-[46px] flex-1 sm:flex-none justify-center rounded-xl border border-[#2C4B38] bg-[#0B1A12] px-4 py-2.5 text-xs font-semibold text-[#DCE4DD] hover:border-[#F2B705]/50 flex items-center gap-1.5 whitespace-nowrap"
                aria-label={soundOn ? 'Desativar som dos fogos' : 'Ativar som dos fogos'}
              >
                {soundOn ? (
                  <Volume2 className="h-4 w-4 text-[#F2B705] shrink-0" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#8FA294] shrink-0" />
                )}
                <span>{soundOn ? 'Som ativo' : 'Som mudo'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Giant Tiago Churrasqueiro Oficial Mascot */}
        <div className="md:col-span-5 flex flex-col items-center justify-center min-w-0">
          {/* Celebratory banner placard above Tiago */}
          <div className="max-w-full rounded-xl border-2 border-[#F2B705] bg-[#FFF8E7] px-3 sm:px-4 py-2 shadow-[0_10px_24px_rgba(0,0,0,0.45)] text-center mb-1">
            <span className="block font-display text-base min-[400px]:text-lg sm:text-2xl font-extrabold leading-tight tracking-wide text-[#0F5132]">
              Campeão Oficial! 5 Votos
            </span>
            <span className="block mt-0.5 text-[10px] sm:text-xs font-bold leading-tight text-[#166534]">
              Tiago Churrasqueiro Oficial
            </span>
          </div>

          <svg
            viewBox="0 0 226 205"
            className="w-full max-w-[230px] min-[400px]:max-w-[260px] md:max-w-[270px] lg:max-w-[320px] h-auto"
            role="img"
            aria-label="Boneco gigante Tiago Churrasqueiro Oficial comemorando a vitória com troféu dourado e espeto de picanha"
          >
            {/* Golden victory spotlight ring */}
            <circle
              cx="110"
              cy="108"
              r="84"
              fill="#F2B705"
              fillOpacity="0.1"
              stroke="#F2B705"
              strokeOpacity="0.35"
              strokeWidth="2"
              strokeDasharray="6 6"
            />

            {/* Ground shadow */}
            <ellipse cx="110" cy="189" rx="58" ry="9" fill="#000000" opacity="0.45" />

            {/* Legs */}
            <rect x="85" y="138" width="18" height="44" rx="8" fill="#1E293B" />
            <rect x="80" y="174" width="30" height="14" rx="7" fill="#0B1310" />
            <rect x="115" y="138" width="18" height="44" rx="8" fill="#0F172A" />
            <rect x="112" y="174" width="30" height="14" rx="7" fill="#0B1310" />

            {/* Left arm raising Golden Trophy */}
            <path
              d="M78 96 L46 66 L48 48"
              stroke="#D99B72"
              strokeWidth="13"
              strokeLinecap="round"
              fill="none"
            />
            {/* Trophy */}
            <g transform="translate(22, 6)">
              <rect x="16" y="34" width="20" height="6" rx="2" fill="#92400E" />
              <rect x="22" y="26" width="8" height="9" rx="1" fill="#D97706" />
              <path
                d="M11 4 H41 V16 C41 25, 33 28, 26 28 C19 28, 11 25, 11 16 Z"
                fill="#F2B705"
                stroke="#FDE68A"
                strokeWidth="2"
              />
              <path
                d="M11 8 C4 8, 4 19, 12 19"
                stroke="#F2B705"
                strokeWidth="3.5"
                fill="none"
              />
              <path
                d="M41 8 C48 8, 48 19, 40 19"
                stroke="#F2B705"
                strokeWidth="3.5"
                fill="none"
              />
              <circle cx="26" cy="14" r="3" fill="#FFFBEB" />
            </g>

            {/* Right arm raising BBQ Skewer with Picanha */}
            <path
              d="M140 96 L172 68"
              stroke="#D99B72"
              strokeWidth="13"
              strokeLinecap="round"
              fill="none"
            />
            <g>
              <line
                x1="168"
                y1="72"
                x2="202"
                y2="24"
                stroke="#E2E8F0"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <rect x="172" y="47" width="16" height="12" rx="4" transform="rotate(-53 180 53)" fill="#7C2D12" />
              <rect x="184" y="32" width="16" height="12" rx="4" transform="rotate(-53 192 38)" fill="#9A3412" />
              <path d="M178 46 L186 35" stroke="#FDE68A" strokeWidth="2.5" strokeLinecap="round" />
            </g>

            {/* Torso + emerald & gold champion apron */}
            <rect x="76" y="82" width="66" height="66" rx="18" fill="#F5F2E9" />
            <rect x="84" y="92" width="50" height="58" rx="8" fill="#15803D" />
            <path d="M88 82 L88 96 M130 82 L130 96" stroke="#15803D" strokeWidth="6" />
            {/* Gold championship belt & star medal */}
            <rect x="89" y="108" width="40" height="7" rx="3.5" fill="#F2B705" />
            <circle cx="109" cy="130" r="10.5" fill="#F2B705" stroke="#FDE68A" strokeWidth="2" />
            <text
              x="109"
              y="134.5"
              textAnchor="middle"
              fontSize="11"
              fontWeight="900"
              fill="#06110A"
            >
              5
            </text>

            {/* Head */}
            <circle cx="109" cy="56" r="28" fill="#D99B72" />

            {/* Chef Hat with Gold Champion Band */}
            <rect x="79" y="24" width="60" height="14" rx="5" fill="#F5F2E9" />
            <rect x="79" y="33" width="60" height="5.5" rx="2" fill="#F2B705" />
            <circle cx="92" cy="16" r="14" fill="#F5F2E9" />
            <circle cx="109" cy="11" r="17" fill="#F5F2E9" />
            <circle cx="126" cy="16" r="14" fill="#F5F2E9" />

            {/* Happy proud face */}
            <path d="M93 48 Q99 44 104 48" stroke="#2D1A10" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M114 48 Q119 44 125 48" stroke="#2D1A10" strokeWidth="3" strokeLinecap="round" fill="none" />
            <circle cx="98.5" cy="54" r="3.2" fill="#1A1A1A" />
            <circle cx="119.5" cy="54" r="3.2" fill="#1A1A1A" />
            {/* Big joyful grin */}
            <path
              d="M95 65 Q109 79 123 65"
              stroke="#3A2014"
              strokeWidth="4"
              strokeLinecap="round"
              fill="#FFFBEB"
            />
            <ellipse cx="89" cy="63" rx="4.5" ry="2.8" fill="#EF4444" opacity="0.28" />
            <ellipse cx="129" cy="63" rx="4.5" ry="2.8" fill="#EF4444" opacity="0.28" />
          </svg>
        </div>
      </div>
    </section>
  );
}
