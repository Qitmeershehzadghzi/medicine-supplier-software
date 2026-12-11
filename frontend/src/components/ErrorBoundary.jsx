import React from 'react';
import { navigateWorkspace } from '../useWorkspaceLocation.js';

/**
 * Catches rendering errors in a workspace screen and offers a way back
 * instead of leaving the whole app blank.
 */
export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Workspace screen failed to render', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section
        role="alert"
        className="m-3 space-y-3 rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-5 text-[var(--danger-text)] sm:m-5"
      >
        <h2 className="text-lg font-bold">This screen could not be shown</h2>
        <p className="text-sm">Your saved data is unchanged. Reload the workspace or open the home screen and try again.</p>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-white"
          >
            Reload workspace
          </button>
          <button
            type="button"
            onClick={() => {
              this.setState({ error: null });
              navigateWorkspace('/home');
            }}
            className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-[var(--text-primary)]"
          >
            Go to home
          </button>
        </div>
      </section>
    );
  }
}
