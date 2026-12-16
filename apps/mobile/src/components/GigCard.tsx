import { Ionicons } from '@expo/vector-icons';
import { DRESS_CODE_LABELS, GIG_STATUS_LABELS, type GigSummaryDto } from '@hueso/shared';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatGigDate, formatGigTimeRange, formatMxn } from '../lib/format';
import { colors, spacing, typography } from '../theme/tokens';
import { Badge } from './ui/Badge';
import { Card } from './ui/Card';

interface GigCardProps {
  gig: GigSummaryDto;
  onPress: () => void;
  extraFooter?: React.ReactNode;
}

export function GigCard({ gig, onPress, extraFooter }: GigCardProps) {
  const statusTone =
    gig.status === 'OPEN'
      ? 'success'
      : gig.status === 'FILLED'
        ? 'accent'
        : gig.status === 'CANCELLED'
          ? 'danger'
          : 'neutral';

  return (
    <Card onPress={onPress} accentLeft={gig.isUrgent}>
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          {gig.isUrgent ? <Badge label="Suplencia urgente" tone="urgent" /> : null}
          {gig.status !== 'OPEN' ? (
            <Badge label={GIG_STATUS_LABELS[gig.status]} tone={statusTone} />
          ) : null}
          {gig.hasApplied ? <Badge label="Ya te postulaste" tone="accent" /> : null}
        </View>
        <Text style={styles.pay}>{formatMxn(gig.estimatedPayMxn)}</Text>
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {gig.title}
      </Text>

      <View style={styles.metaList}>
        <View style={styles.metaRow}>
          <Ionicons name="calendar-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.metaText}>
            {formatGigDate(gig.eventDate)} ·{' '}
            {formatGigTimeRange(gig.startTime, gig.endTime, gig.endsNextDay)}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.metaText} numberOfLines={1}>
            {gig.municipality.name}, {gig.state.name}
            {gig.zoneDetail ? ` · ${gig.zoneDetail}` : ''}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Ionicons name="shirt-outline" size={15} color={colors.textSecondary} />
          <Text style={styles.metaText}>
            {DRESS_CODE_LABELS[gig.dressCode]} · {gig.acceptedCount}/{gig.slotsNeeded} cubiertos
          </Text>
        </View>
      </View>

      <View style={styles.tagsRow}>
        {gig.instruments.slice(0, 3).map((item) => (
          <Badge
            key={item.instrument.id}
            label={item.isPrimary ? `${item.instrument.name} ★` : item.instrument.name}
            tone={item.isPrimary ? 'accent' : 'neutral'}
          />
        ))}
        {gig.genres.slice(0, 2).map((genre) => (
          <Badge key={genre.id} label={genre.name} tone="neutral" />
        ))}
      </View>

      {extraFooter}
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    flex: 1,
  },
  pay: {
    ...typography.h3,
    color: colors.accentHover,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  metaList: {
    gap: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
});
