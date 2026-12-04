import { Chip, Tooltip, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { AppIcon } from '@/components';
import { WARMER_STATE_ICON, warmerStateColor } from '../stateStyle';
import { warmerAdminStrings as S } from '../strings';
import type { WarmerAdminNumberState, WarmerPauseReason } from '../types';

interface Props {
  state: WarmerAdminNumberState;
  /** Com pausa, o tooltip diz quem ou o que pausou. */
  pauseReason?: WarmerPauseReason | null;
}

/** Estado do número no admin: ícone, rótulo e explicação no foco, no cursor e no toque. */
export function WarmerStateChip({ state, pauseReason = null }: Props) {
  const color = warmerStateColor(state, useTheme().palette.mode);
  const { label, help } = S.states[state];
  const title = state === 'PAUSED' && pauseReason ? `${S.pauseReasons[pauseReason]}. ${help}` : help;
  return (
    <Tooltip title={title} arrow describeChild enterTouchDelay={0} leaveTouchDelay={4000}>
      <Chip
        size="small"
        tabIndex={0}
        icon={<AppIcon icon={WARMER_STATE_ICON[state]} size="sm" />}
        label={label}
        sx={{ color, bgcolor: alpha(color, 0.12), '& .MuiChip-icon': { color: 'inherit', ml: 0.75 } }}
      />
    </Tooltip>
  );
}
