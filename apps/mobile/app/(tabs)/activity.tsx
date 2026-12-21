import { Ionicons } from '@expo/vector-icons';
import {
  DRESS_CODE_LABELS,
  type DirectRequestDto,
  type MyApplicationDto,
  type MyGigSummaryDto,
} from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { AddReviewModal, type ReviewTargetContext } from '../../src/components/AddReviewModal';
import { GigCard } from '../../src/components/GigCard';
import { Avatar } from '../../src/components/ui/Avatar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { SegmentedControl } from '../../src/components/ui/SegmentedControl';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { ApiClientError } from '../../src/lib/api-client';
import {
  formatGigDate,
  formatMunicipalityShort,
  formatMxn,
  openExternalUrl,
} from '../../src/lib/format';
import {
  useAcceptDirectRequestMutation,
  useCancelDirectRequestMutation,
  useMyApplicationsQuery,
  useMyGigsQuery,
  usePendingReviewsQuery,
  useReceivedDirectRequestsQuery,
  useRejectDirectRequestMutation,
  useSentDirectRequestsQuery,
  useWithdrawApplicationMutation,
} from '../../src/lib/query-hooks';
import {
  getApplicationStatusPresentation,
  getDirectRequestStatusPresentation,
} from '../../src/lib/status-ui';
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../src/theme/tokens';

type ActivityTab = 'applications' | 'direct' | 'gigs';
type DirectSubTab = 'received' | 'sent';

