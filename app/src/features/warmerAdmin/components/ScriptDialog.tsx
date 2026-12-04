import { useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import { Plus, Trash2 } from 'lucide-react';
import { AppIcon, ConfirmDialog, ToggleOption } from '@/components';
import { adminWarmerService } from '@/services/adminWarmer.service';
import {
  MAX_TITLE, MAX_TURNS, MAX_VERSIONS, MIN_TURNS, addTurn, addVersion, removeTurn, scriptSaveError, setTurn, toTurns, validateScript,
  versionWithError, type ScriptDraft, type ScriptErrors,
} from '../contentRules';
import { warmerContentStrings } from '../strings/content';
import { warmerSharedStrings } from '../strings/shared';
import type { WarmerScript } from '../types';
import { ConversationPreview, VersionTabs, sideOf } from './ConversationPreview';

const s = warmerContentStrings;
const t = s.editor;

interface Props {
  draft: ScriptDraft;
  /** Difere do que está salvo: fechar pede confirmação. */
  dirty: boolean;
  onChange: (draft: ScriptDraft) => void;
  onSaved: (script: WarmerScript) => void;
  onClose: () => void;
}

/** Edita a conversa inteira, uma versão por vez, com a prévia ao lado. O rascunho é de quem abre (sobrevive ao reload). */
export function ScriptDialog({ draft, dirty, onChange, onSaved, onClose }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));
  const [tab, setTab] = useState(0);
  const [errors, setErrors] = useState<ScriptErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  const { versions } = draft;
  const k = Math.min(tab, versions.length - 1);
  const version = versions[k]!;
  const invalid = new Set(Object.keys(errors).map((path) => Number(path.split('.')[2])));

  const clearError = (path: string) => setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([field]) => field !== path)));
  /** Mudar a estrutura troca os índices: os erros por fala deixam de apontar para o lugar certo. */
  const restructure = (next: string[][], nextTab = k) => {
    onChange({ ...draft, versions: next });
    setErrors({});
    setTab(nextTab);
  };
  const reject = (fields: ScriptErrors, text: string) => {
    setErrors(fields);
    setMessage(text);
    const target = versionWithError(fields);
    if (target !== null) setTab(target);
  };

  const close = () => (dirty ? setDiscarding(true) : onClose());
  const save = async () => {
    const found = validateScript(draft);
    if (Object.keys(found).length > 0) {
      reject(found, found.title && Object.keys(found).length === 1 ? found.title : t.errors.fields);
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const input = { title: draft.title.trim(), turns: toTurns(versions), enabled: draft.enabled };
      onSaved(draft.id ? await adminWarmerService.updateScript(draft.id, input) : await adminWarmerService.createScript(input));
    } catch (err) {
      const { fields, message: text } = scriptSaveError(err);
      reject(fields, text);
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      // Clique fora não fecha: é fácil perder um texto longo sem querer.
      onClose={(_, reason) => { if (reason === 'escapeKeyDown' && !saving) close(); }}
      maxWidth="md"
      fullWidth
      fullScreen={fullScreen}
      aria-labelledby="warmer-script-title"
    >
      <DialogTitle id="warmer-script-title" sx={{ fontWeight: 700 }}>{draft.id ? t.editTitle : t.createTitle}</DialogTitle>
      <DialogContent dividers>
        <Stack gap={2.5}>
          <TextField
            label={t.title}
            value={draft.title}
            onChange={(e) => {
              onChange({ ...draft, title: e.target.value });
              clearError('title');
            }}
            error={Boolean(errors.title)}
            helperText={errors.title ?? t.titleHelp}
            inputProps={{ maxLength: MAX_TITLE }}
            autoFocus
            fullWidth
          />
          <Box>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
              <VersionTabs count={versions.length} value={k} onChange={setTab} invalid={invalid} />
              <Tooltip title={versions.length >= MAX_VERSIONS ? s.versions.addFull : ''} arrow>
                <span>
                  <Button
                    size="small"
                    startIcon={<AppIcon icon={Plus} size="sm" />}
                    disabled={versions.length >= MAX_VERSIONS}
                    onClick={() => restructure(addVersion(versions), versions.length)}
                  >
                    {s.versions.add}
                  </Button>
                </span>
              </Tooltip>
              {versions.length > 1 && (
                <Button size="small" color="error" startIcon={<AppIcon icon={Trash2} size="sm" />} onClick={() => restructure(versions.filter((_, kk) => kk !== k), Math.max(0, k - 1))}>
                  {s.versions.remove}
                </Button>
              )}
            </Stack>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>{`${s.versions.help} ${t.rules}`}</Typography>
          </Box>

          <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 3fr) minmax(0, 2fr)' }, alignItems: 'start' }}>
            <Stack gap={1.5}>
              {version.map((text, i) => {
                const path = `turns.${i}.${k}`;
                return (
                  <Stack key={i} direction="row" alignItems="flex-start" gap={0.5}>
                    <TextField
                      label={t.turn(i + 1, s.sides[sideOf(i)])}
                      value={text}
                      onChange={(e) => {
                        onChange({ ...draft, versions: setTurn(versions, k, i, e.target.value) });
                        clearError(path);
                      }}
                      error={Boolean(errors[path])}
                      helperText={errors[path]}
                      multiline
                      fullWidth
                      size="small"
                    />
                    {version.length > MIN_TURNS && (
                      <Tooltip title={t.removeTurn(i + 1)} arrow>
                        <IconButton aria-label={t.removeTurn(i + 1)} onClick={() => restructure(removeTurn(versions, i))} sx={{ width: 40, height: 40 }}>
                          <AppIcon icon={Trash2} size="sm" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Stack>
                );
              })}
              <Tooltip title={version.length >= MAX_TURNS ? t.addTurnFull : ''} arrow>
                <Box component="span" sx={{ alignSelf: 'flex-start' }}>
                  <Button startIcon={<AppIcon icon={Plus} size="sm" />} disabled={version.length >= MAX_TURNS} onClick={() => restructure(addTurn(versions))}>
                    {t.addTurn}
                  </Button>
                </Box>
              </Tooltip>
            </Stack>
            <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
              <Typography variant="subtitle2" component="h3" sx={{ mb: 1.5 }}>{t.preview}</Typography>
              <ConversationPreview version={version} />
            </Box>
          </Box>

          <ToggleOption checked={draft.enabled} onChange={(enabled) => onChange({ ...draft, enabled })} title={t.enabled} description={t.enabledHelp} />
        </Stack>
      </DialogContent>
      {message && <Alert severity="error" role="alert" sx={{ mx: 3, mt: 2 }}>{message}</Alert>}
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={close} disabled={saving}>{warmerSharedStrings.cancel}</Button>
        <Button variant="contained" onClick={() => void save()} disabled={saving || !dirty}>{saving ? t.saving : t.save}</Button>
      </DialogActions>
      <ConfirmDialog
        open={discarding}
        title={t.discardTitle}
        description={t.discardDescription}
        confirmLabel={t.discard}
        cancelLabel={t.keep}
        confirmColor="error"
        onConfirm={onClose}
        onClose={() => setDiscarding(false)}
      />
    </Dialog>
  );
}
