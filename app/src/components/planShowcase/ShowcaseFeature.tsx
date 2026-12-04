import { Box, Stack, Tooltip, Typography } from '@mui/material';
import { Check, Info } from 'lucide-react';
import { AppIcon } from '@/components/AppIcon';

interface Props {
  label: string;
  /** Explicação no Tooltip do ícone de informação (foco por teclado e toque). */
  hint?: string;
  /** Cor do visto e do foco (4,5:1 sobre o papel). */
  color: string;
}

/** Linha da lista "o que vem no plano": visto, texto e, se houver, a explicação em Tooltip. */
export function ShowcaseFeature({ label, hint, color }: Props) {
  return (
    <Stack direction="row" spacing={1} alignItems="flex-start" component="li">
      <Box sx={{ color, display: 'inline-flex', pt: '3px' }}><AppIcon icon={Check} size="sm" strokeWidth={3} /></Box>
      <Typography variant="body2" sx={{ flex: 1, color: 'text.secondary', lineHeight: 1.45 }}>{label}</Typography>
      {hint && (
        <Tooltip title={hint} describeChild enterTouchDelay={0} arrow placement="top">
          <Box
            component="span"
            role="img"
            tabIndex={0}
            aria-label={hint}
            sx={{ color: 'text.secondary', display: 'inline-flex', pt: '3px', borderRadius: '50%', cursor: 'help', '&:focus-visible': { outline: '2px solid', outlineColor: color, outlineOffset: 2 } }}
          >
            <AppIcon icon={Info} size="sm" />
          </Box>
        </Tooltip>
      )}
    </Stack>
  );
}
