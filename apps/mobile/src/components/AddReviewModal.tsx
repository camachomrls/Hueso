import { Ionicons } from '@expo/vector-icons';
import {
  REVIEW_TAGS,
  REVIEW_TAG_LABELS,
  type ReviewSourceType,
  type ReviewTag,
} from '@hueso/shared';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiClientError } from '../lib/api-client';
import { formatGigDate } from '../lib/format';
import { useCreateReviewMutation } from '../lib/query-hooks';
import { useTheme } from '../theme/theme-context';
import { fonts, radii, spacing, tabularNums, typography } from '../theme/tokens';
import { Avatar } from './ui/Avatar';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { Input } from './ui/Input';

const MAX_TAGS = 3;

const RATING_LABELS: Record<number, string> = {
  1: 'Mala experiencia',
  2: 'Puede mejorar',
  3: 'Aceptable',
  4: 'Muy bien',
  5: 'Excelente',
};

export interface ReviewTargetContext {
  sourceType: ReviewSourceType;
  gigId?: string | null;
  directRequestId?: string | null;
  reviewee: {
    userId: string;
    displayName: string;
    avatarUrl: string | null;
  };
  title: string;
  eventDate?: string | null;
}

interface AddReviewModalProps {
  visible: boolean;
  target: ReviewTargetContext | null;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function AddReviewModal({ visible, target, onClose, onSubmitted }: AddReviewModalProps) {
  const { colors } = useTheme();
  const createMutation = useCreateReviewMutation();
  const modalOpenedAtRef = useRef(0);

  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<ReviewTag[]>([]);
  const [comment, setComment] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      modalOpenedAtRef.current = Date.now();
      setRating(5);
      setSelectedTags([]);
      setComment('');
      setErrorMessage(null);
    }
  }, [visible, target?.gigId, target?.directRequestId, target?.reviewee.userId]);

  const toggleTag = (tag: ReviewTag) => {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      if (prev.length >= MAX_TAGS) {
        return prev;
      }
      return [...prev, tag];
    });
  };

  const handleClose = () => {
    if (Date.now() - modalOpenedAtRef.current < 350) {
      return;
    }
    onClose();
  };

  const handleSubmit = async () => {
    if (!target || Date.now() - modalOpenedAtRef.current < 350) {
      return;
    }
    setErrorMessage(null);

    try {
      await createMutation.mutateAsync({
        sourceType: target.sourceType,
        ...(target.sourceType === 'GIG' && target.gigId ? { gigId: target.gigId } : {}),
        ...(target.sourceType === 'DIRECT_REQUEST' && target.directRequestId
          ? { directRequestId: target.directRequestId }
          : {}),
        revieweeId: target.reviewee.userId,
        rating,
        tags: selectedTags,
        comment: comment.trim() || undefined,
      });
      onSubmitted?.();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'No pudimos guardar tu reseña.',
      );
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={handleClose}>
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <ScrollView
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.headerRow}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                Calificar participación
              </Text>
              <Pressable onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            {target ? (
              <View
                style={[
                  styles.targetBox,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Avatar
                  avatarUrl={target.reviewee.avatarUrl}
                  displayName={target.reviewee.displayName}
                  size="md"
                />
                <View style={styles.targetMeta}>
                  <Text
                    style={[styles.targetName, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {target.reviewee.displayName}
                  </Text>
                  <Text
                    style={[styles.targetSub, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    {target.title}
                    {target.eventDate ? ` · ${formatGigDate(target.eventDate)}` : ''}
                  </Text>
                  <Badge
                    label={
                      target.sourceType === 'GIG'
                        ? 'Hueso verificado'
                        : 'Solicitud directa verificada'
                    }
                    tone="success"
                    showDot
                  />
                </View>
              </View>
            ) : null}

            {/* 1-5 Star Selector */}
            <View style={styles.starsSection}>
              <Text style={[styles.sectionLabel, { color: colors.textSoft }]}>Tu calificación</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((value) => {
                  const active = value <= rating;
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityLabel={`${value} ${value === 1 ? 'estrella' : 'estrellas'}`}
                      onPress={() => setRating(value)}
                      hitSlop={6}
                      style={({ pressed }) => [styles.starBtn, pressed && { opacity: 0.7 }]}
                    >
                      <Ionicons
                        name={active ? 'star' : 'star-outline'}
                        size={34}
                        color={active ? colors.accent : colors.borderStrong}
                      />
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[styles.ratingHint, { color: colors.accent }]}>
                {rating}/5 · {RATING_LABELS[rating]}
              </Text>
            </View>

            {/* Quick Tags */}
            <View style={styles.tagsSection}>
              <View style={styles.headerRow}>
                <Text style={[styles.sectionLabel, { color: colors.textSoft }]}>
                  Destaca lo mejor (opcional)
                </Text>
                <Text style={[styles.counter, tabularNums, { color: colors.textMuted }]}>
                  {selectedTags.length}/{MAX_TAGS}
                </Text>
              </View>
              <View style={styles.tagsWrap}>
                {REVIEW_TAGS.map((tag) => {
                  const isSelected = selectedTags.includes(tag);
                  return (
                    <Chip
                      key={tag}
                      label={REVIEW_TAG_LABELS[tag]}
                      selected={isSelected}
                      onPress={() => toggleTag(tag)}
                    />
                  );
                })}
              </View>
            </View>

            {/* Comment */}
            <Input
              label={`Comentario breve (opcional · ${comment.length}/500)`}
              placeholder="Ej. Llegó puntual, excelente lectura y muy buena actitud en el escenario."
              surface="inner"
              multiline
              maxLength={500}
              value={comment}
              onChangeText={setComment}
            />

            {errorMessage ? (
              <View
                style={[
                  styles.errorBox,
                  { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                ]}
              >
                <Text style={[styles.errorText, { color: colors.dangerText }]}>{errorMessage}</Text>
              </View>
            ) : null}

            <View style={styles.actionsRow}>
              <Button title="Cancelar" variant="secondary" onPress={onClose} style={styles.flex} />
              <Button
                title="Enviar reseña"
                icon="star-outline"
                loading={createMutation.isPending}
                onPress={() => void handleSubmit()}
                style={styles.flex}
              />
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    borderRadius: radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h2,
  },
  targetBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  targetMeta: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  targetName: {
    ...typography.h3,
  },
  targetSub: {
    ...typography.caption,
  },
  starsSection: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  sectionLabel: {
    ...typography.captionStrong,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  starBtn: {
    padding: 4,
  },
  ratingHint: {
    fontFamily: fonts.headingSemiBold,
    fontSize: 13,
    ...tabularNums,
  },
  tagsSection: {
    gap: spacing.xs,
  },
  counter: {
    ...typography.micro,
    letterSpacing: 0,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.sm + 2,
  },
  errorText: {
    ...typography.captionStrong,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
