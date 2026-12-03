-- Data migration: presets dos planos do Aquecedor (espelho de WARMER_PLAN_PRESETS em tenants/domain/planPresets.ts).
-- Sessões 0 explícitas (ausente = ilimitado); `warmer_extra_numbers` é por tenant e nunca entra em preset.
-- ON CONFLICT DO NOTHING: reexecução não desfaz ajuste. Nenhum tenant tem plano do Aquecedor ainda (acesso por
-- produto em tenant_products), então não há cópia para tenant_entitlements.
INSERT INTO "plan_entitlement_presets" ("id", "planSlug", "key", "value")
VALUES
  (gen_random_uuid()::text, 'WARMER_LITE', 'whatsapp_sessions', '0'),
  (gen_random_uuid()::text, 'WARMER_LITE', 'telegram_sessions', '0'),
  (gen_random_uuid()::text, 'WARMER_LITE', 'warmer_numbers', '1'),
  (gen_random_uuid()::text, 'WARMER_PRO', 'whatsapp_sessions', '0'),
  (gen_random_uuid()::text, 'WARMER_PRO', 'telegram_sessions', '0'),
  (gen_random_uuid()::text, 'WARMER_PRO', 'warmer_numbers', '5'),
  (gen_random_uuid()::text, 'WARMER_MAX', 'whatsapp_sessions', '0'),
  (gen_random_uuid()::text, 'WARMER_MAX', 'telegram_sessions', '0'),
  (gen_random_uuid()::text, 'WARMER_MAX', 'warmer_numbers', '15')
ON CONFLICT ("planSlug", "key") DO NOTHING;
