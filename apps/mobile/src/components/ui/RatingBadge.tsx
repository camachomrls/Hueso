import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, tabularNums, typography } from '../../theme/tokens';

interface RatingBadgeProps {
  averageRating: number | null | undefined;
  reviewsCount: number | null | undefined;
  compact?: boolean;
  showNewLabel?: boolean;
  style?: ViewStyle;
}

export function RatingBadge({
  averageRating,
  reviewsCount,
  compact = false,
  showNewLabel = false,
  style,
}: RatingBadgeProps) {
  const { colors } = useTheme();
  const count = reviewsCount ?? 0;

  if (count <= 0 || averageRating === null || averageRating === undefined) {
    if (!showNewLabel) {
      return null;
    }
    return (
      <View
        style={[styles.pill, { backgroundColor: colors.chipBg, borderColor: colors.border }, style]}
      >
        <Text style={[styles.text, { color: colors.textSecondary }]}>Nuevo</Text>
      </View>
    );
  }

  const formatted = averageRating.toFixed(1);
  const label = compact
    ? `${formatted} (${count})`
    : `${formatted} · ${count} ${count === 1 ? 'reseña' : 'reseñas'}`;

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: colors.accentMuted,
          borderColor: colors.instrumentBorder,
        },
        style,
      ]}
    >
      <Ionicons name="star" size={compact ? 11 : 12} color={colors.accent} />
      <Text style={[styles.text, tabularNums, { color: colors.textPrimary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    ...typography.micro,
    letterSpacing: 0,
  },
});
