import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unbekannter Fehler' };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            background: '#0f172a',
            color: '#f8fafc',
          }}
        >
          <h2 style={{ marginBottom: 8, fontSize: '1.25rem', fontWeight: 800 }}>
            Es ist ein Fehler aufgetreten
          </h2>
          <p style={{ opacity: 0.8, maxWidth: 360, fontSize: '0.9rem', marginBottom: 16 }}>
            Deine lokalen Stempeldaten bleiben sicher gespeichert. Lade die App einfach kurz neu.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: '10px 22px',
              borderRadius: 999,
              border: 'none',
              background: '#0ea5e9',
              color: '#fff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Neu laden
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
