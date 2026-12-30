const DISALLOWED_REDIRECT_PATHS = new Set([
  '/login',
  '/(auth)/login',
  '/register',
  '/(auth)/register',
  '/forgot-password',
  '/(auth)/forgot-password',
]);

export function sanitizeInternalRedirect(raw: string | string[] | undefined): string | null {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (typeof candidate !== 'string') {
    return null;
  }

  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return null;
  }
  if (trimmed.includes('\\') || trimmed.includes('://')) {
    return null;
  }
  // Reject ASCII control characters
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return null;
    }
  }

  const pathname = trimmed.split('?')[0]?.split('#')[0] ?? '';
  if (DISALLOWED_REDIRECT_PATHS.has(pathname)) {
    return null;
  }

  return trimmed;
}

export function buildAuthUrlWithRedirect(
  target: '/(auth)/login' | '/(auth)/register',
  redirectPath?: string | null,
): string {
  const safe = sanitizeInternalRedirect(redirectPath ?? undefined);
  if (!safe) {
    return target;
  }
  return `${target}?redirect=${encodeURIComponent(safe)}`;
}
