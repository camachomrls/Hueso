import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { DesktopSidebar } from '../../src/components/layout/DesktopSidebar';
import { MobileTabBar } from '../../src/components/layout/MobileTabBar';
import { useTheme } from '../../src/theme/theme-context';
import { breakpoints } from '../../src/theme/tokens';

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const isDesktop = width >= breakpoints.desktop;

  return (
    <View style={[styles.shell, { backgroundColor: colors.bg }]}>
      {isDesktop ? <DesktopSidebar /> : null}
      <View style={styles.content}>
        <Tabs
          tabBar={isDesktop ? () => null : (props) => <MobileTabBar {...props} />}
          screenOptions={{
            headerShown: false,
            sceneStyle: { backgroundColor: colors.bg },
          }}
        >
          <Tabs.Screen name="index" options={{ title: 'Huesos' }} />
          <Tabs.Screen name="activity" options={{ title: 'Actividad' }} />
          <Tabs.Screen name="publish" options={{ title: 'Publicar' }} />
          <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    flexDirection: 'row',
  },
  content: {
    flex: 1,
  },
});
