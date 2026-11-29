import { Component, type ErrorInfo, type ReactNode } from 'react';

type State = { failed: boolean };

/** The last line: if the app itself fails to render, show a plain way back. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="state" style={{ minHeight: '100dvh', justifyContent: 'center' }}>
        <p className="label-mono">Error</p>
        <h1 className="page-title">Something went wrong</h1>
        <p className="state__body">Exhibit stopped unexpectedly. Reload the page to try again.</p>
        <button
          type="button"
          className="input"
          style={{ width: 'auto', cursor: 'pointer', fontWeight: 600 }}
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </main>
    );
  }
}
