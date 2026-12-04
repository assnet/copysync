import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { PrivateRoute } from './PrivateRoute';
import { AppLayout } from '@/app/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { InvitePage } from '@/pages/InvitePage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { FORGOT_PASSWORD_PATH, RESET_PASSWORD_PATH } from '@/features/passwordReset/strings';
import { PrivacyPolicyPage } from '@/pages/PrivacyPolicyPage';
import { PRIVACY_POLICY_PATH } from '@/features/privacy-policy/strings';
import { SupportPage } from '@/pages/SupportPage';
import { SUPPORT_PATH } from '@/features/support/strings';
import { DashboardPage } from '@/pages/DashboardPage';
import SessionsPage from '@/pages/SessionsPage';
import ChatPage from '@/pages/ChatPage';
import { SettingsLayout } from '@/features/settings/components/SettingsLayout';
import { SettingsAccountPage } from '@/pages/settings/SettingsAccountPage';
import { ChangePasswordPage } from '@/pages/settings/ChangePasswordPage';
import { AffiliateCredentialsPage } from '@/pages/settings/AffiliateCredentialsPage';
import { AiSettingsPage } from '@/pages/settings/AiSettingsPage';
import { ExtensionSettingsPage } from '@/pages/settings/ExtensionSettingsPage';
import { SubscriptionPage } from '@/pages/settings/SubscriptionPage';
import { AdminAiPage } from '@/pages/admin/AdminAiPage';
import { AdminLinkDomainsPage } from '@/pages/admin/AdminLinkDomainsPage';
import { AdminProxyPage } from '@/pages/admin/AdminProxyPage';
import { AdminWorkersPage } from '@/pages/admin/AdminWorkersPage';
import { AdminCostsPage } from '@/pages/admin/AdminCostsPage';
import { AdminUsagePage } from '@/pages/admin/AdminUsagePage';
import { USAGE_FEATURE_ROUTE, USAGE_PATH, USAGE_PLANS_PATH, USAGE_SCREENS_PATH } from '@/features/featureUsage/paths';
import { AdminRedirectLinksPage } from '@/pages/admin/AdminRedirectLinksPage';
import { AdminPlanEntitlementsPage } from '@/pages/admin/AdminPlanEntitlementsPage';
import { RedirectPage } from '@/pages/RedirectPage';
import { ThankYouPage } from '@/pages/ThankYouPage';
import { THANK_YOU_PATH } from '@/features/thankYou/strings';
import { ExtensionRemovedPage } from '@/pages/ExtensionRemovedPage';
import { EXTENSION_REMOVED_PATH } from '@/features/extension/config';
import { REDIRECT_PUBLIC_PATH } from '@/features/redirectLinks/strings';
import { SuperAdminRoute } from '@/features/ai/components/SuperAdminRoute';
import { OfferGeneratorPage } from '@/pages/offers/OfferGeneratorPage';
import { MirroringPage } from '@/pages/modules';
import { SaverRoute } from '@/features/saver/components/SaverRoute';
import { SaverGroupsPage } from '@/features/saver/pages/SaverGroupsPage';
import { SaverSettingsPage } from '@/features/saver/pages/SaverSettingsPage';
import { SaverPlansPage } from '@/features/saver/pages/SaverPlansPage';
import { WarmerRoute } from '@/features/warmer/components/WarmerRoute';
import { WarmerNumbersPage } from '@/features/warmer/pages/WarmerNumbersPage';
import { WarmerPlansPage } from '@/features/warmer/pages/WarmerPlansPage';
import { WARMER_ADMIN_PATH, WARMER_ADMIN_TABS } from '@/features/warmerAdmin/paths';
import { AdminWarmerPage } from '@/pages/admin/AdminWarmerPage';
import { SAVER_ADMIN_TABS } from '@/features/saverAdmin/paths';
import { AdminSaverPage } from '@/pages/admin/AdminSaverPage';
import { StorefrontPage } from '@/features/storefront/StorefrontPage';
import { OfferStoryPage } from '@/features/offerStory/OfferStoryPage';
import { TutorialsPage } from '@/features/tutorials/TutorialsPage';
import { OfferHunterRoute } from '@/features/offerHunter/components/OfferHunterRoute';
import { OfferWatermarkRoute } from '@/features/offerWatermark/components/OfferWatermarkRoute';
import { OfferWatermarkPage } from '@/features/offerWatermark/OfferWatermarkPage';
import { OfferHunterPage } from '@/pages/OfferHunterPage';
import { OfferHunterDetailPage } from '@/pages/OfferHunterDetailPage';
import { MonitoringPage } from '@/pages/monitoring/MonitoringPage';
import { LinkRotationPage } from '@/pages/link-rotation/LinkRotationPage';
import { BroadcastGroupsPage } from '@/pages/broadcast-groups/BroadcastGroupsPage';
import { PlansPage } from '@/pages/plans/PlansPage';
import { AFFILIATE_CREDENTIALS_PATH, AFFILIATE_TUTORIALS_PATH, OFFER_WATERMARK_PATH, SAVER_ADMIN_PATH } from '@/features/navigation';
import {
  PRODUCT_PLANS_PATH, ProductHomeRedirect, ProductRoute, SAVER_HOME_PATH, SAVER_PLANS_PATH, WARMER_HOME_PATH, WARMER_PLANS_PATH,
} from '@/features/products';

function LegacyAffiliateCredentialsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`${AFFILIATE_CREDENTIALS_PATH}${search}`} replace />;
}

function LegacyPlansRedirect() {
  const { search } = useLocation();
  return <Navigate to={`${PRODUCT_PLANS_PATH.AFFILIATES}${search}`} replace />;
}

function LegacySessionsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/settings/sessions${search}`} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Públicas */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/invite/:token" element={<InvitePage />} />
      {/* Esqueci minha senha: pedido do link e redefinição pelo link do e-mail (docs/seguranca-login.md) */}
      <Route path={FORGOT_PASSWORD_PATH} element={<ForgotPasswordPage />} />
      <Route path={`${RESET_PASSWORD_PATH}/:token`} element={<ResetPasswordPage />} />
      {/* URL declarada na Chrome Web Store: precisa abrir sem login */}
      <Route path={PRIVACY_POLICY_PATH} element={<PrivacyPolicyPage />} />
      <Route path={SUPPORT_PATH} element={<SupportPage />} />
      {/* Links de redirecionamento da plataforma: sem login, sem layout (docs/redirect-links.md) */}
      <Route path={`${REDIRECT_PUBLIC_PATH}/:slug`} element={<RedirectPage />} />
      {/* Página de obrigado pós-compra (checkout): estática, sem API (docs/pagina-obrigado.md) */}
      <Route path={THANK_YOU_PATH} element={<ThankYouPage />} />
      {/* Pública: aberta pela extensão ao ser desinstalada (pesquisa de motivo) */}
      <Route path={EXTENSION_REMOVED_PATH} element={<ExtensionRemovedPage />} />

      {/* Privadas — dentro do layout autenticado */}
      <Route element={<PrivateRoute />}>
        <Route element={<AppLayout />}>
          {/* Início por produto (resolveHomePath): com Afiliados = /dashboard; senão Assinatura. */}
          <Route index element={<ProductHomeRedirect />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          {/* Caminho antigo: sessões agora ficam em Configurações; mantém query (?create=1&returnTo=…) */}
          <Route path="/sessions" element={<LegacySessionsRedirect />} />
          <Route path="/mirroring" element={<MirroringPage />} />
          {/* Antigo "Gestor de membros": virou o Saver */}
          <Route path="/members" element={<Navigate to={SAVER_HOME_PATH} replace />} />
          {/* Saver: audiência pela API (`/saver/access`); vitrine fora do guard de produto (senão laço) */}
          <Route element={<SaverRoute />}>
            <Route element={<ProductRoute product="SAVER" />}>
              <Route path={SAVER_HOME_PATH} element={<SaverGroupsPage />} />
              <Route path={`${SAVER_HOME_PATH}/settings`} element={<SaverSettingsPage />} />
            </Route>
            <Route path={SAVER_PLANS_PATH} element={<SaverPlansPage />} />
          </Route>
          {/* Aquecedor de Chip: audiência pela API (`/warmer/access`); vitrine fora do guard de produto */}
          <Route element={<WarmerRoute />}>
            <Route element={<ProductRoute product="WARMER" />}>
              <Route path={WARMER_HOME_PATH} element={<WarmerNumbersPage />} />
            </Route>
            <Route path={WARMER_PLANS_PATH} element={<WarmerPlansPage />} />
          </Route>
          {/* Afiliados: sem o produto → vitrine dele. A vitrine fica fora do guard (senão laço). */}
          <Route element={<ProductRoute product="AFFILIATES" />}>
            <Route path="/offers" element={<OfferGeneratorPage />} />
            <Route path="/monitoring" element={<MonitoringPage />} />
            <Route path="/link-rotation" element={<LinkRotationPage />} />
            <Route path="/broadcast-groups" element={<BroadcastGroupsPage />} />
            <Route path="/storefront" element={<StorefrontPage />} />
            <Route path="/offer-story" element={<OfferStoryPage />} />
            {/* Caçador de Ofertas: visibilidade pela API (`/offer-hunts/access`), não por papel fixo */}
            <Route element={<OfferHunterRoute />}>
              <Route path="/offer-hunter" element={<OfferHunterPage />} />
              <Route path="/offer-hunter/:huntId" element={<OfferHunterDetailPage />} />
            </Route>
            {/* Marca d'água: visibilidade pela API (`/offer-watermark/access`); plano tratado na página */}
            <Route element={<OfferWatermarkRoute />}>
              <Route path={OFFER_WATERMARK_PATH} element={<OfferWatermarkPage />} />
            </Route>
            <Route path={AFFILIATE_CREDENTIALS_PATH} element={<AffiliateCredentialsPage />} />
            <Route path={AFFILIATE_TUTORIALS_PATH} element={<TutorialsPage />} />
          </Route>
          <Route path={PRODUCT_PLANS_PATH.AFFILIATES} element={<PlansPage />} />
          {/* Caminho antigo: planos agora são por produto; mantém query (?feature=…) */}
          <Route path="/plans" element={<LegacyPlansRedirect />} />
          <Route path="/settings" element={<SettingsLayout />}>
            <Route index element={<Navigate to="/settings/sessions" replace />} />
            <Route path="sessions" element={<SessionsPage />} />
            <Route path="account" element={<SettingsAccountPage />} />
            <Route path="account/password" element={<ChangePasswordPage />} />
            {/* Caminho antigo: credenciais agora ficam em Afiliados; mantém query (?returnTo=…) */}
            <Route path="affiliate-credentials" element={<LegacyAffiliateCredentialsRedirect />} />
            {/* Consomem rotas de Afiliados na API (PROD-29) */}
            <Route element={<ProductRoute product="AFFILIATES" />}>
              <Route path="ai" element={<AiSettingsPage />} />
              <Route path="extension" element={<ExtensionSettingsPage />} />
            </Route>
            <Route path="subscription" element={<SubscriptionPage />} />
          </Route>
          <Route element={<SuperAdminRoute />}>
            {/* Chat: só super admin por enquanto (fora do menu dos demais) */}
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/admin/ai" element={<AdminAiPage />} />
            <Route path="/admin/link-domains" element={<AdminLinkDomainsPage />} />
            <Route path="/admin/proxy" element={<AdminProxyPage />} />
            <Route path="/admin/workers" element={<AdminWorkersPage />} />
            <Route path="/admin/workers/usage" element={<AdminWorkersPage />} />
            <Route path="/admin/workers/capacity" element={<AdminWorkersPage />} />
            <Route path="/admin/workers/settings" element={<AdminWorkersPage />} />
            <Route path="/admin/workers/scale" element={<AdminWorkersPage />} />
            <Route path="/admin/costs" element={<AdminCostsPage />} />
            <Route path="/admin/costs/prices" element={<AdminCostsPage />} />
            <Route path="/admin/costs/tenants" element={<AdminCostsPage />} />
            <Route path="/admin/costs/history" element={<AdminCostsPage />} />
            <Route path={USAGE_PATH} element={<AdminUsagePage />} />
            <Route path={USAGE_PLANS_PATH} element={<AdminUsagePage />} />
            <Route path={USAGE_SCREENS_PATH} element={<AdminUsagePage />} />
            <Route path={USAGE_FEATURE_ROUTE} element={<AdminUsagePage />} />
            <Route path="/admin/redirect-links" element={<AdminRedirectLinksPage />} />
            <Route path="/admin/plan-entitlements" element={<AdminPlanEntitlementsPage />} />
            {/* A raiz abre a visão geral; a base de contatos (o que `/admin/saver` era) é a aba `contacts` */}
            <Route path={SAVER_ADMIN_PATH} element={<Navigate to={SAVER_ADMIN_TABS[0]!.path} replace />} />
            {SAVER_ADMIN_TABS.map(({ id, path }) => (
              <Route key={id} path={path} element={<AdminSaverPage />} />
            ))}
            <Route path={WARMER_ADMIN_PATH} element={<Navigate to={WARMER_ADMIN_TABS[0]!.path} replace />} />
            {WARMER_ADMIN_TABS.map(({ id, path }) => (
              <Route key={id} path={path} element={<AdminWarmerPage />} />
            ))}
          </Route>
        </Route>
      </Route>

      {/* Fallback: o índice resolve o início por produto (sem login, PrivateRoute leva ao login) */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
