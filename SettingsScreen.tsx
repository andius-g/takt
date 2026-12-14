import React, { useRef, useState } from 'react';
import { Cloud, CloudOff, Copy, Check, Watch, LogOut } from 'lucide-react';
import {
  AppIconTheme,
  AppSettings,
  AppStyleMode,
  DayRecord,
  KeyboardMode,
  KeypadRequest,
  WidgetVisibilityMode,
} from './timeTracking';
import { PHRASES } from './phrases';
import { SCRIBBLE_ICONS, SCRIBBLE_MAP } from './scribbles';
import { format2 } from './timeEngine';
import {
  exportBackupJsonFile,
  formatBackupBadge,
  getLastBackupIso,
  parseBackupJson,
} from './storage';
import { generateMonthlyPdf } from './pdfExport';
import { ICON_ASSETS, safeVibrate, showAppNotification } from './themeEngine';
import { ColorWheelCanvas } from './ColorWheelCanvas';
import { PWAInstallButton } from './PWAInstallButton';

type Subpage = 'main' | 'work' | 'widgets' | 'design';

interface Props {
  settings: AppSettings;
  daysMap: Record<string, DayRecord>;
  userEmail: string | null;
  syncStatus: 'idle' | 'synced' | 'syncing' | 'offline';
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportBackup: (imported: { settings: AppSettings; days: Record<string, DayRecord> }) => void;
  onBackToClock: () => void;
  onOpenWatchMode: () => void;
  onOpenKeypad: (req: KeypadRequest) => void;
  onShowToast: (msg: string) => void;
}

const MONTH_OPTIONS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

const VISIBILITY_LABELS: Record<WidgetVisibilityMode, string> = {
  go: 'Nur bei Gehen',
  come: 'Nur bei Kommen',
  both: 'Beides',
};

