import { AppError } from '../AppError';

/** Fora da audiência do produto: a rota não existe para quem pede. */
export class WarmerUnavailableError extends AppError {
  constructor() {
    super('WARMER_UNAVAILABLE', 'Not found', 404);
  }
}

export class WarmerNumberNotFoundError extends AppError {
  constructor() {
    super('WARMER_NUMBER_NOT_FOUND', 'Warm-up number not found', 404);
  }
}

/** Falta o aceite da versão atual do termo. */
export class WarmerTermRequiredError extends AppError {
  constructor(noticeVersion: string) {
    super('WARMER_TERM_REQUIRED', 'Warm-up term acceptance required', 409, { noticeVersion });
  }
}

/** O telefone já está no conjunto por outra sessão; nunca diz de qual conta. */
export class WarmerNumberAlreadyEnrolledError extends AppError {
  constructor() {
    super('WARMER_NUMBER_ALREADY_ENROLLED', 'This phone number is already being warmed up', 409);
  }
}

export type WarmerSessionIneligibility = 'NOT_FOUND' | 'UNSUPPORTED_CHANNEL' | 'NOT_CONNECTED';

export class WarmerSessionNotEligibleError extends AppError {
  constructor(reason: WarmerSessionIneligibility) {
    super('WARMER_SESSION_NOT_ELIGIBLE', `Session cannot be warmed up: ${reason}`, 422, { reason });
  }
}

/** Outro super admin gravou depois do `expectedUpdatedAt` informado. */
export class WarmerSettingsConflictError extends AppError {
  constructor() {
    super('WARMER_SETTINGS_CONFLICT', 'Warm-up settings were changed by someone else', 409);
  }
}

/**
 * Por que a ação não vale para o número agora. `RESTRICTION`: só pelo caminho de retomar após restrição. `ADMIN`:
 * pausado pelo suporte, o cliente não retoma.
 */
export type WarmerActionRefusal = 'RESTRICTION' | 'ADMIN' | 'NOT_ACTIVE' | 'NOT_PAUSED' | 'NOT_RESTRICTED';

export class WarmerActionNotAllowedError extends AppError {
  constructor(reason: WarmerActionRefusal) {
    super('WARMER_ACTION_NOT_ALLOWED', `Action not allowed for this warm-up number: ${reason}`, 409, { reason });
  }
}

/** Cursor adulterado, vencido ou de outro filtro: o painel recomeça da primeira página. */
export class WarmerCursorInvalidError extends AppError {
  constructor() {
    super('WARMER_CURSOR_INVALID', 'Page cursor is invalid or expired, reload the list', 400, { field: 'cursor' });
  }
}

/** `field` = caminho com pontos do campo a corrigir. */
export class WarmerSettingsInvalidError extends AppError {
  constructor(field: string, message: string) {
    super('WARMER_SETTINGS_INVALID', `Invalid warm-up setting "${field}": ${message}`, 400, { field });
  }
}
