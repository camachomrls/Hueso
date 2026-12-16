import { Ionicons } from '@expo/vector-icons';
import {
  createGigRequestSchema,
  DRESS_CODES,
  DRESS_CODE_LABELS,
  ERROR_CODES,
  type DressCode,
} from '@hueso/shared';
import { useRouter } from 'expo-router';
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
import { WhatsappRequiredBanner } from '../../src/components/ui/WhatsappRequiredBanner';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { formatMunicipalityShort, getTodayIsoDate, getTomorrowIsoDate } from '../../src/lib/format';
import {
  useCatalogBootstrapQuery,
  useCreateGigMutation,
  useMyProfileQuery,
} from '../../src/lib/query-hooks';
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../src/theme/tokens';

export default function PublishGigScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { data: catalogs } = useCatalogBootstrapQuery();
  const { data: myProfile } = useMyProfileQuery();
  const createGigMutation = useCreateGigMutation();

  const [title, setTitle] = useState('');
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(undefined);
  const [municipalityId, setMunicipalityId] = useState<number | undefined>(undefined);
  const [locationLabel, setLocationLabel] = useState('');
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const [zoneDetail, setZoneDetail] = useState('');
  const [eventDate, setEventDate] = useState(getTomorrowIsoDate());
  const [startTime, setStartTime] = useState('20:00');
  const [endTime, setEndTime] = useState('23:30');
  const [estimatedPay, setEstimatedPay] = useState('1800');
  const [slotsNeeded, setSlotsNeeded] = useState(1);
  const [dressCode, setDressCode] = useState<DressCode>('FORMAL');
  const [dressCodeNotes, setDressCodeNotes] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [notes, setNotes] = useState('');
  const [instrumentIds, setInstrumentIds] = useState<number[]>([]);
  const [primaryInstrumentId, setPrimaryInstrumentId] = useState<number | undefined>(undefined);
  const [genreIds, setGenreIds] = useState<number[]>([]);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showWhatsappGate, setShowWhatsappGate] = useState(false);

  useEffect(() => {
    if (!catalogs || municipalityId !== undefined) {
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
  }, [catalogs, myProfile, municipalityId]);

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

  const handleSubmit = async () => {
    setErrorMsg(null);
    setFieldErrors({});
    setShowWhatsappGate(false);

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
      setErrorMsg('Revisa los campos marcados antes de publicar.');
      return;
    }

    try {
      const created = await createGigMutation.mutateAsync(parsed.data);
      setTitle('');
      setZoneDetail('');
      setDressCodeNotes('');
      setNotes('');
      setInstrumentIds([]);
      setPrimaryInstrumentId(undefined);
      setGenreIds([]);
      setIsUrgent(false);
      router.push(`/gig/${created.id}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === ERROR_CODES.WHATSAPP_PHONE_REQUIRED) {
          setShowWhatsappGate(true);
        }
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No pudimos publicar el hueso. Intenta de nuevo.');
      }
    }
  };

  return (
    <ScreenContainer maxWidth={contentWidths.detail}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Publicar un hueso</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Encuentra suplentes o refuerzos disponibles en tu zona.
            </Text>
          </View>

          {!user?.whatsappPhone || showWhatsappGate ? (
            <WhatsappRequiredBanner context="publish" />
          ) : null}

          {errorMsg ? (
            <View
              style={[
                styles.errorBanner,
                { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
            >
              <Text style={[styles.errorBannerText, { color: colors.dangerText }]}>{errorMsg}</Text>
            </View>
          ) : null}

          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              1. Datos del evento
            </Text>
            <Input
              label="Título del hueso"
              placeholder="Ej. Suplencia urgente de trompeta o marimba"
              value={title}
              onChangeText={setTitle}
              error={fieldErrors.title}
            />

            <View
              style={[
                styles.switchRow,
                { backgroundColor: colors.chipBg, borderColor: colors.border },
              ]}
            >
              <View style={styles.switchTextCol}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Suplencia urgente
                </Text>
                <Text style={[styles.helper, { color: colors.textMuted }]}>
                  Destaca este hueso arriba del feed.
                </Text>
              </View>
              <Switch
                value={isUrgent}
                onValueChange={setIsUrgent}
                trackColor={{ false: colors.border, true: colors.urgent }}
                thumbColor={isUrgent ? '#FFFFFF' : colors.textSecondary}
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
                  {
                    backgroundColor: colors.card,
                    borderColor: fieldErrors.municipalityId ? colors.dangerBorder : colors.border,
                  },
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
              {fieldErrors.municipalityId ? (
                <Text style={[styles.errorText, { color: colors.dangerText }]}>
                  {fieldErrors.municipalityId}
                </Text>
              ) : null}
            </View>

            <Input
              label="Colonia, salón o zona (opcional)"
              placeholder="Ej. Salón Terán, Zona Centro..."
              value={zoneDetail}
              onChangeText={setZoneDetail}
              error={fieldErrors.zoneDetail}
            />
          </Card>

          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              2. Fecha, horario y pago
            </Text>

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

            <Input
              label="Fecha del evento (AAAA-MM-DD)"
              placeholder="2026-12-20"
              value={eventDate}
              onChangeText={setEventDate}
              error={fieldErrors.eventDate}
            />

            <View style={styles.rowTwo}>
              <Input
                label="Hora inicio (24h)"
                placeholder="20:00"
                value={startTime}
                onChangeText={setStartTime}
                error={fieldErrors.startTime}
                containerStyle={styles.flex}
              />
              <Input
                label="Hora fin (24h)"
                placeholder="02:00"
                value={endTime}
                onChangeText={setEndTime}
                error={fieldErrors.endTime}
                containerStyle={styles.flex}
              />
            </View>

            {isOvernight ? (
              <Badge label="Termina en la madrugada del día siguiente (+1 día)" tone="accent" />
            ) : null}

            <View style={styles.rowTwo}>
              <Input
                label="Pago estimado (MXN)"
                placeholder="1800"
                keyboardType="number-pad"
                value={estimatedPay}
                onChangeText={setEstimatedPay}
                error={fieldErrors.estimatedPayMxn}
                containerStyle={styles.flex}
              />
              <View style={styles.stepperCol}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Vacantes</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={[
                      styles.stepperBtn,
                      { backgroundColor: colors.chipBg, borderColor: colors.border },
                    ]}
                    onPress={() => setSlotsNeeded((n) => Math.max(1, n - 1))}
                  >
                    <Text style={[styles.stepperBtnText, { color: colors.textPrimary }]}>−</Text>
                  </Pressable>
                  <Text style={[styles.stepperVal, tabularNums, { color: colors.textPrimary }]}>
                    {slotsNeeded}
                  </Text>
                  <Pressable
                    style={[
                      styles.stepperBtn,
                      { backgroundColor: colors.chipBg, borderColor: colors.border },
                    ]}
                    onPress={() => setSlotsNeeded((n) => Math.min(20, n + 1))}
                  >
                    <Text style={[styles.stepperBtnText, { color: colors.textPrimary }]}>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Card>

          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              3. Instrumentos y géneros
            </Text>

            <View style={styles.fieldBlock}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Instrumentos requeridos
              </Text>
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
                <Text style={[styles.label, { color: colors.textSecondary }]}>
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
              <Text style={[styles.label, { color: colors.textSecondary }]}>Géneros musicales</Text>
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
          </Card>

          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              4. Vestimenta y detalles
            </Text>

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
              label="Detalles de vestimenta (opcional)"
              placeholder="Ej. Guayabera blanca y pantalón negro"
              value={dressCodeNotes}
              onChangeText={setDressCodeNotes}
              error={fieldErrors.dressCodeNotes}
            />

            <Input
              label="Notas de repertorio o logística (opcional)"
              placeholder="Ej. Soundcheck 19:00, llevamos audio..."
              multiline
              value={notes}
              onChangeText={setNotes}
              error={fieldErrors.notes}
            />
          </Card>

          <Button
            title="Publicar hueso"
            onPress={() => void handleSubmit()}
            loading={createGigMutation.isPending}
            icon="send-outline"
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
  header: {
    gap: spacing.xs,
  },
  title: {
    ...typography.h1,
  },
  subtitle: {
    ...typography.body,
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
  sectionTitle: {
    ...typography.h3,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
  },
  helper: {
    ...typography.caption,
  },
  errorText: {
    ...typography.caption,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  switchTextCol: {
    flex: 1,
    gap: 2,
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
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  stepperBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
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
});
