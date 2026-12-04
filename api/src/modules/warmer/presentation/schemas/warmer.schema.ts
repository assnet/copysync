import { WarmerBreakerState, WarmerDialogueStatus, WarmerMessageKind, WarmerNumberStatus, WarmerPauseReason } from '../../domain/enums/WarmerEnums';
import { WARMER_ADMIN_ACTIONS } from '../../application/use-cases/AdminWarmerNumberActionUseCase';

/*
 * Entrada fechada (`additionalProperties: false`). Regra fina fica nos use cases; a configuração do motor entra solta
 * porque é o domínio que aponta o campo errado. Saída da conta também é fechada: campo a mais não chega ao cliente.
 */
const id = { type: 'string', minLength: 1, maxLength: 64 } as const;
const cursor = { type: 'string', maxLength: 1024 } as const;
const dateTime = { type: 'string', format: 'date-time' } as const;
const boolean = { type: 'boolean' } as const;
const integer = { type: 'integer' } as const;
const string = { type: 'string' } as const;
const nullableString = { type: ['string', 'null'] } as const;
const nullableInteger = { type: ['integer', 'null'] } as const;

const object = <P extends Record<string, object>>(properties: P, required: readonly string[] = []) =>
  ({ type: 'object', additionalProperties: false, required: [...required], properties }) as const;
const envelope = (data: object) => object({ success: boolean, data });

// ── Conta ────────────────────────────────────────────────────────────────────

export const idParams = object({ id }, ['id']);
export const enableBody = object({ sessionId: id }, ['sessionId']);
export const setActiveBody = object({ active: boolean }, ['active']);
export const acceptTermBody = object({ version: { type: 'string', minLength: 1, maxLength: 32 } }, ['version']);
export const dedicatedSessionBody = object(
  { name: { type: 'string', minLength: 1, maxLength: 100 }, declaredPhone: { type: ['string', 'null'], maxLength: 32 } },
  ['name'],
);

const sessionItem = object({
  sessionId: string,
  name: string,
  phone: nullableString,
  sessionStatus: string,
  dedicated: boolean,
  number: {
    type: ['object', 'null'],
    additionalProperties: false,
    properties: { id: string, state: string, pauseReason: nullableString, day: integer, phase: integer },
  },
  unavailableReason: nullableString,
});
const term = object({ version: string, accepted: boolean });

export const accessResponse = envelope(object({ visible: boolean }));
/** Vitrine: só o limite exibido, por plano. */
export const plansResponse = envelope(object({ plans: { type: 'array', items: object({ planSlug: string, numbers: integer }) } }));
export const overviewResponse = envelope(object({
  slots: object({ used: integer, limit: integer }),
  term,
  canManage: boolean,
  plan: object({ phases: { type: 'array', items: object({ phase: integer, fromDay: integer, untilDay: nullableInteger }) } }),
  sessions: { type: 'array', items: sessionItem },
}));
export const sessionItemResponse = envelope(sessionItem);
export const termResponse = envelope(term);
export const dedicatedSessionResponse = envelope(object({ sessionId: string, name: string, declaredPhone: nullableString, status: string }));

// ── Super admin ──────────────────────────────────────────────────────────────

export const tenantParams = object({ tenantId: id }, ['tenantId']);
export const tenantsQuery = object({ search: { type: 'string', maxLength: 100 } }, ['search']);
export const numbersQuery = object({
  tenantId: id,
  status: { type: 'string', enum: Object.values(WarmerNumberStatus) },
  pauseReason: { type: 'string', enum: Object.values(WarmerPauseReason) },
  breakerState: { type: 'string', enum: Object.values(WarmerBreakerState) },
  search: { type: 'string', maxLength: 100 },
  cursor,
});
export const exchangesQuery = object({
  status: { type: 'string', enum: Object.values(WarmerDialogueStatus) },
  numberId: id,
  from: dateTime,
  to: dateTime,
  cursor,
});
export const restrictionsQuery = object({ open: boolean, numberId: id, cursor });
export const mapQuery = object({ window: string, focus: id }, ['window']);
export const actionBody = object({ action: { type: 'string', enum: [...WARMER_ADMIN_ACTIONS] } }, ['action']);
export const settingsBody = object(
  { settings: { type: 'object', additionalProperties: true }, expectedUpdatedAt: { type: ['string', 'null'], format: 'date-time' } },
  ['settings', 'expectedUpdatedAt'],
);
export const extraNumbersBody = object({ extraNumbers: integer }, ['extraNumbers']);

const scriptProperties = {
  title: { type: 'string', maxLength: 200 },
  turns: { type: 'array', maxItems: 50, items: { type: 'array', maxItems: 50, items: { type: 'string', maxLength: 2000 } } },
  enabled: boolean,
} as const;
export const createScriptBody = object(scriptProperties, ['title', 'turns']);
export const updateScriptBody = { ...object(scriptProperties), minProperties: 1 } as const;
export const registerMediaBody = object(
  {
    uploadId: id,
    kind: { type: 'string', enum: [WarmerMessageKind.IMAGE, WarmerMessageKind.VOICE, WarmerMessageKind.STICKER] },
  },
  ['uploadId', 'kind'],
);
export const setMediaEnabledBody = object({ enabled: boolean }, ['enabled']);
