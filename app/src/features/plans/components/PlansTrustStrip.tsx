import { BadgeCheck, Headphones, Lock, RotateCcw, TrendingUp } from 'lucide-react';
import { TrustStrip } from '@/components/planShowcase';
import { plansStrings as t } from '../strings';

const ITEMS = [
  { icon: Lock, label: t.trust.securePayment },
  { icon: RotateCcw, label: t.trust.cancelAnytime },
  { icon: TrendingUp, label: t.trust.upgradeAnytime },
  { icon: Headphones, label: t.trust.humanSupport },
  { icon: BadgeCheck, label: t.trust.guarantee },
];

/** Faixa de confiança abaixo dos cards. */
export function PlansTrustStrip() {
  return <TrustStrip items={ITEMS} />;
}
