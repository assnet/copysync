import { alpha, useTheme } from '@mui/material';
import { CirclePause, Layers, Mail, MessageCircleMore, Power, TrendingUp } from 'lucide-react';
import { ShowcaseFaq, ShowcaseHighlights, ShowcaseSteps } from '@/components/planShowcase';
import { heatAt, heatText, onHeat } from '../warmerStyle';
import { warmerPlansStrings as t } from './strings';

const HIGHLIGHTS = [
  { icon: MessageCircleMore, ...t.highlights.items.rhythm },
  { icon: TrendingUp, ...t.highlights.items.ramp },
  { icon: CirclePause, ...t.highlights.items.autoPause },
  { icon: Mail, ...t.highlights.items.email },
  { icon: Layers, ...t.highlights.items.dedicated },
  { icon: Power, ...t.highlights.items.control },
];

/** Diferenciais do aquecimento, cada um com o seu ícone. */
export function WarmerHighlights() {
  const theme = useTheme();
  return (
    <ShowcaseHighlights
      id="warmer-highlights"
      title={t.highlights.title}
      items={HIGHLIGHTS}
      iconColor={heatText(theme)}
      iconBackground={alpha(heatAt(theme, 0.5), theme.palette.mode === 'dark' ? 0.16 : 0.1)}
    />
  );
}

/** Calor de cada passo: do morno ao quente, sempre com contraste para o número dentro do círculo. */
const STEP_HEAT = [0.5, 0.75, 1] as const;

/** Três passos em sequência, ligados pela trilha de calor. */
export function WarmerHowItWorks() {
  const theme = useTheme();
  return (
    <ShowcaseSteps
      id="warmer-steps"
      title={t.steps.title}
      items={t.steps.items}
      colors={STEP_HEAT.map((at) => heatAt(theme, at))}
      onColor={onHeat(theme)}
      stepLabel={t.steps.stepLabel}
    />
  );
}

interface FaqProps {
  /** Pergunta aberta (id) ou `null`; o estado é da página, para sobreviver a reload. */
  openId: string | null;
  onOpenChange: (id: string | null) => void;
}

export function WarmerFaq({ openId, onOpenChange }: FaqProps) {
  const theme = useTheme();
  return <ShowcaseFaq id="warmer-faq" title={t.faq.title} items={t.faq.items} openId={openId} onOpenChange={onOpenChange} accent={heatText(theme)} />;
}
