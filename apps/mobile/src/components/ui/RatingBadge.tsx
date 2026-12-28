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
  variant?: 'inline' | 'stacked';
  style?: ViewStyle;
}

export function RatingBadge({
  averageRating,
  reviewsCount,
  compact = false,
  showNewLabel = false,
  variant = 'inline',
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
  const reviewsLabel = `${count} ${count === 1 ? 'reseña' : 'reseñas'}`;

  if (variant === 'stacked') {
    return (
      <View style={[styles.stackedWrap, style]}>
        <View
          style={[
            styles.pill,
            styles.stackedPill,
            {
              backgroundColor: colors.accentMuted,
              borderColor: colors.instrumentBorder,
            },
          ]}
        >
          <Ionicons name="star" size={13} color={colors.accent} />
          <Text style={[styles.stackedScore, tabularNums, { color: colors.accent }]}>
            {formatted}
          </Text>
        </View>
        <Text style={[styles.stackedCount, tabularNums, { color: colors.textSecondary }]}>
          {reviewsLabel}
        </Text>
      </View>
    );
  }

  const label = compact ? `${formatted} (${count})` : `${formatted} · ${reviewsLabel}`;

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
  stackedWrap: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  stackedPill: {
    alignSelf: 'flex-end',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    gap: 5,
  },
  stackedScore: {
    ...typography.captionStrong,
    lineHeight: 16,
  },
  stackedCount: {
    ...typography.micro,
    letterSpacing: 0,
  },
});
