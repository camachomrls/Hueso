import { z } from 'zod';
import { planTierSchema } from '../enums.js';
import { uuidSchema, whatsappPhoneSchema } from './common.js';

export const registerRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email({ message: 'Ingresa un correo electrónico válido' })
    .max(255),
  password: z
    .string()
    .min(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
    .max(128, { message: 'La contraseña es demasiado larga' }),
  displayName: z
    .string()
    .trim()
    .min(2, { message: 'Tu nombre artístico o personal debe tener al menos 2 caracteres' })
    .max(120, { message: 'El nombre no puede exceder 120 caracteres' }),
  whatsappPhone: whatsappPhoneSchema.optional(),
  municipalityId: z.number().int().positive().optional(),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const loginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email({ message: 'Ingresa un correo electrónico válido' }),
  password: z.string().min(1, { message: 'Ingresa tu contraseña' }),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const refreshTokenRequestSchema = z.object({
  refreshToken: z.string().min(20, { message: 'Token de actualización inválido' }),
});
export type RefreshTokenRequest = z.infer<typeof refreshTokenRequestSchema>;

export const logoutRequestSchema = z.object({
  refreshToken: z.string().min(20, { message: 'Token de actualización inválido' }),
});
export type LogoutRequest = z.infer<typeof logoutRequestSchema>;

export const authUserSchema = z.object({
  userId: uuidSchema,
  email: z.string().email(),
  profileId: uuidSchema,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  whatsappPhone: z.string().nullable(),
  isProfileComplete: z.boolean(),
  isVerified: z.boolean(),
  planTier: planTierSchema,
});
export type AuthUserDto = z.infer<typeof authUserSchema>;

export const authSessionResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: authUserSchema,
});
export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;

export const authTokensResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});
export type AuthTokensResponse = z.infer<typeof authTokensResponseSchema>;

export const forgotPasswordRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email({ message: 'Ingresa un correo electrónico válido' }),
});
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const forgotPasswordResponseSchema = z.object({
  message: z.string(),
});
export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponseSchema>;

export const resetPasswordRequestSchema = z.object({
  token: z
    .string()
    .trim()
    .min(20, { message: 'El enlace o token de recuperación no es válido' })
    .max(256),
  newPassword: z
    .string()
    .min(8, { message: 'La nueva contraseña debe tener al menos 8 caracteres' })
    .max(128, { message: 'La contraseña es demasiado larga' }),
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

export const resetPasswordResponseSchema = z.object({
  message: z.string(),
});
export type ResetPasswordResponse = z.infer<typeof resetPasswordResponseSchema>;
