-- Perfil da sessão: FULL (atual) ou WARMER (só aquecimento). Default constante: sem reescrita da tabela.
-- Espera curta para não enfileirar o tráfego de "sessions", com nova tentativa AQUI: se a migration falhar, o Prisma a
-- marca como falha e recusa todo boot seguinte (P3009), então o retry do boot não serve. Até ~50 s.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '3s', true);
  FOR attempt IN 1..10 LOOP
    BEGIN
      ALTER TABLE "sessions" ADD COLUMN "ingestionMode" TEXT NOT NULL DEFAULT 'FULL';
      EXIT;
    EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
      IF attempt = 10 THEN RAISE; END IF;
      PERFORM pg_sleep(2);
    END;
  END LOOP;
END $$;
