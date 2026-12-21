import type {
  CreateReviewRequest,
  CreateReviewResponseDto,
  ListMusicianReviewsQuery,
  MusicianReviewsResponseDto,
  MyReviewsResponseDto,
  PendingReviewItemDto,
} from '@hueso/shared';

export interface ReviewsRepository {
  createReview(params: {
    reviewerId: string;
    input: CreateReviewRequest;
  }): Promise<CreateReviewResponseDto>;
  listMusicianReviews(
    userId: string,
    query: ListMusicianReviewsQuery,
  ): Promise<MusicianReviewsResponseDto | null>;
  listPendingReviews(userId: string): Promise<PendingReviewItemDto[]>;
  getMyReviews(userId: string): Promise<MyReviewsResponseDto>;
}
