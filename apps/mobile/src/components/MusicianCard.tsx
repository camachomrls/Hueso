import { Ionicons } from '@expo/vector-icons';
import { PROFICIENCY_LEVEL_LABELS, type MusicianDirectoryCardDto } from '@hueso/shared';
import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { formatMunicipalityShort } from '../lib/format';
import { useTheme } from '../theme/theme-context';
import { radii, spacing, typography } from '../theme/tokens';
import { Avatar } from './ui/Avatar';
import { Badge } from './ui/Badge';
import { Card } from './ui/Card';
import { RatingBadge } from './ui/RatingBadge';

interface MusicianCardProps {
  musician: MusicianDirectoryCardDto;
  onPress: () => void;
  style?: ViewStyle;
}

export function MusicianCard({ musician, onPress, style }: MusicianCardProps) {
  const { colors } = useTheme();
  const primaryInst =
    musician.instruments.find((item) => item.isPrimary) ?? musician.instruments[0] ?? null;
  const extraCount = Math.max(0, musician.instruments.length - 1);

  return (
    <Card onPress={onPress} style={{ ...styles.card, ...style }}>
      <View style={styles.headerRow}>
        <Avatar avatarUrl={musician.avatarUrl} displayName={musician.displayName} size="md" />
        <View style={styles.headerMeta}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
              {musician.displayName}
            </Text>
            {musician.isVerified ? (
              <Ionicons name="checkmark-circle" size={16} color={colors.accent} />
            ) : null}
            <RatingBadge
              averageRating={musician.averageRating}
              reviewsCount={musician.reviewsCount}
              compact
            />
          </View>
          {primaryInst ? (
            <View style={styles.instrumentRow}>
              <Badge label={primaryInst.instrument.name} tone="instrument" />
              <Badge
                label={PROFICIENCY_LEVEL_LABELS[primaryInst.proficiencyLevel]}
                tone="neutral"
              />
            </View>
          ) : (
            <Text style={[styles.emptyInstrument, { color: colors.textMuted }]}>
              Instrumento por definir
            </Text>
          )}
        </View>
      </View>

      <View
        style={[styles.metaBox, { backgroundColor: colors.innerCard, borderColor: colors.border }]}
      >
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={14} color={colors.accent} />
          <Text style={[styles.metaText, { color: colors.textPrimary }]} numberOfLines={1}>
            {musician.location
              ? formatMunicipalityShort(
                  musician.location.municipality.name,
                  musician.location.state.code,
                )
              : 'Ubicación por definir'}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Ionicons name="musical-notes-outline" size={14} color={colors.accent} />
          <Text style={[styles.metaText, { color: colors.textSecondary }]} numberOfLines={1}>
            {musician.yearsExperience}{' '}
            {musician.yearsExperience === 1 ? 'año de experiencia' : 'años de experiencia'}
            {extraCount > 0 ? ` · +${extraCount} instr.` : ''}
          </Text>
        </View>
      </View>

      {musician.genres.length > 0 ? (
        <View style={styles.genresRow}>
          {musician.genres.slice(0, 3).map((genre) => (
            <Badge key={genre.id} label={genre.name} tone="neutral" />
          ))}
        </View>
      ) : null}

      {musician.bio ? (
        <Text style={[styles.bio, { color: colors.textSoft }]} numberOfLines={2}>
          {musician.bio}
        </Text>
      ) : null}

      <View style={styles.footer}>
        <Text style={[styles.linksMeta, { color: colors.textMuted }]}>
          {musician.linksCount > 0
            ? `${musician.linksCount} ${musician.linksCount === 1 ? 'enlace' : 'enlaces'}`
            : musician.ownsInstrument
              ? 'Instrumento propio'
              : ''}
        </Text>
        <Text style={[styles.ctaLink, { color: colors.accent }]}>Ver perfil →</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing.sm + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerMeta: {
    flex: 1,
    gap: 5,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  name: {
    ...typography.h3,
    flexShrink: 1,
  },
  instrumentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  emptyInstrument: {
    ...typography.caption,
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    gap: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    ...typography.caption,
    flex: 1,
  },
  genresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  bio: {
    ...typography.caption,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 2,
  },
  linksMeta: {
    ...typography.micro,
    letterSpacing: 0,
  },
  ctaLink: {
    ...typography.captionStrong,
  },
});
