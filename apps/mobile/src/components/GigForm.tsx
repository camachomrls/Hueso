import { Ionicons } from '@expo/vector-icons';
import {
  createGigRequestSchema,
  DRESS_CODES,
  DRESS_CODE_LABELS,
  type CreateGigRequest,
  type DressCode,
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
import { formatMunicipalityShort, getTodayIsoDate, getTomorrowIsoDate } from '../lib/format';
import { useCatalogBootstrapQuery, useMyProfileQuery } from '../lib/query-hooks';
import { useTheme } from '../theme/theme-context';
import { fonts, radii, spacing, tabularNums, typography } from '../theme/tokens';
import { LocationPickerModal } from './LocationPickerModal';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Chip } from './ui/Chip';
import { Input } from './ui/Input';
import { SectionHeading } from './ui/SectionHeading';
import { WhatsappRequiredBanner } from './ui/WhatsappRequiredBanner';

export interface GigFormValues {
  title: string;
  stateId?: number;
  municipalityId?: number;
  locationLabel?: string;
  zoneDetail: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  estimatedPay: string;
  slotsNeeded: number;
  dressCode: DressCode;
  dressCodeNotes: string;
  isUrgent: boolean;
  notes: string;
  instrumentIds: number[];
  primaryInstrumentId?: number;
  genreIds: number[];
}

interface GigFormProps {
  mode: 'create' | 'edit';
  heading: string;
  subheading: string;
  submitLabel: string;
  initialValues?: GigFormValues;
  acceptedCount?: number;
  submitting: boolean;
  errorMsg: string | null;
  showWhatsappGate?: boolean;
  resetSignal?: number;
  onSubmit: (payload: CreateGigRequest) => Promise<void> | void;
}

