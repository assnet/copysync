import { ENTITLEMENT_KEYS } from './entitlementKeys';

/**
 * Audiência por recurso (flag do admin em `/admin/plan-entitlements`, coluna "Só super admin"): `true` = só super
 * admin vê/usa; `false` = todo tenant com o entitlement (ou com o produto). Só as chaves daqui têm audiência: o caçador
 * (chave de entitlement), o Saver e o Aquecedor (`saver`, `warmer`: audiência de produto, não entitlement nem preset), as lojas Kabum, Magalu
 * e AliExpress (chave de entitlement da loja) e a foto oficial e a marca d'água própria das ofertas.
 * Persistida em `platform_settings["feature_audience"]` como `{ <chave>: boolean }`; chave nunca gravada = valor
 * inicial: env (`OFFER_HUNTER_AUDIENCE`, `SAVER_AUDIENCE`, `WARMER_AUDIENCE`) ou, nas lojas e nas chaves de imagem, `true` fixo (só super admin, sem env).
 */
export const SAVER_AUDIENCE_KEY = 'saver' as const;
export const WARMER_AUDIENCE_KEY = 'warmer' as const;
export const FEATURE_AUDIENCE_KEYS = [
  ENTITLEMENT_KEYS.OFFER_HUNTER_ENABLED,
  SAVER_AUDIENCE_KEY,
  WARMER_AUDIENCE_KEY,
  ENTITLEMENT_KEYS.MARKETPLACE_KABUM_ENABLED,
  ENTITLEMENT_KEYS.MARKETPLACE_MAGALU_ENABLED,
  ENTITLEMENT_KEYS.MARKETPLACE_ALIEXPRESS_ENABLED,
  ENTITLEMENT_KEYS.OFFER_CLEAN_IMAGE_ENABLED,
  ENTITLEMENT_KEYS.OFFER_WATERMARK_ENABLED,
] as const;
export type FeatureAudienceKey = (typeof FEATURE_AUDIENCE_KEYS)[number];
/** Só as chaves gravadas (ausente = valor inicial). */
export type FeatureAudienceSettings = Partial<Record<FeatureAudienceKey, boolean>>;

export function isFeatureAudienceKey(key: string): key is FeatureAudienceKey {
  return (FEATURE_AUDIENCE_KEYS as readonly string[]).includes(key);
}

/** JSON salvo → só chaves conhecidas com boolean de verdade (lixo/linha antiga = ausente). */
export function parseFeatureAudience(value: unknown): FeatureAudienceSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: FeatureAudienceSettings = {};
  for (const key of FEATURE_AUDIENCE_KEYS) {
    const v = (value as Record<string, unknown>)[key];
    if (typeof v === 'boolean') out[key] = v;
  }
  return out;
}
