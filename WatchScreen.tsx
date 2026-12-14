import React, { useEffect, useRef, useState } from 'react';
import { AppSettings, DayRecord } from './timeTracking';
import {
  computePauseWatcher,
  computeSollTargetClock,
  format2,
  formatSecsToHhMmSs,
  getStampStatusInfo,
  isSessionOpen,
} from './timeEngine';
import { safeVibrate } from './themeEngine';

interface Props {
  now: Date;
  settings: AppSettings;
  todayRecord: DayRecord | null;
  isSignedIn: boolean;
  syncStatus: 'idle' | 'synced' | 'syncing' | 'offline';
  onSignIn: () => void;
  onStampCome: () => void;
  onStampGo: () => void;
  onFinalizeFeierabend: () => void;
  onExitWatchMode: () => void;
}

export const WatchScreen: React.FC<Props> = ({
  now,
  settings,
  todayRecord,
  isSignedIn,
  syncStatus,
  onSignIn,
  onStampCome,
  onStampGo,
  onFinalizeFeierabend,
  onExitWatchMode,
}) => {
  const openSession = isSessionOpen(todayRecord?.sessions || []);
  const actionMode: 'come' | 'go' = openSession ? 'go' : 'come';
  const statusInfo = getStampStatusInfo(todayRecord);

  const [peek45, setPeek45] = useState(false);
  const [holdingFeierabend, setHoldingFeierabend] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  const pauseWatcher = computePauseWatcher(todayRecord, now, peek45);
  const sollClock = computeSollTargetClock(todayRecord, settings, now);

  const clockHM = `${format2(now.getHours())}:${format2(now.getMinutes())}`;

  // Circular SVG progress ring for Pausenwächter
  const ringRadius = 148;
  const circumference = 2 * Math.PI * ringRadius;
  const progress = pauseWatcher.visible ? pauseWatcher.progressRatio : openSession ? 0.08 : 0;
  const strokeDashoffset = circumference * (1 - progress);
  const ringColor = !pauseWatcher.visible
    ? 'rgba(255,255,255,0.12)'
    : pauseWatcher.stage === '45m'
    ? '#f59e0b'
    : pauseWatcher.remainingSecs <= settings.pauseNotifyLeadMins * 60
    ? '#ef4444'
    : '#38bdf8';

  const handleBtnPointerDown = () => {
    if (actionMode !== 'go') return;
    setHoldingFeierabend(true);
    holdTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      setHoldingFeierabend(false);
      safeVibrate([15, 30, 20]);
      onFinalizeFeierabend();
    }, 850);
  };

  const clearHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldingFeierabend(false);
  };

  const handleMainAction = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    safeVibrate(12);
    if (actionMode === 'come') onStampCome();
    else onStampGo();
  };

  const statusDotColor =
    statusInfo.state === 'in'
      ? '#4ade80'
      : statusInfo.state === 'final'
      ? '#c084fc'
      : statusInfo.state === 'out'
      ? '#fbbf24'
      : '#94a3b8';

  return (
    <div className="watch-stage-outer" aria-label="Pixel Watch Ansicht">
      <div className="watch-dial-frame">
        {/* Perimeter Pausenwächter Ring */}
        <svg
          viewBox="0 0 320 320"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transform: 'rotate(-90deg)',
            pointerEvents: 'none',
          }}
        >
          <circle
            cx="160"
            cy="160"
            r={ringRadius}
            fill="none"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="7"
          />
          <circle
            cx="160"
            cy="160"
            r={ringRadius}
            fill="none"
            stroke={ringColor}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: 'stroke-dashoffset 0.6s ease, stroke 0.3s ease' }}
          />
        </svg>

        {/* Watch Content */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            width: '82%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            textAlign: 'center',
          }}
        >
          {/* Top time + sync indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                fontSize: '1.1rem',
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: '0.5px',
                color: '#f8fafc',
              }}
            >
              {clockHM}
            </span>
            {isSignedIn && (
              <span
                title={syncStatus === 'synced' ? 'Mit Handy synchronisiert' : 'Synchronisiert...'}
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: syncStatus === 'synced' ? '#38bdf8' : '#fbbf24',
                }}
              />
            )}
          </div>

          {/* Status line */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 10px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.09)',
              fontSize: '0.76rem',
              fontWeight: 700,
              color: '#e2e8f0',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: statusDotColor,
                boxShadow: `0 0 8px ${statusDotColor}`,
              }}
            />
            <span>
              {statusInfo.cardLabel}
              {statusInfo.cardDetail ? ` · ${statusInfo.cardDetail}` : ''}
            </span>
          </div>

          {/* Primary Kommen / Gehen Watch Action */}
          <button
            type="button"
            onPointerDown={handleBtnPointerDown}
            onPointerUp={clearHold}
            onPointerLeave={clearHold}
            onPointerCancel={clearHold}
            onClick={handleMainAction}
            style={{
              width: '100%',
              minHeight: 68,
              borderRadius: 999,
              border: holdingFeierabend
                ? '2px solid #d8b4fe'
                : '2px solid rgba(255,255,255,0.28)',
              background: holdingFeierabend
                ? '#7c3aed'
                : actionMode === 'go'
                ? 'var(--secondary-color)'
                : 'var(--primary-color)',
              color: '#ffffff',
              fontSize: '1.38rem',
              fontWeight: 900,
              letterSpacing: '0.4px',
              cursor: 'pointer',
              boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'transform 0.14s ease, background-color 0.2s ease',
            }}
          >
            <span>{holdingFeierabend ? 'Feierabend…' : actionMode === 'go' ? 'Gehen' : 'Kommen'}</span>
            {actionMode === 'go' && !holdingFeierabend && (
              <span style={{ fontSize: '0.62rem', fontWeight: 700, opacity: 0.85, marginTop: -2 }}>
                Halten = Feierabend
              </span>
            )}
          </button>

          {/* Pausenwächter Watch Widget */}
          {pauseWatcher.visible ? (
            <button
              type="button"
              onClick={() => {
                safeVibrate(6);
                setPeek45((v) => !v);
              }}
              style={{
                width: '92%',
                padding: '7px 10px',
                borderRadius: 16,
                border:
                  pauseWatcher.stage === '45m'
                    ? '1px solid rgba(251,191,36,0.55)'
                    : '1px solid rgba(255,255,255,0.18)',
                background:
                  pauseWatcher.stage === '45m'
                    ? 'rgba(146, 64, 14, 0.55)'
                    : 'rgba(15, 23, 42, 0.78)',
                color: '#ffffff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '0.68rem', fontWeight: 700, opacity: 0.88 }}>
                ⏱️ {pauseWatcher.badgeText}
              </span>
              <strong
                style={{
                  fontSize: '1.22rem',
                  fontVariantNumeric: 'tabular-nums',
                  letterSpacing: '0.6px',
                  lineHeight: 1.15,
                }}
              >
                {formatSecsToHhMmSs(pauseWatcher.remainingSecs)}
              </strong>
              {sollClock && (
                <span style={{ fontSize: '0.64rem', opacity: 0.75 }}>
                  Soll um {sollClock.slice(0, 5)}
                </span>
              )}
            </button>
          ) : (
            <div style={{ fontSize: '0.72rem', opacity: 0.72, padding: '4px 8px' }}>
              {sollClock
                ? `Soll erreicht um ${sollClock.slice(0, 5)}`
                : statusInfo.state === 'final'
                ? 'Schönen Feierabend!'
                : 'Pausenwächter startet beim Stempeln'}
            </div>
          )}

          {/* Watch Cloud-Sync Sign-In button if not signed in */}
          {!isSignedIn && (
            <button
              type="button"
              onClick={onSignIn}
              style={{
                padding: '5px 12px',
                borderRadius: 999,
                border: '1px solid rgba(56,189,248,0.5)',
                background: 'rgba(14,165,233,0.2)',
                color: '#bae6fd',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ☁️ Sync anmelden
            </button>
          )}
        </div>
      </div>

      {/* Preview exit control shown on Smartphone / Desktop, hidden on real Watch viewport */}
      <div
        className="watch-desktop-exit"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          maxWidth: 340,
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
          Pixel Watch Ansicht (Wear OS) · Echtzeit-Sync aktiv, sobald auf Handy &amp; Uhr angemeldet
        </div>
        <button
          type="button"
          onClick={onExitWatchMode}
          style={{
            padding: '9px 18px',
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.25)',
            background: 'rgba(255,255,255,0.1)',
            color: '#ffffff',
            fontSize: '0.86rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ← Zur Smartphone-App
        </button>
      </div>
    </div>
  );
};
