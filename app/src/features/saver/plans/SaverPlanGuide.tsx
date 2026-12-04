import { alpha, useTheme } from '@mui/material';
import { BadgeCheck, Cloud, EyeOff, FileDown, FileSpreadsheet, Headphones, Lock, RotateCcw, Scale, SlidersHorizontal, Timer, UserCheck, UserCog } from 'lucide-react';
import { GuaranteeCard, ShowcaseFaq, ShowcaseHighlights, ShowcaseNotice, ShowcaseSteps, TrustStrip, planShowcaseStrings as shared } from '@/components/planShowcase';
import { keepAt, keepStops, keepText, onKeep } from './saverPlansStyle';
import { saverPlansStrings as t } from './strings';

const NOTICE = [
  { icon: EyeOff, text: t.hiddenNumber.body },
  { icon: FileDown, text: t.notice.delivery },
  { icon: Scale, text: t.notice.responsibility },
];

const HIGHLIGHTS = [
  { icon: Cloud, ...t.highlights.items.cloud },
  { icon: Timer, ...t.highlights.items.pace },
  { icon: UserCheck, ...t.highlights.items.distinct },
  { icon: FileSpreadsheet, ...t.highlights.items.formats },
  { icon: SlidersHorizontal, ...t.highlights.items.options },
  { icon: UserCog, ...t.highlights.items.access },
];

const TRUST = [
  { icon: Lock, label: shared.trust.securePayment },
  { icon: RotateCcw, label: shared.trust.cancelAnytime },
  { icon: Headphones, label: shared.trust.humanSupport },
  { icon: BadgeCheck, label: shared.trust.guarantee },
];

export function SaverGuaranteeCard() {
  return <GuaranteeCard id="saver-guarantee" />;
}

/** O que a lista traz e o que não traz, e de quem é a responsabilidade pelo uso: ao lado do preço. */
export function SaverHonestNotice() {
  return <ShowcaseNotice id="saver-notice" title={shared.notice.title} rows={NOTICE} />;
}

export function SaverHighlights() {
  const theme = useTheme();
  return (
    <ShowcaseHighlights
      id="saver-highlights"
      title={t.highlights.title}
      items={HIGHLIGHTS}
      iconColor={keepText(theme)}
      iconBackground={alpha(keepAt(theme, 1), theme.palette.mode === 'dark' ? 0.16 : 0.1)}
    />
  );
}

export function SaverHowItWorks() {
  const theme = useTheme();
  return <ShowcaseSteps id="saver-steps" title={t.steps.title} items={t.steps.items} colors={keepStops(theme)} onColor={onKeep(theme)} />;
}

interface FaqProps {
  /** Pergunta aberta (id) ou `null`; o estado é da página, para sobreviver a reload. */
  openId: string | null;
  onOpenChange: (id: string | null) => void;
}

export function SaverFaq({ openId, onOpenChange }: FaqProps) {
  const theme = useTheme();
  return <ShowcaseFaq id="saver-faq" title={shared.faq.title} items={t.faq.items} openId={openId} onOpenChange={onOpenChange} accent={keepText(theme)} />;
}

export function SaverTrustStrip() {
  return <TrustStrip items={TRUST} />;
}
