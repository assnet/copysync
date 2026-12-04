import { useEffect, useState } from 'react';
import {
  Alert, AlertTitle, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Tooltip, Typography,
} from '@mui/material';
import { RotateCw } from 'lucide-react';
import { AppIcon } from '@/components';
import { warmerStrings } from '../strings';

const t = warmerStrings.term;

interface Props {
  open: boolean;
  /** O texto deste painel é de outra versão: sem aceite, só recarregar. */
  stale: boolean;
  busy: boolean;
  error: string | null;
  onAccept: () => void;
  onClose: () => void;
}

/** Termo do Aquecedor. A caixa nasce desmarcada a cada abertura e nunca é persistida: aceite exige clique novo. */
export function TermDialog({ open, stale, busy, error, onAccept, onClose }: Props) {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open) setChecked(false);
  }, [open]);

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="warmer-term-title">
      <DialogTitle id="warmer-term-title" sx={{ fontWeight: 700 }}>{t.title}</DialogTitle>
      <DialogContent dividers>
        {stale ? (
          <Alert severity="warning">
            <AlertTitle>{t.staleTitle}</AlertTitle>
            {t.staleBody}
          </Alert>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary">{t.intro}</Typography>
            <Box component="ul" sx={{ my: 2, pl: 2.5, display: 'grid', gap: 1.25 }}>
              {t.items.map((item) => <Typography key={item} component="li" variant="body2">{item}</Typography>)}
            </Box>
            <FormControlLabel
              sx={{ minHeight: 44 }}
              control={<Checkbox checked={checked} onChange={(_, v) => setChecked(v)} disabled={busy} />}
              label={<Typography variant="body2" fontWeight={600}>{t.checkbox}</Typography>}
            />
          </>
        )}
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={busy} color="inherit">{stale ? t.close : t.cancel}</Button>
        {stale ? (
          <Tooltip title={t.reloadTooltip} describeChild>
            <Button variant="contained" startIcon={<AppIcon icon={RotateCw} />} onClick={() => window.location.reload()}>{t.reload}</Button>
          </Tooltip>
        ) : (
          <Button variant="contained" onClick={onAccept} disabled={!checked || busy}>{busy ? t.accepting : t.accept}</Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
