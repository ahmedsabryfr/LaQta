import React from 'react';
import { toErrorPayload } from '@/errors/laqtaErrors';
import type { LaqtaErrorPayload } from '@/types/errors';

interface GlobalErrorBoundaryState {
  payload: LaqtaErrorPayload | null;
}

interface GlobalErrorBoundaryProps {
  children: React.ReactNode;
  /** Small label above the heading. */
  title?: string;
  /** User-facing message used when the thrown error has none of its own. */
  message?: string;
  /** Help text shown under the error code. */
  hint?: string;
  /** Label of the reload button. */
  reloadLabel?: string;
  /** Prefix for the console error. */
  logLabel?: string;
}

const DEFAULT_MESSAGE = 'LaQta popup crashed. Please reopen the extension.';

export default class GlobalErrorBoundary extends React.Component<
  GlobalErrorBoundaryProps,
  GlobalErrorBoundaryState
> {
  state: GlobalErrorBoundaryState = { payload: null };

  static getDerivedStateFromError(error: unknown): GlobalErrorBoundaryState {
    return { payload: this.toPayload(error, DEFAULT_MESSAGE) };
  }

  private static toPayload(error: unknown, message: string): LaqtaErrorPayload {
    return toErrorPayload(error, 'ui', {
      code: 'UNKNOWN',
      userMessage: message,
      severity: 'error',
    });
  }

  componentDidCatch(error: unknown): void {
    const payload = GlobalErrorBoundary.toPayload(error, this.props.message ?? DEFAULT_MESSAGE);
    console.error(
      this.props.logLabel ?? '[Popup crash]',
      payload.technicalMessage || payload.userMessage
    );
  }

  render(): React.ReactNode {
    const { payload } = this.state;
    if (!payload) return this.props.children;
    const {
      title = 'LaQta Crash',
      message,
      hint = 'If the popup keeps crashing, try reloading the tab or restarting Chrome.',
      reloadLabel = 'Reload Popup',
    } = this.props;
    // Custom message replaces the generic fallback, but a specific error message wins.
    const heading =
      message && payload.userMessage === DEFAULT_MESSAGE ? message : payload.userMessage;

    return (
      <div className="min-h-[320px] w-full bg-slate-950 text-slate-100 p-6 flex items-center">
        <div className="w-full rounded-2xl border border-rose-500/40 bg-slate-900/70 p-6 shadow-xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-300">
            {title}
          </div>
          <h1 className="mt-3 text-xl font-semibold text-slate-50">{heading}</h1>
          <p className="mt-2 text-sm text-slate-300">
            Code: <span className="font-mono text-rose-200">{payload.code}</span>
          </p>
          <p className="mt-4 text-xs text-slate-400">{hint}</p>
          <div className="mt-6 flex gap-3">
            <button
              className="rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-400"
              onClick={() => window.location.reload()}
            >
              {reloadLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
