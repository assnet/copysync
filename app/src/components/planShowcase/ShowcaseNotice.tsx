import { Box, Paper, Typography, alpha, useTheme } from '@mui/material';
import type { LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components/AppIcon';

interface Props {
  /** Id do título (único na página), para `aria-labelledby`. */
  id: string;
  title: string;
  rows: ReadonlyArray<{ icon: LucideIcon; text: string }>;
}

/** "Antes de assinar": o que o produto não faz, ao lado do preço e sempre aberto. */
export function ShowcaseNotice({ id, title, rows }: Props) {
  const theme = useTheme();
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-labelledby={id}
      sx={{ height: '100%', p: 2.5, borderRadius: '18px', bgcolor: alpha(theme.palette.info.main, theme.palette.mode === 'dark' ? 0.08 : 0.04), borderColor: alpha(theme.palette.info.main, 0.4) }}
    >
      <Typography id={id} variant="h6" component="h2">{title}</Typography>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, mt: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {rows.map(({ icon, text }) => (
          <Box component="li" key={text} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
            <Box sx={{ color: theme.palette.mode === 'dark' ? 'info.light' : 'info.dark', display: 'flex', pt: '3px' }}><AppIcon icon={icon} size="sm" /></Box>
            <Typography variant="body2" sx={{ flex: 1 }}>{text}</Typography>
          </Box>
        ))}
      </Box>
    </Paper>
  );
}
