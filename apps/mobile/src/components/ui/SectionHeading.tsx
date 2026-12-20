import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { spacing, typography } from '../../theme/tokens';

interface SectionHeadingProps {
  title: string;
  accentColor?: 'brass' | 'emerald';
  right?: React.ReactNode;
  style?: ViewStyle;
}

export function SectionHeading({
  title,
  accentColor = 'brass',
  right,
  style,
}: SectionHeadingProps) {
  const { colors } = useTheme();
  const barColor = accentColor === 'emerald' ? colors.stageEmerald : colors.accent;

  return (
    <View style={[styles.row, style]}>
      <View style={[styles.titleWrap, { borderLeftColor: barColor }]}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleWrap: {
    borderLeftWidth: 3,
    paddingLeft: spacing.sm,
    flexShrink: 1,
  },
  title: {
    ...typography.h3,
  },
  right: {
    flexShrink: 0,
  },
});
