import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, type Href } from 'expo-router';
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buildAuthUrlWithRedirect } from '../../lib/redirect';
import { useTheme } from '../../theme/theme-context';
import { breakpoints, contentWidths, fonts, radii, spacing, typography } from '../../theme/tokens';
import { Badge } from '../ui/Badge';
import { SegmentedControl } from '../ui/SegmentedControl';
import { AuthHeroCarousel } from './AuthHeroCarousel';

type AuthMode = 'login' | 'register' | 'recovery';

interface AuthStageShellProps {
  mode: AuthMode;
  heading: string;
  subtitle: string;
  redirect?: string | null;
  children: React.ReactNode;
}

function HuesoEmblem({ size = 56 }: { size?: number }) {
  const { colors } = useTheme();
  const iconSize = Math.round(size * 0.48);

  return (
    <View
      style={[
        styles.emblem,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.28),
          backgroundColor: '#1C1A18',
          borderColor: colors.accent,
        },
      ]}
    >
      <Ionicons name="musical-notes" size={iconSize} color="#E5A03C" />
    </View>
  );
}

export function AuthStageShell({
  mode,
  heading,
  subtitle,
  redirect,
  children,
}: AuthStageShellProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors, isDark, toggleQuickTheme } = useTheme();
  const isSplitDesktop = width >= breakpoints.authSplit;

  const handleModeChange = (next: 'login' | 'register') => {
    if (next === mode) {
      return;
    }
    const target = next === 'login' ? '/(auth)/login' : '/(auth)/register';
    router.replace(buildAuthUrlWithRedirect(target, redirect) as Href);
  };

  if (isSplitDesktop) {
    return (
      <View style={[styles.splitRoot, { backgroundColor: colors.bg }]}>
        {/* Left 52% Stage Showcase */}
        <View style={[styles.heroPanel, { borderRightColor: colors.border }]}>
          <AuthHeroCarousel showIndicators indicatorPosition="bottom-right" />
          <LinearGradient
            colors={['rgba(17, 16, 15, 0.56)', 'rgba(17, 16, 15, 0.28)', 'rgba(17, 16, 15, 0.88)']}
            locations={[0, 0.42, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <View style={styles.heroContent}>
            <View style={styles.heroBrandRow}>
              <HuesoEmblem size={44} />
              <Text style={styles.heroWordmark}>
                Hueso<Text style={styles.heroWordmarkDot}>.</Text>
              </Text>
            </View>

            <View style={styles.heroBottomStack}>
              <View style={styles.heroCopy}>
                <Text style={styles.heroTitle}>Tu próximo hueso empieza aquí.</Text>
                <Text style={styles.heroSubtitle}>
                  Suplencias urgentes, toquines y directorio de músicos en vivo en todo México.
                </Text>
              </View>

              {/* Floating backstage-ticket preview (stylized brand showcase) */}
              <View style={styles.ticketCard}>
                <View style={styles.ticketTopRow}>
                  <Badge label="URGENTE · HOY" tone="urgent" />
                  <Text style={styles.ticketPrice}>$1,800 MXN</Text>
                </View>
                <Text style={styles.ticketTitle}>Se busca trompetista para boda</Text>
                <View style={styles.ticketMetaBox}>
                  <View style={styles.ticketMetaRow}>
                    <Ionicons name="location-outline" size={14} color="#E5A03C" />
                    <Text style={styles.ticketMetaText}>Ocozocoautla de Espinosa, Chis.</Text>
                  </View>
                  <View style={styles.ticketMetaRow}>
                    <Ionicons name="time-outline" size={14} color="#E5A03C" />
                    <Text style={styles.ticketMetaText}>19:00 – 00:00</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Right 48% Auth Panel */}
        <View style={[styles.formPanel, { backgroundColor: colors.bg }]}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.desktopFormScroll}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.desktopFormInner}>
                {mode !== 'recovery' ? (
                  <SegmentedControl
                    options={[
                      { key: 'login', label: 'Iniciar sesión' },
                      { key: 'register', label: 'Crear cuenta' },
                    ]}
                    value={mode}
                    onChange={handleModeChange}
                  />
                ) : null}

                <View style={styles.headingBlock}>
                  <Text style={[styles.heading, { color: colors.textPrimary }]}>{heading}</Text>
                  <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
                </View>

                {children}

                <View style={[styles.desktopFooter, { borderTopColor: colors.border }]}>
                  <View style={styles.networkTag}>
                    <View style={[styles.emeraldDot, { backgroundColor: colors.stageEmerald }]} />
                    <Text style={[styles.footerLabel, { color: colors.textSecondary }]}>
                      {isDark ? 'Dark Stage' : 'Terracota Light'} · Red P2P
                    </Text>
                  </View>
                  <Pressable
                    onPress={toggleQuickTheme}
                    accessibilityLabel="Cambiar entre Dark Stage y Terracota"
                    style={[
                      styles.themeChipBtn,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons
                      name={isDark ? 'sunny-outline' : 'moon-outline'}
                      size={14}
                      color={colors.accent}
                    />
                    <Text style={[styles.themeChipText, { color: colors.textSecondary }]}>
                      Cambiar
                    </Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </View>
    );
  }

  const mobileHeroHeight = 236 + (Platform.OS === 'web' ? 0 : insets.top);
  const mobileIndicatorTop = Platform.OS === 'web' ? spacing.md : Math.max(insets.top, spacing.md);

  return (
    <View style={[styles.mobileRoot, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.mobileScroll} keyboardShouldPersistTaps="handled">
          {/* Top atmospheric hero carousel fading seamlessly into bg */}
          <View
            style={[
              styles.mobileHeroWrap,
              { height: mobileHeroHeight, backgroundColor: colors.bg },
            ]}
          >
            <AuthHeroCarousel
              showIndicators
              indicatorPosition="top-right"
              topOffset={mobileIndicatorTop}
            />
            <LinearGradient
              colors={[`${colors.bg}00`, `${colors.bg}30`, `${colors.bg}AD`, colors.bg, colors.bg]}
              locations={[0, 0.35, 0.68, 0.9, 1]}
              style={styles.mobileHeroGradient}
              pointerEvents="none"
            />
          </View>

          <View style={styles.mobileContent}>
            <View style={styles.mobileBrandCenter}>
              <HuesoEmblem size={56} />
              <Text style={[styles.mobileWordmark, { color: colors.textPrimary }]}>
                Hueso<Text style={{ color: colors.accent }}>.</Text>
              </Text>
              <Text style={[styles.mobileTagline, { color: colors.textSecondary }]}>
                {mode === 'recovery'
                  ? subtitle
                  : 'La escena no para. Encuentra o cubre tu próximo hueso.'}
              </Text>
            </View>

            {mode !== 'recovery' ? (
              <SegmentedControl
                options={[
                  { key: 'login', label: 'Iniciar sesión' },
                  { key: 'register', label: 'Crear cuenta' },
                ]}
                value={mode}
                onChange={handleModeChange}
              />
            ) : (
              <View style={styles.mobileRecoveryHeader}>
                <Text style={[styles.heading, { color: colors.textPrimary }]}>{heading}</Text>
              </View>
            )}

            {children}

            <View style={styles.mobileFooter}>
              <View style={styles.networkTag}>
                <View style={[styles.emeraldDot, { backgroundColor: colors.stageEmerald }]} />
                <Text style={[styles.footerLabel, { color: colors.textMuted }]}>
                  Red P2P para músicos en vivo · México
                </Text>
              </View>
              <Pressable
                onPress={toggleQuickTheme}
                accessibilityLabel="Cambiar tema"
                style={[
                  styles.themeChipBtn,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons
                  name={isDark ? 'sunny-outline' : 'moon-outline'}
                  size={14}
                  color={colors.accent}
                />
                <Text style={[styles.themeChipText, { color: colors.textSecondary }]}>
                  {isDark ? 'Terracota' : 'Oscuro'}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  splitRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  heroPanel: {
    width: '52%',
    position: 'relative',
    overflow: 'hidden',
    borderRightWidth: 1,
    backgroundColor: '#11100F',
  },
  heroContent: {
    flex: 1,
    padding: spacing.xxl,
    justifyContent: 'space-between',
    zIndex: 2,
  },
  heroBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroWordmark: {
    fontFamily: fonts.headingBold,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: '#F5F2EB',
  },
  heroWordmarkDot: {
    color: '#E5A03C',
  },
  heroBottomStack: {
    gap: spacing.xl,
    maxWidth: 460,
  },
  heroCopy: {
    gap: spacing.sm,
  },
  heroTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.75,
    color: '#F5F2EB',
  },
  heroSubtitle: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    color: '#D6D2C9',
  },
  ticketCard: {
    backgroundColor: '#1C1A18',
    borderWidth: 1,
    borderColor: '#2E2A26',
    borderLeftWidth: 3,
    borderLeftColor: '#F04438',
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.md,
  },
  ticketTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ticketPrice: {
    ...typography.price,
    color: '#E5A03C',
  },
  ticketTitle: {
    ...typography.h3,
    color: '#F5F2EB',
  },
  ticketMetaBox: {
    backgroundColor: '#161412',
    borderWidth: 1,
    borderColor: '#2E2A26',
    borderRadius: radii.sm,
    padding: spacing.sm + 2,
    gap: 6,
  },
  ticketMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ticketMetaText: {
    ...typography.caption,
    color: '#B8B2A6',
  },
  formPanel: {
    width: '48%',
    flex: 1,
  },
  desktopFormScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  desktopFormInner: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: spacing.lg,
  },
  headingBlock: {
    gap: spacing.xs,
  },
  heading: {
    ...typography.h1,
  },
  subtitle: {
    ...typography.body,
  },
  desktopFooter: {
    marginTop: spacing.sm,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  networkTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  emeraldDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  footerLabel: {
    ...typography.micro,
    letterSpacing: 0,
  },
  themeChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  themeChipText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  emblem: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileRoot: {
    flex: 1,
  },
  mobileScroll: {
    flexGrow: 1,
    paddingBottom: spacing.xl,
  },
  mobileHeroWrap: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 0,
  },
  mobileHeroGradient: {
    position: 'absolute',
    left: -1,
    right: -1,
    bottom: -2,
    height: 152,
  },
  mobileContent: {
    width: '100%',
    maxWidth: contentWidths.auth,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: -36,
    gap: spacing.lg,
  },
  mobileBrandCenter: {
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  mobileWordmark: {
    fontFamily: fonts.headingBold,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.6,
    marginTop: spacing.xs,
  },
  mobileTagline: {
    ...typography.body,
    textAlign: 'center',
    maxWidth: 300,
  },
  mobileRecoveryHeader: {
    alignItems: 'center',
  },
  mobileFooter: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
});
