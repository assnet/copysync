import fs from 'fs';
import path from 'path';
import { z } from 'zod';

/**
 * Segredos locais fora do git (`api/.env.local`): carregados antes do zod, sem sobrescrever o
 * que já veio do processo ou do `--env-file`. Teste nunca lê o arquivo — o setup é sintético.
 */
function loadLocalEnvFile(): void {
  const file = path.resolve(process.cwd(), '.env.local');
  if (process.env['NODE_ENV'] === 'test' || !fs.existsSync(file)) return;
  process.loadEnvFile(file);
}

loadLocalEnvFile();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  HOST: z.string().default('0.0.0.0'),

  DATABASE_URL: z.string().url('DATABASE_URL must be a valid connection URL'),
  DATABASE_CONNECT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  DATABASE_CONNECT_RETRY_DELAY_MS: z.coerce.number().int().positive().default(3_000),
  // Prazo (s) de leitura no socket do Postgres (`socket_timeout` na URL do Prisma). Ausente = como
  // hoje. Pré-requisito para mais de um processo: banco mudo devolve a conexão ao pool (F14)
  DATABASE_SOCKET_TIMEOUT_S: z.coerce.number().int().positive().optional(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  LOG_PRETTY: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),

  API_PREFIX: z.string().default('/api'),
  CORS_ORIGIN: z.string().default(''),
  STORAGE_PATH: z.string().default('./storage'),
  BAILEYS_SYNC_FULL_HISTORY: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  /** Trava manual da versão do WhatsApp Web (`2.3000.N`). Vazia = descoberta automática. Só emergência. */
  BAILEYS_WA_VERSION: z.string().optional(),
  /** Endpoint usado pelo teste de conectividade do proxy de marketplaces (devolve o IP de saída). */
  PROXY_TEST_URL: z.string().url().default('https://api.ipify.org?format=json'),
  SESSION_BOOTSTRAP_ON_STARTUP: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  SESSION_BOOTSTRAP_MAX_CONCURRENT: z.coerce.number().int().positive().default(1),
  // ── Telegram (engine `telegram`, conta de usuário via MTProto) ───────────
  // Desligado por padrão: liga só com credenciais de app do my.telegram.org (uma por
  // plataforma, nunca por tenant). Sem a flag, criar sessão Telegram responde 503 ENGINE_DISABLED.
  TELEGRAM_ENGINE_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Recuperação de posts de canal monitorado que o Telegram não empurrou (getChannelDifference,
  // só canais monitorados, ≥60 s por canal). Ligada por padrão; `false` desliga sem deploy.
  TELEGRAM_CHANNEL_CATCHUP_ENABLED: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),
  TELEGRAM_API_ID: z.coerce.number().int().positive().optional(),
  TELEGRAM_API_HASH: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  BAILEYS_AUTH_FLUSH_DEBOUNCE_MS: z.coerce.number().int().nonnegative().default(750),
  BAILEYS_AUTH_PERSIST_MAX_RETRIES: z.coerce.number().int().positive().default(3),
  BAILEYS_AUTH_PERSIST_RETRY_DELAY_MS: z.coerce.number().int().positive().default(1_000),

  // Reações: janela em que o adapter reconhece o eco da própria reação enviada.
  REACTION_ECHO_TTL_MS: z.coerce.number().int().positive().default(120_000),
  // Reações: limite de envio por sessão (janela deslizante de 1 minuto).
  REACTION_MAX_PER_MINUTE: z.coerce.number().int().positive().default(30),
  // Reações: intervalo mínimo entre dois envios na mesma mensagem (menor que o do painel).
  REACTION_MIN_INTERVAL_MS: z.coerce.number().int().nonnegative().default(700),

  // Mídia enviada: pasta das partes em upload. Sem valor, derivada de STORAGE_PATH (abaixo).
  MEDIA_UPLOAD_TMP_PATH: z.string().min(1).optional(),
  // Mídia enviada: tamanho de cada parte do upload (8 MiB).
  MEDIA_UPLOAD_CHUNK_BYTES: z.coerce.number().int().positive().default(8_388_608),
  // Mídia enviada: upload parado há mais que isso é apagado pela varredura.
  MEDIA_UPLOAD_TTL_MINUTES: z.coerce.number().int().positive().default(120),
  // Mídia enviada: uploads abertos por usuário (igual ao lote).
  MEDIA_UPLOAD_MAX_OPEN_PER_USER: z.coerce.number().int().positive().default(30),
  // Mídia enviada: sem padrão fixo — sem valor, relativos ao tamanho do disco (diskBudget).
  MEDIA_UPLOAD_MAX_OPEN_BYTES: z.coerce.number().int().positive().optional(),
  MEDIA_DISK_RESERVE_BYTES: z.coerce.number().int().nonnegative().optional(),
  // Mídia enviada: bytes abertos por usuário — sem valor, metade do teto de abertos acima.
  // Impede que um só usuário (de um só tenant) esgote a reserva de disco de todos.
  MEDIA_UPLOAD_MAX_OPEN_BYTES_PER_USER: z.coerce.number().int().positive().optional(),
  // Mídia enviada: partes (PUT) em andamento no processo e por usuário — cada uma segura até
  // um chunk em memória; sem vaga a parte volta 429 antes de o corpo ser lido.
  MEDIA_UPLOAD_MAX_CONCURRENT_PARTS: z.coerce.number().int().positive().default(8),
  MEDIA_UPLOAD_MAX_CONCURRENT_PARTS_PER_USER: z.coerce.number().int().positive().default(2),
  // Mídia enviada: folga mínima no /tmp para o processamento (256 MiB).
  MEDIA_TMP_RESERVE_BYTES: z.coerce.number().int().nonnegative().default(268_435_456),
  // Mídia enviada: limites por tipo, em decimal como os do WhatsApp.
  MEDIA_MAX_IMAGE_BYTES: z.coerce.number().int().positive().default(16_000_000),
  MEDIA_MAX_INLINE_VIDEO_BYTES: z.coerce.number().int().positive().default(180_000_000),
  MEDIA_MAX_DOCUMENT_BYTES: z.coerce.number().int().positive().default(180_000_000),
  MEDIA_MAX_VOICE_SECONDS: z.coerce.number().int().positive().default(900),
  MEDIA_MAX_FILES_PER_BATCH: z.coerce.number().int().positive().default(30),
  // Mídia enviada: fila de envio ao WhatsApp (total, por sessão e tamanho por sessão).
  MEDIA_SEND_CONCURRENCY: z.coerce.number().int().positive().default(2),
  MEDIA_SEND_PER_SESSION: z.coerce.number().int().positive().default(2),
  MEDIA_SEND_QUEUE_MAX_PER_SESSION: z.coerce.number().int().positive().default(100),
  // Mídia enviada: processos ffmpeg/ffprobe simultâneos.
  MEDIA_PROCESS_CONCURRENCY: z.coerce.number().int().positive().default(2),
  // Mídia enviada: ociosidade do socket no upload ao WhatsApp — não é tempo total.
  MEDIA_UPLOAD_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  // Prévia de link enviada: teto do upload da miniatura grande. Fica ABAIXO do timeout do
  // disparo de oferta (DISPATCH_SEND_TIMEOUT_MS = 60 s) para o envio cair na miniatura pequena
  // antes de o disparo virar SEND_TIMEOUT.
  LINK_PREVIEW_UPLOAD_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  // Mídia enviada: janela e teto do registro de eco da própria mídia.
  MEDIA_ECHO_TTL_MS: z.coerce.number().int().positive().default(3_600_000),
  MEDIA_ECHO_MAX_PER_SESSION: z.coerce.number().int().positive().default(200),
  // Mídia enviada: no boot, PENDING antigo vira FAILED. Desligado por padrão porque o
  // .env local aponta para o banco de produção — ligar só no ambiente que envia de fato.
  MEDIA_PENDING_RECOVERY_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Worker de envios do gerador de ofertas. Desligado por padrão: `.env` aponta para produção.
  // `true` só na Render ou com banco local.
  OFFER_DISPATCH_WORKER_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Processamento das ofertas capturadas pelo monitoramento de grupos (rede + fila de envio).
  // Desligado por padrão: `.env` aponta para produção. `true` só na Render ou com banco local.
  // Liga o listener de captura E o processamento no worker.
  GROUP_MONITORING_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Entrega A das filas: envio e capturas em slots independentes no mesmo timer de 2 s
  // (.specs/features/monitoring-queue-isolation). false = tick sequencial de hoje.
  OFFER_WORKER_INDEPENDENT_STAGES_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Entrega B: chamadas simultâneas ao sender de ofertas, entre sessões distintas (1–2). 1 = envio
  // serial de hoje. 2 exige OFFER_WORKER_INDEPENDENT_STAGES_ENABLED=true (validado na composição do
  // worker) e um único consumidor de ofertas (docs/arquitetura-escala.md §3.6).
  OFFER_DISPATCH_CONCURRENCY: z.coerce.number().int().min(1).max(2).default(1),
  // Entrega C das filas: claim de capturas pelo tenant menos recentemente atendido (turno
  // persistido em `tenants.monitoringClaimTurn`). false = FIFO global de hoje. Só ligar após a
  // migration e com todos os consumidores no mesmo modo.
  MONITORING_FAIR_CLAIM_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Gate da ingestão do chat por entitlement `chat_enabled` (entrega D). false = ingestão de hoje
  // para todos. true: tenant sem chat grava só o contato e baixa só imagem de grupo monitorado.
  CHAT_INGEST_ENTITLEMENT_GATE_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // ── Papel do processo (.specs/features/worker-role) ──────────────────────
  // `all` (default) = comportamento de hoje, sem Redis. `http`/`worker` exigem `REDIS_URL`
  // e `MEDIA_STORAGE_DRIVER=s3` com S3 completo (ver `processRoleIssues`). `all` ignora `REDIS_URL`.
  PROCESS_ROLE: z.enum(['http', 'worker', 'all']).default('all'),
  REDIS_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url('REDIS_URL must be a valid connection URL').optional(),
  ),
  // Jobs simultâneos por fila `engine-cmd-{workerId}`/`session-open` no worker (BullMQ).
  ENGINE_COMMAND_CONCURRENCY: z.coerce.number().int().positive().default(2),
  // Identidade deste processo no lease de sessão. Vazio = gerado por boot
  // (`host-pid-nonce8`, ver `workerIdentity.ts`); restart nunca herda o lease anterior.
  WORKER_ID: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || undefined : v),
    z.string().optional(),
  ),
  // ── Adoção por capacidade (.specs/features/session-adoption) ─────────────
  // Desligada por padrão: sem a flag nada muda. Liga só na Render (`api/.env` local = produção).
  WORKER_ADOPTION_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Teto de sessões com login concluído neste processo (QR lido/credencial salva). QR sem leitura não conta.
  WORKER_MAX_SESSIONS: z.coerce.number().int().positive().default(40),
  // Teto separado de logins em andamento (QR/código sem leitura) neste processo, para proteger a memória.
  WORKER_MAX_PENDING_LOGINS: z.coerce.number().int().positive().default(50),
  // Filtro de shard da adoção. Vazio = sem shard (`null`).
  WORKER_SHARD: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || undefined : v),
    z.string().optional(),
  ),
  MEDIA_PENDING_STALE_MINUTES: z.coerce.number().int().positive().default(60),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  FFPROBE_PATH: z.string().default('ffprobe'),

  // ── Object storage (S3/R2) ───────────────────────────────────────────────
  // Driver: 'local' (default, disco) ou 's3' (Cloudflare R2 / qualquer S3-compat).
  MEDIA_STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  S3_ENDPOINT: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),
  S3_BUCKET: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  S3_REGION: z.string().default('auto'),
  S3_ACCESS_KEY_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  S3_SECRET_ACCESS_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  // URL pública do bucket (CDN ou R2 public access). Ex: https://media.copysync.app
  S3_PUBLIC_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),

  // Credenciais de afiliado: chave AES-256 (32 bytes em base64), versão 1. Opcional — sem ela
  // só as rotas que cifram respondem 503. O tamanho é checado na SecretCipherFactory, não aqui:
  // typo no dashboard não pode derrubar a API inteira.
  CREDENTIALS_ENCRYPTION_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),

  // ── Billing & e-mail (hub integration) ────────────────────────────────────
  // Todas opcionais: ausentes = módulo desligado. Ver docs/arquitetura-central-billing.md.
  BILLING_HUB_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),
  BILLING_APPLICATION_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  BILLING_APPLICATION_SECRET: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  // Segredo anterior aceito só durante a rotação do segredo na central; remover depois da troca
  BILLING_APPLICATION_SECRET_PREVIOUS: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  BILLING_HMAC_TOLERANCE_SECONDS: z.coerce.number().int().positive().default(300),
  BILLING_RECONCILE_INTERVAL_MS: z.coerce.number().int().positive().default(3_600_000),
  BILLING_RECONCILE_LEASE_TTL_MS: z.coerce.number().int().positive().default(600_000),
  // Tenants por passada (rodízio por `billingReconciledAt`) e timeout do GET à central.
  // Pior caso da passada ≈ lote × timeout: manter abaixo do TTL do lease (100 × 5 s < 10 min).
  BILLING_RECONCILE_BATCH_SIZE: z.coerce.number().int().min(1).max(1000).default(100),
  BILLING_RECONCILE_HTTP_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(5_000),
  // Tolerância após o vencimento (banco retenta a cobrança): ACTIVE/TRIAL/PAYMENT_FAILED/EXPIRED seguem com acesso
  // até expiresAt + N h. Não vale para cancelamento/estorno. Ver docs/arquitetura-central-billing.md.
  BILLING_GRACE_HOURS: z.coerce.number().int().min(0).max(168).default(24),

  EMAIL_SENDER: z.enum(['noop', 'smtp', 'hub']).default('noop'),
  EMAIL_SMTP_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  EMAIL_FROM: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  // E-mail transacional pela central (EMAIL_SENDER=hub): POST {HUB_API_URL}/integrations/email/send, assinatura M2M.
  // Segredo só aqui (env da Render); nunca logar. Ver docs/arquitetura-central-billing.md §E-mail.
  HUB_API_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),
  HUB_APPLICATION_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  HUB_M2M_SECRET: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  PANEL_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),

  // ── Acesso por produto (docs/acesso-por-produto.md) ───────────────
  // Governa só os produtos legados (Afiliados/Chat): off (padrão) = não consulta; log = consulta e
  // registra would_block; enforce = 403 PRODUCT_UNAVAILABLE. Produto novo é sempre exigido.
  PRODUCT_ACCESS_GATE_MODE: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toLowerCase() || undefined : v),
    z.enum(['off', 'log', 'enforce']).default('off'),
  ),

  // ── Proteção do login (docs/seguranca-login.md) ───────────────────
  // off = sem guarda; monitor (padrão) = grava + bloqueio 429; enforce = + Turnstile + código por e-mail.
  LOGIN_GUARD_MODE: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toLowerCase() || undefined : v),
    z.enum(['off', 'monitor', 'enforce']).default('monitor'),
  ),
  // Código por e-mail no login suspeito (só em enforce). on|off; padrão off.
  LOGIN_EMAIL_OTP: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
    z.string().optional().transform((v) => v === 'on' || v === 'true'),
  ),
  // Site key pública do widget: o painel lê em GET /auth/login/config. Turnstile só é exigido com o par.
  TURNSTILE_SITE_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  TURNSTILE_SECRET_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),

  // ── Extension bridge ──────────────────────────────────────────────
  EXTENSION_ORIGINS: z.string().default(''),
  HUB_EVENTS_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  HUB_EVENTS_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),
  HUB_EVENTS_APPLICATION_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  HUB_EVENTS_SECRET: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  ML_ACCOUNT_HMAC_KEYS: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),

  // ── Rodízio de links (.specs/features/link-rotation/design.md §4.5) ──────────
  // Segredos com ≥ 32 caracteres. Em produção NÃO derrubam o boot quando ausentes/curtos
  // (a Render quebraria até alguém criar a variável): o recurso fica desligado
  // (`isLinkRotationConfigured()` false) e o boot loga aviso. Fora de produção, valor
  // sintético fixo. Ver `resolveLinkRotationSecret`.
  LINK_CLICK_SALT: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  LINK_PROBE_SECRET: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  // Job de contagem de membros dos grupos. Desligado por padrão: `.env` aponta para produção.
  // `true` só na Render ou com banco local.
  LINK_ROTATION_MEMBER_SYNC_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // ── Saver: extração de membros de grupo em segundo plano (.specs/features/saver, T14) ──
  // Desligado por padrão: `.env` aponta para produção (escreve no banco e lê grupos no WhatsApp).
  // `true` só na Render (worker/all) ou com banco local.
  SAVER_EXTRACTION_WORKER_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // ── Métricas de recursos (.specs/features/monitoring-queue-isolation, entrega E) ──
  // Sampler de 60 s só em worker/all. Desligado por padrão; liga só na Render após RENDER_API_KEY.
  OPS_METRICS_SAMPLER_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Chave da Render Metrics API: só na Render, nunca exposta ao painel nem logada.
  RENDER_API_KEY: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || undefined : v),
    z.string().optional(),
  ),
  // IDs `srv-`/`dpg-` separados por vírgula (API, worker, Postgres).
  RENDER_RESOURCE_IDS: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || undefined : v),
    z.string().optional(),
  ),
  // ── Escalador de workers (.specs/features/worker-scaling, WSCALE-11) ─────
  // Desligado por padrão. Liga só na Render, nos serviços `http` (rotas) e `worker` (job), junto de
  // RENDER_API_KEY e WORKER_SCALER_SERVICE_ID. Sem as três o estado é `not_configured` e nada sai.
  WORKER_SCALER_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Id do serviço worker na Render (`srv-...`). Nunca devolvido completo pela API nem logado.
  // Formato conferido no escalador (inválido = ausente): erro de digitação nunca derruba o boot.
  WORKER_SCALER_SERVICE_ID: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || undefined : v),
    z.string().optional(),
  ),
  // ── Caçador de Ofertas (.specs/features/offer-hunter) ───────────────────
  // Só VALOR INICIAL da audiência (chave nunca gravada): quem decide é a flag "Só super admin" em
  // /admin/plan-entitlements (`platform_settings.feature_audience`). Não ler em código novo.
  OFFER_HUNTER_AUDIENCE: z.enum(['super_admin', 'entitled']).default('super_admin'),
  // ── Saver (.specs/features/saver, SAVER-47) ─────────────────────────────
  // Só VALOR INICIAL da audiência do produto (chave `saver` nunca gravada); depois manda a flag
  // "Só super admin" em /admin/plan-entitlements. Não ler em código novo.
  SAVER_AUDIENCE: z.enum(['super_admin', 'entitled']).default('super_admin'),
  // ── Aquecedor de Chip (.specs/features/chip-warmer, WARM-04/05) ─────────
  // Só VALOR INICIAL da audiência do produto (chave `warmer` nunca gravada); depois manda a flag
  // "Só super admin" em /admin/plan-entitlements. Não ler em código novo.
  WARMER_AUDIENCE: z.enum(['super_admin', 'entitled']).default('super_admin'),
  // Motor que planeja e envia as trocas. Ligar no `worker` (roda os jobs) E no `http` (não roda nada; só informa
  // `engine.jobsEnabled` na visão geral do admin). Desligado por padrão: `.env` aponta para produção (escreve no banco
  // e envia mensagem real). `true` só na Render.
  WARMER_ENGINE_JOB_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // Job que roda as caçadas agendadas, só em worker/all. Desligado por padrão; liga só na Render.
  OFFER_HUNTER_JOB_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // ── Uso dos recursos (.specs/features/usage-metrics, P2) ───────────────
  // Job de consolidação diária do uso (`feature_usage_daily`), só em worker/all. Desligado por padrão; liga só na Render.
  FEATURE_USAGE_ROLLUP_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  // ── Custos da infraestrutura (.specs/features/infra-costs, COST-09) ─────
  // `api=srv-…,worker=srv-…,redis=red-…,postgres=dpg-…,static=srv-…`, só no `worker`. Parse em
  // `infraCostRenderResources.ts` (entrada inválida ignorada com warn sem o id). Nunca logado nem devolvido.
  // Job horário de snapshot dos custos (COST-09/10), só em worker/all. Desligado por padrão; liga só na Render.
  INFRA_COST_SNAPSHOT_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  INFRA_COST_RENDER_RESOURCES: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || undefined : v),
    z.string().optional(),
  ),
  // Limite de RAM do container (MB): fallback do alerta de RSS quando a Render não dá o limite.
  OPS_MEMORY_LIMIT_MB: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() || undefined : v),
    z.coerce.number().int().positive().optional(),
  ),
});

