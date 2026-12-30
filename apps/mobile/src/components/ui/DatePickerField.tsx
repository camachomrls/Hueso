import { Ionicons } from '@expo/vector-icons';
import type { MusicianCalendarDayDto } from '@hueso/shared';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { getTodayIsoDate, getTomorrowIsoDate } from '../../lib/format';
import { useTheme } from '../../theme/theme-context';
import { fonts, radii, spacing, tabularNums, typography } from '../../theme/tokens';
import { formatReadableSpanishDate, ISO_DATE_RE } from '../../utils/schedule-overlap';
import { shiftYearMonth } from '../AvailabilityCalendar';
import { Button } from './Button';

const WEEKDAY_HEADERS = ['DO', 'LU', 'MA', 'MI', 'JU', 'VI', 'SA'] as const;

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

function formatMonthTitle(yearMonth: string): string {
  const [yRaw, mRaw] = yearMonth.split('-');
  const y = Number.parseInt(yRaw ?? '2026', 10);
  const m = Number.parseInt(mRaw ?? '1', 10);
  const name = MONTH_NAMES_ES[(m - 1 + 12) % 12] ?? '';
  return `${name} ${y}`;
}

export interface DatePickerFieldProps {
  label?: string;
  value: string;
  onChange: (isoDate: string) => void;
  minDate?: string;
  disabled?: boolean;
  error?: string;
  calendarDays?: MusicianCalendarDayDto[];
  onVisibleMonthChange?: (yearMonth: string) => void;
  containerStyle?: ViewStyle;
}

