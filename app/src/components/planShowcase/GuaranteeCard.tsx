import { Box, Paper, Typography, alpha, useTheme } from '@mui/material';
import { GuaranteeSeal } from './GuaranteeSeal';
import { planShowcaseStrings as t } from './strings';

interface Props {
  /** Id do título (único na página), para `aria-labelledby`. */
  id: string;
}

/** Cartão da garantia: o selo e a mesma promessa de todas as vitrines, visível também no celular. */
export function GuaranteeCard({ id }: Props) {
  const theme = useTheme();
  const gold = theme.palette.mode === 'dark' ? '#E4B44C' : '#B27E28';
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-labelledby={id}
      sx={{
        height: '100%', p: 2.5, borderRadius: '18px', display: 'flex', alignItems: 'center', gap: 2.5,
        borderColor: alpha(gold, 0.45),
        backgroundImage: `radial-gradient(90% 120% at 0% 50%, ${alpha(gold, theme.palette.mode === 'dark' ? 0.14 : 0.1)} 0%, transparent 60%)`,
      }}
    >
      <Box aria-hidden sx={{ flexShrink: 0, display: 'flex' }}><GuaranteeSeal size={92} /></Box>
      <Box>
        <Typography id={id} variant="h6" component="h2">{t.guarantee.title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{t.guarantee.body}</Typography>
      </Box>
    </Paper>
  );
}
