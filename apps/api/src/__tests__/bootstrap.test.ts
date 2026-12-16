import { ERROR_CODES } from '@hueso/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../domain/errors/app-error.js';
import { loadEnv } from '../infrastructure/config/env.js';
import { buildApp } from '../presentation/app.js';

describe('API bootstrap', () => {
  it('returns 200 on /health when the database check passes', async () => {
    const app = await buildApp({
      env: loadEnv({ NODE_ENV: 'test' }),
      checkDbHealth: async () => true,
    });

    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.db).toBe('up');
    expect(typeof body.timestamp).toBe('string');

    const preflight = await app.inject({
      method: 'OPTIONS',
      url: '/health',
      headers: {
        origin: 'http://localhost:8081',
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:8081');

    await app.close();
  });

  it('returns 503 on /health when the database check fails', async () => {
    const app = await buildApp({
      env: loadEnv({ NODE_ENV: 'test' }),
      checkDbHealth: async () => false,
    });

    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'degraded', db: 'down' });

    await app.close();
  });

  it('exposes OpenAPI 3.1 spec at /docs/json and Swagger UI at /docs', async () => {
    const app = await buildApp({
      env: loadEnv({ NODE_ENV: 'test' }),
      checkDbHealth: async () => true,
    });

    const specRes = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(specRes.statusCode).toBe(200);
    const spec = specRes.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.info.title).toBe('Hueso API');
    expect(spec.paths['/health']).toBeDefined();

    const uiRes = await app.inject({ method: 'GET', url: '/docs' });
    expect([200, 302]).toContain(uiRes.statusCode);

    await app.close();
  });

  it('formats 404, Zod validation errors, and AppError into the standard Mexican Spanish envelope', async () => {
    const app = await buildApp({
      env: loadEnv({ NODE_ENV: 'test' }),
      checkDbHealth: async () => true,
    });

    app.post(
      '/test-validation',
      {
        schema: {
          body: z.object({
            estimatedPayMxn: z.number().int().positive({ message: 'Debe ser positivo' }),
          }),
        },
      },
      async () => ({ ok: true }),
    );

    app.get('/test-app-error', async () => {
      throw new AppError({
        code: ERROR_CODES.SCHEDULE_CONFLICT,
        statusCode: 409,
        message: 'Ya tienes un evento confirmado en ese horario.',
      });
    });

    const notFoundRes = await app.inject({ method: 'GET', url: '/does-not-exist' });
    expect(notFoundRes.statusCode).toBe(404);
    expect(notFoundRes.json()).toEqual({
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: 'La ruta solicitada no existe.',
      },
    });

    const validationRes = await app.inject({
      method: 'POST',
      url: '/test-validation',
      payload: { estimatedPayMxn: -10 },
    });
    expect(validationRes.statusCode).toBe(400);
    expect(validationRes.json()).toMatchObject({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Revisa los datos ingresados.',
      },
    });

    const appErrorRes = await app.inject({ method: 'GET', url: '/test-app-error' });
    expect(appErrorRes.statusCode).toBe(409);
    expect(appErrorRes.json()).toEqual({
      error: {
        code: ERROR_CODES.SCHEDULE_CONFLICT,
        message: 'Ya tienes un evento confirmado en ese horario.',
      },
    });

    await app.close();
  });
});
