import { describe, expect, it } from 'vitest';
import { getOptimizedCloudinaryUrl } from '../cloudinary';

describe('getOptimizedCloudinaryUrl', () => {
  const sampleVersioned =
    'https://res.cloudinary.com/hueso-mx/image/upload/v1735520000/hueso/avatars/avatar_user-1.jpg';
  const sampleUnversioned =
    'https://res.cloudinary.com/hueso-mx/image/upload/hueso/banners/banner_user-1.jpg';

  it('inserts optimized preset transforms and preserves /v<timestamp>/', () => {
    expect(getOptimizedCloudinaryUrl(sampleVersioned, 'avatarSm')).toBe(
      'https://res.cloudinary.com/hueso-mx/image/upload/f_auto,q_auto:good,c_fill,g_auto,w_160,h_160,dpr_auto/v1735520000/hueso/avatars/avatar_user-1.jpg',
    );
    expect(getOptimizedCloudinaryUrl(sampleVersioned, 'avatarLg')).toBe(
      'https://res.cloudinary.com/hueso-mx/image/upload/f_auto,q_auto:good,c_fill,g_auto,w_320,h_320,dpr_auto/v1735520000/hueso/avatars/avatar_user-1.jpg',
    );
    expect(getOptimizedCloudinaryUrl(sampleUnversioned, 'banner')).toBe(
      'https://res.cloudinary.com/hueso-mx/image/upload/f_auto,q_auto:good,c_limit,w_1280,dpr_auto/hueso/banners/banner_user-1.jpg',
    );
  });

  it('is a no-op when URL already contains Cloudinary transformation flags', () => {
    const transformed =
      'https://res.cloudinary.com/hueso-mx/image/upload/c_fill,w_200,h_200/v1735520000/hueso/avatars/avatar_user-1.jpg';
    expect(getOptimizedCloudinaryUrl(transformed, 'avatarSm')).toBe(transformed);
  });

  it('leaves local, blob, data, external, and nullish URLs untouched', () => {
    expect(getOptimizedCloudinaryUrl(null, 'avatarSm')).toBeNull();
    expect(getOptimizedCloudinaryUrl(undefined, 'banner')).toBeNull();
    expect(getOptimizedCloudinaryUrl('   ', 'avatarLg')).toBeNull();

    const blobUrl = 'blob:https://hueso-mx.netlify.app/1234-5678';
    const dataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const localUrl = 'http://localhost:3000/uploads/avatars/sample.jpg';
    const externalUrl = 'https://images.example.com/photo.jpg';

    expect(getOptimizedCloudinaryUrl(blobUrl, 'avatarLg')).toBe(blobUrl);
    expect(getOptimizedCloudinaryUrl(dataUrl, 'banner')).toBe(dataUrl);
    expect(getOptimizedCloudinaryUrl(localUrl, 'avatarSm')).toBe(localUrl);
    expect(getOptimizedCloudinaryUrl(externalUrl, 'banner')).toBe(externalUrl);
  });
});
