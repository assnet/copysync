import { memo, useState, type MouseEvent } from 'react';
import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { ArrowRight } from 'lucide-react';
import { AppIcon } from '@/components';
import { chartColors } from '@/features/opsMetrics/chartColors';
import type { MapModel } from '../../map/mapModel';
import { MATRIX_ALPHA, matrixLevel } from '../../map/matrixScale';
import { formatCompact, formatInteger } from '../../numberFormat';
import { warmerAdminStrings as S } from '../../strings';
import { warmerMapStrings as M } from '../../strings/map';
import type { WarmerMapNode } from '../../types';
import type { ActivePair } from './ExchangeWheel';
import { NodeTitle, SessionName, StateMark } from './MapLabels';

interface Props {
  model: MapModel;
  selectedId: string | null;
  activePair: ActivePair | null;
  onSelect: (id: string | null) => void;
}

const t = M.matrix;

/** Corpo memoizado: passar o cursor muda só a marcação de linha e coluna, não as células. */
const MatrixBody = memo(function MatrixBody({ model, onSelect }: Pick<Props, 'model' | 'onSelect'>) {
  const { nodes, maxSent, volume } = model;
  return (
    <tbody>
      {nodes.map((from, row) => {
        const sentToAll = nodes.reduce((sum, to) => sum + volume(from.id, to.id).sent, 0);
        return (
          <tr key={from.id} data-row={row}>
            <th scope="row">
              <NodeHeading node={from} onSelect={onSelect} />
            </th>
            {nodes.map((to, col) => {
              if (to.id === from.id) return <td key={to.id} data-col={col} className="self"><span className="sr">{t.self}</span></td>;
              const { sent } = volume(from.id, to.id);
              return (
                <td key={to.id} data-col={col} data-level={matrixLevel(sent, maxSent)} data-from={from.id} data-to={to.id}>
                  <span>{formatCompact(sent)}</span>
                </td>
              );
            })}
            <td className="total">{formatInteger(sentToAll)}</td>
          </tr>
        );
      })}
    </tbody>
  );
});

function NodeHeading({ node, onSelect }: { node: WarmerMapNode; onSelect: Props['onSelect'] }) {
  return (
    <button type="button" onClick={() => onSelect(node.id)}>
      <StateMark state={node.state} labelled />
      <span className="names">
        <span className="session"><SessionName name={node.sessionName} /></span>
        {' '}
        <span className="account"><SessionName name={node.tenantName} /></span>
      </span>
    </button>
  );
}

