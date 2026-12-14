import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { AppSettings, DayRecord } from './timeTracking';
import { sanitizeDayRecord, sanitizeSettings } from './storage';

const USER_SETTINGS_MUTABLE_KEYS = (settings: AppSettings) => ({
  userName: settings.userName,
  phrasesEnabled: settings.phrasesEnabled,
  phraseGreetingSelected: settings.phraseGreetingSelected,
  phraseFarewellSelected: settings.phraseFarewellSelected,
  phraseGreetingCustom: settings.phraseGreetingCustom,
  phraseFarewellCustom: settings.phraseFarewellCustom,
  sollHours: settings.sollHours,
  sollMinutes: settings.sollMinutes,
  weeklyHours: settings.weeklyHours,
  glzBaseHours: settings.glzBaseHours,
  glzBaseDate: settings.glzBaseDate,
  pauseNotifyEnabled: settings.pauseNotifyEnabled,
  pauseNotifyLeadMins: settings.pauseNotifyLeadMins,
  sollWidgetEnabled: settings.sollWidgetEnabled,
  sollWidgetMode: settings.sollWidgetMode,
  pauseWatcherEnabled: settings.pauseWatcherEnabled,
  pauseWatcherMode: settings.pauseWatcherMode,
  keyboardMode: settings.keyboardMode,
  isSmoker: settings.isSmoker,
  smokeMinutesPerBreak: settings.smokeMinutesPerBreak,
  appStyleMode: settings.appStyleMode,
  appAsymIntensity: settings.appAsymIntensity,
  appHue: settings.appHue,
  appLightness: settings.appLightness,
  selectedScribbles: settings.selectedScribbles,
  scribbleSizePct: settings.scribbleSizePct,
  appIconTheme: settings.appIconTheme,
});

function buildDayDocData(uid: string, dateKey: string, record: DayRecord, isCreate: boolean) {
  const clean = sanitizeDayRecord(record);
  const base = {
    status: clean.status,
    sessions: clean.sessions.map((b) => ({
      start: b.start ? { h: b.start.h, m: b.start.m, s: b.start.s } : null,
      end: b.end ? { h: b.end.h, m: b.end.m, s: b.end.s } : null,
    })),
    smokeCount: clean.smokeCount,
    smokeTotalMins: clean.smokeTotalMins,
    dayFinalized: clean.dayFinalized,
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      ownerId: uid,
      dateKey,
      ...base,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export async function ensureUserProfileDoc(
  uid: string,
  localSettings: AppSettings
): Promise<AppSettings> {
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return sanitizeSettings(snap.data() as Partial<AppSettings>);
    }
    const clean = sanitizeSettings(localSettings);
    await setDoc(ref, {
      ownerId: uid,
      ...USER_SETTINGS_MUTABLE_KEYS(clean),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function saveSettingsToCloud(
  uid: string,
  settings: AppSettings
): Promise<void> {
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const clean = sanitizeSettings(settings);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...USER_SETTINGS_MUTABLE_KEYS(clean),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...USER_SETTINGS_MUTABLE_KEYS(clean),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function saveDayToCloud(
  uid: string,
  dateKey: string,
  record: DayRecord
): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  const dayPath = `users/${uid}/days/${dateKey}`;
  const ref = doc(db, 'users', uid, 'days', dateKey);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, buildDayDocData(uid, dateKey, record, false));
    } else {
      await setDoc(ref, buildDayDocData(uid, dateKey, record, true));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, dayPath);
  }
}

export async function deleteDayFromCloud(uid: string, dateKey: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  const dayPath = `users/${uid}/days/${dateKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'days', dateKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, dayPath);
  }
}

/**
 * One-time sync of local days that don't yet exist in Firestore (e.g. after first sign-in or JSON import).
 */
export async function syncLocalDaysToCloud(
  uid: string,
  localDays: Record<string, DayRecord>,
  overwriteExisting = false
): Promise<void> {
  const colPath = `users/${uid}/days`;
  try {
    const existingKeys = new Set<string>();
    if (!overwriteExisting) {
      const q = query(
        collection(db, 'users', uid, 'days'),
        where('ownerId', '==', uid),
        limit(400)
      );
      const snap = await getDocs(q);
      snap.forEach((d) => existingKeys.add(d.id));
    }

    const entries = Object.entries(localDays).filter(
      ([dateKey]) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && (overwriteExisting || !existingKeys.has(dateKey))
    );
    if (entries.length === 0) return;

    // Commit in chunks of 400
    for (let i = 0; i < entries.length; i += 400) {
      const chunk = entries.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const [dateKey, rec] of chunk) {
        const ref = doc(db, 'users', uid, 'days', dateKey);
        if (overwriteExisting && existingKeys.has(dateKey)) {
          batch.update(ref, buildDayDocData(uid, dateKey, rec, false));
        } else {
          batch.set(ref, buildDayDocData(uid, dateKey, rec, true));
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export function subscribeToUserSettings(
  uid: string,
  onSettings: (settings: AppSettings) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onSettings(sanitizeSettings(snap.data() as Partial<AppSettings>));
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeToUserDays(
  uid: string,
  smokeMinutesPerBreak: number,
  onDays: (days: Record<string, DayRecord>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/days`;
  const q = query(
    collection(db, 'users', uid, 'days'),
    where('ownerId', '==', uid),
    limit(400)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const next: Record<string, DayRecord> = {};
      snapshot.forEach((d) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(d.id)) {
          next[d.id] = sanitizeDayRecord(d.data(), smokeMinutesPerBreak);
        }
      });
      onDays(next);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}
