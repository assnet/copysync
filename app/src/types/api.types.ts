// ── Auth ─────────────────────────────────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;
  /** Token do Turnstile, quando o widget está ligado (VITE_TURNSTILE_SITE_KEY). */
  turnstileToken?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  isSuperAdmin: boolean;
}

export interface TenantRef {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
  tenants: TenantRef[];
}

export interface RefreshResponse {
  accessToken: string;
}

// ── Tenants ────────────────────────────────────────────────────────────────────

export interface TenantItem {
  id: string;
  name: string;
  slug: string;
  role: string;
  status: string;
  /**
   * Produtos com acesso (`AFFILIATES`, `CHAT`, `SAVER`, `WARMER`…). Aditivo: ausente = API antiga,
   * tratado como legado por `productsOfTenant` (`features/products`).
   */
  products?: string[];
}

export interface SwitchTenantResponse {
  accessToken: string;
  tenantId: string;
  tenantName: string;
}

// ── Sessions ───────────────────────────────────────────────────────────────────

export type SessionStatus =
  | 'PENDING'
  | 'CONNECTING'
  | 'AWAITING_QR'
  | 'AWAITING_PAIRING'
  /** Telegram: código enviado ao app, aguardando o usuário digitar. */
  | 'AWAITING_CODE'
  /** Telegram: conta com verificação em duas etapas, aguardando a senha. */
  | 'AWAITING_PASSWORD'
  | 'CONNECTED'
  | 'DISCONNECTED'
  | 'LOGGED_OUT'
  | 'FAILED';

/** Canal da sessão: `baileys` = WhatsApp, `telegram` = Telegram (conta de usuário). */
export type SessionEngine = 'baileys' | 'telegram';

export interface SessionItem {
  id: string;
  tenantId: string;
  name: string;
  /** `SessionEngine`; fica `string` para tolerar engine desconhecida vinda do servidor. */
  engine: string;
  phone: string | null;
  externalRef: string | null;
  status: SessionStatus;
  lastConnectedAt: string | null;
  lastDisconnectedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Foto do número conectado, servida pela API. */
  avatarUrl?: string | null;
  /** Número informado na criação (`55DDDNÚMERO`), ou `null` em sessão antiga. */
  declaredPhone?: string | null;
  /** O WhatsApp conectado é de outro número que o informado. */
  phoneMismatch?: boolean;
  /** Pedido de conexão vivo sem nenhum servidor com vaga para assumir a sessão. */
  awaitingCapacity?: boolean;
  /** `WARMER` = conectada só para aquecer o número, fora dos outros produtos. Ausente (API antiga) = `FULL`. */
  ingestionMode?: 'FULL' | 'WARMER';
}

export interface CreateSessionRequest {
  name: string;
  engine?: SessionEngine;
  /**
   * WhatsApp: número esperado (`55DDDNÚMERO`). Telegram: telefone da conta com DDI, só dígitos.
   * A API valida (422 `SESSION_PHONE_INVALID`).
   */
  declaredPhone?: string;
}

export interface SessionChannelLimit {
  used: number;
  /** `null` = ilimitado. */
  limit: number | null;
}

/** `GET /sessions/limits`: uso × limite do plano por canal. */
export interface SessionLimitsResponse {
  whatsapp: SessionChannelLimit;
  /** `enabled=false`: engine Telegram desligada no servidor (mostrar indisponível, não erro). */
  telegram: SessionChannelLimit & { enabled: boolean };
}

/** Resposta dos passos de login do Telegram (`send-code`, `sign-in`, `password`). */
export interface TelegramAuthResponse {
  sessionId: string;
  status: SessionStatus;
}

export interface SessionListResponse {
  sessions: SessionItem[];
  total: number;
}

export interface SessionStatusResponse {
  sessionId: string;
  status: SessionStatus;
  phone: string | null;
  lastConnectedAt: string | null;
  lastDisconnectedAt: string | null;
}

export interface ConnectSessionResponse {
  sessionId: string;
  status: SessionStatus;
  qrCode: string | null;
  pairingCode: string | null;
}

export interface SessionActionResponse {
  sessionId: string;
  status: SessionStatus;
}

export interface SessionQrResponse {
  sessionId: string;
  qrCode: string | null;
}

