import { Router } from 'express';
import { z } from 'zod';
import { logActivity } from '../../lib/activity.ts';
import { notFound } from '../../lib/errors.ts';
import { PaginationSchema, created, ok, pageArgs, pageMeta, parse, uuid } from '../../lib/http.ts';
import { prisma } from '../../lib/prisma.ts';
import type { Prisma } from '../../generated/prisma/client.ts';
import { currentUser, requirePermission } from '../../middleware/auth.ts';

export const customersRouter = Router();
export const catalogRouter = Router(); // /systems and /contracts listings

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+?[0-9]{8,15}$/, 'Enter a valid phone number (8–15 digits, optional +).'));
const optStr = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').transform((v) => new Date(`${v}T00:00:00Z`));
const SYSTEM_TYPES = ['LIGHTING_AUTOMATION', 'HOME_THEATRE', 'AUDIO', 'MOTORISED_CURTAINS', 'OTHER'] as const;

const CustomerBody = z.object({
  name: z.string().trim().min(2).max(160),
  phone,
  altPhone: phone.optional().nullable(),
  email: z.string().trim().toLowerCase().email().max(254).optional().nullable().or(z.literal('').transform(() => null)),
  notes: optStr(2000),
});
const PropertyBody = z.object({
  label: z.string().trim().min(2).max(120),
  addressLine: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(80),
  postcode: optStr(12),
});
const SystemBody = z.object({
  systemType: z.enum(SYSTEM_TYPES),
  name: z.string().trim().min(2).max(120),
  brand: optStr(80),
  model: optStr(80),
  serialNumber: optStr(80),
  installedOn: dateStr.optional().nullable(),
});
const ContractBody = z
  .object({
    contractType: z.enum(['WARRANTY', 'AMC']),
    contractRef: optStr(60),
    startDate: dateStr,
    endDate: dateStr,
    coversLabour: z.boolean().default(true),
    coversParts: z.boolean().default(true),
    coversVisit: z.boolean().default(true),
    terms: optStr(4000),
  })
  .refine((c) => c.endDate >= c.startDate, { message: 'End date must be on or after the start date.', path: ['endDate'] });

const idParam = (v: unknown) => parse(uuid, v);

// ---------- Customers ----------

customersRouter.get('/', requirePermission('customers:read'), async (req, res) => {
  const q = parse(PaginationSchema.extend({ search: z.string().trim().max(100).optional() }), req.query);
  const where: Prisma.CustomerWhereInput = q.search
    ? {
        OR: [
          { name: { contains: q.search, mode: 'insensitive' } },
          { phone: { contains: q.search.replace(/[\s()-]/g, '') } },
          { email: { contains: q.search, mode: 'insensitive' } },
          { properties: { some: { OR: [{ label: { contains: q.search, mode: 'insensitive' } }, { city: { contains: q.search, mode: 'insensitive' } }] } } },
        ],
      }
    : {};
  const [items, total] = await prisma.$transaction([
    prisma.customer.findMany({
      where,
      orderBy: { name: 'asc' },
      ...pageArgs(q),
      include: { _count: { select: { properties: true } }, properties: { select: { id: true, label: true, city: true } } },
    }),
    prisma.customer.count({ where }),
  ]);
  ok(res, items, pageMeta(q, total));
});

customersRouter.post('/', requirePermission('customers:write'), async (req, res) => {
  const body = parse(
    CustomerBody.extend({ property: PropertyBody.optional() }),
    req.body,
  );
  const user = currentUser(req);
  const customer = await prisma.$transaction(async (tx) => {
    const c = await tx.customer.create({
      data: {
        name: body.name,
        phone: body.phone,
        altPhone: body.altPhone ?? null,
        email: body.email ?? null,
        notes: body.notes,
        createdById: user.id,
        ...(body.property ? { properties: { create: body.property } } : {}),
      },
      include: { properties: true },
    });
    await logActivity(tx, { actorId: user.id, entityType: 'customer', entityId: c.id, action: 'CUSTOMER_CREATED' });
    return c;
  });
  created(res, customer);
});