export const LINK_ROTATION_SECRET_MIN_LENGTH = 32;

/**
 * Segredo do rodízio de links já resolvido. Produção: só o valor configurado com tamanho
 * mínimo, senão `undefined` (recurso desligado). Dev/test: o valor válido ou `devDefault`.
 */
export function resolveLinkRotationSecret(
  value: string | undefined,
  nodeEnv: 'development' | 'production' | 'test',
  devDefault: string,
): string | undefined {
  const valid = value && value.length >= LINK_ROTATION_SECRET_MIN_LENGTH ? value : undefined;
  if (nodeEnv === 'production') return valid;
  return valid ?? devDefault;
}

/**
 * Teto de ids de eco guardados por sessão — derivado, nunca configurado à parte.
 *
 * Se fosse menor que o que pode estar em voo, descartar o mais antigo tiraria a marca de
 * um eco legítimo. O limite de envio garante no máximo REACTION_MAX_PER_MINUTE por minuto;
 * o fator 2 cobre a folga entre a janela deslizante do limite e o TTL.
 */
function reactionEchoCap(e: z.infer<typeof envSchema>): number {
  return e.REACTION_MAX_PER_MINUTE * Math.ceil(e.REACTION_ECHO_TTL_MS / 60_000) * 2;
}

/**
 * Pasta das partes em upload — irmã de STORAGE_PATH quando não configurada.
 *
 * Mesmo disco (a promoção para a pasta de mídia é um `rename` atômico) e **fora** da raiz
 * estática, que serviria o upload incompleto. Na Render: `/var/data/media-uploads`; em
 * desenvolvimento, `api/media-uploads`.
 */
