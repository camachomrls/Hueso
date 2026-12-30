import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useTheme } from '../theme/theme-context';
import { radii, spacing, tabularNums, typography } from '../theme/tokens';
import {
  CROP_PRESETS,
  MAX_ZOOM,
  MIN_ZOOM,
  clamp,
  clampCropOffset,
  clampZoom,
  computeRenderedImageSize,
  type CropKind,
  type Offset2D,
  type Size2D,
} from '../utils/crop-math';
import { exportCroppedImage, type CroppedImageResult } from '../utils/image-crop-export';
import { Button } from './ui/Button';

export interface ImageCropModalProps {
  visible: boolean;
  kind: CropKind;
  sourceUri: string | null;
  initialNaturalSize?: Size2D | null;
  isUploading?: boolean;
  onCancel: () => void;
  onConfirm: (result: CroppedImageResult) => Promise<void> | void;
}

function getTouchDistance(event: GestureResponderEvent): number | null {
  const touches = event.nativeEvent.touches;
  if (!touches || touches.length < 2) {
    return null;
  }
  const t0 = touches[0];
  const t1 = touches[1];
  if (!t0 || !t1) {
    return null;
  }
  const dx = t1.pageX - t0.pageX;
  const dy = t1.pageY - t0.pageY;
  return Math.hypot(dx, dy);
}

function loadImageNaturalSize(uri: string): Promise<Size2D> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve({ width: img.naturalWidth, height: img.naturalHeight });
        } else {
          reject(new Error('No pudimos leer las dimensiones de la imagen.'));
        }
      };
      img.onerror = () => reject(new Error('No pudimos cargar la imagen seleccionada.'));
      img.src = uri;
    });
  }

  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => {
        if (width > 0 && height > 0) {
          resolve({ width, height });
        } else {
          reject(new Error('No pudimos leer las dimensiones de la imagen.'));
        }
      },
      () => reject(new Error('No pudimos cargar la imagen seleccionada.')),
    );
  });
}

