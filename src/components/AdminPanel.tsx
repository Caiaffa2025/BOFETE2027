import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  History,
  KeyRound,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Users,
} from 'lucide-react';
import type { AuditLog, ElectionConfig, ParticipantRecord, RankedCandidate, Tally } from '../types';
import { exportResultsToExcel, exportResultsToPdf } from '../utils/exports';
import { formatTimestampPtBR, formatWhatsAppInput } from '../utils/normalize';

interface AdminPanelProps {
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  config: ElectionConfig | null;
  ranking: RankedCandidate[];
  totalVotes: number;
  onAdminDataRefresh: (config: ElectionConfig, tally: Tally) => void;
}

const ACTION_LABELS: Record<AuditLog['action'], string> = {
  init_election: 'Eleição iniciada',
  open_voting: 'Votação aberta',
  close_voting: 'Votação encerrada',
  toggle_visibility: 'Visibilidade alterada',
  reset_voting: 'Votação reiniciada',
  add_admin: 'Administrador adicionado',
};

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

export function AdminPanel({
  adminToken,
  onAdminTokenChange,
  config,
  ranking,
  totalVotes,
  onAdminDataRefresh,
}: AdminPanelProps) {
  const [subTab, setSubTab] = useState<'participants' | 'history'>('participants');
  const [roundFilter, setRoundFilter] = useState<'current' | 'all'>('current');
  const [searchTerm, setSearchTerm] = useState('');
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [totalAllRoundsVotes, setTotalAllRoundsVotes] = useState(0);
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  // Password-only gate state (zero Google email required)
  const [gateLoading, setGateLoading] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean | null>(null);
  const [passcodeSource, setPasscodeSource] = useState<'env' | 'claimed' | 'none'>('none');
  const [unlocked, setUnlocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeConfirmInput, setPasscodeConfirmInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [passcodeSubmitting, setPasscodeSubmitting] = useState(false);

  const checkPasscodeStatus = useCallback(async () => {
    setGateLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      const res = await fetch('/api/admin/status', { headers });
      if (!res.ok) throw new Error('status');
      const data = await parseJsonSafe<{
        configured: boolean;
        source: 'env' | 'claimed' | 'none';
        unlocked: boolean;
      }>(res);
      if (!data) throw new Error('status');
      setPasscodeConfigured(data.configured);
      setPasscodeSource(data.source);
      setUnlocked(data.unlocked);
      if (!data.unlocked && adminToken) {
        onAdminTokenChange(null);
      }
    } catch {
      setPasscodeError('Não foi possível conectar ao servidor. Recarregue a página.');
    } finally {
      setGateLoading(false);
    }
  }, [adminToken, onAdminTokenChange]);

  useEffect(() => {
    void checkPasscodeStatus();
  }, [checkPasscodeStatus]);

  const activeRound = config?.round;

  const loadAdminOverview = useCallback(
    async (roundOverride?: number) => {
      if (!unlocked || !adminToken) return;
      setLoadingData(true);
      try {
        const targetRound = roundOverride ?? activeRound;
        const qs =
          roundFilter === 'current' && typeof targetRound === 'number'
            ? `?round=${encodeURIComponent(String(targetRound))}`
            : '';
        const res = await fetch(`/api/admin/overview${qs}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status === 401) {
          onAdminTokenChange(null);
          setUnlocked(false);
          return;
        }
        if (!res.ok) throw new Error('overview');
        const data = await parseJsonSafe<{
          config: ElectionConfig;
          tally: Tally;
          totalAllRoundsVotes?: number;
          participants: ParticipantRecord[];
          auditLogs: AuditLog[];
        }>(res);
        if (!data) throw new Error('overview');
        setParticipants(data.participants);
        setAuditLogs(data.auditLogs);
        if (typeof data.totalAllRoundsVotes === 'number') {
          setTotalAllRoundsVotes(data.totalAllRoundsVotes);
        }
        onAdminDataRefresh(data.config, data.tally);
      } catch {
        setFeedback({ type: 'err', text: 'Não foi possível carregar os registros administrativos.' });
      } finally {
        setLoadingData(false);
      }
    },
    [unlocked, adminToken, roundFilter, activeRound, onAdminTokenChange, onAdminDataRefresh],
  );

  useEffect(() => {
    void loadAdminOverview();
  }, [loadAdminOverview, totalVotes]);

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    if (!passcodeInput.trim()) {
      setPasscodeError('Digite a senha do administrador.');
      return;
    }
    setPasscodeSubmitting(true);
    try {
      const res = await fetch('/api/admin/verify-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await parseJsonSafe<{ token?: string; error?: string }>(res);
      if (!res.ok || !data?.token) {
        setPasscodeError(data?.error || 'Senha incorreta.');
        return;
      }
      setPasscodeInput('');
      setShowPasscode(false);
      onAdminTokenChange(data.token);
      setUnlocked(true);
    } catch {
      setPasscodeError('Erro de conexão ao verificar a senha.');
    } finally {
      setPasscodeSubmitting(false);
    }
  };

  const handleSetupPasscodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    if (passcodeInput.trim().length < 4) {
      setPasscodeError('A senha deve ter pelo menos 4 caracteres.');
      return;
    }
    if (passcodeInput !== passcodeConfirmInput) {
      setPasscodeError('As senhas digitadas não coincidem.');
      return;
    }
    setPasscodeSubmitting(true);
    try {
      const res = await fetch('/api/admin/setup-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await parseJsonSafe<{
        token?: string;
        source?: 'env' | 'claimed' | 'none';
        error?: string;
      }>(res);
      if (!res.ok || !data?.token) {
        setPasscodeError(data?.error || 'Não foi possível definir a senha.');
        return;
      }
      setPasscodeInput('');
      setPasscodeConfirmInput('');
      setShowPasscode(false);
      setPasscodeConfigured(true);
      setPasscodeSource(data.source ?? 'claimed');
      onAdminTokenChange(data.token);
      setUnlocked(true);
    } catch {
      setPasscodeError('Erro de conexão ao salvar a senha.');
    } finally {
      setPasscodeSubmitting(false);
    }
  };

  const handleLockPanel = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // Ignore network errors while clearing session
      }
    }
    onAdminTokenChange(null);
    setUnlocked(false);
    setPasscodeInput('');
    setParticipants([]);
    setAuditLogs([]);
  };

  const handleToggleStatus = async () => {
    if (!adminToken || !config) return;
    const next = config.status === 'open' ? 'closed' : 'open';
    setBusyAction('status');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/voting-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: next }),
      });
      if (res.status === 401) {
        onAdminTokenChange(null);
        setUnlocked(false);
        setPasscodeError('Sua sessão expirou. Digite a senha novamente.');
        return;
      }
      if (!res.ok) throw new Error('status');
      setFeedback({
        type: 'ok',
        text: next === 'closed' ? 'Votação encerrada oficialmente.' : 'Votação reaberta.',
      });
      await loadAdminOverview();
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível alterar o status da votação.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleHide = async () => {
    if (!adminToken || !config) return;
    setBusyAction('hide');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/visibility', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ hideResultsUntilClosed: !config.hideResultsUntilClosed }),
      });
      if (res.status === 401) {
        onAdminTokenChange(null);
        setUnlocked(false);
        setPasscodeError('Sua sessão expirou. Digite a senha novamente.');
        return;
      }
      if (!res.ok) throw new Error('visibility');
      setFeedback({
        type: 'ok',
        text: !config.hideResultsUntilClosed
          ? 'Resultados ocultados para os participantes até o encerramento.'
          : 'Resultados liberados em tempo real para todos.',
      });
      await loadAdminOverview();
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível alterar a visibilidade dos resultados.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmReset = async () => {
    if (!adminToken || !config || resetConfirmText.trim().toUpperCase() !== 'REINICIAR') return;
    setBusyAction('reset');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ confirm: resetConfirmText }),
      });
      if (res.status === 401) {
        onAdminTokenChange(null);
        setUnlocked(false);
        setResetModalOpen(false);
        setPasscodeError('Sua sessão expirou. Digite a senha novamente.');
        return;
      }
      if (!res.ok) throw new Error('reset');
      const resetData = await parseJsonSafe<{ config?: ElectionConfig }>(res);
      const newRound = resetData?.config?.round ?? config.round + 1;
      setResetModalOpen(false);
      setResetConfirmText('');
      setFeedback({
        type: 'ok',
        text: `Nova rodada #${newRound} aberta. Os registros anteriores continuam salvos no histórico.`,
      });
      await loadAdminOverview(newRound);
    } catch {
      setFeedback({ type: 'err', text: 'Falha ao reiniciar a votação.' });
    } finally {
      setBusyAction(null);
    }
  };

  const filteredParticipants = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.candidateName.toLowerCase().includes(q) ||
        (p.whatsapp || '').includes(q.replace(/\D/g, '') || '__none__'),
    );
  }, [participants, searchTerm]);

  const handleExportPdf = () => {
    if (!config) return;
    exportResultsToPdf(config, ranking, totalVotes, participants);
  };

  const handleExportExcel = async () => {
    if (!config) return;
    await exportResultsToExcel(config, ranking, totalVotes, participants);
  };

  const handleDownloadBackup = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('backup');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bofete-2027-backup-r${config?.round ?? 1}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ type: 'ok', text: 'Backup completo dos votos baixado com sucesso.' });
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível gerar o backup agora.' });
    }
  };

  // Screen 1: Password-only lock screen (NO Google login!)
  if (!unlocked) {
    if (gateLoading && passcodeConfigured === null) {
      return (
        <section className="max-w-md mx-auto rounded-3xl border border-[#1E3527] bg-[#0B1710] p-8 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#F2B705] mx-auto" />
          <p className="mt-3 text-sm text-[#A9B8AC]">Abrindo acesso administrativo...</p>
        </section>
      );
    }

    const needsSetup = passcodeConfigured === false;

    return (
      <section className="max-w-md mx-auto rounded-3xl border border-[#1E3527] bg-[#0B1710] p-7 sm:p-8">
        <div className="mx-auto h-14 w-14 rounded-2xl border border-[#243B2E] bg-[#102017] flex items-center justify-center text-[#F2B705]">
          <KeyRound className="h-6 w-6" />
        </div>
        <h2 className="mt-5 text-center font-display text-3xl font-bold text-[#F5F2E9]">
          {needsSetup ? 'Cadastrar senha do admin' : 'Acesso do administrador'}
        </h2>
        <p className="mt-2 text-center text-sm text-[#A9B8AC] leading-relaxed">
          {needsSetup
            ? 'Primeiro acesso: digite e confirme a senha oculta para liberar o painel. Nenhum e-mail é necessário.'
            : 'Digite somente a senha do administrador para abrir os controles, participantes e exportações.'}
        </p>

        <form
          onSubmit={needsSetup ? handleSetupPasscodeSubmit : handleUnlockSubmit}
          className="mt-6 space-y-4"
        >
          <div>
            <label
              htmlFor="admin-passcode-input"
              className="block text-xs font-medium text-[#C7D2C9] mb-1.5"
            >
              {needsSetup ? 'Nova senha' : 'Senha de acesso'}
            </label>
            <div className="relative">
              <input
                id="admin-passcode-input"
                type={showPasscode ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                maxLength={128}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="••••"
                className="w-full min-h-[50px] rounded-xl border border-[#243B2E] bg-[#060D09] pl-4 pr-12 text-base tracking-widest text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((prev) => !prev)}
                className="min-h-[44px] min-w-[44px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-lg text-[#92A598] hover:text-[#F5F2E9]"
                aria-label={showPasscode ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {needsSetup ? (
            <div>
              <label
                htmlFor="admin-passcode-confirm"
                className="block text-xs font-medium text-[#C7D2C9] mb-1.5"
              >
                Confirmar senha
              </label>
              <input
                id="admin-passcode-confirm"
                type={showPasscode ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={128}
                value={passcodeConfirmInput}
                onChange={(e) => setPasscodeConfirmInput(e.target.value)}
                placeholder="••••"
                className="w-full min-h-[50px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-base tracking-widest text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none focus:ring-2 focus:ring-[#F2B705]/25"
              />
            </div>
          ) : null}

          {passcodeError ? (
            <p className="rounded-xl border border-red-500/35 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
              {passcodeError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={passcodeSubmitting}
            className="w-full min-h-[50px] rounded-xl bg-[#F2B705] px-5 py-3 text-sm font-bold text-[#06110A] hover:bg-[#FFD147] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {passcodeSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {needsSetup ? 'Salvar senha e entrar' : 'Entrar no painel'}
          </button>
        </form>
      </section>
    );
  }

  if (!config) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E3527] pb-5">
        <div>
          <p className="text-xs font-medium text-[#F2B705]">Painel administrativo · Desbloqueado</p>
          <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#F5F2E9] leading-none">
            Controle da eleição
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadAdminOverview()}
            disabled={loadingData}
            className="min-h-[44px] rounded-xl border border-[#243B2E] bg-[#0B1710] px-4 py-2 text-xs font-medium text-[#D6E0D8] hover:border-[#F2B705]/40 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => void handleLockPanel()}
            className="min-h-[44px] rounded-xl border border-[#243B2E] bg-[#102017] px-4 py-2 text-xs font-medium text-[#F2B705] hover:border-[#F2B705]/50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Lock className="h-3.5 w-3.5" />
            Bloquear painel
          </button>
        </div>
      </div>

      {passcodeSource === 'claimed' ? (
        <div className="rounded-2xl border border-[#F2B705]/30 bg-[#121C10] px-4 py-3 text-xs text-[#E8DFC0]">
          Senha salva com segurança no servidor. Antes de publicar em produção, recomendamos definir
          também <strong>ADMIN_PASSCODE</strong> em Settings → Secrets.
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#2E7D4A]/50 bg-[#0E2216] text-[#C8EBD2]'
              : 'border-red-500/40 bg-red-950/40 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#1E3527] bg-[#0B1710] p-5">
          <p className="text-xs text-[#A9B8AC]">Total de votos</p>
          <p className="mt-2 font-mono-num text-3xl font-bold text-[#F2B705]">{totalVotes}</p>
        </div>
        <div className="rounded-2xl border border-[#1E3527] bg-[#0B1710] p-5">
          <p className="text-xs text-[#A9B8AC]">
            Participantes ({roundFilter === 'current' ? `R${config.round}` : 'Todos'})
          </p>
          <p className="mt-2 font-mono-num text-3xl font-bold text-[#F5F2E9]">
            {participants.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E3527] bg-[#0B1710] p-5">
          <p className="text-xs text-[#A9B8AC]">Situação</p>
          <p className="mt-2 text-lg font-bold text-[#F5F2E9]">
            {config.status === 'open' ? 'Aberta' : 'Encerrada'}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E3527] bg-[#0B1710] p-5">
          <p className="text-xs text-[#A9B8AC]">Gravados no sistema (total)</p>
          <p className="mt-2 font-mono-num text-3xl font-bold text-[#F5F2E9]">
            {totalAllRoundsVotes}
          </p>
        </div>
      </div>

      {/* Controls & Exports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl border border-[#1E3527] bg-[#0B1710] p-5">
          <h3 className="text-sm font-semibold text-[#F5F2E9] mb-4">Ações da votação</h3>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleToggleStatus()}
              disabled={busyAction !== null}
              className={`min-h-[46px] rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50 ${
                config.status === 'open'
                  ? 'bg-[#F2B705] text-[#06110A] hover:bg-[#FFD147]'
                  : 'bg-[#1D8C48] text-white hover:bg-[#23A656]'
              }`}
            >
              {config.status === 'open' ? (
                <>
                  <Square className="h-4 w-4" />
                  Encerrar votação
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Reabrir votação
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleToggleHide()}
              disabled={busyAction !== null}
              className="min-h-[46px] rounded-xl border border-[#243B2E] bg-[#102017] px-5 py-2.5 text-sm font-medium text-[#F5F2E9] hover:border-[#F2B705]/50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {config.hideResultsUntilClosed ? (
                <>
                  <Eye className="h-4 w-4 text-[#F2B705]" />
                  Mostrar resultados agora
                </>
              ) : (
                <>
                  <EyeOff className="h-4 w-4 text-[#F2B705]" />
                  Ocultar até encerrar
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setResetModalOpen(true);
              }}
              disabled={busyAction !== null}
              className="min-h-[46px] rounded-xl border border-red-500/35 bg-red-950/25 px-5 py-2.5 text-sm font-medium text-red-200 hover:bg-red-950/50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              Reiniciar votação
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#1E3527] bg-[#0B1710] p-5">
          <h3 className="text-sm font-semibold text-[#F5F2E9] mb-4 flex items-center gap-2">
            <Download className="h-4 w-4 text-[#F2B705]" />
            Exportar resultado
          </h3>
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleExportPdf}
              className="min-h-[46px] rounded-xl border border-[#243B2E] bg-[#102017] px-2 py-2.5 text-xs font-medium text-[#F5F2E9] hover:border-[#F2B705]/50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 text-[#F2B705]" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              className="min-h-[46px] rounded-xl border border-[#243B2E] bg-[#102017] px-2 py-2.5 text-xs font-medium text-[#F5F2E9] hover:border-[#F2B705]/50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#F2B705]" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadBackup()}
              className="min-h-[46px] rounded-xl border border-[#243B2E] bg-[#102017] px-2 py-2.5 text-xs font-medium text-[#F5F2E9] hover:border-[#F2B705]/50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#F2B705]" />
              Backup
            </button>
          </div>
        </div>
      </div>

      {/* Participants & History tabs */}
      <div className="rounded-3xl border border-[#1E3527] bg-[#0B1710] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1B2F23] pb-4">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#07100B] border border-[#1B2F23] w-fit">
            <button
              type="button"
              onClick={() => setSubTab('participants')}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap ${
                subTab === 'participants'
                  ? 'bg-[#173022] text-[#F2B705]'
                  : 'text-[#A9B8AC] hover:text-[#F5F2E9]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Participantes
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap ${
                subTab === 'history'
                  ? 'bg-[#173022] text-[#F2B705]'
                  : 'text-[#A9B8AC] hover:text-[#F5F2E9]'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Histórico
            </button>
          </div>

          {subTab === 'participants' ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search className="h-4 w-4 text-[#6F8475] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar nome ou candidato..."
                  className="min-h-[40px] w-full sm:w-56 rounded-xl border border-[#243B2E] bg-[#060D09] pl-9 pr-3 text-xs text-[#F5F2E9] placeholder:text-[#66786B] focus:border-[#F2B705] focus:outline-none"
                />
              </div>
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#07100B] border border-[#1B2F23]">
                <button
                  type="button"
                  onClick={() => setRoundFilter('current')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap ${
                    roundFilter === 'current' ? 'bg-[#173022] text-[#F2B705]' : 'text-[#A9B8AC]'
                  }`}
                >
                  Rodada #{config.round}
                </button>
                <button
                  type="button"
                  onClick={() => setRoundFilter('all')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap ${
                    roundFilter === 'all' ? 'bg-[#173022] text-[#F2B705]' : 'text-[#A9B8AC]'
                  }`}
                >
                  Todas
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {subTab === 'participants' ? (
          filteredParticipants.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#8E9E92]">
              {loadingData ? 'Carregando participantes...' : 'Nenhum voto encontrado neste filtro.'}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <thead>
                  <tr className="border-b border-[#1E3527] text-xs font-medium text-[#8FA294]">
                    <th className="py-3 pr-4">Participante</th>
                    <th className="py-3 pr-4">WhatsApp</th>
                    <th className="py-3 pr-4">Voto</th>
                    <th className="py-3 pr-4">Rodada</th>
                    <th className="py-3">Data / Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#15261C] text-sm">
                  {filteredParticipants.map((p) => (
                    <tr key={p.id} className="hover:bg-[#0F1F15] transition-colors">
                      <td className="py-3 pr-4 font-medium text-[#F5F2E9]">{p.fullName}</td>
                      <td className="py-3 pr-4 font-mono-num text-xs text-[#C7D2C9]">
                        {p.whatsapp ? formatWhatsAppInput(p.whatsapp) : '—'}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#F2B705]">{p.candidateName}</td>
                      <td className="py-3 pr-4 font-mono-num text-xs text-[#A9B8AC]">#{p.round}</td>
                      <td className="py-3 font-mono-num text-xs text-[#A9B8AC]">
                        {formatTimestampPtBR(p.votedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : auditLogs.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#8E9E92]">
            {loadingData ? 'Carregando histórico...' : 'Nenhuma alteração administrativa registrada ainda.'}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[#15261C]">
            {auditLogs.map((log) => (
              <li
                key={log.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-[#F5F2E9]">
                    {ACTION_LABELS[log.action] || log.action}
                  </p>
                  <p className="text-xs text-[#A9B8AC] mt-0.5">{log.description}</p>
                </div>
                <div className="text-xs text-[#8FA294] font-mono-num shrink-0 sm:text-right">
                  <div>{formatTimestampPtBR(log.createdAt)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Reset confirmation dialog */}
      {resetModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-500/35 bg-[#0B1710] p-6">
            <h3 id="reset-dialog-title" className="font-display text-3xl font-bold text-[#F5F2E9]">
              Reiniciar votação?
            </h3>
            <p className="mt-2 text-sm text-[#C7D2C9] leading-relaxed">
              Esta ação encerra a contagem da rodada <strong>#{config.round}</strong> e inicia a
              rodada <strong>#{config.round + 1}</strong> zerada. O histórico anterior será mantido
              para consulta no painel.
            </p>
            <label
              htmlFor="reset-confirm-input"
              className="block mt-4 text-xs font-medium text-[#A9B8AC] mb-1.5"
            >
              Digite <strong className="text-[#F5F2E9]">REINICIAR</strong> para confirmar
            </label>
            <input
              id="reset-confirm-input"
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="REINICIAR"
              className="w-full min-h-[46px] rounded-xl border border-[#243B2E] bg-[#060D09] px-4 text-sm text-[#F5F2E9] focus:border-red-400 focus:outline-none"
            />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                disabled={busyAction === 'reset'}
                className="min-h-[46px] rounded-xl border border-[#243B2E] text-sm font-medium text-[#C7D2C9] hover:bg-[#14261C]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReset()}
                disabled={
                  resetConfirmText.trim().toUpperCase() !== 'REINICIAR' || busyAction === 'reset'
                }
                className="min-h-[46px] rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40 transition-colors"
              >
                {busyAction === 'reset' ? 'Reiniciando...' : 'Confirmar reinício'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
