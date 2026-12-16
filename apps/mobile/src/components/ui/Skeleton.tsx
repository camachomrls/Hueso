import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing } from '../../theme/tokens';

export function Skeleton({
  width = '100%',
  height = 18,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.block,
        { backgroundColor: colors.surfaceElevated, width, height, opacity },
        style,
      ]}
    />
  );
}

export function GigCardSkeleton() {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
      ]}
    >
      <Skeleton width="45%" height={14} />
      <Skeleton width="85%" height={20} />
      <Skeleton width="65%" height={14} />
      <View style={styles.row}>
        <Skeleton width={88} height={26} style={styles.pill} />
        <Skeleton width={96} height={26} style={styles.pill} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    borderRadius: radii.sm,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  pill: {
    borderRadius: radii.full,
  },
});
