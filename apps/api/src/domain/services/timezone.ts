import { ERROR_CODES } from '@hueso/shared';
import { AppError } from '../errors/app-error.js';

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function getFormatter(ianaTimezone: string): Intl.DateTimeFormat {
  let fmt = formatters.get(ianaTimezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: ianaTimezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(ianaTimezone, fmt);
  }
  return fmt;
}

function getZonedParts(date: Date, ianaTimezone: string): ZonedParts {
  const parts = getFormatter(ianaTimezone).formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type)?.value;
    return found ? Number.parseInt(found, 10) : 0;
  };
  return {
    year: lookup('year'),
    month: lookup('month'),
    day: lookup('day'),
    hour: lookup('hour'),
    minute: lookup('minute'),
    second: lookup('second'),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function addOneCalendarDay(dateStr: string): string {
  const parts = dateStr.split('-').map((v) => Number.parseInt(v, 10));
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

/**
 * Converts a wall-clock date/time in an IANA timezone to a canonical UTC Date
 * using two-pass offset convergence.
 */
export function localDateTimeToUtc(dateStr: string, timeStr: string, ianaTimezone: string): Date {
  const dateParts = dateStr.split('-').map((v) => Number.parseInt(v, 10));
  const timeParts = timeStr.split(':').map((v) => Number.parseInt(v, 10));
  const year = dateParts[0] ?? 1970;
  const month = dateParts[1] ?? 1;
  const day = dateParts[2] ?? 1;
  const hour = timeParts[0] ?? 0;
  const minute = timeParts[1] ?? 0;

  const targetWallUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0);

  // Pass 1: estimate offset at target UTC timestamp
  let guessMs = targetWallUtcMs;
  for (let i = 0; i < 2; i++) {
    const p = getZonedParts(new Date(guessMs), ianaTimezone);
    const observedWallUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diffMs = targetWallUtcMs - observedWallUtcMs;
    guessMs += diffMs;
  }

  return new Date(guessMs);
}

export function buildGigTimeWindow(
  eventDate: string,
  startTime: string,
  endTime: string,
  ianaTimezone: string,
): { startsAt: Date; endsAt: Date; endsNextDay: boolean } {
  if (startTime === endTime) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: 'La hora de fin debe ser distinta a la hora de inicio.',
      details: [
        { field: 'endTime', message: 'La hora de fin debe ser distinta a la hora de inicio.' },
      ],
    });
  }

  const endsNextDay = endTime < startTime;
  const endDate = endsNextDay ? addOneCalendarDay(eventDate) : eventDate;
  const startsAt = localDateTimeToUtc(eventDate, startTime, ianaTimezone);
  const endsAt = localDateTimeToUtc(endDate, endTime, ianaTimezone);

  if (endsAt.getTime() <= startsAt.getTime()) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: 400,
      message: 'El horario del evento no es válido.',
    });
  }

  return { startsAt, endsAt, endsNextDay };
}

export function formatGigLocalWindow(
  startsAt: Date,
  endsAt: Date,
  ianaTimezone: string,
): { eventDate: string; startTime: string; endTime: string; endsNextDay: boolean } {
  const startParts = getZonedParts(startsAt, ianaTimezone);
  const endParts = getZonedParts(endsAt, ianaTimezone);

  const eventDate = `${startParts.year}-${pad2(startParts.month)}-${pad2(startParts.day)}`;
  const endDate = `${endParts.year}-${pad2(endParts.month)}-${pad2(endParts.day)}`;
  const startTime = `${pad2(startParts.hour)}:${pad2(startParts.minute)}`;
  const endTime = `${pad2(endParts.hour)}:${pad2(endParts.minute)}`;

  return {
    eventDate,
    startTime,
    endTime,
    endsNextDay: endDate !== eventDate,
  };
}

export function getCurrentYearMonthInTimezone(
  ianaTimezone: string,
  now: Date = new Date(),
): string {
  const parts = getZonedParts(now, ianaTimezone);
  return `${parts.year}-${pad2(parts.month)}`;
}

export function getDaysInMonth(yearMonth: string): number {
  const parts = yearMonth.split('-').map((v) => Number.parseInt(v, 10));
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatLocalTimeInTimezone(date: Date, ianaTimezone: string): string {
  const parts = getZonedParts(date, ianaTimezone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}
