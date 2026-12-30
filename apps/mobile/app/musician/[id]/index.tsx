import { Ionicons } from '@expo/vector-icons';
import {
  PORTFOLIO_PLATFORM_LABELS,
  PROFICIENCY_LEVEL_LABELS,
  REVIEW_TAG_LABELS,
} from '@hueso/shared';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import stageHero from '../../../assets/images/stage-hero.jpg';
import {
  AvailabilityCalendar,
  formatShortSpanishDate,
  getCurrentYearMonth,
} from '../../../src/components/AvailabilityCalendar';
import { ResponsiveShell } from '../../../src/components/layout/ResponsiveShell';
import { Avatar } from '../../../src/components/ui/Avatar';
import { Badge } from '../../../src/components/ui/Badge';
import { Button } from '../../../src/components/ui/Button';
import { Card } from '../../../src/components/ui/Card';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { RatingBadge } from '../../../src/components/ui/RatingBadge';
import { ScreenContainer } from '../../../src/components/ui/ScreenContainer';
import { SectionHeading } from '../../../src/components/ui/SectionHeading';
import { GigCardSkeleton } from '../../../src/components/ui/Skeleton';
import { useAuth } from '../../../src/lib/auth-context';
import { formatGigDate, formatMunicipalityShort, openExternalUrl } from '../../../src/lib/format';
import {
  useMusicianCalendarQuery,
  useMusicianReviewsQuery,
  usePublicMusicianProfileQuery,
} from '../../../src/lib/query-hooks';
import { buildAuthUrlWithRedirect } from '../../../src/lib/redirect';
import { getPlatformIcon } from '../../../src/lib/status-ui';
import { useTheme } from '../../../src/theme/theme-context';
import {
  breakpoints,
  contentWidths,
  radii,
  spacing,
  tabularNums,
  typography,
} from '../../../src/theme/tokens';

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

async function copyTextWeb(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}

