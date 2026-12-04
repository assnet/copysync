import type { LucideIcon } from 'lucide-react';
import {
  BadgePercent, Bookmark, ChartColumn, Send, Bot, Crown, EyeOff, Flame, Globe, LayoutDashboard, Link2,
  Contact, GraduationCap, KeyRound, MessagesSquare, Network, Receipt, SlidersHorizontal, Server, Settings, Settings2, Signpost, Smartphone, Stamp, Tag, UserRoundPlus,
  Users, UsersRound, Workflow,
} from 'lucide-react';
import { MODULE_ICONS } from './icons';
import { USAGE_PATH } from '@/features/featureUsage/paths';
import { plansStrings } from '@/features/plans/strings';
import { privacyStrings } from '@/features/privacy/strings';
import { linkRotationStrings } from '@/features/linkRotation/strings';
import { aiStrings } from '@/features/ai/strings';
import { linkDomainsAdminStrings } from '@/features/linkDomainsAdmin/strings';
import { workersAdminStrings } from '@/features/workersAdmin/strings';
import { infraCostsStrings } from '@/features/infraCosts/strings';
import { featureUsageStrings } from '@/features/featureUsage/strings';
import { redirectLinksStrings } from '@/features/redirectLinks/strings';
import { proxyAdminStrings } from '@/features/proxyAdmin/strings';
import { tutorialsStrings } from '@/features/tutorials/strings';
import { saverStrings } from '@/features/saver/strings';
import { SAVER_ADMIN_PATH } from '@/features/saverAdmin/paths';
import { WARMER_ADMIN_PATH } from '@/features/warmerAdmin/paths';
import { warmerStrings } from '@/features/warmer/strings';
import { navigationStrings as s } from './strings';
import {
  AFFILIATE_PLANS_PATH, SAVER_HOME_PATH, SAVER_PLANS_PATH, WARMER_HOME_PATH, WARMER_PLANS_PATH, type ProductKey,
} from '@/features/products/productAccess';

/**
 * Modelo puro do menu lateral: só dados (ícone como componente Lucide, nunca JSX).
 * O JSX com `AppIcon` fica nos componentes de `app/nav/`.
 */
export interface NavLink {
  key: string;
  label: string;
  path: string;
  icon: LucideIcon;
  /** Selo após o rótulo (ex.: plano exigido). */
  badge?: string;
  /** Prefixo de rota que também marca o item como ativo (ex.: `/settings`). */
  matchPrefix?: string;
  superAdminOnly?: boolean;
}

export interface NavAction {
  key: string;
  label: string;
  action: 'privacy';
  icon: LucideIcon;
}

export type NavProductStatus = 'available' | 'soon';

export interface NavProduct {
  key: string;
  label: string;
  tagline: string;
  icon: LucideIcon;
  status: NavProductStatus;
  /** `available` fora do plano do tenant: cadeado e um único filho, a vitrine do produto. */
  locked?: boolean;
  children: NavLink[];
}

export interface NavigationModel {
  top: NavLink[];
  products: NavProduct[];
  platform: NavLink[];
  bottom: (NavLink | NavAction)[];
}

export interface BuildNavigationInput {
  isSuperAdmin: boolean;
  /**
   * Caçador de Ofertas no menu: vem de `GET /offer-hunts/access` (`useOfferHunterAccess`), não do papel.
   * Os filhos de Afiliados não passam por `onlyAllowed`; por isso entrada própria e não `superAdminOnly`.
   */
  offerHunterVisible: boolean;
  /** Marca d'água no menu: vem de `GET /offer-watermark/access` (`useOfferWatermarkAccess`), mesmo padrão do Caçador. */
  watermarkVisible: boolean;
  /**
   * Saver no menu (SAVER-47): vem de `GET /saver/access` (`useSaverAccess`). `false` some com o produto
   * inteiro; `true` sem o produto no plano = cadeado (só a vitrine).
   */
  saverVisible: boolean;
  /** Aquecedor de Chip no menu: vem de `GET /warmer/access` (`useWarmerAccess`), mesmas regras do Saver. */
  warmerVisible: boolean;
  /** Produtos do tenant ativo (`useProductAccess`). Produto do menu fora da lista fica travado. */
  products: readonly ProductKey[];
}

export interface ActiveEntry {
  link: NavLink;
  product?: NavProduct;
}

export function isNavAction(entry: NavLink | NavAction): entry is NavAction {
  return 'action' in entry;
}

