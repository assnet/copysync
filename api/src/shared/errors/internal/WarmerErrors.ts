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
