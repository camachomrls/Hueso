import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  accentLeft?: boolean;
  style?: ViewStyle;
}

export function Card({ children, onPress, accentLeft = false, style }: CardProps) {
  const cardStyles = [styles.base, accentLeft && styles.accentLeft, style];

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [cardStyles, pressed && styles.pressed]}>
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyles}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  accentLeft: {
    borderLeftWidth: 3,
    borderLeftColor: colors.urgentBorder,
  },
  pressed: {
    backgroundColor: colors.surfaceElevated,
  },
});
