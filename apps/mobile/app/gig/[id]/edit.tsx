import { Ionicons } from '@expo/vector-icons';
import type { CreateGigRequest } from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GigForm, type GigFormValues } from '../../../src/components/GigForm';
import { ResponsiveShell } from '../../../src/components/layout/ResponsiveShell';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { ScreenContainer } from '../../../src/components/ui/ScreenContainer';
import { GigCardSkeleton } from '../../../src/components/ui/Skeleton';
import { ApiClientError } from '../../../src/lib/api-client';
import { formatMunicipalityShort } from '../../../src/lib/format';
import { useGigDetailQuery, useUpdateGigMutation } from '../../../src/lib/query-hooks';
import { useTheme } from '../../../src/theme/theme-context';
import { contentWidths, spacing, typography } from '../../../src/theme/tokens';

export default function EditGigScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gigId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { colors } = useTheme();

  const detailQuery = useGigDetailQuery(gigId);
  const updateGigMutation = useUpdateGigMutation(gigId);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const gig = detailQuery.data;

  const initialValues = useMemo<GigFormValues | undefined>(() => {
    if (!gig) {
      return undefined;
    }
    const primaryInst =
      gig.instruments.find((i) => i.isPrimary)?.instrument.id ?? gig.instruments[0]?.instrument.id;

    return {
      title: gig.title,
      stateId: gig.state.id,
      municipalityId: gig.municipality.id,
      locationLabel: formatMunicipalityShort(gig.municipality.name, gig.state.code),
      zoneDetail: gig.zoneDetail ?? '',
      eventDate: gig.eventDate,
      startTime: gig.startTime,
      endTime: gig.endTime,
      estimatedPay: String(gig.estimatedPayMxn),
      slotsNeeded: gig.slotsNeeded,
      dressCode: gig.dressCode,
      dressCodeNotes: gig.dressCodeNotes ?? '',
      isUrgent: gig.isUrgent,
      notes: gig.notes ?? '',
      instrumentIds: gig.instruments.map((item) => item.instrument.id),
      primaryInstrumentId: primaryInst,
      genreIds: gig.genres.map((genre) => genre.id),
    };
  }, [gig]);

  const handleSubmit = async (payload: CreateGigRequest) => {
    if (!gig) {
      return;
    }
    setErrorMsg(null);
    try {
      const updatePayload =
        gig.acceptedCount > 0
          ? {
              title: payload.title,
              zoneDetail: payload.zoneDetail ?? null,
              estimatedPayMxn: payload.estimatedPayMxn,
              dressCode: payload.dressCode,
              dressCodeNotes: payload.dressCodeNotes ?? null,
              slotsNeeded: payload.slotsNeeded,
              isUrgent: payload.isUrgent,
              notes: payload.notes ?? null,
              instrumentIds: payload.instrumentIds,
              primaryInstrumentId: payload.primaryInstrumentId ?? null,
              genreIds: payload.genreIds,
            }
          : {
              ...payload,
              zoneDetail: payload.zoneDetail ?? null,
              dressCodeNotes: payload.dressCodeNotes ?? null,
              notes: payload.notes ?? null,
              primaryInstrumentId: payload.primaryInstrumentId ?? null,
            };

      await updateGigMutation.mutateAsync(updatePayload);
      router.replace(`/gig/${gig.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'No pudimos guardar los cambios del hueso.',
      );
    }
  };

  if (detailQuery.isLoading) {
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

  if (!gig || !gig.viewerContext?.isOwner || gig.status !== 'OPEN') {
    return (
      <ResponsiveShell activeTab="index">
        <ScreenContainer maxWidth={contentWidths.detail}>
          <EmptyState
            icon="lock-closed-outline"
            title="No puedes editar este hueso"
            description="Solo el organizador puede editar un hueso mientras esté abierto."
            actionLabel="Volver al detalle"
            onAction={() => router.replace(`/gig/${gigId}`)}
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
            <Text style={[styles.backText, { color: colors.textPrimary }]}>Cancelar edición</Text>
          </Pressable>
        </View>

        <GigForm
          mode="edit"
          heading="Editar hueso"
          subheading="Actualiza los detalles de tu vacante antes de cerrarla."
          submitLabel="Guardar cambios"
          initialValues={initialValues}
          acceptedCount={gig.acceptedCount}
          submitting={updateGigMutation.isPending}
          errorMsg={errorMsg}
          onSubmit={handleSubmit}
        />
      </ScreenContainer>
    </ResponsiveShell>
  );
}

const styles = StyleSheet.create({
  padding: {
    padding: spacing.lg,
    gap: spacing.md,
  },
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
    gap: spacing.xs,
  },
  backText: {
    ...typography.bodyMedium,
  },
});
