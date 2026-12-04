import { Accordion, AccordionDetails, AccordionSummary, Box, Typography, alpha, useTheme } from '@mui/material';
import { ChevronDown, CirclePause, Layers, Mail, MessageCircleMore, Power, TrendingUp, type LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components';
import { heatAt, heatGradient, heatText, onHeat } from '../warmerStyle';
import { warmerPlansStrings as t } from './strings';

const HIGHLIGHTS: ReadonlyArray<{ icon: LucideIcon; text: { title: string; body: string } }> = [
  { icon: MessageCircleMore, text: t.highlights.items.rhythm },
  { icon: TrendingUp, text: t.highlights.items.ramp },
  { icon: CirclePause, text: t.highlights.items.autoPause },
  { icon: Mail, text: t.highlights.items.email },
  { icon: Layers, text: t.highlights.items.dedicated },
  { icon: Power, text: t.highlights.items.control },
];

function SectionTitle({ id, children }: { id: string; children: string }) {
  return <Typography id={id} variant="h6" component="h2" textAlign="center" sx={{ mb: 2.5 }}>{children}</Typography>;
}

/** Diferenciais do aquecimento, cada um com o seu ícone. */
export function WarmerHighlights() {
  const theme = useTheme();
  return (
    <Box component="section" aria-labelledby="warmer-highlights">
      <SectionTitle id="warmer-highlights">{t.highlights.title}</SectionTitle>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' }, columnGap: 4, rowGap: 2.5 }}>
        {HIGHLIGHTS.map(({ icon, text }) => (
          <Box component="li" key={text.title} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
            <Box sx={{ width: 36, height: 36, borderRadius: '10px', flexShrink: 0, display: 'grid', placeItems: 'center', color: heatText(theme), bgcolor: alpha(heatAt(theme, 0.5), theme.palette.mode === 'dark' ? 0.16 : 0.1) }}>
              <AppIcon icon={icon} size="md" />
            </Box>
            <Box>
              <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700 }}>{text.title}</Typography>
              <Typography variant="body2" color="text.secondary">{text.body}</Typography>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** Calor de cada passo: do morno ao quente, sempre com contraste para o número dentro do círculo. */
const STEP_HEAT = [0.5, 0.75, 1] as const;

/** Três passos em sequência, ligados pela trilha de calor. */
export function WarmerHowItWorks() {
  const theme = useTheme();
  return (
    <Box component="section" aria-labelledby="warmer-steps">
      <SectionTitle id="warmer-steps">{t.steps.title}</SectionTitle>
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, columnGap: 0, rowGap: 0 }}>
        {t.steps.items.map((step, i) => {
          const last = i === t.steps.items.length - 1;
          return (
            <Box component="li" key={step.title} sx={{ display: 'flex', flexDirection: { xs: 'row', md: 'column' }, gap: { xs: 1.5, md: 1.25 } }}>
              <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: 'center' }}>
                <Box
                  aria-label={t.steps.stepLabel(i + 1)}
                  role="img"
                  sx={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 14, bgcolor: heatAt(theme, STEP_HEAT[i]!), color: onHeat(theme) }}
                >
                  {i + 1}
                </Box>
                {!last && (
                  <Box
                    aria-hidden
                    sx={{
                      flex: 1, borderRadius: 1, opacity: 0.55,
                      width: { xs: 2, md: 'auto' }, height: { xs: 'auto', md: 2 }, minHeight: { xs: 16, md: 0 },
                      mx: { md: 1 }, my: { xs: 0.5, md: 0 },
                      background: { xs: `linear-gradient(180deg, ${heatAt(theme, STEP_HEAT[i]!)}, ${heatAt(theme, STEP_HEAT[i + 1]!)})`, md: heatGradient(theme, STEP_HEAT[i]!, STEP_HEAT[i + 1]!) },
                    }}
                  />
                )}
              </Box>
              <Box sx={{ pb: { xs: last ? 0 : 2, md: 0 }, pr: { md: 3 } }}>
                <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700, lineHeight: '32px', mt: { md: 0 } }}>{step.title}</Typography>
                <Typography variant="body2" color="text.secondary">{step.body}</Typography>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

interface FaqProps {
  /** Pergunta aberta (id) ou `null`; o estado é da página, para sobreviver a reload. */
  openId: string | null;
  onOpenChange: (id: string | null) => void;
}

export function WarmerFaq({ openId, onOpenChange }: FaqProps) {
  const theme = useTheme();
  return (
    <Box component="section" aria-labelledby="warmer-faq" sx={{ maxWidth: 760, mx: 'auto' }}>
      <SectionTitle id="warmer-faq">{t.faq.title}</SectionTitle>
      {t.faq.items.map((item) => (
        <Accordion
          key={item.id}
          disableGutters
          elevation={0}
          expanded={openId === item.id}
          onChange={(_, expanded) => onOpenChange(expanded ? item.id : null)}
          slotProps={{ heading: { component: 'h3' } }}
          sx={{ bgcolor: 'transparent', borderBottom: 1, borderColor: 'divider', borderRadius: '0 !important', '&::before': { display: 'none' } }}
        >
          <AccordionSummary
            expandIcon={<Box sx={{ display: 'flex', color: heatText(theme) }}><AppIcon icon={ChevronDown} size="md" /></Box>}
            aria-controls={`warmer-faq-${item.id}-content`}
            id={`warmer-faq-${item.id}`}
            sx={{ px: 0.5, minHeight: 52, '& .MuiAccordionSummary-content': { my: 1.5 } }}
          >
            <Typography variant="subtitle2" component="span" sx={{ fontWeight: 700 }}>{item.question}</Typography>
          </AccordionSummary>
          <AccordionDetails sx={{ px: 0.5, pt: 0, pb: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 680 }}>{item.answer}</Typography>
          </AccordionDetails>
        </Accordion>
      ))}
    </Box>
  );
}
