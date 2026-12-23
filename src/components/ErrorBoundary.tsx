import React, { Component, ErrorInfo, ReactNode } from 'react';
import {
  downloadSave,
  eraseSave,
  getSavedAt,
  hasBackup,
  REBOOTED_AT_KEY,
  restoreLatestBackup,
} from '../services/saveService.ts';

interface Props {
  children: ReactNode;
  /**
   * 'app' (default) is the whole-game screen. 'panel' is for one modal or
   * tab: it shows a small notice with a close button instead of taking
   * the whole game down.
   */
  scope?: 'app' | 'panel';
  /** For scope 'panel': closes the broken modal, or resets the tab. */
  onClose?: () => void;
}

interface State {
  hasError: boolean;
  confirmErase: boolean;
}

/** A crash this soon after the player rebooted is treated as a crash loop. */
const CRASH_LOOP_MS = 60 * 1000;

const minutesAgo = (at: number | null) => {
  if (!at) return null;
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60000));
  return minutes === 0 ? 'less than a minute ago' : `${minutes} min ago`;
};

class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    confirmErase: false,
  };

  public static getDerivedStateFromError(_: Error): Partial<State> {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  /** Reload only. The save is left exactly as it is. */
  public handleReboot = () => {
    sessionStorage.setItem(REBOOTED_AT_KEY, String(Date.now()));
    window.location.reload();
  };

  public handleRestoreBackup = () => {
    restoreLatestBackup();
    this.handleReboot();
  };

  public handleErase = () => {
    if (!this.state.confirmErase) {
      this.setState({ confirmErase: true });
      return;
    }
    eraseSave();
    sessionStorage.removeItem(REBOOTED_AT_KEY);
    window.location.reload();
  };

  public handlePanelClose = () => {
    this.setState({ hasError: false });
    this.props.onClose?.();
  };

  private renderPanel() {
    return (
      <div
        role="alert"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      >
        <div className="max-w-md w-full border-2 border-red-700 bg-black p-6 text-center">
          <h2 className="text-red-500 font-black tracking-widest mb-3">PANEL FAULT</h2>
          <p className="text-sm text-red-300/80 mb-6">
            This panel stopped working. The rest of the shift is fine, and your save is safe.
          </p>
          <button
            onClick={this.handlePanelClose}
            className="px-6 py-3 border-2 border-red-600 font-bold text-red-400 hover:bg-red-600 hover:text-white transition-all"
          >
            CLOSE PANEL
          </button>
        </div>
      </div>
    );
  }

  private renderApp() {
    const savedAgo = minutesAgo(getSavedAt());
    const rebootedAt = Number(sessionStorage.getItem(REBOOTED_AT_KEY) || 0);
    const crashLoop = rebootedAt > 0 && Date.now() - rebootedAt < CRASH_LOOP_MS && hasBackup();

    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center text-red-500 bg-black p-6 text-center">
        <h1 className="text-6xl font-black mb-8 tracking-tighter">FATAL EXCEPTION</h1>
        <p className="text-xs uppercase mb-12 tracking-[0.5em] opacity-50">
          The simulation has become unstable.
        </p>
        <p className="text-sm mb-2">A critical error has occurred. Reboot to continue.</p>
        <p className="text-sm mb-8 text-red-300/80">
          {savedAgo
            ? `Your save is safe. Last saved ${savedAgo}.`
            : 'No save was found on this device.'}
        </p>

        {crashLoop && (
          <p className="text-sm mb-4 text-amber-400">
            It crashed again right after rebooting. You can go back to an earlier save.
          </p>
        )}

        <div className="flex flex-wrap gap-4 justify-center">
          <button
            onClick={this.handleReboot}
            className="px-10 py-5 border-2 border-red-600 font-bold hover:bg-red-600 hover:text-white transition-all"
          >
            REBOOT
          </button>
          {crashLoop && (
            <button
              onClick={this.handleRestoreBackup}
              className="px-6 py-5 border-2 border-amber-600 font-bold text-amber-400 hover:bg-amber-600 hover:text-black transition-all"
            >
              LOAD EARLIER SAVE
            </button>
          )}
          {savedAgo && (
            <button
              onClick={() => downloadSave()}
              className="px-6 py-5 border-2 border-zinc-600 font-bold text-zinc-300 hover:bg-zinc-700 transition-all"
            >
              DOWNLOAD SAVE (JSON)
            </button>
          )}
        </div>

        <button
          onClick={this.handleErase}
          className="mt-10 text-xs uppercase tracking-widest text-red-800 hover:text-red-500 underline"
        >
          {this.state.confirmErase
            ? 'Click again to erase your save and start over'
            : 'Erase save and start over'}
        </button>
      </div>
    );
  }

  public render() {
    if (!this.state.hasError) return this.props.children;
    return this.props.scope === 'panel' ? this.renderPanel() : this.renderApp();
  }
}

export default ErrorBoundary;
