import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { fonts, radii, spacing, tabularNums, typography } from '../../theme/tokens';
import { formatTime12hHint, LOCAL_TIME_RE } from '../../utils/schedule-overlap';
import { Button } from './Button';
import { NativeTimePicker } from './NativeTimePicker';

const HOURS = Array.from({ length: 24 }, (_, idx) => idx);
const QUICK_MINUTES = [0, 15, 30, 45] as const;
const QUICK_PRESETS = ['12:00', '16:00', '18:00', '20:00', '22:00', '00:00', '02:00'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseHhmm(value: string): { hour: number; minute: number } {
  if (!LOCAL_TIME_RE.test(value)) {
    return { hour: 20, minute: 0 };
  }
  const [hRaw, mRaw] = value.split(':').map((n) => Number.parseInt(n, 10));
  return {
    hour: Number.isFinite(hRaw) ? hRaw! : 20,
    minute: Number.isFinite(mRaw) ? mRaw! : 0,
  };
}

export interface TimePickerFieldProps {
  label?: string;
  value: string;
  onChange: (hhmm: string) => void;
  disabled?: boolean;
  error?: string;
  containerStyle?: ViewStyle;
}

export function TimePickerField({
  label,
  value,
  onChange,
  disabled = false,
  error,
  containerStyle,
}: TimePickerFieldProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [draftHour, setDraftHour] = useState(() => parseHhmm(value).hour);
  const [draftMinute, setDraftMinute] = useState(() => parseHhmm(value).minute);

  const handleOpen = () => {
    if (disabled) {
      return;
    }
    const parsed = parseHhmm(value);
    setDraftHour(parsed.hour);
    setDraftMinute(parsed.minute);
    setOpen(true);
  };

  const adjustMinute = (delta: number) => {
    setDraftMinute((prev) => {
      const next = (prev + delta + 60) % 60;
      return next;
    });
  };

  const draftValue = `${pad2(draftHour)}:${pad2(draftMinute)}`;
  const hint12h = formatTime12hHint(value);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={[styles.label, { color: colors.textSoft }]}>{label}</Text> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${value}` : `Seleccionar hora: ${value}`}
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
        <Ionicons name="time-outline" size={18} color={colors.accent} />
        <View style={styles.valueWrap}>
          <Text style={[styles.valueText, tabularNums, { color: colors.textPrimary }]}>
            {LOCAL_TIME_RE.test(value) ? value : '--:--'}
          </Text>
          {hint12h ? (
            <Text style={[styles.hintText, { color: colors.textMuted }]} numberOfLines={1}>
              {hint12h}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>

      {error ? <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text> : null}

      {Platform.OS !== 'web' ? (
        <NativeTimePicker
          visible={open}
          value={value}
          onCancel={() => setOpen(false)}
          onConfirm={(hhmm) => {
            onChange(hhmm);
            setOpen(false);
          }}
        />
      ) : (
        <Modal
          visible={open}
          transparent
          animationType="fade"
          onRequestClose={() => setOpen(false)}
        >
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
                  {label ?? 'Selecciona la hora'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar selector de hora"
                  onPress={() => setOpen(false)}
                  hitSlop={8}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>

              {/* Digital Readout */}
              <View
                style={[
                  styles.readoutBox,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.readoutTime, tabularNums, { color: colors.textPrimary }]}>
                  {draftValue}
                </Text>
                <Text style={[styles.readoutHint, { color: colors.accent }]}>
                  {formatTime12hHint(draftValue)}
                </Text>
              </View>

              {/* Quick Preset Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.presetsRow}
              >
                {QUICK_PRESETS.map((preset) => {
                  const active = draftValue === preset;
                  return (
                    <Pressable
                      key={preset}
                      accessibilityRole="button"
                      onPress={() => {
                        const p = parseHhmm(preset);
                        setDraftHour(p.hour);
                        setDraftMinute(p.minute);
                      }}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active ? colors.accentMuted : colors.innerCard,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          tabularNums,
                          { color: active ? colors.accent : colors.textSecondary },
                        ]}
                      >
                        {preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Hours Grid (6x4) */}
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                  Hora (24h)
                </Text>
                <View style={styles.hoursGrid}>
                  {HOURS.map((hour) => {
                    const selected = draftHour === hour;
                    return (
                      <Pressable
                        key={hour}
                        accessibilityRole="button"
                        accessibilityLabel={`Hora ${pad2(hour)}`}
                        onPress={() => setDraftHour(hour)}
                        style={[
                          styles.hourCell,
                          {
                            backgroundColor: selected ? colors.accent : colors.innerCard,
                            borderColor: selected ? colors.accent : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.hourCellText,
                            tabularNums,
                            { color: selected ? colors.accentText : colors.textPrimary },
                          ]}
                        >
                          {pad2(hour)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Minutes Row + Fine -5/+5 */}
              <View style={styles.sectionBlock}>
                <View style={styles.minutesHeaderRow}>
                  <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                    Minutos
                  </Text>
                  <View style={styles.stepperRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Restar 5 minutos"
                      onPress={() => adjustMinute(-5)}
                      style={[
                        styles.stepBtn,
                        { backgroundColor: colors.innerCard, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.stepBtnText, { color: colors.textPrimary }]}>-5m</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Sumar 5 minutos"
                      onPress={() => adjustMinute(5)}
                      style={[
                        styles.stepBtn,
                        { backgroundColor: colors.innerCard, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.stepBtnText, { color: colors.textPrimary }]}>+5m</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.minutesRow}>
                  {QUICK_MINUTES.map((min) => {
                    const selected = draftMinute === min;
                    return (
                      <Pressable
                        key={min}
                        accessibilityRole="button"
                        accessibilityLabel={`Minuto ${pad2(min)}`}
                        onPress={() => setDraftMinute(min)}
                        style={[
                          styles.minuteCell,
                          {
                            backgroundColor: selected ? colors.stageEmerald : colors.innerCard,
                            borderColor: selected ? colors.stageEmerald : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.minuteCellText,
                            tabularNums,
                            { color: selected ? colors.onStageEmerald : colors.textPrimary },
                          ]}
                        >
                          :{pad2(min)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.footerRow}>
                <Button
                  title="Cancelar"
                  variant="secondary"
                  onPress={() => setOpen(false)}
                  style={styles.flex}
                />
                <Button
                  title={`Usar ${draftValue}`}
                  onPress={() => {
                    onChange(draftValue);
                    setOpen(false);
                  }}
                  style={styles.flex}
                />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  valueWrap: {
    flex: 1,
    gap: 1,
    minWidth: 0,
  },
  valueText: {
    ...typography.bodySemiBold,
  },
  hintText: {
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
  readoutBox: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  readoutTime: {
    fontFamily: fonts.headingBold,
    fontSize: 30,
    lineHeight: 34,
  },
  readoutHint: {
    ...typography.bodyMedium,
  },
  presetsRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
  },
  presetChipText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  sectionBlock: {
    gap: spacing.xs + 2,
  },
  sectionLabel: {
    ...typography.micro,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  hoursGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  hourCell: {
    width: '15%',
    flexGrow: 1,
    minHeight: 38,
    borderWidth: 1,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourCellText: {
    ...typography.captionStrong,
  },
  minutesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  stepBtn: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  stepBtnText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  minutesRow: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
  },
  minuteCell: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  minuteCellText: {
    ...typography.bodySemiBold,
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 2,
  },
});
