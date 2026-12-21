import {
  ERROR_CODES,
  type CreateReviewRequest,
  type CreateReviewResponseDto,
  type ListMusicianReviewsQuery,
  type MusicianReviewsResponseDto,
  type MyReviewsResponseDto,
  type PendingReviewItemDto,
} from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type { ReviewsRepository } from '../../domain/ports/reviews.repository.port.js';

export class ReviewsService {
  constructor(private readonly reviewsRepo: ReviewsRepository) {}

  public createReview(params: {
    reviewerId: string;
    input: CreateReviewRequest;
  }): Promise<CreateReviewResponseDto> {
    return this.reviewsRepo.createReview(params);
  }

  public async listMusicianReviews(
    userId: string,
    query: ListMusicianReviewsQuery,
  ): Promise<MusicianReviewsResponseDto> {
    const result = await this.reviewsRepo.listMusicianReviews(userId, query);
    if (!result) {
      throw new AppError({
        code: ERROR_CODES.MUSICIAN_NOT_FOUND,
        statusCode: 404,
        message: 'El perfil del músico no existe.',
      });
    }
    return result;
  }

  public listPendingReviews(userId: string): Promise<PendingReviewItemDto[]> {
    return this.reviewsRepo.listPendingReviews(userId);
  }

  public getMyReviews(userId: string): Promise<MyReviewsResponseDto> {
    return this.reviewsRepo.getMyReviews(userId);
  }
}
