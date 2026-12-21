import { Ionicons } from '@expo/vector-icons';
import {
  PROFICIENCY_LEVELS,
  PROFICIENCY_LEVEL_LABELS,
  type GigSummaryDto,
  type ListGigsQuery,
  type ListMusiciansQuery,
  type MusicianDirectoryCardDto,
  type MusicianSortOption,
  type ProficiencyLevel,
} from '@hueso/shared';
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
import { MusicianCard } from '../../src/components/MusicianCard';
import { BrandWordmark } from '../../src/components/layout/BrandWordmark';
import { Chip } from '../../src/components/ui/Chip';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { SegmentedControl } from '../../src/components/ui/SegmentedControl';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { useAuth } from '../../src/lib/auth-context';
import { STATE_ABBR } from '../../src/lib/format';
import {
  useCatalogBootstrapQuery,
  useGigsFeedQuery,
  useMusiciansDirectoryQuery,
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

type ExploreTab = 'gigs' | 'musicians';
type FilterTray = 'instrument' | 'genre' | 'level' | null;

type FeedGridItem = { type: 'gig'; gig: GigSummaryDto } | { type: 'spacer'; id: string };
type MusicianGridItem =
  { type: 'musician'; musician: MusicianDirectoryCardDto } | { type: 'spacer'; id: string };

export default function ExploreScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const isDesktop = width >= breakpoints.desktop;

  const { data: catalogs } = useCatalogBootstrapQuery();
  const myProfileQuery = useMyProfileQuery();

  const [exploreTab, setExploreTab] = useState<ExploreTab>('gigs');

  // Shared location filter
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(undefined);
  const [selectedMunicipalityId, setSelectedMunicipalityId] = useState<number | undefined>(
    undefined,
  );
  const [selectedLocationText, setSelectedLocationText] = useState<string | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  // Gig feed filters
  const [gigSearch, setGigSearch] = useState('');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [gigInstrumentId, setGigInstrumentId] = useState<number | undefined>(undefined);

  // Musician directory filters
  const [musicianSearch, setMusicianSearch] = useState('');
  const [debouncedMusicianSearch, setDebouncedMusicianSearch] = useState('');
  const [musicianInstrumentId, setMusicianInstrumentId] = useState<number | undefined>(undefined);
  const [musicianGenreId, setMusicianGenreId] = useState<number | undefined>(undefined);
  const [musicianLevel, setMusicianLevel] = useState<ProficiencyLevel | undefined>(undefined);
  const [musicianSort, setMusicianSort] = useState<MusicianSortOption>('recent');
  const [openTray, setOpenTray] = useState<FilterTray>(null);

  const hasInitializedLocation = useRef(false);

  const chiapasState = useMemo(
    () => catalogs?.states.find((s) => s.code === 'CHP') ?? catalogs?.states[0],
    [catalogs],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedMusicianSearch(musicianSearch.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [musicianSearch]);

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

  const gigFilters = useMemo<Partial<ListGigsQuery>>(
    () => ({
      search: gigSearch.trim() || undefined,
      urgentOnly: urgentOnly || undefined,
      instrumentId: gigInstrumentId,
      stateId: selectedStateId,
      municipalityId: selectedMunicipalityId,
      page: 1,
      pageSize: 30,
    }),
    [gigSearch, urgentOnly, gigInstrumentId, selectedStateId, selectedMunicipalityId],
  );

  const musicianFilters = useMemo<Partial<ListMusiciansQuery>>(
    () => ({
      q: debouncedMusicianSearch || undefined,
      instrumentId: musicianInstrumentId,
      genreId: musicianGenreId,
      proficiencyLevel: musicianLevel,
      stateId: selectedStateId,
      municipalityId: selectedMunicipalityId,
      sort: musicianSort,
      page: 1,
      pageSize: 30,
    }),
    [
      debouncedMusicianSearch,
      musicianInstrumentId,
      musicianGenreId,
      musicianLevel,
      musicianSort,
      selectedStateId,
      selectedMunicipalityId,
    ],
  );

  const gigsQuery = useGigsFeedQuery(gigFilters);
  const musiciansQuery = useMusiciansDirectoryQuery(musicianFilters, exploreTab === 'musicians');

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

  const clearGigFilters = () => {
    setGigSearch('');
    setUrgentOnly(false);
    setGigInstrumentId(undefined);
    setSelectedStateId(undefined);
    setSelectedMunicipalityId(undefined);
    setSelectedLocationText('Todo México');
  };

  const clearMusicianFilters = () => {
    setMusicianSearch('');
    setDebouncedMusicianSearch('');
    setMusicianInstrumentId(undefined);
    setMusicianGenreId(undefined);
    setMusicianLevel(undefined);
    setMusicianSort('recent');
    setSelectedStateId(undefined);
    setSelectedMunicipalityId(undefined);
    setSelectedLocationText('Todo México');
    setOpenTray(null);
  };

  const activeCount =
    exploreTab === 'gigs'
      ? (gigsQuery.data?.pagination.total ?? gigsQuery.data?.data.length ?? 0)
      : (musiciansQuery.data?.pagination.total ?? musiciansQuery.data?.data.length ?? 0);

  const gigGridItems = useMemo<FeedGridItem[]>(() => {
    const items = (gigsQuery.data?.data ?? []).map<FeedGridItem>((gig) => ({ type: 'gig', gig }));
    if (isDesktop && items.length % 2 === 1) {
      items.push({ type: 'spacer', id: '__spacer__' });
    }
    return items;
  }, [gigsQuery.data?.data, isDesktop]);

  const musicianGridItems = useMemo<MusicianGridItem[]>(() => {
    const items = (musiciansQuery.data?.data ?? []).map<MusicianGridItem>((musician) => ({
      type: 'musician',
      musician,
    }));
    if (isDesktop && items.length % 2 === 1) {
      items.push({ type: 'spacer', id: '__spacer__' });
    }
    return items;
  }, [musiciansQuery.data?.data, isDesktop]);

  const selectedMusicianInstrumentName = catalogs?.instruments.find(
    (i) => i.id === musicianInstrumentId,
  )?.name;
  const selectedMusicianGenreName = catalogs?.genres.find((g) => g.id === musicianGenreId)?.name;

  const toggleTray = (tray: FilterTray) => {
    setOpenTray((prev) => (prev === tray ? null : tray));
  };

  const renderSkeletonGrid = () => (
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
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {!isDesktop ? (
        <View style={[styles.mobileTopBar, { backgroundColor: colors.bg }]}>
          <BrandWordmark size="md" />
          <Pressable
            onPress={() => setLocationModalOpen(true)}
            accessibilityLabel={`Cambiar ubicación: ${locationPillLabel}`}
            style={[
              styles.mobileLocationPill,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="location-outline" size={14} color={colors.accent} />
            <Text
              style={[styles.locationPillText, { color: colors.textPrimary }]}
              numberOfLines={1}
            >
              {locationPillLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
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
                  {exploreTab === 'gigs' ? 'Huesos disponibles' : 'Directorio de músicos'}
                </Text>
                <Text style={[styles.desktopSubtitle, { color: colors.textSecondary }]}>
                  {exploreTab === 'gigs'
                    ? 'Suplencias urgentes y toquines activos entre músicos'
                    : 'Encuentra músicos verificados por instrumento, género y municipio'}
                </Text>
              </View>
              <View
                style={[
                  styles.countPill,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.countText, tabularNums, { color: colors.accent }]}>
                  {activeCount}
                </Text>
                <Text style={[styles.countLabel, { color: colors.textSecondary }]}>
                  {exploreTab === 'gigs'
                    ? activeCount === 1
                      ? 'hueso activo'
                      : 'huesos activos'
                    : activeCount === 1
                      ? 'músico'
                      : 'músicos'}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.controls}>
            <SegmentedControl
              options={[
                { key: 'gigs', label: 'Huesos' },
                { key: 'musicians', label: 'Músicos' },
              ]}
              value={exploreTab}
              onChange={(next) => {
                setExploreTab(next);
                setOpenTray(null);
              }}
              style={isDesktop ? styles.desktopSwitcher : undefined}
            />

            {exploreTab === 'gigs' ? (
              <>
                <View style={isDesktop ? styles.searchLocationRowDesktop : styles.searchRowMobile}>
                  <Input
                    placeholder="Buscar instrumento, municipio o género..."
                    leftIcon="search-outline"
                    leftIconColor={colors.textMuted}
                    value={gigSearch}
                    onChangeText={setGigSearch}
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
                  <Pressable
                    onPress={() => setUrgentOnly((prev) => !prev)}
                    style={[
                      styles.urgentFilterChip,
                      urgentOnly
                        ? { backgroundColor: colors.accent, borderColor: colors.accent }
                        : { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View
                      style={[
                        styles.urgentDot,
                        { backgroundColor: urgentOnly ? colors.accentText : colors.urgent },
                      ]}
                    />
                    <Text
                      style={[
                        styles.urgentFilterText,
                        { color: urgentOnly ? colors.accentText : colors.textPrimary },
                      ]}
                    >
                      Urgentes
                    </Text>
                  </Pressable>
                  <Chip
                    label="Todos"
                    selected={gigInstrumentId === undefined}
                    onPress={() => setGigInstrumentId(undefined)}
                  />
                  {catalogs?.instruments.map((inst) => (
                    <Chip
                      key={inst.id}
                      label={inst.name}
                      selected={gigInstrumentId === inst.id}
                      onPress={() =>
                        setGigInstrumentId(gigInstrumentId === inst.id ? undefined : inst.id)
                      }
                    />
                  ))}
                </ScrollView>
              </>
            ) : (
              <>
                <View style={isDesktop ? styles.searchLocationRowDesktop : styles.searchRowMobile}>
                  <Input
                    placeholder="Buscar músico, instrumento, bio o municipio..."
                    leftIcon="search-outline"
                    leftIconColor={colors.textMuted}
                    value={musicianSearch}
                    onChangeText={setMusicianSearch}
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
                    label={selectedMusicianInstrumentName ?? 'Instrumento ▾'}
                    selected={musicianInstrumentId !== undefined || openTray === 'instrument'}
                    onPress={() => toggleTray('instrument')}
                  />
                  <Chip
                    label={
                      selectedMunicipalityId || selectedStateId ? locationPillLabel : 'Municipio ▾'
                    }
                    selected={Boolean(selectedMunicipalityId || selectedStateId)}
                    onPress={() => setLocationModalOpen(true)}
                  />
                  <Chip
                    label={selectedMusicianGenreName ?? 'Género ▾'}
                    selected={musicianGenreId !== undefined || openTray === 'genre'}
                    onPress={() => toggleTray('genre')}
                  />
                  <Chip
                    label={musicianLevel ? PROFICIENCY_LEVEL_LABELS[musicianLevel] : 'Nivel ▾'}
                    selected={musicianLevel !== undefined || openTray === 'level'}
                    onPress={() => toggleTray('level')}
                  />
                  <Chip
                    label="Mejor calificados"
                    selected={musicianSort === 'rating'}
                    onPress={() =>
                      setMusicianSort((prev) => (prev === 'rating' ? 'recent' : 'rating'))
                    }
                  />
                  {musicianInstrumentId ||
                  musicianGenreId ||
                  musicianLevel ||
                  debouncedMusicianSearch ? (
                    <Chip label="Limpiar filtros" onPress={clearMusicianFilters} />
                  ) : null}
                </ScrollView>

                {openTray === 'instrument' ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={[
                      styles.trayRow,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
                    ]}
                  >
                    <Chip
                      label="Todos"
                      selected={musicianInstrumentId === undefined}
                      onPress={() => {
                        setMusicianInstrumentId(undefined);
                        setOpenTray(null);
                      }}
                    />
                    {catalogs?.instruments.map((inst) => (
                      <Chip
                        key={inst.id}
                        label={inst.name}
                        selected={musicianInstrumentId === inst.id}
                        onPress={() => {
                          setMusicianInstrumentId(
                            musicianInstrumentId === inst.id ? undefined : inst.id,
                          );
                          setOpenTray(null);
                        }}
                      />
                    ))}
                  </ScrollView>
                ) : null}

                {openTray === 'genre' ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={[
                      styles.trayRow,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
                    ]}
                  >
                    <Chip
                      label="Todos"
                      selected={musicianGenreId === undefined}
                      onPress={() => {
                        setMusicianGenreId(undefined);
                        setOpenTray(null);
                      }}
                    />
                    {catalogs?.genres.map((genre) => (
                      <Chip
                        key={genre.id}
                        label={genre.name}
                        selected={musicianGenreId === genre.id}
                        onPress={() => {
                          setMusicianGenreId(musicianGenreId === genre.id ? undefined : genre.id);
                          setOpenTray(null);
                        }}
                      />
                    ))}
                  </ScrollView>
                ) : null}

                {openTray === 'level' ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={[
                      styles.trayRow,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
                    ]}
                  >
                    <Chip
                      label="Todos"
                      selected={musicianLevel === undefined}
                      onPress={() => {
                        setMusicianLevel(undefined);
                        setOpenTray(null);
                      }}
                    />
                    {PROFICIENCY_LEVELS.map((lvl) => (
                      <Chip
                        key={lvl}
                        label={PROFICIENCY_LEVEL_LABELS[lvl]}
                        selected={musicianLevel === lvl}
                        onPress={() => {
                          setMusicianLevel(musicianLevel === lvl ? undefined : lvl);
                          setOpenTray(null);
                        }}
                      />
                    ))}
                  </ScrollView>
                ) : null}
              </>
            )}
          </View>

          {exploreTab === 'gigs' ? (
            gigsQuery.isLoading ? (
              renderSkeletonGrid()
            ) : gigsQuery.error ? (
              <EmptyState
                icon="cloud-offline-outline"
                title="No pudimos cargar los huesos"
                description={
                  gigsQuery.error instanceof Error
                    ? gigsQuery.error.message
                    : 'Verifica tu conexión e intenta de nuevo.'
                }
                actionLabel="Reintentar"
                onAction={() => void gigsQuery.refetch()}
              />
            ) : (
              <FlatList
                key={isDesktop ? 'gigs-grid-2' : 'gigs-grid-1'}
                data={gigGridItems}
                numColumns={isDesktop ? 2 : 1}
                keyExtractor={(item) => (item.type === 'gig' ? item.gig.id : item.id)}
                contentContainerStyle={styles.listContent}
                columnWrapperStyle={isDesktop ? styles.gridRow : undefined}
                refreshControl={
                  <RefreshControl
                    refreshing={gigsQuery.isRefetching}
                    onRefresh={() => void gigsQuery.refetch()}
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
                    onAction={clearGigFilters}
                  />
                }
              />
            )
          ) : musiciansQuery.isLoading ? (
            renderSkeletonGrid()
          ) : musiciansQuery.error ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="No pudimos cargar el directorio"
              description={
                musiciansQuery.error instanceof Error
                  ? musiciansQuery.error.message
                  : 'Verifica tu conexión e intenta de nuevo.'
              }
              actionLabel="Reintentar"
              onAction={() => void musiciansQuery.refetch()}
            />
          ) : (
            <FlatList
              key={isDesktop ? 'musicians-grid-2' : 'musicians-grid-1'}
              data={musicianGridItems}
              numColumns={isDesktop ? 2 : 1}
              keyExtractor={(item) => (item.type === 'musician' ? item.musician.userId : item.id)}
              contentContainerStyle={styles.listContent}
              columnWrapperStyle={isDesktop ? styles.gridRow : undefined}
              refreshControl={
                <RefreshControl
                  refreshing={musiciansQuery.isRefetching}
                  onRefresh={() => void musiciansQuery.refetch()}
                  tintColor={colors.accent}
                />
              }
              renderItem={({ item }) => {
                if (item.type === 'spacer') {
                  return <View style={styles.gridCell} />;
                }
                return (
                  <View style={isDesktop ? styles.gridCell : undefined}>
                    <MusicianCard
                      musician={item.musician}
                      onPress={() => router.push(`/musician/${item.musician.userId}`)}
                    />
                  </View>
                );
              }}
              ListEmptyComponent={
                <EmptyState
                  icon="people-outline"
                  title="No hay músicos con esos filtros"
                  description="Prueba limpiando los filtros o ampliando tu búsqueda a todo México."
                  actionLabel="Limpiar filtros"
                  onAction={clearMusicianFilters}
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
    paddingBottom: spacing.xs,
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
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  desktopSwitcher: {
    maxWidth: 320,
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
    minHeight: 48,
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
    alignItems: 'center',
  },
  urgentFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  urgentDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  urgentFilterText: {
    ...typography.captionStrong,
  },
  trayRow: {
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  gridRow: {
    gap: spacing.md,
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
