import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, typography } from '../../theme/tokens';

export type BadgeTone = 'neutral' | 'urgent' | 'success' | 'danger' | 'accent' | 'instrument';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  style?: ViewStyle;
}

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  const { colors } = useTheme();

  const toneColors =
    tone === 'urgent'
      ? { bg: colors.urgentBg, border: colors.urgentBorder, text: colors.urgentText }
      : tone === 'success'
        ? { bg: colors.successBg, border: colors.successBorder, text: colors.successText }
        : tone === 'danger'
          ? { bg: colors.dangerBg, border: colors.dangerBorder, text: colors.dangerText }
          : tone === 'accent'
            ? { bg: colors.accentMuted, border: colors.accent, text: colors.accent }
            : tone === 'instrument'
              ? {
                  bg: colors.instrumentBg,
                  border: colors.instrumentBorder,
                  text: colors.instrumentText,
                }
              : { bg: colors.chipBg, border: colors.border, text: colors.textSecondary };

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: toneColors.bg,
          borderColor: toneColors.border,
        },
        style,
      ]}
    >
      <Text style={[styles.text, { color: toneColors.text }]}>{label}</Text>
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
  text: {
    ...typography.micro,
  },
});
