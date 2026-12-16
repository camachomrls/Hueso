import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, radii, spacing, typography } from '../../theme/tokens';

export type BadgeTone = 'neutral' | 'urgent' | 'success' | 'danger' | 'accent';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  style?: ViewStyle;
}

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  const toneStyle =
    tone === 'urgent'
      ? styles.urgent
      : tone === 'success'
        ? styles.success
        : tone === 'danger'
          ? styles.danger
          : tone === 'accent'
            ? styles.accent
            : styles.neutral;

  const textColor =
    tone === 'urgent'
      ? colors.urgentText
      : tone === 'success'
        ? colors.successText
        : tone === 'danger'
          ? colors.dangerText
          : tone === 'accent'
            ? colors.accentHover
            : colors.textSecondary;

  return (
    <View style={[styles.base, toneStyle, style]}>
      <Text style={[styles.text, { color: textColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  neutral: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.border,
  },
  urgent: {
    backgroundColor: colors.urgentBg,
    borderColor: colors.urgentBorder,
  },
  success: {
    backgroundColor: colors.successBg,
    borderColor: colors.successBorder,
  },
  danger: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  accent: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accent,
  },
  text: {
    ...typography.micro,
    letterSpacing: 0.3,
  },
});
