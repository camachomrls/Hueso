import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

const healthOkResponseSchema = z.object({
  status: z.literal('ok'),
  db: z.literal('up'),
  timestamp: z.string(),
});

const healthDegradedResponseSchema = z.object({
  status: z.literal('degraded'),
  db: z.literal('down'),
  timestamp: z.string(),
});

export interface HealthRoutesOptions {
  checkDbHealth: () => Promise<boolean>;
}

export async function registerHealthRoutes(
  app: FastifyInstance,
  options: HealthRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    '/health',
    {
      schema: {
        tags: ['System'],
        summary: 'API and PostgreSQL healthcheck',
        response: {
          200: healthOkResponseSchema,
          503: healthDegradedResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const dbHealthy = await options.checkDbHealth();
      const timestamp = new Date().toISOString();

      if (!dbHealthy) {
        return reply.status(503).send({
          status: 'degraded',
          db: 'down',
          timestamp,
        });
      }

      return reply.status(200).send({
        status: 'ok',
        db: 'up',
        timestamp,
      });
    },
  );
}
