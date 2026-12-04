import { Box, Typography } from '@mui/material';
import type { LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components/AppIcon';

interface Props {
  items: ReadonlyArray<{ icon: LucideIcon; label: string }>;
}

/** Faixa de confiança abaixo dos cartões de plano. */
export function TrustStrip({ items }: Props) {
  return (
    <Box
      component="ul"
      sx={{
        m: 0, p: 0, pt: 2.5, listStyle: 'none', borderTop: '1px solid', borderColor: 'divider',
        display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 3, rowGap: 1,
      }}
    >
      {items.map(({ icon, label }) => (
        <Box component="li" key={label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary' }}>
          <Box sx={{ color: 'success.main', display: 'flex' }}><AppIcon icon={icon} size="sm" /></Box>
          <Typography variant="caption">{label}</Typography>
        </Box>
      ))}
    </Box>
  );
}
