import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import {
  CROP_PRESETS,
  computeSourceCropRect,
  computeTargetExportSize,
  type CropKind,
  type Offset2D,
  type Size2D,
} from './crop-math';

export interface ExportCroppedImageParams {
  kind: CropKind;
  sourceUri: string;
  naturalSize: Size2D;
  frameSize: Size2D;
  zoom: number;
  offset: Offset2D;
}

export interface CroppedImageResult {
  formData: FormData;
  width: number;
  height: number;
  sizeBytes?: number;
  previewUri?: string;
}

function loadWebImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No pudimos procesar la imagen seleccionada.'));
    img.src = uri;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
        } else {
          reject(new Error('No pudimos generar la imagen JPEG recortada.'));
        }
      },
      'image/jpeg',
      quality,
    );
  });
}

export async function exportCroppedImage(
  params: ExportCroppedImageParams,
): Promise<CroppedImageResult> {
  const preset = CROP_PRESETS[params.kind];
  const cropRect = computeSourceCropRect(
    params.naturalSize,
    params.frameSize,
    params.zoom,
    params.offset,
  );
  const targetSize = computeTargetExportSize(cropRect, preset);

  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
    const img = await loadWebImage(params.sourceUri);
    const canvas = document.createElement('canvas');
    canvas.width = targetSize.width;
    canvas.height = targetSize.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Tu navegador no permite recortar imágenes en canvas.');
    }

    // Fill background first so transparent PNG regions export cleanly as dark JPEG instead of artifacts.
    ctx.fillStyle = '#11100F';
    ctx.fillRect(0, 0, targetSize.width, targetSize.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      cropRect.originX,
      cropRect.originY,
      cropRect.width,
      cropRect.height,
      0,
      0,
      targetSize.width,
      targetSize.height,
    );

    const blob = await canvasToJpegBlob(canvas, preset.quality);
    const formData = new FormData();
    formData.append(preset.fieldName, blob, preset.filename);

    return {
      formData,
      width: targetSize.width,
      height: targetSize.height,
      sizeBytes: blob.size,
    };
  }

  // Native (Android / iOS) via expo-image-manipulator SDK 58 contextual API
  const context = ImageManipulator.manipulate(params.sourceUri);
  context.crop({
    originX: cropRect.originX,
    originY: cropRect.originY,
    width: cropRect.width,
    height: cropRect.height,
  });
  context.resize({
    width: targetSize.width,
    height: targetSize.height,
  });
  const imageRef = await context.renderAsync();
  const saved = await imageRef.saveAsync({
    format: SaveFormat.JPEG,
    compress: preset.quality,
  });

  const formData = new FormData();
  formData.append(preset.fieldName, {
    uri: saved.uri,
    name: preset.filename,
    type: 'image/jpeg',
  } as unknown as Blob);

  return {
    formData,
    width: saved.width || targetSize.width,
    height: saved.height || targetSize.height,
    previewUri: saved.uri,
  };
}
