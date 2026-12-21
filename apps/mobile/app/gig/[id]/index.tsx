import { Ionicons } from '@expo/vector-icons';
import {
  DRESS_CODE_LABELS,
  ERROR_CODES,
  GIG_STATUS_LABELS,
  PROFICIENCY_LEVEL_LABELS,
} from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AddReviewModal, type ReviewTargetContext } from '../../../src/components/AddReviewModal';
import { ResponsiveShell } from '../../../src/components/layout/ResponsiveShell';
import { Avatar } from '../../../src/components/ui/Avatar';
import { Badge } from '../../../src/components/ui/Badge';
import { Button } from '../../../src/components/ui/Button';
import { Card } from '../../../src/components/ui/Card';
import { Chip } from '../../../src/components/ui/Chip';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { Input } from '../../../src/components/ui/Input';
import { RatingBadge } from '../../../src/components/ui/RatingBadge';
import { ScreenContainer } from '../../../src/components/ui/ScreenContainer';
import { SectionHeading } from '../../../src/components/ui/SectionHeading';
import { GigCardSkeleton } from '../../../src/components/ui/Skeleton';
import { WhatsappRequiredBanner } from '../../../src/components/ui/WhatsappRequiredBanner';
import { ApiClientError } from '../../../src/lib/api-client';
import { useAuth } from '../../../src/lib/auth-context';
import {
  formatGigDate,
  formatGigTimeRange,
  formatMunicipalityShort,
  formatMxn,
  getTodayIsoDate,
  openExternalUrl,
} from '../../../src/lib/format';
import {
  useApplyToGigMutation,
  useDecideApplicationMutation,
  useGigApplicationsQuery,
  useGigDetailQuery,
  useRevokeApplicationMutation,
  useUpdateGigStatusMutation,
  useWithdrawApplicationMutation,
} from '../../../src/lib/query-hooks';
import {
  getApplicationStatusPresentation,
  getGigStatusPresentation,
} from '../../../src/lib/status-ui';
import { useTheme } from '../../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../../src/theme/tokens';

