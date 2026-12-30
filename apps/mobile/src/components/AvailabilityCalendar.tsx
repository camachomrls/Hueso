import { Ionicons } from '@expo/vector-icons';
import type { BlockedDateDto, CalendarBusyReason, MusicianCalendarDayDto } from '@hueso/shared';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/theme-context';
import { fonts, radii, spacing, tabularNums } from '../theme/tokens';
import { getDayBusyDisplayChips } from '../utils/schedule-overlap';
import { Button } from './ui/Button';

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

const SHORT_MONTH_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

const REASON_LABELS: Record<CalendarBusyReason, string> = {
  BLOCKED: 'Fecha bloqueada',
  CONFIRMED_GIG: 'Hueso confirmado',
  CONFIRMED_DIRECT: 'Solicitud directa confirmada',
  WEEKLY_OFF: 'Día no disponible (horario semanal)',
};

export function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftYearMonth(yearMonth: string, delta: number): string {
  const [yRaw, mRaw] = yearMonth.split('-');
  const y = Number.parseInt(yRaw ?? '2026', 10);
  const m = Number.parseInt(mRaw ?? '1', 10);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatShortSpanishDate(isoDate: string): string {
  const [, mRaw, dRaw] = isoDate.split('-');
  const m = Number.parseInt(mRaw ?? '1', 10);
  const d = Number.parseInt(dRaw ?? '1', 10);
  const monthLabel = SHORT_MONTH_ES[(m - 1 + 12) % 12] ?? '';
  return `${d} ${monthLabel}`;
}

function formatMonthTitle(yearMonth: string): string {
  const [yRaw, mRaw] = yearMonth.split('-');
  const y = Number.parseInt(yRaw ?? '2026', 10);
  const m = Number.parseInt(mRaw ?? '1', 10);
  const name = MONTH_NAMES_ES[(m - 1 + 12) % 12] ?? '';
  return `${name} ${y}`;
}

function formatOwnerSlotRange(slot: BlockedDateDto): string {
  const start = new Date(slot.startsAt);
  const end = new Date(slot.endsAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(start.getHours())}:${pad(start.getMinutes())}–${pad(end.getHours())}:${pad(end.getMinutes())}`;
}

function dateOverlapsSlot(isoDate: string, slot: BlockedDateDto): boolean {
  const [yRaw, mRaw, dRaw] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  const dayStart = new Date(yRaw ?? 1970, (mRaw ?? 1) - 1, dRaw ?? 1, 0, 0, 0, 0).getTime();
  const dayEnd = new Date(yRaw ?? 1970, (mRaw ?? 1) - 1, (dRaw ?? 1) + 1, 0, 0, 0, 0).getTime();
  const slotStart = Date.parse(slot.startsAt);
  const slotEnd = Date.parse(slot.endsAt);
  return slotStart < dayEnd && slotEnd > dayStart;
}

export interface AvailabilityCalendarProps {
  mode: 'public' | 'owner';
  month: string;
  onChangeMonth: (nextMonth: string) => void;
  days: MusicianCalendarDayDto[];
  isLoading?: boolean;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  /** Owner mode only: raw blocked slots so user can unblock manual entries and see titles */
  ownerBlockedDates?: BlockedDateDto[];
  onOwnerBlockDay?: (isoDate: string) => Promise<void> | void;
  onOwnerUnblockSlot?: (slotId: string) => Promise<void> | void;
  isMutating?: boolean;
}

export function AvailabilityCalendar({
  mode,
  month,
  onChangeMonth,
  days,
  isLoading = false,
  selectedDate,
  onSelectDate,
  ownerBlockedDates = [],
  onOwnerBlockDay,
  onOwnerUnblockSlot,
  isMutating = false,
}: AvailabilityCalendarProps) {
  const { colors } = useTheme();
  const [ownerActionError, setOwnerActionError] = useState<string | null>(null);
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const dayMap = useMemo(() => {
    const map = new Map<string, MusicianCalendarDayDto>();
    for (const day of days) {
      map.set(day.date, day);
    }
    return map;
  }, [days]);

  const calendarCells = useMemo(() => {
    const [yRaw, mRaw] = month.split('-');
    const y = Number.parseInt(yRaw ?? '2026', 10);
    const m = Number.parseInt(mRaw ?? '1', 10);
    const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();

    const cells: Array<{ key: string; isoDate: string | null; dayNumber: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ key: `pad-start-${i}`, isoDate: null, dayNumber: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const isoDate = `${month}-${String(d).padStart(2, '0')}`;
      cells.push({ key: isoDate, isoDate, dayNumber: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `pad-end-${cells.length}`, isoDate: null, dayNumber: null });
    }
    return cells;
  }, [month]);

  const selectedDayData = selectedDate ? (dayMap.get(selectedDate) ?? null) : null;
  const selectedDayOwnerSlots = useMemo(() => {
    if (!selectedDate || mode !== 'owner') {
      return [];
    }
    return ownerBlockedDates.filter((slot) => dateOverlapsSlot(selectedDate, slot));
  }, [mode, ownerBlockedDates, selectedDate]);

  const handleQuickBlock = async () => {
    if (!selectedDate || !onOwnerBlockDay) {
      return;
    }
    if (selectedDate < todayIso) {
      setOwnerActionError('No puedes bloquear fechas anteriores a hoy.');
      return;
    }
    setOwnerActionError(null);
    try {
      await onOwnerBlockDay(selectedDate);
    } catch (err) {
      setOwnerActionError(err instanceof Error ? err.message : 'No se pudo bloquear esta fecha.');
    }
  };

  const handleQuickUnblock = async (slotId: string) => {
    if (!onOwnerUnblockSlot) {
      return;
    }
    setOwnerActionError(null);
    try {
      await onOwnerUnblockSlot(slotId);
    } catch (err) {
      setOwnerActionError(
        err instanceof Error ? err.message : 'No se pudo desbloquear este horario.',
      );
    }
  };

  const weeks: Array<typeof calendarCells> = [];
  for (let i = 0; i < calendarCells.length; i += 7) {
    weeks.push(calendarCells.slice(i, i + 7));
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {/* Header Month Switcher */}
      <View style={styles.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mes anterior"
          onPress={() => onChangeMonth(shiftYearMonth(month, -1))}
          style={[styles.navBtn, { backgroundColor: colors.innerCard, borderColor: colors.border }]}
        >
          <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
        </Pressable>

        <View style={styles.monthTitleWrap}>
          <Text style={[styles.monthTitle, { color: colors.textPrimary }]}>
            {formatMonthTitle(month)}
          </Text>
          {isLoading ? (
            <ActivityIndicator size="small" color={colors.accent} style={styles.spinner} />
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mes siguiente"
          onPress={() => onChangeMonth(shiftYearMonth(month, 1))}
          style={[styles.navBtn, { backgroundColor: colors.innerCard, borderColor: colors.border }]}
        >
          <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
        </Pressable>
      </View>

      {/* Weekday Labels */}
      <View style={styles.weekdayRow}>
        {WEEKDAY_HEADERS.map((label) => (
          <View key={label} style={styles.weekdayCell}>
            <Text style={[styles.weekdayText, { color: colors.textMuted }]}>{label}</Text>
          </View>
        ))}
      </View>

      {/* Day Grid */}
      <View style={styles.grid}>
        {weeks.map((week, weekIdx) => (
          <View key={`w-${weekIdx}`} style={styles.weekRow}>
            {week.map((cell) => {
              if (!cell.isoDate || cell.dayNumber === null) {
                return <View key={cell.key} style={styles.dayCellOuter} />;
              }

              const dayInfo = dayMap.get(cell.isoDate);
              const isPast = cell.isoDate < todayIso;
              const isToday = cell.isoDate === todayIso;
              const isSelected = selectedDate === cell.isoDate;
              const status = dayInfo?.status ?? 'AVAILABLE';
              const hasConfirmedBooking = Boolean(
                dayInfo?.reasons.includes('CONFIRMED_GIG') ||
                dayInfo?.reasons.includes('CONFIRMED_DIRECT'),
              );
              const isBlockedOrBusy = status === 'BUSY';
              const isPartial = status === 'PARTIAL';

              let cellBg = colors.innerCard;
              let cellBorder = isToday ? colors.accent : 'transparent';
              let numColor = colors.textPrimary;

              if (isSelected) {
                cellBg = colors.stageEmerald;
                cellBorder = colors.stageEmerald;
                numColor = colors.onStageEmerald;
              } else if (isBlockedOrBusy) {
                cellBg = colors.dangerBg;
                cellBorder = colors.mode === 'dark' ? 'rgba(240, 68, 56, 0.35)' : '#F5C2BE';
                numColor = colors.dangerText;
              } else if (isPartial && hasConfirmedBooking) {
                cellBorder = isToday ? colors.accent : colors.borderStrong;
              }

              return (
                <View key={cell.key} style={styles.dayCellOuter}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${cell.isoDate}${isPast ? ' fecha pasada' : status === 'BUSY' ? ' ocupado' : status === 'PARTIAL' ? ' parcialmente ocupado' : ' disponible'}`}
                    disabled={isPast}
                    onPress={() => {
                      setOwnerActionError(null);
                      onSelectDate(isSelected ? null : cell.isoDate);
                    }}
                    style={({ pressed }) => [
                      styles.dayCell,
                      {
                        backgroundColor: cellBg,
                        borderColor: cellBorder,
                        opacity: isPast ? 0.35 : pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        { color: numColor },
                        isSelected || isToday ? styles.dayNumberStrong : null,
                      ]}
                    >
                      {cell.dayNumber}
                    </Text>

                    <View style={styles.dotRow}>
                      {hasConfirmedBooking ? (
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: isSelected ? colors.onStageEmerald : colors.accent,
                            },
                          ]}
                        />
                      ) : null}
                      {!hasConfirmedBooking && isBlockedOrBusy ? (
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: isSelected ? colors.onStageEmerald : colors.urgent,
                            },
                          ]}
                        />
                      ) : null}
                      {!hasConfirmedBooking && isPartial && !isBlockedOrBusy ? (
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: isSelected ? colors.onStageEmerald : colors.urgent,
                            },
                          ]}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      {/* Legend */}
      <View style={[styles.legendRow, { borderTopColor: colors.border }]}>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendSwatch,
              { backgroundColor: colors.innerCard, borderColor: colors.borderStrong },
            ]}
          />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>Libre</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.accent }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>Confirmado</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendSwatch,
              { backgroundColor: colors.dangerBg, borderColor: colors.urgent },
            ]}
          />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>Bloqueado</Text>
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

      {/* Selected Day Panel */}
      {selectedDate ? (
        <View
          style={[
            styles.detailBox,
            { backgroundColor: colors.innerCard, borderColor: colors.border },
          ]}
        >
          <View style={styles.detailHeader}>
            <View style={styles.detailHeaderLeft}>
              <Ionicons name="calendar-outline" size={16} color={colors.accent} />
              <Text style={[styles.detailTitle, { color: colors.textPrimary }]}>
                {formatShortSpanishDate(selectedDate)} ({selectedDate})
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => onSelectDate(null)} hitSlop={8}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          {ownerActionError ? (
            <Text style={[styles.errorText, { color: colors.dangerText }]}>{ownerActionError}</Text>
          ) : null}

          {mode === 'public' ? (
            selectedDayData && selectedDayData.reasons.length > 0 ? (
              <View style={styles.windowsList}>
                {selectedDayData.reasons.includes('WEEKLY_OFF') ? (
                  <View style={styles.windowRow}>
                    <Ionicons name="ban-outline" size={14} color={colors.dangerText} />
                    <Text style={[styles.windowText, { color: colors.textSoft }]}>
                      {REASON_LABELS.WEEKLY_OFF}
                    </Text>
                  </View>
                ) : null}
                {getDayBusyDisplayChips(selectedDate, days).map((chip, idx) => (
                  <View key={`${chip.label}-${chip.reason}-${idx}`} style={styles.windowRow}>
                    <Ionicons
                      name={
                        chip.reason === 'BLOCKED' ? 'close-circle-outline' : 'musical-notes-outline'
                      }
                      size={14}
                      color={chip.reason === 'BLOCKED' ? colors.dangerText : colors.accent}
                    />
                    <Text style={[styles.windowText, { color: colors.textSoft }]}>
                      {chip.label} · {REASON_LABELS[chip.reason]}
                    </Text>
                  </View>
                ))}
                {selectedDayData.status === 'PARTIAL' ? (
                  <Text style={[styles.helperText, { color: colors.emeraldPillText }]}>
                    Aún puedes enviar una solicitud en un horario libre de este día.
                  </Text>
                ) : null}
              </View>
            ) : (
              <View style={styles.windowRow}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={15}
                  color={colors.emeraldPillText}
                />
                <Text style={[styles.windowText, { color: colors.emeraldPillText }]}>
                  Fecha disponible para solicitud directa
                </Text>
              </View>
            )
          ) : (
            <View style={styles.windowsList}>
              {selectedDayOwnerSlots.map((slot) => (
                <View
                  key={slot.id}
                  style={[
                    styles.ownerSlotRow,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.ownerSlotInfo}>
                    <Text style={[styles.ownerSlotTitle, { color: colors.textPrimary }]}>
                      {slot.source === 'GIG_ACCEPTED'
                        ? (slot.reason ?? 'Hueso confirmado')
                        : (slot.reason ?? 'Bloqueo manual')}
                    </Text>
                    <Text style={[styles.ownerSlotMeta, { color: colors.textSecondary }]}>
                      {formatOwnerSlotRange(slot)} ·{' '}
                      {slot.source === 'GIG_ACCEPTED' ? 'Automático' : 'Manual'}
                    </Text>
                  </View>
                  {slot.source === 'MANUAL' && onOwnerUnblockSlot ? (
                    <Button
                      title="Desbloquear"
                      variant="ghost"
                      loading={isMutating}
                      onPress={() => void handleQuickUnblock(slot.id)}
                      style={styles.compactBtn}
                    />
                  ) : null}
                </View>
              ))}

              {selectedDayData?.reasons.includes('CONFIRMED_DIRECT') ? (
                <View style={styles.windowRow}>
                  <Ionicons name="mail-open-outline" size={14} color={colors.accent} />
                  <Text style={[styles.windowText, { color: colors.textSoft }]}>
                    Tienes al menos una solicitud directa confirmada en esta fecha. Revisa Actividad
                    → Directas.
                  </Text>
                </View>
              ) : null}

              {selectedDayData?.reasons.includes('WEEKLY_OFF') ? (
                <View style={styles.windowRow}>
                  <Ionicons name="time-outline" size={14} color={colors.dangerText} />
                  <Text style={[styles.windowText, { color: colors.textSoft }]}>
                    Marcado como no disponible en tu horario semanal.
                  </Text>
                </View>
              ) : null}

              {selectedDayOwnerSlots.length === 0 &&
              !selectedDayData?.reasons.includes('CONFIRMED_DIRECT') &&
              !selectedDayData?.reasons.includes('WEEKLY_OFF') ? (
                <Text style={[styles.helperText, { color: colors.textSecondary }]}>
                  No tienes bloqueos ni compromisos confirmados en esta fecha.
                </Text>
              ) : null}

              {onOwnerBlockDay && selectedDayOwnerSlots.length === 0 ? (
                <Button
                  title={`Bloquear fecha (${formatShortSpanishDate(selectedDate)})`}
                  variant="secondary"
                  icon="ban-outline"
                  loading={isMutating}
                  onPress={() => void handleQuickBlock()}
                />
              ) : null}
            </View>
          )}
        </View>
      ) : (
        <Text style={[styles.tapHint, { color: colors.textMuted }]}>
          {mode === 'owner'
            ? 'Toca una fecha para bloquearla rápidamente o ver tus compromisos.'
            : 'Toca una fecha disponible para prellenarla en tu solicitud directa.'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  monthTitle: {
    fontFamily: fonts.headingSemiBold,
    fontSize: 16,
  },
  spinner: {
    marginLeft: 4,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekdayText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  grid: {
    gap: 6,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dayCellOuter: {
    flex: 1,
    aspectRatio: 1,
  },
  dayCell: {
    flex: 1,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 6,
    gap: 3,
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
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: fonts.body,
    fontSize: 11,
  },
  detailBox: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: 4,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  detailTitle: {
    fontFamily: fonts.headingSemiBold,
    fontSize: 14,
  },
  windowsList: {
    gap: spacing.xs,
  },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  windowText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
  },
  helperText: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
  },
  errorText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
  },
  ownerSlotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  ownerSlotInfo: {
    flex: 1,
    gap: 2,
  },
  ownerSlotTitle: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  ownerSlotMeta: {
    fontFamily: fonts.body,
    fontSize: 12,
  },
  tapHint: {
    fontFamily: fonts.body,
    fontSize: 12,
    textAlign: 'center',
    paddingTop: 2,
  },
  compactBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
  },
});
