import { Ionicons } from '@expo/vector-icons';
import type { GigSummaryDto, ListGigsQuery } from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { GigCard } from '../../src/components/GigCard';
import { LocationPickerModal } from '../../src/components/LocationPickerModal';
import { BrandWordmark } from '../../src/components/layout/BrandWordmark';
import { Chip } from '../../src/components/ui/Chip';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { useAuth } from '../../src/lib/auth-context';
import { STATE_ABBR } from '../../src/lib/format';
import {
  useCatalogBootstrapQuery,
  useGigsFeedQuery,
  useMyProfileQuery,
} from '../../src/lib/query-hooks';
import { useTheme } from '../../src/theme/theme-context';
import {
  breakpoints,
  contentWidths,
  radii,
  spacing,
  tabularNums,
  typography,
} from '../../src/theme/tokens';

type FeedGridItem = { type: 'gig'; gig: GigSummaryDto } | { type: 'spacer'; id: string };

export default function HuesosFeedScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const { colors, isDark } = useTheme();
  const isDesktop = width >= breakpoints.desktop;

  const { data: catalogs } = useCatalogBootstrapQuery();
  const myProfileQuery = useMyProfileQuery();

  const [search, setSearch] = useState('');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<number | undefined>(undefined);
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(undefined);
  const [selectedMunicipalityId, setSelectedMunicipalityId] = useState<number | undefined>(
    undefined,
  );
  const [selectedLocationText, setSelectedLocationText] = useState<string | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const hasInitializedLocation = useRef(false);

  const chiapasState = useMemo(
    () => catalogs?.states.find((s) => s.code === 'CHP') ?? catalogs?.states[0],
    [catalogs],
  );

  // Default feed location once hydrated: user's profile state, or Chiapas
  useEffect(() => {
    if (hasInitializedLocation.current || !catalogs) {
      return;
    }
    if (user && myProfileQuery.isLoading) {
      return;
    }
    const profileState = myProfileQuery.data?.location?.state;
    if (profileState) {
      setSelectedStateId(profileState.id);
      setSelectedLocationText(profileState.name);
    } else if (chiapasState) {
      setSelectedStateId(chiapasState.id);
      setSelectedLocationText(chiapasState.name);
    }
    hasInitializedLocation.current = true;
  }, [catalogs, user, myProfileQuery.isLoading, myProfileQuery.data, chiapasState]);

  const filters = useMemo<Partial<ListGigsQuery>>(
    () => ({
      search: search.trim() || undefined,
      urgentOnly: urgentOnly || undefined,
      instrumentId: selectedInstrumentId,
      stateId: selectedStateId,
      municipalityId: selectedMunicipalityId,
      page: 1,
      pageSize: 30,
    }),
    [search, urgentOnly, selectedInstrumentId, selectedStateId, selectedMunicipalityId],
  );

  const { data: gigsData, isLoading, isRefetching, refetch, error } = useGigsFeedQuery(filters);

  const locationPillLabel = useMemo(() => {
    if (selectedLocationText) {
      return selectedLocationText;
    }
    if (!catalogs) {
      return 'Chiapas';
    }
    if (selectedMunicipalityId) {
      const muni = catalogs.municipalities.find((m) => m.id === selectedMunicipalityId);
      if (muni) {
        const st = catalogs.states.find((s) => s.id === muni.stateId);
        return st ? `${muni.name}, ${STATE_ABBR[st.code] ?? st.code}` : muni.name;
      }
    }
    if (selectedStateId) {
      const st = catalogs.states.find((s) => s.id === selectedStateId);
      if (st) {
        return st.name;
      }
    }
    return 'Todo México';
  }, [selectedLocationText, catalogs, selectedStateId, selectedMunicipalityId]);

  const clearFilters = () => {
    setSearch('');
    setUrgentOnly(false);
    setSelectedInstrumentId(undefined);
    setSelectedStateId(undefined);
    setSelectedMunicipalityId(undefined);
    setSelectedLocationText('Todo México');
  };

  const totalCount = gigsData?.pagination.total ?? gigsData?.data.length ?? 0;

  const gridItems = useMemo<FeedGridItem[]>(() => {
    const items = (gigsData?.data ?? []).map<FeedGridItem>((gig) => ({ type: 'gig', gig }));
    if (isDesktop && items.length % 2 === 1) {
      items.push({ type: 'spacer', id: '__spacer__' });
    }
    return items;
  }, [gigsData?.data, isDesktop]);

  const headerBarUsesEspresso = !isDark && !isDesktop;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {!isDesktop ? (
        <View
          style={[
            styles.mobileTopBar,
            {
              backgroundColor: colors.headerBg,
              borderBottomColor: isDark ? colors.border : 'transparent',
            },
          ]}
        >
          <BrandWordmark size="md" onEspressoHeader={headerBarUsesEspresso} />
          <Pressable
            onPress={() => setLocationModalOpen(true)}
            style={[
              styles.mobileLocationPill,
              headerBarUsesEspresso
                ? {
                    backgroundColor: 'rgba(255, 253, 249, 0.12)',
                    borderColor: 'rgba(255, 253, 249, 0.22)',
                  }
                : { backgroundColor: colors.chipBg, borderColor: colors.border },
            ]}
          >
            <Ionicons
              name="location-outline"
              size={14}
              color={headerBarUsesEspresso ? '#E5A03C' : colors.accent}
            />
            <Text
              style={[
                styles.locationPillText,
                { color: headerBarUsesEspresso ? '#FFFDF9' : colors.textPrimary },
              ]}
              numberOfLines={1}
            >
              {locationPillLabel}
            </Text>
            <Ionicons
              name="chevron-down"
              size={14}
              color={headerBarUsesEspresso ? '#D6C8B8' : colors.textSecondary}
            />
          </Pressable>
        </View>
      ) : null}

      <ScreenContainer
        maxWidth={contentWidths.feed}
        edges={isDesktop ? ['top', 'left', 'right'] : ['left', 'right']}
      >
        <View style={styles.container}>
          {isDesktop ? (
            <View style={styles.desktopHeader}>
              <View>
                <Text style={[styles.desktopTitle, { color: colors.textPrimary }]}>
                  Huesos disponibles
                </Text>
                <Text style={[styles.desktopSubtitle, { color: colors.textSecondary }]}>
                  Suplencias urgentes y toquines activos entre músicos
                </Text>
              </View>
              <View
                style={[
                  styles.countPill,
                  { backgroundColor: colors.chipBg, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.countText, tabularNums, { color: colors.accent }]}>
                  {totalCount}
                </Text>
                <Text style={[styles.countLabel, { color: colors.textSecondary }]}>
                  {totalCount === 1 ? 'hueso activo' : 'huesos activos'}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.controls}>
            <View style={isDesktop ? styles.searchLocationRowDesktop : styles.searchRowMobile}>
              <Input
                placeholder="Buscar por título, zona o municipio..."
                value={search}
                onChangeText={setSearch}
                returnKeyType="search"
                containerStyle={styles.flex}
              />
              {isDesktop ? (
                <Pressable
                  onPress={() => setLocationModalOpen(true)}
                  style={[
                    styles.desktopLocationBtn,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="location-outline" size={17} color={colors.accent} />
                  <Text
                    style={[styles.locationPillText, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {locationPillLabel}
                  </Text>
                  <Ionicons name="chevron-down" size={15} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              <Chip
                label="Solo urgentes"
                selected={urgentOnly}
                onPress={() => setUrgentOnly((prev) => !prev)}
              />
              <Chip
                label="Todos los instrumentos"
                selected={selectedInstrumentId === undefined}
                onPress={() => setSelectedInstrumentId(undefined)}
              />
              {catalogs?.instruments.map((inst) => (
                <Chip
                  key={inst.id}
                  label={inst.name}
                  selected={selectedInstrumentId === inst.id}
                  onPress={() =>
                    setSelectedInstrumentId(selectedInstrumentId === inst.id ? undefined : inst.id)
                  }
                />
              ))}
            </ScrollView>
          </View>

          {isLoading ? (
            <View style={[styles.listContent, isDesktop && styles.skeletonGrid]}>
              <View style={isDesktop ? styles.gridItemHalf : undefined}>
                <GigCardSkeleton />
              </View>
              <View style={isDesktop ? styles.gridItemHalf : undefined}>
                <GigCardSkeleton />
              </View>
              <View style={isDesktop ? styles.gridItemHalf : undefined}>
                <GigCardSkeleton />
              </View>
              {isDesktop ? (
                <View style={styles.gridItemHalf}>
                  <GigCardSkeleton />
                </View>
              ) : null}
            </View>
          ) : error ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="No pudimos cargar los huesos"
              description={
                error instanceof Error ? error.message : 'Verifica tu conexión e intenta de nuevo.'
              }
              actionLabel="Reintentar"
              onAction={() => void refetch()}
            />
          ) : (
            <FlatList
              key={isDesktop ? 'grid-2' : 'grid-1'}
              data={gridItems}
              numColumns={isDesktop ? 2 : 1}
              keyExtractor={(item) => (item.type === 'gig' ? item.gig.id : item.id)}
              contentContainerStyle={styles.listContent}
              columnWrapperStyle={isDesktop ? styles.gridRow : undefined}
              refreshControl={
                <RefreshControl
                  refreshing={isRefetching}
                  onRefresh={() => void refetch()}
                  tintColor={colors.accent}
                />
              }
              renderItem={({ item }) => {
                if (item.type === 'spacer') {
                  return <View style={styles.gridCell} />;
                }
                return (
                  <View style={isDesktop ? styles.gridCell : undefined}>
                    <GigCard gig={item.gig} onPress={() => router.push(`/gig/${item.gig.id}`)} />
                  </View>
                );
              }}
              ListEmptyComponent={
                <EmptyState
                  icon="search-outline"
                  title="No hay huesos con esos filtros"
                  description="Prueba cambiando de municipio o buscando en todo México."
                  actionLabel="Ver todo México"
                  onAction={clearFilters}
                />
              }
            />
          )}
        </View>

        <LocationPickerModal
          visible={locationModalOpen}
          onClose={() => setLocationModalOpen(false)}
          mode="filter"
          selectedStateId={selectedStateId}
          selectedMunicipalityId={selectedMunicipalityId}
          defaultStateId={myProfileQuery.data?.location?.state.id ?? chiapasState?.id}
          onSelectLocation={(loc) => {
            setSelectedStateId(loc.stateId);
            setSelectedMunicipalityId(loc.municipalityId);
            if (loc.municipalityName && loc.stateCode) {
              setSelectedLocationText(
                `${loc.municipalityName}, ${STATE_ABBR[loc.stateCode] ?? loc.stateCode}`,
              );
            } else if (loc.stateName) {
              setSelectedLocationText(loc.stateName);
            } else {
              setSelectedLocationText('Todo México');
            }
          }}
        />
      </ScreenContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  mobileTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl + 6,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    gap: spacing.md,
  },
  mobileLocationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
    borderRadius: radii.full,
    borderWidth: 1,
    maxWidth: 200,
  },
  locationPillText: {
    ...typography.captionStrong,
    flexShrink: 1,
  },
  container: {
    flex: 1,
  },
  desktopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  desktopTitle: {
    ...typography.h1,
  },
  desktopSubtitle: {
    ...typography.body,
    marginTop: 2,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  countText: {
    ...typography.captionStrong,
  },
  countLabel: {
    ...typography.caption,
  },
  controls: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  searchLocationRowDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchRowMobile: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  desktopLocationBtn: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    maxWidth: 240,
  },
  chipsRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  gridRow: {
    gap: spacing.lg,
    alignItems: 'stretch',
  },
  gridCell: {
    flex: 1,
  },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridItemHalf: {
    width: '48%',
  },
});
