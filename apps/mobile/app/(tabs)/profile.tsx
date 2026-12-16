import { Ionicons } from '@expo/vector-icons';
import {
  PORTFOLIO_PLATFORMS,
  PORTFOLIO_PLATFORM_LABELS,
  PROFICIENCY_LEVELS,
  PROFICIENCY_LEVEL_LABELS,
  createBlockedDateRequestSchema,
  updateMyProfileRequestSchema,
  updateWeeklyAvailabilityRequestSchema,
  type PortfolioPlatform,
  type ProficiencyLevel,
  type WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { LocationPickerModal } from '../../src/components/LocationPickerModal';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Chip } from '../../src/components/ui/Chip';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { formatMunicipalityShort, getTomorrowIsoDate } from '../../src/lib/format';
import {
  useBlockedDatesQuery,
  useCatalogBootstrapQuery,
  useCreateBlockedDateMutation,
  useDeleteBlockedDateMutation,
  useMyProfileQuery,
  useUpdateMyProfileMutation,
  useUpdateWeeklyAvailabilityMutation,
} from '../../src/lib/query-hooks';
import { useTheme, type ThemeMode } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../src/theme/tokens';

const WEEKDAY_NAMES: Record<number, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'system', label: 'Sistema' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'light', label: 'Claro' },
];

interface EditableInstrument {
  instrumentId: number;
  proficiencyLevel: ProficiencyLevel;
  isPrimary: boolean;
}

interface EditablePortfolioLink {
  platform: PortfolioPlatform;
  label: string;
  url: string;
}

