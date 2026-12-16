import React from 'react';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, typography } from '../../theme/tokens';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}

export function Chip({ label, selected = false, onPress, style }: ChipProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.base,
        selected
          ? {
              backgroundColor: colors.accentMuted,
              borderColor: colors.accent,
            }
          : {
              backgroundColor: colors.chipBg,
              borderColor: colors.border,
            },
        pressed && onPress ? styles.pressed : null,
        style,
      ]}
    >
      <Text style={[styles.text, { color: selected ? colors.accent : colors.textSecondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
    borderRadius: radii.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: 0.8,
  },
  text: {
    ...typography.captionStrong,
  },
});
