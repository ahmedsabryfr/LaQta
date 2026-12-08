import type { ErrorSeverity, ErrorSource, LaqtaErrorCode, LaqtaErrorPayload } from '@/types/errors';

type LaqtaErrorContext = Record<string, string | number | boolean | null | undefined>;

interface LaqtaErrorOptions {
  code: LaqtaErrorCode;
  userMessage: string;
  technicalMessage?: string;
  severity?: ErrorSeverity;
  retryable?: boolean;
  source?: ErrorSource;
  cause?: unknown;
  context?: LaqtaErrorContext;
}

const sanitizeContext = (context?: LaqtaErrorContext): LaqtaErrorPayload['context'] => {
  if (!context) return undefined;
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(context)) {
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      safe[key] = value as string | number | boolean | null;
    }
  }
  return Object.keys(safe).length ? safe : undefined;
};

const normalizeCause = (cause: unknown): string | undefined => {
  if (!cause) return undefined;
  if (cause instanceof Error) return cause.message;
  if (typeof cause === 'string') return cause;
  try {
    return JSON.stringify(cause);
  } catch {
    return String(cause);
  }
};

export class LaqtaError extends Error {
  code: LaqtaErrorCode;
  userMessage: string;
  technicalMessage?: string;
  severity: ErrorSeverity;
  retryable: boolean;
  source?: ErrorSource;
  context?: LaqtaErrorPayload['context'];

  constructor(options: LaqtaErrorOptions) {
    super(options.technicalMessage || options.userMessage);
    this.name = new.target.name;
    this.code = options.code;
    this.userMessage = options.userMessage;
    this.technicalMessage = options.technicalMessage;
    this.severity = options.severity || 'error';
    this.retryable = options.retryable ?? false;
    this.source = options.source;
    this.context = sanitizeContext(options.context);
    if (options.cause) {
      this.cause = options.cause;
    }
  }

  toPayload(sourceOverride?: ErrorSource): LaqtaErrorPayload {
    return {
      name: this.name,
      code: this.code,
      userMessage: this.userMessage,
      technicalMessage: this.technicalMessage,
      severity: this.severity,
      retryable: this.retryable,
      source: sourceOverride || this.source,
      cause: normalizeCause(this.cause),
      context: this.context,
      timestamp: Date.now(),
    };
  }
}

export class DebuggerError extends LaqtaError {}
export class ExtensionError extends LaqtaError {}
export class ContentScriptError extends LaqtaError {}
export class MessagingError extends LaqtaError {}

const extractMessage = (error: unknown): string => {
  if (!error) return 'Unknown error';
  if (error instanceof Error) return error.message || 'Unknown error';
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
};

export const isLaqtaError = (error: unknown): error is LaqtaError => {
  return error instanceof LaqtaError;
};

export const toLaqtaError = (error: unknown, fallback?: Partial<LaqtaErrorOptions>): LaqtaError => {
  if (isErrorPayload(error)) {
    return new ExtensionError({
      code: error.code,
      userMessage: error.userMessage,
      technicalMessage: error.technicalMessage,
      severity: error.severity,
      retryable: error.retryable,
      source: error.source,
      context: error.context,
    });
  }
  if (isLaqtaError(error)) {
    return error as LaqtaError;
  }
  const technicalMessage = extractMessage(error);
  return new ExtensionError({
    code: fallback?.code || 'UNKNOWN',
    userMessage: fallback?.userMessage || 'Something went wrong. Please try again.',
    technicalMessage,
    severity: fallback?.severity || 'error',
    retryable: fallback?.retryable ?? false,
    source: fallback?.source,
    cause: error instanceof Error ? error : undefined,
    context: fallback?.context,
  });
};

export const toErrorPayload = (
  error: unknown,
  source?: ErrorSource,
  fallback?: Partial<LaqtaErrorOptions>
): LaqtaErrorPayload => {
  if (isErrorPayload(error)) {
    return {
      ...error,
      source: source || error.source,
      timestamp: error.timestamp || Date.now(),
    };
  }
  const normalized = toLaqtaError(error, fallback);
  return normalized.toPayload(source);
};

export const isErrorPayload = (value: unknown): value is LaqtaErrorPayload => {
  return (
    typeof value === 'object' &&
    !!value &&
    'code' in value &&
    'userMessage' in value &&
    'severity' in value
  );
};
