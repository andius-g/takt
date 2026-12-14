import {
  AppSettings,
  DayBreakdown,
  DayRecord,
  DayStatus,
  GlzAmpelResult,
  PauseWatcherInfo,
  SessionBlock,
  StampStatusInfo,
  TimeParts,
} from './timeTracking';
import { getHolidayName } from './holidaysNiedersachsen';

export const PAUSE_30_THRESHOLD_SECS = 6 * 3600 + 30 * 60; // 23400s (> 06:29:59)
export const PAUSE_45_THRESHOLD_SECS = 9 * 3600 + 45 * 60; // 35100s (> 09:44:59)

export const STATUS_LABELS: Record<DayStatus, string> = {
  work: 'Arbeit',
  vacation: 'Urlaub',
  sick: 'Krank',
  holiday: 'Feiertag',
  free: 'Frei',
};

export const WEEKDAYS_FULL = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
];

export const DAY_FULL_MON_SUN = [
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
  'Sonntag',
];

export const DAY_SHORT_MON_SUN = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function format2(val: number | string): string {
  return String(val).padStart(2, '0');
}

export function getDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${format2(date.getMonth() + 1)}-${format2(date.getDate())}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function formatGermanDate(date: Date): string {
  return `${WEEKDAYS_FULL[date.getDay()]}, ${format2(date.getDate())}.${format2(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function getNowSecsOfDay(now: Date = new Date()): number {
  return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
}

export function getNowTimeParts(now: Date = new Date()): TimeParts {
  return {
    h: format2(now.getHours()),
    m: format2(now.getMinutes()),
    s: format2(now.getSeconds()),
  };
}

export function timePartsToSecs(tp: TimeParts | null | undefined): number | null {
  if (!tp || tp.h === '' || tp.h === undefined) return null;
  const h = parseInt(tp.h, 10);
  const m = parseInt(tp.m || '0', 10);
  const s = parseInt(tp.s || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m) || Number.isNaN(s)) return null;
  return h * 3600 + m * 60 + s;
}

export function formatTimePartsHM(tp: TimeParts | null | undefined): string {
  if (!tp || tp.h === '' || tp.h === undefined) return '';
  return `${format2(parseInt(tp.h, 10) || 0)}:${format2(parseInt(tp.m || '0', 10) || 0)}`;
}

export function isEndAfterStart(start: TimeParts | null, end: TimeParts | null): boolean {
  const s = timePartsToSecs(start);
  const e = timePartsToSecs(end);
  if (s === null || e === null) return true;
  return e > s;
}

export function parseHhMmString(str: string): TimeParts | null {
  if (!str) return null;
  const trimmed = str.trim();
  if (!trimmed || trimmed.includes('_')) return null;
  const colonMatch = trimmed.match(/^(\d{1,2})\s*[:.,]\s*(\d{1,2})$/);
  if (colonMatch) {
    const h = parseInt(colonMatch[1], 10);
    const m = parseInt(colonMatch[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return { h: format2(h), m: format2(m), s: '00' };
    }
    return null;
  }
  const digits = trimmed.replace(/\D/g, '').slice(0, 4);
  if (!digits) return null;
  let h = 0;
  let m = 0;
  if (digits.length <= 2) {
    h = parseInt(digits, 10);
    m = 0;
  } else if (digits.length === 3) {
    h = parseInt(digits.slice(0, 2), 10);
    m = parseInt(digits[2], 10) * 10;
  } else {
    h = parseInt(digits.slice(0, 2), 10);
    m = parseInt(digits.slice(2, 4), 10);
  }
  if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
    return { h: format2(h), m: format2(m), s: '00' };
  }
  return null;
}

export function formatSecsToHhMmSs(totalSecs: number): string {
  const s = Math.max(0, Math.floor(totalSecs));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${format2(hh)}:${format2(mm)}:${format2(ss)}`;
}

