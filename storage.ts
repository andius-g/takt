import { AppSettings, DayRecord, DayStatus, DEFAULT_SETTINGS, SessionBlock } from './timeTracking';
import { SCRIBBLE_ICONS } from './scribbles';
import { format2, getDateKey } from './timeEngine';

const SETTINGS_KEY = 'stempeluhr_v22_settings';
const DAYS_KEY = 'stempeluhr_v22_days';
const LAST_BACKUP_KEY = 'lastBackupDate';

const VALID_STATUSES = new Set<DayStatus>(['work', 'vacation', 'sick', 'holiday', 'free']);
const VALID_SCRIBBLES = new Set(SCRIBBLE_ICONS.map((s) => s.id));

export function sanitizeSettings(raw: Partial<AppSettings>): AppSettings {
  const s = { ...DEFAULT_SETTINGS, ...raw };
  return {
    userName: String(s.userName || '').trim().slice(0, 60),
    phrasesEnabled: Boolean(s.phrasesEnabled),
    phraseGreetingSelected: String(s.phraseGreetingSelected || '').slice(0, 140),
    phraseFarewellSelected: String(s.phraseFarewellSelected || '').slice(0, 140),
    phraseGreetingCustom: String(s.phraseGreetingCustom || '').slice(0, 140),
    phraseFarewellCustom: String(s.phraseFarewellCustom || '').slice(0, 140),
    sollHours: Math.min(24, Math.max(0, Math.round(Number(s.sollHours) || 0))),
    sollMinutes: Math.min(59, Math.max(0, Math.round(Number(s.sollMinutes) || 0))),
    weeklyHours: Math.min(48, Math.max(1, Number(s.weeklyHours) || 40)),
    glzBaseHours: Math.min(500, Math.max(-500, Number(s.glzBaseHours) || 0)),
    glzBaseDate: /^\d{4}-\d{2}-\d{2}$/.test(String(s.glzBaseDate || '')) ? String(s.glzBaseDate) : '',
    pauseNotifyEnabled: Boolean(s.pauseNotifyEnabled),
    pauseNotifyLeadMins: Math.min(60, Math.max(1, Math.round(Number(s.pauseNotifyLeadMins) || 10))),
    sollWidgetEnabled: Boolean(s.sollWidgetEnabled),
    sollWidgetMode: ['go', 'come', 'both'].includes(s.sollWidgetMode) ? s.sollWidgetMode : 'both',
    pauseWatcherEnabled: Boolean(s.pauseWatcherEnabled),
    pauseWatcherMode: ['go', 'come', 'both'].includes(s.pauseWatcherMode) ? s.pauseWatcherMode : 'both',
    keyboardMode: s.keyboardMode === 'system' ? 'system' : 'app',
    isSmoker: Boolean(s.isSmoker),
    smokeMinutesPerBreak: Math.min(60, Math.max(1, Math.round(Number(s.smokeMinutesPerBreak) || 5))),
    appStyleMode: s.appStyleMode === 'asymmetric' ? 'asymmetric' : 'classic',
    appAsymIntensity: Math.min(100, Math.max(0, Math.round(Number(s.appAsymIntensity) || 0))),
    appHue: ((Math.round(Number(s.appHue) || 195) % 360) + 360) % 360,
    appLightness: Math.min(66, Math.max(28, Math.round(Number(s.appLightness) || 44))),
    selectedScribbles: Array.isArray(s.selectedScribbles)
      ? s.selectedScribbles.filter((id) => typeof id === 'string' && VALID_SCRIBBLES.has(id)).slice(0, 5)
      : DEFAULT_SETTINGS.selectedScribbles,
    scribbleSizePct: Math.min(100, Math.max(15, Math.round(Number(s.scribbleSizePct) || 50))),
    appIconTheme: s.appIconTheme === 'rose' ? 'rose' : 'blue',
  };
}

export function sanitizeSessions(rawSessions: unknown): SessionBlock[] {
  if (!Array.isArray(rawSessions)) return [];
  const clean: SessionBlock[] = [];
  for (const item of rawSessions.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const b = item as { start?: { h?: unknown; m?: unknown; s?: unknown } | null; end?: { h?: unknown; m?: unknown; s?: unknown } | null };
    const start =
      b.start && b.start.h !== undefined && b.start.h !== ''
        ? {
            h: format2(Math.min(23, Math.max(0, parseInt(String(b.start.h), 10) || 0))),
            m: format2(Math.min(59, Math.max(0, parseInt(String(b.start.m ?? '0'), 10) || 0))),
            s: format2(Math.min(59, Math.max(0, parseInt(String(b.start.s ?? '0'), 10) || 0))),
          }
        : null;
    const end =
      b.end && b.end.h !== undefined && b.end.h !== ''
        ? {
            h: format2(Math.min(23, Math.max(0, parseInt(String(b.end.h), 10) || 0))),
            m: format2(Math.min(59, Math.max(0, parseInt(String(b.end.m ?? '0'), 10) || 0))),
            s: format2(Math.min(59, Math.max(0, parseInt(String(b.end.s ?? '0'), 10) || 0))),
          }
        : null;
    if (start || end) {
      clean.push({ start, end });
    }
  }
  return clean;
}

