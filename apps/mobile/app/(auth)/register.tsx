import { registerRequestSchema } from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Chip } from '../../src/components/ui/Chip';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { useCatalogBootstrapQuery } from '../../src/lib/query-hooks';
import { colors, radii, spacing, typography } from '../../src/theme/tokens';

export default function RegisterScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const { data: catalogs } = useCatalogBootstrapQuery();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [selectedMunicipalityId, setSelectedMunicipalityId] = useState<number | undefined>(
    undefined,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const priorityMunicipalities = useMemo(() => {
    if (!catalogs) {
      return [];
    }
    return catalogs.municipalities.slice(0, 8);
  }, [catalogs]);

  const handleRegister = async () => {
    setErrorMsg(null);
    setFieldErrors({});

    const parsed = registerRequestSchema.safeParse({
      displayName,
      email,
      password,
      ...(whatsappPhone.trim() ? { whatsappPhone: whatsappPhone.trim() } : {}),
      ...(selectedMunicipalityId ? { municipalityId: selectedMunicipalityId } : {}),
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
      return;
    }

    setSubmitting(true);
    try {
      await signUp(parsed.data);
      router.replace('/(tabs)');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No pudimos crear tu cuenta. Intenta de nuevo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>Crea tu cuenta en Hueso</Text>
            <Text style={styles.subtitle}>
              Con una sola cuenta puedes cubrir suplencias y también publicar huesos cuando te falte
              un músico.
            </Text>
          </View>

          <Card style={styles.formCard}>
            {errorMsg ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            <Input
              label="Nombre artístico o completo"
              placeholder="Ej. Carlos Marimba"
              value={displayName}
              onChangeText={setDisplayName}
              error={fieldErrors.displayName}
            />

            <Input
              label="Correo electrónico"
              placeholder="tu@correo.mx"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              error={fieldErrors.email}
            />

            <Input
              label="Contraseña (mínimo 8 caracteres)"
              placeholder="••••••••"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              error={fieldErrors.password}
            />

            <Input
              label="WhatsApp (10 dígitos, opcional ahora)"
              placeholder="Ej. 961 123 4567"
              keyboardType="phone-pad"
              value={whatsappPhone}
              onChangeText={setWhatsappPhone}
              error={fieldErrors.whatsappPhone}
              helperText="Privado: solo se muestra cuando aceptas o te aceptan en un hueso."
            />

            {priorityMunicipalities.length > 0 ? (
              <View style={styles.muniSection}>
                <Text style={styles.muniLabel}>Ciudad / municipio (opcional)</Text>
                <View style={styles.muniChips}>
                  {priorityMunicipalities.map((muni) => (
                    <Chip
                      key={muni.id}
                      label={muni.name}
                      selected={selectedMunicipalityId === muni.id}
                      onPress={() =>
                        setSelectedMunicipalityId(
                          selectedMunicipalityId === muni.id ? undefined : muni.id,
                        )
                      }
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <Button
              title="Registrarme"
              onPress={() => void handleRegister()}
              loading={submitting}
            />
          </Card>

          <Button
            title="Ya tengo cuenta — Iniciar sesión"
            variant="ghost"
            onPress={() => router.replace('/(auth)/login')}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  formCard: {
    gap: spacing.md,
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
  muniSection: {
    gap: spacing.xs,
  },
  muniLabel: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  muniChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
