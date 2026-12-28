import type {
  ApplicationDecisionRequest,
  CreateApplicationRequest,
  CreateBlockedDateRequest,
  CreateDirectRequest,
  CreateGigRequest,
  CreateReviewRequest,
  ListApplicationsQuery,
  ListDirectRequestsQuery,
  ListGigsQuery,
  ListMusicianReviewsQuery,
  ListMusiciansQuery,
  ListMyGigsQuery,
  LocationsQuery,
  RespondDirectRequest,
  RevokeApplicationRequest,
  UpdateGigRequest,
  UpdateGigStatusRequest,
  UpdateMyProfileRequest,
  UpdateWeeklyAvailabilityRequest,
} from '@hueso/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  applicationsApi,
  catalogsApi,
  directRequestsApi,
  gigsApi,
  musiciansApi,
  profilesApi,
  reviewsApi,
} from './api-client';
import { useAuth } from './auth-context';

export const queryKeys = {
  catalogs: ['catalogs', 'bootstrap'] as const,
  locations: (query: Partial<LocationsQuery>) => ['catalogs', 'locations', query] as const,
  gigsFeed: (filters: Partial<ListGigsQuery>) => ['gigs', 'feed', filters] as const,
  myGigs: (filters: Partial<ListMyGigsQuery>) => ['gigs', 'mine', filters] as const,
  gigDetail: (gigId: string) => ['gigs', 'detail', gigId] as const,
  gigApplications: (gigId: string) => ['applications', 'gig', gigId] as const,
  myApplications: (filters: Partial<ListApplicationsQuery>) =>
    ['applications', 'mine', filters] as const,
  myProfile: ['profiles', 'me'] as const,
  blockedDates: ['profiles', 'me', 'blocked'] as const,
  musiciansDirectory: (filters: Partial<ListMusiciansQuery>) =>
    ['musicians', 'directory', filters] as const,
  musicianProfile: (userId: string) => ['musicians', 'detail', userId] as const,
  musicianCalendar: (userId: string, month?: string) =>
    ['musicians', 'calendar', userId, month ?? 'current'] as const,
  musicianReviews: (userId: string, query: Partial<ListMusicianReviewsQuery> = {}) =>
    ['musicians', 'reviews', userId, query] as const,
  pendingReviews: ['reviews', 'pending'] as const,
  myReviews: ['reviews', 'mine'] as const,
  receivedDirectRequests: (filters: Partial<ListDirectRequestsQuery>) =>
    ['directRequests', 'received', filters] as const,
  sentDirectRequests: (filters: Partial<ListDirectRequestsQuery>) =>
    ['directRequests', 'sent', filters] as const,
};

export function useCatalogBootstrapQuery() {
  return useQuery({
    queryKey: queryKeys.catalogs,
    queryFn: catalogsApi.bootstrap,
    staleTime: 30 * 60 * 1000,
  });
}

export function useLocationsQuery(query: Partial<LocationsQuery>, enabled = true) {
  return useQuery({
    queryKey: queryKeys.locations(query),
    queryFn: () => catalogsApi.locations(query),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useGigsFeedQuery(filters: Partial<ListGigsQuery>) {
  return useQuery({
    queryKey: queryKeys.gigsFeed(filters),
    queryFn: () => gigsApi.list(filters),
  });
}

export function useMyGigsQuery(filters: Partial<ListMyGigsQuery> = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.myGigs(filters),
    queryFn: () => gigsApi.mine(filters),
    enabled: Boolean(user),
  });
}

export function useGigDetailQuery(gigId: string) {
  return useQuery({
    queryKey: queryKeys.gigDetail(gigId),
    queryFn: () => gigsApi.detail(gigId),
    enabled: Boolean(gigId),
  });
}

export function useGigApplicationsQuery(gigId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.gigApplications(gigId),
    queryFn: () => applicationsApi.listForGig(gigId),
    enabled: Boolean(gigId) && enabled,
  });
}

export function useMyApplicationsQuery(filters: Partial<ListApplicationsQuery> = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.myApplications(filters),
    queryFn: () => applicationsApi.mine(filters),
    enabled: Boolean(user),
  });
}

export function useMyProfileQuery() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.myProfile,
    queryFn: profilesApi.getMe,
    enabled: Boolean(user),
  });
}

export function useBlockedDatesQuery() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.blockedDates,
    queryFn: () => profilesApi.listBlockedDates(),
    enabled: Boolean(user),
  });
}

export function useMusiciansDirectoryQuery(filters: Partial<ListMusiciansQuery>, enabled = true) {
  return useQuery({
    queryKey: queryKeys.musiciansDirectory(filters),
    queryFn: () => musiciansApi.list(filters),
    enabled,
  });
}

export function usePublicMusicianProfileQuery(userId: string) {
  return useQuery({
    queryKey: queryKeys.musicianProfile(userId),
    queryFn: () => musiciansApi.getByUserId(userId),
    enabled: Boolean(userId),
  });
}

export function useMusicianCalendarQuery(userId: string | undefined, month: string) {
  return useQuery({
    queryKey: queryKeys.musicianCalendar(userId ?? '', month),
    queryFn: () => musiciansApi.getCalendar(userId ?? '', month),
    enabled: Boolean(userId) && Boolean(month),
  });
}

