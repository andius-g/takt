import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Watch } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  AppSettings,
  DayRecord,
  KeypadRequest,
  MainScreen,
} from './timeTracking';
import {
  formatPhraseText,
  getCurrentPhrase,
  getDefaultGreetingText,
  getRotatedPhrase,
} from './phrases';
import {
  computePauseWatcher,
  format2,
  formatGermanDate,
  getDateKey,
  getNowTimeParts,
  isSessionOpen,
} from './timeEngine';
import {
  loadLocalDays,
  loadLocalSettings,
  sanitizeDayRecord,
  sanitizeSettings,
  saveLocalDays,
  saveLocalSettings,
} from './storage';
import {
  deleteDayFromCloud,
  ensureUserProfileDoc,
  saveDayToCloud,
  saveSettingsToCloud,
  subscribeToUserDays,
  subscribeToUserSettings,
  syncLocalDaysToCloud,
} from './firestoreSync';
import { applyThemeToDocument, safeVibrate, showAppNotification } from './themeEngine';
import { AppBgScribbles } from './AppBgScribbles';
import { StartScreen } from './StartScreen';
import { DayScreen } from './DayScreen';
import { WeekScreen } from './WeekScreen';
import { SettingsScreen } from './SettingsScreen';
import { WatchScreen } from './WatchScreen';
import { CustomKeypad } from './CustomKeypad';
import { OfflineIndicator } from './PWAInstallButton';

