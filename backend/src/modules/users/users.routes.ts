import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { ACTIVE_WORK_STATUSES, PRIORITIES, ROLES } from '../../domain/types.ts';
import { logActivity } from '../../lib/activity.ts';
import { AppError, notFound } from '../../lib/errors.ts';
import { created, ok, parse, uuid } from '../../lib/http.ts';
import { signToken } from '../../lib/jwt.ts';
import { hashPassword, verifyPassword } from '../../lib/password.ts';
import { passwordPolicy } from '../../lib/passwordPolicy.ts';
import { prisma } from '../../lib/prisma.ts';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.ts';
import { getSlaTargets } from '../complaints/sla.service.ts';

export const authRouter = Router();
export const usersRouter = Router();

export const publicUser = { id: true, name: true, email: true, role: true, availability: true, isActive: true, createdAt: true, avatarUrl: true } as const;
const password = passwordPolicy;
const email = z.string().trim().toLowerCase().email().max(254);
const availability = z.enum(['AVAILABLE', 'ON_LEAVE', 'OFF_DUTY']);

// ---------- Auth ----------

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, res) =>
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Try again in 15 minutes.' } }),
});

// A fixed dummy hash so unknown emails take as long as wrong passwords (no user enumeration by timing).
const DUMMY_HASH = await hashPassword('dummy-password-for-timing-0');

authRouter.post('/login', loginLimiter, async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1).max(128) }), req.body);
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  const valid = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid || !user.isActive) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  const token = await signToken({ sub: user.id, role: user.role });
  ok(res, { token, user: { id: user.id, name: user.name, email: user.email, role: user.role, availability: user.availability, avatarUrl: user.avatarUrl } });
});

authRouter.get('/me', authenticate, async (req, res) => {
  const me = await prisma.user.findUnique({ where: { id: currentUser(req).id }, select: publicUser });
  ok(res, me);
});

// ---------- Users (admin) ----------

usersRouter.get('/users', requirePermission('users:manage'), async (_req, res) => {
  ok(res, await prisma.user.findMany({ select: publicUser, orderBy: [{ role: 'asc' }, { name: 'asc' }] }));
});

usersRouter.post('/users', requirePermission('users:manage'), async (req, res) => {
  const body = parse(
    z.object({ name: z.string().trim().min(2).max(120), email, role: z.enum(ROLES), password, availability: availability.optional() }),
    req.body,
  );
  const actor = currentUser(req);
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        name: body.name,
        email: body.email,
        role: body.role,
        passwordHash: await hashPassword(body.password),
        availability: body.role === 'TECHNICIAN' ? (body.availability ?? 'AVAILABLE') : null,
      },
      select: publicUser,
    });
    await logActivity(tx, { actorId: actor.id, entityType: 'user', entityId: u.id, action: 'USER_CREATED', details: { role: u.role } });
    return u;
  });
  created(res, user);
});

usersRouter.patch('/users/:id', requirePermission('users:manage'), async (req, res) => {
  const body = parse(
    z.object({ name: z.string().trim().min(2).max(120).optional(), role: z.enum(ROLES).optional(), isActive: z.boolean().optional() }),
    req.body,
  );
  const actor = currentUser(req);
  const userId = parse(uuid, req.params.id);
  if (userId === actor.id && (body.isActive === false || (body.role && body.role !== 'ADMIN'))) {
    throw new AppError(422, 'BUSINESS_RULE', 'You cannot deactivate yourself or remove your own admin role.');
  }
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id: userId } });
    if (!existing) throw notFound('User');
    const role = body.role ?? existing.role;
    if (existing.role === 'TECHNICIAN' && role !== 'TECHNICIAN') {
      const active = await tx.complaint.count({ where: { currentTechnicianId: userId, status: { in: [...ACTIVE_WORK_STATUSES] } } });
      if (active > 0) throw new AppError(422, 'BUSINESS_RULE', `Reassign this technician's ${active} active complaint(s) first.`);
    }
    if (body.isActive === false && existing.role === 'TECHNICIAN') {
      const active = await tx.complaint.count({ where: { currentTechnicianId: userId, status: { in: [...ACTIVE_WORK_STATUSES] } } });
      if (active > 0) throw new AppError(422, 'BUSINESS_RULE', `Reassign this technician's ${active} active complaint(s) before deactivating.`);
    }
    const u = await tx.user.update({
      where: { id: userId },
      data: {
        name: body.name,
        role,
        isActive: body.isActive,
        availability: role === 'TECHNICIAN' ? (existing.availability ?? 'AVAILABLE') : null,
      },
      select: publicUser,
    });
    await logActivity(tx, {
      actorId: actor.id,
      entityType: 'user',
      entityId: u.id,
      action: 'USER_UPDATED',
      details: { role: u.role, isActive: u.isActive },
    });
    return u;
  });
  ok(res, updated);
});

