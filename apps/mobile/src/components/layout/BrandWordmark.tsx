import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { fonts, typography } from '../../theme/tokens';

interface BrandWordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  onEspressoHeader?: boolean;
}

export function BrandWordmark({
  size = 'md',
  subtitle,
  onEspressoHeader = false,
}: BrandWordmarkProps) {
  const { colors } = useTheme();
  const fontSize = size === 'lg' ? 30 : size === 'sm' ? 20 : 24;
  const lineHeight = size === 'lg' ? 36 : size === 'sm' ? 24 : 28;
  const textColor = onEspressoHeader ? '#FFFDF9' : colors.textPrimary;
  const dotColor = onEspressoHeader ? '#E5A03C' : colors.accent;
  const subtitleColor = onEspressoHeader ? '#D6C8B8' : colors.textSecondary;

  return (
    <View style={styles.container}>
      <Text style={[styles.wordmark, { fontSize, lineHeight, color: textColor }]}>
        Hueso<Text style={{ color: dotColor }}>.</Text>
      </Text>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: subtitleColor }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 2,
  },
  wordmark: {
    fontFamily: fonts.headingBold,
    letterSpacing: -0.6,
  },
  subtitle: {
    ...typography.caption,
  },
});
