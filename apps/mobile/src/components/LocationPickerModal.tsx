import { Ionicons } from '@expo/vector-icons';
import type { MunicipalityDto, StateDto } from '@hueso/shared';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { STATE_ABBR } from '../lib/format';
import { useCatalogBootstrapQuery, useLocationsQuery } from '../lib/query-hooks';
import { useTheme } from '../theme/theme-context';
import { radii, spacing, typography } from '../theme/tokens';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { Input } from './ui/Input';

export interface SelectedLocationValue {
  stateId?: number;
  stateName?: string;
  stateCode?: string;
  municipalityId?: number;
  municipalityName?: string;
}

interface LocationPickerModalProps {
  visible: boolean;
  onClose: () => void;
  mode: 'filter' | 'select';
  title?: string;
  selectedStateId?: number;
  selectedMunicipalityId?: number;
  defaultStateId?: number;
  onSelectLocation: (location: SelectedLocationValue) => void;
}

export function LocationPickerModal({
  visible,
  onClose,
  mode,
  title = mode === 'filter' ? 'Filtrar por ubicación' : 'Selecciona municipio',
  selectedStateId,
  selectedMunicipalityId,
  defaultStateId,
  onSelectLocation,
}: LocationPickerModalProps) {
  const { colors } = useTheme();
  const { data: catalogs } = useCatalogBootstrapQuery();

  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [browsingStateId, setBrowsingStateId] = useState<number | undefined>(undefined);
  const [userPickedStateManually, setUserPickedStateManually] = useState(false);

  const chiapasStateId = useMemo(
    () => catalogs?.states.find((s) => s.code === 'CHP')?.id ?? catalogs?.states[0]?.id,
    [catalogs],
  );

  useEffect(() => {
    if (!visible) {
      return;
    }
    setSearchText('');
    setDebouncedSearch('');
    setUserPickedStateManually(false);
    setBrowsingStateId(selectedStateId ?? defaultStateId ?? chiapasStateId);
  }, [visible, selectedStateId, defaultStateId, chiapasStateId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [searchText]);

  const effectiveQueryStateId =
    debouncedSearch.length > 0 && !userPickedStateManually ? undefined : browsingStateId;

  const locationsQuery = useLocationsQuery(
    {
      stateId: effectiveQueryStateId,
      search: debouncedSearch || undefined,
      limit: effectiveQueryStateId ? 600 : 120,
    },
    visible,
  );

  const stateById = useMemo(() => {
    const map = new Map<number, StateDto>();
    for (const s of catalogs?.states ?? []) {
      map.set(s.id, s);
    }
    return map;
  }, [catalogs]);

  const activeBrowsingState = browsingStateId ? stateById.get(browsingStateId) : undefined;

  const municipalities = useMemo(() => {
    if (locationsQuery.data?.municipalities) {
      return locationsQuery.data.municipalities;
    }
    // Instant local fallback for Chiapas before query resolves
    if (!debouncedSearch && catalogs && browsingStateId === chiapasStateId) {
      return catalogs.municipalities;
    }
    return [];
  }, [locationsQuery.data, debouncedSearch, catalogs, browsingStateId, chiapasStateId]);

  const handleSelectMunicipality = (muni: MunicipalityDto) => {
    const state = stateById.get(muni.stateId);
    onSelectLocation({
      stateId: muni.stateId,
      stateName: state?.name,
      stateCode: state?.code,
      municipalityId: muni.id,
      municipalityName: muni.name,
    });
    onClose();
  };

  const handleSelectWholeState = (state: StateDto) => {
    onSelectLocation({
      stateId: state.id,
      stateName: state.name,
      stateCode: state.code,
      municipalityId: undefined,
      municipalityName: undefined,
    });
    onClose();
  };

  const handleClearAll = () => {
    onSelectLocation({});
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                2,478 municipios INEGI · Búsqueda por nombre o apodo
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.chipBg, borderColor: colors.border },
              ]}
            >
              <Ionicons name="close" size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <Input
            placeholder="Buscar municipio o apodo (ej. Coita, San Cris, Tuxtla)..."
            value={searchText}
            onChangeText={setSearchText}
            autoCorrect={false}
          />

          <View style={styles.statesRowWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.statesRow}
            >
              <Chip
                label="Todo México"
                selected={browsingStateId === undefined}
                onPress={() => {
                  setUserPickedStateManually(true);
                  setBrowsingStateId(undefined);
                }}
              />
              {(catalogs?.states ?? []).map((st) => (
                <Chip
                  key={st.id}
                  label={st.name}
                  selected={browsingStateId === st.id}
                  onPress={() => {
                    setUserPickedStateManually(true);
                    setBrowsingStateId(st.id);
                  }}
                />
              ))}
            </ScrollView>
          </View>

          {mode === 'filter' ? (
            <View style={styles.quickFilterActions}>
              <Button
                title="Todo México (sin filtro)"
                variant="secondary"
                icon="globe-outline"
                onPress={handleClearAll}
                style={styles.quickBtn}
              />
              {activeBrowsingState ? (
                <Button
                  title={`Todo ${activeBrowsingState.name}`}
                  variant="secondary"
                  icon="map-outline"
                  onPress={() => handleSelectWholeState(activeBrowsingState)}
                  style={styles.quickBtn}
                />
              ) : null}
            </View>
          ) : null}

          <View style={styles.listContainer}>
            {locationsQuery.isLoading && municipalities.length === 0 ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                  Buscando municipios...
                </Text>
              </View>
            ) : municipalities.length === 0 ? (
              <View style={styles.loadingState}>
                <Ionicons name="search-outline" size={24} color={colors.textMuted} />
                <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                  No encontramos coincidencias para &ldquo;{debouncedSearch}&rdquo;.
                </Text>
              </View>
            ) : (
              <FlatList
                data={municipalities}
                keyExtractor={(item) => String(item.id)}
                keyboardShouldPersistTaps="handled"
                ItemSeparatorComponent={() => (
                  <View style={[styles.separator, { backgroundColor: colors.border }]} />
                )}
                renderItem={({ item }) => {
                  const state = stateById.get(item.stateId);
                  const abbr = state ? (STATE_ABBR[state.code] ?? state.code) : '';
                  const isSelected = selectedMunicipalityId === item.id;

                  return (
                    <Pressable
                      onPress={() => handleSelectMunicipality(item)}
                      style={({ pressed }) => [
                        styles.row,
                        isSelected && { backgroundColor: colors.accentMuted },
                        pressed && { backgroundColor: colors.surfaceElevated },
                      ]}
                    >
                      <View style={styles.rowTextWrap}>
                        <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                          {item.name}
                          {abbr ? (
                            <Text style={{ color: colors.textSecondary }}> · {abbr}</Text>
                          ) : null}
                        </Text>
                        {item.searchAliases ? (
                          <Text style={[styles.rowAlias, { color: colors.textMuted }]}>
                            También: {item.searchAliases}
                          </Text>
                        ) : null}
                      </View>
                      {isSelected ? (
                        <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                      ) : (
                        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                      )}
                    </Pressable>
                  );
                }}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.h2,
  },
  subtitle: {
    ...typography.caption,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statesRowWrap: {
    maxHeight: 40,
  },
  statesRow: {
    gap: spacing.xs,
    alignItems: 'center',
  },
  quickFilterActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  quickBtn: {
    flex: 1,
    minHeight: 42,
  },
  listContainer: {
    minHeight: 260,
    maxHeight: 380,
  },
  loadingState: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.caption,
    textAlign: 'center',
  },
  separator: {
    height: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    gap: spacing.sm,
  },
  rowTextWrap: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...typography.bodyMedium,
  },
  rowAlias: {
    ...typography.micro,
    letterSpacing: 0,
  },
});
