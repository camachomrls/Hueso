import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/theme-context';
import { contentWidths } from '../../theme/tokens';

interface ScreenContainerProps {
  children: React.ReactNode;
  style?: ViewStyle;
  edges?: Array<'top' | 'bottom' | 'left' | 'right'>;
  maxWidth?: number;
  fullWidth?: boolean;
}

export function ScreenContainer({
  children,
  style,
  edges = ['top', 'left', 'right'],
  maxWidth = contentWidths.detail,
  fullWidth = false,
}: ScreenContainerProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={edges}>
      <View style={[styles.inner, !fullWidth && { maxWidth }, style]}>{children}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    alignItems: 'center',
  },
  inner: {
    flex: 1,
    width: '100%',
  },
});
