import { Ionicons } from '@expo/vector-icons';
import {
  PORTFOLIO_PLATFORMS,
  PORTFOLIO_PLATFORM_LABELS,
  PROFICIENCY_LEVELS,
  PROFICIENCY_LEVEL_LABELS,
  updateMyProfileRequestSchema,
  updateWeeklyAvailabilityRequestSchema,
  createBlockedDateRequestSchema,
  type PortfolioPlatform,
  type ProficiencyLevel,
  type WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import React, { useEffect, useMemo, useState } from 'react';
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
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Chip } from '../../src/components/ui/Chip';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { getTomorrowIsoDate } from '../../src/lib/format';
import {
  useBlockedDatesQuery,
  useCatalogBootstrapQuery,
  useCreateBlockedDateMutation,
  useDeleteBlockedDateMutation,
  useMyProfileQuery,
  useUpdateMyProfileMutation,
  useUpdateWeeklyAvailabilityMutation,
} from '../../src/lib/query-hooks';
import { colors, radii, spacing, typography } from '../../src/theme/tokens';

const WEEKDAY_NAMES: Record<number, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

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

  // New portfolio link inputs
  const [newLinkPlatform, setNewLinkPlatform] = useState<PortfolioPlatform>('YOUTUBE');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // New manual blocked date inputs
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
    setSelectedStateId(profile.location?.state.id ?? catalogs?.states[0]?.id);
    setMunicipalityId(
      profile.location?.municipality.id ??
        catalogs?.municipalities.find((m) => m.stateId === catalogs.states[0]?.id)?.id,
    );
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

  const stateMunicipalities = useMemo(() => {
    if (!catalogs || !selectedStateId) {
      return [];
    }
    return catalogs.municipalities.filter((m) => m.stateId === selectedStateId);
  }, [catalogs, selectedStateId]);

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
      <ScreenContainer>
        <View style={styles.scroll}>
          <GigCardSkeleton />
          <GigCardSkeleton />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Mi perfil</Text>
              <Text style={styles.subtitle}>{user?.email}</Text>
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
                statusBanner.type === 'success' ? styles.bannerSuccess : styles.bannerError,
              ]}
            >
              <Text
                style={[
                  styles.bannerText,
                  statusBanner.type === 'success'
                    ? styles.bannerTextSuccess
                    : styles.bannerTextError,
                ]}
              >
                {statusBanner.text}
              </Text>
            </View>
          ) : null}

          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Datos generales y contacto privado</Text>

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
              <Text style={styles.label}>Cuento con instrumento propio</Text>
              <Switch
                value={ownsInstrument}
                onValueChange={setOwnsInstrument}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={ownsInstrument ? colors.accentHover : colors.textSecondary}
              />
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.label}>Cuento con transporte propio</Text>
              <Switch
                value={ownsTransportation}
                onValueChange={setOwnsTransportation}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={ownsTransportation ? colors.accentHover : colors.textSecondary}
              />
            </View>

            <Text style={styles.label}>Estado</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalChips}
            >
              {catalogs?.states.map((st) => (
                <Chip
                  key={st.id}
                  label={st.name}
                  selected={selectedStateId === st.id}
                  onPress={() => {
                    setSelectedStateId(st.id);
                    const first = catalogs.municipalities.find((m) => m.stateId === st.id);
                    setMunicipalityId(first?.id);
                  }}
                />
              ))}
            </ScrollView>

            <Text style={styles.label}>Municipio / Ciudad</Text>
            <View style={styles.wrapChips}>
              {stateMunicipalities.map((muni) => (
                <Chip
                  key={muni.id}
                  label={muni.name}
                  selected={municipalityId === muni.id}
                  onPress={() => setMunicipalityId(muni.id)}
                />
              ))}
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Instrumentos y nivel</Text>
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
                <View key={item.instrumentId} style={styles.instrumentConfigBox}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.instrumentName}>{catalogInst.name}</Text>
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
            <Text style={styles.sectionTitle}>Géneros musicales</Text>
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
            <Text style={styles.sectionTitle}>Enlaces de portafolio (audio / video)</Text>

            {portfolioLinks.map((link, idx) => (
              <View key={`${link.url}-${idx}`} style={styles.linkRow}>
                <View style={styles.flex}>
                  <Text style={styles.instrumentName}>
                    {PORTFOLIO_PLATFORM_LABELS[link.platform]} · {link.label}
                  </Text>
                  <Text style={styles.caption} numberOfLines={1}>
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
            <Text style={styles.sectionTitle}>Disponibilidad semanal habitual</Text>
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
                  <Text style={styles.instrumentName}>{WEEKDAY_NAMES[slot.dayOfWeek]}</Text>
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
                  <Text style={styles.caption}>a</Text>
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
            <Text style={styles.sectionTitle}>Fechas bloqueadas</Text>

            {blockedDatesQuery.data?.data.map((slot) => (
              <View key={slot.id} style={styles.linkRow}>
                <View style={styles.flex}>
                  <Text style={styles.instrumentName}>
                    {slot.startsAt.slice(0, 16).replace('T', ' ')} → {slot.endsAt.slice(11, 16)}
                  </Text>
                  <Text style={styles.caption}>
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
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  banner: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  bannerSuccess: {
    backgroundColor: colors.successBg,
    borderColor: colors.successBorder,
  },
  bannerError: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  bannerText: {
    ...typography.caption,
  },
  bannerTextSuccess: {
    color: colors.successText,
  },
  bannerTextError: {
    color: colors.dangerText,
  },
  card: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.accentHover,
  },
  label: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  horizontalChips: {
    gap: spacing.xs,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  instrumentConfigBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  instrumentName: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  caption: {
    ...typography.caption,
    color: colors.textSecondary,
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
  },
  weeklyTimes: {
    flexDirection: 'row',
    alignItems: 'center',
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
