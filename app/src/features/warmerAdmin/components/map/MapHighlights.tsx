import type { PointerEvent } from 'react';
import { Box, ButtonBase, Card, Typography } from '@mui/material';
import { missingPairs, unbalancedPairs, type MapModel, type MapPair } from '../../map/mapModel';
import { warmerAdminStrings as S } from '../../strings';
import { warmerMapStrings as M } from '../../strings/map';
import type { ActivePair } from './ExchangeWheel';
import { NodeTitle, SessionName, StateMark } from './MapLabels';

const t = M.highlights;
const MISSING_SHOWN = 4;
const UNBALANCED_SHOWN = 2;

interface Props {
  model: MapModel;
  activePair: ActivePair | null;
  onPair: (pair: ActivePair | null) => void;
  /** Sem desenho para acender (lista do celular): só o toque age, e abre o número. */
  onOpen?: (id: string) => void;
  hint: string;
}

/** Por que o par ainda não conversou, do motivo mais concreto para o mais geral. */
function missingReason(p: MapPair): string {
  if (p.aSent > 0 || p.bSent > 0) return t.oneSided((p.aSent > 0 ? p.a : p.b).sessionName);
  const stopped = [p.a, p.b].find((n) => n.state !== 'WARMING');
  return stopped ? t.waitingFor(stopped.sessionName, S.states[stopped.state].label) : t.ready;
}

/** Lista curta do que merece ação: pares que faltam e conversa de um lado só. */
export function MapHighlights({ model, activePair, onPair, onOpen, hint }: Props) {
  const missing = missingPairs(model);
  const unbalanced = unbalancedPairs(model).slice(0, UNBALANCED_SHOWN);

  /** `blurDetail`: o detalhe cita o nome de uma sessão e borra junto com ele. */
  const row = (p: MapPair, detail: string, blurDetail: boolean) => {
    const pair = { a: p.a.id, b: p.b.id };
    const active = activePair?.a === p.a.id && activePair.b === p.b.id;
    return (
      <li key={`${p.a.id}|${p.b.id}`}>
        <ButtonBase
          aria-label={t.pairAria(p.a.sessionName, p.b.sessionName)}
          {...(onOpen ? { onClick: () => onOpen(p.a.id) } : {
            'aria-pressed': active,
            onPointerEnter: (e: PointerEvent) => { if (e.pointerType !== 'touch') onPair(pair); },
            onPointerLeave: (e: PointerEvent) => { if (e.pointerType !== 'touch') onPair(null); },
            onFocus: () => onPair(pair),
            onBlur: () => onPair(null),
            // Safari não foca botão no clique.
            onClick: () => onPair(pair),
          })}
          sx={{
            display: 'block', width: '100%', textAlign: 'left', px: 1, py: 0.75, borderRadius: 2, minHeight: 44,
            bgcolor: active ? 'action.selected' : undefined, '&:hover': { bgcolor: 'action.hover' },
            '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main' },
          }}
        >
          {[p.a, p.b].map((n) => (
            <Box key={n.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
              <StateMark state={n.state} />
              <NodeTitle node={n} />
            </Box>
          ))}
          <Typography variant="caption" component="p" color="text.secondary" noWrap sx={{ pl: 2.75 }}>
            {blurDetail ? <SessionName name={detail} /> : detail}
          </Typography>
        </ButtonBase>
      </li>
    );
  };

  const list = { listStyle: 'none', m: 0, mx: -1, p: 0 } as const;
  return (
    <Card component="section" aria-label={t.title} sx={{ p: 2 }}>
      <Typography variant="subtitle1" component="h3">{t.title}</Typography>
      <Typography variant="body2" color="text.secondary">{hint}</Typography>
      {missing.length > 0 && (
        <>
          <Typography variant="subtitle2" component="h4" sx={{ mt: 2, mb: 0.5 }}>{t.missing(missing.length)}</Typography>
          <Box component="ul" sx={list}>{missing.slice(0, MISSING_SHOWN).map((p) => row(p, missingReason(p), missingReason(p) !== t.ready))}</Box>
          {missing.length > MISSING_SHOWN && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{t.missingMore(missing.length - MISSING_SHOWN)}</Typography>
          )}
        </>
      )}
      {unbalanced.length > 0 && (
        <>
          <Typography variant="subtitle2" component="h4" sx={{ mt: 2, mb: 0.5 }}>{t.unbalanced}</Typography>
          <Box component="ul" sx={list}>{unbalanced.map((p) => row(p, t.unbalancedText(p.a.sessionName, p.aSent, p.bSent), true))}</Box>
        </>
      )}
      {!model.complete && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>{t.partial}</Typography>}
      {model.complete && missing.length === 0 && unbalanced.length === 0 && model.nodes.length > 1 && (
        <Typography variant="body2" sx={{ mt: 2 }}>{t.allGood}</Typography>
      )}
    </Card>
  );
}
