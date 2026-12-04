import { AppError } from '../AppError';

// ── Saver: exportação e base da plataforma (docs: .specs/features/saver) ─────

/** Nada a exportar nos filtros (vCard: nenhum contato com número). Sai antes do primeiro byte. */
export class SaverExportEmptyError extends AppError {
  constructor(format: string) {
    super('SAVER_EXPORT_EMPTY', 'No contacts match the export filters', 422, { format });
  }
}

/** Cursor da base da plataforma inválido, vencido ou de outro filtro: 400, o painel recomeça da 1ª página. */
export class SaverCursorInvalidError extends AppError {
  constructor() {
    super('SAVER_CURSOR_INVALID', 'Page cursor is invalid or expired, reload the list', 400, { field: 'cursor' });
  }
}

/** Indicadores da base da plataforma demoraram demais (tempo máximo da leitura): 503, a lista segue e o painel oferece "tentar de novo". */
export class SaverSummaryUnavailableError extends AppError {
  constructor() {
    super('SAVER_SUMMARY_UNAVAILABLE', 'Contact base summary is temporarily unavailable, try again', 503);
  }
}

/** Audiência do Saver (flag "Só super admin", `SAVER_AUDIENCE` só valor inicial): fora da prévia. Depois do gate de produto. */
export class SaverUnavailableError extends AppError {
  constructor() {
    super('SAVER_UNAVAILABLE', 'Saver is not available for this account', 403);
  }
}

// ── Saver: painel do super admin (configuração do motor, visão geral, contas) ─

export class SaverSettingsInvalidError extends AppError {
  constructor(field: string, message: string) {
    super('SAVER_SETTINGS_INVALID', `Invalid Saver setting "${field}": ${message}`, 400, { field });
  }
}

/** Outro super admin gravou entre a leitura e esta gravação (`expectedUpdatedAt`). */
export class SaverSettingsConflictError extends AppError {
  constructor() {
    super('SAVER_SETTINGS_CONFLICT', 'Saver settings were changed by someone else', 409);
  }
}

/** Leitura do painel do super admin passou do tempo máximo: 503, o painel oferece "tentar de novo". */
export class SaverAdminReadUnavailableError extends AppError {
  constructor() {
    super('SAVER_OVERVIEW_UNAVAILABLE', 'Saver admin data is temporarily unavailable, try again', 503);
  }
}
