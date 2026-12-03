import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, FormControl, FormControlLabel, FormGroup, FormHelperText,
  FormLabel, IconButton, InputAdornment, Snackbar, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import { Info } from 'lucide-react';
import { AppIcon, SectionCard } from '@/components';
import { proxyAdminStrings } from '../strings';
import { PROXY_MARKETPLACES, type ProxyMarketplace, type ProxySettingsView, type TestProxyResult } from '../types';
import type { useProxySettings } from '../useProxySettings';

const s = proxyAdminStrings;

/** Tooltip de ajuda ao lado de um campo (mesmo padrão da tela de Workers). */
function HelpTip({ label, help }: { label: string; help: string }) {
  return (
    <Tooltip title={help}>
      <IconButton size="small" aria-label={s.helpAria(label)}>
        <AppIcon icon={Info} size="sm" />
      </IconButton>
    </Tooltip>
  );
}

const PROTOCOL_RE = /^https?:\/\//i;

function sameMarketplaces(a: readonly ProxyMarketplace[], b: readonly ProxyMarketplace[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((m) => set.has(m));
}

interface Props {
  view: ProxySettingsView;
  proxy: ReturnType<typeof useProxySettings>;
}

/** Formulário do proxy de leitura: conexão, marcadores de marketplace, teste e gravação. */
export default function ProxySettingsForm({ view, proxy }: Props) {
  const [enabled, setEnabled] = useState(view.enabled);
  const [url, setUrl] = useState(view.url);
  const [username, setUsername] = useState(view.username ?? '');
  const [marketplaces, setMarketplaces] = useState<ProxyMarketplace[]>(view.marketplaces);
  // Senha: nunca vem preenchida (a API só diz se existe). `editing` revela o campo vazio.
  const [editingPassword, setEditingPassword] = useState(false);
  const [removePassword, setRemovePassword] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestProxyResult | null>(null);
  const [testFailed, setTestFailed] = useState(false);

  // Após salvar (ou 409 recarregar), `view` é um novo objeto: volta o rascunho ao gravado.
  useEffect(() => {
    setEnabled(view.enabled);
    setUrl(view.url);
    setUsername(view.username ?? '');
    setMarketplaces(view.marketplaces);
    setEditingPassword(false);
    setRemovePassword(false);
    setPasswordInput('');
    setTestResult(null);
    setTestFailed(false);
  }, [view]);

  const urlTrimmed = url.trim();
  const urlLocalError = urlTrimmed === ''
    ? s.fields.url.required
    : (PROTOCOL_RE.test(urlTrimmed) ? null : s.fields.url.protocol);
  const urlError = urlLocalError ?? (proxy.serverFieldError === 'url' ? s.fields.url.protocol : null);

  const usernamePayload = username.trim() === '' ? null : username.trim();

  /** ausente = mantém a atual; `null` = remove; string = define. */
  const passwordPayload = useMemo((): string | null | undefined => {
    if (removePassword) return null;
    if (!view.passwordSet) return passwordInput !== '' ? passwordInput : undefined;
    return editingPassword && passwordInput !== '' ? passwordInput : undefined;
  }, [editingPassword, passwordInput, removePassword, view.passwordSet]);

  const changed = enabled !== view.enabled
    || urlTrimmed !== view.url
    || usernamePayload !== view.username
    || !sameMarketplaces(marketplaces, view.marketplaces)
    || passwordPayload !== undefined;

  const toggleMarketplace = (m: ProxyMarketplace) => {
    setMarketplaces((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  const onConnectionChange = () => {
    // Campos de conexão mudaram: o resultado do teste anterior deixa de valer.
    setTestResult(null);
    setTestFailed(false);
    if (proxy.serverFieldError) proxy.clearServerFieldError();
  };

  const onTest = async () => {
    if (urlLocalError) return;
    setTesting(true);
    setTestResult(null);
    setTestFailed(false);
    const result = await proxy.test({ url: urlTrimmed, username: usernamePayload, password: passwordPayload });
    if (result) setTestResult(result);
    else setTestFailed(true);
    setTesting(false);
  };

  const onSave = async () => {
    if (urlLocalError) return;
    await proxy.save({ enabled, url: urlTrimmed, username: usernamePayload, password: passwordPayload, marketplaces });
  };

  const saveDisabled = proxy.saving || !changed || Boolean(urlLocalError);

  return (
    <Stack spacing={2}>
      <SectionCard title={s.sections.connection.title} subtitle={s.sections.connection.subtitle}>
        <Stack spacing={3}>
          <FormControlLabel
            control={(
              <Switch
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                inputProps={{ 'aria-label': s.fields.enabled.ariaLabel }}
              />
            )}
            label={(
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <Typography variant="body2">{s.fields.enabled.label}</Typography>
                <HelpTip label={s.fields.enabled.label} help={s.fields.enabled.help} />
              </Stack>
            )}
          />

          <TextField
            label={s.fields.url.label}
            value={url}
            onChange={(e) => { setUrl(e.target.value); onConnectionChange(); }}
            placeholder={s.fields.url.placeholder}
            error={Boolean(urlError)}
            helperText={urlError ?? s.fields.url.help}
            fullWidth
            autoComplete="off"
            inputProps={{ inputMode: 'url' }}
            InputProps={{ endAdornment: (
              <InputAdornment position="end"><HelpTip label={s.fields.url.label} help={s.fields.url.help} /></InputAdornment>
            ) }}
          />

          <TextField
            label={s.fields.username.label}
            value={username}
            onChange={(e) => { setUsername(e.target.value); onConnectionChange(); }}
            helperText={s.fields.username.help}
            fullWidth
            autoComplete="off"
            InputProps={{ endAdornment: (
              <InputAdornment position="end"><HelpTip label={s.fields.username.label} help={s.fields.username.help} /></InputAdornment>
            ) }}
          />

          {/* Senha: campo direto quando não há senha salva; senão, resumo + Alterar/Remover. */}
          {view.passwordSet && !editingPassword ? (
            <Box>
              <Typography variant="body2" sx={{ mb: 1 }}>{s.fields.password.label}</Typography>
              {removePassword ? (
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Alert severity="warning" sx={{ py: 0 }}>{s.fields.password.removed}</Alert>
                  <Button size="small" onClick={() => { setRemovePassword(false); onConnectionChange(); }}>
                    {s.fields.password.undoRemove}
                  </Button>
                </Stack>
              ) : (
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Chip size="small" variant="outlined" label={s.fields.password.set} />
                  <Button size="small" onClick={() => setEditingPassword(true)}>{s.fields.password.change}</Button>
                  <Button size="small" color="error" onClick={() => { setRemovePassword(true); onConnectionChange(); }}>
                    {s.fields.password.remove}
                  </Button>
                </Stack>
              )}
            </Box>
          ) : (
            <TextField
              type="password"
              label={view.passwordSet ? s.fields.password.newLabel : s.fields.password.label}
              value={passwordInput}
              onChange={(e) => { setPasswordInput(e.target.value); onConnectionChange(); }}
              helperText={s.fields.password.help}
              fullWidth
              autoComplete="new-password"
              InputProps={{ endAdornment: view.passwordSet ? (
                <InputAdornment position="end">
                  <Button size="small" onClick={() => { setEditingPassword(false); setPasswordInput(''); onConnectionChange(); }}>
                    {s.fields.password.keep}
                  </Button>
                </InputAdornment>
              ) : (
                <InputAdornment position="end"><HelpTip label={s.fields.password.label} help={s.fields.password.help} /></InputAdornment>
              ) }}
            />
          )}

          <Box>
            <Button variant="outlined" onClick={() => void onTest()} disabled={testing || Boolean(urlLocalError)}>
              {testing ? (
                <>
                  <CircularProgress size={16} sx={{ mr: 1 }} aria-hidden />
                  {s.actions.testing}
                </>
              ) : s.actions.test}
            </Button>
            {testFailed && <Alert severity="error" sx={{ mt: 2 }}>{s.errors.testFailed}</Alert>}
            {testResult && (
              <Alert severity={testResult.ok ? 'success' : 'error'} sx={{ mt: 2 }}>
                {testResult.ok ? (
                  <Stack spacing={0.25}>
                    <span>{s.test.ok}</span>
                    {testResult.latencyMs !== null && <span>{s.test.latency(testResult.latencyMs)}</span>}
                    {testResult.ip !== null && <span>{s.test.ip(testResult.ip)}</span>}
                  </Stack>
                ) : s.test.failure(testResult.error)}
              </Alert>
            )}
          </Box>
        </Stack>
      </SectionCard>

      <SectionCard title={s.sections.marketplaces.title} subtitle={s.sections.marketplaces.subtitle}>
        <FormControl component="fieldset" variant="standard" fullWidth>
          <FormLabel component="legend" sx={{ mb: 1 }}>{s.marketplaces.legend}</FormLabel>
          <FormGroup sx={{ flexDirection: 'row', flexWrap: 'wrap', gap: { xs: 0, sm: 1 } }}>
            {PROXY_MARKETPLACES.map((m) => (
              <FormControlLabel
                key={m}
                control={<Checkbox checked={marketplaces.includes(m)} onChange={() => toggleMarketplace(m)} />}
                label={s.marketplaces.labels[m]}
                sx={{ minWidth: { xs: '100%', sm: 180 } }}
              />
            ))}
          </FormGroup>
          <FormHelperText>{marketplaces.length === 0 ? s.marketplaces.all : s.marketplaces.help}</FormHelperText>
        </FormControl>
      </SectionCard>

      <Stack
        direction={{ xs: 'column-reverse', sm: 'row' }}
        spacing={1.5}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        justifyContent="space-between"
      >
        <Typography variant="body2" color="text.secondary">
          {view.updatedAt ? s.lastSaved(new Date(view.updatedAt).toLocaleString('pt-BR')) : s.neverSaved}
        </Typography>
        <Button variant="contained" onClick={() => void onSave()} disabled={saveDisabled}>
          {proxy.saving ? s.actions.saving : s.actions.save}
        </Button>
      </Stack>

      <Snackbar
        open={Boolean(proxy.notice)}
        autoHideDuration={6000}
        onClose={proxy.clearNotice}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {proxy.notice
          ? <Alert severity={proxy.notice.severity} variant="filled" onClose={proxy.clearNotice}>{proxy.notice.text}</Alert>
          : <span />}
      </Snackbar>
    </Stack>
  );
}