export function useMusicianReviewsQuery(
  userId: string,
  query: Partial<ListMusicianReviewsQuery> = { limit: 20, offset: 0 },
) {
  return useQuery({
    queryKey: queryKeys.musicianReviews(userId, query),
    queryFn: () => musiciansApi.getReviews(userId, query),
    enabled: Boolean(userId),
  });
}

export function usePendingReviewsQuery() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.pendingReviews,
    queryFn: reviewsApi.pending,
    enabled: Boolean(user),
  });
}

export function useMyReviewsQuery() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.myReviews,
    queryFn: reviewsApi.mine,
    enabled: Boolean(user),
  });
}

export function useReceivedDirectRequestsQuery(filters: Partial<ListDirectRequestsQuery> = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.receivedDirectRequests(filters),
    queryFn: () => directRequestsApi.listReceived(filters),
    enabled: Boolean(user),
  });
}

export function useSentDirectRequestsQuery(filters: Partial<ListDirectRequestsQuery> = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.sentDirectRequests(filters),
    queryFn: () => directRequestsApi.listSent(filters),
    enabled: Boolean(user),
  });
}

export function useCreateGigMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateGigRequest) => gigsApi.create(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
    },
  });
}

export function useUpdateGigMutation(gigId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateGigRequest) => gigsApi.update(gigId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.gigDetail(gigId) });
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
      void queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });
}

export function useUpdateGigStatusMutation(gigId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateGigStatusRequest) => gigsApi.updateStatus(gigId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.gigDetail(gigId) });
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
      void queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });
}

export function useApplyToGigMutation(gigId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateApplicationRequest) => applicationsApi.apply(gigId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.gigDetail(gigId) });
      void queryClient.invalidateQueries({ queryKey: ['gigs', 'feed'] });
      void queryClient.invalidateQueries({ queryKey: ['applications', 'mine'] });
    },
  });
}

export function useWithdrawApplicationMutation(gigId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (applicationId: string) => applicationsApi.withdraw(applicationId),
    onSuccess: () => {
      if (gigId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.gigDetail(gigId) });
      }
      void queryClient.invalidateQueries({ queryKey: ['applications'] });
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
    },
  });
}

export function useDecideApplicationMutation(gigId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      applicationId,
      decision,
    }: {
      applicationId: string;
      decision: ApplicationDecisionRequest['decision'];
    }) => applicationsApi.decide(applicationId, { decision }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.gigDetail(gigId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.gigApplications(gigId) });
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
      void queryClient.invalidateQueries({ queryKey: ['applications'] });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
    },
  });
}

export function useRevokeApplicationMutation(gigId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      applicationId,
      body,
    }: {
      applicationId: string;
      body?: RevokeApplicationRequest;
    }) => applicationsApi.revoke(applicationId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.gigDetail(gigId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.gigApplications(gigId) });
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
      void queryClient.invalidateQueries({ queryKey: ['applications'] });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
    },
  });
}

export function useCreateDirectRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateDirectRequest) => directRequestsApi.create(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['directRequests'] });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
    },
  });
}

export function useAcceptDirectRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, body }: { requestId: string; body?: RespondDirectRequest }) =>
      directRequestsApi.accept(requestId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['directRequests'] });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.blockedDates });
    },
  });
}

export function useRejectDirectRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, body }: { requestId: string; body?: RespondDirectRequest }) =>
      directRequestsApi.reject(requestId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['directRequests'] });
    },
  });
}

export function useCancelDirectRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => directRequestsApi.cancel(requestId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['directRequests'] });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
    },
  });
}

export function useCreateReviewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReviewRequest) => reviewsApi.create(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['musicians'] });
      void queryClient.invalidateQueries({ queryKey: ['reviews'] });
      void queryClient.invalidateQueries({ queryKey: ['applications'] });
      void queryClient.invalidateQueries({ queryKey: ['directRequests'] });
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProfile });
    },
  });
}

export function useUpdateMyProfileMutation() {
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  return useMutation({
    mutationFn: (body: UpdateMyProfileRequest) => profilesApi.updateMe(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProfile });
      void queryClient.invalidateQueries({ queryKey: ['musicians'] });
      void refreshUser();
    },
  });
}

export function useUploadAvatarMutation() {
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  return useMutation({
    mutationFn: (formData: FormData) => profilesApi.uploadAvatar(formData),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProfile });
      void queryClient.invalidateQueries({ queryKey: ['musicians'] });
      void queryClient.invalidateQueries({ queryKey: ['gigs'] });
      void refreshUser();
    },
  });
}

export function useUploadBannerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (formData: FormData) => profilesApi.uploadBanner(formData),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProfile });
      void queryClient.invalidateQueries({ queryKey: ['musicians'] });
    },
  });
}

export function useDeleteBannerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => profilesApi.deleteBanner(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProfile });
      void queryClient.invalidateQueries({ queryKey: ['musicians'] });
    },
  });
}

export function useUpdateWeeklyAvailabilityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateWeeklyAvailabilityRequest) =>
      profilesApi.updateWeeklyAvailability(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myProfile });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
    },
  });
}

export function useCreateBlockedDateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateBlockedDateRequest) => profilesApi.createBlockedDate(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.blockedDates });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
    },
  });
}

export function useDeleteBlockedDateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (slotId: string) => profilesApi.deleteBlockedDate(slotId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.blockedDates });
      void queryClient.invalidateQueries({ queryKey: ['musicians', 'calendar'] });
    },
  });
}
