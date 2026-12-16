import { Ionicons } from '@expo/vector-icons';
import {
  APPLICATION_STATUS_LABELS,
  DRESS_CODE_LABELS,
  ERROR_CODES,
  GIG_STATUS_LABELS,
  PROFICIENCY_LEVEL_LABELS,
  type OrganizerApplicationDto,
} from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, type BadgeTone } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Chip } from '../../src/components/ui/Chip';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { WhatsappRequiredBanner } from '../../src/components/ui/WhatsappRequiredBanner';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import {
  formatGigDate,
  formatGigTimeRange,
  formatMxn,
  openExternalUrl,
} from '../../src/lib/format';
import {
  useApplyToGigMutation,
  useDecideApplicationMutation,
  useGigApplicationsQuery,
  useGigDetailQuery,
  useRevokeApplicationMutation,
  useUpdateGigStatusMutation,
  useWithdrawApplicationMutation,
} from '../../src/lib/query-hooks';
import { colors, radii, spacing, typography } from '../../src/theme/tokens';

function appBadgeTone(status: OrganizerApplicationDto['status']): BadgeTone {
  switch (status) {
    case 'ACCEPTED':
      return 'success';
    case 'PENDING':
      return 'accent';
    case 'REJECTED':
    case 'REVOKED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export default function GigDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gigId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { user } = useAuth();

  const detailQuery = useGigDetailQuery(gigId);
  const gig = detailQuery.data;
  const isOwner = Boolean(gig?.viewerContext?.isOwner);

  const applicationsQuery = useGigApplicationsQuery(gigId, isOwner);
  const applyMutation = useApplyToGigMutation(gigId);
  const withdrawMutation = useWithdrawApplicationMutation(gigId);
  const decideMutation = useDecideApplicationMutation(gigId);
  const revokeMutation = useRevokeApplicationMutation(gigId);
  const updateStatusMutation = useUpdateGigStatusMutation(gigId);

  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<number | undefined>(undefined);
  const [pitchNote, setPitchNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [showWhatsappGate, setShowWhatsappGate] = useState(false);

  useEffect(() => {
    if (gig && selectedInstrumentId === undefined) {
      const primary = gig.instruments.find((i) => i.isPrimary) ?? gig.instruments[0];
      if (primary) {
        setSelectedInstrumentId(primary.instrument.id);
      }
    }
  }, [gig, selectedInstrumentId]);

  const handleApply = async () => {
    setActionError(null);
    setShowWhatsappGate(false);
    try {
      await applyMutation.mutateAsync({
        matchedInstrumentId: selectedInstrumentId,
        note: pitchNote.trim() || undefined,
      });
      setApplyModalOpen(false);
      setPitchNote('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === ERROR_CODES.WHATSAPP_PHONE_REQUIRED) {
          setApplyModalOpen(false);
          setShowWhatsappGate(true);
        }
        setActionError(err.message);
      } else {
        setActionError('No pudimos enviar tu postulación.');
      }
    }
  };

  const handleOrganizerDecision = async (applicationId: string, decision: 'ACCEPT' | 'REJECT') => {
    setActionError(null);
    try {
      await decideMutation.mutateAsync({ applicationId, decision });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'No pudimos actualizar la postulación.',
      );
    }
  };

  const handleRevoke = async (applicationId: string) => {
    setActionError(null);
    try {
      await revokeMutation.mutateAsync({ applicationId, body: { reopenGig: true } });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'No pudimos dar de baja al músico.',
      );
    }
  };

  const handleGigStatusChange = async (status: 'OPEN' | 'FILLED' | 'CANCELLED') => {
    setActionError(null);
    try {
      await updateStatusMutation.mutateAsync({ status });
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'No pudimos cambiar el estado del hueso.',
      );
    }
  };

  if (detailQuery.isLoading) {
    return (
      <ScreenContainer>
        <View style={styles.padding}>
          <GigCardSkeleton />
          <GigCardSkeleton />
        </View>
      </ScreenContainer>
    );
  }

  if (!gig) {
    return (
      <ScreenContainer>
        <EmptyState
          icon="alert-circle-outline"
          title="No encontramos este hueso"
          description="Es posible que haya sido eliminado o la ruta sea incorrecta."
          actionLabel="Volver"
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const myApp = gig.viewerContext?.myApplication ?? null;

  return (
    <ScreenContainer>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          <Text style={styles.backText}>Volver</Text>
        </Pressable>
        <Badge
          label={GIG_STATUS_LABELS[gig.status]}
          tone={
            gig.status === 'OPEN'
              ? 'success'
              : gig.status === 'FILLED'
                ? 'accent'
                : gig.status === 'CANCELLED'
                  ? 'danger'
                  : 'neutral'
          }
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {showWhatsappGate ? <WhatsappRequiredBanner context="apply" /> : null}

        {actionError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{actionError}</Text>
          </View>
        ) : null}

        <Card accentLeft={gig.isUrgent} style={styles.mainCard}>
          <View style={styles.badgesRow}>
            {gig.isUrgent ? <Badge label="Suplencia urgente" tone="urgent" /> : null}
            <Badge label={formatMxn(gig.estimatedPayMxn)} tone="accent" />
          </View>

          <Text style={styles.title}>{gig.title}</Text>

          <View style={styles.metaList}>
            <View style={styles.metaRow}>
              <Ionicons name="calendar-outline" size={16} color={colors.accentHover} />
              <Text style={styles.metaText}>
                {formatGigDate(gig.eventDate)} ({gig.eventDate}) ·{' '}
                {formatGigTimeRange(gig.startTime, gig.endTime, gig.endsNextDay)}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={16} color={colors.accentHover} />
              <Text style={styles.metaText}>
                {gig.municipality.name}, {gig.state.name}
                {gig.zoneDetail ? ` · ${gig.zoneDetail}` : ''}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="shirt-outline" size={16} color={colors.accentHover} />
              <Text style={styles.metaText}>
                Vestimenta: {DRESS_CODE_LABELS[gig.dressCode]}
                {gig.dressCodeNotes ? ` (${gig.dressCodeNotes})` : ''}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="people-outline" size={16} color={colors.accentHover} />
              <Text style={styles.metaText}>
                Vacantes cubiertas: {gig.acceptedCount} de {gig.slotsNeeded} · Publicado por{' '}
                {gig.organizer.displayName}
              </Text>
            </View>
          </View>

          <View style={styles.tagsWrap}>
            {gig.instruments.map((item) => (
              <Badge
                key={item.instrument.id}
                label={item.isPrimary ? `${item.instrument.name} ★` : item.instrument.name}
                tone={item.isPrimary ? 'accent' : 'neutral'}
              />
            ))}
            {gig.genres.map((genre) => (
              <Badge key={genre.id} label={genre.name} tone="neutral" />
            ))}
          </View>

          {gig.notes ? (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>Notas del organizador</Text>
              <Text style={styles.notesText}>{gig.notes}</Text>
            </View>
          ) : null}
        </Card>

        {/* APPLICANT VIEW */}
        {!isOwner ? (
          <Card style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Tu postulación</Text>

            {myApp ? (
              <View style={styles.myAppBlock}>
                <View style={styles.rowBetween}>
                  <Badge
                    label={`Estado: ${APPLICATION_STATUS_LABELS[myApp.status]}`}
                    tone={appBadgeTone(myApp.status)}
                  />
                  {myApp.matchedInstrument ? (
                    <Text style={styles.caption}>{myApp.matchedInstrument.name}</Text>
                  ) : null}
                </View>

                {myApp.note ? <Text style={styles.notesText}>“{myApp.note}”</Text> : null}

                {myApp.whatsappHandoff ? (
                  <View style={styles.handoffBox}>
                    <Text style={styles.handoffCopy}>
                      ¡Quedaste confirmado! Coordina los últimos detalles directamente por WhatsApp
                      con {myApp.whatsappHandoff.targetName}.
                    </Text>
                    <Button
                      title={`Abrir WhatsApp (${myApp.whatsappHandoff.targetName})`}
                      variant="whatsapp"
                      icon="logo-whatsapp"
                      onPress={() => void openExternalUrl(myApp.whatsappHandoff!.url)}
                    />
                  </View>
                ) : null}

                {myApp.status === 'PENDING' ? (
                  <Button
                    title="Retirar postulación"
                    variant="secondary"
                    loading={withdrawMutation.isPending}
                    onPress={() => void withdrawMutation.mutateAsync(myApp.id)}
                  />
                ) : null}
              </View>
            ) : gig.status === 'OPEN' ? (
              <View style={styles.myAppBlock}>
                {!user?.whatsappPhone ? <WhatsappRequiredBanner context="apply" /> : null}
                <Button
                  title="Postularme a este hueso"
                  icon="hand-left-outline"
                  onPress={() => {
                    setActionError(null);
                    setApplyModalOpen(true);
                  }}
                />
              </View>
            ) : (
              <Text style={styles.caption}>
                Este hueso ya no admite nuevas postulaciones ({GIG_STATUS_LABELS[gig.status]}).
              </Text>
            )}
          </Card>
        ) : (
          /* ORGANIZER VIEW */
          <>
            <Card style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Controles de organizador</Text>
              <View style={styles.orgActionsRow}>
                {gig.status === 'OPEN' ? (
                  <Button
                    title="Marcar cubierto"
                    variant="secondary"
                    loading={updateStatusMutation.isPending}
                    onPress={() => void handleGigStatusChange('FILLED')}
                    style={styles.flex}
                  />
                ) : null}
                {gig.status === 'FILLED' && gig.acceptedCount < gig.slotsNeeded ? (
                  <Button
                    title="Reabrir hueso"
                    variant="secondary"
                    loading={updateStatusMutation.isPending}
                    onPress={() => void handleGigStatusChange('OPEN')}
                    style={styles.flex}
                  />
                ) : null}
                {gig.status === 'OPEN' || gig.status === 'FILLED' ? (
                  <Button
                    title="Cancelar hueso"
                    variant="danger"
                    loading={updateStatusMutation.isPending}
                    onPress={() => void handleGigStatusChange('CANCELLED')}
                    style={styles.flex}
                  />
                ) : null}
              </View>
            </Card>

            <View style={styles.applicantsHeader}>
              <Text style={styles.sectionTitle}>
                Postulantes ({applicationsQuery.data?.data.length ?? 0})
              </Text>
            </View>

            {applicationsQuery.isLoading ? (
              <GigCardSkeleton />
            ) : (applicationsQuery.data?.data.length ?? 0) === 0 ? (
              <Card>
                <Text style={styles.caption}>
                  Aún no hay músicos postulados. Cuando alguien se postule, aparecerá aquí con su
                  instrumento y enlaces de portafolio.
                </Text>
              </Card>
            ) : (
              applicationsQuery.data?.data.map((app) => (
                <Card key={app.id} style={styles.applicantCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.applicantName}>{app.applicantProfile.displayName}</Text>
                    <Badge
                      label={APPLICATION_STATUS_LABELS[app.status]}
                      tone={appBadgeTone(app.status)}
                    />
                  </View>

                  <View style={styles.badgesRow}>
                    {app.instrumentMatch ? (
                      <Badge label="Coincide en instrumento" tone="success" />
                    ) : null}
                    {app.applicantProfile.ownsInstrument ? (
                      <Badge label="Instrumento propio" tone="neutral" />
                    ) : null}
                    {app.applicantProfile.ownsTransportation ? (
                      <Badge label="Transporte propio" tone="neutral" />
                    ) : null}
                  </View>

                  <Text style={styles.caption}>
                    {app.applicantProfile.location
                      ? `${app.applicantProfile.location.municipality.name}, ${app.applicantProfile.location.state.name} · `
                      : ''}
                    {app.applicantProfile.yearsExperience} años de experiencia
                  </Text>

                  {app.applicantProfile.instruments.length > 0 ? (
                    <Text style={styles.caption}>
                      Instrumentos:{' '}
                      {app.applicantProfile.instruments
                        .map(
                          (pi) =>
                            `${pi.instrument.name} (${PROFICIENCY_LEVEL_LABELS[pi.proficiencyLevel]})`,
                        )
                        .join(', ')}
                    </Text>
                  ) : null}

                  {app.note ? <Text style={styles.notesText}>“{app.note}”</Text> : null}

                  {app.applicantProfile.portfolioLinks.length > 0 ? (
                    <View style={styles.linksRow}>
                      {app.applicantProfile.portfolioLinks.map((link) => (
                        <Chip
                          key={link.id}
                          label={link.label}
                          onPress={() => void openExternalUrl(link.url)}
                        />
                      ))}
                    </View>
                  ) : null}

                  {app.status === 'PENDING' ? (
                    <View style={styles.orgActionsRow}>
                      <Button
                        title="Aceptar"
                        icon="checkmark-outline"
                        loading={decideMutation.isPending}
                        onPress={() => void handleOrganizerDecision(app.id, 'ACCEPT')}
                        style={styles.flex}
                      />
                      <Button
                        title="Rechazar"
                        variant="danger"
                        loading={decideMutation.isPending}
                        onPress={() => void handleOrganizerDecision(app.id, 'REJECT')}
                        style={styles.flex}
                      />
                    </View>
                  ) : null}

                  {app.status === 'ACCEPTED' ? (
                    <View style={styles.myAppBlock}>
                      {app.whatsappHandoff ? (
                        <Button
                          title={`Abrir WhatsApp (${app.whatsappHandoff.targetName})`}
                          variant="whatsapp"
                          icon="logo-whatsapp"
                          onPress={() => void openExternalUrl(app.whatsappHandoff!.url)}
                        />
                      ) : null}
                      {(gig.status === 'OPEN' || gig.status === 'FILLED') && (
                        <Button
                          title="Dar de baja (reabrir vacante)"
                          variant="danger"
                          loading={revokeMutation.isPending}
                          onPress={() => void handleRevoke(app.id)}
                        />
                      )}
                    </View>
                  ) : null}
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={applyModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setApplyModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Postularme al hueso</Text>
              <Pressable onPress={() => setApplyModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.textPrimary} />
              </Pressable>
            </View>

            {gig.instruments.length > 0 ? (
              <View style={styles.modalField}>
                <Text style={styles.captionStrong}>Instrumento con el que cubres</Text>
                <View style={styles.tagsWrap}>
                  {gig.instruments.map((item) => (
                    <Chip
                      key={item.instrument.id}
                      label={item.instrument.name}
                      selected={selectedInstrumentId === item.instrument.id}
                      onPress={() => setSelectedInstrumentId(item.instrument.id)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <Input
              label="Nota breve para el organizador (opcional)"
              placeholder="Ej. Tengo transporte propio y repertorio completo."
              multiline
              value={pitchNote}
              onChangeText={setPitchNote}
            />

            {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}

            <Button
              title="Enviar postulación"
              loading={applyMutation.isPending}
              onPress={() => void handleApply()}
            />
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  padding: { padding: spacing.lg, gap: spacing.md },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  backText: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  scroll: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  errorBanner: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  mainCard: {
    gap: spacing.md,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  metaList: {
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  metaText: {
    ...typography.body,
    color: colors.textSecondary,
    flex: 1,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  notesBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  notesLabel: {
    ...typography.captionStrong,
    color: colors.accentHover,
  },
  notesText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  sectionCard: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  myAppBlock: {
    gap: spacing.md,
  },
  handoffBox: {
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  handoffCopy: {
    ...typography.caption,
    color: colors.successText,
  },
  orgActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  applicantsHeader: {
    marginTop: spacing.xs,
  },
  applicantCard: {
    gap: spacing.sm,
  },
  applicantName: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  caption: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  captionStrong: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  modalField: {
    gap: spacing.xs,
  },
});
