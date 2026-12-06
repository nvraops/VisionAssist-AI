import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logDebugError } from '../lib/debugLog';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logDebugError(
      'error-boundary',
      `${error.message} ${info.componentStack?.split('\n')[1]?.trim() ?? ''}`.trim(),
    );
  }

  private handleSpeakError = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const text = `VisionAssist encountered an error: ${this.state.errorMessage}. Tap Reload App to recover.`;
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  };

  private handleReload = () => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="disclaimer-backdrop" role="alert">
        <div className="disclaimer-card">
          <p className="disclaimer-badge">APP ERROR</p>
          <h1 className="disclaimer-title">Something went wrong</h1>
          <p className="disclaimer-body">
            {this.state.errorMessage} Tap Reload App below to restart
            VisionAssist Lite.
          </p>
          <div className="disclaimer-actions">
            <button
              type="button"
              className="btn btn-secondary"
              aria-label="Read error message aloud"
              onClick={this.handleSpeakError}
            >
              Read Error Aloud
            </button>
            <button
              type="button"
              className="btn btn-primary"
              aria-label="Reload VisionAssist Lite app"
              onClick={this.handleReload}
            >
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
