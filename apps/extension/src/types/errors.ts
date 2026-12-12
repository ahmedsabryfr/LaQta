export type ErrorSeverity = 'info' | 'warning' | 'error';
export type ErrorSource = 'background' | 'content' | 'ui';

export type LaqtaErrorCode =
  | 'DEBUGGER_ALREADY_ATTACHED'
  | 'DEBUGGER_ATTACH_FAILED'
  | 'DEBUGGER_DETACH_FAILED'
  | 'DEBUGGER_PROTOCOL_ERROR'
  | 'DEBUGGER_DISCONNECTED'
  | 'TAB_CLOSED'
  | 'PAGE_CRASHED'
  | 'CONTENT_SCRIPT_UNAVAILABLE'
  | 'RECEIVER_NOT_FOUND'
  | 'MESSAGE_TIMEOUT'
  | 'MESSAGE_SERIALIZATION_ERROR'
  | 'MESSAGE_PORT_CLOSED'
  | 'INVALID_MESSAGE'
  | 'SELECTION_CANCELLED'
  | 'CAPTURE_CANCELLED'
  | 'CAPTURE_FAILED'
  | 'DOWNLOAD_FAILED'
  | 'UNKNOWN';

export interface LaqtaErrorPayload {
  name: string;
  code: LaqtaErrorCode;
  userMessage: string;
  technicalMessage?: string;
  severity: ErrorSeverity;
  retryable?: boolean;
  source?: ErrorSource;
  cause?: string;
  context?: Record<string, string | number | boolean | null>;
  timestamp: number;
}
