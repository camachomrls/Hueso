import { Ionicons } from '@expo/vector-icons';
import { resetPasswordRequestSchema } from '@hueso/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthStageShell } from '../../src/components/layout/AuthStageShell';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { ApiClientError, authApi } from '../../src/lib/api-client';
import { useTheme } from '../../src/theme/theme-context';
import { radii, spacing, typography } from '../../src/theme/tokens';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const initialParamToken = typeof params.token === 'string' ? params.token.trim() : '';

  const [token, setToken] = useState(initialParamToken);
  const [hasUrlToken, setHasUrlToken] = useState(initialParamToken.length > 0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const incomingToken = typeof params.token === 'string' ? params.token.trim() : '';
    if (incomingToken.length === 0) {
      return;
    }

    setToken(incomingToken);
    setHasUrlToken(true);

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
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

  const toggleAdornment = (
    <Pressable onPress={() => setShowPasswords((prev) => !prev)} hitSlop={8}>
      <Ionicons
        name={showPasswords ? 'eye-off-outline' : 'eye-outline'}
        size={19}
        color={colors.textSecondary}
      />
    </Pressable>
  );

  return (
    <AuthStageShell
      mode="recovery"
      heading="Nueva contraseña"
      subtitle={
        hasUrlToken
          ? 'Elige una nueva contraseña segura para tu cuenta.'
          : 'Ingresa el token de recuperación y elige una nueva contraseña segura.'
      }
    >
      <View style={styles.form}>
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

        {hasUrlToken ? (
          !successMsg ? (
            <View
              style={[
                styles.tokenReadyPill,
                {
                  backgroundColor: colors.emeraldPillBg,
                  borderColor: colors.emeraldPillBorder,
                },
              ]}
            >
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.emeraldPillText} />
              <Text style={[styles.tokenReadyText, { color: colors.emeraldPillText }]}>
                Enlace de recuperación verificado
              </Text>
            </View>
          ) : null
        ) : (
          <Input
            label="Token de recuperación"
            placeholder="Pega aquí el token recibido"
            leftIcon="key-outline"
            autoCapitalize="none"
            autoCorrect={false}
            value={token}
            onChangeText={setToken}
            error={fieldErrors.token}
          />
        )}

        <Input
          label="Nueva contraseña (mínimo 8 caracteres)"
          placeholder="••••••••"
          leftIcon="lock-closed-outline"
          secureTextEntry={!showPasswords}
          value={newPassword}
          onChangeText={setNewPassword}
          error={fieldErrors.newPassword}
          rightElement={toggleAdornment}
        />

        <Input
          label="Confirmar nueva contraseña"
          placeholder="••••••••"
          leftIcon="lock-closed-outline"
          secureTextEntry={!showPasswords}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          error={fieldErrors.confirmPassword}
        />

        {successMsg ? (
          <Button
            title="Ir a iniciar sesión →"
            onPress={() => router.replace('/(auth)/login')}
            style={styles.submitBtn}
          />
        ) : (
          <Button
            title="Guardar nueva contraseña"
            icon="checkmark-circle-outline"
            loading={submitting}
            onPress={() => void handleReset()}
            style={styles.submitBtn}
          />
        )}

        {hasUrlToken && errorMsg ? (
          <Button
            title="Solicitar un nuevo enlace"
            variant="secondary"
            icon="mail-outline"
            onPress={() => router.replace('/(auth)/forgot-password')}
          />
        ) : null}

        <Button
          title="← Volver a iniciar sesión"
          variant="ghost"
          onPress={() => router.replace('/(auth)/login')}
        />
      </View>
    </AuthStageShell>
  );
}

const styles = StyleSheet.create({
  form: {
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
  tokenReadyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  tokenReadyText: {
    ...typography.captionStrong,
  },
  submitBtn: {
    minHeight: 52,
  },
});