export function formatSecsToHhMm(totalSecs: number): string {
  const s = Math.max(0, Math.floor(Math.abs(totalSecs)));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  return `${format2(hh)}:${format2(mm)}`;
}

export function formatSignedHhMm(secs: number): string {
  const sign = secs < 0 ? '-' : '+';
  return `${sign}${formatSecsToHhMm(secs)} h`;
}

export function formatSignedHhMmSs(secs: number): string {
  const sign = secs < 0 ? '-' : '+';
  return `${sign}${formatSecsToHhMmSs(Math.abs(secs))}`;
}

export function getCalendarWeekInfo(date: Date): { week: number; year: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { week, year: isoYear };
}

export function getMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function getDefaultStatusForDate(dateKey: string): DayStatus {
  if (getHolidayName(dateKey)) return 'holiday';
  const dow = parseDateKey(dateKey).getDay();
  return dow === 0 || dow === 6 ? 'free' : 'work';
}

export function hasWeekendBooking(rec: DayRecord | null | undefined): boolean {
  if (!rec) return false;
  const hasTimes =
    (Array.isArray(rec.sessions) &&
      rec.sessions.some((b) => (b.start && b.start.h !== '') || (b.end && b.end.h !== ''))) ||
    (rec.startH !== undefined && rec.startH !== '') ||
    (rec.endH !== undefined && rec.endH !== '');
  const hasSmoke = typeof rec.smokeCount === 'number' && rec.smokeCount > 0;
  const hasFinal = !!rec.dayFinalized;
  const hasNonFreeStatus = rec.status !== 'free' && rec.status !== 'work';
  return hasTimes || hasSmoke || hasFinal || hasNonFreeStatus;
}

export function getSessionMetrics(
  sessions: SessionBlock[],
  liveNowSecs: number | null
): { totalPresSecs: number; totalGapSecs: number; isLive: boolean } {
  const validIntervals: Array<{ start: number; end: number }> = [];
  let isLive = false;

  for (const b of sessions) {
    const s = timePartsToSecs(b.start);
    if (s === null) continue;
    const e = timePartsToSecs(b.end);
    if (e !== null) {
      if (e > s) validIntervals.push({ start: s, end: e });
    } else if (liveNowSecs !== null && liveNowSecs >= s) {
      validIntervals.push({ start: s, end: liveNowSecs });
      isLive = true;
    }
  }

  if (validIntervals.length === 0) {
    return { totalPresSecs: 0, totalGapSecs: 0, isLive: false };
  }

  validIntervals.sort((a, b) => a.start - b.start);

  let totalPresSecs = 0;
  let totalGapSecs = 0;
  let prevEnd: number | null = null;

  for (const iv of validIntervals) {
    if (prevEnd !== null && iv.start > prevEnd) {
      totalGapSecs += iv.start - prevEnd;
    }
    const effectiveStart = prevEnd !== null ? Math.max(iv.start, prevEnd) : iv.start;
    if (iv.end > effectiveStart) {
      totalPresSecs += iv.end - effectiveStart;
      prevEnd = iv.end;
    }
  }

  return { totalPresSecs, totalGapSecs, isLive };
}

export function getDeductionDetails(
  totalPresSecs: number,
  smokeSecs: number,
  totalGapSecs: number
): Omit<DayBreakdown, 'isLive'> {
  const pres = Math.max(0, totalPresSecs);
  const gap = Math.max(0, totalGapSecs);
  const smoke = Math.max(0, smokeSecs);

  let legalPauseMinSecs = 0;
  if (pres >= PAUSE_45_THRESHOLD_SECS) {
    legalPauseMinSecs = 2700; // 45m
  } else if (pres >= PAUSE_30_THRESHOLD_SECS) {
    legalPauseMinSecs = 1800; // 30m
  }

  const remLegalSecs = Math.max(0, legalPauseMinSecs - gap);
  const deductSecs = Math.max(remLegalSecs, smoke);
  const netSecs = Math.max(0, pres - deductSecs);

  return {
    presSecs: pres,
    gapSecs: gap,
    smokeSecs: smoke,
    legalPauseMinSecs,
    remLegalSecs,
    deductSecs,
    netSecs,
  };
}

