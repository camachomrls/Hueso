import type { MusicianCalendarDayDto } from '@hueso/shared';
import { describe, expect, it } from 'vitest';
import {
  addOneDayIso,
  analyzeScheduleOverlap,
  formatReadableSpanishDate,
  formatTime12hHint,
  getDayBusyDisplayChips,
  isOvernightWindow,
  isPastIsoDate,
} from '../schedule-overlap';

describe('schedule-overlap utilities', () => {
  it('handles date rollover across month/year boundaries and past date checks', () => {
    expect(addOneDayIso('2026-12-31')).toBe('2027-01-01');
    expect(addOneDayIso('2026-02-28')).toBe('2026-03-01');
    expect(isPastIsoDate('2026-12-29', '2026-12-30')).toBe(true);
    expect(isPastIsoDate('2026-12-30', '2026-12-30')).toBe(false);
    expect(isPastIsoDate('2026-12-31', '2026-12-30')).toBe(false);
    expect(formatReadableSpanishDate('2026-12-30')).toBe('Mié 30 dic 2026');
    expect(formatTime12hHint('20:00')).toBe('8:00 p. m.');
    expect(formatTime12hHint('00:00')).toBe('12:00 a. m.');
    expect(isOvernightWindow('20:00', '01:00')).toBe(true);
    expect(isOvernightWindow('14:00', '18:00')).toBe(false);
    expect(isOvernightWindow('20:00', '20:00')).toBe(false);
  });

  it('merges overnight busy windows into (+1 día) labels and allows non-overlapping same-day gigs', () => {
    const calendarDays: MusicianCalendarDayDto[] = [
      {
        date: '2026-12-30',
        status: 'PARTIAL',
        reasons: ['CONFIRMED_DIRECT', 'CONFIRMED_GIG'],
        busyWindows: [
          { startTime: '14:00', endTime: '18:00', reason: 'CONFIRMED_GIG' },
          { startTime: '20:00', endTime: '24:00', reason: 'CONFIRMED_DIRECT' },
        ],
      },
      {
        date: '2026-12-31',
        status: 'PARTIAL',
        reasons: ['CONFIRMED_DIRECT'],
        busyWindows: [{ startTime: '00:00', endTime: '01:00', reason: 'CONFIRMED_DIRECT' }],
      },
    ];

    expect(getDayBusyDisplayChips('2026-12-30', calendarDays)).toEqual([
      { label: '14:00 – 18:00', reason: 'CONFIRMED_GIG' },
      { label: '20:00 – 01:00 (+1 día)', reason: 'CONFIRMED_DIRECT' },
    ]);

    // Gap between 18:00 and 20:00 on same day -> NO conflict (back-to-back allowed)
    const freeGap = analyzeScheduleOverlap({
      eventDate: '2026-12-30',
      startTime: '18:00',
      endTime: '20:00',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(freeGap.hardConflicts).toEqual([]);
    expect(freeGap.busyChips).toHaveLength(2);

    // Overlapping afternoon gig 15:00-17:00 -> conflict
    const overlapAfternoon = analyzeScheduleOverlap({
      eventDate: '2026-12-30',
      startTime: '15:00',
      endTime: '17:00',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(overlapAfternoon.hardConflicts).toEqual([
      { date: '2026-12-30', displayRange: '14:00 – 18:00', reason: 'CONFIRMED_GIG' },
    ]);

    // Overlapping overnight continuation on D+1: 00:00-02:00 and 00:30-01:30 -> conflict
    const overlapNextMidnight = analyzeScheduleOverlap({
      eventDate: '2026-12-31',
      startTime: '00:00',
      endTime: '02:00',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(overlapNextMidnight.hardConflicts).toEqual([
      { date: '2026-12-31', displayRange: '00:00 – 01:00', reason: 'CONFIRMED_DIRECT' },
    ]);

    const overlapNextPartial = analyzeScheduleOverlap({
      eventDate: '2026-12-31',
      startTime: '00:30',
      endTime: '01:30',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(overlapNextPartial.hardConflicts).toHaveLength(1);

    // Back-to-back on D+1 starting exactly at 01:00 -> NO conflict
    const freeAfterMidnight = analyzeScheduleOverlap({
      eventDate: '2026-12-31',
      startTime: '01:00',
      endTime: '04:00',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(freeAfterMidnight.hardConflicts).toEqual([]);
  });

  it('detects conflict when a new overnight event on D spills into a busy slot on D+1', () => {
    const calendarDays: MusicianCalendarDayDto[] = [
      {
        date: '2026-12-31',
        status: 'AVAILABLE',
        reasons: [],
        busyWindows: [],
      },
      {
        date: '2027-01-01',
        status: 'PARTIAL',
        reasons: ['BLOCKED'],
        busyWindows: [{ startTime: '00:30', endTime: '02:00', reason: 'BLOCKED' }],
      },
    ];

    const spillConflict = analyzeScheduleOverlap({
      eventDate: '2026-12-31',
      startTime: '22:00',
      endTime: '02:00',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(spillConflict.isOvernight).toBe(true);
    expect(spillConflict.hardConflicts).toEqual([
      { date: '2027-01-01', displayRange: '00:30 – 02:00', reason: 'BLOCKED' },
    ]);
  });

  it('treats WEEKLY_OFF as soft warning and flags equal start/end times', () => {
    const calendarDays: MusicianCalendarDayDto[] = [
      {
        date: '2027-01-03',
        status: 'BUSY',
        reasons: ['WEEKLY_OFF'],
        busyWindows: [],
      },
    ];

    const result = analyzeScheduleOverlap({
      eventDate: '2027-01-03',
      startTime: '18:00',
      endTime: '21:00',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(result.hasWeeklyOff).toBe(true);
    expect(result.hardConflicts).toEqual([]);

    const equalTimes = analyzeScheduleOverlap({
      eventDate: '2027-01-03',
      startTime: '18:00',
      endTime: '18:00',
      calendarDays,
      todayIso: '2026-12-29',
    });
    expect(equalTimes.isInvalidEqualTime).toBe(true);
  });
});
