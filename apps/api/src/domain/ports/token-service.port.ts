export interface AccessTokenPayload {
  sub: string;
  profileId: string;
  email: string;
  type: 'access';
}

export interface TokenService {
  signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string;
  generateOpaqueRefreshToken(): string;
  hashRefreshToken(rawToken: string): string;
}
