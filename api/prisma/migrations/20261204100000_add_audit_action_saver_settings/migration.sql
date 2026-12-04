-- Saver: gravação da configuração do motor pelo super admin (`platform_settings.saver_engine`).
-- Só inclusão de valor no enum; nenhuma linha é tocada.
ALTER TYPE "AuditAction" ADD VALUE 'SAVER_SETTINGS_UPDATED';
