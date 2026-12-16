import { Ionicons } from '@expo/vector-icons';
import { registerRequestSchema } from '@hueso/shared';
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
import { LocationPickerModal } from '../../src/components/LocationPickerModal';
import { BrandWordmark } from '../../src/components/layout/BrandWordmark';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Input } from '../../src/components/ui/Input';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { formatMunicipalityShort } from '../../src/lib/format';
import { useTheme } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, typography } from '../../src/theme/tokens';

export default function RegisterScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const { colors } = useTheme();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [selectedMunicipalityId, setSelectedMunicipalityId] = useState<number | undefined>(
    undefined,
  );
  const [selectedLocationLabel, setSelectedLocationLabel] = useState<string>('');
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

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
    <ScreenContainer maxWidth={contentWidths.auth} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <BrandWordmark size="md" />
            <Text style={[styles.title, { color: colors.textPrimary }]}>Crea tu cuenta</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Con una sola cuenta puedes cubrir suplencias y publicar huesos cuando te falte un
              músico.
            </Text>
          </View>

          <Card style={styles.formCard}>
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

            <View style={styles.muniSection}>
              <Text style={[styles.muniLabel, { color: colors.textSecondary }]}>
                Ciudad / municipio (opcional)
              </Text>
              <Pressable
                onPress={() => setLocationModalOpen(true)}
                style={[
                  styles.locationSelector,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Ionicons name="location-outline" size={18} color={colors.accent} />
                <Text
                  style={[
                    styles.locationSelectorText,
                    { color: selectedLocationLabel ? colors.textPrimary : colors.textMuted },
                  ]}
                >
                  {selectedLocationLabel || 'Buscar tu municipio (ej. Coita, Tuxtla, CDMX)...'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>
            </View>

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

      <LocationPickerModal
        visible={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        mode="select"
        title="¿En qué municipio tocas?"
        selectedMunicipalityId={selectedMunicipalityId}
        onSelectLocation={(loc) => {
          setSelectedMunicipalityId(loc.municipalityId);
          if (loc.municipalityName && loc.stateCode) {
            setSelectedLocationLabel(formatMunicipalityShort(loc.municipalityName, loc.stateCode));
          } else {
            setSelectedLocationLabel('');
          }
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    padding: spacing.lg,
    gap: spacing.lg,
    justifyContent: 'center',
  },
  header: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  title: {
    ...typography.h1,
    marginTop: spacing.xs,
  },
  subtitle: {
    ...typography.body,
  },
  formCard: {
    gap: spacing.md,
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: {
    ...typography.caption,
  },
  muniSection: {
    gap: spacing.xs,
  },
  muniLabel: {
    ...typography.captionStrong,
  },
  locationSelector: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  locationSelectorText: {
    ...typography.body,
    flex: 1,
  },
});
