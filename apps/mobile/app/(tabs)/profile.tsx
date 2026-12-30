import { Ionicons } from '@expo/vector-icons';
import {
  PORTFOLIO_PLATFORMS,
  PORTFOLIO_PLATFORM_LABELS,
  PROFICIENCY_LEVELS,
  PROFICIENCY_LEVEL_LABELS,
  REVIEW_TAG_LABELS,
  createBlockedDateRequestSchema,
  updateMyProfileRequestSchema,
  updateWeeklyAvailabilityRequestSchema,
  type PortfolioPlatform,
  type ProficiencyLevel,
  type WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import stageHero from '../../assets/images/stage-hero.jpg';
import {
  AvailabilityCalendar,
  getCurrentYearMonth,
} from '../../src/components/AvailabilityCalendar';
import { ImageCropModal } from '../../src/components/ImageCropModal';
import { LocationPickerModal } from '../../src/components/LocationPickerModal';
import { Avatar } from '../../src/components/ui/Avatar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { Chip } from '../../src/components/ui/Chip';
import { Input } from '../../src/components/ui/Input';
import { RatingBadge } from '../../src/components/ui/RatingBadge';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { SectionHeading } from '../../src/components/ui/SectionHeading';
import { SegmentedControl } from '../../src/components/ui/SegmentedControl';
import { GigCardSkeleton } from '../../src/components/ui/Skeleton';
import { ApiClientError } from '../../src/lib/api-client';
import { useAuth } from '../../src/lib/auth-context';
import { formatGigDate, formatMunicipalityShort, getTomorrowIsoDate } from '../../src/lib/format';
import {
  useBlockedDatesQuery,
  useCatalogBootstrapQuery,
  useCreateBlockedDateMutation,
  useDeleteBannerMutation,
  useDeleteBlockedDateMutation,
  useMusicianCalendarQuery,
  useMyProfileQuery,
  useMyReviewsQuery,
  useUpdateMyProfileMutation,
  useUpdateWeeklyAvailabilityMutation,
  useUploadAvatarMutation,
  useUploadBannerMutation,
} from '../../src/lib/query-hooks';
import { getPlatformIcon } from '../../src/lib/status-ui';
import { useTheme, type ThemeMode } from '../../src/theme/theme-context';
import { contentWidths, radii, spacing, tabularNums, typography } from '../../src/theme/tokens';
import { getOptimizedCloudinaryUrl } from '../../src/utils/cloudinary';
import type { CropKind, Size2D } from '../../src/utils/crop-math';
import type { CroppedImageResult } from '../../src/utils/image-crop-export';
import {
  addOneDayIso,
  isOvernightWindow,
  isSameStartEndTime,
} from '../../src/utils/schedule-overlap';
import { DatePickerField } from '../../src/components/ui/DatePickerField';
import { TimePickerField } from '../../src/components/ui/TimePickerField';
import { getTodayIsoDate } from '../../src/lib/format';

const WEEKDAY_NAMES: Record<number, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

const MAX_PORTFOLIO_LINKS = 6;
const MAX_AVATAR_BYTES = 3 * 1024 * 1024;
const MAX_BANNER_BYTES = 5 * 1024 * 1024;
const MAX_RAW_PICK_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface CropDraft {
  kind: CropKind;
  uri: string;
  naturalSize?: Size2D;
  isObjectUrl?: boolean;
}

interface EditableInstrument {
  instrumentId: number;
  proficiencyLevel: ProficiencyLevel;
  isPrimary: boolean;
}

interface EditablePortfolioLink {
  platform: PortfolioPlatform;
  label: string;
  url: string;
}

function buildDefaultWeeklySlots(): WeeklyAvailabilitySlotDto[] {
  return [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: '18:00',
    endTime: '23:30',
    isAvailable: dayOfWeek >= 5,
  }));
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { colors, mode, setMode } = useTheme();
  const { data: catalogs } = useCatalogBootstrapQuery();
  const myProfileQuery = useMyProfileQuery();
  const blockedDatesQuery = useBlockedDatesQuery();
  const myReviewsQuery = useMyReviewsQuery();

  const updateProfileMutation = useUpdateMyProfileMutation();
  const uploadAvatarMutation = useUploadAvatarMutation();
  const uploadBannerMutation = useUploadBannerMutation();
  const deleteBannerMutation = useDeleteBannerMutation();
  const updateWeeklyMutation = useUpdateWeeklyAvailabilityMutation();
  const createBlockedMutation = useCreateBlockedDateMutation();
  const deleteBlockedMutation = useDeleteBlockedDateMutation();

  const [displayName, setDisplayName] = useState('');
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>(undefined);
  const [municipalityId, setMunicipalityId] = useState<number | undefined>(undefined);
  const [locationLabel, setLocationLabel] = useState('');
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const [bio, setBio] = useState('');
  const [yearsExperience, setYearsExperience] = useState('0');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [ownsInstrument, setOwnsInstrument] = useState(true);
  const [ownsTransportation, setOwnsTransportation] = useState(false);
  const [instruments, setInstruments] = useState<EditableInstrument[]>([]);
  const [genreIds, setGenreIds] = useState<number[]>([]);
  const [portfolioLinks, setPortfolioLinks] = useState<EditablePortfolioLink[]>([]);
  const [weeklySlots, setWeeklySlots] =
    useState<WeeklyAvailabilitySlotDto[]>(buildDefaultWeeklySlots());

  const [newLinkPlatform, setNewLinkPlatform] = useState<PortfolioPlatform>('INSTAGRAM');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  const [blockDate, setBlockDate] = useState(getTomorrowIsoDate());
  const [blockStart, setBlockStart] = useState('16:00');
  const [blockEnd, setBlockEnd] = useState('22:00');
  const [blockReason, setBlockReason] = useState('');

  const [calendarMonth, setCalendarMonth] = useState(getCurrentYearMonth());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const myCalendarQuery = useMusicianCalendarQuery(user?.userId, calendarMonth);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [bannerPreviewFailed, setBannerPreviewFailed] = useState(false);
  const [cropDraft, setCropDraft] = useState<CropDraft | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  const revokeActiveObjectUrl = useCallback(() => {
    if (
      activeObjectUrlRef.current &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  const clearCropDraft = useCallback(() => {
    revokeActiveObjectUrl();
    setCropDraft(null);
  }, [revokeActiveObjectUrl]);

  useEffect(() => {
    return () => {
      revokeActiveObjectUrl();
    };
  }, [revokeActiveObjectUrl]);

  useEffect(() => {
    setBannerPreviewFailed(false);
  }, [myProfileQuery.data?.bannerUrl]);

  useEffect(() => {
    const profile = myProfileQuery.data;
    if (!profile) {
      return;
    }
    setDisplayName(profile.displayName);
    if (profile.location) {
      setSelectedStateId(profile.location.state.id);
      setMunicipalityId(profile.location.municipality.id);
      setLocationLabel(
        formatMunicipalityShort(profile.location.municipality.name, profile.location.state.code),
      );
    } else if (catalogs) {
      const defaultState = catalogs.states.find((s) => s.code === 'CHP') ?? catalogs.states[0];
      const defaultMuni = defaultState
        ? catalogs.municipalities.find((m) => m.stateId === defaultState.id)
        : undefined;
      setSelectedStateId(defaultState?.id);
      setMunicipalityId(defaultMuni?.id);
      if (defaultState && defaultMuni) {
        setLocationLabel(formatMunicipalityShort(defaultMuni.name, defaultState.code));
      }
    }

    setBio(profile.bio ?? '');
    setYearsExperience(String(profile.yearsExperience));
    setWhatsappPhone(profile.whatsappPhone ?? '');
    setOwnsInstrument(profile.ownsInstrument);
    setOwnsTransportation(profile.ownsTransportation);
    setInstruments(
      profile.instruments.map((item) => ({
        instrumentId: item.instrument.id,
        proficiencyLevel: item.proficiencyLevel,
        isPrimary: item.isPrimary,
      })),
    );
    setGenreIds(profile.genres.map((g) => g.id));
    setPortfolioLinks(
      profile.portfolioLinks.map((l) => ({
        platform: l.platform,
        label: l.label,
        url: l.url,
      })),
    );

    if (profile.weeklyAvailability.length > 0) {
      const byDay = new Map(profile.weeklyAvailability.map((s) => [s.dayOfWeek, s]));
      setWeeklySlots(
        [1, 2, 3, 4, 5, 6, 7].map(
          (day) =>
            byDay.get(day) ?? {
              dayOfWeek: day,
              startTime: '18:00',
              endTime: '23:30',
              isAvailable: false,
            },
        ),
      );
    }
  }, [myProfileQuery.data, catalogs]);

  const openImagePickerForCrop = async (kind: CropKind) => {
    setStatusBanner(null);

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          return;
        }
        if (!ALLOWED_MIME_TYPES.includes(file.type)) {
          setStatusBanner({
            type: 'error',
            text: 'Formato no permitido. Usa una imagen JPG, PNG o WebP.',
          });
          return;
        }
        if (file.size > MAX_RAW_PICK_BYTES) {
          setStatusBanner({
            type: 'error',
            text: 'La imagen seleccionada es demasiado pesada (máx. 15MB antes de recortar).',
          });
          return;
        }

        revokeActiveObjectUrl();
        const objectUrl = URL.createObjectURL(file);
        activeObjectUrlRef.current = objectUrl;
        setCropDraft({
          kind,
          uri: objectUrl,
          isObjectUrl: true,
        });
      };
      input.click();
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setStatusBanner({
        type: 'error',
        text: 'Necesitamos permiso para acceder a tu galería.',
      });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });

    if (result.canceled || !result.assets[0]) {
      return;
    }

    const asset = result.assets[0];
    const mimeType = asset.mimeType ?? 'image/jpeg';
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      setStatusBanner({
        type: 'error',
        text: 'Formato no permitido. Usa una imagen JPG, PNG o WebP.',
      });
      return;
    }
    if (asset.fileSize && asset.fileSize > MAX_RAW_PICK_BYTES) {
      setStatusBanner({
        type: 'error',
        text: 'La imagen seleccionada es demasiado pesada (máx. 15MB antes de recortar).',
      });
      return;
    }

    revokeActiveObjectUrl();
    setCropDraft({
      kind,
      uri: asset.uri,
      naturalSize:
        asset.width > 0 && asset.height > 0
          ? { width: asset.width, height: asset.height }
          : undefined,
      isObjectUrl: false,
    });
  };

  const handlePickAndUploadAvatar = () => openImagePickerForCrop('avatar');
  const handlePickAndUploadBanner = () => openImagePickerForCrop('banner');

  const handleConfirmCroppedImage = async (cropped: CroppedImageResult) => {
    if (!cropDraft) {
      return;
    }
    const kind = cropDraft.kind;
    const maxBytes = kind === 'avatar' ? MAX_AVATAR_BYTES : MAX_BANNER_BYTES;
    if (cropped.sizeBytes && cropped.sizeBytes > maxBytes) {
      setStatusBanner({
        type: 'error',
        text:
          kind === 'avatar'
            ? 'La foto recortada supera el límite de 3MB.'
            : 'La portada recortada supera el límite de 5MB.',
      });
      return;
    }

    try {
      if (kind === 'avatar') {
        await uploadAvatarMutation.mutateAsync(cropped.formData);
        setStatusBanner({
          type: 'success',
          text: 'Tu foto de perfil se actualizó correctamente.',
        });
      } else {
        await uploadBannerMutation.mutateAsync(cropped.formData);
        setStatusBanner({
          type: 'success',
          text: 'Tu foto de portada se actualizó correctamente.',
        });
      }
      clearCropDraft();
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : kind === 'avatar'
              ? 'No pudimos subir tu foto.'
              : 'No pudimos subir tu portada.',
      });
    }
  };

  const handleRemoveBanner = async () => {
    setStatusBanner(null);
    try {
      await deleteBannerMutation.mutateAsync();
      setStatusBanner({
        type: 'success',
        text: 'Se quitó tu foto de portada. Se mostrará el fondo de escenario predeterminado.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos quitar tu portada.',
      });
    }
  };

  const toggleInstrument = (instrumentId: number) => {
    setInstruments((prev) => {
      const exists = prev.some((i) => i.instrumentId === instrumentId);
      if (exists) {
        const filtered = prev.filter((i) => i.instrumentId !== instrumentId);
        if (filtered.length > 0 && !filtered.some((i) => i.isPrimary)) {
          filtered[0] = { ...filtered[0]!, isPrimary: true };
        }
        return filtered;
      }
      return [
        ...prev,
        {
          instrumentId,
          proficiencyLevel: 'INTERMEDIATE',
          isPrimary: prev.length === 0,
        },
      ];
    });
  };

  const setPrimaryInstrument = (instrumentId: number) => {
    setInstruments((prev) =>
      prev.map((item) => ({
        ...item,
        isPrimary: item.instrumentId === instrumentId,
      })),
    );
  };

  const setInstrumentLevel = (instrumentId: number, proficiencyLevel: ProficiencyLevel) => {
    setInstruments((prev) =>
      prev.map((item) =>
        item.instrumentId === instrumentId ? { ...item, proficiencyLevel } : item,
      ),
    );
  };

  const addPortfolioLink = () => {
    if (portfolioLinks.length >= MAX_PORTFOLIO_LINKS) {
      setStatusBanner({
        type: 'error',
        text: `Puedes agregar hasta ${MAX_PORTFOLIO_LINKS} enlaces de portafolio.`,
      });
      return;
    }
    const trimmedUrl = newLinkUrl.trim();
    if (!trimmedUrl.startsWith('https://')) {
      setStatusBanner({
        type: 'error',
        text: 'Ingresa una URL válida que inicie con https://',
      });
      return;
    }
    setPortfolioLinks((prev) => [
      ...prev,
      {
        platform: newLinkPlatform,
        label: newLinkLabel.trim() || PORTFOLIO_PLATFORM_LABELS[newLinkPlatform],
        url: trimmedUrl,
      },
    ]);
    setNewLinkLabel('');
    setNewLinkUrl('');
    setStatusBanner(null);
  };

  const handleSaveProfile = async () => {
    setStatusBanner(null);
    const parsedYears = Number.parseInt(yearsExperience.replace(/\D/g, ''), 10);

    const parsed = updateMyProfileRequestSchema.safeParse({
      displayName,
      municipalityId,
      bio: bio.trim() || null,
      yearsExperience: Number.isNaN(parsedYears) ? 0 : parsedYears,
      whatsappPhone: whatsappPhone.trim() ? whatsappPhone.trim() : null,
      ownsInstrument,
      ownsTransportation,
      instruments,
      genreIds,
      portfolioLinks: portfolioLinks.map((link) => ({
        platform: link.platform,
        label: link.label.trim() || PORTFOLIO_PLATFORM_LABELS[link.platform],
        url: link.url.trim(),
      })),
    });

    if (!parsed.success) {
      setStatusBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Revisa los datos de tu perfil.',
      });
      return;
    }

    try {
      await updateProfileMutation.mutateAsync(parsed.data);
      setStatusBanner({
        type: 'success',
        text: 'Tu perfil se guardó correctamente.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos guardar tu perfil.',
      });
    }
  };

  const handleSaveWeekly = async () => {
    setStatusBanner(null);
    const parsed = updateWeeklyAvailabilityRequestSchema.safeParse({ slots: weeklySlots });
    if (!parsed.success) {
      setStatusBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Revisa los horarios semanales.',
      });
      return;
    }

    try {
      await updateWeeklyMutation.mutateAsync(parsed.data);
      setStatusBanner({
        type: 'success',
        text: 'Disponibilidad semanal actualizada.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No pudimos guardar tu disponibilidad semanal.',
      });
    }
  };

  const handleQuickBlockDay = async (isoDate: string) => {
    setStatusBanner(null);
    if (isoDate < getTodayIsoDate()) {
      setStatusBanner({
        type: 'error',
        text: 'No puedes bloquear fechas anteriores a hoy.',
      });
      return;
    }
    const [yRaw, mRaw, dRaw] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
    const startsAt = new Date(yRaw ?? 1970, (mRaw ?? 1) - 1, dRaw ?? 1, 0, 0, 0, 0).toISOString();
    const endsAt = new Date(yRaw ?? 1970, (mRaw ?? 1) - 1, dRaw ?? 1, 23, 59, 0, 0).toISOString();
    await createBlockedMutation.mutateAsync({
      startsAt,
      endsAt,
      reason: 'Día bloqueado',
    });
    setStatusBanner({
      type: 'success',
      text: `Fecha ${isoDate} bloqueada en tu calendario.`,
    });
  };

  const handleQuickUnblockSlot = async (slotId: string) => {
    setStatusBanner(null);
    await deleteBlockedMutation.mutateAsync(slotId);
    setStatusBanner({
      type: 'success',
      text: 'Bloqueo eliminado de tu calendario.',
    });
  };

  const handleAddBlockedDate = async () => {
    setStatusBanner(null);
    const cleanDate = blockDate.trim();
    const cleanStart = blockStart.trim();
    const cleanEnd = blockEnd.trim();

    if (cleanDate < getTodayIsoDate()) {
      setStatusBanner({
        type: 'error',
        text: 'No puedes bloquear fechas anteriores a hoy.',
      });
      return;
    }
    if (isSameStartEndTime(cleanStart, cleanEnd)) {
      setStatusBanner({
        type: 'error',
        text: 'La hora de fin debe ser distinta a la hora de inicio.',
      });
      return;
    }

    const endDate = isOvernightWindow(cleanStart, cleanEnd) ? addOneDayIso(cleanDate) : cleanDate;
    const startsAt = `${cleanDate}T${cleanStart}:00-06:00`;
    const endsAt = `${endDate}T${cleanEnd}:00-06:00`;

    const parsed = createBlockedDateRequestSchema.safeParse({
      startsAt,
      endsAt,
      reason: blockReason.trim() || undefined,
    });

    if (!parsed.success) {
      setStatusBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Revisa la fecha y horas del bloqueo.',
      });
      return;
    }

    try {
      await createBlockedMutation.mutateAsync(parsed.data);
      setBlockReason('');
      setStatusBanner({
        type: 'success',
        text: 'Fecha bloqueada agregada a tu agenda.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'No pudimos agregar el bloqueo.',
      });
    }
  };

  if (myProfileQuery.isLoading) {
    return (
      <ScreenContainer maxWidth={contentWidths.detail}>
        <View style={styles.scroll}>
          <GigCardSkeleton />
          <GigCardSkeleton />
        </View>
      </ScreenContainer>
    );
  }

  const instrumentSummary =
    instruments.length > 0
      ? instruments
          .map((item) => catalogs?.instruments.find((c) => c.id === item.instrumentId)?.name)
          .filter(Boolean)
          .join(' · ')
      : 'Agrega tus instrumentos';

  const optimizedBannerUrl = getOptimizedCloudinaryUrl(myProfileQuery.data?.bannerUrl, 'banner');
  const hasCustomBanner = Boolean(optimizedBannerUrl && !bannerPreviewFailed);

  return (
    <ScreenContainer maxWidth={contentWidths.detail}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Compact atmospheric header card */}
          <Card style={styles.heroHeaderCard}>
            {/* Foto de portada (opcional) */}
            <View style={styles.bannerSection}>
              <View style={styles.bannerHeaderRow}>
                <Text style={[styles.bannerSectionLabel, { color: colors.textSoft }]}>
                  Foto de portada (opcional)
                </Text>
                <View style={styles.bannerActionsRow}>
                  <Pressable
                    onPress={() => void handlePickAndUploadBanner()}
                    disabled={uploadBannerMutation.isPending || deleteBannerMutation.isPending}
                    style={[
                      styles.changePhotoBtn,
                      { backgroundColor: colors.innerCard, borderColor: colors.border },
                    ]}
                  >
                    {uploadBannerMutation.isPending ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                      <>
                        <Ionicons name="image-outline" size={13} color={colors.accent} />
                        <Text style={[styles.changePhotoText, { color: colors.textPrimary }]}>
                          Cambiar portada
                        </Text>
                      </>
                    )}
                  </Pressable>

                  {myProfileQuery.data?.bannerUrl ? (
                    <Pressable
                      onPress={() => void handleRemoveBanner()}
                      disabled={deleteBannerMutation.isPending || uploadBannerMutation.isPending}
                      style={[
                        styles.changePhotoBtn,
                        { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                      ]}
                    >
                      {deleteBannerMutation.isPending ? (
                        <ActivityIndicator size="small" color={colors.dangerText} />
                      ) : (
                        <>
                          <Ionicons name="trash-outline" size={13} color={colors.dangerText} />
                          <Text style={[styles.changePhotoText, { color: colors.dangerText }]}>
                            Quitar
                          </Text>
                        </>
                      )}
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <View
                style={[
                  styles.bannerPreviewFrame,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Image
                  source={hasCustomBanner ? { uri: optimizedBannerUrl! } : stageHero}
                  style={[styles.bannerPreviewImg, !hasCustomBanner && styles.bannerPreviewDimmed]}
                  resizeMode="cover"
                  fadeDuration={150}
                  onError={() => {
                    if (hasCustomBanner) {
                      setBannerPreviewFailed(true);
                    }
                  }}
                />
                {!hasCustomBanner ? (
                  <View style={styles.bannerFallbackTag}>
                    <Text style={styles.bannerFallbackTagText}>Fondo predeterminado</Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.bannerHint, { color: colors.textMuted }]}>
                Opcional: usa una foto en escenario o tocando en vivo (máx. 5MB). Tu avatar circular
                de abajo es ideal para una foto clara de tu rostro.
              </Text>
            </View>

            <View style={[styles.identityDivider, { borderTopColor: colors.border }]} />

            <View style={styles.identityRow}>
              <View style={styles.avatarColumn}>
                <Avatar
                  avatarUrl={myProfileQuery.data?.avatarUrl}
                  displayName={displayName || user?.displayName}
                  size="xl"
                />
                <Pressable
                  onPress={() => void handlePickAndUploadAvatar()}
                  disabled={uploadAvatarMutation.isPending}
                  style={[
                    styles.changePhotoBtn,
                    { backgroundColor: colors.innerCard, borderColor: colors.border },
                  ]}
                >
                  {uploadAvatarMutation.isPending ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <>
                      <Ionicons name="camera-outline" size={13} color={colors.accent} />
                      <Text style={[styles.changePhotoText, { color: colors.textPrimary }]}>
                        Cambiar foto
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>

              <View style={styles.identityTextCol}>
                <Text style={[styles.heroName, { color: colors.textPrimary }]} numberOfLines={1}>
                  {displayName || user?.displayName || 'Mi perfil'}
                </Text>
                <Text
                  style={[styles.instrumentSummary, { color: colors.textSecondary }]}
                  numberOfLines={2}
                >
                  {instrumentSummary}
                </Text>
                <Text style={[styles.emailCaption, { color: colors.textMuted }]} numberOfLines={1}>
                  {user?.email}
                </Text>
              </View>
            </View>

            <View style={[styles.heroBottomBar, { borderTopColor: colors.border }]}>
              <View
                style={[
                  styles.locationBadge,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="location-outline" size={14} color={colors.accent} />
                <Text
                  style={[styles.locationBadgeText, { color: colors.textPrimary }]}
                  numberOfLines={1}
                >
                  {locationLabel || 'Sin municipio'}
                </Text>
              </View>

              <Badge
                label={myProfileQuery.data?.isProfileComplete ? 'Perfil completo' : 'Incompleto'}
                tone={myProfileQuery.data?.isProfileComplete ? 'success' : 'accent'}
                showDot={Boolean(myProfileQuery.data?.isProfileComplete)}
              />
              <RatingBadge
                averageRating={myProfileQuery.data?.averageRating}
                reviewsCount={myProfileQuery.data?.reviewsCount}
              />
            </View>

            {user?.userId ? (
              <Button
                title="Ver perfil público"
                variant="secondary"
                icon="eye-outline"
                onPress={() => router.push(`/musician/${user.userId}`)}
              />
            ) : null}
          </Card>

          {statusBanner ? (
            <View
              style={[
                styles.banner,
                statusBanner.type === 'success'
                  ? {
                      backgroundColor: colors.emeraldPillBg,
                      borderColor: colors.emeraldPillBorder,
                    }
                  : { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
            >
              <Text
                style={[
                  styles.bannerText,
                  {
                    color:
                      statusBanner.type === 'success' ? colors.emeraldPillText : colors.dangerText,
                  },
                ]}
              >
                {statusBanner.text}
              </Text>
            </View>
          ) : null}

          {/* Tema de la app */}
          <Card style={styles.card}>
            <SectionHeading title="Tema de la app" />
            <SegmentedControl<ThemeMode>
              options={[
                { key: 'dark', label: 'Oscuro' },
                { key: 'light', label: 'Terracota' },
                { key: 'system', label: 'Sistema' },
              ]}
              value={mode}
              onChange={setMode}
              surface="inner"
            />
          </Card>

          {/* Sobre mí y contacto privado */}
          <Card style={styles.card}>
            <SectionHeading title="Sobre mí y contacto privado" />

            <Input
              label="Nombre artístico o completo"
              leftIcon="person-outline"
              surface="inner"
              value={displayName}
              onChangeText={setDisplayName}
            />

            <Input
              label={`Sobre mí (${bio.length}/600)`}
              placeholder="Ej. Marimbista y bajista versátil en Tuxtla y San Cristóbal..."
              surface="inner"
              multiline
              maxLength={600}
              value={bio}
              onChangeText={setBio}
            />

            <Input
              label="WhatsApp privado (10 dígitos)"
              placeholder="Ej. 961 123 4567"
              leftIcon="logo-whatsapp"
              surface="inner"
              keyboardType="phone-pad"
              value={whatsappPhone}
              onChangeText={setWhatsappPhone}
              helperText="Solo se revela cuando aceptas o te aceptan en un hueso."
            />

            <Input
              label="Años de experiencia"
              leftIcon="ribbon-outline"
              surface="inner"
              keyboardType="number-pad"
              value={yearsExperience}
              onChangeText={setYearsExperience}
            />

            <View
              style={[
                styles.switchBox,
                { backgroundColor: colors.innerCard, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.label, { color: colors.textPrimary }]}>
                Cuento con instrumento propio
              </Text>
              <Switch
                value={ownsInstrument}
                onValueChange={setOwnsInstrument}
                trackColor={{ false: colors.chipBg, true: colors.accent }}
                thumbColor={ownsInstrument ? '#FFFFFF' : colors.textSecondary}
              />
            </View>

            <View
              style={[
                styles.switchBox,
                { backgroundColor: colors.innerCard, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.label, { color: colors.textPrimary }]}>
                Cuento con transporte propio
              </Text>
              <Switch
                value={ownsTransportation}
                onValueChange={setOwnsTransportation}
                trackColor={{ false: colors.chipBg, true: colors.accent }}
                thumbColor={ownsTransportation ? '#FFFFFF' : colors.textSecondary}
              />
            </View>

            <View style={styles.fieldBlock}>
              <Text style={[styles.label, { color: colors.textSoft }]}>Municipio / Ciudad</Text>
              <Pressable
                onPress={() => setLocationModalOpen(true)}
                style={[
                  styles.locationSelector,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="location-outline" size={18} color={colors.accent} />
                <Text
                  style={[
                    styles.locationSelectorText,
                    { color: locationLabel ? colors.textPrimary : colors.textMuted },
                  ]}
                  numberOfLines={1}
                >
                  {locationLabel || 'Buscar municipio (ej. Coita, Tuxtla, CDMX)...'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </Card>

          {/* Instrumentos y experiencia */}
          <Card style={styles.card}>
            <SectionHeading title="Instrumentos y experiencia" />
            <View style={styles.wrapChips}>
              {catalogs?.instruments.map((inst) => (
                <Chip
                  key={inst.id}
                  label={inst.name}
                  selected={instruments.some((i) => i.instrumentId === inst.id)}
                  onPress={() => toggleInstrument(inst.id)}
                />
              ))}
            </View>

            {instruments.map((item) => {
              const catalogInst = catalogs?.instruments.find((i) => i.id === item.instrumentId);
              if (!catalogInst) {
                return null;
              }
              return (
                <View
                  key={item.instrumentId}
                  style={[
                    styles.instrumentConfigBox,
                    { backgroundColor: colors.innerCard, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.instrumentName, { color: colors.textPrimary }]}>
                      {catalogInst.name}
                    </Text>
                    <Chip
                      label={item.isPrimary ? 'Principal ★' : 'Hacer principal'}
                      selected={item.isPrimary}
                      onPress={() => setPrimaryInstrument(item.instrumentId)}
                    />
                  </View>
                  <View style={styles.wrapChips}>
                    {PROFICIENCY_LEVELS.map((lvl) => (
                      <Chip
                        key={lvl}
                        label={PROFICIENCY_LEVEL_LABELS[lvl]}
                        selected={item.proficiencyLevel === lvl}
                        onPress={() => setInstrumentLevel(item.instrumentId, lvl)}
                      />
                    ))}
                  </View>
                </View>
              );
            })}
          </Card>

          {/* Géneros musicales */}
          <Card style={styles.card}>
            <SectionHeading title="Géneros musicales" />
            <View style={styles.wrapChips}>
              {catalogs?.genres.map((genre) => (
                <Chip
                  key={genre.id}
                  label={genre.name}
                  selected={genreIds.includes(genre.id)}
                  onPress={() =>
                    setGenreIds((prev) =>
                      prev.includes(genre.id)
                        ? prev.filter((id) => id !== genre.id)
                        : [...prev, genre.id],
                    )
                  }
                />
              ))}
            </View>
          </Card>

          {/* Portafolio y redes */}
          <Card style={styles.card}>
            <SectionHeading
              title="Portafolio y redes"
              right={
                <Text style={[styles.caption, tabularNums, { color: colors.textMuted }]}>
                  {portfolioLinks.length}/{MAX_PORTFOLIO_LINKS}
                </Text>
              }
            />

            {portfolioLinks.map((link, idx) => (
              <View
                key={`${link.url}-${idx}`}
                style={[
                  styles.linkRow,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name={getPlatformIcon(link.platform)} size={20} color={colors.accent} />
                <View style={styles.flex}>
                  <Text style={[styles.instrumentName, { color: colors.textPrimary }]}>
                    {link.label || PORTFOLIO_PLATFORM_LABELS[link.platform]}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                    {link.url}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    setPortfolioLinks((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                  }
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.dangerText} />
                </Pressable>
              </View>
            ))}

            {portfolioLinks.length < MAX_PORTFOLIO_LINKS ? (
              <>
                <View style={styles.wrapChips}>
                  {PORTFOLIO_PLATFORMS.map((platform) => (
                    <Chip
                      key={platform}
                      label={PORTFOLIO_PLATFORM_LABELS[platform]}
                      selected={newLinkPlatform === platform}
                      onPress={() => setNewLinkPlatform(platform)}
                    />
                  ))}
                </View>

                <Input
                  label="Etiqueta (opcional)"
                  placeholder={`Ej. Mi ${PORTFOLIO_PLATFORM_LABELS[newLinkPlatform]}`}
                  surface="inner"
                  value={newLinkLabel}
                  onChangeText={setNewLinkLabel}
                />
                <Input
                  label="URL (debe iniciar con https://)"
                  placeholder="https://instagram.com/tu_usuario"
                  leftIcon="link-outline"
                  surface="inner"
                  autoCapitalize="none"
                  value={newLinkUrl}
                  onChangeText={setNewLinkUrl}
                />
                <Button title="+ Agregar enlace" variant="secondary" onPress={addPortfolioLink} />
              </>
            ) : null}
          </Card>

          <Button
            title="Guardar perfil"
            loading={updateProfileMutation.isPending}
            onPress={() => void handleSaveProfile()}
            icon="save-outline"
            style={styles.saveBtn}
          />

          {/* Mi disponibilidad (Calendario interactivo mensual) */}
          <Card style={styles.card}>
            <SectionHeading title="Mi disponibilidad" accentColor="emerald" />
            <AvailabilityCalendar
              mode="owner"
              month={calendarMonth}
              onChangeMonth={setCalendarMonth}
              days={myCalendarQuery.data?.days ?? []}
              isLoading={myCalendarQuery.isLoading}
              selectedDate={selectedCalendarDate}
              onSelectDate={setSelectedCalendarDate}
              ownerBlockedDates={blockedDatesQuery.data?.data ?? []}
              onOwnerBlockDay={handleQuickBlockDay}
              onOwnerUnblockSlot={handleQuickUnblockSlot}
              isMutating={createBlockedMutation.isPending || deleteBlockedMutation.isPending}
            />
          </Card>

          {/* Disponibilidad semanal habitual (real backend data) */}
          <Card style={styles.card}>
            <SectionHeading title="Disponibilidad semanal habitual" accentColor="emerald" />
            {weeklySlots.map((slot) => (
              <View key={slot.dayOfWeek} style={styles.weeklyRow}>
                <View style={styles.weeklyDayToggle}>
                  <Switch
                    value={slot.isAvailable}
                    onValueChange={(val) =>
                      setWeeklySlots((prev) =>
                        prev.map((s) =>
                          s.dayOfWeek === slot.dayOfWeek ? { ...s, isAvailable: val } : s,
                        ),
                      )
                    }
                    trackColor={{ false: colors.chipBg, true: colors.stageEmerald }}
                  />
                  <Text style={[styles.instrumentName, { color: colors.textPrimary }]}>
                    {WEEKDAY_NAMES[slot.dayOfWeek]}
                  </Text>
                </View>
                <View style={styles.weeklyTimes}>
                  <Input
                    surface="inner"
                    value={slot.startTime}
                    onChangeText={(txt) =>
                      setWeeklySlots((prev) =>
                        prev.map((s) =>
                          s.dayOfWeek === slot.dayOfWeek ? { ...s, startTime: txt } : s,
                        ),
                      )
                    }
                    containerStyle={styles.timeInput}
                  />
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>a</Text>
                  <Input
                    surface="inner"
                    value={slot.endTime}
                    onChangeText={(txt) =>
                      setWeeklySlots((prev) =>
                        prev.map((s) =>
                          s.dayOfWeek === slot.dayOfWeek ? { ...s, endTime: txt } : s,
                        ),
                      )
                    }
                    containerStyle={styles.timeInput}
                  />
                </View>
              </View>
            ))}

            <Button
              title="Guardar disponibilidad semanal"
              variant="secondary"
              loading={updateWeeklyMutation.isPending}
              onPress={() => void handleSaveWeekly()}
            />
          </Card>

          {/* Fechas bloqueadas (real backend data) */}
          <Card style={styles.card}>
            <SectionHeading title="Fechas bloqueadas" accentColor="emerald" />

            {blockedDatesQuery.data?.data.map((slot) => (
              <View
                key={slot.id}
                style={[
                  styles.linkRow,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[styles.instrumentName, tabularNums, { color: colors.textPrimary }]}>
                    {slot.startsAt.slice(0, 16).replace('T', ' ')} → {slot.endsAt.slice(11, 16)}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textSecondary }]}>
                    {slot.reason ??
                      (slot.source === 'GIG_ACCEPTED' ? 'Hueso confirmado' : 'Bloqueo manual')}
                  </Text>
                </View>
                {slot.source === 'GIG_ACCEPTED' ? (
                  <Badge label="Confirmado" tone="success" showDot />
                ) : (
                  <Pressable onPress={() => void deleteBlockedMutation.mutateAsync(slot.id)}>
                    <Ionicons name="trash-outline" size={20} color={colors.dangerText} />
                  </Pressable>
                )}
              </View>
            ))}

            <DatePickerField
              label="Bloquear fecha"
              value={blockDate}
              onChange={setBlockDate}
              minDate={getTodayIsoDate()}
            />
            <View style={styles.rowTwo}>
              <TimePickerField
                label="Inicio (24h)"
                value={blockStart}
                onChange={setBlockStart}
                containerStyle={styles.flex}
              />
              <TimePickerField
                label="Fin (24h)"
                value={blockEnd}
                onChange={setBlockEnd}
                containerStyle={styles.flex}
              />
            </View>
            {isOvernightWindow(blockStart, blockEnd) ? (
              <Badge label="Cruza medianoche (termina al día siguiente)" tone="accent" />
            ) : null}
            <Input
              label="Motivo (opcional)"
              placeholder="Ej. Boda fuera de la ciudad"
              surface="inner"
              value={blockReason}
              onChangeText={setBlockReason}
            />
            <Button
              title="Bloquear horario"
              variant="secondary"
              loading={createBlockedMutation.isPending}
              onPress={() => void handleAddBlockedDate()}
            />
          </Card>

          {/* Mis reseñas (reputación verificada recibida) */}
          <Card style={styles.card}>
            <SectionHeading
              title="Mis reseñas"
              right={
                <RatingBadge
                  averageRating={myReviewsQuery.data?.averageRating}
                  reviewsCount={myReviewsQuery.data?.reviewsCount}
                  compact
                />
              }
            />
            {(myReviewsQuery.data?.received.length ?? 0) === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                Aún no tienes reseñas recibidas. Al concluir un hueso o solicitud directa
                confirmada, ambas partes podrán calificarse.
              </Text>
            ) : (
              myReviewsQuery.data?.received.map((rev) => (
                <View
                  key={rev.id}
                  style={[
                    styles.instrumentConfigBox,
                    { backgroundColor: colors.innerCard, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.instrumentName, { color: colors.textPrimary }]}>
                      {rev.reviewer.displayName}
                    </Text>
                    <View style={styles.starsMiniRow}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Ionicons
                          key={s}
                          name={s <= rev.rating ? 'star' : 'star-outline'}
                          size={13}
                          color={s <= rev.rating ? colors.accent : colors.borderStrong}
                        />
                      ))}
                    </View>
                  </View>
                  <View style={styles.wrapChips}>
                    <Badge label={rev.contextLabel} tone="success" showDot />
                    {rev.tags.map((tag) => (
                      <Badge key={tag} label={REVIEW_TAG_LABELS[tag]} tone="neutral" />
                    ))}
                  </View>
                  {rev.comment ? (
                    <Text style={[styles.caption, { color: colors.textSoft }]}>
                      “{rev.comment}”
                    </Text>
                  ) : null}
                  <Text style={[styles.emailCaption, { color: colors.textMuted }]}>
                    {formatGigDate(rev.createdAt.slice(0, 10))}
                  </Text>
                </View>
              ))
            )}
          </Card>

          <Button
            title="Cerrar sesión"
            variant="danger"
            icon="log-out-outline"
            onPress={() => void signOut()}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <LocationPickerModal
        visible={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        mode="select"
        title="Tu ciudad o municipio base"
        selectedStateId={selectedStateId}
        selectedMunicipalityId={municipalityId}
        onSelectLocation={(loc) => {
          setSelectedStateId(loc.stateId);
          setMunicipalityId(loc.municipalityId);
          if (loc.municipalityName && loc.stateCode) {
            setLocationLabel(formatMunicipalityShort(loc.municipalityName, loc.stateCode));
          }
        }}
      />

      <ImageCropModal
        visible={Boolean(cropDraft)}
        kind={cropDraft?.kind ?? 'avatar'}
        sourceUri={cropDraft?.uri ?? null}
        initialNaturalSize={cropDraft?.naturalSize ?? null}
        isUploading={uploadAvatarMutation.isPending || uploadBannerMutation.isPending}
        onCancel={clearCropDraft}
        onConfirm={handleConfirmCroppedImage}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  heroHeaderCard: {
    gap: spacing.md,
  },
  bannerSection: {
    gap: spacing.xs + 2,
  },
  bannerHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  bannerSectionLabel: {
    ...typography.captionStrong,
  },
  bannerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  bannerPreviewFrame: {
    width: '100%',
    aspectRatio: 2.4,
    borderRadius: radii.md,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  bannerPreviewImg: {
    width: '100%',
    height: '100%',
  },
  bannerPreviewDimmed: {
    opacity: 0.65,
  },
  bannerFallbackTag: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    backgroundColor: 'rgba(17, 16, 15, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(245, 242, 235, 0.20)',
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  bannerFallbackTagText: {
    ...typography.micro,
    letterSpacing: 0,
    color: '#F5F2EB',
  },
  bannerHint: {
    ...typography.micro,
    letterSpacing: 0,
    lineHeight: 16,
  },
  identityDivider: {
    borderTopWidth: 1,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarColumn: {
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  changePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.full,
    borderWidth: 1,
    minHeight: 28,
  },
  changePhotoText: {
    ...typography.micro,
    letterSpacing: 0,
  },
  identityTextCol: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  heroName: {
    ...typography.h2,
  },
  instrumentSummary: {
    ...typography.caption,
  },
  emailCaption: {
    ...typography.micro,
    letterSpacing: 0,
  },
  heroBottomBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
  locationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    borderWidth: 1,
    maxWidth: 240,
  },
  locationBadgeText: {
    ...typography.micro,
    letterSpacing: 0,
    flexShrink: 1,
  },
  banner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  bannerText: {
    ...typography.captionStrong,
  },
  card: {
    gap: spacing.md,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
  },
  caption: {
    ...typography.caption,
  },
  switchBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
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
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  instrumentConfigBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  instrumentName: {
    ...typography.bodySemiBold,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.md,
  },
  weeklyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  weeklyDayToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    width: 100,
  },
  weeklyTimes: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  timeInput: {
    width: 82,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  saveBtn: {
    minHeight: 50,
  },
  starsMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});