export interface StartPairingResponse {
  pairingCode: string | null;
  status: SessionStatus;
}

export interface SessionPairingCodeResponse {
  sessionId: string;
  pairingCode: string | null;
}

// ── Me ────────────────────────────────────────────────────────────────────────

export interface MeResponse {
  id: string;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  tenants: Array<{
    id: string;
    name: string;
    slug: string;
    role: string;
    status: string;
  }>;
}

// ── Account ───────────────────────────────────────────────────────────────────

export interface ChangePasswordRequest {
  newPassword: string;
  confirmPassword: string;
}

// ── Affiliate credentials ────────────────────────────────────────────────────

export type AffiliateProvider =
  | 'SHOPEE'
  | 'MERCADO_LIVRE'
  | 'AMAZON'
  | 'SHEIN'
  | 'KABUM'
  | 'MAGALU'
  | 'ALIEXPRESS';

export type AffiliateCredentialStatus = 'ACTIVE' | 'INACTIVE';

/** Credencial de afiliado como a API devolve: nunca traz o segredo nem a sessão em claro. */
export interface AffiliateCredentialItem {
  provider: AffiliateProvider;
  status: AffiliateCredentialStatus;
  publicIdentifier: string | null;
  publicIdentifierMasked: string | null;
  hasSecret: boolean;
  hasSession: boolean;
  sessionSyncedAt: string | null;
  lastValidatedAt: string | null;
  /** Loja recusou a credencial no uso; o monitoramento pausa a loja. Some ao salvar chave/sessão nova. */
  rejectedAt: string | null;
  rejectedCode: string | null;
  updatedAt: string;
  /** Etiquetas da conta vistas na última sincronização (ML). Ausente = `[]`. */
  accountIdentifiers?: string[];
  /** Vinculadas além da principal (`publicIdentifier`), em ordem. Ausente = `[]`. */
  linkedIdentifiers?: string[];
  /** Total permitido pelo plano, principal incluída. `null`/ausente = provider sem lista. */
  identifierLimit?: number | null;
}

/** `GET|PUT /integrations/affiliate-credentials/:provider/identifiers`. */
export interface AffiliateIdentifiers {
  account: string[];
  primary: string | null;
  linked: string[];
  limit: number;
  used: number;
}

export interface SetAffiliateIdentifiersRequest {
  primary: string;
  linked: string[];
}

/** Aviso de risco do marketplace (só os que exigem aceite, ex.: Shein). `acceptedAt` null = versão vigente sem aceite. */
export interface MarketplaceRiskNotice {
  /** Versão vigente do texto, espelhada em `features/settings/strings.ts`. */
  version: string;
  acceptedAt: string | null;
  acceptedByMe: boolean;
}

/** Disponibilidade do marketplace para o tenant: plano (`plans` vem da API, não fixo) e aceite do aviso. */
export interface MarketplaceAvailability {
  enabled: boolean;
  /** Slugs do domínio (`COPYSYNC_MAX`…): converter com `toPanelPlanSlugs` (`features/plans/planSlug`). */
  plans: string[];
  riskNotice: MarketplaceRiskNotice | null;
}

export interface AffiliateCredentialListResponse {
  items: AffiliateCredentialItem[];
  /** Ausente em API antiga: o painel trata como "sem restrição". */
  marketplaceAvailability?: Partial<Record<AffiliateProvider, MarketplaceAvailability>>;
}

/** Escopo do aviso: `AFFILIATE_LINK` (padrão da API quando ausente) ou `OFFER_HUNTER` (aviso próprio do caçador). */
export type MarketplaceRiskScope = 'AFFILIATE_LINK' | 'OFFER_HUNTER';

export interface AcceptMarketplaceRiskRequest {
  noticeVersion: string;
  locale: string;
  /** Ausente = `AFFILIATE_LINK` (card Shein das credenciais). */
  scope?: MarketplaceRiskScope;
}

export interface AcceptMarketplaceRiskResponse {
  acceptedAt: string;
  noticeVersion: string;
  /** Ausente em API antiga. */
  scope?: MarketplaceRiskScope;
}