export function ImageCropModal({
  visible,
  kind,
  sourceUri,
  initialNaturalSize,
  isUploading = false,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const preset = CROP_PRESETS[kind];

  const [naturalSize, setNaturalSize] = useState<Size2D | null>(initialNaturalSize ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState<Offset2D>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [sliderWidth, setSliderWidth] = useState(1);

  const zoomRef = useRef(MIN_ZOOM);
  const offsetRef = useRef<Offset2D>({ x: 0, y: 0 });
  const dragStartOffsetRef = useRef<Offset2D>({ x: 0, y: 0 });
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(MIN_ZOOM);

  const frameSize = useMemo<Size2D>(() => {
    if (kind === 'avatar') {
      const side = Math.max(200, Math.min(windowWidth - 88, 280));
      return { width: side, height: side };
    }
    const width = Math.max(240, Math.min(windowWidth - 64, 420));
    return { width, height: Math.round(width / preset.aspectRatio) };
  }, [kind, windowWidth, preset.aspectRatio]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  useEffect(() => {
    if (!visible || !sourceUri) {
      return;
    }

    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
    zoomRef.current = MIN_ZOOM;
    offsetRef.current = { x: 0, y: 0 };
    setLoadError(null);
    setExportError(null);

    if (initialNaturalSize && initialNaturalSize.width > 0 && initialNaturalSize.height > 0) {
      setNaturalSize(initialNaturalSize);
      return;
    }

    let cancelled = false;
    setNaturalSize(null);
    loadImageNaturalSize(sourceUri)
      .then((dims) => {
        if (!cancelled) {
          setNaturalSize(dims);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'No pudimos cargar la imagen seleccionada.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [visible, sourceUri, kind, initialNaturalSize]);

  const naturalRef = useRef<Size2D | null>(naturalSize);
  const frameRef = useRef<Size2D>(frameSize);
  naturalRef.current = naturalSize;
  frameRef.current = frameSize;

  const applyZoom = useCallback((nextRawZoom: number) => {
    const nextZoom = clampZoom(nextRawZoom);
    const nat = naturalRef.current;
    const frm = frameRef.current;
    const clampedOffset = nat
      ? clampCropOffset(offsetRef.current, nat, frm, nextZoom)
      : { x: 0, y: 0 };
    zoomRef.current = nextZoom;
    offsetRef.current = clampedOffset;
    setZoom(nextZoom);
    setOffset(clampedOffset);
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const pinchDist = getTouchDistance(event);
          if (pinchDist !== null) {
            pinchStartDistanceRef.current = pinchDist;
            pinchStartZoomRef.current = zoomRef.current;
          } else {
            pinchStartDistanceRef.current = null;
          }
          dragStartOffsetRef.current = offsetRef.current;
          setIsDragging(true);
        },
        onPanResponderMove: (event, gestureState) => {
          const nat = naturalRef.current;
          if (!nat) {
            return;
          }
          const pinchDist = getTouchDistance(event);
          if (pinchDist !== null) {
            if (pinchStartDistanceRef.current === null || pinchStartDistanceRef.current <= 0) {
              pinchStartDistanceRef.current = pinchDist;
              pinchStartZoomRef.current = zoomRef.current;
              return;
            }
            const scaleRatio = pinchDist / pinchStartDistanceRef.current;
            applyZoom(pinchStartZoomRef.current * scaleRatio);
            return;
          }

          if (pinchStartDistanceRef.current !== null) {
            // Finger lifted after pinch: reset drag anchor smoothly
            pinchStartDistanceRef.current = null;
            dragStartOffsetRef.current = {
              x: offsetRef.current.x - gestureState.dx,
              y: offsetRef.current.y - gestureState.dy,
            };
          }

          const candidate = {
            x: dragStartOffsetRef.current.x + gestureState.dx,
            y: dragStartOffsetRef.current.y + gestureState.dy,
          };
          const clamped = clampCropOffset(candidate, nat, frameRef.current, zoomRef.current);
          offsetRef.current = clamped;
          setOffset(clamped);
        },
        onPanResponderRelease: () => {
          pinchStartDistanceRef.current = null;
          setIsDragging(false);
        },
        onPanResponderTerminate: () => {
          pinchStartDistanceRef.current = null;
          setIsDragging(false);
        },
      }),
    [applyZoom],
  );

  const sliderWidthRef = useRef(1);
  const updateZoomFromSliderX = useCallback(
    (locationX: number) => {
      const ratio = clamp(locationX / Math.max(1, sliderWidthRef.current), 0, 1);
      applyZoom(MIN_ZOOM + ratio * (MAX_ZOOM - MIN_ZOOM));
    },
    [applyZoom],
  );

  const sliderPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          updateZoomFromSliderX(event.nativeEvent.locationX);
        },
        onPanResponderMove: (event) => {
          updateZoomFromSliderX(event.nativeEvent.locationX);
        },
      }),
    [updateZoomFromSliderX],
  );

  const handleSliderLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.max(1, event.nativeEvent.layout.width);
    sliderWidthRef.current = nextWidth;
    setSliderWidth(nextWidth);
  };

  const handleReset = () => {
    zoomRef.current = MIN_ZOOM;
    offsetRef.current = { x: 0, y: 0 };
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
  };

  const handleConfirm = async () => {
    if (!sourceUri || !naturalSize || isProcessing || isUploading) {
      return;
    }

    setExportError(null);
    setIsProcessing(true);
    try {
      const result = await exportCroppedImage({
        kind,
        sourceUri,
        naturalSize,
        frameSize,
        zoom: zoomRef.current,
        offset: offsetRef.current,
      });
      await onConfirm(result);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'No pudimos procesar la imagen. Intenta con otra.',
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const rendered = naturalSize ? computeRenderedImageSize(naturalSize, frameSize, zoom) : null;
  const imgLeft = rendered ? (frameSize.width - rendered.width) / 2 + offset.x : 0;
  const imgTop = rendered ? (frameSize.height - rendered.height) / 2 + offset.y : 0;
  const zoomRatio = (zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM);
  const thumbLeft = Math.max(0, Math.min(sliderWidth - 20, zoomRatio * (sliderWidth - 20)));
  const isModified = zoom > MIN_ZOOM + 0.01 || Math.abs(offset.x) > 1 || Math.abs(offset.y) > 1;
  const isBusy = isProcessing || isUploading;
  const busyLabel = isProcessing
    ? 'Procesando...'
    : isUploading
      ? 'Subiendo...'
      : 'Guardar y subir';

  // For circular avatar guide: a large border ring positioned around the circle hides corners cleanly
  const circleMaskOuterRadius = frameSize.width;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerTextCol}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {kind === 'avatar' ? 'Encuadra tu foto de perfil' : 'Encuadra tu portada'}
              </Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {kind === 'avatar'
                  ? 'Arrastra y haz zoom para centrar tu rostro. Se exportará en 512×512.'
                  : 'Arrastra y haz zoom en proporción panorámica (2.4:1). Máx. 1440×600.'}
              </Text>
            </View>
            <Pressable
              onPress={onCancel}
              disabled={isBusy}
              accessibilityRole="button"
              accessibilityLabel="Cerrar recorte"
              style={[styles.closeBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* Interactive Crop Viewport */}
          <View style={styles.stageCenter}>
            <View
              style={[
                styles.cropFrame,
                {
                  width: frameSize.width,
                  height: frameSize.height,
                  backgroundColor: colors.innerCard,
                  borderColor: colors.borderStrong,
                },
                Platform.OS === 'web'
                  ? ({
                      touchAction: 'none',
                      userSelect: 'none',
                      cursor: isDragging ? 'grabbing' : 'grab',
                    } as object)
                  : null,
              ]}
              {...panResponder.panHandlers}
            >
              {loadError ? (
                <View style={styles.centerFill}>
                  <Ionicons name="alert-circle-outline" size={28} color={colors.dangerText} />
                  <Text style={[styles.errorText, { color: colors.dangerText }]}>{loadError}</Text>
                </View>
              ) : !naturalSize || !sourceUri || !rendered ? (
                <View style={styles.centerFill}>
                  <ActivityIndicator size="small" color={colors.accent} />
                  <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                    Cargando imagen...
                  </Text>
                </View>
              ) : (
                <Image
                  source={{ uri: sourceUri }}
                  pointerEvents="none"
                  resizeMode="stretch"
                  style={
                    {
                      position: 'absolute',
                      left: imgLeft,
                      top: imgTop,
                      width: rendered.width,
                      height: rendered.height,
                      ...(Platform.OS === 'web' ? { userSelect: 'none' } : {}),
                    } as object
                  }
                />
              )}

              {/* Visual mask overlays */}
              {kind === 'avatar' ? (
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  {/* Thick semi-opaque border creates crisp circular cutout without SVG */}
                  <View
                    style={{
                      position: 'absolute',
                      top: -circleMaskOuterRadius / 2,
                      left: -circleMaskOuterRadius / 2,
                      width: frameSize.width + circleMaskOuterRadius,
                      height: frameSize.height + circleMaskOuterRadius,
                      borderRadius: (frameSize.width + circleMaskOuterRadius) / 2,
                      borderWidth: circleMaskOuterRadius / 2,
                      borderColor: 'rgba(17, 16, 15, 0.58)',
                    }}
                  />
                  <View
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        borderRadius: frameSize.width / 2,
                        borderWidth: 2,
                        borderColor: colors.accent,
                      },
                    ]}
                  />
                </View>
              ) : (
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  {/* Rule of thirds guide for panoramic banner */}
                  <View style={[styles.gridLineV, { left: '33.33%' }]} />
                  <View style={[styles.gridLineV, { left: '66.66%' }]} />
                  <View style={[styles.gridLineH, { top: '33.33%' }]} />
                  <View style={[styles.gridLineH, { top: '66.66%' }]} />
                  <View
                    style={[
                      StyleSheet.absoluteFill,
                      { borderWidth: 2, borderColor: colors.accent },
                    ]}
                  />
                </View>
              )}
            </View>
          </View>

          {/* Zoom Controls */}
          <View style={styles.controlsBlock}>
            <View style={styles.zoomHeaderRow}>
              <Text style={[styles.zoomLabel, { color: colors.textSecondary }]}>
                Zoom{' '}
                <Text style={[tabularNums, { color: colors.textPrimary }]}>{zoom.toFixed(1)}×</Text>
              </Text>
              {isModified ? (
                <Pressable onPress={handleReset} disabled={isBusy} accessibilityRole="button">
                  <Text style={[styles.resetText, { color: colors.accent }]}>Centrar</Text>
                </Pressable>
              ) : (
                <Text style={[styles.gestureHint, { color: colors.textMuted }]}>
                  Arrastra o usa el deslizador
                </Text>
              )}
            </View>

            <View style={styles.sliderRow}>
              <Pressable
                onPress={() => applyZoom(zoom - 0.15)}
                disabled={isBusy || zoom <= MIN_ZOOM + 0.001}
                accessibilityRole="button"
                accessibilityLabel="Alejar"
                style={[
                  styles.zoomBtn,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="remove" size={18} color={colors.textPrimary} />
              </Pressable>

              <View
                style={styles.sliderHitArea}
                onLayout={handleSliderLayout}
                {...sliderPanResponder.panHandlers}
              >
                <View style={[styles.sliderTrack, { backgroundColor: colors.borderStrong }]}>
                  <View
                    style={[
                      styles.sliderFill,
                      { width: `${zoomRatio * 100}%`, backgroundColor: colors.accent },
                    ]}
                  />
                </View>
                <View
                  pointerEvents="none"
                  style={[
                    styles.sliderThumb,
                    {
                      left: thumbLeft,
                      backgroundColor: colors.accent,
                      borderColor: colors.bg,
                    },
                  ]}
                />
              </View>

              <Pressable
                onPress={() => applyZoom(zoom + 0.15)}
                disabled={isBusy || zoom >= MAX_ZOOM - 0.001}
                accessibilityRole="button"
                accessibilityLabel="Acercar"
                style={[
                  styles.zoomBtn,
                  { backgroundColor: colors.innerCard, borderColor: colors.border },
                ]}
              >
                <Ionicons name="add" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {exportError ? (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
              ]}
            >
              <Text style={[styles.errorText, { color: colors.dangerText }]}>{exportError}</Text>
            </View>
          ) : null}

          <View style={styles.footerRow}>
            <Button
              title="Cancelar"
              variant="secondary"
              disabled={isBusy}
              onPress={onCancel}
              style={styles.footerBtn}
            />
            <Button
              title={busyLabel}
              icon="cloud-upload-outline"
              loading={isBusy}
              disabled={!naturalSize || Boolean(loadError)}
              onPress={() => void handleConfirm()}
              style={styles.footerBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 16, 15, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 468,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.h3,
  },
  subtitle: {
    ...typography.caption,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  cropFrame: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md,
  },
  loadingText: {
    ...typography.caption,
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(245, 242, 235, 0.28)',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(245, 242, 235, 0.28)',
  },
  controlsBlock: {
    gap: spacing.xs,
  },
  zoomHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  zoomLabel: {
    ...typography.captionStrong,
  },
  resetText: {
    ...typography.captionStrong,
  },
  gestureHint: {
    ...typography.micro,
    letterSpacing: 0,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  zoomBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderHitArea: {
    flex: 1,
    height: 36,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  sliderFill: {
    height: '100%',
  },
  sliderThumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorText: {
    ...typography.caption,
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  footerBtn: {
    flex: 1,
  },
});
