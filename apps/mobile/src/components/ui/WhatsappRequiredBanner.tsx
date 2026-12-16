import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '../../theme/tokens';
import { Button } from './Button';

interface WhatsappRequiredBannerProps {
  context?: 'publish' | 'apply';
}

export function WhatsappRequiredBanner({ context = 'publish' }: WhatsappRequiredBannerProps) {
  const router = useRouter();

  const copy =
    context === 'publish'
      ? 'Necesitas registrar tu número de WhatsApp en tu perfil antes de publicar un hueso. Tu número permanece privado hasta confirmar a un músico.'
      : 'Necesitas registrar tu número de WhatsApp en tu perfil antes de postularte. Tu número solo se comparte si te aceptan.';

  return (
    <View style={styles.banner}>
      <View style={styles.headerRow}>
        <Ionicons name="logo-whatsapp" size={20} color={colors.accentHover} />
        <Text style={styles.title}>Falta tu número de WhatsApp</Text>
      </View>
      <Text style={styles.copy}>{copy}</Text>
      <Button
        title="Ir a mi perfil para agregarlo"
        variant="secondary"
        icon="person-outline"
        onPress={() => router.push('/(tabs)/profile')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.infoBg,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.infoText,
  },
  copy: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
