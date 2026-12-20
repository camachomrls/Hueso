import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AllowedAvatarMimeType,
  MediaStoragePort,
  UploadAvatarParams,
} from '../../domain/ports/media-storage.port.js';

const MIME_TO_EXTENSION: Record<AllowedAvatarMimeType, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export interface LocalDevMediaStorageOptions {
  uploadsDir: string;
  defaultBaseUrl: string;
  memoryOnly?: boolean;
}

export class LocalDevMediaStorage implements MediaStoragePort {
  private readonly uploadsDir: string;
  private readonly defaultBaseUrl: string;
  private readonly memoryOnly: boolean;

  constructor(options: LocalDevMediaStorageOptions) {
    this.uploadsDir = options.uploadsDir;
    this.defaultBaseUrl = options.defaultBaseUrl.replace(/\/+$/, '');
    this.memoryOnly = options.memoryOnly ?? false;
  }

  public async uploadAvatar(params: UploadAvatarParams): Promise<{ url: string }> {
    const ext = MIME_TO_EXTENSION[params.mimeType];
    const safeUserId = params.userId.replace(/[^a-zA-Z0-9-]/g, '');
    const suffix = randomBytes(4).toString('hex');
    const filename = `${safeUserId}-${Date.now()}-${suffix}${ext}`;

    if (!this.memoryOnly) {
      await fs.mkdir(this.uploadsDir, { recursive: true });
      await fs.writeFile(path.join(this.uploadsDir, filename), params.buffer);
    }

    const baseUrl = (params.publicBaseUrl ?? this.defaultBaseUrl).replace(/\/+$/, '');
    return {
      url: `${baseUrl}/uploads/avatars/${filename}`,
    };
  }
}
