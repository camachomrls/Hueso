import {
  APPLICATION_STATUS_LABELS,
  GIG_STATUS_LABELS,
  type MyApplicationDto,
  type MyGigSummaryDto,
} from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { GigCard } from '../../src/components/GigCard';
import { Badge, type BadgeTone } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { formatGigDate, formatMxn, openExternalUrl } from '../../src/lib/format';
import {
  useMyApplicationsQuery,
  useMyGigsQuery,
  useWithdrawApplicationMutation,
} from '../../src/lib/query-hooks';
import { colors, radii, spacing, typography } from '../../src/theme/tokens';

type ActivityTab = 'applications' | 'gigs';

function applicationTone(status: MyApplicationDto['status']): BadgeTone {
  switch (status) {
    case 'ACCEPTED':
      return 'success';
    case 'PENDING':
      return 'accent';
    case 'REJECTED':
    case 'REVOKED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export default function ActivityScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActivityTab>('applications');

  const myAppsQuery = useMyApplicationsQuery({ page: 1, pageSize: 30 });
  const myGigsQuery = useMyGigsQuery({ page: 1, pageSize: 30 });
  const withdrawMutation = useWithdrawApplicationMutation();

  const renderMyApplication = ({ item }: { item: MyApplicationDto }) => (
    <Card onPress={() => router.push(`/gig/${item.gigId}`)}>
      <View style={styles.rowBetween}>
        <Badge label={APPLICATION_STATUS_LABELS[item.status]} tone={applicationTone(item.status)} />
        <Text style={styles.pay}>{formatMxn(item.gig.estimatedPayMxn)}</Text>
      </View>

      <Text style={styles.cardTitle}>{item.gig.title}</Text>
      <Text style={styles.meta}>
        {formatGigDate(item.gig.eventDate)} · {item.gig.startTime} – {item.gig.endTime} ·{' '}
        {item.gig.municipality.name}
      </Text>
      <Text style={styles.meta}>
        Organiza: {item.gig.organizerDisplayName} · Estado del hueso:{' '}
        {GIG_STATUS_LABELS[item.gig.status]}
      </Text>

      {item.whatsappHandoff ? (
        <Button
          title={`Abrir WhatsApp (${item.whatsappHandoff.targetName})`}
          variant="whatsapp"
          icon="logo-whatsapp"
          onPress={() => void openExternalUrl(item.whatsappHandoff!.url)}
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
    </Card>
  );

  const renderMyGig = ({ item }: { item: MyGigSummaryDto }) => (
    <GigCard
      gig={item}
      onPress={() => router.push(`/gig/${item.id}`)}
      extraFooter={
        <View style={styles.organizerFooter}>
          <Badge
            label={`${item.pendingCount} ${item.pendingCount === 1 ? 'postulante pendiente' : 'postulantes pendientes'}`}
            tone={item.pendingCount > 0 ? 'accent' : 'neutral'}
          />
          <Text style={styles.manageHint}>Gestionar →</Text>
        </View>
      }
    />
  );

  const isLoading = activeTab === 'applications' ? myAppsQuery.isLoading : myGigsQuery.isLoading;
  const isRefetching =
    activeTab === 'applications' ? myAppsQuery.isRefetching : myGigsQuery.isRefetching;

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={styles.title}>Mi actividad</Text>
        <View style={styles.segmented}>
          <Pressable
            onPress={() => setActiveTab('applications')}
            style={[styles.segmentBtn, activeTab === 'applications' && styles.segmentActive]}
          >
            <Text
              style={[styles.segmentText, activeTab === 'applications' && styles.segmentTextActive]}
            >
              Mis postulaciones
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('gigs')}
            style={[styles.segmentBtn, activeTab === 'gigs' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, activeTab === 'gigs' && styles.segmentTextActive]}>
              Mis huesos
            </Text>
          </Pressable>
        </View>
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
              icon="hand-left-outline"
              title="Aún no tienes postulaciones"
              description="Explora el feed de Huesos y postúlate con un toque."
              actionLabel="Explorar huesos"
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
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  segmentText: {
    ...typography.captionStrong,
    color: colors.textMuted,
  },
  segmentTextActive: {
    color: colors.accentHover,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pay: {
    ...typography.h3,
    color: colors.accentHover,
  },
  cardTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  organizerFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  manageHint: {
    ...typography.captionStrong,
    color: colors.accentHover,
  },
});
