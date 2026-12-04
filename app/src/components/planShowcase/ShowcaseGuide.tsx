import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { AppIcon } from '@/components/AppIcon';
import { planShowcaseStrings as t } from './strings';

function SectionTitle({ id, children }: { id: string; children: string }) {
  return <Typography id={id} variant="h6" component="h2" textAlign="center" sx={{ mb: 2.5 }}>{children}</Typography>;
}

interface HighlightsProps {
  /** Id do título (único na página). */
  id: string;
  title: string;
  items: ReadonlyArray<{ icon: LucideIcon; title: string; body: string }>;
  /** Cor do ícone (4,5:1 sobre o papel) e fundo do bloco dele. */
  iconColor: string;
  iconBackground: string;
}

/** Diferenciais do produto, cada um com o seu ícone. */
export function ShowcaseHighlights({ id, title, items, iconColor, iconBackground }: HighlightsProps) {
  return (
    <Box component="section" aria-labelledby={id}>
      <SectionTitle id={id}>{title}</SectionTitle>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' }, columnGap: 4, rowGap: 2.5 }}>
        {items.map((item) => (
          <Box component="li" key={item.title} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
            <Box sx={{ width: 36, height: 36, borderRadius: '10px', flexShrink: 0, display: 'grid', placeItems: 'center', color: iconColor, bgcolor: iconBackground }}>
              <AppIcon icon={item.icon} size="md" />
            </Box>
            <Box>
              <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700 }}>{item.title}</Typography>
              <Typography variant="body2" color="text.secondary">{item.body}</Typography>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

interface StepsProps {
  /** Id do título (único na página). */
  id: string;
  title: string;
  items: ReadonlyArray<{ title: string; body: string }>;
  /** Cor do círculo de cada passo, na ordem; a trilha entre dois passos vai de uma à outra. */
  colors: readonly string[];
  /** Cor do número sobre `colors` (4,5:1). */
  onColor?: string;
  stepLabel?: (n: number) => string;
}

/** Passos em sequência, ligados por uma trilha: em linha no desktop, em coluna no celular. */
export function ShowcaseSteps({ id, title, items, colors, onColor = '#fff', stepLabel = t.steps.stepLabel }: StepsProps) {
  const colorAt = (i: number) => colors[Math.min(i, colors.length - 1)]!;
  return (
    <Box component="section" aria-labelledby={id}>
      <SectionTitle id={id}>{title}</SectionTitle>
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', md: `repeat(${items.length}, 1fr)` }, columnGap: 0, rowGap: 0 }}>
        {items.map((step, i) => {
          const last = i === items.length - 1;
          return (
            <Box component="li" key={step.title} sx={{ display: 'flex', flexDirection: { xs: 'row', md: 'column' }, gap: { xs: 1.5, md: 1.25 } }}>
              <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: 'center' }}>
                <Box
                  aria-label={stepLabel(i + 1)}
                  role="img"
                  sx={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 14, bgcolor: colorAt(i), color: onColor }}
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
                      background: { xs: `linear-gradient(180deg, ${colorAt(i)}, ${colorAt(i + 1)})`, md: `linear-gradient(90deg, ${colorAt(i)}, ${colorAt(i + 1)})` },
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
  /** Id do título e prefixo dos ids de cada pergunta (único na página). */
  id: string;
  title: string;
  items: ReadonlyArray<{ id: string; question: string; answer: string }>;
  /** Pergunta aberta (id) ou `null`; o estado é da página, para sobreviver a reload. */
  openId: string | null;
  onOpenChange: (id: string | null) => void;
  /** Cor da seta (4,5:1 sobre o papel). */
  accent: string;
}

/** Perguntas frequentes em sanfona, uma aberta por vez. */
export function ShowcaseFaq({ id, title, items, openId, onOpenChange, accent }: FaqProps) {
  return (
    <Box component="section" aria-labelledby={id} sx={{ maxWidth: 760, mx: 'auto' }}>
      <SectionTitle id={id}>{title}</SectionTitle>
      {items.map((item) => (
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
            expandIcon={<Box sx={{ display: 'flex', color: accent }}><AppIcon icon={ChevronDown} size="md" /></Box>}
            aria-controls={`${id}-${item.id}-content`}
            id={`${id}-${item.id}`}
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
