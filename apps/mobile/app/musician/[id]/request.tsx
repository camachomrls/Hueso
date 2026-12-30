import { Ionicons } from '@expo/vector-icons';
import {
  DRESS_CODES,
  DRESS_CODE_LABELS,
  ERROR_CODES,
  createDirectRequestSchema,
  type DressCode,
} from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LocationPickerModal } from '../../../src/components/LocationPickerModal';
import { ResponsiveShell } from '../../../src/components/layout/ResponsiveShell';
import { Avatar } from '../../../src/components/ui/Avatar';
import { Button } from '../../../src/components/ui/Button';
import { Card } from '../../../src/components/ui/Card';
import { Chip } from '../../../src/components/ui/Chip';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { Input } from '../../../src/components/ui/Input';
import { ScreenContainer } from '../../../src/components/ui/ScreenContainer';
import { SectionHeading } from '../../../src/components/ui/SectionHeading';
import { GigCardSkeleton } from '../../../src/components/ui/Skeleton';
import { WhatsappRequiredBanner } from '../../../src/components/ui/WhatsappRequiredBanner';
import { ApiClientError } from '../../../src/lib/api-client';
import { useAuth } from '../../../src/lib/auth-context';
import { formatMunicipalityShort, getTomorrowIsoDate } from '../../../src/lib/format';
import {
  useCatalogBootstrapQuery,
  useCreateDirectRequestMutation,
  useMusicianCalendarQuery,
  usePublicMusicianProfileQuery,
} from '../../../src/lib/query-hooks';
import { useTheme } from '../../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../../src/theme/tokens';
import { analyzeScheduleOverlap, ISO_DATE_RE } from '../../../src/utils/schedule-overlap';
import { shiftYearMonth } from '../../../src/components/AvailabilityCalendar';
import { DatePickerField } from '../../../src/components/ui/DatePickerField';
import { TimePickerField } from '../../../src/components/ui/TimePickerField';
import { Badge } from '../../../src/components/ui/Badge';
import { getTodayIsoDate } from '../../../src/lib/format';

