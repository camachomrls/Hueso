import {
  ERROR_CODES,
  type ApiErrorDetail,
  type ApiErrorResponse,
  type ApplicationDecisionRequest,
  type ApplicationStatus,
  type AuthSessionResponse,
  type AuthTokensResponse,
  type AuthUserDto,
  type BlockedDateDto,
  type CatalogBootstrapResponse,
  type CreateApplicationRequest,
  type CreateBlockedDateRequest,
  type CreateDirectRequest,
  type CreateGigRequest,
  type CreateReviewRequest,
  type CreateReviewResponseDto,
  type DirectRequestDto,
  type ErrorCode,
  type ForgotPasswordRequest,
  type ForgotPasswordResponse,
  type GigDetailDto,
  type GigSummaryDto,
  type ListApplicationsQuery,
  type ListDirectRequestsQuery,
  type ListGigsQuery,
  type ListMusicianReviewsQuery,
  type ListMusiciansQuery,
  type ListMyGigsQuery,
  type LocationsQuery,
  type LocationsResponse,
  type LoginRequest,
  type MusicianCalendarResponseDto,
  type MusicianDirectoryCardDto,
  type MusicianReviewsResponseDto,
  type MyApplicationDto,
  type MyGigSummaryDto,
  type MyProfileDto,
  type MyReviewsResponseDto,
  type OrganizerApplicationDto,
  type PaginationMeta,
  type PatchMyProfileRequest,
  type PendingReviewsResponseDto,
  type PublicMusicianProfileDto,
  type PublicProfileDto,
  type RegisterRequest,
  type ResetPasswordRequest,
  type ResetPasswordResponse,
  type RespondDirectRequest,
  type RevokeApplicationRequest,
  type UpdateGigRequest,
  type UpdateGigStatusRequest,
  type UpdateMyProfileRequest,
  type UpdateWeeklyAvailabilityRequest,
  type UploadAvatarResponse,
  type UploadBannerResponse,
  type WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import { clearTokens, loadTokens, saveTokens } from './storage';

export function getApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL?.trim();
  const base = raw && raw.length > 0 ? raw : 'http://localhost:3000';
  return base.replace(/\/+$/, '');
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly details?: ApiErrorDetail[];

  constructor(params: {
    status: number;
    code: ErrorCode;
    message: string;
    details?: ApiErrorDetail[];
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
  }
}

const REQUEST_TIMEOUT_MS = 35_000;

let sessionExpiredHandler: (() => void) | null = null;
let refreshInFlight: Promise<string | null> | null = null;

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function setOnSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const tokens = await loadTokens();
    if (!tokens?.refreshToken) {
      await clearTokens();
      sessionExpiredHandler?.();
      return null;
    }

    try {
      const response = await fetchWithTimeout(`${getApiBaseUrl()}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 400) {
          await clearTokens();
          sessionExpiredHandler?.();
        }
        return null;
      }

      const nextTokens = (await response.json()) as AuthTokensResponse;
      await saveTokens(nextTokens);
      return nextTokens.accessToken;
    } catch {
      return null;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  skipRefresh?: boolean;
}

function buildQueryString(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str.length > 0 ? `?${str}` : '';
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const data = (await response.json()) as Partial<ApiErrorResponse>;
    if (data.error?.code && data.error?.message) {
      return new ApiClientError({
        status: response.status,
        code: data.error.code,
        message: data.error.message,
        details: data.error.details,
      });
    }
  } catch {
    // Non-JSON response fallback
  }

  return new ApiClientError({
    status: response.status,
    code:
      response.status === 401
        ? ERROR_CODES.UNAUTHORIZED
        : response.status === 404
          ? ERROR_CODES.NOT_FOUND
          : ERROR_CODES.INTERNAL_SERVER_ERROR,
    message: 'No pudimos completar la solicitud. Intenta de nuevo.',
  });
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const useAuth = options.auth ?? true;

  const execute = async (overrideToken?: string): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (useAuth) {
      const token = overrideToken ?? (await loadTokens())?.accessToken;
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    try {
      return await fetchWithTimeout(`${getApiBaseUrl()}${path}`, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch (err) {
      throw new ApiClientError({
        status: 0,
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        message: isAbortError(err)
          ? 'El servidor tardó demasiado en responder. Puede estar despertando; intenta de nuevo.'
          : 'Sin conexión con el servidor de Hueso. Verifica tu red o que la API esté encendida.',
      });
    }
  };

  let response = await execute();

  if (response.status === 401 && useAuth && !options.skipRefresh) {
    const newAccessToken = await refreshAccessTokenSingleFlight();
    if (newAccessToken) {
      response = await execute(newAccessToken);
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const execute = async (overrideToken?: string): Promise<Response> => {
    const headers: Record<string, string> = {};
    const token = overrideToken ?? (await loadTokens())?.accessToken;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      return await fetchWithTimeout(`${getApiBaseUrl()}${path}`, {
        method: 'POST',
        headers,
        body: formData,
      });
    } catch (err) {
      throw new ApiClientError({
        status: 0,
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        message: isAbortError(err)
          ? 'El servidor tardó demasiado en responder. Puede estar despertando; intenta de nuevo.'
          : 'Sin conexión con el servidor de Hueso. Verifica tu red o que la API esté encendida.',
      });
    }
  };

  let response = await execute();
  if (response.status === 401) {
    const newAccessToken = await refreshAccessTokenSingleFlight();
    if (newAccessToken) {
      response = await execute(newAccessToken);
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as T;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export const authApi = {
  register: (body: RegisterRequest) =>
    apiRequest<AuthSessionResponse>('/api/v1/auth/register', {
      method: 'POST',
      body,
      auth: false,
      skipRefresh: true,
    }),
  login: (body: LoginRequest) =>
    apiRequest<AuthSessionResponse>('/api/v1/auth/login', {
      method: 'POST',
      body,
      auth: false,
      skipRefresh: true,
    }),
  logout: (refreshToken: string) =>
    apiRequest<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: { refreshToken },
      skipRefresh: true,
    }),
  forgotPassword: (body: ForgotPasswordRequest) =>
    apiRequest<ForgotPasswordResponse>('/api/v1/auth/forgot-password', {
      method: 'POST',
      body,
      auth: false,
      skipRefresh: true,
    }),
  resetPassword: (body: ResetPasswordRequest) =>
    apiRequest<ResetPasswordResponse>('/api/v1/auth/reset-password', {
      method: 'POST',
      body,
      auth: false,
      skipRefresh: true,
    }),
  me: () => apiRequest<AuthUserDto>('/api/v1/auth/me'),
};

export const catalogsApi = {
  bootstrap: () =>
    apiRequest<CatalogBootstrapResponse>('/api/v1/catalogs/bootstrap', { auth: false }),
  locations: (query: Partial<LocationsQuery> = {}) =>
    apiRequest<LocationsResponse>(`/api/v1/catalogs/locations${buildQueryString(query)}`, {
      auth: false,
    }),
};

export const profilesApi = {
  getMe: () => apiRequest<MyProfileDto>('/api/v1/profiles/me'),
  updateMe: (body: UpdateMyProfileRequest) =>
    apiRequest<MyProfileDto>('/api/v1/profiles/me', { method: 'PUT', body }),
  patchMe: (body: PatchMyProfileRequest) =>
    apiRequest<MyProfileDto>('/api/v1/profiles/me', { method: 'PATCH', body }),
  uploadAvatar: (formData: FormData) =>
    apiUpload<UploadAvatarResponse>('/api/v1/profiles/me/avatar', formData),
  uploadBanner: (formData: FormData) =>
    apiUpload<UploadBannerResponse>('/api/v1/profiles/me/banner', formData),
  deleteBanner: () =>
    apiRequest<void>('/api/v1/profiles/me/banner', {
      method: 'DELETE',
    }),
  getPublic: (profileId: string) =>
    apiRequest<PublicProfileDto>(`/api/v1/profiles/${profileId}`, { auth: false }),
  updateWeeklyAvailability: (body: UpdateWeeklyAvailabilityRequest) =>
    apiRequest<{ slots: WeeklyAvailabilitySlotDto[] }>('/api/v1/profiles/me/availability/weekly', {
      method: 'PUT',
      body,
    }),
  listBlockedDates: (from?: string, to?: string) =>
    apiRequest<{ data: BlockedDateDto[] }>(
      `/api/v1/profiles/me/availability/blocked${buildQueryString({ from, to })}`,
    ),
  createBlockedDate: (body: CreateBlockedDateRequest) =>
    apiRequest<BlockedDateDto>('/api/v1/profiles/me/availability/blocked', {
      method: 'POST',
      body,
    }),
  deleteBlockedDate: (slotId: string) =>
    apiRequest<void>(`/api/v1/profiles/me/availability/blocked/${slotId}`, {
      method: 'DELETE',
    }),
};

export const musiciansApi = {
  list: (query: Partial<ListMusiciansQuery>) =>
    apiRequest<PaginatedResponse<MusicianDirectoryCardDto>>(
      `/api/v1/musicians${buildQueryString(query)}`,
      { auth: false },
    ),
  getByUserId: (userId: string) =>
    apiRequest<PublicMusicianProfileDto>(`/api/v1/musicians/${userId}`, { auth: false }),
  getCalendar: (userId: string, month?: string) =>
    apiRequest<MusicianCalendarResponseDto>(
      `/api/v1/musicians/${userId}/calendar${buildQueryString({ month })}`,
      { auth: false },
    ),
  getReviews: (userId: string, query: Partial<ListMusicianReviewsQuery> = {}) =>
    apiRequest<MusicianReviewsResponseDto>(
      `/api/v1/musicians/${userId}/reviews${buildQueryString(query)}`,
      { auth: false },
    ),
};

export const reviewsApi = {
  create: (body: CreateReviewRequest) =>
    apiRequest<CreateReviewResponseDto>('/api/v1/reviews', {
      method: 'POST',
      body,
    }),
  pending: () => apiRequest<PendingReviewsResponseDto>('/api/v1/reviews/pending'),
  mine: () => apiRequest<MyReviewsResponseDto>('/api/v1/reviews/mine'),
};

export const directRequestsApi = {
  create: (body: CreateDirectRequest) =>
    apiRequest<DirectRequestDto>('/api/v1/direct-requests', {
      method: 'POST',
      body,
    }),
  listReceived: (query: Partial<ListDirectRequestsQuery> = {}) =>
    apiRequest<PaginatedResponse<DirectRequestDto>>(
      `/api/v1/direct-requests/received${buildQueryString(query)}`,
    ),
  listSent: (query: Partial<ListDirectRequestsQuery> = {}) =>
    apiRequest<PaginatedResponse<DirectRequestDto>>(
      `/api/v1/direct-requests/sent${buildQueryString(query)}`,
    ),
  accept: (requestId: string, body: RespondDirectRequest = {}) =>
    apiRequest<DirectRequestDto>(`/api/v1/direct-requests/${requestId}/accept`, {
      method: 'POST',
      body,
    }),
  reject: (requestId: string, body: RespondDirectRequest = {}) =>
    apiRequest<DirectRequestDto>(`/api/v1/direct-requests/${requestId}/reject`, {
      method: 'POST',
      body,
    }),
  cancel: (requestId: string) =>
    apiRequest<DirectRequestDto>(`/api/v1/direct-requests/${requestId}/cancel`, {
      method: 'POST',
    }),
};

export const gigsApi = {
  list: (query: Partial<ListGigsQuery>) =>
    apiRequest<PaginatedResponse<GigSummaryDto>>(`/api/v1/gigs${buildQueryString(query)}`),
  mine: (query: Partial<ListMyGigsQuery>) =>
    apiRequest<PaginatedResponse<MyGigSummaryDto>>(`/api/v1/gigs/mine${buildQueryString(query)}`),
  detail: (gigId: string) => apiRequest<GigDetailDto>(`/api/v1/gigs/${gigId}`),
  create: (body: CreateGigRequest) =>
    apiRequest<GigDetailDto>('/api/v1/gigs', { method: 'POST', body }),
  update: (gigId: string, body: UpdateGigRequest) =>
    apiRequest<GigDetailDto>(`/api/v1/gigs/${gigId}`, { method: 'PATCH', body }),
  updateStatus: (gigId: string, body: UpdateGigStatusRequest) =>
    apiRequest<GigDetailDto>(`/api/v1/gigs/${gigId}/status`, { method: 'PATCH', body }),
};

export const applicationsApi = {
  apply: (gigId: string, body: CreateApplicationRequest) =>
    apiRequest<MyApplicationDto>(`/api/v1/gigs/${gigId}/applications`, {
      method: 'POST',
      body,
    }),
  listForGig: (gigId: string, status?: ApplicationStatus) =>
    apiRequest<{ data: OrganizerApplicationDto[] }>(
      `/api/v1/gigs/${gigId}/applications${buildQueryString({ status })}`,
    ),
  mine: (query: Partial<ListApplicationsQuery>) =>
    apiRequest<PaginatedResponse<MyApplicationDto>>(
      `/api/v1/applications/mine${buildQueryString(query)}`,
    ),
  decide: (applicationId: string, body: ApplicationDecisionRequest) =>
    apiRequest<OrganizerApplicationDto>(`/api/v1/applications/${applicationId}/decision`, {
      method: 'PATCH',
      body,
    }),
  withdraw: (applicationId: string) =>
    apiRequest<MyApplicationDto>(`/api/v1/applications/${applicationId}/withdraw`, {
      method: 'PATCH',
    }),
  revoke: (applicationId: string, body: RevokeApplicationRequest = { reopenGig: true }) =>
    apiRequest<OrganizerApplicationDto>(`/api/v1/applications/${applicationId}/revoke`, {
      method: 'PATCH',
      body,
    }),
};
