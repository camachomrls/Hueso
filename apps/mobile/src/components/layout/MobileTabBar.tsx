import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/theme-context';
import { fonts } from '../../theme/tokens';

type MobileTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: { label: 'Huesos', icon: 'musical-notes-outline', activeIcon: 'musical-notes' },
  activity: { label: 'Actividad', icon: 'clipboard-outline', activeIcon: 'clipboard' },
  publish: { label: 'Publicar', icon: 'add-circle-outline', activeIcon: 'add-circle' },
  profile: { label: 'Perfil', icon: 'person-outline', activeIcon: 'person' },
};

export function MobileTabBar({ state, emitter, navigateToTab }: MobileTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const cfg = TAB_CONFIG[route.name] ?? {
          label: route.name,
          icon: 'ellipse-outline' as const,
          activeIcon: 'ellipse' as const,
        };
        const color = isFocused ? colors.accent : colors.textMuted;

        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            onPress={onPress}
            style={styles.tab}
          >
            <View
              style={[
                styles.topBar,
                { backgroundColor: isFocused ? colors.accent : 'transparent' },
              ]}
            />
            <Ionicons name={isFocused ? cfg.activeIcon : cfg.icon} size={21} color={color} />
            <Text style={[styles.label, { color }]}>{cfg.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 2,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    gap: 3,
    position: 'relative',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    width: 36,
    height: 2,
    borderRadius: 2,
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    lineHeight: 14,
  },
});
