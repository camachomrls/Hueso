import { randomUUID } from 'node:crypto';
import {
  ERROR_CODES,
  type AuthSessionResponse,
  type AuthTokensResponse,
  type AuthUserDto,
  type LoginRequest,
  type RegisterRequest,
} from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type { AuthRepository } from '../../domain/ports/auth.repository.port.js';
import type { PasswordHasher } from '../../domain/ports/password-hasher.port.js';
import type { TokenService } from '../../domain/ports/token-service.port.js';

export class AuthService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
    private readonly refreshTokenTtlDays: number,
  ) {}

  private nextRefreshExpiry(): Date {
    return new Date(Date.now() + this.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  }

  public async register(input: RegisterRequest): Promise<AuthSessionResponse> {
    const passwordHash = await this.passwordHasher.hash(input.password);
    const refreshToken = this.tokenService.generateOpaqueRefreshToken();
    const refreshTokenHash = this.tokenService.hashRefreshToken(refreshToken);

    const user = await this.authRepo.registerUserWithProfileAndRefreshToken({
      email: input.email,
      passwordHash,
      displayName: input.displayName,
      whatsappPhone: input.whatsappPhone ?? null,
      municipalityId: input.municipalityId ?? null,
      refreshTokenHash,
      refreshTokenFamilyId: randomUUID(),
      refreshTokenExpiresAt: this.nextRefreshExpiry(),
    });

    const accessToken = this.tokenService.signAccessToken({
      sub: user.userId,
      profileId: user.profileId,
      email: user.email,
    });

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  public async login(input: LoginRequest): Promise<AuthSessionResponse> {
    const record = await this.authRepo.findUserWithProfileByEmail(input.email);
    if (!record || !record.isActive) {
      throw new AppError({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        statusCode: 401,
        message: 'Correo o contraseña incorrectos.',
      });
    }

    const valid = await this.passwordHasher.verify(input.password, record.passwordHash);
    if (!valid) {
      throw new AppError({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        statusCode: 401,
        message: 'Correo o contraseña incorrectos.',
      });
    }

    const refreshToken = this.tokenService.generateOpaqueRefreshToken();
    const refreshTokenHash = this.tokenService.hashRefreshToken(refreshToken);

    await this.authRepo.createRefreshToken({
      userId: record.authUser.userId,
      tokenFamilyId: randomUUID(),
      tokenHash: refreshTokenHash,
      expiresAt: this.nextRefreshExpiry(),
    });

    const accessToken = this.tokenService.signAccessToken({
      sub: record.authUser.userId,
      profileId: record.authUser.profileId,
      email: record.authUser.email,
    });

    return {
      accessToken,
      refreshToken,
      user: record.authUser,
    };
  }

  public async refresh(rawRefreshToken: string): Promise<AuthTokensResponse> {
    const currentTokenHash = this.tokenService.hashRefreshToken(rawRefreshToken);
    const nextRefreshToken = this.tokenService.generateOpaqueRefreshToken();
    const nextTokenHash = this.tokenService.hashRefreshToken(nextRefreshToken);

    const user = await this.authRepo.rotateRefreshToken({
      currentTokenHash,
      nextTokenHash,
      nextExpiresAt: this.nextRefreshExpiry(),
    });

    const accessToken = this.tokenService.signAccessToken({
      sub: user.userId,
      profileId: user.profileId,
      email: user.email,
    });

    return {
      accessToken,
      refreshToken: nextRefreshToken,
    };
  }

  public async logout(userId: string, rawRefreshToken: string): Promise<void> {
    const tokenHash = this.tokenService.hashRefreshToken(rawRefreshToken);
    await this.authRepo.revokeRefreshTokenForUser(userId, tokenHash);
  }

  public async getMe(userId: string): Promise<AuthUserDto> {
    const user = await this.authRepo.findAuthUserById(userId);
    if (!user) {
      throw new AppError({
        code: ERROR_CODES.UNAUTHORIZED,
        statusCode: 401,
        message: 'Sesión no válida.',
      });
    }
    return user;
  }
}
