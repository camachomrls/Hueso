import { hash, verify } from '@node-rs/argon2';
import type { PasswordHasher } from '../../domain/ports/password-hasher.port.js';

export class Argon2PasswordHasher implements PasswordHasher {
  public async hash(plainPassword: string): Promise<string> {
    return hash(plainPassword);
  }

  public async verify(plainPassword: string, passwordHash: string): Promise<boolean> {
    return verify(passwordHash, plainPassword);
  }
}
