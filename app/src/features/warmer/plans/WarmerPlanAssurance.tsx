import { Box, Paper, Typography, alpha, useTheme } from '@mui/material';
import { BadgeCheck, Eye, Headphones, Info, Lock, RotateCcw } from 'lucide-react';
import { AppIcon } from '@/components';
import { GuaranteeSeal, TrustStrip, planShowcaseStrings as shared } from '@/components/planShowcase';
import { warmerPlansStrings as t } from './strings';

const TRUST = [
  { icon: Lock, label: shared.trust.securePayment },
  { icon: RotateCcw, label: shared.trust.cancelAnytime },
  { icon: Headphones, label: shared.trust.humanSupport },
  { icon: BadgeCheck, label: shared.trust.guarantee },
];

/** Cartão da garantia: o selo e a mesma promessa das outras vitrines, visível também no celular. */
export function WarmerGuaranteeCard() {
  const theme = useTheme();
  const gold = theme.palette.mode === 'dark' ? '#E4B44C' : '#B27E28';
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-labelledby="warmer-guarantee"
      sx={{
        height: '100%', p: 2.5, borderRadius: '18px', display: 'flex', alignItems: 'center', gap: 2.5,
        borderColor: alpha(gold, 0.45),
        backgroundImage: `radial-gradient(90% 120% at 0% 50%, ${alpha(gold, theme.palette.mode === 'dark' ? 0.14 : 0.1)} 0%, transparent 60%)`,
      }}
    >
      <Box aria-hidden sx={{ flexShrink: 0, display: 'flex' }}><GuaranteeSeal size={92} /></Box>
      <Box>
        <Typography id="warmer-guarantee" variant="h6" component="h2">{shared.guarantee.title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{shared.guarantee.body}</Typography>
      </Box>
    </Paper>
  );
}

/** O que o aquecimento não faz e quem vê o número: ao lado do preço, antes da decisão. */
export function WarmerHonestNotice() {
  const theme = useTheme();
  const rows = [
    { icon: Info, text: t.notice.body },
    { icon: Eye, text: t.notice.visibility },
  ];
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-labelledby="warmer-notice"
      sx={{ height: '100%', p: 2.5, borderRadius: '18px', bgcolor: alpha(theme.palette.info.main, theme.palette.mode === 'dark' ? 0.08 : 0.04), borderColor: alpha(theme.palette.info.main, 0.4) }}
    >
      <Typography id="warmer-notice" variant="h6" component="h2">{t.notice.title}</Typography>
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

export function WarmerTrustStrip() {
  return <TrustStrip items={TRUST} />;
}