/** Quem envia (linha) para quem (coluna), com o valor escrito em cada célula. Vazio = ainda não enviou. */
export function ExchangeMatrix({ model, selectedId, activePair, onSelect }: Props) {
  const theme = useTheme();
  const { mode } = theme.palette;
  const [hover, setHover] = useState<{ from: string; to: string } | null>(null);
  const { nodes } = model;
  const ink = chartColors(mode).ordered[0];
  const paper = theme.palette.background.paper;
  const size = nodes.length <= 12 ? 48 : nodes.length <= 30 ? 38 : 32;

  const accounts = nodes.reduce<{ id: string; name: string; size: number }[]>((list, n) => {
    const last = list[list.length - 1];
    if (last?.id === n.tenantId) last.size += 1;
    else list.push({ id: n.tenantId, name: n.tenantName, size: 1 });
    return list;
  }, []);

  const shown = hover ?? (activePair ? { from: activePair.a, to: activePair.b } : null);
  const from = shown && model.byId.get(shown.from);
  const to = shown && model.byId.get(shown.to);
  const sent = shown ? model.volume(shown.from, shown.to).sent : 0;
  const back = shown ? model.volume(shown.to, shown.from).sent : 0;
  const row = nodes.findIndex((n) => n.id === (shown?.from ?? selectedId));
  const col = nodes.findIndex((n) => n.id === (shown?.to ?? selectedId));
  const tint = `linear-gradient(${alpha(theme.palette.text.primary, 0.07)}, ${alpha(theme.palette.text.primary, 0.07)})`;

  const onOver = (event: MouseEvent) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('td[data-from]');
    const next = cell ? { from: cell.dataset.from ?? '', to: cell.dataset.to ?? '' } : null;
    setHover((prev) => (prev?.from === next?.from && prev?.to === next?.to ? prev : next));
  };

  return (
    <Box>
      <Box sx={{ minHeight: 32, mb: 1, display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 1 }}>
        {from && to ? (
          <>
            <Box component="span" sx={{ minWidth: 0 }}><NodeTitle node={from} /></Box>
            <AppIcon icon={ArrowRight} size="sm" />
            <Box component="span" sx={{ minWidth: 0 }}><NodeTitle node={to} /></Box>
            <Typography component="span" variant="body2" color="text.secondary">
              {sent === 0 && back === 0 ? t.missing : t.readout(sent, back)}
            </Typography>
          </>
        ) : <Typography component="span" variant="body2" color="text.secondary">{t.idle}</Typography>}
      </Box>
      <Box
        tabIndex={0}
        role="region"
        aria-label={t.caption}
        onMouseOver={onOver}
        onMouseLeave={() => setHover(null)}
        sx={{
          position: 'relative',
          width: 'fit-content',
          maxWidth: '100%',
          overflow: 'auto',
          maxHeight: { xs: '70vh', md: 'min(76vh, 820px)' },
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
          '& table': { borderCollapse: 'separate', borderSpacing: 0, fontSize: size >= 38 ? 13 : 12, fontVariantNumeric: 'tabular-nums' },
          '& .sr': { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' },
          '& thead th': { position: 'sticky', top: 0, zIndex: 2, bgcolor: 'background.paper', verticalAlign: 'bottom', p: 0, fontWeight: 600 },
          '& tr.accounts th': { height: 28 },
          '& tr.sessions th': { top: 28 },
          '& tr.accounts th[colspan]': { borderLeft: 1, borderColor: 'divider' },
          '& tr.accounts div': {
            mx: 'auto', px: 0.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11.5, color: 'text.secondary',
          },
          '& tbody th, & tfoot th': { position: 'sticky', left: 0, zIndex: 1, bgcolor: 'background.paper', textAlign: 'left', p: 0, fontWeight: 600 },
          '& th.corner': { left: 0, zIndex: 3, textAlign: 'left', px: 1.5, py: 1, color: 'text.secondary', fontWeight: 500, fontSize: 12 },
          '& td': {
            position: 'relative', width: size, minWidth: size, height: size, p: 0, textAlign: 'center', color: 'text.primary',
            border: `1px solid ${paper}`, borderRadius: '5px',
          },
          '& td[data-level="0"]': { color: 'text.secondary', bgcolor: alpha(theme.palette.text.primary, 0.035) },
          ...Object.fromEntries([1, 2, 3, 4, 5].map((level) => [
            `& td[data-level="${level}"]`, { bgcolor: alpha(ink, MATRIX_ALPHA[mode][level]), fontWeight: 600 },
          ])),
          '& td.self': {
            background: `repeating-linear-gradient(135deg, transparent 0 5px, ${alpha(theme.palette.text.primary, 0.13)} 5px 6px)`,
          },
          '& .total': { px: 1.25, minWidth: 64, textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' },
          '& tfoot td, & tfoot th': { position: 'sticky', bottom: 0, zIndex: 1, bgcolor: 'background.paper', border: 0, borderTop: 1, borderColor: 'divider', borderRadius: 0, fontWeight: 600 },
          '& tfoot th': { zIndex: 2, px: 1.5, py: 1, whiteSpace: 'nowrap' },
          '& button': {
            all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 1,
            width: '100%', minHeight: size, px: 1.25,
            '&:hover': { bgcolor: 'action.hover' },
            '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
          },
          '& .names': { minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: size >= 38 ? 1.25 : 1.15 },
          '& .session, & .account': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: { xs: 96, sm: 168 } },
          '& .account': { fontSize: 11.5, fontWeight: 400, color: 'text.secondary' },
          '& thead .column': {
            writingMode: 'vertical-rl', transform: 'rotate(180deg)', mx: 'auto', py: 1, maxHeight: 128, overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          },
          // Cruz de leitura: linha de quem envia e coluna de quem recebe.
          ...(row >= 0 && {
            [`& tr[data-row="${row}"] > *`]: { backgroundImage: tint },
          }),
          ...(col >= 0 && {
            [`& [data-col="${col}"]`]: { backgroundImage: tint },
          }),
          ...(row >= 0 && col >= 0 && row !== col && {
            [`& tr[data-row="${row}"] > td[data-col="${col}"]`]: {
              backgroundImage: 'none', outline: `2px solid ${theme.palette.text.primary}`, outlineOffset: -2,
            },
          }),
        }}
      >
        <table>
          <caption className="sr">{t.caption}</caption>
          <thead>
            <tr className="accounts">
              <th scope="col" rowSpan={2} className="corner">{t.corner} ↓<br />{t.cornerTo} →</th>
              {accounts.map((a) => (
                <th key={a.id} scope="colgroup" colSpan={a.size}><div style={{ width: a.size * size - 8 }}><SessionName name={a.name} /></div></th>
              ))}
              <th scope="col" rowSpan={2} className="total"><Box sx={{ pb: 1 }}>{t.total}</Box></th>
            </tr>
            <tr className="sessions">
              {nodes.map((n, i) => (
                <th key={n.id} scope="col" data-col={i}>
                  <div className="column"><SessionName name={n.sessionName} /></div>
                  <span className="sr">{S.states[n.state].label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <MatrixBody model={model} onSelect={onSelect} />
          <tfoot>
            <tr>
              <th scope="row">{t.totalReceived}</th>
              {nodes.map((n, i) => (
                <td key={n.id} data-col={i}>{formatCompact(nodes.reduce((sum, other) => sum + model.volume(other.id, n.id).sent, 0))}</td>
              ))}
              <td className="total">{formatInteger(model.links.reduce((sum, l) => sum + l.aToB.sent + l.bToA.sent, 0))}</td>
            </tr>
          </tfoot>
        </table>
      </Box>
    </Box>
  );
}
