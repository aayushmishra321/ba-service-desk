import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../config/env.ts';
import { PrismaClient } from '../generated/prisma/client.ts';

// Prisma ORM 7 uses a driver adapter (node-postgres) instead of the Rust engine.
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