export interface UpsertAffiliateCredentialRequest {
  publicIdentifier: string;
  /** Ausente na edição = mantém o segredo já salvo. */
  secret?: string;
  /** Só loja com campo extra na spec (App Key do AliExpress); vai junto do `secret` e nunca volta da API. */
  appKey?: string;
}

// ── Offer generator ──────────────────────────────────────────────────────────

export type OfferStatus = 'DRAFT' | 'SENDING' | 'PAUSED' | 'SENT' | 'FAILED' | 'CANCELLED';

export type OfferDispatchStatus = 'QUEUED' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | 'CANCELLED';

/** Quem criou a oferta. */
export type OfferOrigin = 'GENERATOR' | 'MONITORING' | 'HUNTER';

/** Um envio na fila de envio, com resumo da oferta e do grupo destino. */
export interface SendQueueItem {
  dispatchId: string;
  offerId: string;
  origin: OfferOrigin;
  offerStatus: OfferStatus;
  title: string | null;
  textPreview: string;
  imageUrl: string | null;
  coupon: string | null;
  conversationId: string;
  groupName: string | null;
  groupAvatarUrl: string | null;
  status: OfferDispatchStatus;
  /** Horário previsto (ISO, relógio do servidor). */
  notBefore: string;
  /** Início do envio (ISO); null antes de sair. */
  claimedAt: string | null;
  updatedAt: string;
  failureReason: string | null;
  /** Voltou para a fila porque a sessão estava fora do ar; sai quando ela reconectar. */
  waitingSession: boolean;
}

/** Fila de uma sessão: um envio por vez, na ordem de `notBefore`. */
export interface SendQueueSession {
  /** null = envios antigos sem sessão registrada. */
  sessionId: string | null;
  name: string | null;
  status: string | null;
  running: SendQueueItem | null;
  waiting: SendQueueItem[];
  /** Concluídos hoje, mais recentes primeiro (até 20). */
  recent: SendQueueItem[];
  counts: { waiting: number; paused: number; sentToday: number; failedToday: number; skippedToday: number;
    /** Opcional: API anterior não envia. */
    cancelledToday?: number;
  };
}

export interface SendQueueResponse {
  serverTime: string;
  /** Pausa global da conta (ISO). null = envios ativos. Vale para todas as sessões e origens. */
  sendingPausedAt: string | null;
  sessions: SendQueueSession[];
}

/** `POST /campaigns/send-queue/pause` → data; `/resume` devolve `sendingPausedAt: null`. */
export interface SendQueuePauseResponse {
  sendingPausedAt: string | null;
}

/** Público-alvo do texto. `STANDARD` = modelo fixo (sem IA); os demais passam pela IA. */
export type OfferAudience = 'STANDARD' | 'MOMS' | 'PET' | 'BEAUTY_FASHION' | 'MEN' | 'FITNESS' | 'HOME_KITCHEN';

/** Envio da oferta para um destino. `failureReason` é um código interno (ex.: `SESSION_NOT_CONNECTED`). */
export interface OfferDispatchItem {
  id: string;
  conversationId: string;
  status: OfferDispatchStatus;
  notBefore: string;
  chatMessageId: string | null;
  failureReason: string | null;
  /** Voltou para a fila porque a sessão estava fora do ar; sai quando ela reconectar. */
  waitingSession: boolean;
  updatedAt: string;
}

/** Oferta como a API devolve: preços em centavos, datas ISO, nunca traz credencial. */
export interface OfferItem {
  id: string;
  provider: AffiliateProvider;
  sourceUrl: string;
  productRef: string | null;
  title: string | null;
  priceCents: number | null;
  originalPriceCents: number | null;
  imageUrl: string | null;
  /** O link colado pelo operador (normalizado): é o próprio link de afiliado. */
  affiliateUrl: string;
  /** `false` quando não deu para confirmar que o link é do operador (sem credencial ou Shopee). */
  attributionVerified: boolean;
  coupon: string | null;
  audience: OfferAudience;
  /** Menciona todos os participantes de cada grupo no envio. */
  mentionAll: boolean;
  /** Imagem com legenda (padrão) ou texto com prévia do link. */
  imageMode: OfferImageMode;
  /** Mostra "digitando…" por `typingSeconds` antes de cada envio. */
  simulateTyping: boolean;
  typingSeconds: number;
  /** Início agendado dos disparos (ISO); null = começa ao disparar. */
  scheduledAt: string | null;
  /** Gerador (painel) ou monitoramento de grupos. */
  origin: OfferOrigin;
  /** Validade (ISO): envio depois disso é pulado. null = sem validade. */
  expiresAt: string | null;
  text: string;
  /** Texto editado à mão: mudar título/preço não o remonta mais. */
  textEdited: boolean;
  /** "Gerar novamente" ainda disponível (vale uma vez por oferta). Ausente (API antiga) = disponível. */
  canRegenerate?: boolean;
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
  dispatches?: OfferDispatchItem[];
}