export function GigForm({
  mode,
  heading,
  subheading,
  submitLabel,
  initialValues,
  acceptedCount = 0,
  submitting,
  errorMsg: externalError,
  showWhatsappGate = false,
  resetSignal = 0,
  onSubmit,
}: GigFormProps) {
  const { colors } = useTheme();
  const { data: catalogs } = useCatalogBootstrapQuery();
  const { data: myProfile } = useMyProfileQuery();

  const lockScheduleAndLocation = mode === 'edit' && acceptedCount > 0;
  const minSlots = Math.max(1, acceptedCount);

  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(
    initialValues?.stateId,
  );
  const [municipalityId, setMunicipalityId] = useState<number | undefined>(
    initialValues?.municipalityId,
  );
  const [locationLabel, setLocationLabel] = useState(initialValues?.locationLabel ?? '');
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const [zoneDetail, setZoneDetail] = useState(initialValues?.zoneDetail ?? '');
  const [eventDate, setEventDate] = useState(initialValues?.eventDate ?? getTomorrowIsoDate());
  const [startTime, setStartTime] = useState(initialValues?.startTime ?? '20:00');
  const [endTime, setEndTime] = useState(initialValues?.endTime ?? '23:30');
  const [estimatedPay, setEstimatedPay] = useState(initialValues?.estimatedPay ?? '1800');
  const [slotsNeeded, setSlotsNeeded] = useState(
    Math.max(minSlots, initialValues?.slotsNeeded ?? 1),
  );
  const [dressCode, setDressCode] = useState<DressCode>(initialValues?.dressCode ?? 'FORMAL');
  const [dressCodeNotes, setDressCodeNotes] = useState(initialValues?.dressCodeNotes ?? '');
  const [isUrgent, setIsUrgent] = useState(initialValues?.isUrgent ?? false);
  const [notes, setNotes] = useState(initialValues?.notes ?? '');
  const [instrumentIds, setInstrumentIds] = useState<number[]>(initialValues?.instrumentIds ?? []);
  const [primaryInstrumentId, setPrimaryInstrumentId] = useState<number | undefined>(
    initialValues?.primaryInstrumentId,
  );
  const [genreIds, setGenreIds] = useState<number[]>(initialValues?.genreIds ?? []);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialValues) {
      return;
    }
    setTitle(initialValues.title);
    setSelectedStateId(initialValues.stateId);
    setMunicipalityId(initialValues.municipalityId);
    setLocationLabel(initialValues.locationLabel ?? '');
    setZoneDetail(initialValues.zoneDetail);
    setEventDate(initialValues.eventDate);
    setStartTime(initialValues.startTime);
    setEndTime(initialValues.endTime);
    setEstimatedPay(initialValues.estimatedPay);
    setSlotsNeeded(Math.max(minSlots, initialValues.slotsNeeded));
    setDressCode(initialValues.dressCode);
    setDressCodeNotes(initialValues.dressCodeNotes);
    setIsUrgent(initialValues.isUrgent);
    setNotes(initialValues.notes);
    setInstrumentIds(initialValues.instrumentIds);
    setPrimaryInstrumentId(initialValues.primaryInstrumentId);
    setGenreIds(initialValues.genreIds);
  }, [initialValues, minSlots]);

  useEffect(() => {
    if (resetSignal <= 0 || mode !== 'create') {
      return;
    }
    setTitle('');
    setZoneDetail('');
    setDressCodeNotes('');
    setNotes('');
    setInstrumentIds([]);
    setPrimaryInstrumentId(undefined);
    setGenreIds([]);
    setIsUrgent(false);
    setFieldErrors({});
    setLocalError(null);
  }, [resetSignal, mode]);

  useEffect(() => {
    if (mode !== 'create' || !catalogs || municipalityId !== undefined) {
      return;
    }
    if (myProfile?.location) {
      setSelectedStateId(myProfile.location.state.id);
      setMunicipalityId(myProfile.location.municipality.id);
      setLocationLabel(
        formatMunicipalityShort(
          myProfile.location.municipality.name,
          myProfile.location.state.code,
        ),
      );
      return;
    }
    const defaultState = catalogs.states.find((s) => s.code === 'CHP') ?? catalogs.states[0];
    if (defaultState) {
      setSelectedStateId(defaultState.id);
      const firstMuni = catalogs.municipalities.find((m) => m.stateId === defaultState.id);
      if (firstMuni) {
        setMunicipalityId(firstMuni.id);
        setLocationLabel(formatMunicipalityShort(firstMuni.name, defaultState.code));
      }
    }
  }, [mode, catalogs, myProfile, municipalityId]);

  const isOvernight =
    /^\d{2}:\d{2}$/.test(startTime) && /^\d{2}:\d{2}$/.test(endTime) && endTime < startTime;

  const toggleInstrument = (id: number) => {
    setInstrumentIds((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((item) => item !== id);
        if (primaryInstrumentId === id) {
          setPrimaryInstrumentId(next[0]);
        }
        return next;
      }
      const next = [...prev, id];
      if (!primaryInstrumentId) {
        setPrimaryInstrumentId(id);
      }
      return next;
    });
  };

  const toggleGenre = (id: number) => {
    setGenreIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handlePressSubmit = async () => {
    setLocalError(null);
    setFieldErrors({});

    const parsedPay = Number.parseInt(estimatedPay.replace(/\D/g, ''), 10);
    const parsed = createGigRequestSchema.safeParse({
      title,
      municipalityId,
      zoneDetail: zoneDetail.trim() || undefined,
      eventDate: eventDate.trim(),
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      estimatedPayMxn: Number.isNaN(parsedPay) ? 0 : parsedPay,
      dressCode,
      dressCodeNotes: dressCodeNotes.trim() || undefined,
      slotsNeeded,
      isUrgent,
      notes: notes.trim() || undefined,
      instrumentIds,
      primaryInstrumentId,
      genreIds,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setLocalError('Revisa los campos marcados antes de guardar.');
      return;
    }

    await onSubmit(parsed.data);
  };

  const bannerError = externalError ?? localError;

  return (
    <>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>{heading}</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subheading}</Text>
          </View>

          {showWhatsappGate ? <WhatsappRequiredBanner context="publish" /> : null}

          {lockScheduleAndLocation ? (
            <View
              style={[
                styles.infoBanner,
                { backgroundColor: colors.infoBg, borderColor: colors.infoBorder },
              ]}
            >
              <Ionicons name="information-circle-outline" size={18} color={colors.infoText} />
              <Text style={[styles.infoBannerText, { color: colors.infoText }]}>
                Ya tienes {acceptedCount}{' '}
                {acceptedCount === 1 ? 'músico confirmado' : 'músicos confirmados'}. Puedes editar
                título, pago, vestimenta, notas o ampliar vacantes, pero la fecha, horario y
                municipio quedan fijos.
              </Text>
            </View>
          ) : null}

          {bannerError ? (
            <View
              style={[
                styles.errorBanner,
                { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
            >
              <Text style={[styles.errorBannerText, { color: colors.dangerText }]}>
                {bannerError}
              </Text>
            </View>
          ) : null}

          {/* Card 1: Title, Date & Schedule */}
          <Card style={styles.section}>
            <SectionHeading title="Título, fecha y horario" />

            <Input
              label="Título del hueso"
              placeholder="Ej. Se busca trompetista para boda"
              leftIcon="create-outline"
              surface="inner"
              value={title}
              onChangeText={setTitle}
              error={fieldErrors.title}
            />

            {!lockScheduleAndLocation ? (
              <View style={styles.quickDateRow}>
                <Chip
                  label="Hoy"
                  selected={eventDate === getTodayIsoDate()}
                  onPress={() => setEventDate(getTodayIsoDate())}
                />
                <Chip
                  label="Mañana"
                  selected={eventDate === getTomorrowIsoDate()}
                  onPress={() => setEventDate(getTomorrowIsoDate())}
                />
              </View>
            ) : null}

            <Input
              label="Fecha del evento (AAAA-MM-DD)"
              placeholder="2026-12-20"
              leftIcon="calendar-outline"
              surface="inner"
              value={eventDate}
              onChangeText={setEventDate}
              editable={!lockScheduleAndLocation}
              error={fieldErrors.eventDate}
            />

            <View style={styles.rowTwo}>
              <Input
                label="Inicio (24h)"
                placeholder="20:00"
                leftIcon="time-outline"
                surface="inner"
                value={startTime}
                onChangeText={setStartTime}
                editable={!lockScheduleAndLocation}
                error={fieldErrors.startTime}
                containerStyle={styles.flex}
              />
              <Input
                label="Fin (24h)"
                placeholder="02:00"
                leftIcon="time-outline"
                surface="inner"
                value={endTime}
                onChangeText={setEndTime}
                editable={!lockScheduleAndLocation}
                error={fieldErrors.endTime}
                containerStyle={styles.flex}
              />
            </View>

            {isOvernight ? (
              <Badge label="Termina en la madrugada del día siguiente (+1 día)" tone="accent" />
            ) : null}
          </Card>

          {/* Card 2: Location */}
          <Card style={styles.section}>
            <SectionHeading title="Ubicación" />

            <View style={styles.fieldBlock}>
              <Text style={[styles.label, { color: colors.textSoft }]}>Municipio</Text>
              <Pressable
                disabled={lockScheduleAndLocation}
                onPress={() => setLocationModalOpen(true)}
                style={[
                  styles.locationSelector,
                  {
                    backgroundColor: colors.innerCard,
                    borderColor: fieldErrors.municipalityId ? colors.dangerBorder : colors.border,
                    opacity: lockScheduleAndLocation ? 0.6 : 1,
                  },
                ]}
              >
                <Ionicons name="location-outline" size={18} color={colors.accent} />
                <Text
                  style={[
                    styles.locationSelectorText,
                    { color: locationLabel ? colors.textPrimary : colors.textMuted },
                  ]}
                  numberOfLines={1}
                >
                  {locationLabel || 'Buscar municipio (ej. Coita, Tuxtla, CDMX)...'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>
              {fieldErrors.municipalityId ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>
                  {fieldErrors.municipalityId}
                </Text>
              ) : null}
            </View>

            <Input
              label="Zona / referencia (opcional)"
              placeholder="Ej. Salón campestre, salida poniente"
              leftIcon="navigate-outline"
              surface="inner"
              value={zoneDetail}
              onChangeText={setZoneDetail}
              error={fieldErrors.zoneDetail}
            />
          </Card>

          {/* Card 3: Pay, Slots & Urgent Switch */}
          <Card style={styles.section}>
            <SectionHeading title="Pago y urgencia" />

            <View style={styles.rowTwo}>
              <Input
                label="Pago estimado MXN"
                placeholder="1800"
                surface="inner"
                keyboardType="number-pad"
                leftElement={<Text style={[styles.currencySign, { color: colors.accent }]}>$</Text>}
                rightElement={
                  <Text style={[styles.currencyCode, { color: colors.textMuted }]}>MXN</Text>
                }
                value={estimatedPay}
                onChangeText={setEstimatedPay}
                error={fieldErrors.estimatedPayMxn}
                containerStyle={styles.flex}
              />

              <View style={styles.stepperCol}>
                <Text style={[styles.label, { color: colors.textSoft }]}>Vacantes</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={[
                      styles.stepperBtn,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
                    ]}
                    onPress={() => setSlotsNeeded((n) => Math.max(minSlots, n - 1))}
                  >
                    <Text style={[styles.stepperBtnText, { color: colors.textPrimary }]}>−</Text>
                  </Pressable>
                  <Text style={[styles.stepperVal, tabularNums, { color: colors.textPrimary }]}>
                    {slotsNeeded}
                  </Text>
                  <Pressable
                    style={[
                      styles.stepperBtn,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
                    ]}
                    onPress={() => setSlotsNeeded((n) => Math.min(20, n + 1))}
                  >
                    <Text style={[styles.stepperBtnText, { color: colors.textPrimary }]}>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            <View
              style={[
                styles.switchRow,
                {
                  backgroundColor: colors.innerCard,
                  borderColor: isUrgent ? colors.urgent : colors.border,
                },
              ]}
            >
              <View style={styles.switchTitleRow}>
                <View style={[styles.urgentDot, { backgroundColor: colors.urgent }]} />
                <View style={styles.switchTextCol}>
                  <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
                    Marcar como urgente
                  </Text>
                  <Text style={[styles.helper, { color: colors.textMuted }]}>
                    Destaca este hueso arriba del feed.
                  </Text>
                </View>
              </View>
              <Switch
                value={isUrgent}
                onValueChange={setIsUrgent}
                trackColor={{ false: colors.chipBg, true: colors.urgent }}
                thumbColor={isUrgent ? '#FFFFFF' : colors.textSecondary}
              />
            </View>
          </Card>

          {/* Card 4: Instruments, Genres, Dress Code & Notes */}
          <Card style={styles.section}>
            <SectionHeading title="Instrumentos, géneros y detalles" />

            <View style={styles.fieldBlock}>
              <Text style={[styles.label, { color: colors.textSoft }]}>Instrumento requerido</Text>
              <View style={styles.wrapChips}>
                {catalogs?.instruments.map((inst) => (
                  <Chip
                    key={inst.id}
                    label={inst.name}
                    selected={instrumentIds.includes(inst.id)}
                    onPress={() => toggleInstrument(inst.id)}
                  />
                ))}
              </View>
              {fieldErrors.instrumentIds ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>
                  {fieldErrors.instrumentIds}
                </Text>
              ) : null}
            </View>

            {instrumentIds.length > 1 ? (
              <View style={styles.fieldBlock}>
                <Text style={[styles.label, { color: colors.textSoft }]}>
                  Instrumento principal buscado
                </Text>
                <View style={styles.wrapChips}>
                  {instrumentIds.map((id) => {
                    const inst = catalogs?.instruments.find((i) => i.id === id);
                    if (!inst) {
                      return null;
                    }
                    return (
                      <Chip
                        key={id}
                        label={`${inst.name}${primaryInstrumentId === id ? ' ★' : ''}`}
                        selected={primaryInstrumentId === id}
                        onPress={() => setPrimaryInstrumentId(id)}
                      />
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={styles.fieldBlock}>
              <Text style={[styles.label, { color: colors.textSoft }]}>Géneros musicales</Text>
              <View style={styles.wrapChips}>
                {catalogs?.genres.map((genre) => (
                  <Chip
                    key={genre.id}
                    label={genre.name}
                    selected={genreIds.includes(genre.id)}
                    onPress={() => toggleGenre(genre.id)}
                  />
                ))}
              </View>
              {fieldErrors.genreIds ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>
                  {fieldErrors.genreIds}
                </Text>
              ) : null}
            </View>

            <View style={styles.fieldBlock}>
              <Text style={[styles.label, { color: colors.textSoft }]}>Vestimenta</Text>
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
            </View>

            <Input
              label="Detalles de vestimenta (opcional)"
              placeholder="Ej. Guayabera blanca y pantalón negro"
              leftIcon="shirt-outline"
              surface="inner"
              value={dressCodeNotes}
              onChangeText={setDressCodeNotes}
              error={fieldErrors.dressCodeNotes}
            />

            <Input
              label="Notas de repertorio o logística (opcional)"
              placeholder="Ej. Llegar 30 min antes para prueba de sonido, llevamos audio..."
              surface="inner"
              multiline
              value={notes}
              onChangeText={setNotes}
              error={fieldErrors.notes}
            />
          </Card>

          <Button
            title={mode === 'create' ? `${submitLabel} →` : submitLabel}
            onPress={() => void handlePressSubmit()}
            loading={submitting}
            style={styles.submitBtn}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <LocationPickerModal
        visible={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        mode="select"
        title="Ubicación del evento"
        selectedStateId={selectedStateId}
        selectedMunicipalityId={municipalityId}
        defaultStateId={myProfile?.location?.state.id}
        onSelectLocation={(loc) => {
          setSelectedStateId(loc.stateId);
          setMunicipalityId(loc.municipalityId);
          if (loc.municipalityName && loc.stateCode) {
            setLocationLabel(formatMunicipalityShort(loc.municipalityName, loc.stateCode));
          }
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  header: {
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h1,
  },
  subtitle: {
    ...typography.body,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  infoBannerText: {
    ...typography.caption,
    flex: 1,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: {
    ...typography.caption,
  },
  section: {
    gap: spacing.md,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
  },
  helper: {
    ...typography.micro,
    letterSpacing: 0,
  },
  errorText: {
    ...typography.caption,
  },
  currencySign: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
  },
  currencyCode: {
    ...typography.captionStrong,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  switchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  urgentDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  switchTextCol: {
    flex: 1,
    gap: 2,
  },
  switchLabel: {
    ...typography.bodySemiBold,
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
  locationSelectorText: {
    ...typography.body,
    flex: 1,
  },
  quickDateRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stepperCol: {
    gap: spacing.xs,
    width: 120,
  },
  stepper: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  stepperBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    ...typography.h2,
  },
  stepperVal: {
    ...typography.h3,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  submitBtn: {
    minHeight: 52,
    marginTop: spacing.xs,
  },
});
