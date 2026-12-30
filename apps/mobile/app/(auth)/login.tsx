import { Ionicons } from '@expo/vector-icons';
import { loginRequestSchema } from '@hueso/shared';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthStageShell } from '../../src/components/layout/AuthStageShell';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { sanitizeInternalRedirect } from '../../src/lib/redirect';
import { useTheme } from '../../src/theme/theme-context';
import { radii, spacing, typography } from '../../src/theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const safeRedirect = sanitizeInternalRedirect(redirect);
  const { signIn } = useAuth();
  const { colors } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    setErrorMsg(null);
    setFieldErrors({});

    const parsed = loginRequestSchema.safeParse({ email, password });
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
      await signIn(parsed.data);
      router.replace((safeRedirect ?? '/(tabs)') as Href);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No pudimos iniciar sesión. Intenta de nuevo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthStageShell
      mode="login"
      heading="Bienvenido de vuelta"
      subtitle="Entra para ver huesos disponibles y músicos en tu zona."
      redirect={safeRedirect}
    >
      <View style={styles.form}>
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

        <Input
          label="Correo electrónico"
          placeholder="tu@correo.mx"
          leftIcon="mail-outline"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          error={fieldErrors.email}
        />

        <View style={styles.passwordGroup}>
          <Input
            label="Contraseña"
            placeholder="••••••••"
            leftIcon="lock-closed-outline"
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={setPassword}
            error={fieldErrors.password}
            rightElement={
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                hitSlop={8}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={colors.textSecondary}
                />
              </Pressable>
            }
          />
          <Pressable
            onPress={() => router.push('/(auth)/forgot-password')}
            style={styles.forgotLink}
          >
            <Text style={[styles.forgotLinkText, { color: colors.accent }]}>
              ¿Olvidaste tu contraseña?
            </Text>
          </Pressable>
        </View>

        <Button
          title="Entrar →"
          onPress={() => void handleLogin()}
          loading={submitting}
          style={styles.submitBtn}
        />
      </View>
    </AuthStageShell>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.md,
  },
  passwordGroup: {
    gap: spacing.xs,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: {
    ...typography.caption,
  },
  forgotLink: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
  },
  forgotLinkText: {
    ...typography.captionStrong,
  },
  submitBtn: {
    minHeight: 52,
    marginTop: spacing.xs,
  },
});
