import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('KLBA application render error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F7F5] text-[#141914] p-6">
          <div className="w-full max-w-md rounded-2xl border border-[#D8DDD5] bg-white p-6 shadow-sm space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7B1113]">
                Kenya Stud Book · KLBA
              </p>
              <h1 className="text-xl font-bold tracking-tight">Unable to display this screen</h1>
              <p className="text-sm text-[#56635C]">
                Something unexpected occurred while loading the application. Reloading usually resolves it.
              </p>
            </div>
            <p className="rounded-lg bg-[#F6F7F5] border border-[#E2E5E0] px-3 py-2 text-xs font-mono text-[#56635C] break-words">
              {this.state.error.message || 'Unexpected application error'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full rounded-lg bg-[#3E7D1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#316418]"
            >
              Reload KLBA System
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((reg) => reg.unregister());
  }).catch(() => {});
  if (typeof caches !== 'undefined') {
    caches.keys().then((keys) => {
      keys.forEach((k) => caches.delete(k));
    }).catch(() => {});
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