export function sanitizeDayRecord(raw: unknown, smokeMinutesPerBreak = 5): DayRecord {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<DayRecord>;
  const status: DayStatus = VALID_STATUSES.has(obj.status as DayStatus)
    ? (obj.status as DayStatus)
    : 'work';

  let sessions = sanitizeSessions(obj.sessions);
  if (sessions.length === 0 && obj.startH !== undefined && obj.startH !== '') {
    sessions = [
      {
        start: {
          h: format2(parseInt(String(obj.startH), 10) || 0),
          m: format2(parseInt(String(obj.startM || '0'), 10) || 0),
          s: '00',
        },
        end:
          obj.endH !== undefined && obj.endH !== ''
            ? {
                h: format2(parseInt(String(obj.endH), 10) || 0),
                m: format2(parseInt(String(obj.endM || '0'), 10) || 0),
                s: '00',
              }
            : null,
      },
    ];
  }

  const smokeCount = Math.min(50, Math.max(0, Math.round(Number(obj.smokeCount) || 0)));
  const smokeTotalMins = Math.min(3000, Math.max(0, smokeCount * smokeMinutesPerBreak));

  return {
    status,
    sessions,
    smokeCount,
    smokeTotalMins,
    dayFinalized: Boolean(obj.dayFinalized),
    startH: sessions[0]?.start?.h ?? '',
    startM: sessions[0]?.start?.m ?? '',
    endH: sessions[sessions.length - 1]?.end?.h ?? '',
    endM: sessions[sessions.length - 1]?.end?.m ?? '',
  };
}

export function loadLocalSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return sanitizeSettings(JSON.parse(raw));
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveLocalSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota error
  }
}

export function loadLocalDays(): Record<string, DayRecord> {
  try {
    const raw = localStorage.getItem(DAYS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const out: Record<string, DayRecord> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
          out[k] = sanitizeDayRecord(v);
        }
      }
      return out;
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveLocalDays(days: Record<string, DayRecord>): void {
  try {
    localStorage.setItem(DAYS_KEY, JSON.stringify(days));
  } catch {
    // ignore
  }
}

export function getLastBackupIso(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function setLastBackupIso(iso: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, iso);
  } catch {
    // ignore
  }
}

export function formatBackupBadge(lastIso: string | null): { label: string; isDue: boolean } {
  if (!lastIso) return { label: 'Noch kein Backup', isDue: true };
  const ms = Date.parse(lastIso);
  if (Number.isNaN(ms)) return { label: 'Gesichert', isDue: false };
  const diffDays = Math.floor((Date.now() - ms) / 86400000);
  if (diffDays <= 0) return { label: 'Heute gesichert', isDue: false };
  if (diffDays === 1) return { label: 'Vor 1 Tag', isDue: false };
  if (diffDays >= 30) return { label: `Vor ${diffDays} Tagen!`, isDue: true };
  return { label: `Vor ${diffDays} Tagen`, isDue: false };
}

/**
 * Exports a JSON backup 100% compatible with Andreas's v2.1.7 backup format!
 */
export function exportBackupJsonFile(
  settings: AppSettings,
  days: Record<string, DayRecord>
): string {
  const storageMap: Record<string, string> = {
    userName: settings.userName,
    phrasesEnabled: String(settings.phrasesEnabled),
    phraseGreetingSelected: settings.phraseGreetingSelected,
    phraseFarewellSelected: settings.phraseFarewellSelected,
    phraseGreetingCustom: settings.phraseGreetingCustom,
    phraseFarewellCustom: settings.phraseFarewellCustom,
    sollHours: String(settings.sollHours),
    sollMinutes: String(settings.sollMinutes),
    weeklyHours: String(settings.weeklyHours),
    glzBaseHours: String(settings.glzBaseHours),
    glzBaseDate: settings.glzBaseDate,
    pauseNotifyEnabled: String(settings.pauseNotifyEnabled),
    pauseNotifyLeadMins: String(settings.pauseNotifyLeadMins),
    sollWidgetEnabled: String(settings.sollWidgetEnabled),
    sollWidgetMode: settings.sollWidgetMode,
    pauseWatcherEnabled: String(settings.pauseWatcherEnabled),
    pauseWatcherMode: settings.pauseWatcherMode,
    keyboardMode: settings.keyboardMode,
    isSmoker: String(settings.isSmoker),
    smokeMinutesPerBreak: String(settings.smokeMinutesPerBreak),
    appStyleMode: settings.appStyleMode,
    appAsymIntensity: String(settings.appAsymIntensity),
    appHue: String(settings.appHue),
    appLightness: String(settings.appLightness),
    selectedScribbles: JSON.stringify(settings.selectedScribbles),
    scribbleSizePct: String(settings.scribbleSizePct),
    appIconTheme: settings.appIconTheme,
  };

  for (const [dateKey, rec] of Object.entries(days)) {
    storageMap[`day_${dateKey}`] = JSON.stringify(rec);
  }

  const nowIso = new Date().toISOString();
  const payload = {
    app: 'Stempeluhr',
    version: '2.2.0',
    exportedAt: nowIso,
    storage: storageMap,
  };

  const todayStr = getDateKey(new Date());
  const safeName = settings.userName.trim().replace(/[^a-zA-Z0-9äöüÄÖÜß_-]/g, '_');
  const fileName = safeName
    ? `Stempeluhr_Backup_${todayStr}_${safeName}.json`
    : `Stempeluhr_Backup_${todayStr}.json`;

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  setLastBackupIso(nowIso);
  return nowIso;
}

