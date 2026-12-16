import { createHash, randomBytes } from 'node:crypto';
import type { AccessTokenPayload, TokenService } from '../../domain/ports/token-service.port.js';

export type AccessTokenSigner = (payload: AccessTokenPayload) => string;

export class JwtTokenService implements TokenService {
  constructor(private readonly signFn: AccessTokenSigner) {}

  public signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
    return this.signFn({
      ...payload,
      type: 'access',
    });
  }

  public generateOpaqueRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  public hashRefreshToken(rawToken: string): string {
    return createHash('sha256').update(rawToken, 'utf8').digest('hex');
  }
}
