import { BadgeCheck, Eye, Headphones, Info, Lock, RotateCcw } from 'lucide-react';
import { GuaranteeCard, ShowcaseNotice, TrustStrip, planShowcaseStrings as shared } from '@/components/planShowcase';
import { warmerPlansStrings as t } from './strings';

const TRUST = [
  { icon: Lock, label: shared.trust.securePayment },
  { icon: RotateCcw, label: shared.trust.cancelAnytime },
  { icon: Headphones, label: shared.trust.humanSupport },
  { icon: BadgeCheck, label: shared.trust.guarantee },
];

const NOTICE = [
  { icon: Info, text: t.notice.body },
  { icon: Eye, text: t.notice.visibility },
];

/** Cartão da garantia: o selo e a mesma promessa das outras vitrines, visível também no celular. */
export function WarmerGuaranteeCard() {
  return <GuaranteeCard id="warmer-guarantee" />;
}

/** O que o aquecimento não faz e quem vê o número: ao lado do preço, antes da decisão. */
export function WarmerHonestNotice() {
  return <ShowcaseNotice id="warmer-notice" title={t.notice.title} rows={NOTICE} />;
}

export function WarmerTrustStrip() {
  return <TrustStrip items={TRUST} />;
}
