/**
 * Automatische Berechnung aller gesetzlichen Feiertage in Niedersachsen
 * (feste Feiertage + bewegliche Oster-Feiertage, Christi Himmelfahrt, Pfingstmontag, Reformationstag).
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toISODate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function addDaysToDate(year: number, month: number, day: number, offsetDays: number): string {
  const dt = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return toISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Gaußsche / Anonyme Gregorianische Osterformel (Meeus/Jones/Butcher)
 */
export function getEasterSunday(year: number): { year: number; month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

const holidayCache = new Map<number, Record<string, string>>();

export function getNiedersachsenHolidaysForYear(year: number): Record<string, string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const easter = getEasterSunday(year);

  const holidays: Record<string, string> = {
    [toISODate(year, 1, 1)]: 'Neujahr',
    [addDaysToDate(easter.year, easter.month, easter.day, -2)]: 'Karfreitag',
    [addDaysToDate(easter.year, easter.month, easter.day, 1)]: 'Ostermontag',
    [toISODate(year, 5, 1)]: 'Tag der Arbeit',
    [addDaysToDate(easter.year, easter.month, easter.day, 39)]: 'Christi Himmelfahrt',
    [addDaysToDate(easter.year, easter.month, easter.day, 50)]: 'Pfingstmontag',
    [toISODate(year, 10, 3)]: 'Tag der Deutschen Einheit',
    [toISODate(year, 10, 31)]: 'Reformationstag',
    [toISODate(year, 12, 25)]: '1. Weihnachtstag',
    [toISODate(year, 12, 26)]: '2. Weihnachtstag',
  };

  holidayCache.set(year, holidays);
  return holidays;
}

export function getNiedersachsenHoliday(dateStr: string): string | null {
  const year = Number(dateStr.slice(0, 4));
  if (!Number.isFinite(year) || year < 1900 || year > 2200) return null;
  const map = getNiedersachsenHolidaysForYear(year);
  return map[dateStr] ?? null;
}

export const getHolidayName = getNiedersachsenHoliday;

