import { z } from 'zod';

export const uuidSchema = z.string().uuid({ message: 'El identificador no es válido' });

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa el formato de fecha AAAA-MM-DD' });

export const localTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Usa el formato de hora HH:mm (24h)' });

export const isoDateTimeSchema = z.string().datetime({
  offset: true,
  message: 'La fecha y hora deben estar en formato ISO-8601 con zona horaria',
});

/**
 * Strips non-digit characters and normalizes Mexican 10-digit numbers to E.164 digits (`52` + 10 digits).
 */
export function normalizeMexicanWhatsappPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `52${digits}`;
  }
  if (digits.length === 13 && digits.startsWith('521')) {
    return `52${digits.slice(3)}`;
  }
  return digits;
}

export const whatsappPhoneSchema = z
  .string()
  .trim()
  .transform(normalizeMexicanWhatsappPhone)
  .refine((digits) => /^(52\d{10}|\d{10,15})$/.test(digits), {
    message: 'Ingresa un número de WhatsApp válido (10 dígitos en México o formato internacional)',
  });

/**
 * Strict half-open interval overlap check: `[aStart, aEnd)` overlaps `[bStart, bEnd)` iff `aStart < bEnd && aEnd > bStart`.
 * Back-to-back intervals (e.g., 16:00-20:00 and 20:00-00:00) do not overlap.
 */
export function hasStrictTimeOverlap(
  aStart: Date | string,
  aEnd: Date | string,
  bStart: Date | string,
  bEnd: Date | string,
): boolean {
  const aStartMs = aStart instanceof Date ? aStart.getTime() : Date.parse(aStart);
  const aEndMs = aEnd instanceof Date ? aEnd.getTime() : Date.parse(aEnd);
  const bStartMs = bStart instanceof Date ? bStart.getTime() : Date.parse(bStart);
  const bEndMs = bEnd instanceof Date ? bEnd.getTime() : Date.parse(bEnd);
  return aStartMs < bEndMs && aEndMs > bStartMs;
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const paginationMetaSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;

export function createPaginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    data: z.array(itemSchema),
    pagination: paginationMetaSchema,
  });
}
