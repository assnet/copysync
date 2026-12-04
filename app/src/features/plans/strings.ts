/**
 * Textos da vitrine de planos, centralizados até o painel ter uma lib de i18n — mesmas regras
 * de `features/settings/strings.ts`: chaves semânticas, frase com variável é função tipada,
 * sem nome de marca (white label).
 */

import { planShowcaseStrings as shared } from '@/components/planShowcase/strings';

const whole = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** R$ 97 (inteiro) ou R$ 64,90 (com centavos): nunca "64,9". */
export function formatPrice(value: number): string {
  return (Number.isInteger(value) ? whole : cents).format(value);
}

/** Partes do limite do rodízio (plural pelo número): `{ links: '1 link', groups: 'até 5 grupos' }`. */
export function linkRotationLimitParts(links: number, groups: number): { links: string; groups: string } {
  return { links: `${links} ${links === 1 ? 'link' : 'links'}`, groups: `até ${groups} ${groups === 1 ? 'grupo' : 'grupos'}` };
}

/** Limite do rodízio numa linha: "1 link · até 5 grupos". */
export function linkRotationLimitLabel(links: number, groups: number): string {
  const p = linkRotationLimitParts(links, groups);
  return `${p.links} · ${p.groups}`;
}

/** Destaque do rodízio no Telegram (PRO e MAX); o limite vai em `detail` ("1 link · até 5 grupos"). */
export const TELEGRAM_LINK_ROTATION_LABEL = 'Gestor de Links no Telegram';

export const plansStrings = {
  menuLabel: 'Planos',
  /** Selo no item de menu de recurso exclusivo dos planos pagos maiores. */
  badgeProfessional: 'PRO',
  badgeBusiness: 'MAX',
  /** Selos de plano ao lado de opção exclusiva (`PlanAvailabilityBadges`). */
  availability: {
    tooltip: (names: readonly string[]) =>
      names.length === 1 ? `Exclusivo do plano ${names[0]}` : `Disponível nos planos ${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`,
  },

  /** Aviso no topo de `/affiliates/plans?feature=<chave>` quando o usuário chega barrado por um recurso. */
  featureNotice: {
    storefront: 'Faça upgrade agora mesmo e acesse a Página de Ofertas, exclusiva dos planos PRO e MAX',
    offerStory: 'Faça upgrade e crie stories de oferta para o Instagram, exclusivo do plano MAX.',
    mercadoLivreTags: 'Faça upgrade e use mais etiquetas do Mercado Livre nos seus links, nos planos PRO e MAX.',
    offerWatermark: 'Faça upgrade e coloque seu logo ou o nome da sua marca em todas as ofertas, exclusivo do plano MAX.',
  },

  page: {
    title: 'Planos',
    subtitle: 'Escolha o plano que acompanha o tamanho da sua operação.',
    /** Nome do carrossel de planos no mobile (leitor de tela). */
    carouselLabel: 'Planos disponíveis',
  },

  hero: {
    eyebrow: 'Planos e limites',
    title: 'Escolha seu plano',
    lead: 'Monitoramento, disparo e links de afiliado em todos os planos.',
    leadDetail: 'O que muda é quantos grupos e canais você opera ao mesmo tempo.',
    marketplaces: 'Marketplaces integrados',
    /** Selo da Shein no banner: igual ao `exclusive` do MAX em `catalog.ts`. */
    sheinPlan: 'MAX',
    sheinTooltip: 'Shein: disponível no plano MAX',
  },

  /** Período e garantia são comuns a todas as vitrines (`components/planShowcase/strings.ts`). */
  period: shared.period,

  guarantee: shared.guarantee,

  card: {
    ...shared.card,
    exclusive: 'Exclusivo',
    /** Chip do benefício em destaque (`PlanBenefit.spotlight`). */
    newBadge: 'Novidade',
    from: (value: string) => `de ${value}`,
    everythingFrom: (planName: string) => `Tudo do ${planName}`,
  },

  /** Tabela de limites por canal no card (linhas = recurso, colunas = canal). */
  channels: {
    caption: (planName: string) => `Limites por canal no plano ${planName}`,
    resource: 'Recurso',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    sessions: 'Sessões',
    monitoredGroups: 'Grupos monitorados',
    broadcastGroups: 'Grupos de disparo',
    linkRotation: 'Gestor de Links',
    /** Leitor de tela da célula do rodízio: "1 link, até 5 grupos por link". */
    linkRotationAria: (links: string, groups: string) => `${links}, ${groups} por link`,
    /** Canal fora do plano: convite, não negativa. */
    availableFrom: (planName: string) => `A partir do ${planName}`,
  },

  /** Linha do limite de etiquetas do Mercado Livre, abaixo da tabela de canais. */
  mercadoLivreTags: {
    label: 'Etiquetas do Mercado Livre',
    value: (count: number) => `${count} ${count === 1 ? 'etiqueta' : 'etiquetas'}`,
    hint: 'Quantas etiquetas da sua conta de afiliado você pode usar nos links das ofertas.',
  },

  trust: shared.trust,

  footnote: 'Limites de uso se aplicam. Preços e planos sujeitos a alteração.',
};