export function linkMatches(link: NavLink, pathname: string): boolean {
  if (pathname === link.path) return true;
  if (!link.matchPrefix) return false;
  return pathname === link.matchPrefix || pathname.startsWith(`${link.matchPrefix}/`);
}

/** Credenciais de afiliado moram no produto Afiliados (antes em Configurações; rota antiga redireciona). */
export const AFFILIATE_CREDENTIALS_PATH = '/affiliates/credentials';
/** Marca d'água própria das ofertas (MAX; audiência pela API). */
export const OFFER_WATERMARK_PATH = '/offer-watermark';
/** Central de tutoriais em vídeo (docs/tutoriais.md). */
export const AFFILIATE_TUTORIALS_PATH = '/affiliates/tutorials';
/** Planos são por produto: a vitrine de Afiliados mora em `features/products` (fonte única). */
export { AFFILIATE_PLANS_PATH };

/**
 * Item do menu → produto que dá acesso. CRM fica fora: hoje só o super admin vê o Chat e ele
 * passa pelo gate da API.
 */
const NAV_PRODUCT_ACCESS: Readonly<Record<string, ProductKey>> = { affiliates: 'AFFILIATES', saver: 'SAVER', 'chip-warmer': 'WARMER' };

/** Área do Saver no admin (só super admin), com abas por sub-rota. */
export { SAVER_ADMIN_PATH };

/** Produto sem acesso: mantém só o item da vitrine de planos (único destino do cadeado). */
function lockIfMissing(product: NavProduct, products: readonly ProductKey[], plansKey: string): NavProduct {
  const required = NAV_PRODUCT_ACCESS[product.key];
  if (!required || product.status !== 'available' || products.includes(required)) return product;
  return { ...product, locked: true, children: product.children.filter((c) => c.key === plansKey) };
}

