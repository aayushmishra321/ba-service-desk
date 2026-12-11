// Password reset tokens: 32 random bytes from the OS CSPRNG, sent only in the email link.
// The database stores the SHA-256 hash, so a database leak does not reveal usable links.
import { createHash, randomBytes } from 'node:crypto';

/** 32 bytes as base64url = 43 characters from [A-Za-z0-9_-]. */
export const RESET_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const hashResetToken = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

export function generateResetToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashResetToken(token) };
}
