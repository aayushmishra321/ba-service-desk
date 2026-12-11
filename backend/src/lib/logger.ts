import { pino } from 'pino';
import { env } from '../config/env.ts';

/**
 * Structured JSON logs. Redaction removes secrets and customer contact details
 * if they are ever passed to the logger by mistake.
 */
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.phone',
      '*.altPhone',
      '*.email',
      '*.addressLine',
    ],
    censor: '[REDACTED]',
  },
});
