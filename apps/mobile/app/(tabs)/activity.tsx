import { Ionicons } from '@expo/vector-icons';
import { type MyApplicationDto, type MyGigSummaryDto } from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { GigCard } from '../../src/components/GigCard';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { SegmentedControl } from '../../src/components/ui/SegmentedControl';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import {
  formatGigDate,
  formatMunicipalityShort,
  formatMxn,
  openExternalUrl,
} from '../../src/lib/format';
import {
  useMyApplicationsQuery,
  useMyGigsQuery,
  useWithdrawApplicationMutation,
} from '../../src/lib/query-hooks';
import { getApplicationStatusPresentation } from '../../src/lib/status-ui';
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../src/theme/tokens';

type ActivityTab = 'applications' | 'gigs';

export default function ActivityScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState<ActivityTab>('applications');

  const myAppsQuery = useMyApplicationsQuery({ page: 1, pageSize: 30 });
  const myGigsQuery = useMyGigsQuery({ page: 1, pageSize: 30 });
  const withdrawMutation = useWithdrawApplicationMutation();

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

  const isLoading = activeTab === 'applications' ? myAppsQuery.isLoading : myGigsQuery.isLoading;
  const isRefetching =
    activeTab === 'applications' ? myAppsQuery.isRefetching : myGigsQuery.isRefetching;

  return (
    <ScreenContainer maxWidth={contentWidths.detail}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Mi actividad</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Tus postulaciones y huesos publicados
          </Text>
        </View>

        <SegmentedControl
          options={[
            { key: 'applications', label: 'Mis postulaciones', activeTone: 'emerald' },
            { key: 'gigs', label: 'Mis huesos', activeTone: 'accent' },
          ]}
          value={activeTab}
          onChange={setActiveTab}
        />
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
