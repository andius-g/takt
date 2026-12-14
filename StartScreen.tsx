import React, { useEffect, useRef, useState } from 'react';
import { AppSettings, DayRecord, MainScreen } from './timeTracking';
import {
  computePauseWatcher,
  computeSollTargetClock,
  format2,
  formatGermanDate,
  formatSecsToHhMmSs,
  formatSignedHhMm,
  getDateKey,
  getDayBreakdown,
  getStampStatusInfo,
  isSessionOpen,
} from './timeEngine';
import { ICON_ASSETS, safeVibrate } from './themeEngine';
import { AppBgScribbles } from './AppBgScribbles';

interface Props {
  now: Date;
  settings: AppSettings;
  todayRecord: DayRecord | null;
  greetingText: string;
  farewellSleep: boolean;
  onStampCome: () => void;
  onStampGo: () => void;
  onFinalizeFeierabend: () => void;
  onWakeFromSleep: () => void;
  onNavigate: (screen: MainScreen) => void;
}

const PHI_THRESHOLD_PX = Math.round(48 * 1.618); // ~78px

export const StartScreen: React.FC<Props> = ({
  now,
  settings,
  todayRecord,
  greetingText,
  farewellSleep,
  onStampCome,
  onStampGo,
  onFinalizeFeierabend,
  onWakeFromSleep,
  onNavigate,
}) => {
  const openSession = isSessionOpen(todayRecord?.sessions || []);
  const actionMode: 'come' | 'go' = openSession ? 'go' : 'come';
  const statusInfo = getStampStatusInfo(todayRecord);
  const dateKey = getDateKey(now);
  const clockStr = `${format2(now.getHours())}:${format2(now.getMinutes())}:${format2(now.getSeconds())}`;
  const dateStr = formatGermanDate(now);
  const heroIcon = (ICON_ASSETS[settings.appIconTheme] || ICON_ASSETS.blue).icon192;

  // Feierabend-Orb long-press & drag state
  const [orbActive, setOrbActive] = useState(false);
  const [orbOffset, setOrbOffset] = useState({ x: 0, y: 0 });
  const [orbDecision, setOrbDecision] = useState<'finalize' | 'cancel' | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const orbOriginRef = useRef({ x: 0, y: 0 });
  const suppressClickRef = useRef(false);
  const orbDecisionRef = useRef<'finalize' | 'cancel' | null>(null);

  // 45er-Vorschau peek on Pausenwächter hold
  const [peek45, setPeek45] = useState(false);
  const peekTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
      if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
    };
  }, []);

  const sollModeMatch =
    settings.sollWidgetMode === 'both' ||
    (settings.sollWidgetMode === 'go' && actionMode === 'go') ||
    (settings.sollWidgetMode === 'come' && actionMode === 'come');
  const sollTargetClock =
    settings.sollWidgetEnabled && sollModeMatch
      ? computeSollTargetClock(todayRecord, settings, now)
      : null;

  const pauseModeMatch =
    settings.pauseWatcherMode === 'both' ||
    (settings.pauseWatcherMode === 'go' && actionMode === 'go') ||
    (settings.pauseWatcherMode === 'come' && actionMode === 'come');
  const pauseWatcher =
    settings.pauseWatcherEnabled && pauseModeMatch
      ? computePauseWatcher(todayRecord, now, peek45)
      : { visible: false, stage: '30m' as const, isPeek45: false, badgeText: '', limitClockStr: '', remainingSecs: 0, progressRatio: 0 };

  // Daily balance for Feierabend sleep mode
  const todayBreakdown = getDayBreakdown(todayRecord, null, settings.smokeMinutesPerBreak);
  const dow = now.getDay();
  const sollSecsToday = dow === 0 || dow === 6 ? 0 : settings.sollHours * 3600 + settings.sollMinutes * 60;
  const farewellSaldoText = formatSignedHhMm(todayBreakdown.netSecs - sollSecsToday);

  const handleActionPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (actionMode !== 'go') return;
    if (e.button !== undefined && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    orbOriginRef.current = { x: e.clientX, y: e.clientY };
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      setOrbActive(true);
      setOrbOffset({ x: 0, y: 0 });
      setOrbDecision(null);
      orbDecisionRef.current = null;
      safeVibrate([12, 25, 16]);
    }, 420);
  };

  const handleActionPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!orbActive) {
      if (holdTimerRef.current) {
        const moveDist = Math.hypot(
          e.clientX - orbOriginRef.current.x,
          e.clientY - orbOriginRef.current.y
        );
        if (moveDist > 18) {
          window.clearTimeout(holdTimerRef.current);
          holdTimerRef.current = null;
        }
      }
      return;
    }
    const dx = e.clientX - orbOriginRef.current.x;
    const dy = e.clientY - orbOriginRef.current.y;
    setOrbOffset({ x: dx, y: dy });

    let nextDecision: 'finalize' | 'cancel' | null = null;
    if (dy <= -PHI_THRESHOLD_PX) nextDecision = 'finalize';
    else if (dy >= PHI_THRESHOLD_PX) nextDecision = 'cancel';

    if (nextDecision !== orbDecisionRef.current) {
      orbDecisionRef.current = nextDecision;
      setOrbDecision(nextDecision);
      if (nextDecision) safeVibrate(8);
    }
  };

  const endOrbInteraction = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (!orbActive) return;
    const decision = orbDecisionRef.current;
    setOrbActive(false);
    setOrbOffset({ x: 0, y: 0 });
    setOrbDecision(null);
    orbDecisionRef.current = null;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 150);

    if (decision === 'finalize') {
      onFinalizeFeierabend();
    }
  };

  const handleActionClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    safeVibrate(10);
    if (actionMode === 'come') onStampCome();
    else onStampGo();
  };

  const actionTitle = orbActive
    ? orbDecision === 'finalize'
      ? 'Schluss'
      : orbDecision === 'cancel'
      ? 'Zurück'
      : 'Orb'
    : actionMode === 'go'
    ? 'Gehen'
    : 'Kommen';

  const statusClass =
    statusInfo.state === 'final'
      ? 'is-finalized'
      : statusInfo.state === 'in'
      ? 'is-stamped-in'
      : statusInfo.state === 'out'
      ? 'is-stamped-out'
      : 'is-neutral';

  return (
    <section
      className={`welcome-overlay${orbActive ? ' orb-active' : ''}${farewellSleep ? ' is-farewell-sleep' : ''}`}
      aria-label="Start"
    >
      <AppBgScribbles
        selectedScribbles={settings.selectedScribbles}
        scribbleSizePct={settings.scribbleSizePct}
        dateKey={dateKey}
        variant="welcome"
        modeOffset={actionMode === 'go' ? 7919 : 0}
        orbActive={orbActive}
        paused={farewellSleep}
      />

      <div className="welcome-top-area">
        <div className="welcome-date-sub">{dateStr}</div>
        <h1 className="welcome-greeting">{greetingText}</h1>

        <div
          className="welcome-favicon-hero"
          onClick={() => {
            if (farewellSleep) {
              safeVibrate(8);
              onWakeFromSleep();
            }
          }}
          title={farewellSleep ? 'Tippen zum Aufwecken' : undefined}
        >
          <img src={heroIcon} alt="7:58 Logo" draggable={false} />
        </div>

        {farewellSleep && (
          <>
            <div className="welcome-farewell-saldo">{farewellSaldoText}</div>
            <div className="welcome-wake-hint">Tippen zum Aufwecken</div>
          </>
        )}
      </div>

      <div className="welcome-actions-stack">
        {orbActive && (
          <div
            style={{
              fontSize: '0.76em',
              fontWeight: 700,
              opacity: 0.9,
              marginBottom: 4,
              letterSpacing: '0.3px',
            }}
          >
            ↑ Hochziehen: Feierabend · ↓ Runter: Abbrechen
          </div>
        )}

        <button
          type="button"
          className={`btn-welcome-action${actionMode === 'go' ? ' mode-go' : ''}${
            orbActive ? ' is-round-drag' : ''
          }${orbDecision === 'finalize' ? ' armed-finalize' : ''}${
            orbDecision === 'cancel' ? ' armed-cancel' : ''
          }`}
          style={
            orbActive
              ? { transform: `translate3d(${orbOffset.x.toFixed(1)}px, ${orbOffset.y.toFixed(1)}px, 0)` }
              : undefined
          }
          onPointerDown={handleActionPointerDown}
          onPointerMove={handleActionPointerMove}
          onPointerUp={endOrbInteraction}
          onPointerCancel={endOrbInteraction}
          onClick={handleActionClick}
        >
          <strong>{actionTitle}</strong>
        </button>

        <div className={`welcome-status-card ${statusClass}`} aria-live="polite">
          <div className="wsc-main-row">
            <span className="status-dot" />
            <span className="wsc-title">{statusInfo.cardLabel}</span>
          </div>
          {statusInfo.cardDetail && <div className="wsc-sub">{statusInfo.cardDetail}</div>}
        </div>

        {sollTargetClock && (
          <div className="welcome-soll-widget" aria-live="polite">
            <div className="wsw-top-row">
              <span className="wsw-badge">Soll erreicht um</span>
              <span className="wsw-soll-info">
                Soll {format2(settings.sollHours)}:{format2(settings.sollMinutes)}h
              </span>
            </div>
            <div className="wsw-target-time">{sollTargetClock}</div>
          </div>
        )}

        {pauseWatcher.visible && (
          <div
            className={`welcome-pause-widget${
              pauseWatcher.stage === '45m' ? ' is-warner-45' : ''
            }${peek45 ? ' is-peeking-45' : ''}`}
            onPointerDown={(e) => {
              if (e.button !== undefined && e.button !== 0) return;
              if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
              peekTimerRef.current = window.setTimeout(() => {
                setPeek45(true);
                safeVibrate(8);
              }, 200);
            }}
            onPointerUp={() => {
              if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
              setPeek45(false);
            }}
            onPointerLeave={() => {
              if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
              setPeek45(false);
            }}
            onPointerCancel={() => {
              if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
              setPeek45(false);
            }}
            onContextMenu={(e) => e.preventDefault()}
            title="Gedrückt halten für 45er-Vorschau"
          >
            <div className="wpw-top-row">
              <span className="wpw-badge">{pauseWatcher.badgeText}</span>
              <span className="wpw-limit-time">{pauseWatcher.limitClockStr}</span>
            </div>
            <div className="wpw-countdown">{formatSecsToHhMmSs(pauseWatcher.remainingSecs)}</div>
          </div>
        )}

        <button type="button" className="btn-welcome-menu" onClick={() => onNavigate('clock')}>
          <div className="welcome-big-clock">{clockStr}</div>
          <div className="welcome-menu-hint">Zur Uhr →</div>
        </button>

        <div className="nav-compass-hint">
          <button type="button" className="nav-compass-btn" onClick={() => onNavigate('week')}>
            ← Woche
          </button>
          <button type="button" className="nav-compass-btn" onClick={() => onNavigate('menu')}>
            ↓ Menü · ↑ Start
          </button>
          <button type="button" className="nav-compass-btn" onClick={() => onNavigate('clock')}>
            Uhr →
          </button>
        </div>
      </div>
    </section>
  );
};