export default function ActivityScreen() {
  const params = useLocalSearchParams<{ tab?: string; sub?: string; created?: string }>();
  const router = useRouter();
  const { colors } = useTheme();

  const [activeTab, setActiveTab] = useState<ActivityTab>(
    params.tab === 'direct' ? 'direct' : params.tab === 'gigs' ? 'gigs' : 'applications',
  );
  const [directSubTab, setDirectSubTab] = useState<DirectSubTab>(
    params.sub === 'sent' ? 'sent' : 'received',
  );
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    params.created === '1'
      ? { type: 'success', text: 'Tu solicitud directa fue enviada. El músico te responderá aquí.' }
      : null,
  );
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewTargetContext | null>(null);

  useEffect(() => {
    if (params.tab === 'direct' || params.tab === 'gigs' || params.tab === 'applications') {
      setActiveTab(params.tab);
    }
    if (params.sub === 'sent' || params.sub === 'received') {
      setDirectSubTab(params.sub);
    }
    if (params.created === '1') {
      setBanner({
        type: 'success',
        text: 'Tu solicitud directa fue enviada. El músico te responderá aquí.',
      });
    }
  }, [params.tab, params.sub, params.created]);

  const myAppsQuery = useMyApplicationsQuery({ page: 1, pageSize: 30 });
  const myGigsQuery = useMyGigsQuery({ page: 1, pageSize: 30 });
  const pendingReviewsQuery = usePendingReviewsQuery();
  const receivedDirectQuery = useReceivedDirectRequestsQuery({ page: 1, pageSize: 30 });
  const sentDirectQuery = useSentDirectRequestsQuery({ page: 1, pageSize: 30 });

  const withdrawMutation = useWithdrawApplicationMutation();
  const acceptDirectMutation = useAcceptDirectRequestMutation();
  const rejectDirectMutation = useRejectDirectRequestMutation();
  const cancelDirectMutation = useCancelDirectRequestMutation();

  const pendingReceivedCount =
    receivedDirectQuery.data?.data.filter((item) => item.status === 'PENDING').length ?? 0;

  const handleAcceptDirect = async (requestId: string) => {
    setBanner(null);
    try {
      await acceptDirectMutation.mutateAsync({ requestId });
      setBanner({
        type: 'success',
        text: 'Solicitud aceptada. El WhatsApp de contacto ya está disponible.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos aceptar la solicitud.',
      });
    }
  };

  const handleRejectDirect = async (requestId: string) => {
    setBanner(null);
    try {
      await rejectDirectMutation.mutateAsync({ requestId });
      setBanner({ type: 'success', text: 'Solicitud rechazada.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos rechazar la solicitud.',
      });
    }
  };

  const handleCancelDirect = async (requestId: string) => {
    setBanner(null);
    try {
      await cancelDirectMutation.mutateAsync(requestId);
      setConfirmCancelId(null);
      setBanner({ type: 'success', text: 'Solicitud cancelada.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos cancelar la solicitud.',
      });
    }
  };

  const renderMyApplication = ({ item }: { item: MyApplicationDto }) => {
    const statusUi = getApplicationStatusPresentation(item.status);
    const isClosed =
      item.status === 'REJECTED' || item.status === 'WITHDRAWN' || item.status === 'REVOKED';
    const handoffUrl = item.whatsappHandoffUrl ?? item.whatsappHandoff?.url ?? null;

    return (
      <Card onPress={() => router.push(`/gig/${item.gigId}`)} style={styles.appCard}>
        <View style={styles.rowBetween}>
          <Badge label={statusUi.label} tone={statusUi.tone} showDot={statusUi.showDot} />
          <Text style={[styles.pay, { color: isClosed ? colors.textSecondary : colors.accent }]}>
            {formatMxn(item.gig.estimatedPayMxn)}
          </Text>
        </View>

        <View style={styles.bodyStack}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]} numberOfLines={2}>
            {item.gig.title}
          </Text>

          {item.matchedInstrument ? (
            <View style={styles.tagsRow}>
              <Badge label={item.matchedInstrument.name} tone="instrument" />
            </View>
          ) : null}

          <View
            style={[
              styles.metaBox,
              { backgroundColor: colors.innerCard, borderColor: colors.border },
            ]}
          >
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={14} color={colors.accent} />
              <Text
                style={[
                  styles.metaText,
                  tabularNums,
                  { color: isClosed ? colors.textSecondary : colors.textPrimary },
                ]}
              >
                {formatGigDate(item.gig.eventDate)} · {item.gig.startTime} – {item.gig.endTime}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={14} color={colors.accent} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]} numberOfLines={1}>
                {formatMunicipalityShort(item.gig.municipality.name, item.gig.state.code)}
              </Text>
            </View>
          </View>
        </View>

        {item.status === 'ACCEPTED' && handoffUrl ? (
          <Button
            title="Abrir WhatsApp del organizador"
            variant="whatsapp"
            icon="logo-whatsapp"
            onPress={() => void openExternalUrl(handoffUrl)}
          />
        ) : null}

        {item.status === 'PENDING' ? (
          <Button
            title="Retirar postulación"
            variant="secondary"
            loading={withdrawMutation.isPending}
            onPress={() => void withdrawMutation.mutateAsync(item.id)}
          />
        ) : null}

        {item.canReview ? (
          <Button
            title="Calificar"
            icon="star-outline"
            onPress={() =>
              setReviewTarget({
                sourceType: 'GIG',
                gigId: item.gigId,
                reviewee: {
                  userId: item.gig.organizerUserId,
                  displayName: item.gig.organizerDisplayName,
                  avatarUrl: null,
                },
                title: item.gig.title,
                eventDate: item.gig.eventDate,
              })
            }
          />
        ) : item.hasReviewed ? (
          <Badge label="Calificado ✓" tone="success" />
        ) : null}
      </Card>
    );
  };

  const renderDirectRequest = ({ item }: { item: DirectRequestDto }) => {
    const statusUi = getDirectRequestStatusPresentation(item.status);
    const isClosed = item.status === 'REJECTED' || item.status === 'CANCELLED';
    const isReceived = directSubTab === 'received';
    const handoffUrl = item.whatsappHandoffUrl ?? item.whatsappHandoff?.url ?? null;
    const isConfirmingCancel = confirmCancelId === item.id;

    return (
      <Card style={styles.appCard}>
        <View style={styles.rowBetween}>
          <Badge label={statusUi.label} tone={statusUi.tone} showDot={statusUi.showDot} />
          <Text style={[styles.pay, { color: isClosed ? colors.textSecondary : colors.accent }]}>
            {formatMxn(item.offeredPayMxn)}
          </Text>
        </View>

        {/* Counterparty link */}
        <Pressable
          onPress={() => router.push(`/musician/${item.counterparty.userId}`)}
          style={styles.counterpartyRow}
        >
          <Avatar
            avatarUrl={item.counterparty.avatarUrl}
            displayName={item.counterparty.displayName}
            size="sm"
          />
          <View style={styles.counterpartyMeta}>
            <Text
              style={[styles.counterpartyName, { color: colors.textPrimary }]}
              numberOfLines={1}
            >
              {isReceived ? 'De: ' : 'Para: '}
              {item.counterparty.displayName}
            </Text>
            {item.counterparty.location ? (
              <Text style={[styles.counterpartySub, { color: colors.textMuted }]} numberOfLines={1}>
                {formatMunicipalityShort(
                  item.counterparty.location.municipality.name,
                  item.counterparty.location.state.code,
                )}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </Pressable>

        <View style={styles.bodyStack}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]} numberOfLines={2}>
            {item.title}
          </Text>

          <View style={styles.tagsRow}>
            <Badge label={item.instrument.name} tone="instrument" />
            {item.genre ? <Badge label={item.genre.name} tone="neutral" /> : null}
            <Badge label={DRESS_CODE_LABELS[item.dressCode]} tone="neutral" />
          </View>

          <View
            style={[
              styles.metaBox,
              { backgroundColor: colors.innerCard, borderColor: colors.border },
            ]}
          >
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={14} color={colors.accent} />
              <Text
                style={[
                  styles.metaText,
                  tabularNums,
                  { color: isClosed ? colors.textSecondary : colors.textPrimary },
                ]}
              >
                {formatGigDate(item.eventDate)} · {item.startTime} – {item.endTime}
                {item.endsNextDay ? ' (+1d)' : ''}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={14} color={colors.accent} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]} numberOfLines={1}>
                {formatMunicipalityShort(item.municipality.name, item.state.code)}
                {item.zoneDetail ? ` · ${item.zoneDetail}` : ''}
              </Text>
            </View>
          </View>

          {item.notes ? (
            <Text style={[styles.noteText, { color: colors.textSoft }]}>{item.notes}</Text>
          ) : null}
        </View>

        {/* Actions */}
        {isReceived && item.status === 'PENDING' ? (
          <View style={styles.actionRow}>
            <Button
              title="Rechazar"
              variant="danger"
              loading={rejectDirectMutation.isPending}
              onPress={() => void handleRejectDirect(item.id)}
              style={styles.flex}
            />
            <Button
              title="Aceptar"
              variant="whatsapp"
              loading={acceptDirectMutation.isPending}
              onPress={() => void handleAcceptDirect(item.id)}
              style={styles.flex}
            />
          </View>
        ) : null}

        {item.status === 'ACCEPTED' && handoffUrl ? (
          <Button
            title="Abrir WhatsApp"
            variant="whatsapp"
            icon="logo-whatsapp"
            onPress={() => void openExternalUrl(handoffUrl)}
          />
        ) : null}

        {!isReceived && (item.status === 'PENDING' || item.status === 'ACCEPTED') ? (
          isConfirmingCancel ? (
            <View style={styles.confirmBox}>
              <Text style={[styles.confirmText, { color: colors.dangerText }]}>
                {item.status === 'ACCEPTED'
                  ? '¿Cancelar esta solicitud confirmada? Se liberará la fecha en la agenda del músico.'
                  : '¿Confirmas cancelar esta solicitud?'}
              </Text>
              <View style={styles.actionRow}>
                <Button
                  title="Volver"
                  variant="secondary"
                  onPress={() => setConfirmCancelId(null)}
                  style={styles.flex}
                />
                <Button
                  title="Sí, cancelar"
                  variant="danger"
                  loading={cancelDirectMutation.isPending}
                  onPress={() => void handleCancelDirect(item.id)}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : (
            <Button
              title="Cancelar solicitud"
              variant="danger"
              onPress={() => setConfirmCancelId(item.id)}
            />
          )
        ) : null}

        {item.canReview ? (
          <Button
            title="Calificar"
            icon="star-outline"
            onPress={() =>
              setReviewTarget({
                sourceType: 'DIRECT_REQUEST',
                directRequestId: item.id,
                reviewee: {
                  userId: item.counterparty.userId,
                  displayName: item.counterparty.displayName,
                  avatarUrl: item.counterparty.avatarUrl,
                },
                title: item.title,
                eventDate: item.eventDate,
              })
            }
          />
        ) : item.hasReviewed ? (
          <Badge label="Calificado ✓" tone="success" />
        ) : null}
      </Card>
    );
  };

  const renderMyGig = ({ item }: { item: MyGigSummaryDto }) => (
    <GigCard
      gig={item}
      onPress={() => router.push(`/gig/${item.id}`)}
      extraFooter={
        <View style={[styles.organizerFooter, { borderTopColor: colors.border }]}>
          <Badge
            label={`${item.pendingCount} ${item.pendingCount === 1 ? 'postulante pendiente' : 'postulantes pendientes'}`}
            tone={item.pendingCount > 0 ? 'accent' : 'neutral'}
          />
          <Text style={[styles.manageHint, { color: colors.accent }]}>Gestionar →</Text>
        </View>
      }
    />
  );

  const isLoading =
    activeTab === 'applications'
      ? myAppsQuery.isLoading
      : activeTab === 'gigs'
        ? myGigsQuery.isLoading
        : directSubTab === 'received'
          ? receivedDirectQuery.isLoading
          : sentDirectQuery.isLoading;

  const isRefetching =
    activeTab === 'applications'
      ? myAppsQuery.isRefetching
      : activeTab === 'gigs'
        ? myGigsQuery.isRefetching
        : directSubTab === 'received'
          ? receivedDirectQuery.isRefetching
          : sentDirectQuery.isRefetching;

  const directLabel = pendingReceivedCount > 0 ? `Directas (${pendingReceivedCount})` : 'Directas';

  return (
    <ScreenContainer maxWidth={contentWidths.detail}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Mi actividad</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Postulaciones, solicitudes directas y tus huesos
          </Text>
        </View>

        <SegmentedControl<ActivityTab>
          compact
          options={[
            { key: 'applications', label: 'Postulaciones', activeTone: 'emerald' },
            { key: 'direct', label: directLabel, activeTone: 'emerald' },
            { key: 'gigs', label: 'Mis huesos', activeTone: 'accent' },
          ]}
          value={activeTab}
          onChange={(tab) => {
            setConfirmCancelId(null);
            setBanner(null);
            setActiveTab(tab);
          }}
        />

        {activeTab === 'direct' ? (
          <SegmentedControl<DirectSubTab>
            compact
            surface="inner"
            options={[
              {
                key: 'received',
                label:
                  pendingReceivedCount > 0 ? `Recibidas (${pendingReceivedCount})` : 'Recibidas',
                activeTone: 'accent',
              },
              { key: 'sent', label: 'Enviadas', activeTone: 'accent' },
            ]}
            value={directSubTab}
            onChange={(sub) => {
              setConfirmCancelId(null);
              setDirectSubTab(sub);
            }}
          />
        ) : null}

        {banner ? (
          <View
            style={[
              styles.banner,
              banner.type === 'success'
                ? {
                    backgroundColor: colors.emeraldPillBg,
                    borderColor: colors.emeraldPillBorder,
                  }
                : { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
            ]}
          >
            <Text
              style={[
                styles.bannerText,
                {
                  color: banner.type === 'success' ? colors.emeraldPillText : colors.dangerText,
                },
              ]}
            >
              {banner.text}
            </Text>
            <Pressable onPress={() => setBanner(null)} hitSlop={8}>
              <Ionicons
                name="close"
                size={16}
                color={banner.type === 'success' ? colors.emeraldPillText : colors.dangerText}
              />
            </Pressable>
          </View>
        ) : null}

        {(pendingReviewsQuery.data?.data.length ?? 0) > 0 ? (
          <Card style={styles.pendingReviewsCard}>
            <View style={styles.rowBetween}>
              <View style={styles.pendingTitleRow}>
                <Ionicons name="star" size={16} color={colors.accent} />
                <Text style={[styles.counterpartyName, { color: colors.textPrimary }]}>
                  Tienes {pendingReviewsQuery.data!.data.length}{' '}
                  {pendingReviewsQuery.data!.data.length === 1
                    ? 'tocada por calificar'
                    : 'tocadas por calificar'}
                </Text>
              </View>
            </View>
            {pendingReviewsQuery.data!.data.slice(0, 3).map((pending, idx) => (
              <View
                key={`${pending.sourceType}-${pending.gigId ?? pending.directRequestId}-${pending.reviewee.userId}-${idx}`}
                style={[
                  styles.pendingRow,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <View style={styles.counterpartyMeta}>
                  <Text
                    style={[styles.counterpartyName, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {pending.reviewee.displayName}
                  </Text>
                  <Text
                    style={[styles.counterpartySub, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {pending.title} · {formatGigDate(pending.eventDate)}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    setReviewTarget({
                      sourceType: pending.sourceType,
                      gigId: pending.gigId,
                      directRequestId: pending.directRequestId,
                      reviewee: pending.reviewee,
                      title: pending.title,
                      eventDate: pending.eventDate,
                    })
                  }
                  style={[styles.pendingCtaPill, { backgroundColor: colors.accent }]}
                >
                  <Ionicons name="star-outline" size={13} color={colors.accentText} />
                  <Text style={[styles.pendingCtaText, { color: colors.accentText }]}>
                    Calificar
                  </Text>
                </Pressable>
              </View>
            ))}
          </Card>
        ) : null}
      </View>

      {isLoading ? (
        <View style={styles.listContent}>
          <GigCardSkeleton />
          <GigCardSkeleton />
        </View>
      ) : activeTab === 'applications' ? (
        <FlatList
          data={myAppsQuery.data?.data ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderMyApplication}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void myAppsQuery.refetch()}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="clipboard-outline"
              title="Aún no tienes postulaciones"
              description="Explora el feed de Huesos y postúlate con un toque."
              actionLabel="Explorar huesos"
              onAction={() => router.push('/(tabs)')}
            />
          }
        />
      ) : activeTab === 'direct' ? (
        <FlatList
          data={
            directSubTab === 'received'
              ? (receivedDirectQuery.data?.data ?? [])
              : (sentDirectQuery.data?.data ?? [])
          }
          keyExtractor={(item) => item.id}
          renderItem={renderDirectRequest}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() =>
                void (directSubTab === 'received'
                  ? receivedDirectQuery.refetch()
                  : sentDirectQuery.refetch())
              }
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="mail-outline"
              title={
                directSubTab === 'received'
                  ? 'Sin solicitudes directas recibidas'
                  : 'Aún no envías solicitudes directas'
              }
              description={
                directSubTab === 'received'
                  ? 'Cuando un organizador te invite directamente desde tu perfil, aparecerá aquí.'
                  : 'Explora el directorio de Músicos y envía una invitación 1 a 1 desde su perfil.'
              }
              actionLabel="Ver directorio de músicos"
              onAction={() => router.push('/(tabs)')}
            />
          }
        />
      ) : (
        <FlatList
          data={myGigsQuery.data?.data ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderMyGig}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void myGigsQuery.refetch()}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="megaphone-outline"
              title="No has publicado huesos"
              description="Cuando necesites un suplente o refuerzo, publícalo aquí en segundos."
              actionLabel="Publicar un hueso"
              onAction={() => router.push('/(tabs)/publish')}
            />
          }
        />
      )}

      <AddReviewModal
        visible={Boolean(reviewTarget)}
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSubmitted={() =>
          setBanner({
            type: 'success',
            text: '¡Gracias! Tu reseña verificada ya está publicada.',
          })
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm + 2,
  },
  title: {
    ...typography.h1,
  },
  subtitle: {
    ...typography.caption,
    marginTop: 2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  bannerText: {
    ...typography.captionStrong,
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  appCard: {
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pay: {
    ...typography.price,
  },
  counterpartyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  counterpartyMeta: {
    flex: 1,
    minWidth: 0,
  },
  counterpartyName: {
    ...typography.captionStrong,
  },
  counterpartySub: {
    ...typography.micro,
    letterSpacing: 0,
  },
  bodyStack: {
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.h3,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    gap: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    ...typography.caption,
    flex: 1,
  },
  noteText: {
    ...typography.caption,
    fontStyle: 'italic',
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  confirmBox: {
    gap: spacing.sm,
  },
  confirmText: {
    ...typography.captionStrong,
  },
  organizerFooter: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  manageHint: {
    ...typography.captionStrong,
  },
  pendingReviewsCard: {
    gap: spacing.xs + 2,
  },
  pendingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
  },
  pendingCtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  pendingCtaText: {
    ...typography.micro,
    letterSpacing: 0,
  },
});
