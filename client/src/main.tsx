import { Component, StrictMode } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('TBO Forward UI Error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            backgroundColor: '#09271A',
            color: '#FFFFFF',
            padding: '40px 24px',
            fontFamily: 'Inter, system-ui, sans-serif',
          }}
        >
          <div style={{ maxWidth: '640px', margin: '40px auto' }}>
            <p style={{ color: '#8AE3AC', fontSize: '12px', fontFamily: 'monospace' }}>
              RUNTIME DIAGNOSTIC
            </p>
            <h1 style={{ fontSize: '24px', fontWeight: 500, marginTop: '8px' }}>
              Unable to render TBO Forward view
            </h1>
            <pre
              style={{
                marginTop: '16px',
                padding: '16px',
                borderRadius: '10px',
                backgroundColor: '#0F3524',
                border: '1px solid rgba(255,255,255,0.14)',
                fontSize: '12px',
                overflowX: 'auto',
                color: '#CFEEDD',
              }}
            >
              {this.state.error.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: '16px',
                padding: '10px 18px',
                borderRadius: '9px',
                backgroundColor: '#8AE3AC',
                color: '#09271A',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);