usersRouter.post('/users/:id/reset-password', requirePermission('users:manage'), async (req, res) => {
  const body = parse(z.object({ password }), req.body);
  const actor = currentUser(req);
  const userId = parse(uuid, req.params.id);
  await prisma.$transaction(async (tx) => {
    // Setting passwordChangedAt signs the user out of existing sessions.
    await tx.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(body.password), passwordChangedAt: new Date() } });
    // Any outstanding forgot-password links stop working too.
    await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
    await logActivity(tx, { actorId: actor.id, entityType: 'user', entityId: userId, action: 'PASSWORD_RESET' });
  });
  ok(res, { reset: true });
});

// ---------- Technicians ----------

usersRouter.get('/technicians', requirePermission('users:listTechnicians'), async (_req, res) => {
  const [techs, workload] = await Promise.all([
    prisma.user.findMany({ where: { role: 'TECHNICIAN' }, select: publicUser, orderBy: { name: 'asc' } }),
    prisma.complaint.groupBy({
      by: ['currentTechnicianId', 'status'],
      where: { currentTechnicianId: { not: null }, status: { in: [...ACTIVE_WORK_STATUSES] } },
      _count: { _all: true },
    }),
  ]);
  ok(
    res,
    techs.map((t) => {
      const mine = workload.filter((w) => w.currentTechnicianId === t.id);
      const by = (s: string) => mine.find((w) => w.status === s)?._count._all ?? 0;
      return { ...t, workload: { assigned: by('ASSIGNED'), inProgress: by('IN_PROGRESS'), onHold: by('ON_HOLD'), total: mine.reduce((n, w) => n + w._count._all, 0) } };
    }),
  );
});

usersRouter.patch('/technicians/:id/availability', requirePermission('technicians:setAvailability'), async (req, res) => {
  const body = parse(z.object({ availability }), req.body);
  const actor = currentUser(req);
  const techId = parse(uuid, req.params.id);
  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.user.findUnique({ where: { id: techId } });
    if (!t || t.role !== 'TECHNICIAN') throw notFound('Technician');
    const u = await tx.user.update({ where: { id: techId }, data: { availability: body.availability }, select: publicUser });
    await logActivity(tx, {
      actorId: actor.id,
      entityType: 'user',
      entityId: techId,
      action: 'AVAILABILITY_CHANGED',
      details: { from: t.availability, to: body.availability },
    });
    return u;
  });
  ok(res, updated);
});

// ---------- SLA targets ----------

usersRouter.get('/sla-targets', requirePermission('complaints:readAll'), async (_req, res) => {
  const targets = await getSlaTargets();
  ok(res, PRIORITIES.map((p) => ({ priority: p, ...targets[p] })), { note: 'Demonstration values — ASSUMPTION, not company policy.' });
});

usersRouter.put('/sla-targets/:priority', requirePermission('sla:manage'), async (req, res) => {
  const priority = parse(z.enum(PRIORITIES), req.params.priority);
  const body = parse(
    z
      .object({ responseMinutes: z.coerce.number().int().min(1).max(100_000), resolutionMinutes: z.coerce.number().int().min(1).max(500_000) })
      .refine((b) => b.resolutionMinutes >= b.responseMinutes, { message: 'Resolution target must be at least the response target.', path: ['resolutionMinutes'] }),
    req.body,
  );
  const actor = currentUser(req);
  const row = await prisma.$transaction(async (tx) => {
    const r = await tx.slaTarget.upsert({ where: { priority }, create: { priority, ...body }, update: body });
    await logActivity(tx, { actorId: actor.id, entityType: 'sla_target', entityId: priority, action: 'SLA_TARGET_UPDATED', details: body });
    return r;
  });
  ok(res, row);
});
