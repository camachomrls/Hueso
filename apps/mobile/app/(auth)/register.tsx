import { Ionicons } from '@expo/vector-icons';
import { registerRequestSchema } from '@hueso/shared';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LocationPickerModal } from '../../src/components/LocationPickerModal';
import { AuthStageShell } from '../../src/components/layout/AuthStageShell';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { formatMunicipalityShort } from '../../src/lib/format';
import { sanitizeInternalRedirect } from '../../src/lib/redirect';
import { useTheme } from '../../src/theme/theme-context';
import { radii, spacing, typography } from '../../src/theme/tokens';

export default function RegisterScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const safeRedirect = sanitizeInternalRedirect(redirect);
  const { signUp } = useAuth();
  const { colors } = useTheme();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      router.replace((safeRedirect ?? '/(tabs)') as Href);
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
    <>
      <AuthStageShell
        mode="register"
        heading="Únete a la escena"
        subtitle="Con una sola cuenta puedes cubrir suplencias y publicar huesos cuando te falte un músico."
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
            label="Nombre artístico o completo"
            placeholder="Ej. Carlos Marimba"
            leftIcon="person-outline"
            value={displayName}
            onChangeText={setDisplayName}
            error={fieldErrors.displayName}
          />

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

          <Input
            label="Contraseña (mínimo 8 caracteres)"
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

          <Input
            label="WhatsApp (10 dígitos, opcional ahora)"
            placeholder="Ej. 961 123 4567"
            leftIcon="logo-whatsapp"
            keyboardType="phone-pad"
            value={whatsappPhone}
            onChangeText={setWhatsappPhone}
            error={fieldErrors.whatsappPhone}
            helperText="Privado: solo se muestra cuando aceptas o te aceptan en un hueso."
          />

          <View style={styles.muniSection}>
            <Text style={[styles.muniLabel, { color: colors.textSoft }]}>
              Ciudad / municipio (opcional)
            </Text>
            <Pressable
              onPress={() => setLocationModalOpen(true)}
              style={[
                styles.locationSelector,
                { backgroundColor: colors.card, borderColor: colors.border },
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
            title="Crear cuenta →"
            onPress={() => void handleRegister()}
            loading={submitting}
            style={styles.submitBtn}
          />
        </View>
      </AuthStageShell>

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
    </>
  );
}

const styles = StyleSheet.create({
  form: {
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
    minHeight: 48,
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
  submitBtn: {
    minHeight: 52,
    marginTop: spacing.xs,
  },
});