export interface GenerateOfferRequest {
  url: string;
  coupon?: string;
  audience: OfferAudience;
  /** Início agendado dos disparos (ISO). */
  scheduledAt?: string;
}

export interface GenerateOfferResponse {
  offer: OfferItem;
  /** Marketplace sem dados automáticos: o operador preenche título, preço e foto. */
  needsManualData: boolean;
  /** A IA não respondeu; o texto veio do modelo padrão. */
  aiFallback: boolean;
  aiErrorCode?: string;
  /** O link colado não era da conta do tenant: a API gerou outro com a credencial dele. */
  linkRebuilt: boolean;
}

export interface RegenerateOfferResponse {
  offer: OfferItem;
  aiFallback: boolean;
  aiErrorCode?: string;
}

export interface UpdateOfferRequest {
  title?: string | null;
  priceCents?: number | null;
  originalPriceCents?: number | null;
  text?: string;
  imageUploadId?: string;
  coupon?: string | null;
  audience?: OfferAudience;
  mentionAll?: boolean;
  imageMode?: OfferImageMode;
  simulateTyping?: boolean;
  typingSeconds?: number;
  /** null remove o agendamento. */
  scheduledAt?: string | null;
}

export interface SendOfferResponse {
  offer: OfferItem;
  dispatches: OfferDispatchItem[];
}

/** `limit: null` = ilimitado. */
export interface OfferUsage {
  used: number;
  limit: number | null;
}

/** Grupo de destino salvo na configuração do gerador. */
export interface OfferConfigGroup {
  conversationId: string;
  title: string | null;
  avatarUrl: string | null;
  sessionId: string | null;
  /** A sessão consegue postar no grupo; null = desconhecido (sessão fora/lista indisponível). */
  canPost: boolean | null;
  /** Motivo de `canPost === false`. */
  postBlockedReason: PostBlockedReason | null;
}

export type OfferDispatchOrder = 'SEQUENTIAL' | 'INTERLEAVED';

export interface OfferConfigSettings {
  /** Sessões que disparam, na ordem de envio. */
  sessionIds: string[];
  /** Pausa entre dois envios consecutivos (segundos), dentro e entre sessões. */
  intervalMinSeconds: number;
  intervalMaxSeconds: number;
  dispatchOrder: OfferDispatchOrder;
  /** Horário de postagem: minutos do dia em `America/Sao_Paulo` (end < start = cruza a meia-noite). */
  windowStartMinute: number;
  windowEndMinute: number;
  /** Dias com postagem (0 = domingo … 6 = sábado), ao menos um. */
  weekdays: number[];
}

/** Canal de limite do plano: o de uma sessão vem da engine; o de um grupo, da sessão dona dele. */
export type LimitChannel = 'whatsapp' | 'telegram';

/** Limites do gerador num canal; null = sem limite do plano. */
export interface OfferChannelLimits { sessions: number | null; broadcastGroups: number | null }
/** Uso da configuração salva num canal (sessões configuradas e grupos delas). */
export interface OfferChannelUsage { sessions: number; broadcastGroups: number }

