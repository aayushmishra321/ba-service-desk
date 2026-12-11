import type { NextFunction, Request, Response } from 'express';
import { can, type Permission } from '../domain/permissions.ts';
import type { Role } from '../domain/types.ts';
import { AppError } from '../lib/errors.ts';
import { verifyToken } from '../lib/jwt.ts';
import { issuedBeforePasswordChange } from '../lib/session.ts';
import { prisma } from '../lib/prisma.ts';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const unauthorised = () => new AppError(401, 'UNAUTHENTICATED', 'Please sign in again.');

/** Verifies the bearer token and reloads the user so deactivation and role changes apply immediately. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw unauthorised();
  let claims;
  try {
    claims = await verifyToken(header.slice(7));
  } catch {
    throw unauthorised();
  }
  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, name: true, email: true, role: true, isActive: true, passwordChangedAt: true },
  });
  if (!user || !user.isActive) throw unauthorised();
  // Signs out other sessions after a password change or admin reset.
  if (issuedBeforePasswordChange(claims.iat, user.passwordChangedAt)) throw unauthorised();
  req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  next();
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw unauthorised();
    if (!can(req.user.role, permission)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do this.');
    }
    next();
  };
}

/** For handlers placed after `authenticate`. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthorised();
  return req.user;
}
