import {
  createGigRequestSchema,
  DRESS_CODES,
  DRESS_CODE_LABELS,
  ERROR_CODES,
  type DressCode,
} from '@hueso/shared';
import { useRouter } from 'expo-router';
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
import { WhatsappRequiredBanner } from '../../src/components/ui/WhatsappRequiredBanner';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { getTodayIsoDate, getTomorrowIsoDate } from '../../src/lib/format';
import { useCatalogBootstrapQuery, useCreateGigMutation } from '../../src/lib/query-hooks';
import { colors, radii, spacing, typography } from '../../src/theme/tokens';

export default function PublishGigScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: catalogs } = useCatalogBootstrapQuery();
  const createGigMutation = useCreateGigMutation();

  const [title, setTitle] = useState('');
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(undefined);
  const [municipalityId, setMunicipalityId] = useState<number | undefined>(undefined);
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
    if (!catalogs || selectedStateId !== undefined) {
      return;
    }
    const defaultState = catalogs.states[0];
    if (defaultState) {
      setSelectedStateId(defaultState.id);
      const firstMuni = catalogs.municipalities.find((m) => m.stateId === defaultState.id);
      if (firstMuni) {
        setMunicipalityId(firstMuni.id);
      }
    }
  }, [catalogs, selectedStateId]);

  const stateMunicipalities = useMemo(() => {
    if (!catalogs || !selectedStateId) {
      return [];
    }
    return catalogs.municipalities.filter((m) => m.stateId === selectedStateId);
  }, [catalogs, selectedStateId]);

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
    <ScreenContainer>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>Publicar un hueso</Text>
            <Text style={styles.subtitle}>
              Encuentra suplentes o refuerzos disponibles en tu zona.
            </Text>
          </View>

          {!user?.whatsappPhone || showWhatsappGate ? (
            <WhatsappRequiredBanner context="publish" />
          ) : null}

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          ) : null}

          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>1. Datos del evento</Text>
            <Input
              label="Título del hueso"
              placeholder="Ej. Suplencia urgente de trompeta o marimba"
              value={title}
              onChangeText={setTitle}
              error={fieldErrors.title}
            />

            <View style={styles.switchRow}>
              <View style={styles.switchTextCol}>
                <Text style={styles.label}>Suplencia urgente</Text>
                <Text style={styles.helper}>Destaca este hueso arriba del feed.</Text>
              </View>
              <Switch
                value={isUrgent}
                onValueChange={setIsUrgent}
                trackColor={{ false: colors.border, true: colors.urgentBorder }}
                thumbColor={isUrgent ? colors.urgentText : colors.textSecondary}
              />
            </View>

            <View style={styles.fieldBlock}>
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
            </View>

            <View style={styles.fieldBlock}>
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
              {fieldErrors.municipalityId ? (
                <Text style={styles.errorText}>{fieldErrors.municipalityId}</Text>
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
            <Text style={styles.sectionTitle}>2. Fecha, horario y pago</Text>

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
                <Text style={styles.label}>Vacantes</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={styles.stepperBtn}
                    onPress={() => setSlotsNeeded((n) => Math.max(1, n - 1))}
                  >
                    <Text style={styles.stepperBtnText}>−</Text>
                  </Pressable>
                  <Text style={styles.stepperVal}>{slotsNeeded}</Text>
                  <Pressable
                    style={styles.stepperBtn}
                    onPress={() => setSlotsNeeded((n) => Math.min(20, n + 1))}
                  >
                    <Text style={styles.stepperBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Card>

          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>3. Instrumentos y géneros</Text>

            <View style={styles.fieldBlock}>
              <Text style={styles.label}>Instrumentos requeridos</Text>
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
                <Text style={styles.errorText}>{fieldErrors.instrumentIds}</Text>
              ) : null}
            </View>

            {instrumentIds.length > 1 ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Instrumento principal buscado</Text>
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
              <Text style={styles.label}>Géneros musicales</Text>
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
                <Text style={styles.errorText}>{fieldErrors.genreIds}</Text>
              ) : null}
            </View>
          </Card>

          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>4. Vestimenta y detalles</Text>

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
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  errorBanner: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.accentHover,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  switchTextCol: {
    flex: 1,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  helper: {
    ...typography.caption,
    color: colors.textMuted,
  },
  horizontalChips: {
    gap: spacing.xs,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  quickDateRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  stepperCol: {
    gap: spacing.xs,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 46,
  },
  stepperBtn: {
    paddingHorizontal: spacing.md,
    height: '100%',
    justifyContent: 'center',
  },
  stepperBtnText: {
    ...typography.h2,
    color: colors.accentHover,
  },
  stepperVal: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    minWidth: 28,
    textAlign: 'center',
  },
  errorText: {
    ...typography.caption,
    color: colors.dangerText,
  },
});