customersRouter.get('/:id', requirePermission('customers:read'), async (req, res) => {
  const customer = await prisma.customer.findUnique({
    where: { id: idParam(req.params.id) },
    include: {
      properties: {
        orderBy: { createdAt: 'asc' },
        include: { systems: { orderBy: { createdAt: 'asc' }, include: { contracts: { orderBy: { endDate: 'desc' } } } } },
      },
    },
  });
  if (!customer) throw notFound('Customer');
  const complaints = await prisma.complaint.findMany({
    where: { installedSystem: { property: { customerId: customer.id } } },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      reference: true,
      status: true,
      priority: true,
      category: true,
      coverageClassification: true,
      createdAt: true,
      closedAt: true,
      reopenCount: true,
      installedSystem: { select: { id: true, name: true, property: { select: { label: true } } } },
    },
  });
  ok(res, { ...customer, complaints });
});

customersRouter.patch('/:id', requirePermission('customers:write'), async (req, res) => {
  const body = parse(CustomerBody.partial(), req.body);
  const user = currentUser(req);
  const updated = await prisma.$transaction(async (tx) => {
    const c = await tx.customer.update({ where: { id: idParam(req.params.id) }, data: body });
    await logActivity(tx, {
      actorId: user.id,
      entityType: 'customer',
      entityId: c.id,
      action: 'CUSTOMER_UPDATED',
      details: { fields: Object.keys(body).join(',') },
    });
    return c;
  });
  ok(res, updated);
});

// ---------- Properties ----------

customersRouter.post('/:id/properties', requirePermission('customers:write'), async (req, res) => {
  const body = parse(PropertyBody, req.body);
  const customerId = idParam(req.params.id);
  const exists = await prisma.customer.findUnique({ where: { id: customerId }, select: { id: true } });
  if (!exists) throw notFound('Customer');
  created(res, await prisma.property.create({ data: { ...body, customerId } }));
});

customersRouter.patch('/:id/properties/:propertyId', requirePermission('customers:write'), async (req, res) => {
  const body = parse(PropertyBody.partial(), req.body);
  const property = await prisma.property.findFirst({ where: { id: idParam(req.params.propertyId), customerId: idParam(req.params.id) } });
  if (!property) throw notFound('Property');
  ok(res, await prisma.property.update({ where: { id: property.id }, data: body }));
});

// ---------- Installed systems ----------

customersRouter.post('/:id/properties/:propertyId/systems', requirePermission('customers:write'), async (req, res) => {
  const body = parse(SystemBody, req.body);
  const property = await prisma.property.findFirst({ where: { id: idParam(req.params.propertyId), customerId: idParam(req.params.id) } });
  if (!property) throw notFound('Property');
  created(res, await prisma.installedSystem.create({ data: { ...body, propertyId: property.id } }));
});

catalogRouter.patch('/systems/:systemId', requirePermission('customers:write'), async (req, res) => {
  const body = parse(SystemBody.partial(), req.body);
  ok(res, await prisma.installedSystem.update({ where: { id: idParam(req.params.systemId) }, data: body }));
});

catalogRouter.get('/systems', requirePermission('customers:read'), async (req, res) => {
  const q = parse(
    PaginationSchema.extend({ search: z.string().trim().max(100).optional(), systemType: z.enum(SYSTEM_TYPES).optional() }),
    req.query,
  );
  const where: Prisma.InstalledSystemWhereInput = {
    ...(q.systemType ? { systemType: q.systemType } : {}),
    ...(q.search
      ? {
          OR: [
            { name: { contains: q.search, mode: 'insensitive' } },
            { brand: { contains: q.search, mode: 'insensitive' } },
            { serialNumber: { contains: q.search, mode: 'insensitive' } },
            { property: { label: { contains: q.search, mode: 'insensitive' } } },
            { property: { customer: { name: { contains: q.search, mode: 'insensitive' } } } },
          ],
        }
      : {}),
  };
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const [items, total] = await prisma.$transaction([
    prisma.installedSystem.findMany({
      where,
      orderBy: [{ property: { customer: { name: 'asc' } } }, { name: 'asc' }],
      ...pageArgs(q),
      include: {
        property: { select: { id: true, label: true, city: true, customer: { select: { id: true, name: true } } } },
        contracts: { where: { startDate: { lte: today }, endDate: { gte: today } }, select: { id: true, contractType: true, endDate: true } },
        _count: { select: { complaints: true } },
      },
    }),
    prisma.installedSystem.count({ where }),
  ]);
  ok(res, items, pageMeta(q, total));
});