export function getDayBreakdown(
  rec: DayRecord | null | undefined,
  liveNowSecs: number | null,
  smokeMinutesPerBreak: number
): DayBreakdown {
  if (!rec || rec.status !== 'work') {
    return {
      presSecs: 0,
      gapSecs: 0,
      smokeSecs: 0,
      legalPauseMinSecs: 0,
      remLegalSecs: 0,
      deductSecs: 0,
      netSecs: 0,
      isLive: false,
    };
  }
  const sessions = Array.isArray(rec.sessions) ? rec.sessions : [];
  const { totalPresSecs, totalGapSecs, isLive } = getSessionMetrics(
    sessions,
    rec.dayFinalized ? null : liveNowSecs
  );
  const smokeSecs = Math.max(0, (rec.smokeCount || 0) * smokeMinutesPerBreak * 60);
  const details = getDeductionDetails(totalPresSecs, smokeSecs, totalGapSecs);
  return { ...details, isLive };
}

export function getRequiredPresenceSecs(
  targetNetSecs: number,
  smokeSecs = 0,
  totalGapSecs = 0
): number {
  const cleanNet = Math.max(0, targetNetSecs);
  const cleanSmoke = Math.max(0, smokeSecs);
  const cleanGap = Math.max(0, totalGapSecs);
  if (cleanNet + cleanSmoke < PAUSE_30_THRESHOLD_SECS) return cleanNet + cleanSmoke;
  const remLegal30 = Math.max(0, 1800 - cleanGap);
  const deduct30 = Math.max(remLegal30, cleanSmoke);
  const presWith30 = cleanNet + deduct30;
  if (presWith30 < PAUSE_45_THRESHOLD_SECS) return presWith30;
  const remLegal45 = Math.max(0, 2700 - cleanGap);
  const deduct45 = Math.max(remLegal45, cleanSmoke);
  return cleanNet + deduct45;
}

export function getFirstFilledStart(sessions: SessionBlock[]): TimeParts | null {
  for (const b of sessions) {
    if (b.start && b.start.h !== '') {
      return {
        h: format2(parseInt(b.start.h, 10) || 0),
        m: format2(parseInt(b.start.m || '0', 10) || 0),
        s: format2(parseInt(b.start.s || '0', 10) || 0),
      };
    }
  }
  return null;
}

export function getLastFilledSession(sessions: SessionBlock[]): SessionBlock | null {
  for (let i = sessions.length - 1; i >= 0; i--) {
    const b = sessions[i];
    if ((b.start && b.start.h !== '') || (b.end && b.end.h !== '')) return b;
  }
  return null;
}

export function isSessionOpen(sessions: SessionBlock[]): boolean {
  const last = getLastFilledSession(sessions);
  return !!(last && last.start && last.start.h !== '' && (!last.end || last.end.h === ''));
}

export function getStampStatusInfo(todayRecord: DayRecord | null): StampStatusInfo {
  const sessions = todayRecord?.sessions || [];
  const pS = getFirstFilledStart(sessions);
  const lastSess = getLastFilledSession(sessions);
  const pE = lastSess?.end && lastSess.end.h !== '' ? lastSess.end : null;
  const hasOpen = isSessionOpen(sessions);

  if (todayRecord?.dayFinalized && !hasOpen) {
    return {
      state: 'final',
      cardLabel: 'Feierabend',
      cardDetail: pE ? `${formatTimePartsHM(pE)}` : '',
    };
  }
  if (hasOpen && lastSess?.start) {
    return {
      state: 'in',
      cardLabel: 'Eingestempelt',
      cardDetail: `seit ${formatTimePartsHM(lastSess.start)}`,
    };
  }
  if (pE) {
    const untilStr = formatTimePartsHM(pE);
    return {
      state: 'out',
      cardLabel: 'Ausgestempelt',
      cardDetail: pS ? `${formatTimePartsHM(pS)} – ${untilStr}` : untilStr,
    };
  }
  return {
    state: 'neutral',
    cardLabel: 'Nicht eingestempelt',
    cardDetail: '',
  };
}

