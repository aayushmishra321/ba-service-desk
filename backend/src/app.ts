import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.ts';
import { logger } from './lib/logger.ts';
import { prisma } from './lib/prisma.ts';
import { authenticate } from './middleware/auth.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { complaintsRouter } from './modules/complaints/complaints.routes.ts';
import { catalogRouter, customersRouter } from './modules/customers/customers.routes.ts';
import { reportsRouter } from './modules/reports/reports.routes.ts';
import { authRouter, usersRouter } from './modules/users/users.routes.ts';
import { profileRouter } from './modules/profile/profile.routes.ts';
import { passwordResetRouter } from './modules/auth/passwordReset.routes.ts';
import { LOCAL_AVATAR_ROUTE, localAvatarDir } from './lib/avatarStorage.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  // BigInt ids (history/activity) and Prisma Decimals serialise as strings.
  app.set('json replacer', (_key: string, value: unknown) => (typeof value === 'bigint' ? value.toString() : value));

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGIN.includes(origin)),
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(
    pinoHttp({
      logger,
      // Log method, path and status only — no bodies, no query strings (search terms may be names/phones).
      serializers: {
        req: (req: { method: string; url: string }) => ({ method: req.method, path: req.url.split('?')[0] }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
    }),
  );

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ data: { status: 'ok', database: 'up' } });
    } catch {
      res.status(503).json({ error: { code: 'SERVICE_UNAVAILABLE', message: 'Database unreachable' } });
    }
  });

  // Locally stored profile photos. Public by unguessable URL (an <img> cannot send the bearer token);
  // served as images only: nosniff, a locked-down CSP and no directory listing. Mounted in both
  // storage modes so photos uploaded before a switch to Cloudinary keep working until migrated.
  {
    app.use(
      LOCAL_AVATAR_ROUTE,
      express.static(localAvatarDir(), {
        index: false,
        dotfiles: 'deny',
        maxAge: '30d',
        immutable: true,
        setHeaders: (res) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        },
      }),
    );
    // Missing files and rejected paths (e.g. "..") end here instead of reaching the auth middleware.
    app.use(LOCAL_AVATAR_ROUTE, (_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) =>
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Image not found.' } }),
    );
  }

  app.use('/api/auth', authRouter);
  app.use('/api/auth', passwordResetRouter); // public: forgot / reset password
  app.use('/api', authenticate); // everything below requires a valid token
  app.use('/api', profileRouter); // before usersRouter so /users/me is not read as /users/:id
  app.use('/api', usersRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api', catalogRouter);
  app.use('/api/complaints', complaintsRouter);
  app.use('/api', reportsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
