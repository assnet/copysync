import { Link } from 'react-router-dom';
import { Box, Button, Card, Divider, IconButton, Stack, Tooltip, Typography, useTheme } from '@mui/material';
import { X } from 'lucide-react';
import { AppIcon } from '@/components';
import { chartColors } from '@/features/opsMetrics/chartColors';
import { partnersOf, talkedPartners, type MapModel } from '../../map/mapModel';
import { formatInteger, formatServerDateTime } from '../../numberFormat';
import { warmerExchangesPath, warmerNumberPath } from '../../paths';
import { warmerAdminStrings as S } from '../../strings';
import { warmerMapStrings as M } from '../../strings/map';
import type { WarmerMapNode } from '../../types';
import { WarmerPhone, WarmerTenantName } from '../WarmerPrivateText';
import { WarmerStateChip } from '../WarmerStateChip';
import { SessionName } from './MapLabels';
import { MissingPartners } from './MissingPartners';
import { PartnerBars } from './PartnerBars';

const t = M.card;
const TOP_PARTNERS = 4;
const MISSING_SHOWN = 3;

interface Props {
  model: MapModel;
  node: WarmerMapNode;
  /** Fixado por clique: mostra o botão de tirar o destaque. */
  pinned: boolean;
  onClose: () => void;
}

/** Cartão do número em destaque: quem é, como está, com quem falou e com quem falta falar. */
export function MapNodeCard({ model, node, pinned, onClose }: Props) {
  const [sentColor, receivedColor] = chartColors(useTheme().palette.mode).ordered;
  const partners = partnersOf(model, node.id);
  const active = partners.filter((p) => p.sent > 0 || p.received > 0);
  const missing = model.complete ? partners.filter((p) => !p.talked) : [];
  const metric = (label: string, value: number, color?: string) => (
    <Box>
      <Typography variant="h6" component="dd" sx={{ m: 0, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{formatInteger(value)}</Typography>
      <Typography variant="caption" component="dt" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        {color && <Box component="span" aria-hidden sx={{ width: 10, height: 4, borderRadius: 1, bgcolor: color }} />}
        {label}
      </Typography>
    </Box>
  );
  const detail = (label: string, value: string) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, minWidth: 0 }}>
      <Typography variant="body2" component="dt" color="text.secondary">{label}</Typography>
      <Typography variant="body2" component="dd" noWrap sx={{ m: 0 }}>{value}</Typography>
    </Box>
  );

  return (
    <Card component="section" aria-label={t.aria} sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" component="h3" noWrap><SessionName name={node.sessionName} /></Typography>
          <WarmerTenantName name={node.tenantName} typographyProps={{ variant: 'body2', color: 'text.secondary' }} />
          <WarmerPhone phone={node.phone} typographyProps={{ variant: 'body2', color: 'text.secondary' }} />
        </Box>
        {pinned && (
          <Tooltip title={t.close}>
            <IconButton aria-label={t.close} onClick={onClose} sx={{ width: 40, height: 40, mt: -0.5, mr: -0.5 }}>
              <AppIcon icon={X} size="sm" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1, mt: 1 }}>
        <WarmerStateChip state={node.state} pauseReason={node.pauseReason} />
        <Typography variant="body2" color="text.secondary">{S.day(node.day)} · {S.phase(node.phase)}{node.dedicated && ` · ${S.dedicated}`}</Typography>
      </Stack>
      {node.restriction && (
        <Typography variant="body2" color="error" sx={{ mt: 1 }}>
          {t.restriction(S.signals[node.restriction.signal].label, formatServerDateTime(node.restriction.detectedAt))}
        </Typography>
      )}

      <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, my: 2 }}>
        {metric(t.sent, node.sent, sentColor)}
        {metric(t.received, node.received, receivedColor)}
        {metric(t.failed, node.failed)}
      </Box>
      <Box component="dl" sx={{ m: 0, display: 'grid', gap: 0.5 }}>
        {detail(S.health.label, node.healthScore === null ? S.health.none : S.health.value(node.healthScore))}
        {detail(t.worker, node.ownerWorkerId ?? t.noWorker)}
      </Box>

      <Divider sx={{ my: 2 }} />
      <Typography variant="subtitle2" component="h4" sx={{ mb: 1 }}>
        {active.length === 0 ? t.none : t.talked(talkedPartners(model, node), model.totalNumbers - 1)}
      </Typography>
      {active.length > 0 && <PartnerBars partners={active.slice(0, TOP_PARTNERS)} />}
      {active.length > 0 && <MissingPartners missing={missing} limit={MISSING_SHOWN} />}
      <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
        <Button size="small" variant="contained" component={Link} to={warmerNumberPath(node.id)}>{t.open}</Button>
        <Button size="small" component={Link} to={warmerExchangesPath(node.id)}>{t.exchanges}</Button>
      </Stack>
    </Card>
  );
}