export default function SendDirectRequestScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const musicianId = typeof id === 'string' ? id : '';
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const initialDate =
    typeof date === 'string' && ISO_DATE_RE.test(date) && date >= todayIso
      ? date
      : getTomorrowIsoDate();

  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();

  const musicianQuery = usePublicMusicianProfileQuery(musicianId);
  const catalogsQuery = useCatalogBootstrapQuery();
  const createMutation = useCreateDirectRequestMutation();

  const musician = musicianQuery.data;
  const catalogs = catalogsQuery.data;

  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('20:00');
  const [endTime, setEndTime] = useState('00:00');
  const [municipalityId, setMunicipalityId] = useState<number | undefined>(undefined);
  const [stateId, setStateId] = useState<number | undefined>(undefined);
  const [locationLabel, setLocationLabel] = useState('');
  const [zoneDetail, setZoneDetail] = useState('');
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const [instrumentId, setInstrumentId] = useState<number | undefined>(undefined);
  const [genreId, setGenreId] = useState<number | null>(null);
  const [offeredPay, setOfferedPay] = useState('1800');
  const [dressCode, setDressCode] = useState<DressCode>('FORMAL');
  const [dressCodeNotes, setDressCodeNotes] = useState('');
  const [notes, setNotes] = useState('');

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showWhatsappGate, setShowWhatsappGate] = useState(false);
  const [pickerMonth, setPickerMonth] = useState(() => initialDate.slice(0, 7));

  const eventMonth = ISO_DATE_RE.test(eventDate) ? eventDate.slice(0, 7) : todayIso.slice(0, 7);
  const nextMonth = shiftYearMonth(eventMonth, 1);

  const eventMonthCalQuery = useMusicianCalendarQuery(musicianId, eventMonth);
  const nextMonthCalQuery = useMusicianCalendarQuery(musicianId, nextMonth);
  const pickerMonthCalQuery = useMusicianCalendarQuery(musicianId, pickerMonth);

  const combinedCalendarDays = useMemo(() => {
    const map = new Map<string, NonNullable<typeof eventMonthCalQuery.data>['days'][number]>();
    for (const day of eventMonthCalQuery.data?.days ?? []) {
      map.set(day.date, day);
    }
    for (const day of nextMonthCalQuery.data?.days ?? []) {
      map.set(day.date, day);
    }
    for (const day of pickerMonthCalQuery.data?.days ?? []) {
      map.set(day.date, day);
    }
    return [...map.values()];
  }, [eventMonthCalQuery.data, nextMonthCalQuery.data, pickerMonthCalQuery.data]);

  const overlap = useMemo(
    () =>
      analyzeScheduleOverlap({
        eventDate,
        startTime,
        endTime,
        calendarDays: combinedCalendarDays,
        todayIso,
      }),
    [eventDate, startTime, endTime, combinedCalendarDays, todayIso],
  );

  useEffect(() => {
    if (musician && instrumentId === undefined) {
      const primary = musician.instruments.find((i) => i.isPrimary) ?? musician.instruments[0];
      if (primary) {
        setInstrumentId(primary.instrument.id);
      }
    }
  }, [musician, instrumentId]);

  useEffect(() => {
    if (municipalityId !== undefined) {
      return;
    }
    if (musician?.location) {
      setStateId(musician.location.state.id);
      setMunicipalityId(musician.location.municipality.id);
      setLocationLabel(
        formatMunicipalityShort(musician.location.municipality.name, musician.location.state.code),
      );
    } else if (catalogs) {
      const defaultState = catalogs.states.find((s) => s.code === 'CHP') ?? catalogs.states[0];
      const defaultMuni = defaultState
        ? catalogs.municipalities.find((m) => m.stateId === defaultState.id)
        : undefined;
      setStateId(defaultState?.id);
      setMunicipalityId(defaultMuni?.id);
      if (defaultState && defaultMuni) {
        setLocationLabel(formatMunicipalityShort(defaultMuni.name, defaultState.code));
      }
    }
  }, [musician, catalogs, municipalityId]);

  const sortedInstruments = useMemo(() => {
    if (!catalogs) {
      return [];
    }
    const musicianInstIds = new Set(musician?.instruments.map((i) => i.instrument.id) ?? []);
    return [...catalogs.instruments].sort((a, b) => {
      const aHas = musicianInstIds.has(a.id) ? 0 : 1;
      const bHas = musicianInstIds.has(b.id) ? 0 : 1;
      if (aHas !== bHas) {
        return aHas - bHas;
      }
      return a.name.localeCompare(b.name, 'es-MX');
    });
  }, [catalogs, musician]);

  const musicianInstrumentIds = useMemo(
    () => new Set(musician?.instruments.map((i) => i.instrument.id) ?? []),
    [musician],
  );

  const handleSubmit = async () => {
    setErrorMessage(null);
    setShowWhatsappGate(false);

    const parsedPay = Number.parseInt(offeredPay.replace(/\D/g, ''), 10);
    const parsed = createDirectRequestSchema.safeParse({
      musicianId,
      title,
      municipalityId,
      zoneDetail: zoneDetail.trim() || undefined,
      instrumentId,
      genreId,
      eventDate: eventDate.trim(),
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      offeredPayMxn: Number.isNaN(parsedPay) ? 0 : parsedPay,
      dressCode,
      dressCodeNotes: dressCodeNotes.trim() || undefined,
      notes: notes.trim() || undefined,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Revisa los datos de tu solicitud.');
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      router.replace('/(tabs)/activity?tab=direct&sub=sent&created=1');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === ERROR_CODES.WHATSAPP_PHONE_REQUIRED) {
          setShowWhatsappGate(true);
        }
        setErrorMessage(err.message);
      } else {
        setErrorMessage('No pudimos enviar la solicitud directa. Intenta de nuevo.');
      }
    }
  };

  if (musicianQuery.isLoading || catalogsQuery.isLoading) {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <View style={styles.padding}>
            <GigCardSkeleton />
            <GigCardSkeleton />
          </View>
        </ScreenContainer>
      </ResponsiveShell>
    );
  }

  if (!musician) {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <EmptyState
            icon="person-outline"
            title="No encontramos a este músico"
            description="No se puede enviar una solicitud directa."
            actionLabel="Volver"
            onAction={() => router.back()}
          />
        </ScreenContainer>
      </ResponsiveShell>
    );
  }

  if (user && user.userId === musicianId) {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <EmptyState
            icon="alert-circle-outline"
            title="Es tu propio perfil"
            description="No puedes enviarte una solicitud directa a ti mismo."
            actionLabel="Volver al perfil"
            onAction={() => router.back()}
          />
        </ScreenContainer>
      </ResponsiveShell>
    );
  }

  return (
    <ResponsiveShell activeTab="index">
      <ScreenContainer maxWidth={contentWidths.detail}>
        <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
            <Text style={[styles.backText, { color: colors.textPrimary }]}>Solicitud directa</Text>
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {/* Target musician summary card */}
            <Card style={styles.targetCard}>
              <View style={styles.targetRow}>
                <Avatar
                  avatarUrl={musician.avatarUrl}
                  displayName={musician.displayName}
                  size="lg"
                />
                <View style={styles.targetMeta}>
                  <Text style={[styles.targetLabel, { color: colors.accent }]}>
                    SOLICITUD 1 A 1 PARA
                  </Text>
                  <Text style={[styles.targetName, { color: colors.textPrimary }]}>
                    {musician.displayName}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>
                    {musician.location
                      ? formatMunicipalityShort(
                          musician.location.municipality.name,
                          musician.location.state.code,
                        )
                      : 'Ubicación por definir'}
                  </Text>
                </View>
              </View>
            </Card>

            {!user?.whatsappPhone || showWhatsappGate ? (
              <WhatsappRequiredBanner context="publish" />
            ) : null}

            {errorMessage ? (
              <View
                style={[
                  styles.errorBanner,
                  { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                ]}
              >
                <Text style={[styles.errorText, { color: colors.dangerText }]}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Detalles del evento */}
            <Card style={styles.sectionCard}>
              <SectionHeading title="Detalles del evento" />

              <Input
                label="Título del evento"
                placeholder="Ej. Boda en salón central, 3 sets"
                leftIcon="musical-notes-outline"
                surface="inner"
                value={title}
                onChangeText={setTitle}
              />

              <DatePickerField
                label="Fecha del evento"
                value={eventDate}
                onChange={(nextDate) => {
                  setEventDate(nextDate);
                  setPickerMonth(nextDate.slice(0, 7));
                }}
                minDate={todayIso}
                calendarDays={combinedCalendarDays}
                onVisibleMonthChange={setPickerMonth}
              />

              <View style={styles.rowTwo}>
                <TimePickerField
                  label="Hora inicio (24h)"
                  value={startTime}
                  onChange={setStartTime}
                  containerStyle={styles.flex}
                />
                <TimePickerField
                  label="Hora fin (24h)"
                  value={endTime}
                  onChange={setEndTime}
                  containerStyle={styles.flex}
                />
              </View>

              {overlap.isOvernight ? (
                <Badge label="Cruza medianoche (termina al día siguiente)" tone="accent" />
              ) : null}

              {overlap.isInvalidEqualTime ? (
                <View
                  style={[
                    styles.inlineAlertBox,
                    { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                  ]}
                >
                  <Ionicons name="alert-circle-outline" size={16} color={colors.dangerText} />
                  <Text style={[styles.inlineAlertText, { color: colors.dangerText }]}>
                    La hora de fin debe ser distinta a la hora de inicio.
                  </Text>
                </View>
              ) : null}

              {overlap.busyChips.length > 0 ? (
                <View
                  style={[
                    styles.busySlotsBox,
                    { backgroundColor: colors.innerCard, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.busySlotsHeader}>
                    <Ionicons name="calendar-outline" size={14} color={colors.accent} />
                    <Text style={[styles.busySlotsTitle, { color: colors.textSoft }]}>
                      Horarios ocupados ese día:
                    </Text>
                  </View>
                  <View style={styles.wrapChips}>
                    {overlap.busyChips.map((chip, idx) => (
                      <View
                        key={`${chip.label}-${chip.reason}-${idx}`}
                        style={[
                          styles.busyChip,
                          {
                            backgroundColor: colors.dangerBg,
                            borderColor:
                              colors.mode === 'dark' ? 'rgba(240, 68, 56, 0.35)' : '#F5C2BE',
                          },
                        ]}
                      >
                        <Text
                          style={[styles.busyChipText, tabularNums, { color: colors.dangerText }]}
                        >
                          {chip.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <Text style={[styles.busySlotsHint, { color: colors.textMuted }]}>
                    Puedes enviar tu solicitud en cualquier otra franja libre de este día.
                  </Text>
                </View>
              ) : null}

              {overlap.hardConflicts.length > 0 ? (
                <View
                  style={[
                    styles.inlineAlertBox,
                    { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                  ]}
                >
                  <Ionicons name="warning-outline" size={18} color={colors.dangerText} />
                  <Text style={[styles.inlineAlertText, { color: colors.dangerText }]}>
                    Este horario se empalma con una franja ocupada (
                    {overlap.hardConflicts
                      .map((c) =>
                        c.date === eventDate ? c.displayRange : `${c.date} ${c.displayRange}`,
                      )
                      .join(', ')}
                    ). Elige otro horario libre.
                  </Text>
                </View>
              ) : null}

              {overlap.hasWeeklyOff && overlap.hardConflicts.length === 0 ? (
                <View
                  style={[
                    styles.inlineAlertBox,
                    { backgroundColor: colors.infoBg, borderColor: colors.infoBorder },
                  ]}
                >
                  <Ionicons name="information-circle-outline" size={16} color={colors.infoText} />
                  <Text style={[styles.inlineAlertText, { color: colors.infoText }]}>
                    El músico marcó este día como descanso habitual, pero aún puedes enviar tu
                    solicitud.
                  </Text>
                </View>
              ) : null}

              <Input
                label="Pago ofrecido (MXN)"
                placeholder="1800"
                leftIcon="cash-outline"
                surface="inner"
                keyboardType="number-pad"
                value={offeredPay}
                onChangeText={setOfferedPay}
              />
            </Card>

            {/* Ubicación */}
            <Card style={styles.sectionCard}>
              <SectionHeading title="Ubicación" />
              <Pressable
                onPress={() => setLocationModalOpen(true)}
                style={[
                  styles.locationSelector,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="location-outline" size={18} color={colors.accent} />
                <Text
                  style={[
                    styles.locationText,
                    { color: locationLabel ? colors.textPrimary : colors.textMuted },
                  ]}
                  numberOfLines={1}
                >
                  {locationLabel || 'Buscar municipio (INEGI)...'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>

              <Input
                label="Zona / Colonia / Salón (opcional)"
                placeholder="Ej. Centro, Quinta Real"
                leftIcon="map-outline"
                surface="inner"
                value={zoneDetail}
                onChangeText={setZoneDetail}
              />
            </Card>

            {/* Instrumento y género */}
            <Card style={styles.sectionCard}>
              <SectionHeading title="Instrumento y género" />
              <Text style={[styles.caption, { color: colors.textSecondary }]}>
                Los instrumentos marcados con ★ forman parte del perfil del músico.
              </Text>
              <View style={styles.wrapChips}>
                {sortedInstruments.map((inst) => (
                  <Chip
                    key={inst.id}
                    label={musicianInstrumentIds.has(inst.id) ? `${inst.name} ★` : inst.name}
                    selected={instrumentId === inst.id}
                    onPress={() => setInstrumentId(inst.id)}
                  />
                ))}
              </View>

              <Text style={[styles.subLabel, { color: colors.textSoft }]}>
                Género musical (opcional)
              </Text>
              <View style={styles.wrapChips}>
                <Chip
                  label="Sin especificar"
                  selected={genreId === null}
                  onPress={() => setGenreId(null)}
                />
                {catalogs?.genres.map((genre) => (
                  <Chip
                    key={genre.id}
                    label={genre.name}
                    selected={genreId === genre.id}
                    onPress={() => setGenreId(genre.id)}
                  />
                ))}
              </View>
            </Card>

            {/* Vestimenta y notas */}
            <Card style={styles.sectionCard}>
              <SectionHeading title="Vestimenta y notas" />
              <View style={styles.wrapChips}>
                {DRESS_CODES.map((code) => (
                  <Chip
                    key={code}
                    label={DRESS_CODE_LABELS[code]}
                    selected={dressCode === code}
                    onPress={() => setDressCode(code)}
                  />
                ))}
              </View>

              <Input
                label="Notas de vestimenta (opcional)"
                placeholder="Ej. Camisa blanca y pantalón negro"
                surface="inner"
                value={dressCodeNotes}
                onChangeText={setDressCodeNotes}
              />

              <Input
                label="Notas adicionales (opcional)"
                placeholder="Repertorio, prueba de sonido, alimentos incluidos..."
                surface="inner"
                multiline
                value={notes}
                onChangeText={setNotes}
              />
            </Card>

            <Button
              title={
                overlap.hardConflicts.length > 0
                  ? 'Horario ocupado — elige otro'
                  : 'Enviar solicitud directa'
              }
              icon="paper-plane-outline"
              loading={createMutation.isPending}
              disabled={
                overlap.hardConflicts.length > 0 || overlap.isInvalidEqualTime || overlap.isPastDate
              }
              onPress={() => void handleSubmit()}
              style={styles.submitBtn}
            />
          </ScrollView>
        </KeyboardAvoidingView>

        <LocationPickerModal
          visible={locationModalOpen}
          onClose={() => setLocationModalOpen(false)}
          mode="select"
          title="Municipio del evento"
          selectedStateId={stateId}
          selectedMunicipalityId={municipalityId}
          onSelectLocation={(loc) => {
            setStateId(loc.stateId);
            setMunicipalityId(loc.municipalityId);
            if (loc.municipalityName && loc.stateCode) {
              setLocationLabel(formatMunicipalityShort(loc.municipalityName, loc.stateCode));
            }
          }}
        />
      </ScreenContainer>
    </ResponsiveShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  padding: { padding: spacing.lg, gap: spacing.md },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backText: {
    ...typography.h3,
  },
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  targetCard: {
    gap: spacing.sm,
  },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  targetMeta: {
    flex: 1,
    gap: 2,
  },
  targetLabel: {
    ...typography.micro,
    letterSpacing: 0.8,
  },
  targetName: {
    ...typography.h2,
  },
  caption: {
    ...typography.caption,
  },
  subLabel: {
    ...typography.captionStrong,
    marginTop: spacing.xs,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.captionStrong,
  },
  sectionCard: {
    gap: spacing.md,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  locationSelector: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  locationText: {
    ...typography.body,
    flex: 1,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  submitBtn: {
    minHeight: 50,
  },
  busySlotsBox: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs + 2,
  },
  busySlotsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  busySlotsTitle: {
    ...typography.captionStrong,
  },
  busyChip: {
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  busyChipText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  busySlotsHint: {
    ...typography.micro,
    letterSpacing: 0,
  },
  inlineAlertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  inlineAlertText: {
    flex: 1,
    ...typography.caption,
  },
});
