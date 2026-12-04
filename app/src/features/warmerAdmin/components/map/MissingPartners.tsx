import { Box, Typography } from '@mui/material';
import type { PartnerExchange } from '../../map/mapModel';
import { warmerMapStrings as M } from '../../strings/map';
import { NodeTitle, StateMark } from './MapLabels';

/** Com quem falta conversar, com o estado de cada um: quase sempre é ele que explica a falta. */
export function MissingPartners({ missing, limit }: { missing: PartnerExchange[]; limit: number }) {
  if (missing.length === 0) return null;
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" component="h4" sx={{ mb: 0.5 }}>{M.card.missing}</Typography>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 0.5 }}>
        {missing.slice(0, limit).map(({ node }) => (
          <Box component="li" key={node.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <StateMark state={node.state} labelled />
            <NodeTitle node={node} />
          </Box>
        ))}
      </Box>
      {missing.length > limit && (
        <Typography variant="caption" component="p" color="text.secondary" sx={{ mt: 0.5 }}>{M.card.more(missing.length - limit)}</Typography>
      )}
    </Box>
  );
}
