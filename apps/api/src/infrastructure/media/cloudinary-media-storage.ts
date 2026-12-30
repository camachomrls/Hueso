import { createHash } from 'node:crypto';
import { ERROR_CODES } from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type {
  MediaStoragePort,
  UploadAvatarParams,
  UploadBannerParams,
  UploadMediaParams,
} from '../../domain/ports/media-storage.port.js';

export interface MediaStorageLogger {
  warn: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
}

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  logger?: MediaStorageLogger;
}

interface CloudinaryUploadResponse {
  secure_url?: string;
  error?: { message?: string };
}

interface CloudinaryDestroyResponse {
  result?: string;
  error?: { message?: string };
}

type MediaKind = 'avatar' | 'banner';

const MEDIA_UPLOAD_CONFIG: Record<
  MediaKind,
  { folder: string; prefix: string; transformation: string; label: string }
> = {
  avatar: {
    folder: 'hueso/avatars',
    prefix: 'avatar',
    transformation: 'c_fill,g_face,w_512,h_512,q_auto,f_auto',
    label: 'tu foto de perfil',
  },
  banner: {
    folder: 'hueso/banners',
    prefix: 'banner',
    transformation: 'c_fill,g_auto,w_1200,h_480,q_auto,f_auto',
    label: 'tu foto de portada',
  },
};

export class CloudinaryMediaStorage implements MediaStoragePort {
  constructor(private readonly config: CloudinaryConfig) {}

  public uploadAvatar(params: UploadAvatarParams): Promise<{ url: string }> {
    return this.uploadImage('avatar', params);
  }

  public uploadBanner(params: UploadBannerParams): Promise<{ url: string }> {
    return this.uploadImage('banner', params);
  }

  public async deleteBanner(userId: string): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000);
    const cfg = MEDIA_UPLOAD_CONFIG.banner;
    const publicId = `${cfg.folder}/${cfg.prefix}_${userId}`;

    const paramsToSign: Record<string, string> = {
      invalidate: 'true',
      public_id: publicId,
      timestamp: String(timestamp),
    };
    const signature = this.signParams(paramsToSign);

    const formData = new FormData();
    formData.append('public_id', publicId);
    formData.append('invalidate', 'true');
    formData.append('timestamp', String(timestamp));
    formData.append('api_key', this.config.apiKey);
    formData.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.config.cloudName)}/image/destroy`;
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        let detail = '';
        try {
          const body = (await response.json()) as CloudinaryDestroyResponse;
          detail = body.error?.message ?? '';
        } catch {
          // Ignore parse failure
        }
        this.config.logger?.warn(
          { status: response.status, publicId, detail },
          'Failed to destroy banner asset in Cloudinary (best-effort)',
        );
      }
    } catch (err) {
      this.config.logger?.warn(
        { err, publicId },
        'Network error destroying banner asset in Cloudinary (best-effort)',
      );
    }
  }

  private signParams(paramsToSign: Record<string, string>): string {
    const sortedQuery = Object.keys(paramsToSign)
      .sort()
      .map((key) => `${key}=${paramsToSign[key]}`)
      .join('&');

    return createHash('sha1').update(`${sortedQuery}${this.config.apiSecret}`).digest('hex');
  }

  private async uploadImage(kind: MediaKind, params: UploadMediaParams): Promise<{ url: string }> {
    const uploadCfg = MEDIA_UPLOAD_CONFIG[kind];
    const timestamp = Math.floor(Date.now() / 1000);
    const { folder, transformation } = uploadCfg;
    const publicId = `${uploadCfg.prefix}_${params.userId}`;

    const paramsToSign: Record<string, string> = {
      folder,
      invalidate: 'true',
      overwrite: 'true',
      public_id: publicId,
      timestamp: String(timestamp),
      transformation,
    };

    const signature = this.signParams(paramsToSign);

    const formData = new FormData();
    const fileBlob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
    formData.append('file', fileBlob);
    formData.append('api_key', this.config.apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);
    formData.append('folder', folder);
    formData.append('public_id', publicId);
    formData.append('overwrite', 'true');
    formData.append('invalidate', 'true');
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
      this.config.logger?.error(
        { status: response.status, kind, publicId, detail },
        'Cloudinary image upload failed',
      );
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 502,
        message: `No pudimos subir ${uploadCfg.label}. Intenta nuevamente.`,
      });
    }

    const payload = (await response.json()) as CloudinaryUploadResponse;
    if (!payload.secure_url) {
      this.config.logger?.error(
        { kind, publicId },
        'Cloudinary upload response missing secure_url',
      );
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 502,
        message: 'El servicio de imágenes no devolvió una URL válida.',
      });
    }

    return { url: payload.secure_url };
  }
}
