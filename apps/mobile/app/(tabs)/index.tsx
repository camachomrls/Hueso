import { Ionicons } from '@expo/vector-icons';
import type { ListGigsQuery } from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GigCard } from '../../src/components/GigCard';
import { Button } from '../../src/components/ui/Button';
import { Chip } from '../../src/components/ui/Chip';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { useCatalogBootstrapQuery, useGigsFeedQuery } from '../../src/lib/query-hooks';
import { colors, radii, spacing, typography } from '../../src/theme/tokens';

export default function HuesosFeedScreen() {
  const router = useRouter();
  const { data: catalogs } = useCatalogBootstrapQuery();

  const [search, setSearch] = useState('');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<number | undefined>(undefined);
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(undefined);
  const [selectedMunicipalityId, setSelectedMunicipalityId] = useState<number | undefined>(
    undefined,
  );
  const [locationModalOpen, setLocationModalOpen] = useState(false);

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

  const selectedLocationLabel = useMemo(() => {
    if (!catalogs) {
      return 'Todo México';
    }
    if (selectedMunicipalityId) {
      const muni = catalogs.municipalities.find((m) => m.id === selectedMunicipalityId);
      if (muni) {
        return muni.name;
      }
    }
    if (selectedStateId) {
      const st = catalogs.states.find((s) => s.id === selectedStateId);
      if (st) {
        return st.name;
      }
    }
    return 'Todo México';
  }, [catalogs, selectedStateId, selectedMunicipalityId]);

  const filteredMunicipalities = useMemo(() => {
    if (!catalogs) {
      return [];
    }
    if (!selectedStateId) {
      return catalogs.municipalities;
    }
    return catalogs.municipalities.filter((m) => m.stateId === selectedStateId);
  }, [catalogs, selectedStateId]);

  const clearFilters = () => {
    setSearch('');
    setUrgentOnly(false);
    setSelectedInstrumentId(undefined);
    setSelectedStateId(undefined);
    setSelectedMunicipalityId(undefined);
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Huesos disponibles</Text>
          <Text style={styles.subtitle}>Suplencias y toquines activos</Text>
        </View>
        <Pressable style={styles.locationBtn} onPress={() => setLocationModalOpen(true)}>
          <Ionicons name="location-outline" size={16} color={colors.accentHover} />
          <Text style={styles.locationBtnText} numberOfLines={1}>
            {selectedLocationLabel}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.controls}>
        <Input
          placeholder="Buscar por título, zona o municipio..."
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <Chip
            label="Suplencia urgente"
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
        <View style={styles.listContent}>
          <GigCardSkeleton />
          <GigCardSkeleton />
          <GigCardSkeleton />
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
          data={gigsData?.data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item }) => (
            <GigCard gig={item} onPress={() => router.push(`/gig/${item.id}`)} />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title="No hay huesos con esos filtros"
              description="Prueba quitando algún filtro o publica un hueso nuevo para la comunidad."
              actionLabel="Limpiar filtros"
              onAction={clearFilters}
            />
          }
        />
      )}

      <Modal
        visible={locationModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setLocationModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filtrar por ubicación</Text>
              <Pressable onPress={() => setLocationModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <Text style={styles.modalSectionLabel}>Estado</Text>
              <View style={styles.modalChipsWrap}>
                <Chip
                  label="Todo México"
                  selected={selectedStateId === undefined && selectedMunicipalityId === undefined}
                  onPress={() => {
                    setSelectedStateId(undefined);
                    setSelectedMunicipalityId(undefined);
                  }}
                />
                {catalogs?.states.map((st) => (
                  <Chip
                    key={st.id}
                    label={st.name}
                    selected={selectedStateId === st.id}
                    onPress={() => {
                      setSelectedStateId(st.id);
                      setSelectedMunicipalityId(undefined);
                    }}
                  />
                ))}
              </View>

              <Text style={styles.modalSectionLabel}>Municipio / Ciudad</Text>
              <View style={styles.modalChipsWrap}>
                <Chip
                  label="Cualquier municipio"
                  selected={selectedMunicipalityId === undefined}
                  onPress={() => setSelectedMunicipalityId(undefined)}
                />
                {filteredMunicipalities.map((muni) => (
                  <Chip
                    key={muni.id}
                    label={muni.name}
                    selected={selectedMunicipalityId === muni.id}
                    onPress={() => {
                      setSelectedStateId(muni.stateId);
                      setSelectedMunicipalityId(muni.id);
                    }}
                  />
                ))}
              </View>
            </ScrollView>

            <Button title="Aplicar ubicación" onPress={() => setLocationModalOpen(false)} />
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
    maxWidth: 175,
  },
  locationBtnText: {
    ...typography.captionStrong,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  controls: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  chipsRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '82%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  modalBody: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  modalSectionLabel: {
    ...typography.captionStrong,
    color: colors.accentHover,
  },
  modalChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
