import { AFFILIATE_PROVIDERS } from '../../../integrations/domain/enums/AffiliateProvider';

const settings = {
  type: 'object',
  additionalProperties: false,
  required: ['enabled', 'url', 'username', 'passwordSet', 'marketplaces', 'updatedAt'],
  properties: {
    enabled: { type: 'boolean' },
    url: { type: 'string' },
    username: { type: ['string', 'null'] },
    passwordSet: { type: 'boolean' },
    marketplaces: { type: 'array', items: { type: 'string', enum: [...AFFILIATE_PROVIDERS] } },
    updatedAt: { type: ['string', 'null'], format: 'date-time' },
  },
} as const;

export const proxySettingsResponse = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    data: settings,
  },
} as const;

/** `password`: ausente mantém, `null` remove, string recifra. */
export const proxySettingsBody = {
  type: 'object',
  additionalProperties: false,
  required: ['enabled', 'url', 'username', 'marketplaces', 'expectedUpdatedAt'],
  properties: {
    enabled: { type: 'boolean' },
    url: { type: 'string', maxLength: 2048 },
    username: { type: ['string', 'null'], maxLength: 256 },
    password: { type: ['string', 'null'], maxLength: 512 },
    marketplaces: { type: 'array', items: { type: 'string', enum: [...AFFILIATE_PROVIDERS] }, maxItems: 10 },
    expectedUpdatedAt: { type: ['string', 'null'], format: 'date-time' },
  },
} as const;

/** Corpo do teste: config a provar; `password` ausente usa a salva. */
export const proxyTestBody = {
  type: 'object',
  additionalProperties: false,
  required: ['url', 'username'],
  properties: {
    url: { type: 'string', maxLength: 2048 },
    username: { type: ['string', 'null'], maxLength: 256 },
    password: { type: ['string', 'null'], maxLength: 512 },
  },
} as const;

export const proxyTestResponse = {
  type: 'object',
  additionalProperties: false,
  properties: {
    success: { type: 'boolean' },
    data: {
      type: 'object',
      additionalProperties: false,
      required: ['ok', 'latencyMs', 'ip'],
      properties: {
        ok: { type: 'boolean' },
        latencyMs: { type: ['integer', 'null'] },
        ip: { type: ['string', 'null'] },
        error: { type: 'string' },
      },
    },
  },
} as const;