export const SettingsScreen: React.FC<Props> = ({
  settings,
  daysMap,
  userEmail,
  syncStatus,
  onSignIn,
  onSignOut,
  onUpdateSettings,
  onImportBackup,
  onBackToClock,
  onOpenWatchMode,
  onOpenKeypad,
  onShowToast,
}) => {
  const [subpage, setSubpage] = useState<Subpage>('main');
  const [openAcc, setOpenAcc] = useState<Record<string, boolean>>({});
  const [lastBackupIso, setLastBackupIso] = useState<string | null>(() => getLastBackupIso());
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Inline backup import confirmation state (never window.confirm)
  const [pendingImport, setPendingImport] = useState<{
    settings: AppSettings;
    days: Record<string, DayRecord>;
    dayCount: number;
    exportedAt: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // PDF export modal state
  const now = new Date();
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfMonth, setPdfMonth] = useState(now.getMonth() + 1);
  const [pdfYear, setPdfYear] = useState(now.getFullYear());
  const [pdfName, setPdfName] = useState(settings.userName);
  const [pdfAlsoBackup, setPdfAlsoBackup] = useState(false);

  const toggleAcc = (key: string) => {
    setOpenAcc((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const watchUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?mode=watch`
      : '/?mode=watch';

  const handleCopyWatchUrl = async () => {
    try {
      await navigator.clipboard.writeText(watchUrl);
      setCopiedUrl(true);
      safeVibrate(8);
      onShowToast('Watch-Link kopiert');
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      onShowToast('Link: ' + watchUrl);
    }
  };

  const handleTogglePauseNotify = async (checked: boolean) => {
    if (!checked) {
      onUpdateSettings({ pauseNotifyEnabled: false });
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onShowToast('Benachrichtigungen werden von diesem Browser nicht unterstützt.');
      onUpdateSettings({ pauseNotifyEnabled: false });
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      try {
        perm = await Notification.requestPermission();
      } catch {
        perm = 'denied';
      }
    }
    if (perm === 'granted') {
      onUpdateSettings({ pauseNotifyEnabled: true });
      await showAppNotification(
        'Pausen-Vorwarnung aktiv',
        `Du wirst ${settings.pauseNotifyLeadMins} Min vor der 30m-/45m-Grenze erinnert.`,
        'pause-test',
        settings.appIconTheme
      );
      onShowToast('Push-Vorwarnung aktiviert');
    } else {
      onUpdateSettings({ pauseNotifyEnabled: false });
      onShowToast('Benachrichtigungen im Browser blockiert.');
    }
  };

  const handleBackupExport = () => {
    const iso = exportBackupJsonFile(settings, daysMap);
    setLastBackupIso(iso);
    safeVibrate(10);
    onShowToast('JSON-Backup gespeichert');
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackupJson(String(reader.result || ''));
        setPendingImport(parsed);
      } catch {
        onShowToast('Ungültige Backup-Datei.');
      }
    };
    reader.readAsText(file);
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    onImportBackup({ settings: pendingImport.settings, days: pendingImport.days });
    setPendingImport(null);
    safeVibrate([10, 20, 10]);
    onShowToast(`Backup geladen (${pendingImport.dayCount} Tage)`);
  };

  const handleToggleScribble = (id: string) => {
    safeVibrate(5);
    const curr = settings.selectedScribbles;
    if (curr.includes(id)) {
      onUpdateSettings({ selectedScribbles: curr.filter((x) => x !== id) });
    } else {
      if (curr.length >= 5) {
        onShowToast('Maximal 5 Scribbles gleichzeitig wählbar.');
        return;
      }
      onUpdateSettings({ selectedScribbles: [...curr, id] });
    }
  };

  const handleOpenPdfModal = () => {
    setPdfName(settings.userName);
    setPdfModalOpen(true);
  };

  const handleGeneratePdf = () => {
    try {
      generateMonthlyPdf(pdfYear, pdfMonth, settings, daysMap, pdfName);
      if (pdfAlsoBackup) {
        const iso = exportBackupJsonFile(settings, daysMap);
        setLastBackupIso(iso);
      }
      setPdfModalOpen(false);
      safeVibrate(10);
      onShowToast('PDF-Stundenzettel erstellt');
    } catch {
      onShowToast('Fehler beim Erstellen der PDF.');
    }
  };

  const backupBadge = formatBackupBadge(lastBackupIso);

  const workSummary = `Soll ${format2(settings.sollHours)}:${format2(settings.sollMinutes)} · ${
    settings.weeklyHours
  }h/Wo${settings.isSmoker ? ` · 🚬 ${settings.smokeMinutesPerBreak}m` : ''}${
    settings.pauseNotifyEnabled ? ' · 🔔' : ''
  }`;
  const widgetsSummary = `${settings.phrasesEnabled ? 'Sprüche An' : 'Eigener Text'} · ${
    settings.keyboardMode === 'app' ? 'App-Tastatur' : 'System'
  }`;
  const designSummary = `${settings.appStyleMode === 'asymmetric' ? 'Asymmetrisch' : 'Klassisch'} · ${
    settings.selectedScribbles.length
  }/5 Scribbles`;

  const openNumberKeypad = (
    label: string,
    initialValue: string,
    opts: { min?: number; max?: number; step?: number; allowDecimal?: boolean; allowNegative?: boolean },
    onApply: (num: number) => void
  ) => {
    if (settings.keyboardMode !== 'app') return;
    onOpenKeypad({
      mode: 'number',
      label,
      initialValue,
      ...opts,
      onChange: (val, finalized) => {
        if (!finalized && (val === '' || val === '-')) return;
        const parsed = parseFloat(val.replace(',', '.'));
        if (!Number.isNaN(parsed)) {
          onApply(parsed);
        }
      },
    });
  };

  return (
    <div className="feature-section">
      {/* ==================== MAIN MENU ==================== */}
      {subpage === 'main' && (
        <>
          <div className="menu-top-bar">
            <h2>Menü</h2>
            <button type="button" className="btn-subpage-back" onClick={onBackToClock}>
              ← Uhr
            </button>
          </div>

          {/* CLOUD-SYNC & PIXEL WATCH CARD */}
          <div
            className="section-accordion-card"
            style={{
              padding: '11px 12px',
              marginBottom: 10,
              backgroundColor: 'var(--subcard-bg)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                {userEmail ? (
                  <Cloud size={18} style={{ color: 'var(--primary-color)' }} />
                ) : (
                  <CloudOff size={18} style={{ opacity: 0.65 }} />
                )}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <strong style={{ fontSize: '0.9em', lineHeight: 1.15 }}>
                    Cloud-Sync &amp; Pixel Watch
                  </strong>
                  <span style={{ fontSize: '0.73em', opacity: 0.78 }}>
                    {userEmail
                      ? `${userEmail} · ${
                          syncStatus === 'syncing'
                            ? 'Synchronisiert…'
                            : syncStatus === 'offline'
                            ? 'Offline'
                            : 'Live synchronisiert'
                        }`
                      : 'Anmelden für Echtzeit-Sync zwischen Handy & Uhr'}
                  </span>
                </div>
              </div>

              {userEmail ? (
                <button
                  type="button"
                  className="btn-subpage-back"
                  onClick={onSignOut}
                  title="Abmelden"
                >
                  <LogOut size={14} />
                  <span>Abmelden</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  style={{
                    backgroundColor: 'var(--primary-color)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 999,
                    padding: '6px 12px',
                    fontSize: '0.8em',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Google-Sync
                </button>
              )}
            </div>

            <div className="backup-btn-grid">
              <button
                type="button"
                className="btn-backup-action"
                onClick={onOpenWatchMode}
                style={{
                  backgroundColor: 'var(--primary-color)',
                  color: '#ffffff',
                  borderColor: 'var(--primary-color)',
                }}
              >
                <Watch size={15} />
                <span>Pixel Watch Ansicht</span>
              </button>
              <button
                type="button"
                className="btn-backup-action"
                onClick={handleCopyWatchUrl}
              >
                {copiedUrl ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl ? 'Kopiert!' : 'Watch-Link kopieren'}</span>
              </button>
            </div>
            <div style={{ fontSize: '0.7em', opacity: 0.72, marginTop: 6, lineHeight: 1.3 }}>
              Enthält Web-App, native Android- &amp; Pixel-Watch-App (Wear OS) sowie den automatischen GitHub-Build für Play Store (.aab) &amp; .apk.
            </div>
          </div>

          {/* NAME INPUT */}
          <div className="settings-group">
            <label
              htmlFor="settingsUserName"
              style={{ display: 'block', fontSize: '0.82em', fontWeight: 700, marginBottom: 4 }}
            >
              Dein Name (leer = Amici)
            </label>
            <input
              id="settingsUserName"
              type="text"
              className="text-input-full"
              placeholder="z. B. Andreas"
              maxLength={60}
              value={settings.userName}
              onChange={(e) => onUpdateSettings({ userName: e.target.value })}
            />
          </div>

          {/* 3 SUBPAGE NAV CARDS */}
          <div className="settings-group">
            <button
              type="button"
              className="settings-nav-card"
              onClick={() => setSubpage('work')}
            >
              <div className="settings-nav-info">
                <strong>Arbeitszeit &amp; Pausen</strong>
                <span>{workSummary}</span>
              </div>
              <div className="settings-nav-right">
                <span className="nav-chevron">›</span>
              </div>
            </button>
          </div>

          <div className="settings-group">
            <button
              type="button"
              className="settings-nav-card"
              onClick={() => setSubpage('widgets')}
            >
              <div className="settings-nav-info">
                <strong>Widgets, Sprüche &amp; Tastatur</strong>
                <span>{widgetsSummary}</span>
              </div>
              <div className="settings-nav-right">
                <span className="nav-chevron">›</span>
              </div>
            </button>
          </div>

          <div className="settings-group">
            <button
              type="button"
              className="settings-nav-card"
              onClick={() => setSubpage('design')}
            >
              <div className="settings-nav-info">
                <strong>Darstellung &amp; Design</strong>
                <span>{designSummary}</span>
              </div>
              <div className="settings-nav-right">
                <div className="nav-color-preview">
                  <span className="mini-dot dot-1" />
                  <span className="mini-dot dot-2" />
                  <span className="mini-dot dot-3" />
                </div>
                <span className="nav-chevron">›</span>
              </div>
            </button>
          </div>

          {/* DATENSICHERUNG ACCORDION */}
          <div className={`section-accordion-card${openAcc.backup ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('backup')}
            >
              <span className="section-acc-title">Datensicherung &amp; PDF</span>
              <span className="section-acc-right">
                <span
                  className={`section-acc-meta backup-status-pill${
                    backupBadge.isDue ? ' is-due' : ''
                  }`}
                >
                  {backupBadge.label}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.backup && (
              <div className="section-accordion-body">
                <div className="backup-btn-grid">
                  <button
                    type="button"
                    className="btn-backup-action"
                    onClick={handleBackupExport}
                  >
                    💾 Sichern
                  </button>
                  <button
                    type="button"
                    className="btn-backup-action"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    📂 Laden
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={handleBackupFileSelected}
                />

                {pendingImport && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: 'var(--white)',
                      border: '1.5px solid var(--primary-color)',
                      fontSize: '0.82em',
                    }}
                  >
                    <strong>Backup laden ({pendingImport.dayCount} Tage)?</strong>
                    <div style={{ opacity: 0.78, margin: '3px 0 8px' }}>
                      Vorhandene Einträge und Einstellungen werden überschrieben.
                    </div>
                    <div className="backup-btn-grid">
                      <button
                        type="button"
                        className="btn-backup-action"
                        onClick={() => setPendingImport(null)}
                      >
                        Abbrechen
                      </button>
                      <button
                        type="button"
                        className="btn-backup-action"
                        style={{
                          backgroundColor: 'var(--primary-color)',
                          color: '#ffffff',
                          borderColor: 'var(--primary-color)',
                        }}
                        onClick={confirmImport}
                      >
                        Jetzt laden
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="btn-open-pdf-export"
                  onClick={handleOpenPdfModal}
                >
                  📄 Monatsübersicht als PDF (DIN A4)
                </button>
              </div>
            )}
          </div>

          <div style={{ marginTop: 10 }}>
            <PWAInstallButton />
          </div>

          <div
            style={{
              textAlign: 'center',
              fontSize: '0.73em',
              opacity: 0.65,
              marginTop: 10,
              fontWeight: 600,
            }}
          >
            Version 2.2 · Stempeluhr, Pixel Watch &amp; Cloud-Sync
          </div>
        </>
      )}

      {/* ==================== SUBPAGE 1: ARBEITSZEIT & PAUSEN ==================== */}
      {subpage === 'work' && (
        <>
          <div className="subpage-header">
            <button type="button" className="btn-subpage-back" onClick={() => setSubpage('main')}>
              ‹ Zurück
            </button>
            <h2>Arbeitszeit &amp; Pausen</h2>
          </div>

          {/* Tägliche Sollarbeitszeit */}
          <div className={`section-accordion-card${openAcc.soll !== false ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => setOpenAcc((p) => ({ ...p, soll: p.soll === false }))}
            >
              <span className="section-acc-title">Tägliche Sollarbeitszeit (Mo–Fr)</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {format2(settings.sollHours)}:{format2(settings.sollMinutes)} h
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.soll !== false && (
              <div className="section-accordion-body">
                <div className="soll-pair">
                  <input
                    type="text"
                    aria-label="Soll Stunden"
                    value={String(settings.sollHours)}
                    readOnly={settings.keyboardMode === 'app'}
                    inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                    onPointerDown={(e) => {
                      if (settings.keyboardMode === 'app') {
                        e.preventDefault();
                        openNumberKeypad(
                          'Tagessoll Stunden',
                          String(settings.sollHours),
                          { min: 0, max: 24, step: 1 },
                          (n) => onUpdateSettings({ sollHours: Math.min(24, Math.max(0, Math.round(n))) })
                        );
                      }
                    }}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      if (!Number.isNaN(n)) {
                        onUpdateSettings({ sollHours: Math.min(24, Math.max(0, n)) });
                      }
                    }}
                  />
                  <strong>Std</strong>
                  <input
                    type="text"
                    aria-label="Soll Minuten"
                    value={String(settings.sollMinutes)}
                    readOnly={settings.keyboardMode === 'app'}
                    inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                    onPointerDown={(e) => {
                      if (settings.keyboardMode === 'app') {
                        e.preventDefault();
                        openNumberKeypad(
                          'Tagessoll Minuten',
                          String(settings.sollMinutes),
                          { min: 0, max: 59, step: 5 },
                          (n) => onUpdateSettings({ sollMinutes: Math.min(59, Math.max(0, Math.round(n))) })
                        );
                      }
                    }}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      if (!Number.isNaN(n)) {
                        onUpdateSettings({ sollMinutes: Math.min(59, Math.max(0, n)) });
                      }
                    }}
                  />
                  <strong>Min</strong>
                </div>
              </div>
            )}
          </div>

          {/* Pausen-Vorwarnung (Push) */}
          <div className={`section-accordion-card${openAcc.notify ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('notify')}
            >
              <span className="section-acc-title">🔔 Pausen-Vorwarnung (Push)</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.pauseNotifyEnabled ? `${settings.pauseNotifyLeadMins}m vorher` : 'Aus'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.notify && (
              <div className="section-accordion-body">
                <div className="setting-box-row">
                  <label className="toggle-label-nowrap">
                    <input
                      type="checkbox"
                      checked={settings.pauseNotifyEnabled}
                      onChange={(e) => handleTogglePauseNotify(e.target.checked)}
                    />
                    <span>Aktiv</span>
                  </label>
                  <div className="smoker-mins-wrap">
                    <input
                      type="text"
                      aria-label="Vorlauf Minuten"
                      value={String(settings.pauseNotifyLeadMins)}
                      readOnly={settings.keyboardMode === 'app'}
                      inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                      onPointerDown={(e) => {
                        if (settings.keyboardMode === 'app') {
                          e.preventDefault();
                          openNumberKeypad(
                            'Vorwarnung (Min vor Grenze)',
                            String(settings.pauseNotifyLeadMins),
                            { min: 1, max: 60, step: 5 },
                            (n) =>
                              onUpdateSettings({
                                pauseNotifyLeadMins: Math.min(60, Math.max(1, Math.round(n))),
                              })
                          );
                        }
                      }}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n)) {
                          onUpdateSettings({ pauseNotifyLeadMins: Math.min(60, Math.max(1, n)) });
                        }
                      }}
                    />
                    <span>Min vorher</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Raucherpausen */}
          <div className={`section-accordion-card${openAcc.smoke ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('smoke')}
            >
              <span className="section-acc-title">🚬 Raucherpausen auf Uhr</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.isSmoker ? `An (${settings.smokeMinutesPerBreak}m)` : 'Aus'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.smoke && (
              <div className="section-accordion-body">
                <div className="setting-box-row">
                  <label className="toggle-label-nowrap">
                    <input
                      type="checkbox"
                      checked={settings.isSmoker}
                      onChange={(e) => onUpdateSettings({ isSmoker: e.target.checked })}
                    />
                    <span>Zähler anzeigen</span>
                  </label>
                  <div className="smoker-mins-wrap">
                    <input
                      type="text"
                      aria-label="Minuten pro Raucherpause"
                      value={String(settings.smokeMinutesPerBreak)}
                      readOnly={settings.keyboardMode === 'app'}
                      inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                      onPointerDown={(e) => {
                        if (settings.keyboardMode === 'app') {
                          e.preventDefault();
                          openNumberKeypad(
                            'Minuten pro Pause',
                            String(settings.smokeMinutesPerBreak),
                            { min: 1, max: 60, step: 1 },
                            (n) =>
                              onUpdateSettings({
                                smokeMinutesPerBreak: Math.min(60, Math.max(1, Math.round(n))),
                              })
                          );
                        }
                      }}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n)) {
                          onUpdateSettings({ smokeMinutesPerBreak: Math.min(60, Math.max(1, n)) });
                        }
                      }}
                    />
                    <span>Min/Gang</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Ampelkonto (GBV § 5) */}
          <div className={`section-accordion-card${openAcc.glz ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('glz')}
            >
              <span className="section-acc-title">🚦 Ampelkonto (GBV § 5)</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.glzBaseHours >= 0 ? '+' : ''}
                  {settings.glzBaseHours}h · {settings.weeklyHours}h/Wo
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.glz && (
              <div className="section-accordion-body">
                <div className="ampel-settings-grid">
                  <div className="ampel-field-box">
                    <span>Startsaldo (Std)</span>
                    <input
                      type="text"
                      value={String(settings.glzBaseHours).replace('.', ',')}
                      readOnly={settings.keyboardMode === 'app'}
                      inputMode={settings.keyboardMode === 'app' ? 'none' : 'decimal'}
                      onPointerDown={(e) => {
                        if (settings.keyboardMode === 'app') {
                          e.preventDefault();
                          openNumberKeypad(
                            'GLZ Startsaldo (Std)',
                            String(settings.glzBaseHours).replace('.', ','),
                            { min: -500, max: 500, step: 0.5, allowDecimal: true, allowNegative: true },
                            (n) => onUpdateSettings({ glzBaseHours: Math.min(500, Math.max(-500, n)) })
                          );
                        }
                      }}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value.replace(',', '.'));
                        if (!Number.isNaN(n)) {
                          onUpdateSettings({ glzBaseHours: Math.min(500, Math.max(-500, n)) });
                        }
                      }}
                    />
                  </div>
                  <div className="ampel-field-box">
                    <span>Wochenstunden</span>
                    <input
                      type="text"
                      value={String(settings.weeklyHours).replace('.', ',')}
                      readOnly={settings.keyboardMode === 'app'}
                      inputMode={settings.keyboardMode === 'app' ? 'none' : 'decimal'}
                      onPointerDown={(e) => {
                        if (settings.keyboardMode === 'app') {
                          e.preventDefault();
                          openNumberKeypad(
                            'Wochenstunden (Vertrag)',
                            String(settings.weeklyHours).replace('.', ','),
                            { min: 1, max: 48, step: 1, allowDecimal: true },
                            (n) => onUpdateSettings({ weeklyHours: Math.min(48, Math.max(1, n)) })
                          );
                        }
                      }}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value.replace(',', '.'));
                        if (!Number.isNaN(n)) {
                          onUpdateSettings({ weeklyHours: Math.min(48, Math.max(1, n)) });
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="ampel-field-box" style={{ marginTop: 8 }}>
                  <span>Stichtag (ab diesem Datum rechnen)</span>
                  <input
                    type="date"
                    value={settings.glzBaseDate}
                    onChange={(e) => onUpdateSettings({ glzBaseDate: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== SUBPAGE 2: WIDGETS, SPRÜCHE & TASTATUR ==================== */}
      {subpage === 'widgets' && (
        <>
          <div className="subpage-header">
            <button type="button" className="btn-subpage-back" onClick={() => setSubpage('main')}>
              ‹ Zurück
            </button>
            <h2>Widgets, Sprüche &amp; Tastatur</h2>
          </div>

          {/* Begrüßung & Abschied */}
          <div className={`section-accordion-card${openAcc.phrases !== false ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => setOpenAcc((p) => ({ ...p, phrases: p.phrases === false }))}
            >
              <span className="section-acc-title">💬 Begrüßung &amp; Abschied</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.phrasesEnabled ? 'Rotation An' : 'Manuell'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.phrases !== false && (
              <div className="section-accordion-body">
                <div className="setting-box-row">
                  <label className="toggle-label-nowrap">
                    <input
                      type="checkbox"
                      checked={settings.phrasesEnabled}
                      onChange={(e) => onUpdateSettings({ phrasesEnabled: e.target.checked })}
                    />
                    <span>Sprüche automatisch rotieren</span>
                  </label>
                </div>

                {!settings.phrasesEnabled && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 9 }}>
                    <div>
                      <div style={{ fontSize: '0.76em', fontWeight: 700, marginBottom: 3 }}>
                        Begrüßung wählen
                      </div>
                      <select
                        className="harmony-select"
                        value={settings.phraseGreetingSelected}
                        onChange={(e) =>
                          onUpdateSettings({ phraseGreetingSelected: e.target.value })
                        }
                      >
                        <option value="">Standard (Tageszeit)</option>
                        {PHRASES.greeting.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      className="text-input-full"
                      placeholder="Oder eigener Begrüßungstext ([Name] möglich)"
                      value={settings.phraseGreetingCustom}
                      onChange={(e) => onUpdateSettings({ phraseGreetingCustom: e.target.value })}
                    />

                    <div style={{ marginTop: 4 }}>
                      <div style={{ fontSize: '0.76em', fontWeight: 700, marginBottom: 3 }}>
                        Abschied wählen
                      </div>
                      <select
                        className="harmony-select"
                        value={settings.phraseFarewellSelected}
                        onChange={(e) =>
                          onUpdateSettings({ phraseFarewellSelected: e.target.value })
                        }
                      >
                        <option value="">Standard (Schönen Feierabend!)</option>
                        {PHRASES.farewell.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      className="text-input-full"
                      placeholder="Oder eigener Abschiedstext ([Name] möglich)"
                      value={settings.phraseFarewellCustom}
                      onChange={(e) => onUpdateSettings({ phraseFarewellCustom: e.target.value })}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sollzeit-Pille */}
          <div className={`section-accordion-card${openAcc.sollWidget ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('sollWidget')}
            >
              <span className="section-acc-title">🎯 Sollzeit-Pille</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.sollWidgetEnabled ? VISIBILITY_LABELS[settings.sollWidgetMode] : 'Aus'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.sollWidget && (
              <div className="section-accordion-body">
                <div className="setting-box-row" style={{ marginBottom: 8 }}>
                  <label className="toggle-label-nowrap">
                    <input
                      type="checkbox"
                      checked={settings.sollWidgetEnabled}
                      onChange={(e) => onUpdateSettings({ sollWidgetEnabled: e.target.checked })}
                    />
                    <span>Auf Start-Screen anzeigen</span>
                  </label>
                </div>
                {settings.sollWidgetEnabled && (
                  <div className="widget-mode-pills">
                    {(['go', 'come', 'both'] as WidgetVisibilityMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`widget-mode-pill${
                          settings.sollWidgetMode === mode ? ' selected' : ''
                        }`}
                        onClick={() => onUpdateSettings({ sollWidgetMode: mode })}
                      >
                        {VISIBILITY_LABELS[mode]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Pausenwächter */}
          <div className={`section-accordion-card${openAcc.pauseWidget ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('pauseWidget')}
            >
              <span className="section-acc-title">⏱️ Pausenwächter</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.pauseWatcherEnabled
                    ? VISIBILITY_LABELS[settings.pauseWatcherMode]
                    : 'Aus'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.pauseWidget && (
              <div className="section-accordion-body">
                <div className="setting-box-row" style={{ marginBottom: 8 }}>
                  <label className="toggle-label-nowrap">
                    <input
                      type="checkbox"
                      checked={settings.pauseWatcherEnabled}
                      onChange={(e) => onUpdateSettings({ pauseWatcherEnabled: e.target.checked })}
                    />
                    <span>Auf Start-Screen anzeigen</span>
                  </label>
                </div>
                {settings.pauseWatcherEnabled && (
                  <div className="widget-mode-pills">
                    {(['go', 'come', 'both'] as WidgetVisibilityMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`widget-mode-pill${
                          settings.pauseWatcherMode === mode ? ' selected' : ''
                        }`}
                        onClick={() => onUpdateSettings({ pauseWatcherMode: mode })}
                      >
                        {VISIBILITY_LABELS[mode]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tastatur-Auswahl */}
          <div className={`section-accordion-card${openAcc.keyboard ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('keyboard')}
            >
              <span className="section-acc-title">⌨️ Tastatur-Auswahl</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.keyboardMode === 'app' ? 'App-Tastatur' : 'System-Tastatur'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.keyboard && (
              <div className="section-accordion-body">
                <div className="keyboard-mode-pills">
                  {(
                    [
                      ['app', 'App-Tastatur'],
                      ['system', 'System-Tastatur'],
                    ] as [KeyboardMode, string][]
                  ).map(([mode, lbl]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`widget-mode-pill${
                        settings.keyboardMode === mode ? ' selected' : ''
                      }`}
                      onClick={() => onUpdateSettings({ keyboardMode: mode })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== SUBPAGE 3: DARSTELLUNG & DESIGN ==================== */}
      {subpage === 'design' && (
        <>
          <div className="subpage-header">
            <button type="button" className="btn-subpage-back" onClick={() => setSubpage('main')}>
              ‹ Zurück
            </button>
            <h2>Darstellung &amp; Design</h2>
          </div>

          {/* Form-Design */}
          <div className={`section-accordion-card${openAcc.style ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('style')}
            >
              <span className="section-acc-title">Form-Design</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.appStyleMode === 'asymmetric'
                    ? `Asymmetrisch (${settings.appAsymIntensity}%)`
                    : 'Klassisch'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.style && (
              <div className="section-accordion-body">
                <div className="keyboard-mode-pills">
                  {(
                    [
                      ['classic', 'Klassisch'],
                      ['asymmetric', 'Asymmetrisch'],
                    ] as [AppStyleMode, string][]
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      className={`widget-mode-pill${settings.appStyleMode === m ? ' selected' : ''}`}
                      onClick={() => onUpdateSettings({ appStyleMode: m })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {settings.appStyleMode === 'asymmetric' && (
                  <div className="slider-control">
                    <label>
                      <span>Stärke</span>
                      <span>{settings.appAsymIntensity}%</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.appAsymIntensity}
                      onChange={(e) =>
                        onUpdateSettings({ appAsymIntensity: parseInt(e.target.value, 10) })
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Farbharmonie (OKLCH Color Wheel + Helligkeit) */}
          <div className={`section-accordion-card${openAcc.color !== false ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => setOpenAcc((p) => ({ ...p, color: p.color === false }))}
            >
              <span className="section-acc-title">Farbharmonie (OKLCH)</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.appHue}° · {settings.appLightness}%
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.color !== false && (
              <div
                className="section-accordion-body"
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}
              >
                <ColorWheelCanvas
                  hue={settings.appHue}
                  lightness={settings.appLightness}
                  onChangeHue={(h) => onUpdateSettings({ appHue: h })}
                />
                <div className="color-preview">
                  <span className="color-dot dot-1" />
                  <span className="color-dot dot-2" />
                  <span className="color-dot dot-3" />
                </div>
                <div className="slider-control">
                  <label>
                    <span>Helligkeit</span>
                    <span>{settings.appLightness}%</span>
                  </label>
                  <input
                    type="range"
                    min={28}
                    max={66}
                    value={settings.appLightness}
                    onChange={(e) =>
                      onUpdateSettings({ appLightness: parseInt(e.target.value, 10) })
                    }
                  />
                </div>
              </div>
            )}
          </div>

          {/* Scribbles (32 icons, max 5 + size slider) */}
          <div className={`section-accordion-card${openAcc.scribbles ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('scribbles')}
            >
              <span className="section-acc-title">Scribbles (max. 5)</span>
              <span className="section-acc-right">
                {settings.selectedScribbles.length > 0 && (
                  <span className="scribble-mini-strip" aria-hidden="true">
                    {settings.selectedScribbles.map((id) => {
                      const def = SCRIBBLE_MAP[id];
                      if (!def) return null;
                      return (
                        <svg
                          key={id}
                          viewBox="0 0 36 36"
                          dangerouslySetInnerHTML={{ __html: def.inner }}
                        />
                      );
                    })}
                  </span>
                )}
                <span className="section-acc-meta">{settings.selectedScribbles.length}/5</span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.scribbles && (
              <div className="section-accordion-body">
                <div className="scribble-svg-grid">
                  {SCRIBBLE_ICONS.map((ic) => {
                    const selected = settings.selectedScribbles.includes(ic.id);
                    return (
                      <button
                        key={ic.id}
                        type="button"
                        className={`scribble-svg-chip${selected ? ' selected' : ''}`}
                        onClick={() => handleToggleScribble(ic.id)}
                      >
                        <svg viewBox="0 0 36 36" dangerouslySetInnerHTML={{ __html: ic.inner }} />
                        <span>{ic.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="slider-control">
                  <label>
                    <span>Größe</span>
                    <span>{settings.scribbleSizePct}%</span>
                  </label>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={settings.scribbleSizePct}
                    onChange={(e) =>
                      onUpdateSettings({ scribbleSizePct: parseInt(e.target.value, 10) })
                    }
                  />
                </div>
              </div>
            )}
          </div>

          {/* App-Icon Variante */}
          <div className={`section-accordion-card${openAcc.icon ? ' is-open' : ''}`}>
            <button
              type="button"
              className="section-accordion-btn"
              onClick={() => toggleAcc('icon')}
            >
              <span className="section-acc-title">App-Icon (7:58)</span>
              <span className="section-acc-right">
                <span className="section-acc-meta">
                  {settings.appIconTheme === 'rose' ? 'Rosé / Berry' : 'Blau / Cyan'}
                </span>
                <span className="section-acc-chevron">›</span>
              </span>
            </button>
            {openAcc.icon && (
              <div className="section-accordion-body">
                <div className="icon-variant-grid">
                  {(
                    [
                      ['blue', 'Blau / Cyan', ICON_ASSETS.blue.icon192],
                      ['rose', 'Rosé / Berry', ICON_ASSETS.rose.icon192],
                    ] as [AppIconTheme, string, string][]
                  ).map(([theme, label, src]) => (
                    <button
                      key={theme}
                      type="button"
                      className={`icon-variant-card${
                        settings.appIconTheme === theme ? ' selected' : ''
                      }`}
                      onClick={() => onUpdateSettings({ appIconTheme: theme })}
                    >
                      <img src={src} alt={label} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== PDF EXPORT MODAL ==================== */}
      {pdfModalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPdfModalOpen(false);
          }}
        >
          <div className="modal-content">
            <button
              type="button"
              className="close-btn"
              aria-label="Schließen"
              onClick={() => setPdfModalOpen(false)}
            >
              ×
            </button>
            <h2 style={{ margin: '0 0 12px', fontSize: '1.18em', fontWeight: 800 }}>
              Monatsübersicht als PDF
            </h2>

            <div className="ampel-settings-grid" style={{ marginBottom: 10 }}>
              <div className="ampel-field-box">
                <span>Monat</span>
                <select
                  className="harmony-select"
                  value={pdfMonth}
                  onChange={(e) => setPdfMonth(parseInt(e.target.value, 10))}
                >
                  {MONTH_OPTIONS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ampel-field-box">
                <span>Jahr</span>
                <input
                  type="number"
                  min={2020}
                  max={2099}
                  value={pdfYear}
                  onChange={(e) => setPdfYear(parseInt(e.target.value, 10) || now.getFullYear())}
                />
              </div>
            </div>

            <div className="settings-group">
              <label style={{ display: 'block', fontSize: '0.8em', fontWeight: 700, marginBottom: 4 }}>
                Mitarbeitername (auf dem Ausdruck)
              </label>
              <input
                type="text"
                className="text-input-full"
                placeholder="Name eintragen..."
                value={pdfName}
                onChange={(e) => setPdfName(e.target.value)}
              />
            </div>

            <div className="setting-box-row" style={{ marginBottom: 14 }}>
              <label className="toggle-label-nowrap">
                <input
                  type="checkbox"
                  checked={pdfAlsoBackup}
                  onChange={(e) => setPdfAlsoBackup(e.target.checked)}
                />
                <span>Zusätzlich JSON-Backup sichern</span>
              </label>
            </div>

            <button type="button" className="settings-save" onClick={handleGeneratePdf}>
              PDF herunterladen (DIN A4)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