// ---------- Service contracts ----------

catalogRouter.post('/systems/:systemId/contracts', requirePermission('contracts:write'), async (req, res) => {
  const body = parse(ContractBody, req.body);
  const user = currentUser(req);
  const systemId = idParam(req.params.systemId);
  const contract = await prisma.$transaction(async (tx) => {
    const system = await tx.installedSystem.findUnique({ where: { id: systemId }, select: { id: true } });
    if (!system) throw notFound('Installed system');
    const c = await tx.serviceContract.create({ data: { ...body, installedSystemId: system.id, createdById: user.id } });
    await logActivity(tx, {
      actorId: user.id,
      entityType: 'service_contract',
      entityId: c.id,
      action: 'CONTRACT_CREATED',
      details: { type: c.contractType, start: body.startDate.toISOString().slice(0, 10), end: body.endDate.toISOString().slice(0, 10) },
    });
    return c;
  });
  created(res, contract);
});

catalogRouter.patch('/contracts/:contractId', requirePermission('contracts:write'), async (req, res) => {
  const user = currentUser(req);
  const contractId = idParam(req.params.contractId);
  const existing = await prisma.serviceContract.findUnique({ where: { id: contractId } });
  if (!existing) throw notFound('Contract');
  // Validate the merged result so a partial update cannot produce end < start.
  const merged = parse(ContractBody, {
    contractType: existing.contractType,
    contractRef: existing.contractRef ?? undefined,
    startDate: existing.startDate.toISOString().slice(0, 10),
    endDate: existing.endDate.toISOString().slice(0, 10),
    coversLabour: existing.coversLabour,
    coversParts: existing.coversParts,
    coversVisit: existing.coversVisit,
    terms: existing.terms ?? undefined,
    ...(req.body as object),
  });
  const updated = await prisma.$transaction(async (tx) => {
    const c = await tx.serviceContract.update({ where: { id: contractId }, data: merged });
    // Existing complaints keep their frozen coverage snapshot; only new evaluations use this.
    await logActivity(tx, { actorId: user.id, entityType: 'service_contract', entityId: c.id, action: 'CONTRACT_UPDATED' });
    return c;
  });
  ok(res, updated);
});

catalogRouter.get('/contracts', requirePermission('customers:read'), async (req, res) => {
  const q = parse(
    PaginationSchema.extend({
      contractType: z.enum(['WARRANTY', 'AMC']).optional(),
      state: z.enum(['active', 'expiring', 'expired', 'all']).default('all'),
      days: z.coerce.number().int().min(1).max(365).default(30),
      search: z.string().trim().max(100).optional(),
    }),
    req.query,
  );
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const soon = new Date(today.getTime() + q.days * 86_400_000);
  const stateWhere: Prisma.ServiceContractWhereInput =
    q.state === 'active'
      ? { startDate: { lte: today }, endDate: { gte: today } }
      : q.state === 'expiring'
        ? { startDate: { lte: today }, endDate: { gte: today, lte: soon } }
        : q.state === 'expired'
          ? { endDate: { lt: today } }
          : {};
  const where: Prisma.ServiceContractWhereInput = {
    ...stateWhere,
    ...(q.contractType ? { contractType: q.contractType } : {}),
    ...(q.search
      ? {
          OR: [
            { contractRef: { contains: q.search, mode: 'insensitive' } },
            { installedSystem: { name: { contains: q.search, mode: 'insensitive' } } },
            { installedSystem: { property: { customer: { name: { contains: q.search, mode: 'insensitive' } } } } },
          ],
        }
      : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.serviceContract.findMany({
      where,
      orderBy: { endDate: 'asc' },
      ...pageArgs(q),
      include: {
        installedSystem: {
          select: { id: true, name: true, systemType: true, property: { select: { label: true, customer: { select: { id: true, name: true } } } } },
        },
      },
    }),
    prisma.serviceContract.count({ where }),
  ]);
  ok(res, items, pageMeta(q, total));
});
