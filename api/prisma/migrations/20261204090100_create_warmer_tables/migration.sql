-- Tabelas do Aquecedor de chip (design em .specs/features/chip-warmer/design.md §4).

-- CreateTable
CREATE TABLE "warmer_numbers" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "dedicated" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "pauseReason" TEXT,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activeDays" INTEGER NOT NULL DEFAULT 0,
    "lastActiveDayKey" VARCHAR(10),
    "nextPlanAt" TIMESTAMP(3),
    "dialoguesInitiated" INTEGER NOT NULL DEFAULT 0,
    "breakerState" TEXT NOT NULL DEFAULT 'CLOSED',
    "breakerUntil" TIMESTAMP(3),
    "breakerReason" TEXT,
    "breakerOpenedAt" TIMESTAMP(3),
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "healthScore" INTEGER,
    "healthAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warmer_numbers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_pairs" (
    "id" TEXT NOT NULL,
    "lowNumberId" TEXT NOT NULL,
    "highNumberId" TEXT NOT NULL,
    "dialogues" INTEGER NOT NULL DEFAULT 0,
    "lastDialogueAt" TIMESTAMP(3),

    CONSTRAINT "warmer_pairs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_dialogues" (
    "id" TEXT NOT NULL,
    "pairId" TEXT NOT NULL,
    "initiatorId" TEXT NOT NULL,
    "responderId" TEXT NOT NULL,
    "strategy" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "scriptId" TEXT,
    "turns" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "abortReason" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "warmer_dialogues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_messages" (
    "id" TEXT NOT NULL,
    "dialogueId" TEXT NOT NULL,
    "turn" INTEGER NOT NULL,
    "senderId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "senderSessionId" TEXT NOT NULL,
    "recipientSessionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT,
    "mediaAssetId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "dueAt" TIMESTAMP(3),
    "typingMs" INTEGER NOT NULL DEFAULT 0,
    "claimToken" TEXT,
    "claimedAt" TIMESTAMP(3),
    "externalMessageId" TEXT,
    "inboundExternalId" TEXT,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "readDueAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warmer_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_number_daily" (
    "numberId" TEXT NOT NULL,
    "dayKey" VARCHAR(10) NOT NULL,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "received" INTEGER NOT NULL DEFAULT 0,
    "delivered" INTEGER NOT NULL DEFAULT 0,
    "read" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "rateLimited" INTEGER NOT NULL DEFAULT 0,
    "disconnects" INTEGER NOT NULL DEFAULT 0,
    "newPartners" INTEGER NOT NULL DEFAULT 0,
    "healthScore" INTEGER,

    CONSTRAINT "warmer_number_daily_pkey" PRIMARY KEY ("numberId","dayKey")
);

-- CreateTable
CREATE TABLE "warmer_scripts" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "turns" JSONB NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warmer_scripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_media_assets" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warmer_media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_term_acceptances" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "noticeVersion" TEXT NOT NULL,
    "acceptedByUserId" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warmer_term_acceptances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_notifications" (
    "id" TEXT NOT NULL,
    "numberId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warmer_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warmer_restriction_events" (
    "id" TEXT NOT NULL,
    "numberId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "signal" TEXT NOT NULL,
    "evidence" JSONB NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "resolvedByUserId" TEXT,
    "resolution" TEXT,

    CONSTRAINT "warmer_restriction_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "warmer_numbers_sessionId_key" ON "warmer_numbers"("sessionId");

-- CreateIndex
CREATE INDEX "warmer_numbers_status_nextPlanAt_idx" ON "warmer_numbers"("status", "nextPlanAt");

-- CreateIndex
CREATE INDEX "warmer_numbers_tenantId_status_idx" ON "warmer_numbers"("tenantId", "status");

-- CreateIndex
CREATE INDEX "warmer_numbers_enrolledAt_id_idx" ON "warmer_numbers"("enrolledAt", "id");

-- CreateIndex
CREATE INDEX "warmer_pairs_highNumberId_idx" ON "warmer_pairs"("highNumberId");

-- CreateIndex
CREATE UNIQUE INDEX "warmer_pairs_lowNumberId_highNumberId_key" ON "warmer_pairs"("lowNumberId", "highNumberId");

-- CreateIndex
CREATE INDEX "warmer_dialogues_status_startedAt_idx" ON "warmer_dialogues"("status", "startedAt");

-- CreateIndex
CREATE INDEX "warmer_dialogues_startedAt_id_idx" ON "warmer_dialogues"("startedAt", "id");

-- CreateIndex
CREATE INDEX "warmer_dialogues_pairId_startedAt_idx" ON "warmer_dialogues"("pairId", "startedAt");

-- CreateIndex
CREATE INDEX "warmer_dialogues_initiatorId_startedAt_idx" ON "warmer_dialogues"("initiatorId", "startedAt");

-- CreateIndex
CREATE INDEX "warmer_dialogues_responderId_startedAt_idx" ON "warmer_dialogues"("responderId", "startedAt");

-- CreateIndex
CREATE INDEX "warmer_messages_status_dueAt_idx" ON "warmer_messages"("status", "dueAt");

-- CreateIndex
CREATE INDEX "warmer_messages_recipientSessionId_readDueAt_idx" ON "warmer_messages"("recipientSessionId", "readDueAt");

-- CreateIndex
CREATE INDEX "warmer_messages_externalMessageId_idx" ON "warmer_messages"("externalMessageId");

-- CreateIndex
CREATE INDEX "warmer_messages_inboundExternalId_idx" ON "warmer_messages"("inboundExternalId");

-- CreateIndex
CREATE INDEX "warmer_messages_sentAt_idx" ON "warmer_messages"("sentAt");

-- CreateIndex
CREATE INDEX "warmer_messages_senderId_sentAt_idx" ON "warmer_messages"("senderId", "sentAt");

-- CreateIndex
CREATE INDEX "warmer_messages_recipientId_sentAt_idx" ON "warmer_messages"("recipientId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "warmer_messages_dialogueId_turn_key" ON "warmer_messages"("dialogueId", "turn");

-- CreateIndex
CREATE INDEX "warmer_number_daily_dayKey_idx" ON "warmer_number_daily"("dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "warmer_media_assets_sha256_key" ON "warmer_media_assets"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "warmer_term_acceptances_tenantId_noticeVersion_key" ON "warmer_term_acceptances"("tenantId", "noticeVersion");

-- CreateIndex
CREATE INDEX "warmer_notifications_numberId_kind_audience_sentAt_idx" ON "warmer_notifications"("numberId", "kind", "audience", "sentAt");

-- CreateIndex
CREATE INDEX "warmer_restriction_events_numberId_detectedAt_idx" ON "warmer_restriction_events"("numberId", "detectedAt");

-- CreateIndex
CREATE INDEX "warmer_restriction_events_detectedAt_id_idx" ON "warmer_restriction_events"("detectedAt", "id");

-- CreateIndex
CREATE INDEX "warmer_restriction_events_resolvedAt_idx" ON "warmer_restriction_events"("resolvedAt");

-- CreateIndex
CREATE INDEX "warmer_restriction_events_tenantId_idx" ON "warmer_restriction_events"("tenantId");

-- As FKs travam "tenants"/"sessions" contra escrita. A trava é pedida antes, com espera curta e nova tentativa aqui
-- (migration que falha bloqueia todo boot seguinte: P3009); depois dela as FKs não esperam. Até ~50 s.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '3s', true);
  FOR attempt IN 1..10 LOOP
    BEGIN
      LOCK TABLE "tenants", "sessions" IN SHARE ROW EXCLUSIVE MODE;
      EXIT;
    EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
      IF attempt = 10 THEN RAISE; END IF;
      PERFORM pg_sleep(2);
    END;
  END LOOP;
END $$;

-- AddForeignKey
ALTER TABLE "warmer_numbers" ADD CONSTRAINT "warmer_numbers_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_numbers" ADD CONSTRAINT "warmer_numbers_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_pairs" ADD CONSTRAINT "warmer_pairs_lowNumberId_fkey" FOREIGN KEY ("lowNumberId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_pairs" ADD CONSTRAINT "warmer_pairs_highNumberId_fkey" FOREIGN KEY ("highNumberId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_dialogues" ADD CONSTRAINT "warmer_dialogues_pairId_fkey" FOREIGN KEY ("pairId") REFERENCES "warmer_pairs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_dialogues" ADD CONSTRAINT "warmer_dialogues_initiatorId_fkey" FOREIGN KEY ("initiatorId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_dialogues" ADD CONSTRAINT "warmer_dialogues_responderId_fkey" FOREIGN KEY ("responderId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_dialogues" ADD CONSTRAINT "warmer_dialogues_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "warmer_scripts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_messages" ADD CONSTRAINT "warmer_messages_dialogueId_fkey" FOREIGN KEY ("dialogueId") REFERENCES "warmer_dialogues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_messages" ADD CONSTRAINT "warmer_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_messages" ADD CONSTRAINT "warmer_messages_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_messages" ADD CONSTRAINT "warmer_messages_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "warmer_media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_number_daily" ADD CONSTRAINT "warmer_number_daily_numberId_fkey" FOREIGN KEY ("numberId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_term_acceptances" ADD CONSTRAINT "warmer_term_acceptances_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_notifications" ADD CONSTRAINT "warmer_notifications_numberId_fkey" FOREIGN KEY ("numberId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_restriction_events" ADD CONSTRAINT "warmer_restriction_events_numberId_fkey" FOREIGN KEY ("numberId") REFERENCES "warmer_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warmer_restriction_events" ADD CONSTRAINT "warmer_restriction_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Índices únicos parciais (o Prisma 5 não declara): travas de concorrência do motor.
-- Mesmo telefone só uma vez entre os não removidos, em qualquer conta.
CREATE UNIQUE INDEX "warmer_numbers_phone_enrolled_key" ON "warmer_numbers"("phone") WHERE "status" <> 'REMOVED';
-- Um turno em envio por número.
CREATE UNIQUE INDEX "warmer_messages_sender_sending_key" ON "warmer_messages"("senderId") WHERE "status" = 'SENDING';
-- Uma conversa em andamento por lado (o cruzamento iniciador × destinatário é garantido pela trava dos números).
CREATE UNIQUE INDEX "warmer_dialogues_initiator_running_key" ON "warmer_dialogues"("initiatorId") WHERE "status" = 'RUNNING';
CREATE UNIQUE INDEX "warmer_dialogues_responder_running_key" ON "warmer_dialogues"("responderId") WHERE "status" = 'RUNNING';
-- Uma restrição aberta por número.
CREATE UNIQUE INDEX "warmer_restriction_events_open_key" ON "warmer_restriction_events"("numberId") WHERE "resolvedAt" IS NULL;
