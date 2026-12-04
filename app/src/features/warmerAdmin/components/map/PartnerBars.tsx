import { Box, Typography, useTheme } from '@mui/material';
import { chartColors } from '@/features/opsMetrics/chartColors';
import type { PartnerExchange } from '../../map/mapModel';
import { formatInteger } from '../../numberFormat';
import { warmerMapStrings as M } from '../../strings/map';
import { NodeTitle, StateMark } from './MapLabels';

/** Chave das duas barras, onde não há as contagens coloridas do cartão por perto. */
export function VolumeKey() {
  const [sentColor, receivedColor] = chartColors(useTheme().palette.mode).ordered;
  return (
    <Box sx={{ display: 'flex', gap: 2, mb: 1 }}>
      {([[M.card.sent, sentColor], [M.card.received, receivedColor]] as const).map(([label, color]) => (
        <Typography key={label} variant="caption" component="span" color="text.secondary" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
          <Box component="span" aria-hidden sx={{ width: 10, height: 4, borderRadius: 1, bgcolor: color }} />
          {label}
        </Typography>
      ))}
    </Box>
  );
}

/** Enviou (azul) e recebeu (laranja) por parceiro, na mesma escala para comparar as linhas entre si. */
export function PartnerBars({ partners }: { partners: PartnerExchange[] }) {
  const [sentColor, receivedColor] = chartColors(useTheme().palette.mode).ordered;
  const max = Math.max(1, ...partners.flatMap((p) => [p.sent, p.received]));
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.25 }}>
      {partners.map(({ node, sent, received }) => (
        <li key={node.id}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
            <StateMark state={node.state} labelled />
            <NodeTitle node={node} />
          </Box>
          <Box role="img" aria-label={M.card.partnerAria(sent, received)} sx={{ display: 'grid', gap: '2px' }}>
            {([[sent, sentColor], [received, receivedColor]] as const).map(([value, color]) => (
              <Box key={color} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box sx={{ flex: 1, height: 6 }}>
                  <Box sx={{ width: `${(value / max) * 100}%`, minWidth: value > 0 ? 3 : 0, height: 6, borderRadius: '0 4px 4px 0', bgcolor: color }} />
                </Box>
                <Typography component="span" sx={{ fontSize: 12, lineHeight: 1.2, minWidth: 32, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                  {formatInteger(value)}
                </Typography>
              </Box>
            ))}
          </Box>
        </li>
      ))}
    </Box>
  );
}