export function DatePickerField({
  label,
  value,
  onChange,
  minDate,
  disabled = false,
  error,
  calendarDays,
  onVisibleMonthChange,
  containerStyle,
}: DatePickerFieldProps) {
  const { colors } = useTheme();
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const tomorrowIso = useMemo(() => getTomorrowIsoDate(), []);
  const effectiveMinDate = minDate ?? todayIso;

  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() =>
    ISO_DATE_RE.test(value) ? value.slice(0, 7) : todayIso.slice(0, 7),
  );

  const dayMap = useMemo(() => {
    const map = new Map<string, MusicianCalendarDayDto>();
    for (const day of calendarDays ?? []) {
      map.set(day.date, day);
    }
    return map;
  }, [calendarDays]);

  const calendarCells = useMemo(() => {
    const [yRaw, mRaw] = visibleMonth.split('-');
    const y = Number.parseInt(yRaw ?? '2026', 10);
    const m = Number.parseInt(mRaw ?? '1', 10);
    const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();

    const cells: Array<{ key: string; isoDate: string | null; dayNumber: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ key: `pad-start-${i}`, isoDate: null, dayNumber: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const isoDate = `${visibleMonth}-${String(d).padStart(2, '0')}`;
      cells.push({ key: isoDate, isoDate, dayNumber: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `pad-end-${cells.length}`, isoDate: null, dayNumber: null });
    }
    return cells;
  }, [visibleMonth]);

  const weeks: Array<typeof calendarCells> = [];
  for (let i = 0; i < calendarCells.length; i += 7) {
    weeks.push(calendarCells.slice(i, i + 7));
  }

  const handleOpen = () => {
    if (disabled) {
      return;
    }
    const nextMonth = ISO_DATE_RE.test(value) ? value.slice(0, 7) : todayIso.slice(0, 7);
    setVisibleMonth(nextMonth);
    onVisibleMonthChange?.(nextMonth);
    setOpen(true);
  };

  const handleChangeMonth = (delta: number) => {
    const nextMonth = shiftYearMonth(visibleMonth, delta);
    setVisibleMonth(nextMonth);
    onVisibleMonthChange?.(nextMonth);
  };

  const handleJumpToday = () => {
    const todayMonth = todayIso.slice(0, 7);
    setVisibleMonth(todayMonth);
    onVisibleMonthChange?.(todayMonth);
    if (todayIso >= effectiveMinDate) {
      onChange(todayIso);
      setOpen(false);
    }
  };

  const relativeTag = value === todayIso ? 'Hoy' : value === tomorrowIso ? 'Mañana' : null;
  const canPrevMonth = shiftYearMonth(visibleMonth, -1) >= effectiveMinDate.slice(0, 7);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={[styles.label, { color: colors.textSoft }]}>{label}</Text> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${value}` : `Seleccionar fecha: ${value}`}
        disabled={disabled}
        onPress={handleOpen}
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: colors.innerCard,
            borderColor: error ? colors.dangerBorder : colors.border,
            opacity: disabled ? 0.6 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <Ionicons name="calendar-outline" size={18} color={colors.accent} />
        <View style={styles.valueRow}>
          <Text
            style={[styles.valueText, { color: value ? colors.textPrimary : colors.textMuted }]}
            numberOfLines={1}
          >
            {value ? formatReadableSpanishDate(value) : 'Elegir fecha'}
          </Text>
          {relativeTag ? (
            <View style={[styles.relPill, { backgroundColor: colors.accentMuted }]}>
              <Text style={[styles.relPillText, { color: colors.accent }]}>{relativeTag}</Text>
            </View>
          ) : null}
        </View>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>

      {error ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={() => undefined}
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.borderStrong },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Selecciona la fecha
              </Text>
              <View style={styles.headerRight}>
                {todayIso >= effectiveMinDate ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleJumpToday}
                    style={[
                      styles.todayBtn,
                      { backgroundColor: colors.accentMuted, borderColor: colors.instrumentBorder },
                    ]}
                  >
                    <Text style={[styles.todayBtnText, { color: colors.accent }]}>Hoy</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar calendario"
                  onPress={() => setOpen(false)}
                  hitSlop={8}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
            </View>

            <View style={styles.monthRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mes anterior"
                disabled={!canPrevMonth}
                onPress={() => handleChangeMonth(-1)}
                style={[
                  styles.navBtn,
                  {
                    backgroundColor: colors.innerCard,
                    borderColor: colors.border,
                    opacity: canPrevMonth ? 1 : 0.35,
                  },
                ]}
              >
                <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
              </Pressable>

              <Text style={[styles.monthTitle, { color: colors.textPrimary }]}>
                {formatMonthTitle(visibleMonth)}
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mes siguiente"
                onPress={() => handleChangeMonth(1)}
                style={[
                  styles.navBtn,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.weekdayRow}>
              {WEEKDAY_HEADERS.map((wd) => (
                <View key={wd} style={styles.weekdayCell}>
                  <Text style={[styles.weekdayText, { color: colors.textMuted }]}>{wd}</Text>
                </View>
              ))}
            </View>

            <View style={styles.grid}>
              {weeks.map((week, wIdx) => (
                <View key={`wk-${wIdx}`} style={styles.weekRow}>
                  {week.map((cell) => {
                    if (!cell.isoDate || cell.dayNumber === null) {
                      return <View key={cell.key} style={styles.dayOuter} />;
                    }

                    const isDisabled = cell.isoDate < effectiveMinDate;
                    const isSelected = cell.isoDate === value;
                    const isToday = cell.isoDate === todayIso;
                    const info = dayMap.get(cell.isoDate);
                    const hasConfirmed = Boolean(
                      info?.reasons.includes('CONFIRMED_GIG') ||
                      info?.reasons.includes('CONFIRMED_DIRECT'),
                    );
                    const isBusy = info?.status === 'BUSY';
                    const isPartial = info?.status === 'PARTIAL';

                    let bg = colors.innerCard;
                    let border = isToday ? colors.accent : 'transparent';
                    let numColor = colors.textPrimary;

                    if (isSelected) {
                      bg = colors.stageEmerald;
                      border = colors.stageEmerald;
                      numColor = colors.onStageEmerald;
                    } else if (isBusy) {
                      bg = colors.dangerBg;
                      border = colors.mode === 'dark' ? 'rgba(240, 68, 56, 0.35)' : '#F5C2BE';
                      numColor = colors.dangerText;
                    } else if (isPartial && hasConfirmed) {
                      border = isToday ? colors.accent : colors.borderStrong;
                    }

                    return (
                      <View key={cell.key} style={styles.dayOuter}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${cell.isoDate}${isDisabled ? ' no disponible' : ''}`}
                          disabled={isDisabled}
                          onPress={() => {
                            onChange(cell.isoDate!);
                            setOpen(false);
                          }}
                          style={({ pressed }) => [
                            styles.dayCell,
                            {
                              backgroundColor: bg,
                              borderColor: border,
                              opacity: isDisabled ? 0.34 : pressed ? 0.78 : 1,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.dayNumber,
                              { color: isDisabled ? colors.textMuted : numColor },
                              isSelected || isToday ? styles.dayNumberStrong : null,
                            ]}
                          >
                            {cell.dayNumber}
                          </Text>
                          {calendarDays ? (
                            <View style={styles.dotRow}>
                              {hasConfirmed ? (
                                <View
                                  style={[
                                    styles.dot,
                                    {
                                      backgroundColor: isSelected
                                        ? colors.onStageEmerald
                                        : colors.accent,
                                    },
                                  ]}
                                />
                              ) : isBusy || isPartial ? (
                                <View
                                  style={[
                                    styles.dot,
                                    {
                                      backgroundColor: isSelected
                                        ? colors.onStageEmerald
                                        : colors.urgent,
                                    },
                                  ]}
                                />
                              ) : null}
                            </View>
                          ) : null}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>

            {calendarDays && calendarDays.length > 0 ? (
              <View style={[styles.legendRow, { borderTopColor: colors.border }]}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.accent }]} />
                  <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                    Confirmado
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendSwatch,
                      { backgroundColor: colors.dangerBg, borderColor: colors.urgent },
                    ]}
                  />
                  <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                    Bloqueado
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendSwatch,
                      { backgroundColor: colors.stageEmerald, borderColor: colors.stageEmerald },
                    ]}
                  />
                  <Text style={[styles.legendText, { color: colors.textSecondary }]}>Elegido</Text>
                </View>
              </View>
            ) : null}

            <Button title="Cerrar" variant="secondary" onPress={() => setOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
  },
  field: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  valueRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minWidth: 0,
  },
  valueText: {
    ...typography.bodyMedium,
    flexShrink: 1,
  },
  relPill: {
    borderRadius: radii.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  relPillText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  errorText: {
    ...typography.caption,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 16, 15, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  modalTitle: {
    ...typography.h3,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  todayBtn: {
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  todayBtnText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontFamily: fonts.headingSemiBold,
    fontSize: 16,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  weekdayText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  grid: {
    gap: 5,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dayOuter: {
    flex: 1,
    aspectRatio: 1,
  },
  dayCell: {
    flex: 1,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayNumber: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    ...tabularNums,
  },
  dayNumberStrong: {
    fontFamily: fonts.headingBold,
  },
  dotRow: {
    height: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendSwatch: {
    width: 11,
    height: 11,
    borderRadius: 3,
    borderWidth: 1,
  },
  legendText: {
    fontFamily: fonts.body,
    fontSize: 11,
  },
});
