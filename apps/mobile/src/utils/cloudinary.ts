export type CloudinaryImagePreset = 'avatarSm' | 'avatarLg' | 'banner';

const PRESET_TRANSFORMS: Record<CloudinaryImagePreset, string> = {
  avatarSm: 'f_auto,q_auto:good,c_fill,g_auto,w_160,h_160,dpr_auto',
  avatarLg: 'f_auto,q_auto:good,c_fill,g_auto,w_320,h_320,dpr_auto',
  banner: 'f_auto,q_auto:good,c_limit,w_1280,dpr_auto',
};

const UPLOAD_MARKER = '/image/upload/';
const VERSION_SEGMENT_RE = /^v\d+$/;
const TRANSFORM_SEGMENT_RE = /(?:^|,)(?:f_|q_|c_|w_|h_|g_|dpr_)/;

/**
 * Inserts automatic Cloudinary delivery transformations right after `/image/upload/`
 * while preserving `/v<timestamp>/` cache-busting segments. Leaves non-Cloudinary,
 * local (`blob:`, `data:`, `localhost`), nullish, or already-transformed URLs intact.
 */
export function getOptimizedCloudinaryUrl(
  url: string | null | undefined,
  preset: CloudinaryImagePreset,
): string | null {
  if (!url) {
    return null;
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'res.cloudinary.com') {
    return trimmed;
  }

  const markerIdx = parsed.pathname.indexOf(UPLOAD_MARKER);
  if (markerIdx === -1) {
    return trimmed;
  }

  const before = parsed.pathname.slice(0, markerIdx + UPLOAD_MARKER.length);
  const after = parsed.pathname.slice(markerIdx + UPLOAD_MARKER.length);
  if (!after) {
    return trimmed;
  }

  const firstSegment = after.split('/')[0] ?? '';
  if (!VERSION_SEGMENT_RE.test(firstSegment) && TRANSFORM_SEGMENT_RE.test(firstSegment)) {
    return trimmed;
  }

  const transform = PRESET_TRANSFORMS[preset];
  return `${parsed.origin}${before}${transform}/${after}${parsed.search}${parsed.hash}`;
}
