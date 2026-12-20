import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, typography } from '../../theme/tokens';

export interface SegmentedOption<T extends string> {
  key: T;
  label: string;
  activeTone?: 'accent' | 'emerald';
}

interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  surface?: 'card' | 'inner';
  compact?: boolean;
  style?: ViewStyle;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  surface = 'card',
  compact = false,
  style,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: surface === 'inner' ? colors.innerCard : colors.card,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {options.map((opt) => {
        const isActive = value === opt.key;
        const tone = opt.activeTone ?? 'accent';
        const activeBg = tone === 'emerald' ? colors.stageEmerald : colors.accent;
        const activeText = tone === 'emerald' ? colors.onStageEmerald : colors.accentText;

        return (
          <Pressable
            key={opt.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onChange(opt.key)}
            style={({ pressed }) => [
              styles.option,
              compact && styles.optionCompact,
              isActive && { backgroundColor: activeBg },
              pressed && !isActive && { opacity: 0.78 },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                compact && styles.labelCompact,
                { color: isActive ? activeText : colors.textSecondary },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: radii.full,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  option: {
    flex: 1,
    paddingVertical: spacing.sm + 1,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionCompact: {
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm,
  },
  label: {
    ...typography.captionStrong,
  },
  labelCompact: {
    fontSize: 12,
    lineHeight: 16,
  },
});
