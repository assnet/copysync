import { useId, useMemo } from 'react';
import { Box, Button, Chip, CircularProgress, IconButton, Paper, Switch, Tooltip, Typography, useTheme } from '@mui/material';
import { ArrowLeftRight, CircleMinus, Flame, MessageCircle, Play, QrCode, Trash2 } from 'lucide-react';
import { Link as RouterLink } from 'react-router-dom';
import { AppIcon, OverflowTooltipText, WhatsAppIcon, brandColor } from '@/components';
import { SUPPORT_CHAT_PATH } from '@/features/platformLinks/links';
import { Blurred, useBlur } from '@/features/privacy';
import { WARMER_PLANS_PATH } from '@/features/products';
import { formatInternationalPhone } from '@/features/sessions/utils';
import { buildJourney } from '../journey';
import { isSwitchLocked, isWarmingOn, needsConnection, statusKeyOf } from '../rules';
import { warmerStrings } from '../strings';
import type { WarmerPlan, WarmerSessionItem } from '../types';
import { warmWash } from '../warmerStyle';
import { NumberStatusChip } from './NumberStatusChip';
import { PhaseJourney } from './PhaseJourney';

const t = warmerStrings.row;

/** Ações da linha; a tela decide confirmação e chamada. */
export type RowAction = 'toggle' | 'connect' | 'resume' | 'useCurrentPhone' | 'remove' | 'deleteSession';

interface Props {
  item: WarmerSessionItem;
  /** Fases planejadas; sem plano válido, a linha mostra só dia e fase. */
  plan?: WarmerPlan | null;
  /** false = operador: só lê. */
  canManage: boolean;
  busy: boolean;
  onAction: (action: RowAction, item: WarmerSessionItem) => void;
}

