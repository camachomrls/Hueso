import type { AuthUserDto } from '@hueso/shared';

export interface AuthUserWithPasswordRecord {
  authUser: AuthUserDto;
  passwordHash: string;
  isActive: boolean;
}

export interface RegisterUserParams {
  email: string;
  passwordHash: string;
  displayName: string;
  whatsappPhone: string | null;
  municipalityId: number | null;
  refreshTokenHash: string;
  refreshTokenFamilyId: string;
  refreshTokenExpiresAt: Date;
}

export interface CreateRefreshTokenParams {
  userId: string;
  tokenFamilyId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface RotateRefreshTokenParams {
  currentTokenHash: string;
  nextTokenHash: string;
  nextExpiresAt: Date;
}

export interface ReplacePasswordResetTokenParams {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface ConsumePasswordResetTokenParams {
  tokenHash: string;
  newPasswordHash: string;
}

export interface AuthRepository {
  registerUserWithProfileAndRefreshToken(params: RegisterUserParams): Promise<AuthUserDto>;
  findUserWithProfileByEmail(email: string): Promise<AuthUserWithPasswordRecord | null>;
  findAuthUserById(userId: string): Promise<AuthUserDto | null>;
  createRefreshToken(params: CreateRefreshTokenParams): Promise<void>;
  rotateRefreshToken(params: RotateRefreshTokenParams): Promise<AuthUserDto>;
  revokeRefreshTokenForUser(userId: string, tokenHash: string): Promise<void>;
  findLatestPasswordResetTokenCreatedAt(userId: string): Promise<Date | null>;
  replacePasswordResetToken(params: ReplacePasswordResetTokenParams): Promise<void>;
  consumePasswordResetTokenAndUpdatePassword(
    params: ConsumePasswordResetTokenParams,
  ): Promise<void>;
}
