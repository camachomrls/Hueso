import { forgotPasswordRequestSchema } from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandWordmark } from '../../src/components/layout/BrandWordmark';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { ApiClientError, authApi } from '../../src/lib/api-client';
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, typography } from '../../src/theme/tokens';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setFieldError(undefined);
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = forgotPasswordRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Ingresa un correo válido.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.forgotPassword(parsed.data);
      setSuccessMsg(response.message);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'No pudimos enviar el enlace de recuperación. Intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer maxWidth={contentWidths.auth} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <BrandWordmark size="md" />
            <Text style={[styles.title, { color: colors.textPrimary }]}>Recuperar acceso</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Ingresa tu correo y te enviaremos un enlace válido por 30 minutos para cambiar tu
              contraseña.
            </Text>
          </View>

          <Card style={styles.card}>
            {errorMsg ? (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                ]}
              >
                <Text style={[styles.bannerText, { color: colors.dangerText }]}>{errorMsg}</Text>
              </View>
            ) : null}

            {successMsg ? (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: colors.successBg, borderColor: colors.successBorder },
                ]}
              >
                <Text style={[styles.bannerText, { color: colors.successText }]}>{successMsg}</Text>
              </View>
            ) : null}

            <Input
              label="Correo electrónico"
              placeholder="tu@correo.mx"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              error={fieldError}
            />

            <Button
              title="Enviar enlace de recuperación"
              icon="mail-outline"
              loading={submitting}
              onPress={() => void handleSubmit()}
            />

            <Button
              title="Ya tengo un token de recuperación"
              variant="secondary"
              onPress={() => router.push('/(auth)/reset-password')}
            />
          </Card>

          <Button
            title="Volver a iniciar sesión"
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
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    ...typography.h1,
    marginTop: spacing.xs,
  },
  subtitle: {
    ...typography.body,
  },
  card: {
    gap: spacing.md,
  },
  banner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  bannerText: {
    ...typography.caption,
  },
});
