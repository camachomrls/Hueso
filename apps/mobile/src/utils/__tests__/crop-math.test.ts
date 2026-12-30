import { describe, expect, it } from 'vitest';
import {
  CROP_PRESETS,
  MAX_ZOOM,
  MIN_ZOOM,
  clampCropOffset,
  clampZoom,
  computeBaseCoverScale,
  computeSourceCropRect,
  computeTargetExportSize,
} from '../crop-math';

describe('crop-math', () => {
  it('clamps zoom inside [MIN_ZOOM, MAX_ZOOM]', () => {
    expect(clampZoom(0.2)).toBe(MIN_ZOOM);
    expect(clampZoom(1.75)).toBe(1.75);
    expect(clampZoom(9)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(MIN_ZOOM);
  });

  it('computes cover scale so the image always fills the frame', () => {
    // Landscape photo into square frame -> height governs cover scale
    expect(computeBaseCoverScale({ width: 2000, height: 1000 }, { width: 250, height: 250 })).toBe(
      0.25,
    );
    // Portrait photo into panoramic banner -> width governs cover scale
    expect(computeBaseCoverScale({ width: 1000, height: 2000 }, { width: 240, height: 100 })).toBe(
      0.24,
    );
  });

  it('clamps pan offset so no empty edge can appear inside the crop frame', () => {
    // 2000x1000 in 250x250 at zoom 1 -> rendered is 500x250 -> maxX=125, maxY=0
    expect(
      clampCropOffset(
        { x: 999, y: 120 },
        { width: 2000, height: 1000 },
        { width: 250, height: 250 },
        1,
      ),
    ).toEqual({ x: 125, y: 0 });

    expect(
      clampCropOffset(
        { x: -999, y: -50 },
        { width: 2000, height: 1000 },
        { width: 250, height: 250 },
        1,
      ),
    ).toEqual({ x: -125, y: 0 });

    // At zoom 2 -> rendered is 1000x500 -> maxX=375, maxY=125
    expect(
      clampCropOffset(
        { x: 500, y: -200 },
        { width: 2000, height: 1000 },
        { width: 250, height: 250 },
        2,
      ),
    ).toEqual({ x: 375, y: -125 });
  });

  it('maps visible crop frame strictly within source image pixel bounds', () => {
    const rect = computeSourceCropRect(
      { width: 2000, height: 1000 },
      { width: 250, height: 250 },
      1,
      { x: 0, y: 0 },
    );
    expect(rect).toEqual({ originX: 500, originY: 0, width: 1000, height: 1000 });

    // Extreme offset stays inside source bounds
    const edgeRect = computeSourceCropRect(
      { width: 2000, height: 1000 },
      { width: 250, height: 250 },
      2,
      { x: -10000, y: -10000 },
    );
    expect(edgeRect.originX).toBeGreaterThanOrEqual(0);
    expect(edgeRect.originY).toBeGreaterThanOrEqual(0);
    expect(edgeRect.originX + edgeRect.width).toBeLessThanOrEqual(2000);
    expect(edgeRect.originY + edgeRect.height).toBeLessThanOrEqual(1000);
  });

  it('caps exported dimensions at 512x512 (avatar) and 1440x600 (banner) without upscaling', () => {
    expect(
      computeTargetExportSize(
        { originX: 0, originY: 0, width: 1200, height: 1200 },
        CROP_PRESETS.avatar,
      ),
    ).toEqual({ width: 512, height: 512 });

    expect(
      computeTargetExportSize(
        { originX: 0, originY: 0, width: 300, height: 300 },
        CROP_PRESETS.avatar,
      ),
    ).toEqual({ width: 300, height: 300 });

    expect(
      computeTargetExportSize(
        { originX: 0, originY: 0, width: 2400, height: 1000 },
        CROP_PRESETS.banner,
      ),
    ).toEqual({ width: 1440, height: 600 });

    expect(
      computeTargetExportSize(
        { originX: 0, originY: 0, width: 720, height: 300 },
        CROP_PRESETS.banner,
      ),
    ).toEqual({ width: 720, height: 300 });
  });
});
