import type { ApiErrorDetail, ErrorCode } from '@hueso/shared';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: ApiErrorDetail[];

  constructor(params: {
    code: ErrorCode;
    statusCode: number;
    message: string;
    details?: ApiErrorDetail[];
  }) {
    super(params.message);
    this.name = 'AppError';
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.details = params.details;
  }
}
