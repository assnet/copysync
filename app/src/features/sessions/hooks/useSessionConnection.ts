import { useCallback, useEffect, useRef, useState } from 'react';
import { sessionService } from '@/services/session.service';
import { resolveMediaUrl } from '@/utils/resolveMediaUrl';
import type { SessionItem, SessionStatus } from '@/types/api.types';
import { sessionStrings as t } from '../strings';
import { QR_TTL_MS, isQrExpired, qrSecondsLeft } from '../utils';

/** `qr` e `pairing` (WhatsApp) consultam o código no polling; `code` (Telegram) só o status. */
export type ConnectionMode = 'qr' | 'pairing' | 'code';

const POLL_MS = 2000;
const TICK_MS = 500;
// Só estados finais param o polling. DISCONNECTED/FAILED são passageiros: depois de ler o QR o
// WhatsApp manda reiniciar o socket (515) e o status passa por DISCONNECTED antes do CONNECTED;
// parar aqui deixava o painel preso em "expirado" com a sessão já conectada.
const STOPPED: SessionStatus[] = ['CONNECTED', 'LOGGED_OUT'];
const RECONNECTABLE: SessionStatus[] = ['DISCONNECTED', 'FAILED', 'LOGGED_OUT'];
/** Nenhum servidor segura a sessão agora (socket reiniciando ou esperando vaga): passa sozinho, não é erro do usuário. */
const RECONNECTING_CODES = ['ENGINE_NOT_READY', 'ENGINE_TEMPORARILY_UNAVAILABLE'];

function isReconnectingError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' && RECONNECTING_CODES.includes(code);
}

interface Options {
  sessionId: string | null;
  /** Liga o polling; desligado, o estado é zerado. */
  enabled: boolean;
  onStatusChange?: (sessionId: string, status: SessionStatus) => void;
  /** Validade de cada QR (WhatsApp 2 min; Telegram 30 s). */
  qrTtlMs?: number;
  /** Modo ao abrir (Telegram começa por `code`). */
  initialMode?: ConnectionMode;
}

/**
 * Estado da conexão de uma sessão: polling de status + QR (ou código de pareamento),
 * contagem regressiva do QR atual e ações de "gerar novo código" / "conectar com código".
 * Usado pelo assistente de nova sessão e pelo "conectar" do cartão — mesmo comportamento.
 */