function mediaUploadTmpPath(e: z.infer<typeof envSchema>): string {
  return e.MEDIA_UPLOAD_TMP_PATH ?? path.join(path.dirname(e.STORAGE_PATH), 'media-uploads');
}

type RawEnv = z.infer<typeof envSchema>;

const ROLE_S3_KEYS = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const;

/**
 * Pré-requisitos dos papéis separados (pura). `all` nunca falha: o default não muda nada.
 * `http`/`worker` sem Redis não trocam comandos/eventos; com disco local o arquivo gravado
 * por um processo não existe no outro (decisão D9).
 */
export function processRoleIssues(
  e: Pick<RawEnv, 'PROCESS_ROLE' | 'REDIS_URL' | 'MEDIA_STORAGE_DRIVER' | (typeof ROLE_S3_KEYS)[number]>,
): { path: string; message: string }[] {
  if (e.PROCESS_ROLE === 'all') return [];
  const issues: { path: string; message: string }[] = [];
  if (!e.REDIS_URL) {
    issues.push({ path: 'REDIS_URL', message: `PROCESS_ROLE=${e.PROCESS_ROLE} requires REDIS_URL` });
  }
  if (e.MEDIA_STORAGE_DRIVER !== 's3') {
    issues.push({
      path: 'MEDIA_STORAGE_DRIVER',
      message: `PROCESS_ROLE=${e.PROCESS_ROLE} requires MEDIA_STORAGE_DRIVER=s3 (got ${e.MEDIA_STORAGE_DRIVER})`,
    });
  } else {
    // Os campos que tornam `S3_ENABLED` verdadeiro: sem eles a composição do papel cairia depois.
    for (const key of ROLE_S3_KEYS) {
      if (!e[key]) issues.push({ path: key, message: `PROCESS_ROLE=${e.PROCESS_ROLE} requires ${key}` });
    }
  }
  return issues;
}