/** `config: null` = nunca configurado; `groupLimit: null` = sem limite de grupos no plano. */
export interface OfferConfigResponse {
  config: OfferConfigSettings | null;
  groups: OfferConfigGroup[];
  /** Legado = `limits.whatsapp.broadcastGroups`. */
  groupLimit: number | null;
  /** Legado = `limits.whatsapp.sessions` (entitlement `whatsapp_sessions`); null = sem limite do plano. */
  sessionLimit: number | null;
  /** Entitlement `cross_session_dispatch`: 2+ sessões do MESMO canal disparando (Business). */
  crossSessionDispatch: boolean;
  /** Entitlement `mention_all_enabled`: false = "marcar todos" travado pelo plano (LITE). */
  mentionAllEnabled: boolean;
  /** Entitlement `ai_rewrite_enabled` (PRO/MAX): false = só o público Padrão (sem IA). */
  aiRewriteEnabled: boolean;
  /** Limites por canal (null = sem limite). */
  limits: Record<LimitChannel, OfferChannelLimits>;
  /** Uso da configuração salva por canal. */
  usage: Record<LimitChannel, OfferChannelUsage>;
}

export interface SaveOfferConfigRequest {
  sessionIds: string[];
  intervalMinSeconds: number;
  intervalMaxSeconds: number;
  dispatchOrder: OfferDispatchOrder;
  conversationIds: string[];
  /** Horário de postagem; ausente = API mantém o salvo. */
  windowStartMinute?: number;
  windowEndMinute?: number;
  weekdays?: number[];
}

// ── API wrapper ───────────────────────────────────────────────────────────────

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

// ── IA (provedores da plataforma e chave do cliente) ──────────────────────────

export type AiProviderKind =
  | 'ANTHROPIC'
  | 'OPENAI'
  | 'GEMINI'
  | 'XAI'
  | 'DEEPSEEK'
  | 'GROQ'
  | 'MISTRAL'
  | 'OPENROUTER'
  | 'OPENAI_COMPATIBLE';

/** Item de `GET /ai/catalog` (e `/admin/ai/catalog`). */
export interface AiCatalogItem {
  kind: AiProviderKind;
  label: string;
  /** null = modelo obrigatório (endpoint próprio). */
  defaultModel: string | null;
  /** Pede o campo "URL da API" (só super admin). */
  requiresBaseUrl: boolean;
  /** Aparece no formulário de chave própria do cliente. */
  tenantAllowed: boolean;
}

export interface AiPlatformSettings {
  platformEnabled: boolean;
  tenantKeysEnabled: boolean;
}

