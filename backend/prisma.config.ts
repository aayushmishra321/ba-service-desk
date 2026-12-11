import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

// Prisma ORM 7 configuration. DATABASE_URL is read from the environment
// (use `node --env-file=.env` locally, or platform env vars on Render).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'prisma db execute --file prisma/seed.sql',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
