import type { CalendarBusyReason, MusicianCalendarDayDto } from '@hueso/shared';

const SHORT_WEEKDAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const LOCAL_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function addOneDayIso(isoDate: string): string {
  const [yRaw, mRaw, dRaw] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  const next = new Date(Date.UTC(yRaw ?? 1970, (mRaw ?? 1) - 1, (dRaw ?? 1) + 1));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

export function formatReadableSpanishDate(isoDate: string): string {
  if (!ISO_DATE_RE.test(isoDate)) {
    return isoDate;
  }
  const [yRaw, mRaw, dRaw] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  const year = yRaw ?? 1970;
  const month = mRaw ?? 1;
  const day = dRaw ?? 1;
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const weekday = SHORT_WEEKDAYS_ES[utcDate.getUTCDay()] ?? '';
  const monthLabel = SHORT_MONTHS_ES[month - 1] ?? '';
  return `${weekday} ${day} ${monthLabel} ${year}`;
}

export function formatTime12hHint(hhmm: string): string {
  if (!LOCAL_TIME_RE.test(hhmm)) {
    return '';
  }
  const [hRaw, mRaw] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  const hour24 = hRaw ?? 0;
  const minute = mRaw ?? 0;
  const suffix = hour24 >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${pad2(minute)} ${suffix}`;
}

export function timeToMinutes(hhmm: string): number {
  if (hhmm === '24:00') {
    return 1440;
  }
  const [hRaw, mRaw] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  return (hRaw ?? 0) * 60 + (mRaw ?? 0);
}

export function isOvernightWindow(startTime: string, endTime: string): boolean {
  return LOCAL_TIME_RE.test(startTime) && LOCAL_TIME_RE.test(endTime) && endTime < startTime;
}

export function isSameStartEndTime(startTime: string, endTime: string): boolean {
  return LOCAL_TIME_RE.test(startTime) && LOCAL_TIME_RE.test(endTime) && startTime === endTime;
}

export function isPastIsoDate(isoDate: string, todayIso: string): boolean {
  return ISO_DATE_RE.test(isoDate) && ISO_DATE_RE.test(todayIso) && isoDate < todayIso;
}

export interface BusyDisplayChip {
  label: string;
  reason: CalendarBusyReason;
}

interface ResolvedDayWindow {
  startMin: number;
  endMin: number;
  reason: CalendarBusyReason;
  displayRange: string;
}

function resolveDayWindowsWithOvernightLabels(
  eventDate: string,
  calendarDays: MusicianCalendarDayDto[],
): ResolvedDayWindow[] {
  const day = calendarDays.find((d) => d.date === eventDate);
  if (!day || day.busyWindows.length === 0) {
    return [];
  }
  const nextDay = calendarDays.find((d) => d.date === addOneDayIso(eventDate));
  const nextWindows = nextDay?.busyWindows ?? [];

  return day.busyWindows.map((win) => {
    const startMin = timeToMinutes(win.startTime);
    const endMin = timeToMinutes(win.endTime);

    if (win.endTime === '24:00') {
      const continuation = nextWindows.find(
        (nw) => nw.startTime === '00:00' && nw.reason === win.reason,
      );
      if (continuation) {
        return {
          startMin,
          endMin,
          reason: win.reason,
          displayRange: `${win.startTime} – ${continuation.endTime} (+1 día)`,
        };
      }
    }

    return {
      startMin,
      endMin,
      reason: win.reason,
      displayRange: `${win.startTime} – ${win.endTime}`,
    };
  });
}

/**
 * Returns privacy-safe busy window labels for a date, merging overnight
 * continuations (`D 20:00–24:00` + `D+1 00:00–01:00`) into `20:00 – 01:00 (+1 día)`.
 */
export function getDayBusyDisplayChips(
  eventDate: string,
  calendarDays: MusicianCalendarDayDto[],
): BusyDisplayChip[] {
  return resolveDayWindowsWithOvernightLabels(eventDate, calendarDays).map((win) => ({
    label: win.displayRange,
    reason: win.reason,
  }));
}

export interface ScheduleConflictItem {
  date: string;
  displayRange: string;
  reason: CalendarBusyReason;
}

export interface ScheduleOverlapAnalysis {
  isPastDate: boolean;
  isInvalidEqualTime: boolean;
  isOvernight: boolean;
  busyChips: BusyDisplayChip[];
  hasWeeklyOff: boolean;
  hardConflicts: ScheduleConflictItem[];
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/**
 * Evaluates a candidate event window `[startTime, endTime)` on `eventDate` against
 * public calendar busy windows on `eventDate` and (when overnight) `eventDate + 1`.
 * Uses strict half-open intervals so back-to-back bookings are permitted.
 */
export function analyzeScheduleOverlap(params: {
  eventDate: string;
  startTime: string;
  endTime: string;
  calendarDays: MusicianCalendarDayDto[];
  todayIso: string;
}): ScheduleOverlapAnalysis {
  const { eventDate, startTime, endTime, calendarDays, todayIso } = params;
  const isPastDate = isPastIsoDate(eventDate, todayIso);
  const validTimes = LOCAL_TIME_RE.test(startTime) && LOCAL_TIME_RE.test(endTime);
  const isInvalidEqualTime = validTimes && startTime === endTime;
  const isOvernight = validTimes && endTime < startTime;

  const day = calendarDays.find((d) => d.date === eventDate);
  const hasWeeklyOff = Boolean(day?.reasons.includes('WEEKLY_OFF'));
  const resolvedToday = resolveDayWindowsWithOvernightLabels(eventDate, calendarDays);
  const busyChips = resolvedToday.map((win) => ({
    label: win.displayRange,
    reason: win.reason,
  }));

  const hardConflicts: ScheduleConflictItem[] = [];
  if (!validTimes || isInvalidEqualTime || !ISO_DATE_RE.test(eventDate)) {
    return {
      isPastDate,
      isInvalidEqualTime,
      isOvernight,
      busyChips,
      hasWeeklyOff,
      hardConflicts,
    };
  }

  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  const seenKeys = new Set<string>();

  const pushConflict = (item: ScheduleConflictItem) => {
    const key = `${item.date}|${item.displayRange}|${item.reason}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      hardConflicts.push(item);
    }
  };

  // Segment on day D: [startMin, isOvernight ? 1440 : endMin)
  const dayDEndMin = isOvernight ? 1440 : endMin;
  for (const win of resolvedToday) {
    if (intervalsOverlap(startMin, dayDEndMin, win.startMin, win.endMin)) {
      pushConflict({
        date: eventDate,
        displayRange: win.displayRange,
        reason: win.reason,
      });
    }
  }

  // Overnight continuation on day D+1: [0, endMin)
  if (isOvernight && endMin > 0) {
    const nextDate = addOneDayIso(eventDate);
    const resolvedNext = resolveDayWindowsWithOvernightLabels(nextDate, calendarDays);
    for (const win of resolvedNext) {
      if (intervalsOverlap(0, endMin, win.startMin, win.endMin)) {
        pushConflict({
          date: nextDate,
          displayRange: win.displayRange,
          reason: win.reason,
        });
      }
    }
  }

  return {
    isPastDate,
    isInvalidEqualTime,
    isOvernight,
    busyChips,
    hasWeeklyOff,
    hardConflicts,
  };
}