/** Uma sessão de WhatsApp da conta. Nunca mostra contador, parceiro nem nota (WARM-16). */
export function NumberRow({ item, plan, canManage, busy, onAction }: Props) {
  const theme = useTheme();
  const guidanceId = useId();
  const blurName = useBlur('warmer.sessionName');
  const blurPhone = useBlur('warmer.phone');
  const { name, phone, number, dedicated } = item;
  const status = statusKeyOf(item);
  const { hint, guidance } = warmerStrings.status[status];
  const on = isWarmingOn(number);
  const locked = isSwitchLocked(item);
  const day = number?.day;
  const journey = useMemo(() => (day === undefined ? null : buildJourney(plan, day)), [plan, day]);
  const moving = status === 'WARMING';

  const actions = !canManage ? [] : [
    status === 'RESTRICTED' && (
      <Tooltip key="resume" title={t.resumeTooltip} describeChild>
        <Button variant="contained" startIcon={<AppIcon icon={Play} />} aria-label={t.resumeAria(name)} onClick={() => onAction('resume', item)} sx={{ minHeight: 44 }}>
          {t.resume}
        </Button>
      </Tooltip>
    ),
    status === 'PHONE_CHANGED' && (
      <Tooltip key="phone" title={t.useCurrentPhoneTooltip} describeChild>
        <Button variant="contained" startIcon={<AppIcon icon={ArrowLeftRight} />} onClick={() => onAction('useCurrentPhone', item)} sx={{ minHeight: 44 }}>
          {t.useCurrentPhone}
        </Button>
      </Tooltip>
    ),
    needsConnection(item) && (
      <Tooltip key="connect" title={t.connectTooltip} describeChild>
        <Button variant="outlined" startIcon={<AppIcon icon={QrCode} />} aria-label={t.connectAria(name)} onClick={() => onAction('connect', item)} sx={{ minHeight: 44 }}>
          {t.connect}
        </Button>
      </Tooltip>
    ),
    status === 'PAUSED_PLAN_LIMIT' && (
      <Tooltip key="plans" title={warmerStrings.slots.seePlansTooltip} describeChild>
        <Button variant="outlined" component={RouterLink} to={WARMER_PLANS_PATH} sx={{ minHeight: 44 }}>{warmerStrings.slots.seePlans}</Button>
      </Tooltip>
    ),
    status === 'PAUSED_ADMIN' && (
      <Tooltip key="support" title={t.supportTooltip} describeChild>
        <Button variant="outlined" component="a" href={SUPPORT_CHAT_PATH} target="_blank" rel="noopener noreferrer" startIcon={<AppIcon icon={MessageCircle} />} sx={{ minHeight: 44 }}>
          {t.support}
        </Button>
      </Tooltip>
    ),
  ].filter(Boolean);

  const removal = dedicated
    ? { action: 'deleteSession' as const, title: t.deleteSession, aria: t.deleteSessionAria(name), icon: Trash2 }
    : number && { action: 'remove' as const, title: t.remove, aria: t.removeAria(name), icon: CircleMinus };

  return (
    <Paper
      variant="outlined"
      component="li"
      aria-busy={busy}
      data-status={status}
      sx={{ position: 'relative', overflow: 'hidden', p: 2, borderRadius: 3, display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}
    >
      {/* Brilho morno só de quem está aquecendo; some devagar ao parar. */}
      <Box
        aria-hidden
        sx={{
          position: 'absolute', inset: 0, pointerEvents: 'none', background: warmWash(theme, journey ? journey.percent / 100 : 0),
          opacity: moving ? 1 : 0, transition: 'opacity 420ms ease', '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        }}
      />
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: { xs: 1, sm: 1.5 } }}>
        <Box
          role="img"
          aria-label={t.channel}
          sx={{
            width: 40, height: 40, flexShrink: 0, borderRadius: 2.5, display: 'grid', placeItems: 'center',
            bgcolor: 'action.hover', color: brandColor('whatsapp', theme.palette.mode),
          }}
        >
          <AppIcon icon={WhatsAppIcon} size="md" />
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <OverflowTooltipText text={name} disabled={blurName} typographyProps={{ variant: 'subtitle1', component: 'h2', fontWeight: 700, lineHeight: 1.4 }}>
            <Blurred when={blurName} inline>{name}</Blurred>
          </OverflowTooltipText>
          <Typography variant="body2" color="text.secondary" component="p" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: phone ? 'nowrap' : 'normal' }}>
            {phone ? <Blurred when={blurPhone} inline>{formatInternationalPhone(phone)}</Blurred> : t.noPhone}
          </Typography>
        </Box>

        {canManage && (
          <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0, mt: -0.25, mr: -1 }}>
            {busy && <CircularProgress size={16} aria-label={t.saving} sx={{ mr: 0.5 }} />}
            <Tooltip title={locked ? '' : on ? t.toggleOn : t.toggleOff} describeChild>
              {/* Área de toque de 44 px em volta do switch */}
              <Box component="label" sx={{ width: 44, height: 44, display: 'grid', placeItems: 'center', cursor: locked ? 'default' : 'pointer' }}>
                <Switch
                  checked={on}
                  disabled={locked}
                  onChange={() => onAction('toggle', item)}
                  inputProps={{ 'aria-label': t.toggle(name), 'aria-describedby': guidance ? guidanceId : undefined }}
                />
              </Box>
            </Tooltip>
            {removal && (
              <Tooltip title={removal.title}>
                <IconButton
                  aria-label={removal.aria}
                  onClick={() => onAction(removal.action, item)}
                  sx={{ width: 44, height: 44, color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                >
                  <AppIcon icon={removal.icon} size="md" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <NumberStatusChip status={status} />
        {dedicated && (
          <Tooltip title={t.dedicatedTooltip} describeChild enterTouchDelay={0}>
            <Chip size="small" variant="outlined" tabIndex={0} icon={<AppIcon icon={Flame} size="sm" />} label={t.dedicated} sx={{ '& .MuiChip-icon': { ml: 0.75 } }} />
          </Tooltip>
        )}
        {number && !journey && (
          <Tooltip title={t.dayPhaseTooltip} describeChild enterTouchDelay={0}>
            <Typography variant="body2" color="text.secondary" component="span" tabIndex={0}>{t.dayPhase(number.day, number.phase)}</Typography>
          </Tooltip>
        )}
      </Box>

      {journey && <PhaseJourney journey={journey} moving={moving} showStopped={!guidance} />}

      {guidance && <Typography id={guidanceId} variant="body2" color="text.secondary">{hint}</Typography>}
      {actions.length > 0 && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>{actions}</Box>}
    </Paper>
  );
}
