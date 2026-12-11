import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.ts';
import type { Role } from '../domain/types.ts';

const secret = new TextEncoder().encode(env.JWT_SECRET);
const ISSUER = 'ba-service-desk';

export interface TokenClaims {
  sub: string;
  role: Role;
}

export interface VerifiedClaims extends TokenClaims {
  /** Issued-at, in seconds since the epoch. */
  iat: number;
}

export async function signToken(claims: TokenClaims): Promise<string> {
  return new SignJWT({ role: claims.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(env.JWT_EXPIRES_IN)
    .sign(secret);
}

export async function verifyToken(token: string): Promise<VerifiedClaims> {
  const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, algorithms: ['HS256'] });
  if (typeof payload.sub !== 'string') throw new Error('Token has no subject');
  if (typeof payload.iat !== 'number') throw new Error('Token has no issue time');
  return { sub: payload.sub, role: payload.role as Role, iat: payload.iat };
}
