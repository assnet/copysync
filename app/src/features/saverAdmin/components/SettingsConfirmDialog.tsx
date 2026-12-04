import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import type { SaverSettingsChange } from '../settingsRules';
import { saverAreaStrings } from '../strings/area';
import { saverSettingsStrings } from '../strings/settings';

const s = saverSettingsStrings.confirm;

interface Props {
  changes: SaverSettingsChange[];
  /** `null` = a pausa geral não muda. */
  turning: 'pause' | 'resume' | null;
  saving: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** O que muda, antes e depois, em texto. Mexer na pausa geral repete o aviso e muda o botão. */
export function SettingsConfirmDialog({ changes, turning, saving, onConfirm, onClose }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const { pause } = saverSettingsStrings;
  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth fullScreen={fullScreen} aria-labelledby="saver-settings-confirm">
      <DialogTitle id="saver-settings-confirm" sx={{ fontWeight: 700 }}>{s.title}</DialogTitle>
      <DialogContent>
        <Stack gap={2}>
          {turning && <Alert severity={turning === 'pause' ? 'error' : 'info'}>{turning === 'pause' ? pause.willPause : pause.willResume}</Alert>}
          <Typography variant="body2" color="text.secondary">{s.intro}</Typography>
          <Box component="ul" aria-label={s.title} sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {changes.map((c) => (
              <Box component="li" key={c.path} sx={{ py: 1.25, borderTop: 1, borderColor: 'divider' }}>
                <Typography variant="subtitle2" component="p">{c.label}</Typography>
                <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 1.5, m: 0, overflowWrap: 'anywhere' }}>
                  <Typography component="dt" variant="body2" color="text.secondary">{s.before}</Typography>
                  <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0 }}>{c.from}</Typography>
                  <Typography component="dt" variant="body2">{s.after}</Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}>{c.to}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>{saverAreaStrings.common.cancel}</Button>
        <Button variant="contained" color={turning === 'pause' ? 'error' : 'primary'} onClick={onConfirm} disabled={saving}>
          {saving ? s.saving : turning === 'pause' ? s.savePause : turning === 'resume' ? s.saveResume : s.save}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
