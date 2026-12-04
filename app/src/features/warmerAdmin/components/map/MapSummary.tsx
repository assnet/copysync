import { Link } from 'react-router-dom';
import { Box, LinearProgress, Typography } from '@mui/material';
import type { MapModel } from '../../map/mapModel';
import { summarizeMap } from '../../map/mapModel';
import { WARMER_ADMIN_PATH } from '../../paths';
import { warmerMapStrings as M } from '../../strings/map';
import type { WarmerExchangeMap } from '../../types';

const t = M.summary;

/** A resposta em uma frase, antes de qualquer desenho: quantos são, quantos já conversaram, quantos faltam. */
export function MapSummary({ map, model }: { map: WarmerExchangeMap; model: MapModel }) {
  const s = summarizeMap(map, model);
  return (
    <Box>
      <Typography variant="h6" component="h2" sx={{ lineHeight: 1.4, textWrap: 'balance' }}>
        {s.possible === 0 ? t.noPairs : (
          <>
            {t.lead(s.numbers)}, {t.talked(s.talked, s.possible, s.percent)}. {s.missing > 0 ? t.missing(s.missing) : t.allDone}
          </>
        )}
      </Typography>
      {s.possible > 0 && (
        <LinearProgress
          variant="determinate"
          value={Math.min(100, s.percent)}
          aria-label={t.barAria}
          color={s.missing === 0 ? 'success' : 'primary'}
          sx={{ my: 1, height: 8, borderRadius: 4, maxWidth: 560 }}
        />
      )}
      <Typography variant="body2" color="text.secondary">
        {map.totals.sent > 0 ? t.totals(map.window, map.totals.sent, map.totals.delivered) : (
          <>{t.quiet(map.window)} <Link to={`${WARMER_ADMIN_PATH}/overview`} style={{ color: 'inherit' }}>{t.checkEngine}</Link></>
        )}
      </Typography>
    </Box>
  );
}
