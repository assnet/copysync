import { useEffect, useState } from 'react';
import { Button, CircularProgress } from '@mui/material';
import { SessionConnectPanel } from '@/features/sessions/components/SessionConnectPanel';
import { SessionConnectedPanel } from '@/features/sessions/components/SessionConnectedPanel';
import { SessionWizardDialog } from '@/features/sessions/components/SessionWizardDialog';
import { SessionNameForm, SessionPhoneForm } from '@/features/sessions/components/SessionWizardFields';
import { useSessionConnection } from '@/features/sessions/hooks/useSessionConnection';
import { sessionStrings } from '@/features/sessions/strings';
import { formatBrazilPhone, isValidSessionName, normalizeBrazilPhone } from '@/features/sessions/utils';
import { sessionService } from '@/services/session.service';
import { warmerService } from '@/services/warmer.service';
import { describeWarmerError, type WarmerError } from '../errors';
import type { ConnectFlowState } from '../hooks/useConnectFlow';
import { warmerStrings } from '../strings';

const t = warmerStrings.dedicated;
const phoneText = sessionStrings.wizard.phone;

interface Props {
  flow: ConnectFlowState;
  patch: (partial: Partial<ConnectFlowState>) => void;
  /** Concluiu ou desistiu: limpa o passo salvo. */
  onClose: () => void;
  /** Sessão criada ou conectada: a lista precisa ser relida. */
  onChanged: () => void;
  /** Sessão que já existia conectou: o diálogo fecha sozinho. */
  onReconnected: () => void;
  /** Termo novo ou falta de vaga: a tela abre o diálogo certo por cima. */
  onRefused: (error: WarmerError) => void;
}

/**
 * Conectar um número pelo Aquecedor, com as mesmas peças do assistente de sessões: número → nome → QR ou código →
 * pronto. Sessão que já existe abre direto no QR.
 */
export function DedicatedSessionDialog({ flow, patch, onClose, onChanged, onReconnected, onRefused }: Props) {
  const { mode, step, phoneInput, name, sessionId } = flow;
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [nameTouched, setNameTouched] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const conn = useSessionConnection({ sessionId, enabled: mode !== null && step === 2 });
  const connected = conn.isConnected && conn.session !== null;
  const normalized = normalizeBrazilPhone(phoneInput);
  const nameOk = isValidSessionName(name);
  const phoneInvalid = phoneTouched && !normalized;

  useEffect(() => {
    if (!connected) return;
    onChanged();
    if (mode === 'connect') onReconnected();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  useEffect(() => {
    if (mode !== null) return;
    setPhoneTouched(false); setPhoneError(null); setNameTouched(false); setCreateError(null);
  }, [mode]);

  async function create() {
    setNameTouched(true);
    if (!nameOk || !normalized || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const created = await warmerService.createDedicatedSession({ name: name.trim(), declaredPhone: normalized });
      patch({ sessionId: created.sessionId, step: 2 });
      onChanged();
      // A sessão já existe: se falhar, o passo do QR oferece "Gerar novo código".
      await sessionService.connect(created.sessionId).catch(() => undefined);
    } catch (err) {
      const error = describeWarmerError(err);
      if (error.kind === 'phoneInvalid') {
        setPhoneError(error.message);
        patch({ step: 0 });
      } else {
        setCreateError(error.message);
        onRefused(error);
      }
    } finally {
      setCreating(false);
    }
  }

  const creatingFlow = mode !== 'connect';
  return (
    <SessionWizardDialog
      open={mode !== null}
      onClose={onClose}
      channel="whatsapp"
      title={creatingFlow ? t.title : t.connectTitle}
      steps={creatingFlow ? t.steps : undefined}
      step={connected ? 3 : step}
      closeDisabled={creating}
      actions={(
        <>
          {step === 0 && (
            <>
              <Button onClick={onClose}>{t.cancel}</Button>
              <Button type="submit" form="warmer-phone-form" variant="contained">{t.next}</Button>
            </>
          )}
          {step === 1 && (
            <>
              <Button onClick={() => patch({ step: 0 })} disabled={creating}>{t.back}</Button>
              <Button
                type="submit"
                form="warmer-name-form"
                variant="contained"
                disabled={creating}
                startIcon={creating ? <CircularProgress size={16} color="inherit" /> : undefined}
              >
                {t.name.submit}
              </Button>
            </>
          )}
          {step === 2 && (
            <Button variant={connected ? 'contained' : 'text'} onClick={onClose}>{connected ? t.finish : t.close}</Button>
          )}
        </>
      )}
    >
      {step === 0 && (
        <SessionPhoneForm
          formId="warmer-phone-form"
          title={t.phone.title}
          subtitle={t.phone.subtitle}
          label={phoneText.label}
          placeholder={phoneText.placeholder}
          howTo={{ title: phoneText.howToTitle, body: phoneText.howToBody, format: phoneText.howToFormat }}
          value={phoneInput}
          onChange={(v) => { patch({ phoneInput: v }); setPhoneError(null); }}
          onBlur={() => setPhoneTouched(true)}
          onSubmit={() => { setPhoneTouched(true); if (normalized) patch({ step: 1 }); }}
          autoComplete="tel-national"
          error={phoneInvalid || phoneError !== null}
          helperText={phoneError ?? (phoneInvalid ? phoneText.invalid : normalized ? phoneText.preview(formatBrazilPhone(normalized)) : ' ')}
        />
      )}
      {step === 1 && (
        <SessionNameForm
          formId="warmer-name-form"
          title={t.name.title}
          subtitle={t.name.subtitle}
          placeholder={t.name.placeholder}
          helper={t.name.helper}
          value={name}
          onChange={(v) => patch({ name: v })}
          onBlur={() => setNameTouched(true)}
          onSubmit={() => void create()}
          invalid={nameTouched && !nameOk}
          disabled={creating}
          createError={createError}
        />
      )}
      {step === 2 && (connected ? <SessionConnectedPanel session={conn.session} /> : <SessionConnectPanel conn={conn} />)}
    </SessionWizardDialog>
  );
}
