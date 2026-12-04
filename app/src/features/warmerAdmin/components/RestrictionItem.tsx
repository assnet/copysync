import { Box, Button, Stack, Typography, useTheme } from '@mui/material';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { AppIcon } from '@/components';
import { Blurred, useBlur } from '@/features/privacy';
import { formatDateTime } from '../tabFormat';
import { evidenceText } from '../numberRules';
import { warmerStateColor } from '../stateStyle';
import { warmerAdminStrings } from '../strings';
import { warmerNumbersStrings } from '../strings/numbers';
import type { WarmerRestriction } from '../types';
import { WarmerPhone, WarmerTenantName } from './WarmerPrivateText';

const s = warmerNumbersStrings.restrictions;

function resolutionText({ resolvedAt, resolution }: WarmerRestriction): string | null {
  const date = formatDateTime(resolvedAt);
  if (!date) return null;
  return resolution ? s.resolution[resolution](date) : s.resolvedOther(date);
}

/** Um evento do detector: sinal, evidência em frase, quando e como terminou. Com `onOpenNumber`, mostra de quem é. */
export function RestrictionItem({ restriction: r, onOpenNumber }: { restriction: WarmerRestriction; onOpenNumber?: () => void }) {
  const mode = useTheme().palette.mode;
  const resolved = resolutionText(r);
  const blurUser = useBlur('warmerAdmin.userName');
  return (
    <Box component="li" sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.75 }}>
      <Stack direction="row" gap={1} alignItems="center" sx={{ color: warmerStateColor(resolved ? 'PAUSED' : 'RESTRICTED', mode) }}>
        <AppIcon icon={resolved ? CircleCheck : TriangleAlert} size="sm" />
        <Typography variant="subtitle2" component="p">{warmerAdminStrings.signals[r.signal]?.label ?? r.signal}</Typography>
      </Stack>
      {onOpenNumber && (
        <Stack direction="row" alignItems="center" gap={1} sx={{ mt: 0.5 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <WarmerPhone phone={r.phone} typographyProps={{ variant: 'body2', sx: { fontWeight: 600 } }} />
            <WarmerTenantName name={r.tenantName} typographyProps={{ variant: 'caption', component: 'p', color: 'text.secondary' }} />
          </Box>
          <Button size="small" onClick={onOpenNumber} sx={{ minHeight: 40, flexShrink: 0 }}>{s.openNumber}</Button>
        </Stack>
      )}
      <Typography variant="body2" sx={{ mt: 0.5 }}>{evidenceText(r)}</Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
        {s.detectedAt(formatDateTime(r.detectedAt) ?? '')}
      </Typography>
      {resolved && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ overflowWrap: 'anywhere' }}>
          {`${resolved} · ${s.resolvedBy} `}
          {r.resolvedByName
            ? <Blurred when={blurUser} inline>{r.resolvedByName}</Blurred>
            : r.resolvedByUserId ? s.resolvedByDeleted : s.resolvedBySystem}
        </Typography>
      )}
    </Box>
  );
}
