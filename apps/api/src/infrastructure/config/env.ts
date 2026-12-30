import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:5432/hueso'),
    DATABASE_SSL: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    TEST_DATABASE_URL: z.string().min(1).optional(),
    JWT_ACCESS_SECRET: z.string().min(16).default('dev-only-change-before-production-secret'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    CORS_ORIGIN: z.string().default('http://localhost:8081,http://localhost:19006'),
    WEB_APP_URL: z.string().optional(),
    RESEND_API_KEY: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    EMAIL_FROM: z
      .string()
      .optional()
      .transform((value) =>
        value && value.trim().length > 0 ? value.trim() : 'Hueso <onboarding@resend.dev>',
      ),
    CLOUDINARY_CLOUD_NAME: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    CLOUDINARY_API_KEY: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    CLOUDINARY_API_SECRET: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .superRefine((env, ctx) => {
    if (
      env.NODE_ENV === 'production' &&
      (env.JWT_ACCESS_SECRET.includes('dev-only') ||
        env.JWT_ACCESS_SECRET.includes('replace-with') ||
        env.JWT_ACCESS_SECRET.length < 32)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET must be a strong secret (>= 32 chars) in production.',
      });
    }

    if (env.NODE_ENV === 'production') {
      const origins = env.CORS_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
      if (origins.length === 0 || origins.includes('*')) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGIN'],
          message:
            'CORS_ORIGIN must list explicit allowed origins (no empty or "*") in production.',
        });
      }
    }
  });

export type AppEnv = Omit<z.infer<typeof envSchema>, 'WEB_APP_URL'> & {
  WEB_APP_URL: string;
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.parse(source);
  const rawWebAppUrl = parsed.WEB_APP_URL?.trim().replace(/\/+$/, '');
  const defaultWebAppUrl =
    parsed.NODE_ENV === 'production' ? 'https://hueso-mx.netlify.app' : 'http://localhost:8081';

  return {
    ...parsed,
    WEB_APP_URL: rawWebAppUrl && rawWebAppUrl.length > 0 ? rawWebAppUrl : defaultWebAppUrl,
  };
}
