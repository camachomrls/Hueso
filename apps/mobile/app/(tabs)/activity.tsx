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
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../src/theme/tokens';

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
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState<ActivityTab>('applications');

  const myAppsQuery = useMyApplicationsQuery({ page: 1, pageSize: 30 });
  const myGigsQuery = useMyGigsQuery({ page: 1, pageSize: 30 });
  const withdrawMutation = useWithdrawApplicationMutation();

  const renderMyApplication = ({ item }: { item: MyApplicationDto }) => (
    <Card onPress={() => router.push(`/gig/${item.gigId}`)}>
      <View style={styles.rowBetween}>
        <Badge label={APPLICATION_STATUS_LABELS[item.status]} tone={applicationTone(item.status)} />
        <Text style={[styles.pay, { color: colors.accent }]}>
          {formatMxn(item.gig.estimatedPayMxn)}
        </Text>
      </View>

      <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{item.gig.title}</Text>
      <Text style={[styles.meta, tabularNums, { color: colors.textSecondary }]}>
        {formatGigDate(item.gig.eventDate)} · {item.gig.startTime} – {item.gig.endTime} ·{' '}
        {item.gig.municipality.name}
      </Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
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

  const isLoading = activeTab === 'applications' ? myAppsQuery.isLoading : myGigsQuery.isLoading;
  const isRefetching =
    activeTab === 'applications' ? myAppsQuery.isRefetching : myGigsQuery.isRefetching;

  return (
    <ScreenContainer maxWidth={contentWidths.detail}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Mi actividad</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Seguimiento de tus postulaciones y huesos publicados
          </Text>
        </View>

        <View
          style={[styles.segmented, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Pressable
            onPress={() => setActiveTab('applications')}
            style={[
              styles.segmentBtn,
              activeTab === 'applications' && { backgroundColor: colors.accentMuted },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: activeTab === 'applications' ? colors.accent : colors.textSecondary },
              ]}
            >
              Mis postulaciones
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('gigs')}
            style={[
              styles.segmentBtn,
              activeTab === 'gigs' && { backgroundColor: colors.accentMuted },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: activeTab === 'gigs' ? colors.accent : colors.textSecondary },
              ]}
            >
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
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  title: {
    ...typography.h1,
  },
  subtitle: {
    ...typography.caption,
    marginTop: 2,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  segmentText: {
    ...typography.captionStrong,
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
    gap: spacing.sm,
  },
  pay: {
    ...typography.price,
  },
  cardTitle: {
    ...typography.h3,
  },
  meta: {
    ...typography.caption,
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
});
