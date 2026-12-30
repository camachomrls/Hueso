import { randomUUID } from 'node:crypto';
import {
  ERROR_CODES,
  type AuthSessionResponse,
  type AuthTokensResponse,
  type AuthUserDto,
  type ForgotPasswordResponse,
  type LoginRequest,
  type RegisterRequest,
  type ResetPasswordRequest,
  type ResetPasswordResponse,
} from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type { AuthRepository } from '../../domain/ports/auth.repository.port.js';
import type { EmailSender } from '../../domain/ports/email-sender.port.js';
import type { PasswordHasher } from '../../domain/ports/password-hasher.port.js';
import type { TokenService } from '../../domain/ports/token-service.port.js';

const PASSWORD_RESET_TTL_MINUTES = 30;
const PASSWORD_RESET_COOLDOWN_MS = 60_000;

export class AuthService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
    private readonly refreshTokenTtlDays: number,
    private readonly emailSender: EmailSender,
    private readonly webAppUrl: string,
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

  public async forgotPassword(email: string): Promise<ForgotPasswordResponse> {
    const genericResponse: ForgotPasswordResponse = {
      message:
        'Si el correo está registrado en Hueso, te enviamos instrucciones para restablecer tu contraseña.',
    };

    const record = await this.authRepo.findUserWithProfileByEmail(email);
    if (!record || !record.isActive) {
      return genericResponse;
    }

    const lastCreatedAt = await this.authRepo.findLatestPasswordResetTokenCreatedAt(
      record.authUser.userId,
    );
    if (lastCreatedAt && Date.now() - lastCreatedAt.getTime() < PASSWORD_RESET_COOLDOWN_MS) {
      return genericResponse;
    }

    const rawToken = this.tokenService.generateOpaqueRefreshToken();
    const tokenHash = this.tokenService.hashRefreshToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

    await this.authRepo.replacePasswordResetToken({
      userId: record.authUser.userId,
      tokenHash,
      expiresAt,
    });

    const cleanBase = this.webAppUrl.replace(/\/+$/, '');
    const resetUrl = `${cleanBase}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await this.emailSender.sendPasswordResetEmail({
      toEmail: record.authUser.email,
      displayName: record.authUser.displayName,
      resetUrl,
      token: rawToken,
      expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
    });

    return genericResponse;
  }

  public async resetPassword(input: ResetPasswordRequest): Promise<ResetPasswordResponse> {
    const tokenHash = this.tokenService.hashRefreshToken(input.token);
    const newPasswordHash = await this.passwordHasher.hash(input.newPassword);

    await this.authRepo.consumePasswordResetTokenAndUpdatePassword({
      tokenHash,
      newPasswordHash,
    });

    return {
      message: 'Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión.',
    };
  }
}