export function computeSollTargetClock(
  todayRecord: DayRecord | null,
  settings: AppSettings,
  now: Date
): string | null {
  const dow = now.getDay();
  if (dow === 0 || dow === 6) return null;
  const sollTotalSecs = settings.sollHours * 3600 + settings.sollMinutes * 60;
  if (sollTotalSecs <= 0) return null;
  if (!todayRecord || todayRecord.dayFinalized) return null;
  const pS = getFirstFilledStart(todayRecord.sessions);
  if (!pS) return null;

  const open = isSessionOpen(todayRecord.sessions);
  const { totalGapSecs } = getSessionMetrics(
    todayRecord.sessions,
    open ? getNowSecsOfDay(now) : null
  );
  const smokeSecs = (todayRecord.smokeCount || 0) * settings.smokeMinutesPerBreak * 60;
  const requiredPresSecs = getRequiredPresenceSecs(sollTotalSecs, smokeSecs, totalGapSecs);

  const startDate = new Date(now);
  startDate.setHours(parseInt(pS.h, 10), parseInt(pS.m, 10) || 0, parseInt(pS.s, 10) || 0, 0);
  const targetDate = new Date(startDate.getTime() + (requiredPresSecs + totalGapSecs) * 1000);
  return `${format2(targetDate.getHours())}:${format2(targetDate.getMinutes())}:${format2(targetDate.getSeconds())}`;
}

export function computePauseWatcher(
  todayRecord: DayRecord | null,
  now: Date,
  peek45 = false
): PauseWatcherInfo {
  const hidden: PauseWatcherInfo = {
    visible: false,
    stage: '30m',
    isPeek45: false,
    badgeText: '30-Min-Grenze',
    limitClockStr: '--:--:--',
    remainingSecs: 0,
    progressRatio: 0,
  };
  if (!todayRecord || todayRecord.dayFinalized) return hidden;
  const pS = getFirstFilledStart(todayRecord.sessions);
  if (!pS || !isSessionOpen(todayRecord.sessions)) return hidden;

  const stH = parseInt(pS.h, 10);
  const stM = parseInt(pS.m, 10) || 0;
  const stS = parseInt(pS.s, 10) || 0;
  const startSecs = stH * 3600 + stM * 60 + stS;
  const nowSecs = getNowSecsOfDay(now);
  if (nowSecs < startSecs) return hidden;

  const { totalGapSecs, totalPresSecs } = getSessionMetrics(todayRecord.sessions, nowSecs);
  if (totalGapSecs >= 2700) return hidden;

  const presVal = totalPresSecs > 0 ? totalPresSecs : nowSecs - startSecs;
  const startDate = new Date(now);
  startDate.setHours(stH, stM, stS, 0);
  const addClock = (secs: number) => {
    const d = new Date(startDate.getTime() + (secs + totalGapSecs) * 1000);
    return `${format2(d.getHours())}:${format2(d.getMinutes())}:${format2(d.getSeconds())}`;
  };

  const limit30TargetSecs = PAUSE_30_THRESHOLD_SECS - 1; // 06:29:59
  const limit45TargetSecs = PAUSE_45_THRESHOLD_SECS - 1; // 09:44:59

  if (presVal <= limit30TargetSecs && totalGapSecs < 1800 && !peek45) {
    const remainingSecs = limit30TargetSecs - presVal;
    return {
      visible: true,
      stage: '30m',
      isPeek45: false,
      badgeText: '30-Min-Grenze',
      limitClockStr: `bis ${addClock(limit30TargetSecs)}`,
      remainingSecs,
      progressRatio: Math.min(1, Math.max(0, presVal / limit30TargetSecs)),
    };
  }

  if (presVal <= limit45TargetSecs) {
    const remainingSecs = limit45TargetSecs - presVal;
    return {
      visible: true,
      stage: '45m',
      isPeek45: peek45 && presVal <= limit30TargetSecs && totalGapSecs < 1800,
      badgeText: peek45 ? '45er-Vorschau' : '45er-Warner',
      limitClockStr: `bis ${addClock(limit45TargetSecs)}`,
      remainingSecs,
      progressRatio: Math.min(1, Math.max(0, presVal / limit45TargetSecs)),
    };
  }

  return hidden;
}

