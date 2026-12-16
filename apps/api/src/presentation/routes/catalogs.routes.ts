import {
  catalogBootstrapResponseSchema,
  genreSchema,
  instrumentSchema,
  locationsQuerySchema,
  locationsResponseSchema,
} from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { CatalogsService } from '../../application/catalogs/catalogs.service.js';

export interface CatalogsRoutesOptions {
  catalogsService: CatalogsService;
}

export async function registerCatalogsRoutes(
  app: FastifyInstance,
  options: CatalogsRoutesOptions,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { catalogsService } = options;

  typedApp.get(
    '/api/v1/catalogs/instruments',
    {
      schema: {
        tags: ['Catalogs'],
        summary: 'List seeded instruments',
        response: {
          200: z.object({ data: z.array(instrumentSchema) }),
        },
      },
    },
    async (_request, reply) => {
      const data = await catalogsService.listInstruments();
      return reply.status(200).send({ data });
    },
  );

  typedApp.get(
    '/api/v1/catalogs/genres',
    {
      schema: {
        tags: ['Catalogs'],
        summary: 'List seeded musical genres',
        response: {
          200: z.object({ data: z.array(genreSchema) }),
        },
      },
    },
    async (_request, reply) => {
      const data = await catalogsService.listGenres();
      return reply.status(200).send({ data });
    },
  );

  typedApp.get(
    '/api/v1/catalogs/locations',
    {
      schema: {
        tags: ['Catalogs'],
        summary: 'List Mexican states and municipalities (Chiapas prioritized)',
        querystring: locationsQuerySchema,
        response: {
          200: locationsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const locations = await catalogsService.listLocations(request.query);
      return reply.status(200).send(locations);
    },
  );

  typedApp.get(
    '/api/v1/catalogs/bootstrap',
    {
      schema: {
        tags: ['Catalogs'],
        summary: 'Fetch all seeded catalogs in a single payload',
        response: {
          200: catalogBootstrapResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const bootstrap = await catalogsService.getBootstrap();
      return reply.status(200).send(bootstrap);
    },
  );
}
