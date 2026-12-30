import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AllowedMediaMimeType,
  MediaStoragePort,
  UploadAvatarParams,
  UploadBannerParams,
  UploadMediaParams,
} from '../../domain/ports/media-storage.port.js';

const MIME_TO_EXTENSION: Record<AllowedMediaMimeType, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export interface LocalDevMediaStorageOptions {
  uploadsRootDir: string;
  defaultBaseUrl: string;
  memoryOnly?: boolean;
}

export class LocalDevMediaStorage implements MediaStoragePort {
  private readonly uploadsRootDir: string;
  private readonly defaultBaseUrl: string;
  private readonly memoryOnly: boolean;

  constructor(options: LocalDevMediaStorageOptions) {
    this.uploadsRootDir = options.uploadsRootDir;
    this.defaultBaseUrl = options.defaultBaseUrl.replace(/\/+$/, '');
    this.memoryOnly = options.memoryOnly ?? false;
  }

  public uploadAvatar(params: UploadAvatarParams): Promise<{ url: string }> {
    return this.saveImage('avatars', params);
  }

  public uploadBanner(params: UploadBannerParams): Promise<{ url: string }> {
    return this.saveImage('banners', params);
  }

  public async deleteBanner(_userId: string): Promise<void> {
    // Local dev uploads use randomized filenames; nothing to destroy remotely.
  }

  private async saveImage(
    subfolder: 'avatars' | 'banners',
    params: UploadMediaParams,
  ): Promise<{ url: string }> {
    const ext = MIME_TO_EXTENSION[params.mimeType];
    const safeUserId = params.userId.replace(/[^a-zA-Z0-9-]/g, '');
    const suffix = randomBytes(4).toString('hex');
    const filename = `${safeUserId}-${Date.now()}-${suffix}${ext}`;

    if (!this.memoryOnly) {
      const targetDir = path.join(this.uploadsRootDir, subfolder);
      await fs.mkdir(targetDir, { recursive: true });
      await fs.writeFile(path.join(targetDir, filename), params.buffer);
    }

    const baseUrl = (params.publicBaseUrl ?? this.defaultBaseUrl).replace(/\/+$/, '');
    return {
      url: `${baseUrl}/uploads/${subfolder}/${filename}`,
    };
  }
}
