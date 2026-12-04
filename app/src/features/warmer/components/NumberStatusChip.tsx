import { Chip, Tooltip } from '@mui/material';
import {
  ArrowLeftRight, CircleOff, Flame, Hourglass, Pause, PauseCircle, ShieldAlert, ShieldCheck, TriangleAlert, Unplug,
  type LucideIcon,
} from 'lucide-react';
import { AppIcon } from '@/components';
import type { WarmerStatusKey } from '../rules';
import { warmerStrings } from '../strings';

const LOOK: Record<WarmerStatusKey, { icon: LucideIcon; tone: string }> = {
  WARMING: { icon: Flame, tone: 'success.main' },
  WAITING: { icon: Hourglass, tone: 'info.main' },
  PROTECTED: { icon: ShieldCheck, tone: 'info.main' },
  DISCONNECTED: { icon: Unplug, tone: 'warning.main' },
  PHONE_CHANGED: { icon: ArrowLeftRight, tone: 'warning.main' },
  RESTRICTED: { icon: TriangleAlert, tone: 'error.main' },
  PAUSED_USER: { icon: Pause, tone: 'text.secondary' },
  PAUSED_PROTECTION: { icon: ShieldAlert, tone: 'warning.main' },
  PAUSED_PLAN_LIMIT: { icon: PauseCircle, tone: 'warning.main' },
  PAUSED_ADMIN: { icon: PauseCircle, tone: 'warning.main' },
  OFF: { icon: CircleOff, tone: 'text.secondary' },
  NOT_CONNECTED: { icon: Unplug, tone: 'text.secondary' },
};

/** Estado do número: ícone + rótulo (nunca só cor). O texto fica na cor do tema para manter contraste. */
export function NumberStatusChip({ status }: { status: WarmerStatusKey }) {
  const { label, hint } = warmerStrings.status[status];
  const { icon, tone } = LOOK[status];
  return (
    <Tooltip title={hint} arrow describeChild enterTouchDelay={0} leaveTouchDelay={6000}>
      <Chip
        size="small"
        variant="outlined"
        tabIndex={0}
        icon={<AppIcon icon={icon} size="sm" />}
        label={label}
        data-status={status}
        sx={{ borderColor: tone, fontWeight: 600, '& .MuiChip-icon': { color: tone, ml: 0.75 } }}
      />
    </Tooltip>
  );
}