/**
 * Parses BOTH Andreas's v2.1.7 JSON backup format AND newer exports cleanly.
 */
export function parseBackupJson(rawText: string): {
  settings: AppSettings;
  days: Record<string, DayRecord>;
  exportedAt: string;
  dayCount: number;
} {
  const parsed = JSON.parse(rawText);
  if (!parsed || parsed.app !== 'Stempeluhr' || typeof parsed.storage !== 'object' || Array.isArray(parsed.storage)) {
    throw new Error('Ungültiges Backup-Format.');
  }
  const st = parsed.storage as Record<string, string>;
  let parsedScribbles = DEFAULT_SETTINGS.selectedScribbles;
  if (typeof st.selectedScribbles === 'string') {
    try {
      const arr = JSON.parse(st.selectedScribbles);
      if (Array.isArray(arr)) parsedScribbles = arr;
    } catch {
      // ignore
    }
  }

  const settings = sanitizeSettings({
    userName: st.userName ?? '',
    phrasesEnabled: st.phrasesEnabled !== 'false',
    phraseGreetingSelected: st.phraseGreetingSelected ?? '',
    phraseFarewellSelected: st.phraseFarewellSelected ?? '',
    phraseGreetingCustom: st.phraseGreetingCustom ?? '',
    phraseFarewellCustom: st.phraseFarewellCustom ?? '',
    sollHours: st.sollHours !== undefined ? parseInt(st.sollHours, 10) : 8,
    sollMinutes: st.sollMinutes !== undefined ? parseInt(st.sollMinutes, 10) : 0,
    weeklyHours: st.weeklyHours !== undefined ? parseFloat(st.weeklyHours) : 40,
    glzBaseHours: st.glzBaseHours !== undefined ? parseFloat(st.glzBaseHours) : 0,
    glzBaseDate: st.glzBaseDate ?? '',
    pauseNotifyEnabled: st.pauseNotifyEnabled === 'true',
    pauseNotifyLeadMins: st.pauseNotifyLeadMins !== undefined ? parseInt(st.pauseNotifyLeadMins, 10) : 10,
    sollWidgetEnabled: st.sollWidgetEnabled !== 'false',
    sollWidgetMode: (st.sollWidgetMode as AppSettings['sollWidgetMode']) || 'both',
    pauseWatcherEnabled: st.pauseWatcherEnabled !== 'false',
    pauseWatcherMode: (st.pauseWatcherMode as AppSettings['pauseWatcherMode']) || 'both',
    keyboardMode: st.keyboardMode === 'system' ? 'system' : 'app',
    isSmoker: st.isSmoker === 'true',
    smokeMinutesPerBreak: st.smokeMinutesPerBreak !== undefined ? parseInt(st.smokeMinutesPerBreak, 10) : 5,
    appStyleMode: st.appStyleMode === 'asymmetric' ? 'asymmetric' : 'classic',
    appAsymIntensity: st.appAsymIntensity !== undefined ? parseInt(st.appAsymIntensity, 10) : 55,
    appHue: st.appHue !== undefined ? parseInt(st.appHue, 10) : 195,
    appLightness: st.appLightness !== undefined ? parseInt(st.appLightness, 10) : 44,
    selectedScribbles: parsedScribbles,
    scribbleSizePct: st.scribbleSizePct !== undefined ? parseInt(st.scribbleSizePct, 10) : 50,
    appIconTheme: st.appIconTheme === 'rose' ? 'rose' : 'blue',
  });

  const days: Record<string, DayRecord> = {};
  for (const [k, v] of Object.entries(st)) {
    if (/^day_\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'string') {
      try {
        const dObj = JSON.parse(v);
        days[k.slice(4)] = sanitizeDayRecord(dObj, settings.smokeMinutesPerBreak);
      } catch {
        // skip corrupted day
      }
    }
  }

  return {
    settings,
    days,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    dayCount: Object.keys(days).length,
  };
}