export default function PublicMusicianProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isDesktop = width >= breakpoints.desktop;
  const { user } = useAuth();
  const { colors } = useTheme();

  const [calendarMonth, setCalendarMonth] = useState(getCurrentYearMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const profileQuery = usePublicMusicianProfileQuery(userId);
  const calendarQuery = useMusicianCalendarQuery(userId, calendarMonth);
  const reviewsQuery = useMusicianReviewsQuery(userId);
  const profile = profileQuery.data;
  const isOwnProfile = Boolean(user && userId && user.userId === userId);

  useEffect(() => {
    setBannerFailed(false);
  }, [profile?.bannerUrl]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const showCopiedFeedback = () => {
    setCopiedNotice(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopiedNotice(false);
    }, 2500);
  };

  const handleShare = async () => {
    if (!profile) {
      return;
    }
    const shareUrl =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/musician/${userId}`
        : `https://hueso-mx.netlify.app/musician/${userId}`;

    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${profile.displayName} · Hueso`,
            text: `Consulta el perfil y disponibilidad de ${profile.displayName} en Hueso.`,
            url: shareUrl,
          });
          return;
        } catch (err) {
          const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
          if (errName === 'AbortError') {
            return;
          }
          // Fall back to clipboard copy
        }
      }
      const copied = await copyTextWeb(shareUrl);
      if (copied) {
        showCopiedFeedback();
      }
      return;
    }

    try {
      await Share.share({
        title: `${profile.displayName} · Hueso`,
        message: `${profile.displayName} en Hueso · ${shareUrl}`,
        url: shareUrl,
      });
    } catch {
      // Ignore canceled share sheet
    }
  };

  if (profileQuery.isLoading) {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <View style={styles.loadingWrap}>
            <GigCardSkeleton />
            <GigCardSkeleton />
          </View>
        </ScreenContainer>
      </ResponsiveShell>
    );
  }

  if (!profile) {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <View style={[styles.notFoundTopBar, { borderBottomColor: colors.border }]}>
            <Pressable onPress={handleGoBack} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
              <Text style={[styles.backText, { color: colors.textPrimary }]}>Volver</Text>
            </Pressable>
          </View>
          <EmptyState
            icon="person-outline"
            title="No encontramos a este músico"
            description="El perfil puede no existir o ya no estar disponible."
            actionLabel="Volver"
            onAction={handleGoBack}
          />
        </ScreenContainer>
      </ResponsiveShell>
    );
  }

  const primaryInstrument =
    profile.instruments.find((item) => item.isPrimary) ?? profile.instruments[0] ?? null;
  const subtitleText = primaryInstrument
    ? `${primaryInstrument.instrument.name} · ${PROFICIENCY_LEVEL_LABELS[primaryInstrument.proficiencyLevel]}`
    : 'Músico en Hueso';

  const sortedInstruments = [...profile.instruments].sort((a, b) =>
    a.isPrimary === b.isPrimary ? 0 : a.isPrimary ? -1 : 1,
  );
  const bioText = profile.bio?.trim() ?? '';
  const hasAnySpecialtyContent =
    sortedInstruments.length > 0 || profile.genres.length > 0 || profile.portfolioLinks.length > 0;
  const showCustomBanner = Boolean(profile.bannerUrl && profile.bannerUrl.trim() && !bannerFailed);

  const displayedAverageRating = reviewsQuery.data?.averageRating ?? profile.averageRating;
  const displayedReviewsCount = reviewsQuery.data?.reviewsCount ?? profile.reviewsCount;
  const reviewsList = reviewsQuery.data?.reviews ?? [];

  const heroHeight = 224 + (isDesktop ? 0 : insets.top);
  const floatingTop = (isDesktop ? spacing.md : Math.max(insets.top, spacing.md)) + 4;
  const profilePath = `/musician/${userId}`;
  const showGuestLoginPill = !user && !router.canGoBack();
  const loginRedirectHref = buildAuthUrlWithRedirect('/(auth)/login', profilePath) as Href;
  const registerRedirectHref = buildAuthUrlWithRedirect('/(auth)/register', profilePath) as Href;

  const handleOpenRequest = () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const dateParam = selectedDate ? `?date=${selectedDate}` : '';
    router.push(`/musician/${userId}/request${dateParam}`);
  };

  return (
    <ResponsiveShell activeTab="index">
      <ScreenContainer maxWidth={contentWidths.detail} edges={['left', 'right']}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            !isOwnProfile && styles.scrollContentWithCta,
          ]}
        >
          {/* Photographic Stage Banner + Floating Controls */}
          <View
            style={[
              styles.heroBanner,
              { height: heroHeight },
              isDesktop && styles.heroBannerDesktop,
            ]}
          >
            <Image
              source={showCustomBanner ? { uri: profile.bannerUrl! } : stageHero}
              style={styles.heroImageFill}
              resizeMode="cover"
              onError={() => {
                if (showCustomBanner) {
                  setBannerFailed(true);
                }
              }}
            />

            {/* Subtle top vignette for icon legibility */}
            <View style={styles.topScrim} pointerEvents="none" />

            {/* Smooth bottom gradient scrim merging into screen bg */}
            {Platform.OS === 'web' ? (
              <View
                style={
                  {
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 108,
                    backgroundImage: `linear-gradient(to bottom, ${colors.bg}00 0%, ${colors.bg}33 44%, ${colors.bg}B8 78%, ${colors.bg} 100%)`,
                  } as object
                }
                pointerEvents="none"
              />
            ) : (
              <>
                <View
                  style={[
                    styles.fadeBand,
                    { bottom: 72, backgroundColor: colors.bg, opacity: 0.14 },
                  ]}
                  pointerEvents="none"
                />
                <View
                  style={[
                    styles.fadeBand,
                    { bottom: 48, backgroundColor: colors.bg, opacity: 0.34 },
                  ]}
                  pointerEvents="none"
                />
                <View
                  style={[
                    styles.fadeBand,
                    { bottom: 24, backgroundColor: colors.bg, opacity: 0.62 },
                  ]}
                  pointerEvents="none"
                />
                <View
                  style={[styles.fadeBand, { bottom: 0, backgroundColor: colors.bg, opacity: 0.9 }]}
                  pointerEvents="none"
                />
              </>
            )}

            {/* Floating translucent circular controls */}
            <View style={[styles.floatingControls, { top: floatingTop }]}>
              {showGuestLoginPill ? (
                <Pressable
                  onPress={() => router.push(loginRedirectHref)}
                  accessibilityRole="button"
                  accessibilityLabel="Entrar a Hueso"
                  style={({ pressed }) => [styles.guestPillBtn, pressed && styles.circleBtnPressed]}
                >
                  <Ionicons name="log-in-outline" size={16} color="#F5F2EB" />
                  <Text style={styles.guestPillText}>Entrar a Hueso</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleGoBack}
                  accessibilityRole="button"
                  accessibilityLabel="Volver"
                  style={({ pressed }) => [styles.circleBtn, pressed && styles.circleBtnPressed]}
                >
                  <Ionicons name="arrow-back" size={20} color="#F5F2EB" />
                </Pressable>
              )}

              <View style={styles.rightControlsWrap}>
                {copiedNotice ? (
                  <View style={styles.copiedPill}>
                    <Ionicons name="checkmark-circle" size={13} color="#4ADE80" />
                    <Text style={styles.copiedText}>Enlace copiado</Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => void handleShare()}
                  accessibilityRole="button"
                  accessibilityLabel="Compartir perfil"
                  style={({ pressed }) => [styles.circleBtn, pressed && styles.circleBtnPressed]}
                >
                  <Ionicons name="share-social-outline" size={19} color="#F5F2EB" />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Overlapping Rounded Sheet */}
          <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
            <View
              style={[styles.grabHandle, { backgroundColor: colors.borderStrong }]}
              pointerEvents="none"
            />

            {/* Circular Avatar Cutout + Right-aligned Stacked Rating */}
            <View style={styles.avatarRow}>
              <View style={[styles.avatarCutout, { backgroundColor: colors.bg }]}>
                <Avatar avatarUrl={profile.avatarUrl} displayName={profile.displayName} size="xl" />
              </View>

              <RatingBadge
                averageRating={displayedAverageRating}
                reviewsCount={displayedReviewsCount}
                variant="stacked"
                style={styles.headerRating}
              />
            </View>

            {/* Name + Primary Instrument Subtitle */}
            <View style={styles.identityBlock}>
              <View style={styles.nameRow}>
                <Text style={[styles.displayName, { color: colors.textPrimary }]}>
                  {profile.displayName}
                </Text>
                {profile.isVerified ? (
                  <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                ) : null}
              </View>
              <Text style={[styles.subtitleText, { color: colors.accent }]}>{subtitleText}</Text>
            </View>

            {/* Compact Metadata Pills */}
            <View style={styles.metaPillsRow}>
              <View
                style={[
                  styles.locationPill,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="location-outline" size={14} color={colors.accent} />
                <Text style={[styles.locationPillText, { color: colors.textPrimary }]}>
                  {profile.location
                    ? formatMunicipalityShort(
                        profile.location.municipality.name,
                        profile.location.state.code,
                      )
                    : 'Ubicación por definir'}
                </Text>
              </View>

              {profile.ownsInstrument ? (
                <Badge label="Instrumento propio" tone="neutral" style={styles.metaBadge} />
              ) : null}
              {profile.ownsTransportation ? (
                <Badge label="Transporte propio" tone="neutral" style={styles.metaBadge} />
              ) : null}
              {profile.yearsExperience > 0 ? (
                <Badge
                  label={`${profile.yearsExperience} ${profile.yearsExperience === 1 ? 'año exp.' : 'años exp.'}`}
                  tone="neutral"
                  style={styles.metaBadge}
                />
              ) : null}
              {profile.completedGigsCount > 0 ? (
                <Badge
                  label={`${profile.completedGigsCount} ${profile.completedGigsCount === 1 ? 'hueso cubierto' : 'huesos cubiertos'}`}
                  tone="success"
                  showDot
                  style={styles.metaBadge}
                />
              ) : null}
            </View>

            {/* Action-First Sections */}
            <View style={styles.sectionsStack}>
              {/* 1. Disponibilidad */}
              <View style={styles.sectionBlock}>
                <SectionHeading title="Disponibilidad" accentColor="emerald" />
                <Card style={styles.calendarCard}>
                  <AvailabilityCalendar
                    mode="public"
                    month={calendarMonth}
                    onChangeMonth={setCalendarMonth}
                    days={calendarQuery.data?.days ?? []}
                    isLoading={calendarQuery.isLoading}
                    selectedDate={selectedDate}
                    onSelectDate={setSelectedDate}
                  />
                </Card>
              </View>

              {/* 2. Sobre mí (hidden entirely when bio is empty/null) */}
              {bioText.length > 0 ? (
                <View style={styles.sectionBlock}>
                  <SectionHeading title="Sobre mí" />
                  <Card style={styles.sectionCard}>
                    <Text style={[styles.bioText, { color: colors.textSoft }]}>{bioText}</Text>
                  </Card>
                </View>
              ) : null}

              {/* 3. Instrumentos y especialidad */}
              <View style={styles.sectionBlock}>
                <SectionHeading title="Instrumentos y especialidad" />
                <Card style={styles.sectionCard}>
                  {!hasAnySpecialtyContent ? (
                    <Text style={[styles.caption, { color: colors.textMuted }]}>
                      Este músico aún no ha registrado instrumentos ni géneros.
                    </Text>
                  ) : (
                    <>
                      {sortedInstruments.length > 0 ? (
                        <View style={styles.tagsWrap}>
                          {sortedInstruments.map((item) => (
                            <Badge
                              key={item.instrument.id}
                              label={`${item.instrument.name}${item.isPrimary ? ' ★' : ''} · ${PROFICIENCY_LEVEL_LABELS[item.proficiencyLevel]}`}
                              tone="instrument"
                            />
                          ))}
                        </View>
                      ) : null}

                      {profile.genres.length > 0 ? (
                        <View style={styles.tagsWrap}>
                          {profile.genres.map((genre) => (
                            <Badge key={genre.id} label={genre.name} tone="neutral" />
                          ))}
                        </View>
                      ) : null}

                      {profile.portfolioLinks.length > 0 ? (
                        <View style={styles.linksStack}>
                          {profile.portfolioLinks.map((link) => (
                            <Pressable
                              key={link.id}
                              onPress={() => void openExternalUrl(link.url)}
                              style={({ pressed }) => [
                                styles.linkRow,
                                { backgroundColor: colors.innerCard, borderColor: colors.border },
                                pressed && { borderColor: colors.accent },
                              ]}
                            >
                              <Ionicons
                                name={getPlatformIcon(link.platform)}
                                size={19}
                                color={colors.accent}
                              />
                              <View style={styles.linkMeta}>
                                <Text
                                  style={[styles.linkLabel, { color: colors.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {link.label || PORTFOLIO_PLATFORM_LABELS[link.platform]}
                                </Text>
                                <Text
                                  style={[styles.linkHost, { color: colors.textMuted }]}
                                  numberOfLines={1}
                                >
                                  {PORTFOLIO_PLATFORM_LABELS[link.platform]} ·{' '}
                                  {extractHost(link.url)}
                                </Text>
                              </View>
                              <Ionicons
                                name="open-outline"
                                size={16}
                                color={colors.textSecondary}
                              />
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                    </>
                  )}
                </Card>
              </View>

              {/* 4. Reseñas verificadas */}
              <View style={styles.sectionBlock}>
                <SectionHeading
                  title="Reseñas verificadas"
                  right={
                    <RatingBadge
                      averageRating={displayedAverageRating}
                      reviewsCount={displayedReviewsCount}
                      compact
                    />
                  }
                />
                {reviewsList.length === 0 ? (
                  <Card style={styles.compactEmptyReviewCard}>
                    <Ionicons name="star-outline" size={18} color={colors.textMuted} />
                    <Text style={[styles.caption, styles.flex, { color: colors.textSecondary }]}>
                      Aún sin reseñas verificadas — aparecen al completar un hueso o solicitud
                      directa confirmada.
                    </Text>
                  </Card>
                ) : (
                  <View style={styles.linksStack}>
                    {reviewsList.map((rev) => (
                      <View
                        key={rev.id}
                        style={[
                          styles.reviewCard,
                          { backgroundColor: colors.card, borderColor: colors.border },
                        ]}
                      >
                        <View style={styles.reviewHeaderRow}>
                          <Pressable
                            onPress={() => router.push(`/musician/${rev.reviewer.userId}`)}
                            style={styles.reviewerIdentity}
                          >
                            <Avatar
                              avatarUrl={rev.reviewer.avatarUrl}
                              displayName={rev.reviewer.displayName}
                              size="sm"
                            />
                            <View style={styles.flex}>
                              <Text
                                style={[styles.linkLabel, { color: colors.textPrimary }]}
                                numberOfLines={1}
                              >
                                {rev.reviewer.displayName}
                              </Text>
                              <Text
                                style={[styles.linkHost, { color: colors.textMuted }]}
                                numberOfLines={1}
                              >
                                {rev.contextLabel}
                              </Text>
                            </View>
                          </Pressable>
                          <View style={styles.starsMiniRow}>
                            <Ionicons name="star" size={13} color={colors.accent} />
                            <Text
                              style={[styles.reviewScore, tabularNums, { color: colors.accent }]}
                            >
                              {rev.rating.toFixed(1)}
                            </Text>
                          </View>
                        </View>

                        {rev.tags.length > 0 ? (
                          <View style={styles.tagsWrap}>
                            {rev.tags.map((tag) => (
                              <Badge key={tag} label={REVIEW_TAG_LABELS[tag]} tone="neutral" />
                            ))}
                          </View>
                        ) : null}

                        {rev.comment ? (
                          <Text style={[styles.bioText, { color: colors.textSoft }]}>
                            “{rev.comment}”
                          </Text>
                        ) : null}

                        <Text style={[styles.reviewDate, tabularNums, { color: colors.textMuted }]}>
                          {formatGigDate(rev.createdAt.slice(0, 10)).toUpperCase()}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* Privacy reassurance note */}
              <View
                style={[
                  styles.privacyBar,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={15} color={colors.accent} />
                <Text style={[styles.caption, styles.flex, { color: colors.textSecondary }]}>
                  Por privacidad, el WhatsApp y correo de cada músico solo se comparten al confirmar
                  un hueso o solicitud directa.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        {!isOwnProfile ? (
          <View
            style={[
              styles.bottomCtaBar,
              {
                backgroundColor: colors.bg,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, spacing.md),
              },
            ]}
          >
            <Button
              title={
                selectedDate
                  ? `Enviar solicitud para el ${formatShortSpanishDate(selectedDate)}`
                  : 'Enviar solicitud'
              }
              icon="paper-plane-outline"
              onPress={handleOpenRequest}
            />
          </View>
        ) : null}

        <Modal
          visible={authModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setAuthModalOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.authModalCard,
                { backgroundColor: colors.card, borderColor: colors.borderStrong },
              ]}
            >
              <View
                style={[
                  styles.authModalIconWrap,
                  { backgroundColor: colors.accentMuted, borderColor: colors.instrumentBorder },
                ]}
              >
                <Ionicons name="paper-plane-outline" size={22} color={colors.accent} />
              </View>

              <Text style={[styles.authModalTitle, { color: colors.textPrimary }]}>
                Inicia sesión para enviar tu solicitud
              </Text>
              <Text style={[styles.authModalBody, { color: colors.textSecondary }]}>
                Crea una cuenta gratis o entra a Hueso para enviarle una solicitud directa a{' '}
                {profile.displayName}
                {selectedDate ? ` para el ${formatShortSpanishDate(selectedDate)}` : ''}. Tu
                WhatsApp permanece privado hasta que acepte.
              </Text>

              <View style={styles.authModalActions}>
                <Button
                  title="Iniciar sesión"
                  icon="log-in-outline"
                  onPress={() => {
                    setAuthModalOpen(false);
                    router.push(loginRedirectHref);
                  }}
                />
                <Button
                  title="Crear cuenta gratis"
                  variant="secondary"
                  onPress={() => {
                    setAuthModalOpen(false);
                    router.push(registerRedirectHref);
                  }}
                />
                <Button
                  title="Seguir viendo el perfil"
                  variant="ghost"
                  onPress={() => setAuthModalOpen(false)}
                />
              </View>
            </View>
          </View>
        </Modal>
      </ScreenContainer>
    </ResponsiveShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loadingWrap: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  notFoundTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backText: {
    ...typography.h3,
  },
  scrollContent: {
    paddingBottom: spacing.xxl + 16,
  },
  scrollContentWithCta: {
    paddingBottom: spacing.xxl,
  },
  heroBanner: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#11100F',
  },
  heroBannerDesktop: {
    marginTop: spacing.md,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
  },
  heroImageFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 92,
    backgroundColor: 'rgba(17, 16, 15, 0.34)',
  },
  fadeBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 36,
  },
  floatingControls: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 4,
  },
  rightControlsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(17, 16, 15, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(245, 242, 235, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnPressed: {
    opacity: 0.78,
  },
  guestPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: 20,
    backgroundColor: 'rgba(17, 16, 15, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(245, 242, 235, 0.22)',
  },
  guestPillText: {
    ...typography.captionStrong,
    color: '#F5F2EB',
  },
  copiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: 'rgba(17, 16, 15, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.35)',
  },
  copiedText: {
    ...typography.micro,
    letterSpacing: 0,
    color: '#F5F2EB',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -24,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    overflow: 'visible',
    zIndex: 2,
  },
  grabHandle: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -42,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  avatarCutout: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  headerRating: {
    paddingBottom: 6,
  },
  identityBlock: {
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  displayName: {
    ...typography.h1,
    flexShrink: 1,
  },
  subtitleText: {
    ...typography.bodyMedium,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
    marginTop: spacing.md,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 1,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  locationPillText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  metaBadge: {
    paddingVertical: spacing.xs + 1,
  },
  sectionsStack: {
    marginTop: spacing.xl,
    gap: spacing.xl,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  calendarCard: {
    padding: spacing.md,
  },
  sectionCard: {
    gap: spacing.md,
  },
  bioText: {
    ...typography.body,
  },
  caption: {
    ...typography.caption,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  linksStack: {
    gap: spacing.sm,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  linkMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  linkLabel: {
    ...typography.bodySemiBold,
  },
  linkHost: {
    ...typography.micro,
    letterSpacing: 0,
  },
  compactEmptyReviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingVertical: spacing.md,
  },
  reviewCard: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  reviewerIdentity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
  },
  starsMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  reviewScore: {
    ...typography.captionStrong,
  },
  reviewDate: {
    ...typography.micro,
    letterSpacing: 0.4,
  },
  privacyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  bottomCtaBar: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 16, 15, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  authModalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.xl,
    gap: spacing.md,
  },
  authModalIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  authModalTitle: {
    ...typography.h2,
  },
  authModalBody: {
    ...typography.body,
  },
  authModalActions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
