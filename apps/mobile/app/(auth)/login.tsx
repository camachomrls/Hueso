import { loginRequestSchema } from '@hueso/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BrandWordmark } from '../../src/components/layout/BrandWordmark';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, typography } from '../../src/theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { colors } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      router.replace('/(tabs)');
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
    <ScreenContainer maxWidth={contentWidths.auth} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandHeader}>
            <BrandWordmark size="lg" />
            <Text style={[styles.tagline, { color: colors.textSecondary }]}>
              Suplencias urgentes y toquines entre músicos en México.
            </Text>
          </View>

          <Card style={styles.formCard}>
            <Text style={[styles.formTitle, { color: colors.textPrimary }]}>Iniciar sesión</Text>

            {errorMsg ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.dangerBg,
                    borderColor: colors.dangerBorder,
                  },
                ]}
              >
                <Text style={[styles.errorBannerText, { color: colors.dangerText }]}>
                  {errorMsg}
                </Text>
              </View>
            ) : null}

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
              label="Contraseña"
              placeholder="••••••••"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              error={fieldErrors.password}
            />

            <Button
              title="Entrar"
              onPress={() => void handleLogin()}
              loading={submitting}
              icon="log-in-outline"
            />

            <Pressable
              onPress={() => router.push('/(auth)/forgot-password')}
              style={styles.forgotLink}
            >
              <Text style={[styles.forgotLinkText, { color: colors.accent }]}>
                ¿Olvidaste tu contraseña?
              </Text>
            </Pressable>
          </Card>

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: colors.textSecondary }]}>
              ¿Aún no tienes cuenta?
            </Text>
            <Button
              title="Crear cuenta de músico"
              variant="secondary"
              onPress={() => router.push('/(auth)/register')}
            />
          </View>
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
    gap: spacing.xl,
  },
  brandHeader: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  tagline: {
    ...typography.body,
    textAlign: 'center',
  },
  formCard: {
    gap: spacing.md,
  },
  formTitle: {
    ...typography.h2,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: {
    ...typography.caption,
  },
  footer: {
    gap: spacing.sm,
  },
  forgotLink: {
    alignSelf: 'center',
    paddingVertical: spacing.xs,
  },
  forgotLinkText: {
    ...typography.captionStrong,
  },
  footerText: {
    ...typography.caption,
    textAlign: 'center',
  },
});