const envWithDerivedSchema = envSchema.superRefine((e, ctx) => {
  for (const issue of processRoleIssues(e)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [issue.path], message: issue.message });
  }
}).transform((e) => ({
  ...e,
  REACTION_ECHO_MAX_PER_SESSION: reactionEchoCap(e),
  MEDIA_UPLOAD_TMP_PATH: mediaUploadTmpPath(e),
  BILLING_ENABLED: !!(e.BILLING_HUB_URL && e.BILLING_APPLICATION_KEY && e.BILLING_APPLICATION_SECRET),
  S3_ENABLED: e.MEDIA_STORAGE_DRIVER === 's3' && !!e.S3_ENDPOINT && !!e.S3_BUCKET && !!e.S3_ACCESS_KEY_ID && !!e.S3_SECRET_ACCESS_KEY,
  PANEL_ORIGIN: e.PANEL_URL ? new URL(e.PANEL_URL).origin : undefined,
  EXTENSION_ORIGINS_LIST: e.EXTENSION_ORIGINS
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean),
  HUB_EMAIL_CONFIGURED: !!(e.HUB_API_URL && e.HUB_APPLICATION_KEY && e.HUB_M2M_SECRET),
  HUB_EVENTS_CONFIGURED: !!(e.HUB_EVENTS_URL && e.HUB_EVENTS_APPLICATION_KEY && e.HUB_EVENTS_SECRET),
  ...linkRotationSecrets(e),
}));

