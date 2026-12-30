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

  it('disables Swagger/OpenAPI and enables restrictive CSP in production', async () => {
    const app = await buildApp({
      env: loadEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'super-strong-production-secret-key-at-least-32-chars',
        CORS_ORIGIN: 'https://hueso-mx.netlify.app',
      }),
      checkDbHealth: async () => true,
    });

    const docsJsonRes = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(docsJsonRes.statusCode).toBe(404);

    const docsUiRes = await app.inject({ method: 'GET', url: '/docs' });
    expect(docsUiRes.statusCode).toBe(404);

    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.headers['content-security-policy']).toContain("default-src 'none'");
    expect(healthRes.headers['content-security-policy']).toContain("frame-ancestors 'none'");

    await app.close();
  });

  it('rejects wildcard or empty CORS_ORIGIN in production env', () => {
    const strongSecret = 'super-strong-production-secret-key-at-least-32-chars';

    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: strongSecret,
        CORS_ORIGIN: '*',
      }),
    ).toThrow(/CORS_ORIGIN/);

    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: strongSecret,
        CORS_ORIGIN: '   ',
      }),
    ).toThrow(/CORS_ORIGIN/);

    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: strongSecret,
        CORS_ORIGIN: 'https://hueso-mx.netlify.app',
      }),
    ).not.toThrow();
  });

  it('maps 415 unsupported media type and 413 oversized payload to clean errors', async () => {
    const app = await buildApp({
      env: loadEnv({ NODE_ENV: 'test' }),
      checkDbHealth: async () => true,
    });

    app.post('/test-small', { bodyLimit: 32 }, async () => ({ ok: true }));

    const res415 = await app.inject({
      method: 'POST',
      url: '/test-small',
      headers: { 'content-type': 'application/xml' },
      payload: '<hello/>',
    });
    expect(res415.statusCode).toBe(415);
    expect(res415.json()).toMatchObject({
      error: { code: ERROR_CODES.VALIDATION_ERROR },
    });

    const res413 = await app.inject({
      method: 'POST',
      url: '/test-small',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ data: 'x'.repeat(200) }),
    });
    expect(res413.statusCode).toBe(413);
    expect(res413.json()).toMatchObject({
      error: { code: ERROR_CODES.VALIDATION_ERROR },
    });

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