export default function GigDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gigId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();

  const detailQuery = useGigDetailQuery(gigId);
  const gig = detailQuery.data;
  const isOwner = Boolean(gig?.viewerContext?.isOwner);

  const applicationsQuery = useGigApplicationsQuery(gigId, isOwner);
  const applyMutation = useApplyToGigMutation(gigId);
  const withdrawMutation = useWithdrawApplicationMutation(gigId);
  const decideMutation = useDecideApplicationMutation(gigId);
  const revokeMutation = useRevokeApplicationMutation(gigId);
  const updateStatusMutation = useUpdateGigStatusMutation(gigId);

  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const modalOpenedAtRef = useRef(0);
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<number | undefined>(undefined);
  const [pitchNote, setPitchNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [showWhatsappGate, setShowWhatsappGate] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewTargetContext | null>(null);

  useEffect(() => {
    if (gig && selectedInstrumentId === undefined) {
      const primary = gig.instruments.find((i) => i.isPrimary) ?? gig.instruments[0];
      if (primary) {
        setSelectedInstrumentId(primary.instrument.id);
      }
    }
  }, [gig, selectedInstrumentId]);

  const handleShare = async () => {
    if (!gig) {
      return;
    }
    setShareFeedback(null);
    const gigUrl =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/gig/${gig.id}`
        : `https://hueso.app/gig/${gig.id}`;

    const shareMessage = `Suplencia en Hueso: ${gig.title} · ${formatGigDate(gig.eventDate)} · ${formatMxn(gig.estimatedPayMxn)} en ${formatMunicipalityShort(gig.municipality.name, gig.state.code)}. Postúlate aquí: ${gigUrl}`;

    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
        if (typeof navigator.share === 'function') {
          await navigator.share({
            title: `Hueso: ${gig.title}`,
            text: shareMessage,
            url: gigUrl,
          });
          return;
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(shareMessage);
          setShareFeedback('¡Enlace copiado!');
          setTimeout(() => setShareFeedback(null), 2500);
          return;
        }
      }
      await Share.share({
        message: shareMessage,
        url: gigUrl,
        title: gig.title,
      });
    } catch {
      // Ignore user cancellation
    }
  };

  const handleApply = async () => {
    if (Date.now() - modalOpenedAtRef.current < 350) {
      return;
    }
    setActionError(null);
    setShowWhatsappGate(false);
    try {
      await applyMutation.mutateAsync({
        matchedInstrumentId: selectedInstrumentId,
        note: pitchNote.trim() || undefined,
      });
      setApplyModalOpen(false);
      setPitchNote('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === ERROR_CODES.WHATSAPP_PHONE_REQUIRED) {
          setApplyModalOpen(false);
          setShowWhatsappGate(true);
        }
        setActionError(err.message);
      } else {
        setActionError('No pudimos enviar tu postulación.');
      }
    }
  };

  const handleOrganizerDecision = async (applicationId: string, decision: 'ACCEPT' | 'REJECT') => {
    setActionError(null);
    try {
      await decideMutation.mutateAsync({ applicationId, decision });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'No pudimos actualizar la postulación.',
      );
    }
  };

  const handleRevoke = async (applicationId: string) => {
    setActionError(null);
    try {
      await revokeMutation.mutateAsync({ applicationId, body: { reopenGig: true } });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'No pudimos dar de baja al músico.',
      );
    }
  };

  const handleGigStatusChange = async (status: 'OPEN' | 'FILLED' | 'CANCELLED') => {
    setActionError(null);
    try {
      await updateStatusMutation.mutateAsync({ status });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'No pudimos cambiar el estado del hueso.',
      );
    }
  };

  if (detailQuery.isLoading) {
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

  if (!gig) {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <EmptyState
            icon="alert-circle-outline"
            title="No encontramos este hueso"
            description="Es posible que haya sido eliminado o la ruta sea incorrecta."
            actionLabel="Volver"
            onAction={() => router.back()}
          />
        </ScreenContainer>
      </ResponsiveShell>
    );
  }

  const myApp = gig.viewerContext?.myApplication ?? null;
  const isToday = gig.eventDate === getTodayIsoDate();
  const showBottomApplyBar = !isOwner && !myApp && gig.status === 'OPEN';
  const gigStatusUi = getGigStatusPresentation(gig.status);

  return (
    <ResponsiveShell activeTab="index">
      <ScreenContainer maxWidth={contentWidths.detail}>
        <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
            <Text style={[styles.backText, { color: colors.textPrimary }]}>Detalle del hueso</Text>
          </Pressable>

          <View style={styles.topRightActions}>
            {shareFeedback ? (
              <Text style={[styles.shareFeedback, { color: colors.emeraldPillText }]}>
                {shareFeedback}
              </Text>
            ) : null}
            <Pressable
              onPress={() => void handleShare()}
              style={[
                styles.shareBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              accessibilityLabel="Compartir hueso"
            >
              <Ionicons name="share-outline" size={16} color={colors.textPrimary} />
              <Text style={[styles.shareBtnText, { color: colors.textPrimary }]}>Compartir</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          {showWhatsappGate ? <WhatsappRequiredBanner context="apply" /> : null}

          {actionError ? (
            <View
              style={[
                styles.errorBanner,
                { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
            >
              <Text style={[styles.errorText, { color: colors.dangerText }]}>{actionError}</Text>
            </View>
          ) : null}

          {/* HERO CARD */}
          <Card accentLeft={gig.isUrgent} style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.badgesRow}>
                {gig.isUrgent ? (
                  <Badge label={isToday ? 'URGENTE · HOY' : 'URGENTE'} tone="urgent" />
                ) : (
                  <Badge
                    label={`${gig.acceptedCount}/${gig.slotsNeeded} cubiertos`}
                    tone="neutral"
                  />
                )}
              </View>
              <Badge
                label={gigStatusUi.label}
                tone={gigStatusUi.tone}
                showDot={gigStatusUi.showDot}
              />
            </View>

            <Text style={[styles.title, { color: colors.textPrimary }]}>{gig.title}</Text>

            <View style={styles.priceBlock}>
              <Text style={[styles.priceHero, { color: colors.accent }]}>
                {formatMxn(gig.estimatedPayMxn)}
              </Text>
              <Text style={[styles.priceCaption, { color: colors.textMuted }]}>
                Pago estimado
                {gig.slotsNeeded > 1 ? ` · ${gig.acceptedCount}/${gig.slotsNeeded} cubiertos` : ''}
              </Text>
            </View>

            {/* Single innerCard 2x2 ticket metadata grid */}
            <View
              style={[
                styles.metaTicketBox,
                { backgroundColor: colors.innerCard, borderColor: colors.border },
              ]}
            >
              <View style={styles.metaGridRow}>
                <View style={styles.metaGridCell}>
                  <View style={styles.metaCellHeader}>
                    <Ionicons name="calendar-outline" size={14} color={colors.accent} />
                    <Text style={[styles.metaCellLabel, { color: colors.textMuted }]}>Fecha</Text>
                  </View>
                  <Text style={[styles.metaCellValue, tabularNums, { color: colors.textPrimary }]}>
                    {formatGigDate(gig.eventDate)}
                  </Text>
                </View>

                <View style={styles.metaGridCell}>
                  <View style={styles.metaCellHeader}>
                    <Ionicons name="time-outline" size={14} color={colors.accent} />
                    <Text style={[styles.metaCellLabel, { color: colors.textMuted }]}>Horario</Text>
                  </View>
                  <Text style={[styles.metaCellValue, tabularNums, { color: colors.textPrimary }]}>
                    {formatGigTimeRange(gig.startTime, gig.endTime, gig.endsNextDay)}
                  </Text>
                </View>
              </View>

              <View style={styles.metaGridRow}>
                <View style={styles.metaGridCell}>
                  <View style={styles.metaCellHeader}>
                    <Ionicons name="location-outline" size={14} color={colors.accent} />
                    <Text style={[styles.metaCellLabel, { color: colors.textMuted }]}>Lugar</Text>
                  </View>
                  <Text style={[styles.metaCellValue, { color: colors.textPrimary }]}>
                    {formatMunicipalityShort(gig.municipality.name, gig.state.code)}
                    {gig.zoneDetail ? ` · ${gig.zoneDetail}` : ''}
                  </Text>
                </View>

                <View style={styles.metaGridCell}>
                  <View style={styles.metaCellHeader}>
                    <Ionicons name="shirt-outline" size={14} color={colors.accent} />
                    <Text style={[styles.metaCellLabel, { color: colors.textMuted }]}>
                      Vestimenta
                    </Text>
                  </View>
                  <Text style={[styles.metaCellValue, { color: colors.textPrimary }]}>
                    {DRESS_CODE_LABELS[gig.dressCode]}
                    {gig.dressCodeNotes ? ` (${gig.dressCodeNotes})` : ''}
                  </Text>
                </View>
              </View>
            </View>
          </Card>

          {/* REQUIREMENTS CARD */}
          <Card style={styles.sectionCard}>
            <View style={styles.subSection}>
              <SectionHeading title="Instrumento requerido" />
              <View style={styles.tagsWrap}>
                {gig.instruments.map((item) => (
                  <Badge
                    key={item.instrument.id}
                    label={item.isPrimary ? `${item.instrument.name} ★` : item.instrument.name}
                    tone="instrument"
                  />
                ))}
              </View>
            </View>

            <View style={styles.subSection}>
              <SectionHeading title="Géneros" />
              <View style={styles.tagsWrap}>
                {gig.genres.map((genre) => (
                  <Badge key={genre.id} label={genre.name} tone="neutral" />
                ))}
              </View>
            </View>
          </Card>

          {/* NOTES CARD */}
          {gig.notes ? (
            <Card style={styles.sectionCard}>
              <SectionHeading title="Detalles del evento" />
              <Text style={[styles.notesText, { color: colors.textSoft }]}>{gig.notes}</Text>
            </Card>
          ) : null}

          {/* ORGANIZER INFO CARD */}
          <Card style={styles.sectionCard}>
            <SectionHeading title="Organizador" />
            <Pressable
              onPress={() => router.push(`/musician/${gig.organizer.userId}`)}
              style={({ pressed }) => [styles.organizerRow, pressed && { opacity: 0.78 }]}
            >
              <Avatar
                avatarUrl={gig.organizer.avatarUrl}
                displayName={gig.organizer.displayName}
                size="md"
              />
              <View style={styles.flex}>
                <View style={styles.organizerNameRow}>
                  <Text style={[styles.organizerName, { color: colors.textPrimary }]}>
                    {gig.organizer.displayName}
                  </Text>
                  {gig.organizer.isVerified ? (
                    <Ionicons name="checkmark-circle" size={16} color={colors.accent} />
                  ) : null}
                  <RatingBadge
                    averageRating={gig.organizer.averageRating}
                    reviewsCount={gig.organizer.reviewsCount}
                    compact
                  />
                </View>
                <Text style={[styles.profileLinkText, { color: colors.accent }]}>Ver perfil →</Text>
              </View>
            </Pressable>

            {!myApp?.whatsappHandoff && !isOwner ? (
              <View
                style={[
                  styles.lockBar,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={14} color={colors.accent} />
                <Text style={[styles.lockNote, { color: colors.textSecondary }]}>
                  El WhatsApp se desbloquea al ser aceptado
                </Text>
              </View>
            ) : null}
          </Card>

          {/* APPLICANT STATUS / WHATSAPP HANDOFF */}
          {!isOwner ? (
            myApp ? (
              <Card style={styles.sectionCard}>
                <View style={styles.rowBetween}>
                  <SectionHeading title="Tu postulación" />
                  {(() => {
                    const ui = getApplicationStatusPresentation(myApp.status);
                    return <Badge label={ui.label} tone={ui.tone} showDot={ui.showDot} />;
                  })()}
                </View>

                {myApp.matchedInstrument ? (
                  <View style={styles.tagsWrap}>
                    <Badge label={myApp.matchedInstrument.name} tone="instrument" />
                  </View>
                ) : null}

                {myApp.note ? (
                  <Text style={[styles.notesText, { color: colors.textSoft }]}>“{myApp.note}”</Text>
                ) : null}

                {myApp.whatsappHandoff ? (
                  <View
                    style={[
                      styles.handoffBox,
                      {
                        backgroundColor: colors.emeraldPillBg,
                        borderColor: colors.emeraldPillBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.handoffCopy, { color: colors.emeraldPillText }]}>
                      ¡Quedaste confirmado! Coordina los últimos detalles directamente por WhatsApp
                      con {myApp.whatsappHandoff.targetName}.
                    </Text>
                    <Button
                      title="Abrir WhatsApp del organizador"
                      variant="whatsapp"
                      icon="logo-whatsapp"
                      onPress={() =>
                        void openExternalUrl(myApp.whatsappHandoffUrl ?? myApp.whatsappHandoff!.url)
                      }
                    />
                  </View>
                ) : null}

                {myApp.status === 'PENDING' ? (
                  <Button
                    title="Retirar postulación"
                    variant="secondary"
                    loading={withdrawMutation.isPending}
                    onPress={() => void withdrawMutation.mutateAsync(myApp.id)}
                  />
                ) : null}

                {gig.viewerContext?.canReviewOrganizer ? (
                  <Button
                    title="Calificar al organizador"
                    icon="star-outline"
                    onPress={() =>
                      setReviewTarget({
                        sourceType: 'GIG',
                        gigId: gig.id,
                        reviewee: {
                          userId: gig.organizer.userId,
                          displayName: gig.organizer.displayName,
                          avatarUrl: gig.organizer.avatarUrl,
                        },
                        title: gig.title,
                        eventDate: gig.eventDate,
                      })
                    }
                  />
                ) : gig.viewerContext?.hasReviewedOrganizer ? (
                  <Badge label="Calificado ✓" tone="success" />
                ) : null}
              </Card>
            ) : gig.status !== 'OPEN' ? (
              <Card>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>
                  Este hueso ya no admite nuevas postulaciones ({GIG_STATUS_LABELS[gig.status]}).
                </Text>
              </Card>
            ) : null
          ) : (
            /* ORGANIZER VIEW */
            <>
              <Card style={styles.sectionCard}>
                <SectionHeading title="Controles de organizador" />

                {gig.status === 'OPEN' ? (
                  <Button
                    title="Editar hueso"
                    variant="secondary"
                    icon="create-outline"
                    onPress={() => router.push(`/gig/${gig.id}/edit`)}
                  />
                ) : null}

                <View style={styles.orgActionsRow}>
                  {gig.status === 'OPEN' ? (
                    <Button
                      title="Marcar cubierto"
                      variant="secondary"
                      loading={updateStatusMutation.isPending}
                      onPress={() => void handleGigStatusChange('FILLED')}
                      style={styles.flex}
                    />
                  ) : null}
                  {gig.status === 'FILLED' && gig.acceptedCount < gig.slotsNeeded ? (
                    <Button
                      title="Reabrir hueso"
                      variant="secondary"
                      loading={updateStatusMutation.isPending}
                      onPress={() => void handleGigStatusChange('OPEN')}
                      style={styles.flex}
                    />
                  ) : null}
                  {gig.status === 'OPEN' || gig.status === 'FILLED' ? (
                    <Button
                      title="Cancelar hueso"
                      variant="danger"
                      loading={updateStatusMutation.isPending}
                      onPress={() => void handleGigStatusChange('CANCELLED')}
                      style={styles.flex}
                    />
                  ) : null}
                </View>
              </Card>

              <View style={styles.applicantsHeader}>
                <SectionHeading
                  title={`Postulantes (${applicationsQuery.data?.data.length ?? 0})`}
                />
              </View>

              {applicationsQuery.isLoading ? (
                <GigCardSkeleton />
              ) : (applicationsQuery.data?.data.length ?? 0) === 0 ? (
                <Card>
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>
                    Aún no hay músicos postulados. Cuando alguien se postule, aparecerá aquí con su
                    instrumento y enlaces de portafolio.
                  </Text>
                </Card>
              ) : (
                applicationsQuery.data?.data.map((app) => {
                  const statusUi = getApplicationStatusPresentation(app.status);
                  return (
                    <Card key={app.id} style={styles.applicantCard}>
                      <View style={styles.rowBetween}>
                        <Pressable
                          onPress={() => router.push(`/musician/${app.applicantProfile.userId}`)}
                          style={({ pressed }) => [
                            styles.applicantIdentity,
                            pressed && { opacity: 0.78 },
                          ]}
                        >
                          <Avatar
                            avatarUrl={app.applicantProfile.avatarUrl}
                            displayName={app.applicantProfile.displayName}
                            size="sm"
                          />
                          <View style={styles.flex}>
                            <View style={styles.organizerNameRow}>
                              <Text
                                style={[styles.applicantName, { color: colors.textPrimary }]}
                                numberOfLines={1}
                              >
                                {app.applicantProfile.displayName}
                              </Text>
                              <RatingBadge
                                averageRating={app.applicantProfile.averageRating}
                                reviewsCount={app.applicantProfile.reviewsCount}
                                compact
                              />
                            </View>
                            <Text style={[styles.profileLinkText, { color: colors.accent }]}>
                              Ver perfil →
                            </Text>
                          </View>
                        </Pressable>
                        <Badge
                          label={statusUi.label}
                          tone={statusUi.tone}
                          showDot={statusUi.showDot}
                        />
                      </View>

                      <View style={styles.badgesRow}>
                        {app.instrumentMatch ? (
                          <Badge label="Coincide en instrumento" tone="success" showDot />
                        ) : null}
                        {app.applicantProfile.ownsInstrument ? (
                          <Badge label="Instrumento propio" tone="neutral" />
                        ) : null}
                        {app.applicantProfile.ownsTransportation ? (
                          <Badge label="Transporte propio" tone="neutral" />
                        ) : null}
                      </View>

                      <View
                        style={[
                          styles.applicantMetaBox,
                          { backgroundColor: colors.innerCard, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.caption, { color: colors.textSecondary }]}>
                          {app.applicantProfile.location
                            ? `${formatMunicipalityShort(
                                app.applicantProfile.location.municipality.name,
                                app.applicantProfile.location.state.code,
                              )} · `
                            : ''}
                          {app.applicantProfile.yearsExperience} años de experiencia
                        </Text>

                        {app.applicantProfile.instruments.length > 0 ? (
                          <Text style={[styles.caption, { color: colors.textSoft }]}>
                            {app.applicantProfile.instruments
                              .map(
                                (pi) =>
                                  `${pi.instrument.name} (${PROFICIENCY_LEVEL_LABELS[pi.proficiencyLevel]})`,
                              )
                              .join(' · ')}
                          </Text>
                        ) : null}
                      </View>

                      {app.note ? (
                        <Text style={[styles.notesText, { color: colors.textPrimary }]}>
                          “{app.note}”
                        </Text>
                      ) : null}

                      {app.applicantProfile.portfolioLinks.length > 0 ? (
                        <View style={styles.linksRow}>
                          {app.applicantProfile.portfolioLinks.map((link) => (
                            <Chip
                              key={link.id}
                              label={link.label}
                              onPress={() => void openExternalUrl(link.url)}
                            />
                          ))}
                        </View>
                      ) : null}

                      {app.status === 'PENDING' ? (
                        <View style={styles.orgActionsRow}>
                          <Button
                            title="Aceptar"
                            icon="checkmark-outline"
                            loading={decideMutation.isPending}
                            onPress={() => void handleOrganizerDecision(app.id, 'ACCEPT')}
                            style={styles.flex}
                          />
                          <Button
                            title="Rechazar"
                            variant="danger"
                            loading={decideMutation.isPending}
                            onPress={() => void handleOrganizerDecision(app.id, 'REJECT')}
                            style={styles.flex}
                          />
                        </View>
                      ) : null}

                      {app.status === 'ACCEPTED' ? (
                        <View style={styles.myAppBlock}>
                          {app.whatsappHandoff ? (
                            <Button
                              title={`Abrir WhatsApp (${app.whatsappHandoff.targetName})`}
                              variant="whatsapp"
                              icon="logo-whatsapp"
                              onPress={() => void openExternalUrl(app.whatsappHandoff!.url)}
                            />
                          ) : null}
                          {(gig.status === 'OPEN' || gig.status === 'FILLED') && (
                            <Button
                              title="Dar de baja (reabrir vacante)"
                              variant="danger"
                              loading={revokeMutation.isPending}
                              onPress={() => void handleRevoke(app.id)}
                            />
                          )}
                          {app.canReview ? (
                            <Button
                              title="Calificar"
                              icon="star-outline"
                              onPress={() =>
                                setReviewTarget({
                                  sourceType: 'GIG',
                                  gigId: gig.id,
                                  reviewee: {
                                    userId: app.applicantProfile.userId,
                                    displayName: app.applicantProfile.displayName,
                                    avatarUrl: app.applicantProfile.avatarUrl,
                                  },
                                  title: gig.title,
                                  eventDate: gig.eventDate,
                                })
                              }
                            />
                          ) : app.hasReviewed ? (
                            <Badge label="Calificado ✓" tone="success" />
                          ) : null}
                        </View>
                      ) : null}
                    </Card>
                  );
                })
              )}
            </>
          )}
        </ScrollView>

        {showBottomApplyBar ? (
          <View
            style={[
              styles.bottomCtaBar,
              {
                backgroundColor: colors.innerCard,
                borderTopColor: colors.border,
              },
            ]}
          >
            {!user?.whatsappPhone ? <WhatsappRequiredBanner context="apply" /> : null}
            <Button
              title="Postularme a este hueso"
              onPress={() => {
                setActionError(null);
                modalOpenedAtRef.current = Date.now();
                setApplyModalOpen(true);
              }}
              style={styles.applyCtaBtn}
            />
          </View>
        ) : null}

        <Modal
          visible={applyModalOpen}
          animationType="fade"
          transparent
          onRequestClose={() => {
            if (Date.now() - modalOpenedAtRef.current >= 350) {
              setApplyModalOpen(false);
            }
          }}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              if (Date.now() - modalOpenedAtRef.current >= 350) {
                setApplyModalOpen(false);
              }
            }}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                styles.modalSheet,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                  Postularme al hueso
                </Text>
                <Pressable onPress={() => setApplyModalOpen(false)} hitSlop={8}>
                  <Ionicons name="close" size={24} color={colors.textPrimary} />
                </Pressable>
              </View>

              {gig.instruments.length > 0 ? (
                <View style={styles.modalField}>
                  <Text style={[styles.captionStrong, { color: colors.textSecondary }]}>
                    Instrumento con el que cubres
                  </Text>
                  <View style={styles.tagsWrap}>
                    {gig.instruments.map((item) => (
                      <Chip
                        key={item.instrument.id}
                        label={item.instrument.name}
                        selected={selectedInstrumentId === item.instrument.id}
                        onPress={() => setSelectedInstrumentId(item.instrument.id)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              <Input
                label="Nota breve para el organizador (opcional)"
                placeholder="Ej. Tengo transporte propio y repertorio completo."
                surface="inner"
                multiline
                value={pitchNote}
                onChangeText={setPitchNote}
              />

              {actionError ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>{actionError}</Text>
              ) : null}

              <View style={styles.actionRow}>
                <Button
                  title="Cancelar"
                  variant="secondary"
                  onPress={() => setApplyModalOpen(false)}
                  style={styles.flex}
                />
                <Button
                  title="Confirmar postulación"
                  loading={applyMutation.isPending}
                  onPress={() => void handleApply()}
                  style={styles.flex}
                />
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        <AddReviewModal
          visible={Boolean(reviewTarget)}
          target={reviewTarget}
          onClose={() => setReviewTarget(null)}
        />
      </ScreenContainer>
    </ResponsiveShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  padding: { padding: spacing.lg, gap: spacing.md },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    gap: spacing.sm,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backText: {
    ...typography.h3,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  shareFeedback: {
    ...typography.micro,
    letterSpacing: 0,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 1,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  shareBtnText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.caption,
  },
  heroCard: {
    gap: spacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    flex: 1,
  },
  title: {
    ...typography.h1,
    fontSize: 23,
    lineHeight: 29,
  },
  priceBlock: {
    gap: 2,
  },
  priceHero: {
    ...typography.priceHero,
  },
  priceCaption: {
    ...typography.caption,
  },
  metaTicketBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
    gap: spacing.md,
  },
  metaGridRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  metaGridCell: {
    flex: 1,
    gap: 3,
  },
  metaCellHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaCellLabel: {
    ...typography.micro,
    letterSpacing: 0,
  },
  metaCellValue: {
    ...typography.captionStrong,
  },
  sectionCard: {
    gap: spacing.md,
  },
  subSection: {
    gap: spacing.sm,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  notesText: {
    ...typography.body,
  },
  organizerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  organizerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  organizerName: {
    ...typography.h3,
  },
  profileLinkText: {
    ...typography.micro,
    letterSpacing: 0,
    marginTop: 2,
  },
  lockBar: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  lockNote: {
    ...typography.caption,
    flex: 1,
  },
  myAppBlock: {
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  caption: {
    ...typography.caption,
  },
  captionStrong: {
    ...typography.captionStrong,
  },
  handoffBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
    gap: spacing.sm,
  },
  handoffCopy: {
    ...typography.caption,
  },
  orgActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  applicantsHeader: {
    paddingTop: spacing.xs,
  },
  applicantCard: {
    gap: spacing.sm,
  },
  applicantIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  applicantName: {
    ...typography.h3,
  },
  applicantMetaBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.sm + 2,
    gap: 3,
  },
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  bottomCtaBar: {
    borderTopWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  applyCtaBtn: {
    minHeight: 50,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalTitle: {
    ...typography.h2,
  },
  modalField: {
    gap: spacing.xs,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
