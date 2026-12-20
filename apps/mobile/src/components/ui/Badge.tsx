import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, typography } from '../../theme/tokens';

export type BadgeTone = 'neutral' | 'urgent' | 'success' | 'danger' | 'accent' | 'instrument';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  showDot?: boolean;
  style?: ViewStyle;
}

export function Badge({ label, tone = 'neutral', showDot = false, style }: BadgeProps) {
  const { colors } = useTheme();

  const toneColors =
    tone === 'urgent'
      ? {
          bg: colors.urgentPillBg,
          border: colors.urgentPillBg,
          text: colors.urgentPillText,
          dot: colors.urgentPillText,
        }
      : tone === 'success'
        ? {
            bg: colors.emeraldPillBg,
            border: colors.emeraldPillBorder,
            text: colors.emeraldPillText,
            dot: colors.emeraldPillText,
          }
        : tone === 'danger'
          ? {
              bg: colors.dangerBg,
              border: colors.dangerBorder,
              text: colors.dangerText,
              dot: colors.dangerText,
            }
          : tone === 'accent'
            ? {
                bg: colors.accentMuted,
                border: colors.accent,
                text: colors.accent,
                dot: colors.accent,
              }
            : tone === 'instrument'
              ? {
                  bg: colors.instrumentBg,
                  border: colors.instrumentBorder,
                  text: colors.instrumentText,
                  dot: colors.instrumentText,
                }
              : {
                  bg: colors.chipBg,
                  border: colors.border,
                  text: colors.textSecondary,
                  dot: colors.textSecondary,
                };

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
      {showDot ? <View style={[styles.dot, { backgroundColor: toneColors.dot }]} /> : null}
      <Text style={[styles.text, { color: toneColors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    ...typography.micro,
  },
});
