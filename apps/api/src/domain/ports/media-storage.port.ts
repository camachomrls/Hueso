export const ALLOWED_MEDIA_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];

export const ALLOWED_AVATAR_MIME_TYPES = ALLOWED_MEDIA_MIME_TYPES;
export type AllowedAvatarMimeType = AllowedMediaMimeType;

export const MAX_AVATAR_BYTES = 3 * 1024 * 1024;
export const MAX_BANNER_BYTES = 5 * 1024 * 1024;

export interface UploadMediaParams {
  userId: string;
  buffer: Buffer;
  mimeType: AllowedMediaMimeType;
  publicBaseUrl?: string;
}

export type UploadAvatarParams = UploadMediaParams;
export type UploadBannerParams = UploadMediaParams;

export interface MediaStoragePort {
  uploadAvatar(params: UploadAvatarParams): Promise<{ url: string }>;
  uploadBanner(params: UploadBannerParams): Promise<{ url: string }>;
  deleteBanner(userId: string): Promise<void>;
}
