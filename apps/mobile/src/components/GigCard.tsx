import { Ionicons } from '@expo/vector-icons';
import { DRESS_CODE_LABELS, type GigSummaryDto } from '@hueso/shared';
import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import {
  formatGigDate,
  formatGigTimeRange,
  formatMunicipalityShort,
  formatMxn,
  getTodayIsoDate,
} from '../lib/format';
import { getGigStatusPresentation } from '../lib/status-ui';
import { useTheme } from '../theme/theme-context';
import { radii, spacing, tabularNums, typography } from '../theme/tokens';
import { Badge } from './ui/Badge';
import { Card } from './ui/Card';

interface GigCardProps {
  gig: GigSummaryDto;
  onPress: () => void;
  extraFooter?: React.ReactNode;
  style?: ViewStyle;
}

export function GigCard({ gig, onPress, extraFooter, style }: GigCardProps) {
  const { colors } = useTheme();
  const isToday = gig.eventDate === getTodayIsoDate();
  const statusUi = getGigStatusPresentation(gig.status);

  const applicantsLabel =
    gig.applicantsCount === 0
      ? 'Sé el primero'
      : gig.applicantsCount === 1
        ? '1 postulado'
        : `${gig.applicantsCount} postulados`;

  return (
    <Card onPress={onPress} accentLeft={gig.isUrgent} style={{ ...styles.card, ...style }}>
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          {gig.isUrgent ? (
            <Badge label={isToday ? 'URGENTE · HOY' : 'URGENTE'} tone="urgent" />
          ) : (
            <Badge label={formatGigDate(gig.eventDate)} tone="neutral" />
          )}
          {gig.status !== 'OPEN' ? (
            <Badge label={statusUi.label} tone={statusUi.tone} showDot={statusUi.showDot} />
          ) : null}
          {gig.hasApplied ? <Badge label="Postulado" tone="accent" /> : null}
        </View>
        <Text style={[styles.pay, { color: colors.accent }]}>{formatMxn(gig.estimatedPayMxn)}</Text>
      </View>

      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
          {gig.title}
        </Text>

        <View style={styles.tagsRow}>
          {gig.instruments.slice(0, 3).map((item) => (
            <Badge
              key={item.instrument.id}
              label={item.isPrimary ? `${item.instrument.name} ★` : item.instrument.name}
              tone="instrument"
            />
          ))}
          {gig.genres.slice(0, 2).map((genre) => (
            <Badge key={genre.id} label={genre.name} tone="neutral" />
          ))}
        </View>

        {/* Backstage ticket metadata container */}
        <View
          style={[
            styles.metaBox,
            { backgroundColor: colors.innerCard, borderColor: colors.border },
          ]}
        >
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={14} color={colors.accent} />
            <Text style={[styles.metaText, tabularNums, { color: colors.textPrimary }]}>
              {gig.isUrgent ? `${formatGigDate(gig.eventDate)} · ` : ''}
              {formatGigTimeRange(gig.startTime, gig.endTime, gig.endsNextDay)}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={14} color={colors.accent} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]} numberOfLines={1}>
              {formatMunicipalityShort(gig.municipality.name, gig.state.code)}
              {gig.zoneDetail ? ` · ${gig.zoneDetail}` : ''}
            </Text>
          </View>
        </View>
      </View>

      {extraFooter ?? (
        <View style={styles.footer}>
          <Text style={[styles.footerMeta, { color: colors.textSecondary }]} numberOfLines={1}>
            Vestimenta: {DRESS_CODE_LABELS[gig.dressCode]}
            {gig.slotsNeeded > 1 ? ` · ${gig.acceptedCount}/${gig.slotsNeeded}` : ''}
          </Text>
          <Text
            style={[
              styles.applicantsText,
              { color: gig.applicantsCount > 0 ? colors.accent : colors.textMuted },
            ]}
          >
            {applicantsLabel}
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    flex: 1,
  },
  pay: {
    ...typography.price,
  },
  body: {
    gap: spacing.sm,
    flex: 1,
  },
  title: {
    ...typography.h3,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    gap: 5,
    marginTop: 2,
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
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  footerMeta: {
    ...typography.caption,
    flex: 1,
  },
  applicantsText: {
    ...typography.captionStrong,
    ...tabularNums,
  },
});