export interface AiPlatformProvider {
  id: string;
  kind: AiProviderKind;
  label: string;
  model: string;
  enabled: boolean;
  priority: number;
  dailyLimitPerTenant: number | null;
  hasKey: boolean;
  /** Só em `OPENAI_COMPATIBLE`; null nos demais. */
  baseUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAiPlatformProviderRequest {
  kind: AiProviderKind;
  label: string;
  model: string;
  apiKey: string;
  enabled?: boolean;
  priority?: number;
  dailyLimitPerTenant?: number | null;
  /** Obrigatória em `OPENAI_COMPATIBLE`; ignorada nos demais. */
  baseUrl?: string | null;
}

/** `apiKey` vazio ou ausente mantém a chave atual. */
export type UpdateAiPlatformProviderRequest = Partial<CreateAiPlatformProviderRequest>;

export interface AiProviderTestResult {
  ok: boolean;
  errorCode?: string;
}

export type AiMode = 'PLATFORM' | 'TENANT' | 'NONE';

export interface TenantAiCredential {
  kind: AiProviderKind;
  model: string;
  enabled: boolean;
  /** Contrato do orquestrador; a spec fala em `masked` — os dois são aceitos. */
  hasKey?: boolean;
  masked?: string | null;
}

export interface TenantAiStatus {
  mode: AiMode;
  tenantKeysAllowed: boolean;
  platformAvailable: boolean;
  credential: TenantAiCredential | null;
}

export interface UpsertTenantAiCredentialRequest {
  kind: AiProviderKind;
  model: string;
  apiKey?: string;
}

/** Grupo de que a sessão participa no WhatsApp. `conversationId` null = ainda sem conversa no chat. */
export interface SessionGroupItem {
  groupJid: string;
  title: string | null;
  avatarUrl: string | null;
  conversationId: string | null;
  /** A sessão pode postar; false = grupo só-admins ou canal só de leitura (serve só para monitorar). Ausente = true. */
  canPost?: boolean;
  /** Motivo de `canPost === false`. */
  postBlockedReason?: PostBlockedReason | null;
}

/** Por que a sessão não posta no grupo: só admins enviam (e ela não é) ou canal do Telegram sem permissão. */
export type PostBlockedReason = 'ADMINS_ONLY' | 'CHANNEL_READONLY';

/** Grupo etiquetado com a sessão de origem (o painel junta a busca de várias sessões). */
export interface SessionGroupWithSession extends SessionGroupItem {
  sessionId: string;
}

export interface SessionGroupsResponse {
  groups: SessionGroupItem[];
  /** WhatsApp não respondeu: só os grupos que o chat já conhece. */
  partial: boolean;
}

// ─── Monitoramento de grupos (docs/monitoramento-grupos.md) ─────────────────────

/** Configuração do monitoramento de UMA sessão. Minutos do dia em `America/Sao_Paulo`. */
export interface GroupMonitorSettings {
  enabled: boolean;
  /** 0..1440. start=0 e end=1440 = sem restrição; end < start = janela que cruza a meia-noite. */
  windowStartMinute: number;
  windowEndMinute: number;
  /** Dias de postagem (0 = domingo … 6 = sábado), ao menos um. API antiga não devolve: vale todos. */
  weekdays?: number[];
  /** Pausa entre envios (s), 60..3600, min ≤ max. */
  intervalMinSeconds: number;
  intervalMaxSeconds: number;
  /** Espera depois da captura antes do 1º envio (s), 0..7200. */
  startDelaySeconds: number;
  /** Validade da oferta sem cupom (min), 15..1440. */
  maxOfferAgeMinutes: number;
  /** Validade da oferta com cupom (min), 15..maxOfferAgeMinutes. */
  couponMaxAgeMinutes: number;
  mentionAll: boolean;
  /** Formato da foto em cada oferta criada pelo monitoramento. */
  imageMode: OfferImageMode;
  simulateTyping: boolean;
  /** 1..30. */
  typingSeconds: number;
  /** Texto enviado: original do grupo (links trocados), modelo fixo com dados do produto, ou IA. */
  textMode: MonitorTextMode;
  /** Só com `AI`; `STANDARD` = modelo fixo. */
  audience: OfferAudience;
  /** Captura só com link vira oferta montada mesmo em `ORIGINAL`. */
  enrichLinkOnly: boolean;
  /** Fora do horário de operação: true = captura e enfileira para a janela abrir; false = ignora. Padrão true. */
  captureOutsideWindow: boolean;
  /**
   * Troca a foto capturada pela foto oficial do produto (sem foto oficial, segue a capturada). Ausente na
   * resposta = opção oculta para quem pede (audiência): o painel não mostra nem envia.
   */
  useProductImage?: boolean;
}

/** `MEDIA` = foto com legenda; `LINK_PREVIEW` = texto com cartão de prévia do link. */
export type OfferImageMode = 'MEDIA' | 'LINK_PREVIEW';

export type MonitorTextMode = 'ORIGINAL' | 'TEMPLATE' | 'AI';

export interface MonitoredGroupItem {
  conversationId: string;
  groupJid: string;
  title: string | null;
  avatarUrl: string | null;
  /** Vazio = captura toda mensagem com link suportado. */
  keywords: string[];
}

export interface TakenBroadcastGroup {
  groupJid: string;
  /** Sessão dona do grupo (a que envia). */
  sessionId: string;
  /** Sessão do monitoramento que já usa o grupo como destino. */
  monitorSessionId: string;
}

export interface BroadcastGroupItem {
  conversationId: string;
  groupJid: string;
  /** Sessão que envia neste grupo (a do monitor, ou outra com `limits.crossSessionDispatch`). */
  sessionId: string;
  title: string | null;
  avatarUrl: string | null;
  position: number;
  /** null = desconhecido (sessão fora ou lista indisponível); false = envio bloqueado. Ausente = desconhecido. */
  canPost?: boolean | null;
  postBlockedReason?: PostBlockedReason | null;
}

/** Limite (null = ilimitado) de grupos num canal. */
export interface ChannelGroupLimits { monitoredGroups: number | null; broadcastGroups: number | null }
/** Uso de grupos num canal (tenant inteiro, todas as sessões). */
export interface ChannelGroupUsage { monitoredGroups: number; broadcastGroups: number }

export interface GroupMonitorConfigResponse {
  sessionId: string;
  /** Canal da sessão do monitor: os grupos monitorados contam nele. */
  channel: LimitChannel;
  settings: GroupMonitorSettings;
  monitoredGroups: MonitoredGroupItem[];
  broadcastGroups: BroadcastGroupItem[];
  /**
   * Limites do plano (todas as sessões do tenant somadas) por canal; null = ilimitado. Raiz =
   * WhatsApp (legado). `crossSessionDispatch` só vale para 2+ sessões do mesmo canal.
   */
  limits: ChannelGroupLimits & {
    mentionAllEnabled: boolean;
    crossSessionDispatch: boolean;
    /** Entitlement `enrich_link_only_enabled` (PRO/MAX). Ausente (API anterior) = travado. */
    enrichLinkOnlyEnabled?: boolean;
    /** Entitlement `capture_outside_window_enabled` (MAX). Ausente (API anterior) = travado. */
    captureOutsideWindowEnabled?: boolean;
    /** Entitlement `ai_rewrite_enabled` (PRO/MAX). Só `false` trava; ausente = liberado. */
    aiRewriteEnabled?: boolean;
    /** Entitlement `offer_clean_image_enabled` (PRO/MAX). Ausente quando a opção está oculta; `false` = selo de plano. */
    cleanImageEnabled?: boolean;
    whatsapp: ChannelGroupLimits;
    telegram: ChannelGroupLimits;
  };
  /** Uso atual no tenant (todas as sessões) por canal; raiz = WhatsApp (legado). */
  usage: ChannelGroupUsage & { whatsapp: ChannelGroupUsage; telegram: ChannelGroupUsage };
  /** Destinos (sessão + JID) dos monitoramentos de outras sessões: não podem entrar na lista deste. */
  takenBroadcastGroups?: TakenBroadcastGroup[];
  /** Só no GET: loja sem credencial (com captura recente) ou recusada. Save* não devolve. */
  credentialAlerts?: CredentialAlertItem[];
}

export interface CredentialAlertItem {
  provider: AffiliateProvider;
  /** RISK_NOT_ACCEPTED: marketplace com aviso de risco ainda não aceito na versão vigente. */
  kind: 'MISSING' | 'REJECTED' | 'RISK_NOT_ACCEPTED';
  /** `rejectedAt` (REJECTED); null em MISSING e RISK_NOT_ACCEPTED. */
  since: string | null;
  code: string | null;
}

export type SaveGroupMonitorSettingsRequest = GroupMonitorSettings & { sessionId: string };

export interface SaveMonitoredGroupsRequest {
  sessionId: string;
  groups: { groupJid: string; keywords: string[] }[];
}

/** Ordem do array = ordem de envio. */
export interface SaveBroadcastGroupsRequest {
  sessionId: string;
  /** Ordem = ordem de envio. `sessionId` ausente = a sessão do monitor. */
  groups: { groupJid: string; sessionId?: string | null }[];
}

export type CapturedOfferStatus = 'PENDING' | 'PROCESSING' | 'QUEUED' | 'SKIPPED' | 'FAILED';

/** Motivo de não ter ido para a fila (SKIPPED/FAILED). */
export type CapturedOfferReason =
  | 'NO_LINK'
  | 'UNSUPPORTED_MARKETPLACE'
  | 'CREDENTIAL_MISSING'
  | 'CREDENTIAL_REJECTED'
  | 'MARKETPLACE_PLAN_UNAVAILABLE'
  | 'MARKETPLACE_RISK_NOT_ACCEPTED'
  | 'LINK_RESOLVE_FAILED'
  | 'EXPIRED'
  | 'MONITOR_DISABLED'
  | 'NO_BROADCAST_GROUPS'
  | 'KEYWORD_MISMATCH'
  | 'INTERNAL_ERROR';

export interface CapturedOfferItem {
  id: string;
  status: CapturedOfferStatus;
  reason: CapturedOfferReason | null;
  marketplace: AffiliateProvider | null;
  sourceGroupTitle: string | null;
  sourceGroupAvatarUrl: string | null;
  /** Texto final (com o link do tenant) ou o original, se não processou. Até 280 caracteres. */
  textPreview: string;
  imageUrl: string | null;
  coupon: string | null;
  /** Link do tenant que vai no envio. */
  affiliateUrl: string | null;
  /** Oferta criada na fila de envio (QUEUED). */
  offerId: string | null;
  /** De onde saiu o texto enviado; null até processar. */
  textSource: MonitorTextMode | null;
  /** `AI_*` quando a IA foi pedida e o texto caiu no modelo. */
  aiErrorCode: string | null;
  /** Estado da oferta na fila: pausar/retomar/parar agem nela, em todos os grupos de disparo. */
  offerStatus: OfferStatus | null;
  /** Envios concluídos × total da oferta (0/0 sem oferta). */
  sentCount: number;
  totalCount: number;
  capturedAt: string;
  expiresAt: string | null;
  /** 1º envio previsto (QUEUED). */
  startsAt: string | null;
  /** Foto da mensagem não pôde ser usada: a oferta sai só com texto. */
  imageUnavailable: boolean;
}

export interface CapturedOffersResponse {
  items: CapturedOfferItem[];
  /** Cursor opaco da próxima página; null = fim. */
  nextCursor: string | null;
}

// ── Grupos de disparo (catálogo do tenant) ──────────────────────────────────────

/** Uso de um grupo de disparo: `generator`, `hunter` (destino do Caçador de Ofertas) ou `monitor:<sessionId>`. */
export type BroadcastGroupUse = 'generator' | 'hunter' | `monitor:${string}`;

/** Grupo de disparo distinto (sessão + grupo) do tenant, somando gerador e monitoramentos. Sem texto de mensagem. */
export interface BroadcastGroupCatalogItem {
  conversationId: string;
  /** Sessão que envia no grupo. */
  sessionId: string;
  channel: LimitChannel;
  title: string | null;
  avatarUrl: string | null;
  usedBy: BroadcastGroupUse[];
}

/** `GET /campaigns/broadcast-groups`: limite do plano (null = sem limite) × uso pela união, por canal. */
export interface BroadcastGroupsResponse {
  items: BroadcastGroupCatalogItem[];
  limits: Record<LimitChannel, { broadcastGroups: number | null }>;
  usage: Record<LimitChannel, { broadcastGroups: number }>;
}

// ── Assinatura (GET /subscription) ────────────────────────────────────────────

export type SubscriptionStatus = 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type SubscriptionPlanSlug = 'lite' | 'pro' | 'max';
export type SubscriptionLimitChannel = 'whatsapp' | 'telegram';
/** `count` = total atual; `daily` = uso de hoje; `feature` = recurso liga/desliga. */
export type SubscriptionLimitKind = 'count' | 'daily' | 'feature';

export interface SubscriptionLimitItem {
  /** Chave de `ENTITLEMENT_KEYS` na API. */
  key: string;
  channel: SubscriptionLimitChannel | null;
  kind: SubscriptionLimitKind;
  /** `feature` = null. */
  used: number | null;
  /** null = ilimitado. */
  limit: number | null;
  /** feature: valor; count/daily: `limit !== 0`. */
  enabled: boolean;
  /** Produto dono da chave; `null` = recurso da conta (sessões). Ausente (API antiga) = pela chave. */
  product?: string | null;
}

/** Produto com acesso (`GET /subscription` → `products[]`). Topo da resposta segue sendo Afiliados. */
export interface SubscriptionProductItem {
  product: string;
  /** Plano interno (`COPYSYNC_PRO`, `SAVER_PRO`, `WARMER_PRO`); null = sem plano conhecido. */
  planSlug: string | null;
  tier: SubscriptionPlanSlug | null;
  /** ISO; null = sem vencimento conhecido. */
  expiresAt: string | null;
  source: 'BILLING' | 'ADMIN' | null;
}

/** Contrato fixo em `.specs/features/subscription-page/spec.md` §Contrato. */
export interface SubscriptionResponse {
  tenantName: string;
  /** null = sem plano (ou slug fora do catálogo). */
  planSlug: SubscriptionPlanSlug | null;
  status: SubscriptionStatus;
  /** ISO. */
  suspendedAt: string | null;
  /** ISO; null = vencimento desconhecido (não mostrar). */
  expiresAt: string | null;
  limits: SubscriptionLimitItem[];
  /** Ausente (API antiga) = só Afiliados, dos campos do topo. */
  products?: SubscriptionProductItem[];
}
