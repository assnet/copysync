import { Box, Typography, useTheme, type SxProps, type Theme } from '@mui/material';
import { AppIcon, type AppIconSize } from '@/components';
import { Blurred, useBlur } from '@/features/privacy';
import { WARMER_STATE_ICON, warmerStateColor } from '../../stateStyle';
import { warmerAdminStrings as S } from '../../strings';
import type { WarmerMapNode, WarmerNumberState } from '../../types';

/** Nome da sessão: costuma ser o nome do negócio, por isso borra junto com o nome da conta. */
export function SessionName({ name }: { name: string }) {
  return <Blurred when={useBlur('warmerAdmin.tenantName')} inline radius={5}>{name}</Blurred>;
}

/** Sessão e conta na mesma linha: "Vendas" se repete entre contas, então o nome sozinho não identifica. */
export function NodeTitle({ node }: { node: Pick<WarmerMapNode, 'sessionName' | 'tenantName'> }) {
  return (
    <Typography variant="body2" component="span" noWrap sx={{ display: 'block', flex: 1, minWidth: 0, lineHeight: 1.45 }}>
      <Box component="span" sx={{ fontWeight: 600 }}><SessionName name={node.sessionName} /></Box>
      <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.75 }}><SessionName name={node.tenantName} /></Typography>
    </Typography>
  );
}

/** Ícone do estado com a cor dele; `labelled` quando não há o texto do estado por perto. */
export function StateMark({ state, size = 'sm', labelled = false, sx }: {
  state: WarmerNumberState;
  size?: AppIconSize;
  labelled?: boolean;
  sx?: SxProps<Theme>;
}) {
  const color = warmerStateColor(state, useTheme().palette.mode);
  return (
    <Box component="span" sx={[{ display: 'inline-flex', flexShrink: 0, color }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <AppIcon icon={WARMER_STATE_ICON[state]} size={size} label={labelled ? S.states[state].label : undefined} />
    </Box>
  );
}
