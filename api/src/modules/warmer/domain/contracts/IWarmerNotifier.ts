export interface WarmerNoticeRecipient {
  name: string;
  email: string;
}

/** Nunca leva telefone: o número é identificado pelo nome da sessão. */
export type WarmerNotice =
  | { kind: 'NUMBER_PAUSED'; sessionName: string; pausedAt: Date }
  | { kind: 'NUMBER_DISCONNECTED'; sessionName: string; disconnectedAt: Date }
  | { kind: 'RESTRICTION_DETECTED'; sessionName: string; detectedAt: Date }
  /** Super admin; `signal` = rótulo legível, não o código. */
  | { kind: 'RESTRICTION_ALERT'; sessionName: string; workspaceName: string; signal: string; detectedAt: Date };

export interface IWarmerNotifier {
  send(recipient: WarmerNoticeRecipient, notice: WarmerNotice): Promise<void>;
}
