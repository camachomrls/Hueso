import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { breakpoints } from '../../theme/tokens';
import { DesktopSidebar, type SidebarTabKey } from './DesktopSidebar';

interface ResponsiveShellProps {
  children: React.ReactNode;
  activeTab?: SidebarTabKey;
}

export function ResponsiveShell({ children, activeTab }: ResponsiveShellProps) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const isDesktop = width >= breakpoints.desktop;

  if (!isDesktop) {
    return <View style={[styles.flex, { backgroundColor: colors.bg }]}>{children}</View>;
  }

  return (
    <View style={[styles.desktopRoot, { backgroundColor: colors.bg }]}>
      <DesktopSidebar activeTabOverride={activeTab} />
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  desktopRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  flex: {
    flex: 1,
  },
});
