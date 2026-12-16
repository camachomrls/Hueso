import { Ionicons } from '@expo/vector-icons';
import { DRESS_CODE_LABELS, GIG_STATUS_LABELS, type GigSummaryDto } from '@hueso/shared';
import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import {
  formatGigDate,
  formatGigTimeRange,
  formatMunicipalityShort,
  formatMxn,
  getTodayIsoDate,
} from '../lib/format';
import { useTheme } from '../theme/theme-context';
import { spacing, tabularNums, typography } from '../theme/tokens';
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

  const statusTone =
    gig.status === 'OPEN'
      ? 'success'
      : gig.status === 'FILLED'
        ? 'accent'
        : gig.status === 'CANCELLED'
          ? 'danger'
          : 'neutral';

  const applicantsLabel =
    gig.applicantsCount === 0
      ? 'Sé el primero en postularte'
      : gig.applicantsCount === 1
        ? '1 postulación'
        : `${gig.applicantsCount} postulaciones`;

  return (
    <Card onPress={onPress} accentLeft={gig.isUrgent} style={{ ...styles.card, ...style }}>
      <View
        style={[
          styles.topRow,
          gig.isUrgent && {
            backgroundColor: colors.urgentStripBg,
            marginHorizontal: -spacing.lg,
            marginTop: -spacing.lg,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.badgesRow}>
          {gig.isUrgent ? (
            <Badge label={isToday ? 'URGENTE · HOY' : 'URGENTE'} tone="urgent" />
          ) : null}
          {gig.status !== 'OPEN' ? (
            <Badge label={GIG_STATUS_LABELS[gig.status]} tone={statusTone} />
          ) : null}
          {gig.hasApplied ? <Badge label="Postulado" tone="accent" /> : null}
        </View>
        <Text style={[styles.pay, { color: colors.accent }]}>{formatMxn(gig.estimatedPayMxn)}</Text>
      </View>

      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
          {gig.title}
        </Text>

        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={14} color={colors.textSecondary} />
            <Text style={[styles.metaText, tabularNums, { color: colors.textSecondary }]}>
              {formatGigDate(gig.eventDate)} ·{' '}
              {formatGigTimeRange(gig.startTime, gig.endTime, gig.endsNextDay)}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
            <Text style={[styles.metaText, { color: colors.textSecondary }]} numberOfLines={1}>
              {formatMunicipalityShort(gig.municipality.name, gig.state.code)}
              {gig.zoneDetail ? ` · ${gig.zoneDetail}` : ''}
            </Text>
          </View>
        </View>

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
      </View>

      {extraFooter ?? (
        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          <View style={styles.dressWrap}>
            <Ionicons name="shirt-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.footerMeta, { color: colors.textSecondary }]} numberOfLines={1}>
              {DRESS_CODE_LABELS[gig.dressCode]} · {gig.acceptedCount}/{gig.slotsNeeded}
            </Text>
          </View>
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
    overflow: 'hidden',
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
  metaList: {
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
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 2,
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  footerMeta: {
    ...typography.micro,
    letterSpacing: 0,
  },
  applicantsText: {
    ...typography.captionStrong,
    ...tabularNums,
    fontSize: 12,
  },
});