export function computeGlzAmpel(
  daysMap: Record<string, DayRecord>,
  settings: AppSettings,
  now: Date
): GlzAmpelResult {
  const todayStr = getDateKey(now);
  const nowSecs = getNowSecsOfDay(now);
  const sollSecsPerDay = settings.sollHours * 3600 + settings.sollMinutes * 60;
  let deltaSecs = 0;

  for (const [dateStr, saved] of Object.entries(daysMap)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
    if (settings.glzBaseDate && dateStr < settings.glzBaseDate) continue;
    const dt = parseDateKey(dateStr);
    const dow = dt.getDay();
    const isWeekend = dow === 0 || dow === 6;
    const daySoll = isWeekend ? 0 : sollSecsPerDay;

    let dayCredited = 0;
    if (saved.status === 'work') {
      const bd = getDayBreakdown(
        saved,
        dateStr === todayStr ? nowSecs : null,
        settings.smokeMinutesPerBreak
      );
      dayCredited = bd.netSecs;
      if (dateStr !== todayStr && dayCredited === 0 && bd.presSecs === 0 && dateStr > todayStr) {
        continue;
      }
    } else if (saved.status === 'vacation' || saved.status === 'sick' || saved.status === 'holiday') {
      dayCredited = daySoll;
    } else {
      dayCredited = 0;
    }

    deltaSecs += dayCredited - daySoll;
  }

  const totalHours = settings.glzBaseHours + deltaSecs / 3600;
  const faktor = (settings.weeklyHours > 0 ? settings.weeklyHours : 40) / 40;
  const gruenMin = -20 * faktor;
  const gruenMax = 40 * faktor;
  const gelbMin = -40 * faktor;
  const gelbMax = 80 * faktor;
  const rotMax = 100 * faktor;

  const fmtSigned = (num: number) => (num >= 0 ? '+' : '') + num.toFixed(2).replace('.', ',');
  const fmtPlain = (num: number) => Math.abs(num).toFixed(1).replace('.', ',');

  let level: GlzAmpelResult['level'] = 'gruen';
  let infoText = '';

  if (totalHours >= gruenMin && totalHours <= gruenMax) {
    level = 'gruen';
    infoText = `Grün · noch ${fmtPlain(gruenMax - totalHours)}h bis Gelb`;
  } else if (
    (totalHours > gruenMax && totalHours <= gelbMax) ||
    (totalHours < gruenMin && totalHours >= gelbMin)
  ) {
    level = 'gelb';
    infoText =
      totalHours > gruenMax
        ? `Gelb · noch ${fmtPlain(gelbMax - totalHours)}h bis Rot`
        : `Gelb (Minus) · noch ${fmtPlain(totalHours - gelbMin)}h Puffer`;
  } else {
    level = 'rot';
    infoText =
      totalHours > rotMax
        ? `Rot (> ${rotMax.toFixed(0)}h Max!)`
        : totalHours < gelbMin
        ? 'Rot (Minus-Grenze!)'
        : 'Rot · Rückführung nötig';
  }

  return {
    totalHours,
    level,
    infoText,
    formattedPill: `GLZ: ${fmtSigned(totalHours)}h (${infoText})`,
  };
}
