import { ERROR_CODES, type ApiErrorDetail } from '@hueso/shared';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from '../domain/errors/app-error.js';

function mapZodValidationDetails(error: FastifyError): ApiErrorDetail[] {
  if (!hasZodFastifySchemaValidationErrors(error)) {
    return [];
  }
  return error.validation.map((issue) => ({
    field: issue.instancePath ? issue.instancePath.replace(/^\//, '').replace(/\//g, '.') : 'body',
    message: issue.message ?? 'Valor inválido',
  }));
}

export function registerErrorHandlers(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (hasZodFastifySchemaValidationErrors(error)) {
    void reply.status(400).send({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Revisa los datos ingresados.',
        details: mapZodValidationDetails(error),
      },
    });
    return;
  }

  if (error instanceof AppError) {
    void reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
    return;
  }

  const fastifyStatus =
    'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;

  if (fastifyStatus === 400) {
    void reply.status(400).send({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'La solicitud contiene datos inválidos.',
      },
    });
    return;
  }

  if (fastifyStatus === 413) {
    void reply.status(413).send({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'El tamaño de la solicitud supera el límite permitido.',
      },
    });
    return;
  }

  if (fastifyStatus === 415) {
    void reply.status(415).send({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Tipo de contenido no soportado.',
      },
    });
    return;
  }

  if (fastifyStatus === 429) {
    void reply.status(429).send({
      error: {
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Demasiadas solicitudes. Intenta de nuevo en un momento.',
      },
    });
    return;
  }

  request.log.error({ err: error }, 'Unhandled request error');
  void reply.status(500).send({
    error: {
      code: ERROR_CODES.INTERNAL_SERVER_ERROR,
      message: 'Ocurrió un problema inesperado en el servidor.',
    },
  });
}