function detectInitialScreen(): MainScreen {
  if (typeof window === 'undefined') return 'start';
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  if (
    params.get('mode') === 'watch' ||
    hash.includes('watch') ||
    path.includes('/watch') ||
    window.innerWidth <= 320
  ) {
    return 'watch';
  }
  return 'start';
}

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [settings, setSettings] = useState<AppSettings>(() => loadLocalSettings());
  const [daysMap, setDaysMap] = useState<Record<string, DayRecord>>(() => loadLocalDays());
  const [screen, setScreen] = useState<MainScreen>(() => detectInitialScreen());
  const [weekOffset, setWeekOffset] = useState(0);
  const [farewellSleep, setFarewellSleep] = useState(false);

  // Greeting / Farewell phrase display state
  const [phraseSeed, setPhraseSeed] = useState(0);
  const [farewellDisplayText, setFarewellDisplayText] = useState<string | null>(null);

  // Firebase Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'synced' | 'syncing' | 'offline'>('idle');
  const profileReadyUidRef = useRef<string | null>(null);
  const settingsSyncTimerRef = useRef<number | null>(null);

  // Custom Keypad & Toast state
  const [keypadReq, setKeypadReq] = useState<KeypadRequest | null>(null);
  const [activeKeypadId, setActiveKeypadId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Touch swipe tracking (4-way compass navigation)
  const swipeStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // 1-second live clock + midnight rollover detection
  const lastDateKeyRef = useRef(getDateKey(now));
  useEffect(() => {
    const id = window.setInterval(() => {
      const nextNow = new Date();
      setNow(nextNow);
      const nextKey = getDateKey(nextNow);
      if (nextKey !== lastDateKeyRef.current) {
        lastDateKeyRef.current = nextKey;
        setFarewellSleep(false);
        setFarewellDisplayText(null);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Apply OKLCH theme variables, data-style, theme-color meta, and dynamic 7:58 favicon
  useEffect(() => {
    applyThemeToDocument(settings, screen === 'start' || screen === 'watch');
  }, [settings, screen]);

  // Persist locally on every change
  useEffect(() => {
    saveLocalSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveLocalDays(daysMap);
  }, [daysMap]);

  // Firebase Auth & Real-time Firestore Subscription (NEVER writes back inside onSnapshot!)
  const localSettingsRef = useRef(settings);
  localSettingsRef.current = settings;
  const localDaysRef = useRef(daysMap);
  localDaysRef.current = daysMap;

  useEffect(() => {
    let unsubSettings: (() => void) | null = null;
    let unsubDays: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (unsubSettings) {
        unsubSettings();
        unsubSettings = null;
      }
      if (unsubDays) {
        unsubDays();
        unsubDays = null;
      }
      profileReadyUidRef.current = null;
      setUser(nextUser);

      if (!nextUser) {
        setSyncStatus('idle');
        return;
      }

      setSyncStatus('syncing');
      try {
        // Master Gate: Ensure /users/{uid} exists BEFORE any /days writes or reads
        const cloudSettings = await ensureUserProfileDoc(nextUser.uid, localSettingsRef.current);
        if (cancelled) return;
        profileReadyUidRef.current = nextUser.uid;
        setSettings(cloudSettings);

        // Merge any local days that don't yet exist in Firestore
        await syncLocalDaysToCloud(nextUser.uid, localDaysRef.current, false);
        if (cancelled) return;

        // Subscribe to real-time updates from other devices (e.g., Pixel Watch <-> Smartphone)
        unsubSettings = subscribeToUserSettings(
          nextUser.uid,
          (remoteSettings) => {
            setSettings(remoteSettings);
            setSyncStatus('synced');
          },
          () => {
            setSyncStatus('offline');
          }
        );

        unsubDays = subscribeToUserDays(
          nextUser.uid,
          cloudSettings.smokeMinutesPerBreak,
          (remoteDays) => {
            setDaysMap((prev) => {
              // Keep local-only entries outside 400-doc window while applying authoritative cloud state
              const merged = { ...prev };
              for (const [k, v] of Object.entries(remoteDays)) {
                merged[k] = v;
              }
              return merged;
            });
            setSyncStatus('synced');
          },
          () => {
            setSyncStatus('offline');
          }
        );

        setSyncStatus('synced');
      } catch {
        if (!cancelled) {
          setSyncStatus('offline');
          showToast('Cloud-Sync aktuell offline – lokal gespeichert');
        }
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubSettings) unsubSettings();
      if (unsubDays) unsubDays();
    };
  }, [showToast]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      safeVibrate(10);
      showToast('Mit Google Cloud-Sync verbunden');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        showToast('Anmeldung fehlgeschlagen. Bitte erneut versuchen.');
      }
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      profileReadyUidRef.current = null;
      setSyncStatus('idle');
      showToast('Abgemeldet – App läuft lokal weiter');
    } catch {
      showToast('Abmelden fehlgeschlagen');
    }
  }, [showToast]);

  // Debounced settings sync to Firestore (avoids spamming writes while dragging color wheel/sliders)
  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = sanitizeSettings({ ...prev, ...patch });
      if (profileReadyUidRef.current) {
        const uid = profileReadyUidRef.current;
        setSyncStatus('syncing');
        if (settingsSyncTimerRef.current) {
          window.clearTimeout(settingsSyncTimerRef.current);
        }
        settingsSyncTimerRef.current = window.setTimeout(() => {
          saveSettingsToCloud(uid, next)
            .then(() => setSyncStatus('synced'))
            .catch(() => setSyncStatus('offline'));
        }, 900);
      }
      return next;
    });
  }, []);

  const handleSaveDay = useCallback(
    (dateKey: string, record: DayRecord) => {
      const clean = sanitizeDayRecord(record, localSettingsRef.current.smokeMinutesPerBreak);
      setDaysMap((prev) => ({ ...prev, [dateKey]: clean }));
      if (profileReadyUidRef.current) {
        const uid = profileReadyUidRef.current;
        setSyncStatus('syncing');
        saveDayToCloud(uid, dateKey, clean)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('offline'));
      }
    },
    []
  );

  const handleDeleteDay = useCallback((dateKey: string) => {
    setDaysMap((prev) => {
      const next = { ...prev };
      delete next[dateKey];
      return next;
    });
    if (profileReadyUidRef.current) {
      const uid = profileReadyUidRef.current;
      setSyncStatus('syncing');
      deleteDayFromCloud(uid, dateKey)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('offline'));
    }
  }, []);

  const handleImportBackup = useCallback(
    (imported: { settings: AppSettings; days: Record<string, DayRecord> }) => {
      const cleanSettings = sanitizeSettings(imported.settings);
      setSettings(cleanSettings);
      setDaysMap(imported.days);
      if (profileReadyUidRef.current) {
        const uid = profileReadyUidRef.current;
        setSyncStatus('syncing');
        Promise.all([
          saveSettingsToCloud(uid, cleanSettings),
          syncLocalDaysToCloud(uid, imported.days, true),
        ])
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('offline'));
      }
    },
    []
  );

  const todayKey = getDateKey(now);
  const todayRecord = daysMap[todayKey] || null;

  // Local Push pre-warning notification checker for 30m and 45m pause boundaries
  useEffect(() => {
    if (!settings.pauseNotifyEnabled) return;
    const pw = computePauseWatcher(todayRecord, now, false);
    if (!pw.visible) return;
    const leadSecs = settings.pauseNotifyLeadMins * 60;
    if (pw.remainingSecs > 0 && pw.remainingSecs <= leadSecs) {
      const flagKey = `notified_p${pw.stage}_${todayKey}`;
      try {
        if (localStorage.getItem(flagKey) === '1') return;
        localStorage.setItem(flagKey, '1');
      } catch {
        return;
      }
      const label = pw.stage === '45m' ? '45-Min-Grenze (9:45h)' : '30-Min-Grenze (6:30h)';
      showAppNotification(
        `⏱️ Pausenwächter: ${label}`,
        `Noch ${Math.ceil(pw.remainingSecs / 60)} Min (${pw.limitClockStr}).`,
        flagKey,
        settings.appIconTheme
      );
    }
  }, [now, todayKey, todayRecord, settings.pauseNotifyEnabled, settings.pauseNotifyLeadMins, settings.appIconTheme]);

  // Stamp Actions (shared between StartScreen and Pixel Watch)
  const handleStampCome = useCallback(() => {
    const stampNow = new Date();
    const key = getDateKey(stampNow);
    const tp = getNowTimeParts(stampNow);
    const existing = localDaysRef.current[key];
    const prevSessions = existing?.sessions ? [...existing.sessions] : [];
    const nextSessions = [...prevSessions, { start: tp, end: null }];
    const nextRecord: DayRecord = {
      status: 'work',
      sessions: nextSessions,
      smokeCount: existing?.smokeCount || 0,
      smokeTotalMins: (existing?.smokeCount || 0) * localSettingsRef.current.smokeMinutesPerBreak,
      dayFinalized: false,
    };
    handleSaveDay(key, nextRecord);
    setFarewellSleep(false);
    setFarewellDisplayText(null);
    if (localSettingsRef.current.phrasesEnabled) {
      getRotatedPhrase('greeting', localSettingsRef.current.userName);
      setPhraseSeed((n) => n + 1);
    }
    showToast(`Eingestempelt um ${tp.h}:${tp.m}`);
  }, [handleSaveDay, showToast]);

  const handleStampGo = useCallback(() => {
    const stampNow = new Date();
    const key = getDateKey(stampNow);
    const tp = getNowTimeParts(stampNow);
    const existing = localDaysRef.current[key];
    const prevSessions = existing?.sessions ? existing.sessions.map((s) => ({ ...s })) : [];

    // Close the last open session
    let closed = false;
    for (let i = prevSessions.length - 1; i >= 0; i--) {
      if (prevSessions[i].start && (!prevSessions[i].end || prevSessions[i].end?.h === '')) {
        prevSessions[i].end = tp;
        closed = true;
        break;
      }
    }
    if (!closed) {
      prevSessions.push({ start: tp, end: tp });
    }

    const nextRecord: DayRecord = {
      status: existing?.status || 'work',
      sessions: prevSessions,
      smokeCount: existing?.smokeCount || 0,
      smokeTotalMins: (existing?.smokeCount || 0) * localSettingsRef.current.smokeMinutesPerBreak,
      dayFinalized: false,
    };
    handleSaveDay(key, nextRecord);
    showToast(`Ausgestempelt um ${tp.h}:${tp.m}`);
  }, [handleSaveDay, showToast]);

  const handleFinalizeFeierabend = useCallback(() => {
    const stampNow = new Date();
    const key = getDateKey(stampNow);
    const tp = getNowTimeParts(stampNow);
    const existing = localDaysRef.current[key];
    const prevSessions = existing?.sessions ? existing.sessions.map((s) => ({ ...s })) : [];

    for (let i = prevSessions.length - 1; i >= 0; i--) {
      if (prevSessions[i].start && (!prevSessions[i].end || prevSessions[i].end?.h === '')) {
        prevSessions[i].end = tp;
        break;
      }
    }

    const nextRecord: DayRecord = {
      status: existing?.status || 'work',
      sessions: prevSessions,
      smokeCount: existing?.smokeCount || 0,
      smokeTotalMins: (existing?.smokeCount || 0) * localSettingsRef.current.smokeMinutesPerBreak,
      dayFinalized: true,
    };
    handleSaveDay(key, nextRecord);

    // Pick farewell text
    const s = localSettingsRef.current;
    let farewellTxt = '';
    if (s.phrasesEnabled) {
      farewellTxt = getRotatedPhrase('farewell', s.userName);
    } else if (s.phraseFarewellCustom.trim()) {
      farewellTxt = formatPhraseText(s.phraseFarewellCustom, s.userName);
    } else if (s.phraseFarewellSelected.trim()) {
      farewellTxt = formatPhraseText(s.phraseFarewellSelected, s.userName);
    } else {
      farewellTxt = formatPhraseText('Schönen Feierabend, [Name]!', s.userName);
    }
    setFarewellDisplayText(farewellTxt);
    setFarewellSleep(true);
    setPhraseSeed((n) => n + 1);
    showToast(`Feierabend um ${tp.h}:${tp.m}`);
  }, [handleSaveDay, showToast]);

  const handleWakeFromSleep = useCallback(() => {
    setFarewellSleep(false);
    setFarewellDisplayText(null);
  }, []);

  // Bidirectional Bluetooth bridge when running inside the native Android + Wear OS shell
  useEffect(() => {
    const win = window as unknown as {
      WearBridge?: { syncStateToWatch?: (payloadJson: string) => void };
      __onWatchAction?: (action: string) => void;
    };

    win.__onWatchAction = (action: string) => {
      if (action === 'come') handleStampCome();
      else if (action === 'go') handleStampGo();
      else if (action === 'finalize') handleFinalizeFeierabend();
    };

    if (win.WearBridge?.syncStateToWatch) {
      const payload = {
        dateKey: todayKey,
        todayRecord: todayRecord || {
          status: 'work',
          sessions: [],
          smokeCount: 0,
          smokeTotalMins: 0,
          dayFinalized: false,
        },
        sollHours: settings.sollHours,
        sollMinutes: settings.sollMinutes,
        smokeMinutesPerBreak: settings.smokeMinutesPerBreak,
        pauseNotifyLeadMins: settings.pauseNotifyLeadMins,
        appHue: settings.appHue,
        updatedAtMs: Date.now(),
      };
      try {
        win.WearBridge.syncStateToWatch(JSON.stringify(payload));
      } catch {
        // ignore bridge error outside Android WebView
      }
    }

    return () => {
      delete win.__onWatchAction;
    };
  }, [
    todayKey,
    todayRecord,
    settings.sollHours,
    settings.sollMinutes,
    settings.smokeMinutesPerBreak,
    settings.pauseNotifyLeadMins,
    settings.appHue,
    handleStampCome,
    handleStampGo,
    handleFinalizeFeierabend,
  ]);

  // Compute greeting text for StartScreen
  const greetingText = useMemo(() => {
    void phraseSeed;
    if (farewellSleep && farewellDisplayText) {
      return farewellDisplayText;
    }
    const open = isSessionOpen(todayRecord?.sessions || []);
    if (todayRecord?.dayFinalized && !open) {
      if (settings.phrasesEnabled) {
        return getCurrentPhrase('farewell', settings.userName);
      }
      if (settings.phraseFarewellCustom.trim()) {
        return formatPhraseText(settings.phraseFarewellCustom, settings.userName);
      }
      if (settings.phraseFarewellSelected.trim()) {
        return formatPhraseText(settings.phraseFarewellSelected, settings.userName);
      }
      return formatPhraseText('Schönen Feierabend, [Name]!', settings.userName);
    }

    if (settings.phrasesEnabled) {
      return getCurrentPhrase('greeting', settings.userName);
    }
    if (settings.phraseGreetingCustom.trim()) {
      return formatPhraseText(settings.phraseGreetingCustom, settings.userName);
    }
    if (settings.phraseGreetingSelected.trim()) {
      return formatPhraseText(settings.phraseGreetingSelected, settings.userName);
    }
    return getDefaultGreetingText(settings.userName);
  }, [phraseSeed, farewellSleep, farewellDisplayText, todayRecord, settings]);

  const closeKeypad = useCallback(() => {
    setKeypadReq(null);
    setActiveKeypadId(null);
  }, []);

  const navigateTo = useCallback(
    (next: MainScreen) => {
      closeKeypad();
      if (next !== 'start') {
        setFarewellSleep(false);
      }
      setScreen(next);
    },
    [closeKeypad]
  );

  // 4-way swipe navigation on touch devices (← Woche, → Uhr, ↑ Start, ↓ Menü)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (screen === 'watch' || keypadReq || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const ignore = Boolean(
      target?.closest(
        'input, select, textarea, canvas, .modal-overlay, .custom-keypad-sheet, .kw-merged-swipebar, .btn-welcome-action, .welcome-pause-widget'
      )
    );
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      ignore,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.ignore || screen === 'watch' || keypadReq || e.changedTouches.length !== 1) {
      return;
    }
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 62) return;

    if (absX > absY * 1.25) {
      // Horizontal swipe
      if (screen === 'start') {
        if (dx < 0) navigateTo('clock'); // Swipe left -> Uhr
        else navigateTo('week'); // Swipe right -> Woche
      } else if (screen === 'clock') {
        if (dx > 0) navigateTo('week');
      } else if (screen === 'week') {
        if (dx < 0) navigateTo('clock');
      }
    } else if (absY > absX * 1.4) {
      // Vertical swipe (only from top/bottom edge on scrollable views, or anywhere on Start)
      if (screen === 'start') {
        if (dy < -75) navigateTo('menu'); // Swipe up -> Menü
      } else if (screen === 'menu') {
        if (dy > 85) navigateTo('clock');
      }
    }
  };

  const clockStr = `${format2(now.getHours())}:${format2(now.getMinutes())}:${format2(now.getSeconds())}`;
  const dateStr = formatGermanDate(now);

  return (
    <div
      className="app-root-shell"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="edge-bg-layer" aria-hidden="true" />

      {screen !== 'start' && screen !== 'watch' && (
        <AppBgScribbles
          selectedScribbles={settings.selectedScribbles}
          scribbleSizePct={settings.scribbleSizePct}
          dateKey={todayKey}
          variant="app"
        />
      )}

      {/* ==================== SCREEN 5: PIXEL WATCH MODE ==================== */}
      {screen === 'watch' && (
        <WatchScreen
          now={now}
          settings={settings}
          todayRecord={todayRecord}
          isSignedIn={Boolean(user)}
          syncStatus={syncStatus}
          onSignIn={handleSignIn}
          onStampCome={handleStampCome}
          onStampGo={handleStampGo}
          onFinalizeFeierabend={handleFinalizeFeierabend}
          onExitWatchMode={() => navigateTo('start')}
        />
      )}

      {/* ==================== SCREEN 1: START (KOMMEN / GEHEN) ==================== */}
      {screen === 'start' && (
        <StartScreen
          now={now}
          settings={settings}
          todayRecord={todayRecord}
          greetingText={greetingText}
          farewellSleep={farewellSleep}
          onStampCome={handleStampCome}
          onStampGo={handleStampGo}
          onFinalizeFeierabend={handleFinalizeFeierabend}
          onWakeFromSleep={handleWakeFromSleep}
          onNavigate={navigateTo}
        />
      )}

      {/* ==================== SCREENS 2–4: UHR / WOCHE / MENÜ ==================== */}
      {screen !== 'start' && screen !== 'watch' && (
        <div className="container-v2">
          <header className="top-header-card">
            <div
              className="live-clock-box"
              role="button"
              tabIndex={0}
              title="Zum Startbildschirm (Kommen / Gehen)"
              onClick={() => navigateTo('start')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') navigateTo('start');
              }}
            >
              <div className="live-time">{clockStr}</div>
              <div className="live-weekday">{dateStr}</div>
            </div>

            <div className="header-actions">
              <button
                type="button"
                className="tab-btn"
                title="Pixel Watch Ansicht"
                aria-label="Pixel Watch Ansicht"
                style={{ backgroundColor: 'var(--secondary-color)' }}
                onClick={() => navigateTo('watch')}
              >
                <Watch size={20} />
              </button>

              <button
                type="button"
                className="tab-btn"
                title={screen === 'week' ? 'Zur Tagesansicht (Uhr)' : 'Zur Wochenübersicht'}
                aria-label={screen === 'week' ? 'Zur Tagesansicht' : 'Zur Wochenübersicht'}
                onClick={() => navigateTo(screen === 'week' ? 'clock' : 'week')}
              >
                {screen === 'week' ? (
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <polyline points="12 7 12 12 15.5 14" />
                  </svg>
                ) : (
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                className="settings-btn"
                title="Menü & Einstellungen"
                aria-label="Menü"
                onClick={() => navigateTo(screen === 'menu' ? 'clock' : 'menu')}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                >
                  <line x1="4" y1="7" x2="20" y2="7" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <line x1="4" y1="17" x2="20" y2="17" />
                </svg>
              </button>
            </div>
          </header>

          <main className={`views-stage${keypadReq ? ' keypad-open-pad' : ''}`}>
            {screen === 'clock' && (
              <DayScreen
                now={now}
                settings={settings}
                todayRecord={todayRecord}
                onUpdateTodayRecord={(next) => handleSaveDay(todayKey, next)}
                onOpenKeypad={(req) => setKeypadReq(req)}
                activeKeypadId={activeKeypadId}
                onSetActiveKeypadId={setActiveKeypadId}
              />
            )}

            {screen === 'week' && (
              <WeekScreen
                now={now}
                settings={settings}
                daysMap={daysMap}
                weekOffset={weekOffset}
                onChangeWeekOffset={setWeekOffset}
                onSaveDay={handleSaveDay}
                onDeleteDay={handleDeleteDay}
                onOpenKeypad={(req) => setKeypadReq(req)}
                onCloseKeypad={closeKeypad}
              />
            )}

            {screen === 'menu' && (
              <SettingsScreen
                settings={settings}
                daysMap={daysMap}
                userEmail={user?.email || null}
                syncStatus={syncStatus}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onUpdateSettings={handleUpdateSettings}
                onImportBackup={handleImportBackup}
                onBackToClock={() => navigateTo('clock')}
                onOpenWatchMode={() => navigateTo('watch')}
                onOpenKeypad={(req) => setKeypadReq(req)}
                onShowToast={showToast}
              />
            )}
          </main>
        </div>
      )}

      {/* CUSTOM APP KEYPAD */}
      <CustomKeypad request={keypadReq} onClose={closeKeypad} />

      {/* INLINE TOAST FEEDBACK */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: 'calc(env(safe-area-inset-top, 0px) + 14px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 5000,
            padding: '8px 16px',
            borderRadius: 999,
            backgroundColor: 'rgba(15, 23, 42, 0.92)',
            color: '#ffffff',
            fontSize: '0.84em',
            fontWeight: 700,
            boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
            whiteSpace: 'nowrap',
            maxWidth: '90vw',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {toastMsg}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