function linkRotationSecrets(e: z.infer<typeof envSchema>) {
  const LINK_CLICK_SALT = resolveLinkRotationSecret(e.LINK_CLICK_SALT, e.NODE_ENV, 'dev-only-link-click-salt-not-for-production');
  const LINK_PROBE_SECRET = resolveLinkRotationSecret(e.LINK_PROBE_SECRET, e.NODE_ENV, 'dev-only-link-probe-secret-not-for-production');
  return { LINK_CLICK_SALT, LINK_PROBE_SECRET, LINK_ROTATION_CONFIGURED: !!(LINK_CLICK_SALT && LINK_PROBE_SECRET) };
}

export type Env = z.infer<typeof envWithDerivedSchema>;

/**
 * `EMAIL_SENDER=hub` monta links do e-mail com `PANEL_URL`; a central só aceita URL absoluta https.
 * Devolve o problema (texto para log) ou `null`. Pura: o boot de produção lança com ela.
 */
export function hubEmailPanelUrlIssue(e: { EMAIL_SENDER: string; PANEL_URL?: string; HUB_API_URL?: string }): string | null {
  if (e.EMAIL_SENDER !== 'hub') return null;
  if (!e.PANEL_URL) return 'EMAIL_SENDER=hub requires PANEL_URL (absolute https) to build email links';
  if (new URL(e.PANEL_URL).protocol !== 'https:') return 'EMAIL_SENDER=hub requires PANEL_URL with https';
  if (e.HUB_API_URL && new URL(e.HUB_API_URL).protocol !== 'https:') return 'EMAIL_SENDER=hub requires HUB_API_URL with https';
  return null;
}

