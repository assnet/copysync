-- Links de redirecionamento dos checkouts do Aquecedor (vitrine /warmer/plans → /redirect/warmer-<tier>-<mensal|anual>).
-- Só acrescenta: slug já existente fica como está (ON CONFLICT DO NOTHING), inclusive destino, contagem e status.
-- Destino editável depois em Plataforma → Links de redirecionamento (docs/redirect-links.md).
INSERT INTO "redirect_links" ("id", "slug", "urlA", "urlB", "percentA", "isActive", "hitsA", "hitsB", "note", "createdAt", "updatedAt")
VALUES
  ('rl_warmer_lite_mensal', 'warmer-lite-mensal', 'https://pay.cakto.com.br/3smabkn', NULL, 100, true, 0, 0, 'Checkout CopySync Aquecedor LITE Mensal (vitrine /warmer/plans)', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rl_warmer_lite_anual', 'warmer-lite-anual', 'https://pay.cakto.com.br/337bmv9', NULL, 100, true, 0, 0, 'Checkout CopySync Aquecedor LITE Anual (vitrine /warmer/plans)', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rl_warmer_pro_mensal', 'warmer-pro-mensal', 'https://pay.cakto.com.br/jqth5za', NULL, 100, true, 0, 0, 'Checkout CopySync Aquecedor PRO Mensal (vitrine /warmer/plans)', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rl_warmer_pro_anual', 'warmer-pro-anual', 'https://pay.cakto.com.br/dc5npkr', NULL, 100, true, 0, 0, 'Checkout CopySync Aquecedor PRO Anual (vitrine /warmer/plans)', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rl_warmer_max_mensal', 'warmer-max-mensal', 'https://pay.cakto.com.br/o7ztfta', NULL, 100, true, 0, 0, 'Checkout CopySync Aquecedor MAX Mensal (vitrine /warmer/plans)', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rl_warmer_max_anual', 'warmer-max-anual', 'https://pay.cakto.com.br/qaik7b7', NULL, 100, true, 0, 0, 'Checkout CopySync Aquecedor MAX Anual (vitrine /warmer/plans)', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
