import { ERROR_CODES, type CreateGigRequest } from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { GigForm } from '../../src/components/GigForm';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { useCreateGigMutation } from '../../src/lib/query-hooks';
import { contentWidths } from '../../src/theme/tokens';

export default function PublishGigScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const createGigMutation = useCreateGigMutation();

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showWhatsappGate, setShowWhatsappGate] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const handleSubmit = async (payload: CreateGigRequest) => {
    setErrorMsg(null);
    setShowWhatsappGate(false);

    try {
      const created = await createGigMutation.mutateAsync(payload);
      setResetSignal((n) => n + 1);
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
      <GigForm
        mode="create"
        heading="Publicar un hueso"
        subheading="Encuentra suplentes o refuerzos disponibles en tu zona."
        submitLabel="Publicar hueso"
        submitting={createGigMutation.isPending}
        errorMsg={errorMsg}
        showWhatsappGate={!user?.whatsappPhone || showWhatsappGate}
        resetSignal={resetSignal}
        onSubmit={handleSubmit}
      />
    </ScreenContainer>
  );
}
