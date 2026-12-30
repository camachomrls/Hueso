export type CropKind = 'avatar' | 'banner';

export interface Size2D {
  width: number;
  height: number;
}

export interface Offset2D {
  x: number;
  y: number;
}

export interface CropRect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export interface CropPreset {
  aspectRatio: number;
  maxWidth: number;
  maxHeight: number;
  quality: number;
  fieldName: 'avatar' | 'banner';
  filename: string;
  maskShape: 'circle' | 'rect';
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;

export const CROP_PRESETS: Record<CropKind, CropPreset> = {
  avatar: {
    aspectRatio: 1,
    maxWidth: 512,
    maxHeight: 512,
    quality: 0.84,
    fieldName: 'avatar',
    filename: 'avatar.jpg',
    maskShape: 'circle',
  },
  banner: {
    aspectRatio: 2.4,
    maxWidth: 1440,
    maxHeight: 600,
    quality: 0.84,
    fieldName: 'banner',
    filename: 'banner.jpg',
    maskShape: 'rect',
  },
};

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

export function clampZoom(zoom: number): number {
  return clamp(zoom, MIN_ZOOM, MAX_ZOOM);
}

export function computeBaseCoverScale(natural: Size2D, frame: Size2D): number {
  if (natural.width <= 0 || natural.height <= 0 || frame.width <= 0 || frame.height <= 0) {
    return 1;
  }
  return Math.max(frame.width / natural.width, frame.height / natural.height);
}

export function computeRenderedImageSize(
  natural: Size2D,
  frame: Size2D,
  zoom: number,
): { width: number; height: number; totalScale: number } {
  const safeZoom = clampZoom(zoom);
  const totalScale = computeBaseCoverScale(natural, frame) * safeZoom;
  return {
    width: natural.width * totalScale,
    height: natural.height * totalScale,
    totalScale,
  };
}

/**
 * Clamps pan offset so the rendered image always completely covers the crop frame
 * with zero empty/black gaps along any edge.
 */
export function clampCropOffset(
  offset: Offset2D,
  natural: Size2D,
  frame: Size2D,
  zoom: number,
): Offset2D {
  const rendered = computeRenderedImageSize(natural, frame, zoom);
  const maxX = Math.max(0, (rendered.width - frame.width) / 2);
  const maxY = Math.max(0, (rendered.height - frame.height) / 2);
  return {
    x: clamp(offset.x, -maxX, maxX) || 0,
    y: clamp(offset.y, -maxY, maxY) || 0,
  };
}

/**
 * Maps the visible crop frame back to integer source pixel coordinates strictly
 * contained within `[0, natural.width] x [0, natural.height]`.
 */
export function computeSourceCropRect(
  natural: Size2D,
  frame: Size2D,
  zoom: number,
  offset: Offset2D,
): CropRect {
  const safeNaturalW = Math.max(1, Math.round(natural.width));
  const safeNaturalH = Math.max(1, Math.round(natural.height));
  const clampedOffset = clampCropOffset(offset, natural, frame, zoom);
  const rendered = computeRenderedImageSize(natural, frame, zoom);

  const imageLeft = (frame.width - rendered.width) / 2 + clampedOffset.x;
  const imageTop = (frame.height - rendered.height) / 2 + clampedOffset.y;

  const rawOriginX = -imageLeft / rendered.totalScale;
  const rawOriginY = -imageTop / rendered.totalScale;
  const rawWidth = frame.width / rendered.totalScale;
  const rawHeight = frame.height / rendered.totalScale;

  const width = clamp(Math.round(rawWidth), 1, safeNaturalW);
  const height = clamp(Math.round(rawHeight), 1, safeNaturalH);
  const originX = clamp(Math.round(rawOriginX), 0, Math.max(0, safeNaturalW - width));
  const originY = clamp(Math.round(rawOriginY), 0, Math.max(0, safeNaturalH - height));

  return { originX, originY, width, height };
}

/**
 * Computes final export dimensions capped at `preset.maxWidth x preset.maxHeight`,
 * preserving the preset aspect ratio without upscaling tiny images.
 */
export function computeTargetExportSize(cropRect: CropRect, preset: CropPreset): Size2D {
  const srcW = Math.max(1, cropRect.width);
  const srcH = Math.max(1, cropRect.height);
  const scale = Math.min(1, preset.maxWidth / srcW, preset.maxHeight / srcH);
  const width = clamp(Math.round(srcW * scale), 1, preset.maxWidth);
  const height = clamp(Math.round(width / preset.aspectRatio), 1, preset.maxHeight);
  return { width, height };
}
