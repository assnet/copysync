import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { Blurred, useBlur } from '@/features/privacy';
import type { SettingsChange } from '../settingsRules';
import { warmerSettingsStrings } from '../strings/settings';
import { warmerSharedStrings } from '../strings/shared';

const s = warmerSettingsStrings.confirm;

interface Props {
  changes: SettingsChange[];
  /** `null` = a chave do motor não muda. */
  turning: 'on' | 'off' | null;
  saving: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** O que muda, antes e depois, em texto. Mexer na chave do motor repete o aviso e muda o botão. */
export function SettingsConfirmDialog({ changes, turning, saving, onConfirm, onClose }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const { engine } = warmerSettingsStrings;
  const blurEmails = useBlur('warmerAdmin.platformEmails');
  const hidden = (change: SettingsChange) => blurEmails && change.path === 'notifications.platformEmails';
  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth fullScreen={fullScreen} aria-labelledby="warmer-settings-confirm">
      <DialogTitle id="warmer-settings-confirm" sx={{ fontWeight: 700 }}>{s.title}</DialogTitle>
      <DialogContent>
        <Stack gap={2}>
          {turning && <Alert severity={turning === 'on' ? 'error' : 'warning'}>{turning === 'on' ? engine.willTurnOn : engine.willTurnOff}</Alert>}
          <Typography variant="body2" color="text.secondary">{s.intro}</Typography>
          <Box component="ul" aria-label={s.title} sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {changes.map((c) => (
              <Box component="li" key={c.path} sx={{ py: 1.25, borderTop: 1, borderColor: 'divider' }}>
                <Typography variant="subtitle2" component="p">{c.label}</Typography>
                <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 1.5, m: 0, overflowWrap: 'anywhere' }}>
                  <Typography component="dt" variant="body2" color="text.secondary">{s.before}</Typography>
                  <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0 }}><Blurred when={hidden(c)} inline>{c.from}</Blurred></Typography>
                  <Typography component="dt" variant="body2">{s.after}</Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}><Blurred when={hidden(c)} inline>{c.to}</Blurred></Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>{warmerSharedStrings.cancel}</Button>
        <Button variant="contained" color={turning === 'on' ? 'error' : 'primary'} onClick={onConfirm} disabled={saving}>
          {saving ? s.saving : turning === 'on' ? s.saveOn : turning === 'off' ? s.saveOff : s.save}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
