import { afterEach, describe, expect, it, vi } from 'vitest';
import { CloudinaryMediaStorage } from '../infrastructure/media/cloudinary-media-storage.js';
import { detectImageMimeFromMagicBytes } from '../presentation/routes/profiles.routes.js';

describe('Media security & Cloudinary storage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects JPEG, PNG, and WebP strictly from magic bytes', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
    const plainText = Buffer.from('not an image at all', 'utf8');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');

    expect(detectImageMimeFromMagicBytes(jpeg)).toBe('image/jpeg');
    expect(detectImageMimeFromMagicBytes(png)).toBe('image/png');
    expect(detectImageMimeFromMagicBytes(webp)).toBe('image/webp');
    expect(detectImageMimeFromMagicBytes(plainText)).toBeNull();
    expect(detectImageMimeFromMagicBytes(svg)).toBeNull();
  });

  it('uses deterministic public_id, overwrite, invalidate, and hides upstream error details on 502', async () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const storage = new CloudinaryMediaStorage({
      cloudName: 'demo-cloud',
      apiKey: 'demo-key',
      apiSecret: 'demo-secret',
      logger,
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          secure_url:
            'https://res.cloudinary.com/demo-cloud/image/upload/v123/hueso/avatars/avatar_u1.jpg',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const res = await storage.uploadAvatar({
      userId: 'user-123',
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      mimeType: 'image/jpeg',
    });

    expect(res.url).toContain('v123');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    expect(body.get('public_id')).toBe('avatar_user-123');
    expect(body.get('overwrite')).toBe('true');
    expect(body.get('invalidate')).toBe('true');

    // Upstream failure must NOT leak detail to caller
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'secret upstream quota detail' } }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await expect(
      storage.uploadBanner({
        userId: 'user-123',
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        mimeType: 'image/jpeg',
      }),
    ).rejects.toThrow('No pudimos subir tu foto de portada. Intenta nuevamente.');

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.error.mock.calls[0])).toContain('secret upstream quota detail');
  });

  it('calls Cloudinary destroy on deleteBanner best-effort without throwing on errors', async () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const storage = new CloudinaryMediaStorage({
      cloudName: 'demo-cloud',
      apiKey: 'demo-key',
      apiSecret: 'demo-secret',
      logger,
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ result: 'ok' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await storage.deleteBanner('user-123');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/image/destroy');
    const body = init?.body as FormData;
    expect(body.get('public_id')).toBe('hueso/banners/banner_user-123');
    expect(body.get('invalidate')).toBe('true');

    // Network failure should be swallowed and logged as warning
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    await expect(storage.deleteBanner('user-123')).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});
