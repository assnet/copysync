import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Button, ButtonBase, Card, Collapse, LinearProgress, Stack, Typography } from '@mui/material';
import { ChevronDown } from 'lucide-react';
import { AppIcon } from '@/components';
import { partnersOf, talkedPartners, type MapModel } from '../../map/mapModel';
import { warmerNumberPath } from '../../paths';
import { warmerAdminStrings as S } from '../../strings';
import { warmerMapStrings as M } from '../../strings/map';
import { SessionName, StateMark } from './MapLabels';
import { MissingPartners } from './MissingPartners';
import { PartnerBars, VolumeKey } from './PartnerBars';

/** Prefixo do id do cartão: quem abre um número de fora da lista rola até ele. */
export const LIST_ITEM_PREFIX = 'warmer-map-';

interface Props {
  model: MapModel;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

/** No celular, no lugar da roda: um cartão por número que abre com os parceiros dele. */
export function ExchangeList({ model, selectedId, onSelect }: Props) {
  const others = model.totalNumbers - 1;
  // Quem chega com um número destacado vê o cartão dele aberto no topo.
  const [firstId] = useState(selectedId);
  const nodes = [...model.nodes].sort((a, b) => Number(b.id === firstId) - Number(a.id === firstId));
  return (
    <Box component="ul" aria-label={M.list.aria} sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
      {nodes.map((node) => {
        const open = node.id === selectedId;
        const talked = talkedPartners(model, node);
        const partners = open ? partnersOf(model, node.id) : [];
        const active = partners.filter((p) => p.sent > 0 || p.received > 0);
        const missing = model.complete ? partners.filter((p) => !p.talked) : [];
        return (
          <Card key={node.id} id={`${LIST_ITEM_PREFIX}${node.id}`} component="li" sx={{ scrollMarginTop: 80, borderColor: open ? 'primary.main' : undefined }}>
            <ButtonBase
              aria-expanded={open}
              onClick={() => onSelect(open ? null : node.id)}
              sx={{ display: 'block', width: '100%', textAlign: 'left', p: 1.5 }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <StateMark state={node.state} size="md" />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="subtitle2" component="p" noWrap><SessionName name={node.sessionName} /></Typography>
                  <Typography variant="caption" component="p" color="text.secondary" noWrap>
                    {S.states[node.state].label} · <SessionName name={node.tenantName} />
                  </Typography>
                </Box>
                <AppIcon icon={ChevronDown} size="md" style={{ transform: open ? 'rotate(180deg)' : undefined }} />
              </Stack>
              {others > 0 && (
                <Box sx={{ mt: 1 }}>
                  <Typography variant="caption" component="p">{M.card.talked(talked, others)}</Typography>
                  <LinearProgress
                    variant="determinate"
                    value={Math.min(100, (talked / others) * 100)}
                    aria-hidden
                    sx={{ mt: 0.5, height: 5, borderRadius: 3 }}
                  />
                </Box>
              )}
            </ButtonBase>
            <Collapse in={open} timeout={0} unmountOnExit>
              <Box sx={{ px: 1.5, pb: 1.5 }}>
                {active.length === 0 ? <Typography variant="body2" color="text.secondary">{M.card.none}</Typography> : <><VolumeKey /><PartnerBars partners={active} /></>}
                {active.length > 0 && <MissingPartners missing={missing} limit={missing.length} />}
                <Button component={Link} to={warmerNumberPath(node.id)} sx={{ mt: 1, minHeight: 44 }}>{M.card.open}</Button>
              </Box>
            </Collapse>
          </Card>
        );
      })}
    </Box>
  );
}