export function buildNavigation({
  isSuperAdmin, offerHunterVisible, watermarkVisible, saverVisible, warmerVisible, products,
}: BuildNavigationInput): NavigationModel {
  const onlyAllowed = (links: NavLink[]) => links.filter((l) => !l.superAdminOnly || isSuperAdmin);

  const affiliatesFull: NavProduct = {
    key: 'affiliates',
    label: s.products.affiliates.label,
    tagline: s.products.affiliates.tagline,
    icon: BadgePercent,
    status: 'available',
    children: [
      { key: 'offers', label: s.links.offers, path: '/offers', icon: Tag },
      { key: 'monitoring', label: s.links.monitoring, path: '/monitoring', icon: MODULE_ICONS.monitoring },
      { key: 'broadcast-groups', label: s.links.broadcastGroups, path: '/broadcast-groups', icon: Send },
      { key: 'link-rotation', label: linkRotationStrings.menuLabel, path: '/link-rotation', icon: Link2 },
      { key: 'storefront', label: s.links.storefront, path: '/storefront', icon: MODULE_ICONS.storefront, badge: plansStrings.badgeProfessional },
      { key: 'offer-story', label: s.links.offerStory, path: '/offer-story', icon: MODULE_ICONS.offerStory, badge: plansStrings.badgeBusiness },
      // Selo MAX (exclusivo do plano). Nome + selo não cabem numa linha: o item quebra em 2 (ProductNavItem).
      ...(offerHunterVisible
        ? [{ key: 'offer-hunter', label: s.links.offerHunter, path: '/offer-hunter', icon: MODULE_ICONS.offerHunter, badge: plansStrings.badgeBusiness, matchPrefix: '/offer-hunter' }]
        : []),
      // Selo MAX como o Caçador (exclusivo do plano); fora da audiência o item some
      ...(watermarkVisible
        ? [{ key: 'offer-watermark', label: s.links.offerWatermark, path: OFFER_WATERMARK_PATH, icon: Stamp, badge: plansStrings.badgeBusiness }]
        : []),
      { key: 'affiliate-credentials', label: s.links.affiliateCredentials, path: AFFILIATE_CREDENTIALS_PATH, icon: KeyRound },
      { key: 'affiliate-tutorials', label: tutorialsStrings.navLabel, path: AFFILIATE_TUTORIALS_PATH, icon: GraduationCap },
      { key: 'affiliate-plans', label: plansStrings.menuLabel, path: AFFILIATE_PLANS_PATH, icon: Crown },
    ],
  };

  const affiliates = lockIfMissing(affiliatesFull, products, 'affiliate-plans');

  // Chat ainda não é produto dos planos: só super admin vê (a rota também redireciona os demais).
  const crmChildren = onlyAllowed([
    { key: 'chat', label: s.links.chat, path: '/chat', icon: MessagesSquare, superAdminOnly: true },
  ]);
  const crmAutomation: NavProduct = {
    key: 'crm-automation',
    label: s.products.crmAutomation.label,
    tagline: s.products.crmAutomation.tagline,
    icon: Workflow,
    status: crmChildren.length > 0 ? 'available' : 'soon',
    children: crmChildren,
  };

  const soon = (key: string, copy: { label: string; tagline: string }, icon: LucideIcon): NavProduct => ({
    key, label: copy.label, tagline: copy.tagline, icon, status: 'soon', children: [],
  });

  const saver: NavProduct = lockIfMissing({
    key: 'saver',
    label: s.products.saver.label,
    tagline: s.products.saver.tagline,
    icon: Bookmark,
    status: 'available',
    children: [
      { key: 'saver-groups', label: saverStrings.menu.groups, path: SAVER_HOME_PATH, icon: UsersRound },
      { key: 'saver-settings', label: saverStrings.menu.settings, path: `${SAVER_HOME_PATH}/settings`, icon: Settings2 },
      { key: 'saver-plans', label: saverStrings.menu.plans, path: SAVER_PLANS_PATH, icon: Crown },
    ],
  }, products, 'saver-plans');

  const chipWarmer: NavProduct = lockIfMissing({
    key: 'chip-warmer',
    label: s.products.chipWarmer.label,
    tagline: s.products.chipWarmer.tagline,
    icon: Flame,
    status: 'available',
    children: [
      { key: 'warmer-numbers', label: warmerStrings.menu.numbers, path: WARMER_HOME_PATH, icon: Smartphone },
      { key: 'warmer-plans', label: warmerStrings.menu.plans, path: WARMER_PLANS_PATH, icon: Crown },
    ],
  }, products, 'warmer-plans');

  return {
    top: [{ key: 'dashboard', label: s.dashboard, path: '/dashboard', icon: LayoutDashboard }],
    products: [
      affiliates,
      crmAutomation,
      soon('group-manager', s.products.groupManager, Users),
      ...(saverVisible ? [saver] : []),
      ...(warmerVisible ? [chipWarmer] : []),
      soon('group-filler', s.products.groupFiller, UserRoundPlus),
    ],
    platform: isSuperAdmin
      ? [
          { key: 'admin-ai', label: aiStrings.admin.navLabel, path: '/admin/ai', icon: Bot },
          { key: 'admin-link-domains', label: linkDomainsAdminStrings.navLabel, path: '/admin/link-domains', icon: Globe },
          { key: 'admin-proxy', label: proxyAdminStrings.navLabel, path: '/admin/proxy', icon: Network },
          { key: 'admin-workers', label: workersAdminStrings.navLabel, path: '/admin/workers', icon: Server, matchPrefix: '/admin/workers' },
          { key: 'admin-costs', label: infraCostsStrings.navLabel, path: '/admin/costs', icon: Receipt, matchPrefix: '/admin/costs' },
          { key: 'admin-usage', label: featureUsageStrings.navLabel, path: USAGE_PATH, icon: ChartColumn, matchPrefix: USAGE_PATH },
          { key: 'admin-redirect-links', label: redirectLinksStrings.navLabel, path: '/admin/redirect-links', icon: Signpost },
          { key: 'admin-saver', label: saverStrings.menu.platform, path: SAVER_ADMIN_PATH, icon: Contact, matchPrefix: SAVER_ADMIN_PATH },
          { key: 'admin-warmer', label: warmerStrings.menu.platform, path: WARMER_ADMIN_PATH, icon: Flame, matchPrefix: WARMER_ADMIN_PATH },
          { key: 'admin-plan-entitlements', label: s.links.planEntitlements, path: '/admin/plan-entitlements', icon: SlidersHorizontal },
        ]
      : [],
    bottom: [
      { key: 'privacy', label: privacyStrings.menuLabel, action: 'privacy', icon: EyeOff },
      { key: 'settings', label: s.links.settings, path: '/settings/sessions', icon: Settings, matchPrefix: '/settings' },
    ],
  };
}

/** Link ativo para a rota (e o produto que o contém, quando for filho). Puro, sem React. */
export function findActiveEntry(model: NavigationModel, pathname: string): ActiveEntry | undefined {
  for (const product of model.products) {
    const link = product.children.find((c) => linkMatches(c, pathname));
    if (link) return { link, product };
  }
  const flat = [...model.top, ...model.platform, ...model.bottom.filter((e): e is NavLink => !isNavAction(e))];
  const link = flat.find((l) => linkMatches(l, pathname));
  return link ? { link } : undefined;
}
