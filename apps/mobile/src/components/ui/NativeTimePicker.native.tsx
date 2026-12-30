import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, typography } from '../../theme/tokens';
import { Button } from './Button';

export interface NativeTimePickerProps {
  visible: boolean;
  value: string;
  onCancel: () => void;
  onConfirm: (hhmm: string) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function hhmmToDate(value: string): Date {
  const [hRaw, mRaw] = value.split(':').map((n) => Number.parseInt(n, 10));
  const d = new Date();
  d.setHours(Number.isFinite(hRaw) ? hRaw! : 20, Number.isFinite(mRaw) ? mRaw! : 0, 0, 0);
  return d;
}

function dateToHhmm(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function NativeTimePicker({ visible, value, onCancel, onConfirm }: NativeTimePickerProps) {
  const { colors, isDark } = useTheme();
  const [draftDate, setDraftDate] = useState<Date>(() => hhmmToDate(value));

  useEffect(() => {
    if (visible) {
      setDraftDate(hhmmToDate(value));
    }
  }, [visible, value]);

  if (!visible) {
    return null;
  }

  if (Platform.OS === 'android') {
    const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
      if (event.type === 'set' && selected) {
        onConfirm(dateToHhmm(selected));
      } else {
        onCancel();
      }
    };

    return (
      <DateTimePicker
        value={draftDate}
        mode="time"
        is24Hour
        display="clock"
        onChange={handleAndroidChange}
      />
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}
        >
          <Text style={[styles.title, { color: colors.textPrimary }]}>Selecciona la hora</Text>
          <DateTimePicker
            value={draftDate}
            mode="time"
            is24Hour
            display="spinner"
            themeVariant={isDark ? 'dark' : 'light'}
            onChange={(_event, selected) => {
              if (selected) {
                setDraftDate(selected);
              }
            }}
          />
          <View style={styles.footerRow}>
            <Button title="Cancelar" variant="secondary" onPress={onCancel} style={styles.flex} />
            <Button
              title="Confirmar"
              onPress={() => onConfirm(dateToHhmm(draftDate))}
              style={styles.flex}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 16, 15, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    ...typography.h3,
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
