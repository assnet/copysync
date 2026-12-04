import { ENTITLEMENT_KEYS, type EntitlementKey } from './entitlementKeys';
import type { ProductKey } from './services/resolveProductAccess';

/**
 * Tipo do valor de uma chave editável. `integer` = inteiro em [min, max] (inclusive). `allowUnlimited` = a chave
 * também aceita `null` (JSON null explícito = ilimitado, regra do Saver); sem ele a rota admin recusa `null`.
 */
export type AdminEntitlementValueType =
  | { kind: 'boolean' }
  | { kind: 'integer'; min: number; max: number; allowUnlimited?: true };

/** Valor gravável pela rota admin; `null` só em chave `allowUnlimited`. */
export type AdminEntitlementValue = boolean | number | null;

/**
 * Chaves de entitlement que o super admin altera por plano (rota admin), com o tipo de cada uma.
 * O seed e a migration de dados só criam o preset dessas chaves, nunca sobrescrevem: senão desfariam
 * a liberação feita pelo admin. Fora desta lista, o preset é só o de `planPresets.ts`.
 */
export const ADMIN_EDITABLE_ENTITLEMENTS = {
  [ENTITLEMENT_KEYS.MARKETPLACE_SHEIN_ENABLED]: { kind: 'boolean' },
  [ENTITLEMENT_KEYS.MARKETPLACE_KABUM_ENABLED]: { kind: 'boolean' },
  [ENTITLEMENT_KEYS.MARKETPLACE_MAGALU_ENABLED]: { kind: 'boolean' },
  [ENTITLEMENT_KEYS.MARKETPLACE_ALIEXPRESS_ENABLED]: { kind: 'boolean' },
  [ENTITLEMENT_KEYS.OFFER_CLEAN_IMAGE_ENABLED]: { kind: 'boolean' },
  [ENTITLEMENT_KEYS.OFFER_WATERMARK_ENABLED]: { kind: 'boolean' },
  [ENTITLEMENT_KEYS.OFFER_HUNTER_ENABLED]: { kind: 'boolean' },
  [ENTITLEMENT_KEYS.OFFER_HUNTER_FINDS_PER_DAY]: { kind: 'integer', min: 0, max: 100 },
  [ENTITLEMENT_KEYS.SAVER_GROUPS]: { kind: 'integer', min: 0, max: 10_000, allowUnlimited: true },
  [ENTITLEMENT_KEYS.SAVER_CONTACTS]: { kind: 'integer', min: 0, max: 10_000_000, allowUnlimited: true },
  // Teto de 500 protege o número do cliente (docs/saver.md): por isso sem ilimitado
  [ENTITLEMENT_KEYS.SAVER_GROUP_SCANS_PER_DAY]: { kind: 'integer', min: 0, max: 500 },
  [ENTITLEMENT_KEYS.SAVER_AUTO_REFRESH_ENABLED]: { kind: 'boolean' },
  // Nunca ilimitado nem 0: plano do Aquecedor sem vaga não faz sentido (ausente já vale 0)
  [ENTITLEMENT_KEYS.WARMER_NUMBERS]: { kind: 'integer', min: 1, max: 500 },
} as const satisfies Partial<Record<EntitlementKey, AdminEntitlementValueType>>;

export type AdminEditableEntitlementKey = keyof typeof ADMIN_EDITABLE_ENTITLEMENTS;

/** Ordem de exibição na tela admin. */
export const ADMIN_EDITABLE_ENTITLEMENT_KEYS = Object.keys(ADMIN_EDITABLE_ENTITLEMENTS) as readonly AdminEditableEntitlementKey[];

export function isAdminEditableEntitlementKey(key: string): key is AdminEditableEntitlementKey & EntitlementKey {
  return Object.prototype.hasOwnProperty.call(ADMIN_EDITABLE_ENTITLEMENTS, key);
}

/**
 * Produto dono de cada chave editável: a chave só é editável nos planos desse produto (lojas, Caçador,
 * foto oficial e marca d'água são de Afiliados; limites `saver_*` do Saver; `warmer_numbers` do Aquecedor). Plano de outro produto = 400 na rota admin e célula sem controle na tela.
 */
export const ADMIN_ENTITLEMENT_PRODUCT: Readonly<Record<AdminEditableEntitlementKey, ProductKey>> = {
  [ENTITLEMENT_KEYS.MARKETPLACE_SHEIN_ENABLED]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.MARKETPLACE_KABUM_ENABLED]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.MARKETPLACE_MAGALU_ENABLED]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.MARKETPLACE_ALIEXPRESS_ENABLED]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.OFFER_CLEAN_IMAGE_ENABLED]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.OFFER_WATERMARK_ENABLED]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.OFFER_HUNTER_ENABLED]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.OFFER_HUNTER_FINDS_PER_DAY]: 'AFFILIATES',
  [ENTITLEMENT_KEYS.SAVER_GROUPS]: 'SAVER',
  [ENTITLEMENT_KEYS.SAVER_CONTACTS]: 'SAVER',
  [ENTITLEMENT_KEYS.SAVER_GROUP_SCANS_PER_DAY]: 'SAVER',
  [ENTITLEMENT_KEYS.SAVER_AUTO_REFRESH_ENABLED]: 'SAVER',
  [ENTITLEMENT_KEYS.WARMER_NUMBERS]: 'WARMER',
};

export function adminEntitlementProductOf(key: AdminEditableEntitlementKey): ProductKey {
  return ADMIN_ENTITLEMENT_PRODUCT[key];
}

export function adminEntitlementTypeOf(key: AdminEditableEntitlementKey): AdminEntitlementValueType {
  return ADMIN_EDITABLE_ENTITLEMENTS[key];
}

/** Chave inteira que aceita `null` = ilimitado. */
export function allowsUnlimited(type: AdminEntitlementValueType): boolean {
  return type.kind === 'integer' && type.allowUnlimited === true;
}

/** Valor aceito para o tipo: boolean de verdade, inteiro dentro da faixa (sem coerção de string) ou `null` em chave `allowUnlimited`. */
export function isValidAdminEntitlementValue(type: AdminEntitlementValueType, value: unknown): value is AdminEntitlementValue {
  if (type.kind === 'boolean') return typeof value === 'boolean';
  if (value === null) return allowsUnlimited(type);
  return typeof value === 'number' && Number.isInteger(value) && value >= type.min && value <= type.max;
}
