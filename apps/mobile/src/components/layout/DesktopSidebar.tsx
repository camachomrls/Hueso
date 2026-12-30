import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, useSegments, type Href } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../lib/auth-context';
import { formatMunicipalityShort } from '../../lib/format';
import { useMyProfileQuery } from '../../lib/query-hooks';
import { buildAuthUrlWithRedirect } from '../../lib/redirect';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, typography } from '../../theme/tokens';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { BrandWordmark } from './BrandWordmark';

export type SidebarTabKey = 'index' | 'activity' | 'publish' | 'profile';

interface DesktopSidebarProps {
  activeTabOverride?: SidebarTabKey;
}

const NAV_ITEMS: Array<{
  key: Exclude<SidebarTabKey, 'publish'>;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: '/(tabs)' | '/(tabs)/activity' | '/(tabs)/profile';
}> = [
  { key: 'index', label: 'Huesos', icon: 'musical-notes-outline', href: '/(tabs)' },
  { key: 'activity', label: 'Actividad', icon: 'clipboard-outline', href: '/(tabs)/activity' },
  { key: 'profile', label: 'Perfil', icon: 'person-outline', href: '/(tabs)/profile' },
];

export function DesktopSidebar({ activeTabOverride }: DesktopSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments();
  const { user } = useAuth();
  const { data: myProfile } = useMyProfileQuery();
  const { colors, isDark, toggleQuickTheme } = useTheme();

  if (!user) {
    const loginHref = buildAuthUrlWithRedirect('/(auth)/login', pathname) as Href;
    const registerHref = buildAuthUrlWithRedirect('/(auth)/register', pathname) as Href;

    return (
      <View
        style={[
          styles.sidebar,
          {
            backgroundColor: colors.sidebarBg,
            borderRightColor: colors.border,
          },
        ]}
      >
        <View style={styles.topSection}>
          <BrandWordmark size="md" subtitle="Red de músicos" />
          <Text style={[styles.guestDescription, { color: colors.textSecondary }]}>
            Encuentra músicos en vivo y coordina suplencias en México.
          </Text>
          <View style={styles.guestButtons}>
            <Button
              title="Iniciar sesión"
              icon="log-in-outline"
              variant="primary"
              onPress={() => router.push(loginHref)}
            />
            <Button
              title="Crear cuenta"
              variant="secondary"
              onPress={() => router.push(registerHref)}
            />
          </View>
        </View>

        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          <Pressable
            onPress={toggleQuickTheme}
            accessibilityLabel="Cambiar tema"
            style={({ pressed }) => [
              styles.themeToggleBtn,
              {
                backgroundColor: colors.chipBg,
                borderColor: colors.border,
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Ionicons
              name={isDark ? 'sunny-outline' : 'moon-outline'}
              size={16}
              color={colors.textPrimary}
            />
            <Text style={[styles.themeToggleText, { color: colors.textPrimary }]}>
              {isDark ? 'Tema Terracota (claro)' : 'Tema Escenario (oscuro)'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const segList: string[] = segments;
  const currentSegment = segList[1];
  const activeTab: SidebarTabKey =
    activeTabOverride ??
    (currentSegment === 'activity'
      ? 'activity'
      : currentSegment === 'publish'
        ? 'publish'
        : currentSegment === 'profile'
          ? 'profile'
          : 'index');

  const displayName = myProfile?.displayName ?? user?.displayName ?? 'Músico Hueso';
  const locationLabel = myProfile?.location
    ? formatMunicipalityShort(myProfile.location.municipality.name, myProfile.location.state.code)
    : 'Chiapas, Méx.';

  return (
    <View
      style={[
        styles.sidebar,
        {
          backgroundColor: colors.sidebarBg,
          borderRightColor: colors.border,
        },
      ]}
    >
      <View style={styles.topSection}>
        <BrandWordmark size="md" subtitle="Red de músicos" />

        <Button
          title="Publicar un hueso"
          icon="add"
          variant="primary"
          onPress={() => router.navigate('/(tabs)/publish')}
        />

        <View style={styles.navList}>
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => router.navigate(item.href)}
                style={({ pressed }) => [
                  styles.navItem,
                  isActive && {
                    backgroundColor: colors.accentMuted,
                    borderColor: colors.borderStrong,
                  },
                  pressed && !isActive && { backgroundColor: colors.surfaceElevated },
                ]}
              >
                <View
                  style={[
                    styles.activeIndicator,
                    { backgroundColor: isActive ? colors.accent : 'transparent' },
                  ]}
                />
                <Ionicons
                  name={item.icon}
                  size={19}
                  color={isActive ? colors.accent : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.navLabel,
                    { color: isActive ? colors.textPrimary : colors.textSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <Pressable style={styles.userRow} onPress={() => router.navigate('/(tabs)/profile')}>
          <Avatar
            avatarUrl={myProfile?.avatarUrl ?? user?.avatarUrl}
            displayName={displayName}
            size="sm"
          />
          <View style={styles.userMeta}>
            <Text style={[styles.userName, { color: colors.textPrimary }]} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[styles.userLocation, { color: colors.textSecondary }]} numberOfLines={1}>
              {locationLabel}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={toggleQuickTheme}
          accessibilityLabel="Cambiar tema"
          style={({ pressed }) => [
            styles.themeToggleBtn,
            {
              backgroundColor: colors.chipBg,
              borderColor: colors.border,
            },
            pressed && { opacity: 0.8 },
          ]}
        >
          <Ionicons
            name={isDark ? 'sunny-outline' : 'moon-outline'}
            size={16}
            color={colors.textPrimary}
          />
          <Text style={[styles.themeToggleText, { color: colors.textPrimary }]}>
            {isDark ? 'Tema Terracota (claro)' : 'Tema Escenario (oscuro)'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 248,
    borderRightWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  topSection: {
    gap: spacing.lg,
  },
  guestDescription: {
    ...typography.caption,
  },
  guestButtons: {
    gap: spacing.sm,
  },
  navList: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingRight: spacing.md,
    paddingLeft: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'transparent',
    position: 'relative',
  },
  activeIndicator: {
    width: 3,
    height: 18,
    borderRadius: 2,
  },
  navLabel: {
    ...typography.bodySemiBold,
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...typography.captionStrong,
  },
  userMeta: {
    flex: 1,
    gap: 2,
  },
  userName: {
    ...typography.captionStrong,
  },
  userLocation: {
    ...typography.micro,
    letterSpacing: 0,
  },
  themeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  themeToggleText: {
    ...typography.captionStrong,
    fontSize: 12,
  },
});
