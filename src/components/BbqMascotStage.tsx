import { Sparkles, Volume2, VolumeX } from 'lucide-react';

interface BbqMascotStageProps {
  onLaunchFireworks: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
}

export function BbqMascotStage({
  onLaunchFireworks,
  soundOn,
  onToggleSound,
}: BbqMascotStageProps) {
  return (
    <section
      aria-label="Animação do churrasqueiro com placa quero Picanha do LuLA2027 ao lado de Tiago Churrasqueiro Oficial com placa Ganhei????"
      className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[#244432] bg-gradient-to-b from-[#07130C] via-[#0B1D13] to-[#111912]"
    >
      {/* Subtle festive top garland dots */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-2 opacity-65"
      >
        {Array.from({ length: 14 }).map((_, i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor:
                i % 3 === 0 ? '#F2B705' : i % 3 === 1 ? '#EF4444' : '#22C55E',
            }}
          />
        ))}
      </div>

      {/* Top controls */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 px-4 pt-5 sm:px-6 sm:pt-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#F2B705]">
          Churrasco liberado na praça
        </p>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={onToggleSound}
            className="min-h-[40px] flex-1 sm:flex-none justify-center rounded-xl border border-[#2C4B38] bg-[#0B1A12] px-3 py-1.5 text-xs font-semibold text-[#DCE4DD] hover:border-[#F2B705]/45 flex items-center gap-1.5 whitespace-nowrap"
            aria-label={soundOn ? 'Desativar som dos fogos' : 'Ativar som dos fogos'}
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 text-[#F2B705] shrink-0" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#8FA294] shrink-0" />
            )}
            <span>{soundOn ? 'Som ativo' : 'Som mudo'}</span>
          </button>
          <button
            type="button"
            onClick={onLaunchFireworks}
            className="min-h-[40px] flex-1 sm:flex-none justify-center rounded-xl border border-[#F2B705]/45 bg-[#102418] px-3.5 py-1.5 text-xs font-bold text-[#F2B705] hover:bg-[#173524] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            Soltar fogos
          </button>
        </div>
      </div>

      {/* Walking track */}
      <div className="relative h-[235px] sm:h-[265px] w-full overflow-hidden pt-4">
        {/* Distant skyline glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-8 h-24 bg-gradient-to-t from-[#F2B705]/10 via-[#EF4444]/5 to-transparent"
        />

        {/* Walking duo: Mascot 1 (quero Picanha do LuLA2027) + Mascot 2 (Tiago Churrasqueiro Oficial) */}
        <div className="bbq-walker h-full items-end pb-7 gap-1.5 min-[400px]:gap-3 sm:gap-5 max-w-[96%]">
          {/* Mascot 1: Churrasqueiro com placa quero Picanha do LuLA2027 */}
          <div className="bbq-body-bob flex flex-col items-start shrink-0">
            {/* Readable Placard (never mirrored!) */}
            <div className="bbq-sign-hold mb-0.5 flex flex-col items-start select-none w-full">
              <div className="rounded-xl border-2 border-[#F2B705] bg-[#FFF8E7] px-1.5 py-1 min-[400px]:px-2 sm:px-3.5 sm:py-2 shadow-[0_8px_20px_rgba(0,0,0,0.45)] text-center">
                <span className="block font-display text-[10px] min-[400px]:text-[13px] sm:text-xl font-extrabold leading-tight tracking-wide text-[#9B1C1C] whitespace-nowrap">
                  quero Picanha do LuLA2027
                </span>
              </div>
              <div className="ml-[19.5%] h-3.5 sm:h-4 w-1.5 bg-[#8D5B34] rounded-b-sm" />
            </div>

            {/* Character + BBQ barrel grill SVG */}
            <svg
              viewBox="0 0 210 120"
              className="w-[138px] min-[400px]:w-[172px] sm:w-[235px] h-auto overflow-visible"
              role="img"
              aria-label="Boneco churrasqueiro andando e assando picanha na grelha com placa quero Picanha do LuLA2027"
            >
              {/* Rising smoke wisps */}
              <g fill="#E6ECE8">
                <circle className="bbq-smoke-1" cx="152" cy="48" r="7" />
                <circle className="bbq-smoke-2" cx="164" cy="45" r="8.5" />
                <circle className="bbq-smoke-3" cx="144" cy="44" r="6" />
              </g>

              {/* Character Legs */}
              <g>
                <g className="bbq-leg-l">
                  <rect x="61" y="84" width="9" height="24" rx="4" fill="#1F3A52" />
                  <rect x="59" y="104" width="16" height="7" rx="3.5" fill="#111815" />
                </g>
                <g className="bbq-leg-r">
                  <rect x="76" y="84" width="9" height="24" rx="4" fill="#162B3D" />
                  <rect x="75" y="104" width="16" height="7" rx="3.5" fill="#111815" />
                </g>
              </g>

              {/* Left arm holding sign pole */}
              <path
                d="M61 56 L42 36 L44 10"
                stroke="#E5B08C"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              <rect x="40" y="0" width="5" height="32" rx="2" fill="#8D5B34" />

              {/* Character Torso + red/gold apron */}
              <rect x="56" y="48" width="34" height="40" rx="10" fill="#F5F2E9" />
              <rect x="60" y="54" width="26" height="36" rx="4" fill="#B91C1C" />
              <rect x="63" y="64" width="20" height="3" rx="1.5" fill="#F2B705" />
              <path d="M62 48 L62 56 M84 48 L84 56" stroke="#B91C1C" strokeWidth="3" />

              {/* Head + chef hat */}
              <circle cx="73" cy="34" r="15" fill="#E5B08C" />
              <rect x="57" y="16" width="32" height="8" rx="3" fill="#F5F2E9" />
              <circle cx="64" cy="12" r="8" fill="#F5F2E9" />
              <circle cx="73" cy="9" r="9.5" fill="#F5F2E9" />
              <circle cx="82" cy="12" r="8" fill="#F5F2E9" />
              <circle cx="78" cy="31" r="2" fill="#1A1A1A" />
              <circle cx="69" cy="31" r="1.8" fill="#1A1A1A" />
              <path
                d="M67 39 Q74 44 82 39"
                stroke="#4A2C1D"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />

              {/* Right arm flipping picanha with tongs */}
              <g className="bbq-arm-grill">
                <path
                  d="M87 56 L112 63"
                  stroke="#E5B08C"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path
                  d="M111 63 L143 56 M111 65 L143 62"
                  stroke="#CBD5E1"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />
              </g>

              {/* Rolling BBQ Barrel Grill */}
              <g>
                <line x1="128" y1="80" x2="122" y2="108" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
                <line x1="176" y1="80" x2="180" y2="106" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
                <line x1="123" y1="98" x2="178" y2="98" stroke="#475569" strokeWidth="3" />
                <path d="M126 68 L112 65" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />

                <path
                  className="bbq-flame-1"
                  d="M138 66 Q142 51 148 66 Q152 55 156 66 Z"
                  fill="#F97316"
                />
                <path
                  className="bbq-flame-2"
                  d="M153 66 Q158 49 164 66 Q168 54 172 66 Z"
                  fill="#F2B705"
                />

                <rect x="128" y="64" width="52" height="3.5" rx="1.5" fill="#94A3B8" />
                <path
                  d="M136 60 C138 54, 158 53, 166 59 C168 62, 164 65, 152 65 C140 65, 134 63, 136 60 Z"
                  fill="#7C2D12"
                />
                <path
                  d="M140 57 C146 55, 156 55, 163 58"
                  stroke="#FDE68A"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  fill="none"
                />

                <path
                  d="M124 67 H184 V74 C184 85, 124 85, 124 74 Z"
                  fill="#1E293B"
                  stroke="#475569"
                  strokeWidth="2"
                />
                <rect x="126" y="70" width="56" height="3" rx="1.5" fill="#EF4444" opacity="0.5" />

                <g className="bbq-wheel">
                  <circle cx="122" cy="108" r="7" fill="#0F172A" stroke="#F2B705" strokeWidth="2" />
                  <line x1="122" y1="102" x2="122" y2="114" stroke="#94A3B8" strokeWidth="1.5" />
                  <line x1="116" y1="108" x2="128" y2="108" stroke="#94A3B8" strokeWidth="1.5" />
                </g>
                <g className="bbq-wheel">
                  <circle cx="180" cy="108" r="7" fill="#0F172A" stroke="#F2B705" strokeWidth="2" />
                  <line x1="180" y1="102" x2="180" y2="114" stroke="#94A3B8" strokeWidth="1.5" />
                  <line x1="174" y1="108" x2="186" y2="108" stroke="#94A3B8" strokeWidth="1.5" />
                </g>
              </g>
            </svg>
          </div>

          {/* Mascot 2: Tiago Churrasqueiro Oficial com placa Ganhei???? */}
          <div
            className="bbq-body-bob flex flex-col items-center shrink-0"
            style={{ animationDelay: '-0.26s' }}
          >
            {/* Readable Placard (never mirrored!) */}
            <div
              className="bbq-sign-hold mb-0.5 flex flex-col items-center select-none"
              style={{ animationDelay: '-0.6s' }}
            >
              <div className="rounded-xl border-2 border-[#22C55E] bg-[#FFF8E7] px-1.5 py-1 min-[400px]:px-2.5 sm:px-3.5 sm:py-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.45)] text-center">
                <span className="block font-display text-[13px] min-[400px]:text-base sm:text-xl font-extrabold leading-none tracking-wide text-[#0F5132] whitespace-nowrap">
                  Ganhei????
                </span>
                <span className="block mt-0.5 text-[8px] min-[400px]:text-[9px] sm:text-[10px] font-bold leading-none text-[#166534] whitespace-nowrap">
                  Tiago Churrasqueiro Oficial
                </span>
              </div>
              <div className="h-3.5 sm:h-4 w-1.5 bg-[#8D5B34] rounded-b-sm" />
            </div>

            {/* Tiago SVG */}
            <svg
              viewBox="0 0 130 120"
              className="w-[86px] min-[400px]:w-[108px] sm:w-[146px] h-auto overflow-visible"
              role="img"
              aria-label="Boneco Tiago Churrasqueiro Oficial com placa Ganhei????"
            >
              {/* Character Legs */}
              <g>
                <g className="bbq-leg-l" style={{ animationDelay: '-0.26s' }}>
                  <rect x="52" y="84" width="9" height="24" rx="4" fill="#1E293B" />
                  <rect x="50" y="104" width="16" height="7" rx="3.5" fill="#0B1310" />
                </g>
                <g className="bbq-leg-r" style={{ animationDelay: '-0.26s' }}>
                  <rect x="67" y="84" width="9" height="24" rx="4" fill="#0F172A" />
                  <rect x="66" y="104" width="16" height="7" rx="3.5" fill="#0B1310" />
                </g>
              </g>

              {/* Left arm holding the Ganhei???? sign pole */}
              <path
                d="M52 56 L38 36 L62 12"
                stroke="#D99B72"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              <rect x="62.5" y="0" width="5" height="26" rx="2" fill="#8D5B34" />

              {/* Torso + emerald & gold official apron */}
              <rect x="47" y="48" width="34" height="40" rx="10" fill="#F5F2E9" />
              <rect x="51" y="54" width="26" height="36" rx="4" fill="#15803D" />
              <rect x="54" y="63" width="20" height="3.5" rx="1.5" fill="#F2B705" />
              <circle cx="64" cy="75" r="4.5" fill="#F2B705" />
              <path d="M53 48 L53 56 M75 48 L75 56" stroke="#15803D" strokeWidth="3" />

              {/* Head + dark beard/hair + golden chef toque */}
              <circle cx="64" cy="34" r="15" fill="#D99B72" />
              {/* Cap / Chef hat with gold band */}
              <rect x="48" y="16" width="32" height="8" rx="3" fill="#F5F2E9" />
              <rect x="48" y="21" width="32" height="3" rx="1.5" fill="#F2B705" />
              <circle cx="55" cy="12" r="8" fill="#F5F2E9" />
              <circle cx="64" cy="9" r="9.5" fill="#F5F2E9" />
              <circle cx="73" cy="12" r="8" fill="#F5F2E9" />
              {/* Confused/curious eyebrows & big grin */}
              <path d="M56 26 L62 24.5" stroke="#2D1A10" strokeWidth="2" strokeLinecap="round" />
              <path d="M67 25 L73 27" stroke="#2D1A10" strokeWidth="2" strokeLinecap="round" />
              <circle cx="60" cy="31" r="1.9" fill="#1A1A1A" />
              <circle cx="69" cy="31" r="2" fill="#1A1A1A" />
              <path
                d="M58 39 Q65 45 72 39"
                stroke="#3A2014"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />

              {/* Right arm raising BBQ skewer / spatula */}
              <g className="bbq-arm-grill" style={{ animationDelay: '-0.35s' }}>
                <path
                  d="M78 55 L100 44"
                  stroke="#D99B72"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                {/* Metal skewer with picanha cubes */}
                <line
                  x1="98"
                  y1="45"
                  x2="122"
                  y2="24"
                  stroke="#CBD5E1"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <rect x="104" y="34" width="7" height="6" rx="2" fill="#7C2D12" />
                <rect x="111" y="28" width="7" height="6" rx="2" fill="#92400E" />
                <circle cx="110" cy="34" r="1.4" fill="#FDE68A" />
              </g>
            </svg>
          </div>
        </div>

        {/* Ground track */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-8 border-t border-[#244432] bg-gradient-to-b from-[#162C1E] to-[#0B1710]"
        />
      </div>
    </section>
  );
}
