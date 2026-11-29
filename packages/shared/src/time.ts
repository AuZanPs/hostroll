/**
 * Every shop on Hostroll runs on Jakarta time (WIB, UTC+7, no daylight saving).
 * Instants are stored as UTC milliseconds; calendar days are `YYYY-MM-DD`
 * strings in WIB. Keeping the offset fixed makes day and month boundaries
 * exact on the Worker, which runs in UTC.
 */
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** The WIB calendar day of an instant. */
export function wibDate(ms: number): string {
  const d = new Date(ms + WIB_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** "19:30" in WIB. */
export function wibTime(ms: number): string {
  const d = new Date(ms + WIB_OFFSET_MS);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** The instant a WIB wall-clock time happens: ("2026-12-01", "19:30"). */
export function wibToMs(date: string, time = '00:00'): number {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0) - WIB_OFFSET_MS;
}

export function addDays(date: string, days: number): string {
  return wibDate(wibToMs(date) + days * DAY_MS);
}

/** Monday of the WIB week that holds `date`. */
export function weekStart(date: string): string {
  const day = new Date(wibToMs(date) + WIB_OFFSET_MS).getUTCDay(); // 0 = Sunday
  return addDays(date, day === 0 ? -6 : 1 - day);
}

/** First and last day of a `YYYY-MM` month. */
export function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number);
  const year = y ?? 1970;
  const mon = m ?? 1;
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return { start: `${year}-${pad(mon)}-01`, end: `${year}-${pad(mon)}-${pad(last)}` };
}

/** Monday first, as the schedule board runs. */
export const WEEKDAYS_ID = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTHS_ID = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "1 December 2026". */
export function formatDateId(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS_ID[(m ?? 1) - 1]} ${y}`;
}

/** "December 2026". */
export function formatMonthId(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS_ID[(m ?? 1) - 1]} ${y}`;
}

export function minutesBetween(startMs: number, endMs: number): number {
  return Math.max(0, Math.round((endMs - startMs) / 60_000));
}

/** "2h 30m" style duration. */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