export function useSessionConnection({
  sessionId, enabled, onStatusChange, qrTtlMs = QR_TTL_MS, initialMode = 'qr',
}: Options) {
  const [status, setStatus] = useState<SessionStatus | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [mode, setMode] = useState<ConnectionMode>(initialMode);
  const [session, setSession] = useState<SessionItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** O QR na tela é do socket que caiu: não serve mais até a consulta voltar a responder. */
  const [reconnecting, setReconnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qrIssuedAt, setQrIssuedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** Muda para reiniciar o polling depois de uma ação. */
  const [pollKey, setPollKey] = useState(0);

  const statusRef = useRef<SessionStatus | null>(null);
  const modeRef = useRef<ConnectionMode>(initialMode);
  const lastQrRef = useRef<string | null>(null);
  const onStatusRef = useRef(onStatusChange);
  useEffect(() => { onStatusRef.current = onStatusChange; }, [onStatusChange]);
  useEffect(() => { modeRef.current = mode; }, [mode]);

  const applyStatus = useCallback((id: string, next: SessionStatus) => {
    if (statusRef.current !== next) onStatusRef.current?.(id, next);
    statusRef.current = next;
    setStatus(next);
  }, []);

  const fetchOnce = useCallback(async (id: string) => {
    const [st, code] = await Promise.all([
      sessionService.getStatus(id),
      modeRef.current === 'qr'
        ? sessionService.getQr(id).then((r) => ({ qr: r.qrCode, pairing: null }))
        : modeRef.current === 'pairing'
          ? sessionService.getPairingCode(id).then((r) => ({ qr: null, pairing: r.pairingCode }))
          : Promise.resolve({ qr: null, pairing: null }),
    ]);
    applyStatus(id, st.status);
    if (modeRef.current === 'qr') {
      if (code.qr && code.qr !== lastQrRef.current) {
        lastQrRef.current = code.qr;
        setQrIssuedAt(Date.now());
      }
      setQrCode(code.qr);
    } else if (code.pairing) {
      setPairingCode(code.pairing);
    }
    if (st.status === 'CONNECTED') {
      const full = await sessionService.getById(id);
      setSession({ ...full, avatarUrl: resolveMediaUrl(full.avatarUrl) });
    }
    setError(null);
    setReconnecting(false);
    return st.status;
  }, [applyStatus]);

  // Polling: para quando conecta ou cai; recomeça a cada `pollKey`.
  useEffect(() => {
    if (!enabled || !sessionId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      try {
        const st = await fetchOnce(sessionId);
        if (!alive || STOPPED.includes(st)) return;
      } catch (err) {
        if (!alive) return;
        const waiting = isReconnectingError(err);
        setReconnecting(waiting);
        setError(waiting ? null : t.connect.fetchError);
      }
      timer = setTimeout(run, POLL_MS);
    };
    void run();
    return () => { alive = false; clearTimeout(timer); };
  }, [enabled, sessionId, pollKey, fetchOnce]);

  // Relógio da contagem regressiva, só enquanto há QR na tela.
  useEffect(() => {
    if (!enabled || mode !== 'qr' || !qrIssuedAt || status === 'CONNECTED') return;
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [enabled, mode, qrIssuedAt, status]);

  // Fechou: zera tudo para a próxima abertura.
  useEffect(() => {
    if (enabled) return;
    statusRef.current = null;
    lastQrRef.current = null;
    setStatus(null); setQrCode(null); setPairingCode(null); setSession(null);
    setError(null); setReconnecting(false); setMode(initialMode); modeRef.current = initialMode; setQrIssuedAt(null); setBusy(false);
  }, [enabled, initialMode]);

  /** Garante uma tentativa de conexão viva (a API só aceita conectar a partir de certos estados). */
  const restart = useCallback(async (id: string) => {
    const current = statusRef.current;
    let res;
    if (current === 'PENDING') res = await sessionService.connect(id);
    else if (current && RECONNECTABLE.includes(current)) res = await sessionService.reconnect(id);
    else {
      await sessionService.disconnect(id);
      res = await sessionService.reconnect(id);
    }
    applyStatus(id, res.status);
  }, [applyStatus]);

  const regenerate = useCallback(async () => {
    if (!sessionId) return;
    setBusy(true); setError(null); setReconnecting(false);
    lastQrRef.current = null;
    setQrCode(null); setQrIssuedAt(null); setPairingCode(null);
    try {
      await restart(sessionId);
      if (modeRef.current === 'pairing') {
        const res = await sessionService.startPairing(sessionId);
        if (res.pairingCode) setPairingCode(res.pairingCode);
        applyStatus(sessionId, res.status);
      }
    } catch {
      setError(modeRef.current === 'pairing' ? t.connect.pairingError : t.connect.actionError);
    } finally {
      setBusy(false);
      setPollKey((k) => k + 1);
    }
  }, [sessionId, restart, applyStatus]);

  const switchToPairing = useCallback(async () => {
    if (!sessionId) return;
    modeRef.current = 'pairing';
    setMode('pairing'); setBusy(true); setError(null); setPairingCode(null);
    try {
      const current = statusRef.current;
      if (!current || STOPPED.includes(current) || current === 'PENDING') await restart(sessionId);
      const res = await sessionService.startPairing(sessionId);
      if (res.pairingCode) setPairingCode(res.pairingCode);
      applyStatus(sessionId, res.status);
    } catch {
      setError(t.connect.pairingError);
    } finally {
      setBusy(false);
      setPollKey((k) => k + 1);
    }
  }, [sessionId, restart, applyStatus]);

  const switchToQr = useCallback(() => {
    modeRef.current = 'qr';
    setMode('qr'); setError(null);
    // O socket em modo código não emite QR novo: reinicia para voltar a ter QR.
    void regenerate();
  }, [regenerate]);

  /** Telegram: volta ao login por código (quem pede o código é `useTelegramLogin`). */
  const switchToCode = useCallback(() => {
    modeRef.current = 'code';
    lastQrRef.current = null;
    setMode('code'); setError(null); setQrCode(null); setQrIssuedAt(null);
    setPollKey((k) => k + 1);
  }, []);

  /** Status devolvido por uma ação fora do polling (ex.: `sign-in` do Telegram). */
  const pushStatus = useCallback(async (next: SessionStatus) => {
    if (!sessionId) return;
    applyStatus(sessionId, next);
    if (next === 'CONNECTED') {
      try {
        const full = await sessionService.getById(sessionId);
        setSession({ ...full, avatarUrl: resolveMediaUrl(full.avatarUrl) });
      } catch { /* o polling seguinte completa */ }
    }
    setPollKey((k) => k + 1);
  }, [sessionId, applyStatus]);

  const isConnected = status === 'CONNECTED';
  // DISCONNECTED e PENDING não são falha: a engine reconecta e emite QR novo (polling segue)
  const isFailed = status === 'FAILED' || status === 'LOGGED_OUT';
  const secondsLeft = qrIssuedAt ? qrSecondsLeft(qrIssuedAt, now, qrTtlMs) : null;
  // Conectado vence expirado: o QR vence depois da leitura, enquanto o socket reinicia
  const qrExpired = !isConnected && Boolean(qrIssuedAt && isQrExpired(qrIssuedAt, now, qrTtlMs));

  return {
    status,
    mode,
    qrCode,
    pairingCode,
    session,
    error,
    reconnecting: reconnecting && !isConnected,
    busy,
    isConnected,
    isFailed,
    secondsLeft,
    qrTtlSeconds: qrTtlMs / 1000,
    qrExpired,
    regenerate,
    switchToPairing,
    switchToQr,
    switchToCode,
    pushStatus,
  };
}

export type SessionConnection = ReturnType<typeof useSessionConnection>;
