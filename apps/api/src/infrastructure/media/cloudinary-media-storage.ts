import { createHash } from 'node:crypto';
import { ERROR_CODES } from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type {
  MediaStoragePort,
  UploadAvatarParams,
} from '../../domain/ports/media-storage.port.js';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

interface CloudinaryUploadResponse {
  secure_url?: string;
  error?: { message?: string };
}

export class CloudinaryMediaStorage implements MediaStoragePort {
  constructor(private readonly config: CloudinaryConfig) {}

  public async uploadAvatar(params: UploadAvatarParams): Promise<{ url: string }> {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'hueso/avatars';
    const publicId = `avatar_${params.userId}_${timestamp}`;
    const transformation = 'c_fill,g_face,w_512,h_512,q_auto,f_auto';

    const paramsToSign: Record<string, string> = {
      folder,
      overwrite: 'true',
      public_id: publicId,
      timestamp: String(timestamp),
      transformation,
    };

    const sortedQuery = Object.keys(paramsToSign)
      .sort()
      .map((key) => `${key}=${paramsToSign[key]}`)
      .join('&');

    const signature = createHash('sha1')
      .update(`${sortedQuery}${this.config.apiSecret}`)
      .digest('hex');

    const formData = new FormData();
    const fileBlob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
    formData.append('file', fileBlob);
    formData.append('api_key', this.config.apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);
    formData.append('folder', folder);
    formData.append('public_id', publicId);
    formData.append('overwrite', 'true');
    formData.append('transformation', transformation);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.config.cloudName)}/image/upload`;
    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      let detail = '';
      try {
        const body = (await response.json()) as CloudinaryUploadResponse;
        detail = body.error?.message ?? '';
      } catch {
        // Ignore parse failure
      }
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 502,
        message: detail
          ? `No pudimos subir tu foto a Cloudinary: ${detail}`
          : 'No pudimos subir tu foto de perfil. Intenta nuevamente.',
      });
    }

    const payload = (await response.json()) as CloudinaryUploadResponse;
    if (!payload.secure_url) {
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 502,
        message: 'El servicio de imágenes no devolvió una URL válida.',
      });
    }

    return { url: payload.secure_url };
  }
}
