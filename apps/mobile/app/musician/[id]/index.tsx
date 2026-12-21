import { Ionicons } from '@expo/vector-icons';
import {
  PORTFOLIO_PLATFORM_LABELS,
  PROFICIENCY_LEVEL_LABELS,
  REVIEW_TAG_LABELS,
} from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { getPlatformIcon } from '../../../src/lib/status-ui';
import { useTheme } from '../../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../../src/theme/tokens';

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function PublicMusicianProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();

  const [calendarMonth, setCalendarMonth] = useState(getCurrentYearMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const profileQuery = usePublicMusicianProfileQuery(userId);
  const calendarQuery = useMusicianCalendarQuery(userId, calendarMonth);
  const reviewsQuery = useMusicianReviewsQuery(userId);
  const profile = profileQuery.data;
  const isOwnProfile = Boolean(user && userId && user.userId === userId);

  if (profileQuery.isLoading) {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <View style={styles.padding}>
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
          <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
              <Text style={[styles.backText, { color: colors.textPrimary }]}>Volver</Text>
            </Pressable>
          </View>
          <EmptyState
            icon="person-outline"
            title="No encontramos a este músico"
            description="El perfil puede no existir o ya no estar disponible."
            actionLabel="Volver"
            onAction={() => router.back()}
          />
        </ScreenContainer>
      </ResponsiveShell>
    );
  }

  const instrumentLine =
    profile.instruments.length > 0
      ? profile.instruments.map((item) => item.instrument.name).join(' · ')
      : 'Músico en Hueso';

  const handleOpenRequest = () => {
    const dateParam = selectedDate ? `?date=${selectedDate}` : '';
    router.push(`/musician/${userId}/request${dateParam}`);
  };

  return (
    <ResponsiveShell activeTab="index">
      <ScreenContainer maxWidth={contentWidths.detail}>
        <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
            <Text style={[styles.backText, { color: colors.textPrimary }]}>Perfil de músico</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          {/* Atmospheric compact header */}
          <Card style={styles.headerCard}>
            <View style={styles.identityRow}>
              <Avatar avatarUrl={profile.avatarUrl} displayName={profile.displayName} size="xl" />
              <View style={styles.identityMeta}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: colors.textPrimary }]}>
                    {profile.displayName}
                  </Text>
                  {profile.isVerified ? (
                    <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
                  ) : null}
                </View>
                <Text style={[styles.instrumentsLine, { color: colors.textSecondary }]}>
                  {instrumentLine}
                </Text>
              </View>
            </View>

            <View style={[styles.factsRow, { borderTopColor: colors.border }]}>
              <View
                style={[
                  styles.locationPill,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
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

              <Badge
                label={`${profile.yearsExperience} ${profile.yearsExperience === 1 ? 'año exp.' : 'años exp.'}`}
                tone="neutral"
              />
              <RatingBadge
                averageRating={profile.averageRating}
                reviewsCount={profile.reviewsCount}
              />
              {profile.completedGigsCount > 0 ? (
                <Badge
                  label={`${profile.completedGigsCount} ${profile.completedGigsCount === 1 ? 'hueso cubierto' : 'huesos cubiertos'}`}
                  tone="success"
                  showDot
                />
              ) : null}
              {profile.ownsInstrument ? <Badge label="Instrumento propio" tone="neutral" /> : null}
              {profile.ownsTransportation ? (
                <Badge label="Transporte propio" tone="neutral" />
              ) : null}
            </View>
          </Card>

          {/* Sobre mí */}
          <Card style={styles.sectionCard}>
            <SectionHeading title="Sobre mí" />
            <Text
              style={[styles.bioText, { color: profile.bio ? colors.textSoft : colors.textMuted }]}
            >
              {profile.bio ?? 'Este músico aún no ha agregado una semblanza.'}
            </Text>
          </Card>

          {/* Instrumentos y experiencia */}
          <Card style={styles.sectionCard}>
            <SectionHeading title="Instrumentos y experiencia" />
            {profile.instruments.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                Sin instrumentos registrados.
              </Text>
            ) : (
              <View style={styles.rowsStack}>
                {profile.instruments.map((item) => (
                  <View
                    key={item.instrument.id}
                    style={[
                      styles.innerRow,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.instNameWrap}>
                      <Badge
                        label={item.isPrimary ? `${item.instrument.name} ★` : item.instrument.name}
                        tone="instrument"
                      />
                    </View>
                    <Badge label={PROFICIENCY_LEVEL_LABELS[item.proficiencyLevel]} tone="neutral" />
                  </View>
                ))}
              </View>
            )}
          </Card>

          {/* Disponibilidad (Calendario público privado-seguro) */}
          <Card style={styles.sectionCard}>
            <SectionHeading title="Disponibilidad" accentColor="emerald" />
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

          {/* Géneros musicales */}
          <Card style={styles.sectionCard}>
            <SectionHeading title="Géneros musicales" />
            {profile.genres.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                Sin géneros registrados.
              </Text>
            ) : (
              <View style={styles.tagsWrap}>
                {profile.genres.map((genre) => (
                  <Badge key={genre.id} label={genre.name} tone="neutral" />
                ))}
              </View>
            )}
          </Card>

          {/* Portafolio y redes */}
          <Card style={styles.sectionCard}>
            <SectionHeading title="Portafolio y redes" />
            {profile.portfolioLinks.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                Este músico aún no ha agregado enlaces de audio, video o redes.
              </Text>
            ) : (
              <View style={styles.rowsStack}>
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
                      size={20}
                      color={colors.accent}
                    />
                    <View style={styles.linkMeta}>
                      <Text style={[styles.linkLabel, { color: colors.textPrimary }]}>
                        {link.label || PORTFOLIO_PLATFORM_LABELS[link.platform]}
                      </Text>
                      <Text
                        style={[styles.linkHost, { color: colors.textMuted }]}
                        numberOfLines={1}
                      >
                        {PORTFOLIO_PLATFORM_LABELS[link.platform]} · {extractHost(link.url)}
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={16} color={colors.textSecondary} />
                  </Pressable>
                ))}
              </View>
            )}
          </Card>

          {/* Reseñas y calificaciones */}
          <Card style={styles.sectionCard}>
            <SectionHeading
              title="Reseñas y calificaciones"
              right={
                <RatingBadge
                  averageRating={reviewsQuery.data?.averageRating ?? profile.averageRating}
                  reviewsCount={reviewsQuery.data?.reviewsCount ?? profile.reviewsCount}
                  compact
                />
              }
            />
            {(reviewsQuery.data?.reviews.length ?? 0) === 0 ? (
              <EmptyState
                icon="star-outline"
                title="Aún sin reseñas verificadas"
                description="Las reseñas aparecen solo después de completar un hueso o solicitud directa confirmada."
              />
            ) : (
              <View style={styles.rowsStack}>
                {reviewsQuery.data?.reviews.map((rev) => (
                  <View
                    key={rev.id}
                    style={[
                      styles.reviewCard,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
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
                            {formatGigDate(rev.createdAt.slice(0, 10))}
                          </Text>
                        </View>
                      </Pressable>
                      <View style={styles.starsMiniRow}>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Ionicons
                            key={s}
                            name={s <= rev.rating ? 'star' : 'star-outline'}
                            size={13}
                            color={s <= rev.rating ? colors.accent : colors.borderStrong}
                          />
                        ))}
                      </View>
                    </View>

                    <View style={styles.tagsWrap}>
                      <Badge label={rev.contextLabel} tone="success" showDot />
                      {rev.tags.map((tag) => (
                        <Badge key={tag} label={REVIEW_TAG_LABELS[tag]} tone="neutral" />
                      ))}
                    </View>

                    {rev.comment ? (
                      <Text style={[styles.bioText, { color: colors.textSoft }]}>
                        “{rev.comment}”
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </Card>

          {/* Privacy reassurance note */}
          <View
            style={[
              styles.privacyBar,
              { backgroundColor: colors.innerCard, borderColor: colors.border },
            ]}
          >
            <Ionicons name="lock-closed-outline" size={15} color={colors.accent} />
            <Text style={[styles.caption, { color: colors.textSecondary, flex: 1 }]}>
              Por privacidad, el WhatsApp y correo de cada músico solo se comparten al confirmar un
              hueso o solicitud directa.
            </Text>
          </View>
        </ScrollView>

        {!isOwnProfile ? (
          <View
            style={[
              styles.bottomCtaBar,
              { backgroundColor: colors.innerCard, borderTopColor: colors.border },
            ]}
          >
            <Button
              title={
                selectedDate
                  ? `Solicitar para el ${formatShortSpanishDate(selectedDate)}`
                  : 'Enviar solicitud directa'
              }
              icon="paper-plane-outline"
              onPress={handleOpenRequest}
            />
          </View>
        ) : null}
      </ScreenContainer>
    </ResponsiveShell>
  );
}

const styles = StyleSheet.create({
  padding: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  topBar: {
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
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl + 24,
  },
  headerCard: {
    gap: spacing.md,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  identityMeta: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    ...typography.h2,
    flexShrink: 1,
  },
  instrumentsLine: {
    ...typography.caption,
  },
  factsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  locationPillText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  sectionCard: {
    gap: spacing.md,
  },
  bioText: {
    ...typography.body,
  },
  caption: {
    ...typography.caption,
    ...tabularNums,
  },
  rowsStack: {
    gap: spacing.xs + 2,
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  instNameWrap: {
    flex: 1,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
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
    paddingVertical: spacing.md,
  },
  flex: { flex: 1 },
  reviewCard: {
    borderWidth: 1,
    borderRadius: radii.md,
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
    gap: 2,
  },
});