function buildDefaultWeeklySlots(): WeeklyAvailabilitySlotDto[] {
  return [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: '18:00',
    endTime: '23:30',
    isAvailable: dayOfWeek >= 5,
  }));
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { colors, mode, setMode } = useTheme();
  const { data: catalogs } = useCatalogBootstrapQuery();
  const myProfileQuery = useMyProfileQuery();
  const blockedDatesQuery = useBlockedDatesQuery();

  const updateProfileMutation = useUpdateMyProfileMutation();
  const updateWeeklyMutation = useUpdateWeeklyAvailabilityMutation();
  const createBlockedMutation = useCreateBlockedDateMutation();
  const deleteBlockedMutation = useDeleteBlockedDateMutation();

  const [displayName, setDisplayName] = useState('');
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(undefined);
  const [municipalityId, setMunicipalityId] = useState<number | undefined>(undefined);
  const [locationLabel, setLocationLabel] = useState('');
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const [bio, setBio] = useState('');
  const [yearsExperience, setYearsExperience] = useState('0');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [ownsInstrument, setOwnsInstrument] = useState(true);
  const [ownsTransportation, setOwnsTransportation] = useState(false);
  const [instruments, setInstruments] = useState<EditableInstrument[]>([]);
  const [genreIds, setGenreIds] = useState<number[]>([]);
  const [portfolioLinks, setPortfolioLinks] = useState<EditablePortfolioLink[]>([]);
  const [weeklySlots, setWeeklySlots] =
    useState<WeeklyAvailabilitySlotDto[]>(buildDefaultWeeklySlots());

  const [newLinkPlatform, setNewLinkPlatform] = useState<PortfolioPlatform>('YOUTUBE');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  const [blockDate, setBlockDate] = useState(getTomorrowIsoDate());
  const [blockStart, setBlockStart] = useState('16:00');
  const [blockEnd, setBlockEnd] = useState('22:00');
  const [blockReason, setBlockReason] = useState('');

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const profile = myProfileQuery.data;
    if (!profile) {
      return;
    }
    setDisplayName(profile.displayName);
    if (profile.location) {
      setSelectedStateId(profile.location.state.id);
      setMunicipalityId(profile.location.municipality.id);
      setLocationLabel(
        formatMunicipalityShort(profile.location.municipality.name, profile.location.state.code),
      );
    } else if (catalogs) {
      const defaultState = catalogs.states.find((s) => s.code === 'CHP') ?? catalogs.states[0];
      const defaultMuni = defaultState
        ? catalogs.municipalities.find((m) => m.stateId === defaultState.id)
        : undefined;
      setSelectedStateId(defaultState?.id);
      setMunicipalityId(defaultMuni?.id);
      if (defaultState && defaultMuni) {
        setLocationLabel(formatMunicipalityShort(defaultMuni.name, defaultState.code));
      }
    }

    setBio(profile.bio ?? '');
    setYearsExperience(String(profile.yearsExperience));
    setWhatsappPhone(profile.whatsappPhone ?? '');
    setOwnsInstrument(profile.ownsInstrument);
    setOwnsTransportation(profile.ownsTransportation);
    setInstruments(
      profile.instruments.map((item) => ({
        instrumentId: item.instrument.id,
        proficiencyLevel: item.proficiencyLevel,
        isPrimary: item.isPrimary,
      })),
    );
    setGenreIds(profile.genres.map((g) => g.id));
    setPortfolioLinks(
      profile.portfolioLinks.map((l) => ({
        platform: l.platform,
        label: l.label,
        url: l.url,
      })),
    );

    if (profile.weeklyAvailability.length > 0) {
      const byDay = new Map(profile.weeklyAvailability.map((s) => [s.dayOfWeek, s]));
      setWeeklySlots(
        [1, 2, 3, 4, 5, 6, 7].map(
          (day) =>
            byDay.get(day) ?? {
              dayOfWeek: day,
              startTime: '18:00',
              endTime: '23:30',
              isAvailable: false,
            },
        ),
      );
    }
  }, [myProfileQuery.data, catalogs]);

  const toggleInstrument = (instrumentId: number) => {
    setInstruments((prev) => {
      const exists = prev.some((i) => i.instrumentId === instrumentId);
      if (exists) {
        const filtered = prev.filter((i) => i.instrumentId !== instrumentId);
        if (filtered.length > 0 && !filtered.some((i) => i.isPrimary)) {
          filtered[0] = { ...filtered[0]!, isPrimary: true };
        }
        return filtered;
      }
      return [
        ...prev,
        {
          instrumentId,
          proficiencyLevel: 'INTERMEDIATE',
          isPrimary: prev.length === 0,
        },
      ];
    });
  };

  const setPrimaryInstrument = (instrumentId: number) => {
    setInstruments((prev) =>
      prev.map((item) => ({
        ...item,
        isPrimary: item.instrumentId === instrumentId,
      })),
    );
  };

  const setInstrumentLevel = (instrumentId: number, proficiencyLevel: ProficiencyLevel) => {
    setInstruments((prev) =>
      prev.map((item) =>
        item.instrumentId === instrumentId ? { ...item, proficiencyLevel } : item,
      ),
    );
  };

  const addPortfolioLink = () => {
    if (!newLinkLabel.trim() || !newLinkUrl.trim()) {
      setStatusBanner({
        type: 'error',
        text: 'Ingresa una etiqueta y una URL https:// para agregar el enlace.',
      });
      return;
    }
    setPortfolioLinks((prev) => [
      ...prev,
      {
        platform: newLinkPlatform,
        label: newLinkLabel.trim(),
        url: newLinkUrl.trim(),
      },
    ]);
    setNewLinkLabel('');
    setNewLinkUrl('');
    setStatusBanner(null);
  };

  const handleSaveProfile = async () => {
    setStatusBanner(null);
    const parsedYears = Number.parseInt(yearsExperience.replace(/\D/g, ''), 10);

    const parsed = updateMyProfileRequestSchema.safeParse({
      displayName,
      municipalityId,
      bio: bio.trim() || null,
      yearsExperience: Number.isNaN(parsedYears) ? 0 : parsedYears,
      whatsappPhone: whatsappPhone.trim() ? whatsappPhone.trim() : null,
      ownsInstrument,
      ownsTransportation,
      instruments,
      genreIds,
      portfolioLinks,
    });

    if (!parsed.success) {
      setStatusBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Revisa los datos de tu perfil.',
      });
      return;
    }

    try {
      await updateProfileMutation.mutateAsync(parsed.data);
      setStatusBanner({
        type: 'success',
        text: 'Tu perfil se guardó correctamente.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos guardar tu perfil.',
      });
    }
  };

  const handleSaveWeekly = async () => {
    setStatusBanner(null);
    const parsed = updateWeeklyAvailabilityRequestSchema.safeParse({ slots: weeklySlots });
    if (!parsed.success) {
      setStatusBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Revisa los horarios semanales.',
      });
      return;
    }

    try {
      await updateWeeklyMutation.mutateAsync(parsed.data);
      setStatusBanner({
        type: 'success',
        text: 'Disponibilidad semanal actualizada.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No pudimos guardar tu disponibilidad semanal.',
      });
    }
  };

  const handleAddBlockedDate = async () => {
    setStatusBanner(null);
    const startsAt = `${blockDate.trim()}T${blockStart.trim()}:00-06:00`;
    const endsAt = `${blockDate.trim()}T${blockEnd.trim()}:00-06:00`;

    const parsed = createBlockedDateRequestSchema.safeParse({
      startsAt,
      endsAt,
      reason: blockReason.trim() || undefined,
    });

    if (!parsed.success) {
      setStatusBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Revisa la fecha y horas del bloqueo.',
      });
      return;
    }

    try {
      await createBlockedMutation.mutateAsync(parsed.data);
      setBlockReason('');
      setStatusBanner({
        type: 'success',
        text: 'Fecha bloqueada agregada a tu agenda.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos agregar el bloqueo.',
      });
    }
  };

  if (myProfileQuery.isLoading) {
    return (
      <ScreenContainer maxWidth={contentWidths.detail}>
        <View style={styles.scroll}>
          <GigCardSkeleton />
          <GigCardSkeleton />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer maxWidth={contentWidths.detail}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Mi perfil</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{user?.email}</Text>
            </View>
            <Badge
              label={myProfileQuery.data?.isProfileComplete ? 'Perfil completo' : 'Incompleto'}
              tone={myProfileQuery.data?.isProfileComplete ? 'success' : 'accent'}
            />
          </View>

          {statusBanner ? (
            <View
              style={[
                styles.banner,
                statusBanner.type === 'success'
                  ? { backgroundColor: colors.successBg, borderColor: colors.successBorder }
                  : { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
            >
              <Text
                style={[
                  styles.bannerText,
                  {
                    color: statusBanner.type === 'success' ? colors.successText : colors.dangerText,
                  },
                ]}
              >
                {statusBanner.text}
              </Text>
            </View>
          ) : null}

          <Card style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Apariencia</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>
                  Elige entre Escenario oscuro o Terracota claro.
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.segmented,
                { backgroundColor: colors.chipBg, borderColor: colors.border },
              ]}
            >
              {THEME_OPTIONS.map((opt) => {
                const selected = mode === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setMode(opt.value)}
                    style={[
                      styles.segmentBtn,
                      selected && {
                        backgroundColor: colors.card,
                        borderColor: colors.borderStrong,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        { color: selected ? colors.accent : colors.textSecondary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Datos generales y contacto privado
            </Text>

            <Input
              label="Nombre artístico o completo"
              value={displayName}
              onChangeText={setDisplayName}
            />

            <Input
              label="WhatsApp privado (10 dígitos)"
              placeholder="Ej. 961 123 4567"
              keyboardType="phone-pad"
              value={whatsappPhone}
              onChangeText={setWhatsappPhone}
              helperText="Solo se revela cuando aceptas o te aceptan en un hueso."
            />

            <Input
              label="Años de experiencia"
              keyboardType="number-pad"
              value={yearsExperience}
              onChangeText={setYearsExperience}
            />

            <Input
              label={`Semblanza (${bio.length}/500)`}
              placeholder="Ej. Marimbista y bajista versátil en Tuxtla y San Cristóbal..."
              multiline
              maxLength={500}
              value={bio}
              onChangeText={setBio}
            />

            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Cuento con instrumento propio
              </Text>
              <Switch
                value={ownsInstrument}
                onValueChange={setOwnsInstrument}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={ownsInstrument ? '#FFFFFF' : colors.textSecondary}
              />
            </View>

            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Cuento con transporte propio
              </Text>
              <Switch
                value={ownsTransportation}
                onValueChange={setOwnsTransportation}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={ownsTransportation ? '#FFFFFF' : colors.textSecondary}
              />
            </View>

            <View style={styles.fieldBlock}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Municipio / Ciudad
              </Text>
              <Pressable
                onPress={() => setLocationModalOpen(true)}
                style={[
                  styles.locationSelector,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="location-outline" size={18} color={colors.accent} />
                <Text
                  style={[
                    styles.locationSelectorText,
                    { color: locationLabel ? colors.textPrimary : colors.textMuted },
                  ]}
                >
                  {locationLabel || 'Buscar municipio (ej. Coita, Tuxtla, CDMX)...'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Instrumentos y nivel
            </Text>
            <View style={styles.wrapChips}>
              {catalogs?.instruments.map((inst) => (
                <Chip
                  key={inst.id}
                  label={inst.name}
                  selected={instruments.some((i) => i.instrumentId === inst.id)}
                  onPress={() => toggleInstrument(inst.id)}
                />
              ))}
            </View>

            {instruments.map((item) => {
              const catalogInst = catalogs?.instruments.find((i) => i.id === item.instrumentId);
              if (!catalogInst) {
                return null;
              }
              return (
                <View
                  key={item.instrumentId}
                  style={[
                    styles.instrumentConfigBox,
                    { backgroundColor: colors.chipBg, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.instrumentName, { color: colors.textPrimary }]}>
                      {catalogInst.name}
                    </Text>
                    <Chip
                      label={item.isPrimary ? 'Principal ★' : 'Hacer principal'}
                      selected={item.isPrimary}
                      onPress={() => setPrimaryInstrument(item.instrumentId)}
                    />
                  </View>
                  <View style={styles.wrapChips}>
                    {PROFICIENCY_LEVELS.map((lvl) => (
                      <Chip
                        key={lvl}
                        label={PROFICIENCY_LEVEL_LABELS[lvl]}
                        selected={item.proficiencyLevel === lvl}
                        onPress={() => setInstrumentLevel(item.instrumentId, lvl)}
                      />
                    ))}
                  </View>
                </View>
              );
            })}
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Géneros musicales
            </Text>
            <View style={styles.wrapChips}>
              {catalogs?.genres.map((genre) => (
                <Chip
                  key={genre.id}
                  label={genre.name}
                  selected={genreIds.includes(genre.id)}
                  onPress={() =>
                    setGenreIds((prev) =>
                      prev.includes(genre.id)
                        ? prev.filter((id) => id !== genre.id)
                        : [...prev, genre.id],
                    )
                  }
                />
              ))}
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Enlaces de portafolio (audio / video)
            </Text>

            {portfolioLinks.map((link, idx) => (
              <View
                key={`${link.url}-${idx}`}
                style={[
                  styles.linkRow,
                  { backgroundColor: colors.chipBg, borderColor: colors.border },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[styles.instrumentName, { color: colors.textPrimary }]}>
                    {PORTFOLIO_PLATFORM_LABELS[link.platform]} · {link.label}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                    {link.url}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    setPortfolioLinks((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                  }
                >
                  <Ionicons name="trash-outline" size={20} color={colors.dangerText} />
                </Pressable>
              </View>
            ))}

            <View style={styles.wrapChips}>
              {PORTFOLIO_PLATFORMS.map((platform) => (
                <Chip
                  key={platform}
                  label={PORTFOLIO_PLATFORM_LABELS[platform]}
                  selected={newLinkPlatform === platform}
                  onPress={() => setNewLinkPlatform(platform)}
                />
              ))}
            </View>

            <Input
              label="Etiqueta"
              placeholder="Ej. Demo en vivo marimba"
              value={newLinkLabel}
              onChangeText={setNewLinkLabel}
            />
            <Input
              label="URL (debe iniciar con https://)"
              placeholder="https://youtube.com/watch?v=..."
              autoCapitalize="none"
              value={newLinkUrl}
              onChangeText={setNewLinkUrl}
            />
            <Button title="Agregar enlace" variant="secondary" onPress={addPortfolioLink} />
          </Card>

          <Button
            title="Guardar perfil"
            loading={updateProfileMutation.isPending}
            onPress={() => void handleSaveProfile()}
            icon="save-outline"
          />

          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Disponibilidad semanal habitual
            </Text>
            {weeklySlots.map((slot) => (
              <View key={slot.dayOfWeek} style={styles.weeklyRow}>
                <View style={styles.weeklyDayToggle}>
                  <Switch
                    value={slot.isAvailable}
                    onValueChange={(val) =>
                      setWeeklySlots((prev) =>
                        prev.map((s) =>
                          s.dayOfWeek === slot.dayOfWeek ? { ...s, isAvailable: val } : s,
                        ),
                      )
                    }
                    trackColor={{ false: colors.border, true: colors.accent }}
                  />
                  <Text style={[styles.instrumentName, { color: colors.textPrimary }]}>
                    {WEEKDAY_NAMES[slot.dayOfWeek]}
                  </Text>
                </View>
                <View style={styles.weeklyTimes}>
                  <Input
                    value={slot.startTime}
                    onChangeText={(txt) =>
                      setWeeklySlots((prev) =>
                        prev.map((s) =>
                          s.dayOfWeek === slot.dayOfWeek ? { ...s, startTime: txt } : s,
                        ),
                      )
                    }
                    containerStyle={styles.timeInput}
                  />
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>a</Text>
                  <Input
                    value={slot.endTime}
                    onChangeText={(txt) =>
                      setWeeklySlots((prev) =>
                        prev.map((s) =>
                          s.dayOfWeek === slot.dayOfWeek ? { ...s, endTime: txt } : s,
                        ),
                      )
                    }
                    containerStyle={styles.timeInput}
                  />
                </View>
              </View>
            ))}

            <Button
              title="Guardar disponibilidad semanal"
              variant="secondary"
              loading={updateWeeklyMutation.isPending}
              onPress={() => void handleSaveWeekly()}
            />
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Fechas bloqueadas
            </Text>

            {blockedDatesQuery.data?.data.map((slot) => (
              <View
                key={slot.id}
                style={[
                  styles.linkRow,
                  { backgroundColor: colors.chipBg, borderColor: colors.border },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[styles.instrumentName, tabularNums, { color: colors.textPrimary }]}>
                    {slot.startsAt.slice(0, 16).replace('T', ' ')} → {slot.endsAt.slice(11, 16)}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>
                    {slot.reason ??
                      (slot.source === 'GIG_ACCEPTED' ? 'Hueso confirmado' : 'Bloqueo manual')}
                  </Text>
                </View>
                {slot.source === 'GIG_ACCEPTED' ? (
                  <Badge label="Confirmado" tone="success" />
                ) : (
                  <Pressable onPress={() => void deleteBlockedMutation.mutateAsync(slot.id)}>
                    <Ionicons name="trash-outline" size={20} color={colors.dangerText} />
                  </Pressable>
                )}
              </View>
            ))}

            <Input
              label="Bloquear fecha (AAAA-MM-DD)"
              value={blockDate}
              onChangeText={setBlockDate}
            />
            <View style={styles.rowTwo}>
              <Input
                label="Inicio (24h)"
                value={blockStart}
                onChangeText={setBlockStart}
                containerStyle={styles.flex}
              />
              <Input
                label="Fin (24h)"
                value={blockEnd}
                onChangeText={setBlockEnd}
                containerStyle={styles.flex}
              />
            </View>
            <Input
              label="Motivo (opcional)"
              placeholder="Ej. Boda fuera de la ciudad"
              value={blockReason}
              onChangeText={setBlockReason}
            />
            <Button
              title="Bloquear horario"
              variant="secondary"
              loading={createBlockedMutation.isPending}
              onPress={() => void handleAddBlockedDate()}
            />
          </Card>

          <Button
            title="Cerrar sesión"
            variant="danger"
            icon="log-out-outline"
            onPress={() => void signOut()}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <LocationPickerModal
        visible={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        mode="select"
        title="Tu ciudad o municipio base"
        selectedStateId={selectedStateId}
        selectedMunicipalityId={municipalityId}
        onSelectLocation={(loc) => {
          setSelectedStateId(loc.stateId);
          setMunicipalityId(loc.municipalityId);
          if (loc.municipalityName && loc.stateCode) {
            setLocationLabel(formatMunicipalityShort(loc.municipalityName, loc.stateCode));
          }
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  title: {
    ...typography.h1,
  },
  subtitle: {
    ...typography.caption,
  },
  banner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  bannerText: {
    ...typography.captionStrong,
  },
  card: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h3,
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
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
  },
  segmentText: {
    ...typography.captionStrong,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
  },
  caption: {
    ...typography.caption,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  locationSelector: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  locationSelectorText: {
    ...typography.body,
    flex: 1,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  instrumentConfigBox: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  instrumentName: {
    ...typography.bodySemiBold,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  weeklyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  weeklyDayToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    width: 100,
  },
  weeklyTimes: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  timeInput: {
    width: 78,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
