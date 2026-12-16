import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing } from '../../theme/tokens';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  accentLeft?: boolean;
  style?: ViewStyle;
}

export function Card({ children, onPress, accentLeft = false, style }: CardProps) {
  const { colors } = useTheme();

  const cardStyles = [
    styles.base,
    {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    accentLeft && {
      borderLeftWidth: 3,
      borderLeftColor: colors.urgent,
    },
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          cardStyles,
          pressed && { backgroundColor: colors.surfaceElevated },
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyles}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
