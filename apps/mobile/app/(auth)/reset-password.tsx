import { resetPasswordRequestSchema } from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandWordmark } from '../../src/components/layout/BrandWordmark';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { ApiClientError, authApi } from '../../src/lib/api-client';
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, typography } from '../../src/theme/tokens';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();

  const [token, setToken] = useState(typeof params.token === 'string' ? params.token : '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (typeof params.token === 'string' && params.token.trim().length > 0) {
      setToken(params.token.trim());
    }
  }, [params.token]);

  const handleReset = async () => {
    setFieldErrors({});
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword !== confirmPassword) {
      setFieldErrors({ confirmPassword: 'Las contraseñas no coinciden' });
      return;
    }

    const parsed = resetPasswordRequestSchema.safeParse({
      token: token.trim(),
      newPassword,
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
      const response = await authApi.resetPassword(parsed.data);
      setSuccessMsg(response.message);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'No pudimos restablecer tu contraseña. Solicita un nuevo enlace.',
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
            <Text style={[styles.title, { color: colors.textPrimary }]}>Nueva contraseña</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Ingresa el token de recuperación y elige una nueva contraseña segura.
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
              label="Token de recuperación"
              placeholder="Pega aquí el token recibido"
              autoCapitalize="none"
              autoCorrect={false}
              value={token}
              onChangeText={setToken}
              error={fieldErrors.token}
            />

            <Input
              label="Nueva contraseña (mínimo 8 caracteres)"
              placeholder="••••••••"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
              error={fieldErrors.newPassword}
            />

            <Input
              label="Confirmar nueva contraseña"
              placeholder="••••••••"
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              error={fieldErrors.confirmPassword}
            />

            {successMsg ? (
              <Button
                title="Ir a iniciar sesión"
                icon="log-in-outline"
                onPress={() => router.replace('/(auth)/login')}
              />
            ) : (
              <Button
                title="Guardar nueva contraseña"
                icon="checkmark-circle-outline"
                loading={submitting}
                onPress={() => void handleReset()}
              />
            )}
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
