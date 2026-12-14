import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from './usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div
        style={{
          fontSize: '0.78em',
          opacity: 0.78,
          textAlign: 'center',
          padding: '6px 8px',
        }}
      >
        ✓ Als App installiert &amp; offline nutzbar
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="btn-open-pdf-export"
        style={{
          backgroundColor: 'var(--primary-color)',
          color: 'var(--white)',
          borderColor: 'var(--primary-color)',
          marginTop: 0,
        }}
      >
        <Download size={16} />
        <span>Als App auf Gerät installieren</span>
      </button>
    );
  }

  if (isIOS || !compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="btn-open-pdf-export"
          style={{ marginTop: 0 }}
        >
          <Smartphone size={16} />
          <span>{isIOS ? 'Auf Home-Bildschirm legen' : 'Auf Handy / Uhr installieren'}</span>
        </button>

        {showGuide && (
          <div className="modal-overlay" onClick={() => setShowGuide(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowGuide(false)}
                aria-label="Schließen"
              >
                <X size={20} />
              </button>
              <h2 style={{ margin: '0 0 10px', fontSize: '1.15em', fontWeight: 800 }}>
                Auf dem Gerät installieren
              </h2>
              {isIOS ? (
                <ol style={{ margin: '0 0 14px', paddingLeft: 18, fontSize: '0.88em', lineHeight: 1.55 }}>
                  <li>Tippe in Safari unten auf das <strong>Teilen</strong>-Symbol.</li>
                  <li>Wähle <strong>Zum Home-Bildschirm</strong>.</li>
                  <li>Bestätige oben rechts mit <strong>Hinzufügen</strong>.</li>
                </ol>
              ) : (
                <ol style={{ margin: '0 0 14px', paddingLeft: 18, fontSize: '0.88em', lineHeight: 1.55 }}>
                  <li><strong>Smartphone (Chrome):</strong> Menü (⋮) öffnen → <em>App installieren</em> / <em>Zum Startbildschirm hinzufügen</em>.</li>
                  <li><strong>Pixel Watch (Wear OS):</strong> Browser auf der Uhr öffnen (z. B. Samsung Internet), die Watch-URL eingeben und als Lesezeichen / Kachel speichern.</li>
                  <li>Mit demselben Google-Konto anmelden → sofortiger Echtzeit-Sync zwischen Uhr &amp; Handy.</li>
                </ol>
              )}
              <button
                type="button"
                className="settings-save"
                onClick={() => setShowGuide(false)}
              >
                Verstanden
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 3500,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '6px 12px',
        borderRadius: 999,
        backgroundColor: 'var(--secondary-color)',
        color: '#ffffff',
        fontSize: '0.76em',
        fontWeight: 700,
        boxShadow: '0 6px 18px rgba(0,0,0,0.22)',
      }}
      role="status"
      aria-live="polite"
    >
      <WifiOff size={14} />
      <span>Offline – Zeiten werden lokal gespeichert</span>
    </div>
  );
};
