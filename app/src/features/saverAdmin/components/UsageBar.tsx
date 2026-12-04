import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { SaverUsage } from '../adminTypes';
import { n } from '../strings/area';
import { saverAccountsStrings } from '../strings/accounts';

const s = saverAccountsStrings.usage;

/** Parte do limite já usada, de 0 a 100; sem limite = `null`. */
export function usagePercent({ used, limit }: SaverUsage): number | null {
  if (limit === null) return null;
  return limit <= 0 ? (used > 0 ? 100 : 0) : Math.min(100, Math.round((used / limit) * 100));
}

interface Props {
  label: string;
  usage: SaverUsage;
  /** Produto inativo: os limites vêm zerados, então só o que a conta guarda aparece. */
  inactive?: boolean;
}

/** Uso × limite em texto e barra. A cor muda perto do teto, e o texto diz o mesmo. */
export function UsageBar({ label, usage, inactive }: Props) {
  const percent = inactive ? null : usagePercent(usage);
  const full = percent !== null && percent >= 100;
  // Limite reduzido depois do uso: a conta guarda o que tinha e fica acima do teto.
  const over = full && usage.limit !== null && usage.used > usage.limit;
  const color = full ? 'error' : percent !== null && percent >= 80 ? 'warning' : 'primary';
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1}>
        <Typography variant="caption" color="text.secondary" noWrap>{label}</Typography>
        <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: full ? 700 : 400 }} color={full ? 'error.main' : 'text.primary'}>
          {inactive ? n(usage.used) : s.value(usage.used, usage.limit)}{full ? ` · ${over ? s.over : s.full}` : ''}
        </Typography>
      </Stack>
      {percent !== null && (
        <LinearProgress
          variant="determinate"
          value={percent}
          color={color}
          aria-label={s.aria(label, usage.used, usage.limit)}
          sx={{ height: 6, borderRadius: 3, mt: 0.25 }}
        />
      )}
    </Box>
  );
}
