import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro capturado pelo ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Não foi possível carregar os dados agora. Tente recarregar a página.';
      if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Limite diário de uso do banco atingido. Ele será renovado automaticamente amanhã.';
      }
      return (
        <div className="min-h-screen bg-[#060B08] text-[#F5F2E9] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#243B2E] bg-[#0B1610] p-8 text-center">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F2B705]">
              BOFETE 2027
            </h1>
            <p className="mt-3 text-sm text-[#C7D2C9] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#F2B705] px-5 py-3 text-sm font-semibold text-[#06110A] hover:bg-[#FFD147] transition-colors min-h-[44px]"
            >
              <RotateCcw className="h-4 w-4" />
              Recarregar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
