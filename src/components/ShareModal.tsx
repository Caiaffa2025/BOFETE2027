import { useState } from 'react';
import { Check, Copy, MessageCircle, X } from 'lucide-react';
import { getWhatsAppShareText, getWhatsAppShareUrl } from '../utils/normalize';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShareModal({ open, onClose }: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const shareText = getWhatsAppShareText();
  const whatsappUrl = getWhatsAppShareUrl();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#243B2E] bg-[#0B1710] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#243B2E] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#F2B705]">Convide o grupo</p>
            <h2
              id="share-modal-title"
              className="mt-1 font-display text-3xl font-bold text-[#F5F2E9] leading-none"
            >
              Compartilhar no WhatsApp
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#A9B8AC] hover:bg-[#14261C] hover:text-[#F5F2E9] transition-colors"
            aria-label="Fechar compartilhamento"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <pre className="mt-5 whitespace-pre-wrap rounded-2xl border border-[#1E3527] bg-[#060D09] p-4 text-sm text-[#E4EAE5] font-sans leading-relaxed">
          {shareText}
        </pre>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[48px] rounded-xl bg-[#1D8C48] px-4 py-3 text-sm font-bold text-white hover:bg-[#23A656] transition-colors flex items-center justify-center gap-2"
          >
            <MessageCircle className="h-4 w-4" />
            Abrir WhatsApp
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[48px] rounded-xl border border-[#243B2E] bg-[#102017] px-4 py-3 text-sm font-semibold text-[#F5F2E9] hover:border-[#F2B705]/50 transition-colors flex items-center justify-center gap-2"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#F2B705]" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copiar texto
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
