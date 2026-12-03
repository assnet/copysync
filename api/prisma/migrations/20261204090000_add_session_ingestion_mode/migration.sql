-- Perfil da sessão: FULL (atual) ou WARMER (só aquecimento). Default constante: sem reescrita da tabela.
SET lock_timeout = '3s';
ALTER TABLE "sessions" ADD COLUMN "ingestionMode" TEXT NOT NULL DEFAULT 'FULL';
