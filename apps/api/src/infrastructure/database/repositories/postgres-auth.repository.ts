import { ERROR_CODES, type AuthUserDto } from '@hueso/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { AppError } from '../../../domain/errors/app-error.js';
import type {
  AuthRepository,
  AuthUserWithPasswordRecord,
  ConsumePasswordResetTokenParams,
  CreateRefreshTokenParams,
  RegisterUserParams,
  ReplacePasswordResetTokenParams,
  RotateRefreshTokenParams,
} from '../../../domain/ports/auth.repository.port.js';
import type { AppDatabase } from '../client.js';
import {
  municipalities,
  musicianProfiles,
  passwordResetTokens,
  profileInstruments,
  refreshTokens,
  users,
} from '../schema/index.js';
import {
  computeIsProfileComplete,
  isPgUniqueViolation,
  type DbExecutor,
} from './repository-helpers.js';

export class PostgresAuthRepository implements AuthRepository {
  constructor(private readonly db: AppDatabase) {}

  public async registerUserWithProfileAndRefreshToken(
    params: RegisterUserParams,
  ): Promise<AuthUserDto> {
    try {
      return await this.db.transaction(async (tx) => {
        if (params.municipalityId !== null) {
          const [muni] = await tx
            .select({ id: municipalities.id })
            .from(municipalities)
            .where(eq(municipalities.id, params.municipalityId))
            .limit(1);
          if (!muni) {
            throw new AppError({
              code: ERROR_CODES.VALIDATION_ERROR,
              statusCode: 400,
              message: 'El municipio seleccionado no existe.',
              details: [{ field: 'municipalityId', message: 'Municipio inválido' }],
            });
          }
        }

        const [createdUser] = await tx
          .insert(users)
          .values({
            email: params.email,
            passwordHash: params.passwordHash,
            isActive: true,
          })
          .returning();

        if (!createdUser) {
          throw new AppError({
            code: ERROR_CODES.INTERNAL_SERVER_ERROR,
            statusCode: 500,
            message: 'No se pudo registrar la cuenta.',
          });
        }

        const [createdProfile] = await tx
          .insert(musicianProfiles)
          .values({
            userId: createdUser.id,
            displayName: params.displayName,
            municipalityId: params.municipalityId,
            whatsappPhone: params.whatsappPhone,
          })
          .returning();

        if (!createdProfile) {
          throw new AppError({
            code: ERROR_CODES.INTERNAL_SERVER_ERROR,
            statusCode: 500,
            message: 'No se pudo crear el perfil de músico.',
          });
        }

        await tx.insert(refreshTokens).values({
          userId: createdUser.id,
          tokenFamilyId: params.refreshTokenFamilyId,
          tokenHash: params.refreshTokenHash,
          expiresAt: params.refreshTokenExpiresAt,
        });

        return {
          userId: createdUser.id,
          email: createdUser.email,
          profileId: createdProfile.id,
          displayName: createdProfile.displayName,
          avatarUrl: createdProfile.avatarUrl,
          whatsappPhone: createdProfile.whatsappPhone,
          isProfileComplete: false,
          isVerified: createdProfile.isVerified,
          planTier: createdProfile.planTier,
        };
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new AppError({
          code: ERROR_CODES.EMAIL_ALREADY_REGISTERED,
          statusCode: 409,
          message: 'Este correo ya está registrado en Hueso.',
        });
      }
      throw err;
    }
  }

  public async findUserWithProfileByEmail(
    email: string,
  ): Promise<AuthUserWithPasswordRecord | null> {
    const [row] = await this.db
      .select({
        user: users,
        profile: musicianProfiles,
      })
      .from(users)
      .innerJoin(musicianProfiles, eq(musicianProfiles.userId, users.id))
      .where(eq(users.email, email))
      .limit(1);

    if (!row) {
      return null;
    }

    const instrumentsCount = await this.db.$count(
      profileInstruments,
      eq(profileInstruments.profileId, row.profile.id),
    );

    return {
      isActive: row.user.isActive,
      passwordHash: row.user.passwordHash,
      authUser: {
        userId: row.user.id,
        email: row.user.email,
        profileId: row.profile.id,
        displayName: row.profile.displayName,
        avatarUrl: row.profile.avatarUrl,
        whatsappPhone: row.profile.whatsappPhone,
        isProfileComplete: computeIsProfileComplete({
          municipalityId: row.profile.municipalityId,
          whatsappPhone: row.profile.whatsappPhone,
          instrumentsCount,
        }),
        isVerified: row.profile.isVerified,
        planTier: row.profile.planTier,
      },
    };
  }

  public async findAuthUserById(userId: string): Promise<AuthUserDto | null> {
    return this.fetchAuthUser(this.db, userId);
  }

  public async createRefreshToken(params: CreateRefreshTokenParams): Promise<void> {
    await this.db.insert(refreshTokens).values({
      userId: params.userId,
      tokenFamilyId: params.tokenFamilyId,
      tokenHash: params.tokenHash,
      expiresAt: params.expiresAt,
    });
  }

  public async rotateRefreshToken(params: RotateRefreshTokenParams): Promise<AuthUserDto> {
    const outcome = await this.db.transaction(
      async (
        tx,
      ): Promise<
        | { status: 'OK'; authUser: AuthUserDto }
        | { status: 'REUSED' }
        | { status: 'EXPIRED' }
        | { status: 'NOT_FOUND' }
      > => {
        const [existing] = await tx
          .select()
          .from(refreshTokens)
          .where(eq(refreshTokens.tokenHash, params.currentTokenHash))
          .limit(1);

        if (!existing) {
          return { status: 'NOT_FOUND' };
        }

        const now = new Date();

        if (existing.revokedAt !== null) {
          await tx
            .update(refreshTokens)
            .set({ revokedAt: now })
            .where(
              and(
                eq(refreshTokens.tokenFamilyId, existing.tokenFamilyId),
                isNull(refreshTokens.revokedAt),
              ),
            );
          return { status: 'REUSED' };
        }

        if (existing.expiresAt.getTime() <= now.getTime()) {
          await tx
            .update(refreshTokens)
            .set({ revokedAt: now })
            .where(eq(refreshTokens.id, existing.id));
          return { status: 'EXPIRED' };
        }

        const revokedRows = await tx
          .update(refreshTokens)
          .set({ revokedAt: now })
          .where(and(eq(refreshTokens.id, existing.id), isNull(refreshTokens.revokedAt)))
          .returning({ id: refreshTokens.id });

        if (revokedRows.length === 0) {
          await tx
            .update(refreshTokens)
            .set({ revokedAt: now })
            .where(
              and(
                eq(refreshTokens.tokenFamilyId, existing.tokenFamilyId),
                isNull(refreshTokens.revokedAt),
              ),
            );
          return { status: 'REUSED' };
        }

        await tx.insert(refreshTokens).values({
          userId: existing.userId,
          tokenFamilyId: existing.tokenFamilyId,
          tokenHash: params.nextTokenHash,
          expiresAt: params.nextExpiresAt,
        });

        const authUser = await this.fetchAuthUser(tx, existing.userId);
        if (!authUser) {
          throw new AppError({
            code: ERROR_CODES.UNAUTHORIZED,
            statusCode: 401,
            message: 'Cuenta no disponible.',
          });
        }

        return { status: 'OK', authUser };
      },
    );

    if (outcome.status === 'NOT_FOUND') {
      throw new AppError({
        code: ERROR_CODES.UNAUTHORIZED,
        statusCode: 401,
        message: 'Tu sesión no es válida. Inicia sesión nuevamente.',
      });
    }
    if (outcome.status === 'REUSED') {
      throw new AppError({
        code: ERROR_CODES.REFRESH_TOKEN_REUSED,
        statusCode: 401,
        message: 'Detectamos un uso repetido de tu sesión y la cerramos por seguridad.',
      });
    }
    if (outcome.status === 'EXPIRED') {
      throw new AppError({
        code: ERROR_CODES.TOKEN_EXPIRED,
        statusCode: 401,
        message: 'Tu sesión expiró. Inicia sesión nuevamente.',
      });
    }

    return outcome.authUser;
  }

  public async revokeRefreshTokenForUser(userId: string, tokenHash: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revokedAt),
        ),
      );
  }

  public async findLatestPasswordResetTokenCreatedAt(userId: string): Promise<Date | null> {
    const [latest] = await this.db
      .select({ createdAt: passwordResetTokens.createdAt })
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, userId))
      .orderBy(desc(passwordResetTokens.createdAt))
      .limit(1);

    return latest?.createdAt ?? null;
  }

  public async replacePasswordResetToken(params: ReplacePasswordResetTokenParams): Promise<void> {
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(eq(passwordResetTokens.userId, params.userId), isNull(passwordResetTokens.usedAt)),
        );

      await tx.insert(passwordResetTokens).values({
        userId: params.userId,
        tokenHash: params.tokenHash,
        expiresAt: params.expiresAt,
      });
    });
  }

  public async consumePasswordResetTokenAndUpdatePassword(
    params: ConsumePasswordResetTokenParams,
  ): Promise<void> {
    const now = new Date();

    const outcome = await this.db.transaction(async (tx) => {
      const [tokenRow] = await tx
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.tokenHash, params.tokenHash))
        .for('update')
        .limit(1);

      if (!tokenRow || tokenRow.usedAt !== null || tokenRow.expiresAt.getTime() <= now.getTime()) {
        return 'INVALID' as const;
      }

      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(eq(passwordResetTokens.id, tokenRow.id));

      await tx
        .update(users)
        .set({ passwordHash: params.newPasswordHash, updatedAt: now })
        .where(eq(users.id, tokenRow.userId));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, tokenRow.userId), isNull(refreshTokens.revokedAt)));

      return 'OK' as const;
    });

    if (outcome !== 'OK') {
      throw new AppError({
        code: ERROR_CODES.INVALID_OR_EXPIRED_RESET_TOKEN,
        statusCode: 400,
        message: 'El enlace o token de recuperación no es válido o ya expiró.',
      });
    }
  }

  private async fetchAuthUser(db: DbExecutor, userId: string): Promise<AuthUserDto | null> {
    const [row] = await db
      .select({
        user: users,
        profile: musicianProfiles,
      })
      .from(users)
      .innerJoin(musicianProfiles, eq(musicianProfiles.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!row || !row.user.isActive) {
      return null;
    }

    const instrumentsCount = await db.$count(
      profileInstruments,
      eq(profileInstruments.profileId, row.profile.id),
    );

    return {
      userId: row.user.id,
      email: row.user.email,
      profileId: row.profile.id,
      displayName: row.profile.displayName,
      avatarUrl: row.profile.avatarUrl,
      whatsappPhone: row.profile.whatsappPhone,
      isProfileComplete: computeIsProfileComplete({
        municipalityId: row.profile.municipalityId,
        whatsappPhone: row.profile.whatsappPhone,
        instrumentsCount,
      }),
      isVerified: row.profile.isVerified,
      planTier: row.profile.planTier,
    };
  }
}