/** Valida um conjunto de variáveis sem efeito colateral (o `env` do processo usa a mesma). */
export function parseEnv(source: NodeJS.ProcessEnv) {
  return envWithDerivedSchema.safeParse(source);
}

function loadEnv(): Env {
  const result = parseEnv(process.env);

  if (!result.success) {
    const formatted = result.error.errors
      .map((e) => `  [${e.path.join('.')}] ${e.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${formatted}`);
  }

  const data = result.data;

  if (data.NODE_ENV === 'production') {
    // Falha cedo: sem isso todo e-mail sairia com link relativo e a central devolveria 400
    const emailIssue = hubEmailPanelUrlIssue(data);
    if (emailIssue) throw new Error(`Invalid environment variables:\n  [PANEL_URL] ${emailIssue}`);
    const missing: string[] = [];
    if (!data.PANEL_URL) missing.push('PANEL_URL');
    if (!data.CORS_ORIGIN || data.CORS_ORIGIN.trim() === '' || data.CORS_ORIGIN.trim() === '*') missing.push('CORS_ORIGIN (explicit, not empty/*)');
    if (missing.length > 0) {
      console.warn(`[env] WARN: production without ${missing.join(', ')} — CORS will reject all origins until configured`);
    }
    if (!data.LINK_ROTATION_CONFIGURED) {
      console.warn(
        `[env] WARN: LINK_CLICK_SALT/LINK_PROBE_SECRET missing or shorter than ${LINK_ROTATION_SECRET_MIN_LENGTH} chars — link rotation disabled`,
      );
    }
  }

  return data;
}

export const env = loadEnv();

/** Segredos do rodízio de links presentes: rotas públicas/admin do recurso só operam com true. */
export function isLinkRotationConfigured(): boolean {
  return env.LINK_ROTATION_CONFIGURED;
}
