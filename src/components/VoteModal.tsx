import { useEffect, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import type { Candidate } from '../types';
import { formatWhatsAppInput, sanitizeWhatsApp } from '../utils/normalize';

interface VoteModalProps {
  candidate: Candidate | null;
  fullName: string;
  whatsapp: string;
  onFullNameChange: (val: string) => void;
  onWhatsappChange: (val: string) => void;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  submitting: boolean;
  errorMessage: string | null;
  suggestReload?: boolean;
}

export function VoteModal({
  candidate,
  fullName,
  whatsapp,
  onFullNameChange,
  onWhatsappChange,
  onConfirm,
  onClose,
  submitting,
  errorMessage,
  suggestReload = false,
}: VoteModalProps) {
  useEffect(() => {
    if (!candidate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [candidate, submitting, onClose]);

  if (!candidate) return null;

  const trimmedLen = fullName.trim().length;
  const nameValid = trimmedLen >= 3;
  const phoneDigits = sanitizeWhatsApp(whatsapp);
  const phoneValid = phoneDigits.length >= 10 && phoneDigits.length <= 11;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!submitting) {
      void onConfirm();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vote-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#243B2E] bg-[#0B1710] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl"
      >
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
          <div>
            <label htmlFor="modal-fullname" className="block text-xs font-medium text-[#C7D2C9] mb-1.5">
              Nome completo *
            </label>
            <input
              id="modal-fullname"
              type="text"
              autoComplete="name"
              autoFocus
              maxLength={100}
              value={fullName}
              onChange={(e) => onFullNameChange(e.target.value)}
              placeholder="Ex: João Carlos Silva"
              className="w-full min-h-[48px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25"
            />
            {fullName.length > 0 && !nameValid ? (
              <p className="mt-1.5 text-xs text-amber-300">
                Digite pelo menos 3 caracteres no seu nome completo.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="modal-whatsapp" className="block text-xs font-medium text-[#C7D2C9] mb-1.5">
              Telefone / WhatsApp *
            </label>
            <input
              id="modal-whatsapp"
              type="tel"
              inputMode="tel"
              required
              maxLength={16}
              value={whatsapp}
              onChange={(e) => onWhatsappChange(formatWhatsAppInput(e.target.value))}
              placeholder="(14) 99999-9999"
              className="w-full min-h-[48px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25 font-mono-num"
            />
            {whatsapp.length > 0 && !phoneValid ? (
              <p className="mt-1.5 text-xs text-amber-300">
                Digite um telefone válido com DDD (10 ou 11 dígitos).
              </p>
            ) : null}
          </div>

          {errorMessage ? (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200 space-y-2">
              <p>{errorMessage}</p>
              {suggestReload ? (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center justify-center rounded-lg border border-red-400/40 bg-red-900/40 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800/50 transition-colors"
                >
                  Recarregar página
                </button>
              ) : null}
            </div>
          ) : null}

          <p className="text-xs text-[#8E9E92] leading-relaxed">
            Apenas 1 voto por pessoa (nome completo + telefone + aparelho). A votação é secreta:
            ninguém (nem o administrador) vê em quem você votou.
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
            type="submit"
            disabled={submitting}
            className="min-h-[48px] rounded-xl bg-[#F2B705] px-4 text-sm font-bold text-[#06110A] hover:bg-[#FFD147] flex items-center justify-center gap-2 disabled:opacity-45 disabled:hover:bg-[#F2B705]"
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
      </form>
    </div>
  );
}
