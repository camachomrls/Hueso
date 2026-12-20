export const ALLOWED_AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedAvatarMimeType = (typeof ALLOWED_AVATAR_MIME_TYPES)[number];

export const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

export interface UploadAvatarParams {
  userId: string;
  buffer: Buffer;
  mimeType: AllowedAvatarMimeType;
  publicBaseUrl?: string;
}

export interface MediaStoragePort {
  uploadAvatar(params: UploadAvatarParams): Promise<{ url: string }>;
}
