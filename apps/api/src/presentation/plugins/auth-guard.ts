import fastifyJwt from '@fastify/jwt';
import { ERROR_CODES } from '@hueso/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { AppError } from '../../domain/errors/app-error.js';
import type { AccessTokenPayload } from '../../domain/ports/token-service.port.js';

export interface AuthUserContext {
  userId: string;
  profileId: string;
  email: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUserContext;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AccessTokenPayload;
    user: AccessTokenPayload;
  }
}

export async function registerAuthPlugin(
  app: FastifyInstance,
  params: { secret: string; expiresIn: string },
): Promise<void> {
  await app.register(fastifyJwt, {
    secret: params.secret,
    sign: {
      algorithm: 'HS256',
      expiresIn: params.expiresIn,
    },
    verify: {
      algorithms: ['HS256'],
    },
  });
}

function isTokenExpiredError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const code = 'code' in err ? String(err.code) : '';
  const name = 'name' in err ? String(err.name) : '';
  return code === 'FAST_JWT_EXPIRED' || name === 'TokenExpiredError';
}

export async function requireAuth(request: FastifyRequest): Promise<void> {
  try {
    const payload = await request.jwtVerify<AccessTokenPayload>();
    if (payload.type !== 'access' || !payload.sub || !payload.profileId) {
      throw new AppError({
        code: ERROR_CODES.UNAUTHORIZED,
        statusCode: 401,
        message: 'Token de acceso inválido.',
      });
    }
    request.authUser = {
      userId: payload.sub,
      profileId: payload.profileId,
      email: payload.email,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    if (isTokenExpiredError(err)) {
      throw new AppError({
        code: ERROR_CODES.TOKEN_EXPIRED,
        statusCode: 401,
        message: 'Tu sesión expiró. Actualiza tu token o inicia sesión nuevamente.',
      });
    }
    throw new AppError({
      code: ERROR_CODES.UNAUTHORIZED,
      statusCode: 401,
      message: 'Debes iniciar sesión para continuar.',
    });
  }
}

export async function optionalAuth(request: FastifyRequest): Promise<void> {
  if (!request.headers.authorization) {
    return;
  }
  await requireAuth(request);
}

export function getRequiredAuthUser(request: FastifyRequest): AuthUserContext {
  if (!request.authUser) {
    throw new AppError({
      code: ERROR_CODES.UNAUTHORIZED,
      statusCode: 401,
      message: 'Debes iniciar sesión para continuar.',
    });
  }
  return request.authUser;
}
