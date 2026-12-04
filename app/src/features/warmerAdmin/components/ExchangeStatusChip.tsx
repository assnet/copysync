import { Chip, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { CircleCheck, CircleX, MessagesSquare, type LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components';
import { warmerStateColor } from '../stateStyle';
import { warmerExchangesStrings } from '../strings/exchanges';
import type { WarmerAdminNumberState, WarmerExchangeStatus } from '../types';

/** Cor emprestada do estado de número com o mesmo peso: andando, neutro, atenção. */
const STYLE: Record<WarmerExchangeStatus, { icon: LucideIcon; tone: WarmerAdminNumberState }> = {
  RUNNING: { icon: MessagesSquare, tone: 'WARMING' },
  DONE: { icon: CircleCheck, tone: 'PAUSED' },
  ABORTED: { icon: CircleX, tone: 'DISCONNECTED' },
};

export function ExchangeStatusChip({ status }: { status: WarmerExchangeStatus }) {
  const { icon, tone } = STYLE[status];
  const color = warmerStateColor(tone, useTheme().palette.mode);
  return (
    <Chip
      size="small"
      icon={<AppIcon icon={icon} size="sm" />}
      label={warmerExchangesStrings.statuses[status]}
      sx={{ color, bgcolor: alpha(color, 0.12), '& .MuiChip-icon': { color: 'inherit', ml: 0.75 } }}
    />
  );
}
