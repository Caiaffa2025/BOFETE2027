import { useEffect, useState } from 'react';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Candidate } from '../types';
import { formatWhatsAppInput } from '../utils/normalize';

interface VoteModalProps {
  candidate: Candidate | null;
  user: User | null;
  fullName: string;
  whatsapp: string;
  onFullNameChange: (val: string) => void;
  onWhatsappChange: (val: string) => void;
  onSignIn: () => Promise<void>;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  submitting: boolean;
  errorMessage: string | null;
}

export function VoteModal({
  candidate,
  user,
  fullName,
  whatsapp,
  onFullNameChange,
  onWhatsappChange,
  onSignIn,
  onConfirm,
  onClose,
  submitting,
  errorMessage,
}: VoteModalProps) {
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (!candidate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [candidate, submitting, onClose]);

  if (!candidate) return null;

  const nameValid = fullName.trim().length >= 3;

  const handleSignInClick = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vote-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#243B2E] bg-[#0B1710] p-6 shadow-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#243B2E] sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#F2B705]">Confirmação de voto</p>
            <h2
              id="vote-modal-title"
              className="mt-1 font-display text-3xl font-bold leading-none text-[#F5F2E9]"
            >
              Votar em {candidate.name}
            </h2>
            <p className="mt-1.5 text-sm text-[#A9B8AC]">{candidate.specialty}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#A9B8AC] hover:bg-[#14261C] hover:text-[#F5F2E9] transition-colors"
            aria-label="Fechar confirmação"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {!user ? (
            <div className="rounded-xl border border-[#243B2E] bg-[#07100B] p-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-[#F2B705] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-[#F5F2E9]">
                    Verifique sua identidade em 1 toque
                  </p>
                  <p className="mt-1 text-xs text-[#A9B8AC] leading-relaxed">
                    Usamos sua conta Google apenas para garantir 1 voto único por participante.
                    Seu e-mail não aparece para outros eleitores.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignInClick}
                disabled={signingIn}
                className="mt-4 w-full min-h-[48px] rounded-xl bg-[#F5F2E9] px-4 py-3 text-sm font-semibold text-[#06110A] hover:bg-white transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Verificar com Google
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[#B7DFC3] bg-[#0F2418] border border-[#1E3B29] rounded-xl px-3.5 py-2.5">
              <Check className="h-4 w-4 text-[#F2B705] shrink-0" />
              <span className="truncate">Identidade verificada: {user.email}</span>
            </div>
          )}

          <div>
            <label htmlFor="modal-fullname" className="block text-xs font-medium text-[#C7D2C9] mb-1.5">
              Nome completo *
            </label>
            <input
              id="modal-fullname"
              type="text"
              autoComplete="name"
              maxLength={100}
              value={fullName}
              onChange={(e) => onFullNameChange(e.target.value)}
              placeholder="Ex: João Carlos Silva"
              className="w-full min-h-[48px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25"
            />
          </div>

          <div>
            <label htmlFor="modal-whatsapp" className="block text-xs font-medium text-[#C7D2C9] mb-1.5">
              WhatsApp (opcional)
            </label>
            <input
              id="modal-whatsapp"
              type="tel"
              inputMode="tel"
              maxLength={16}
              value={whatsapp}
              onChange={(e) => onWhatsappChange(formatWhatsAppInput(e.target.value))}
              placeholder="(11) 99999-9999"
              className="w-full min-h-[48px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25 font-mono-num"
            />
          </div>

          {errorMessage ? (
            <p className="rounded-xl border border-red-500/30 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
              {errorMessage}
            </p>
          ) : null}

          <p className="text-xs text-[#8E9E92] leading-relaxed">
            Após confirmar, seu voto não poderá ser alterado nesta rodada.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[48px] rounded-xl border border-[#243B2E] bg-transparent px-4 text-sm font-medium text-[#C7D2C9] hover:bg-[#14261C] hover:text-[#F5F2E9] transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!user || !nameValid || submitting}
            className="min-h-[48px] rounded-xl bg-[#F2B705] px-4 text-sm font-bold text-[#06110A] hover:bg-[#FFD147] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-45 disabled:hover:bg-[#F2B705]"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Enviando...
              </>
            ) : (
              'Confirmar voto'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
