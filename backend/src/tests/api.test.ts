// API integration tests against a real PostgreSQL database.
// Requires TEST_DATABASE_URL pointing at a migrated, disposable database (it is truncated).
//   npm run db:migrate (with DATABASE_URL=$TEST_DATABASE_URL), then: npm test
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

const TEST_DB = process.env.TEST_DATABASE_URL;
const skip = !TEST_DB ? 'TEST_DATABASE_URL not set — API integration tests skipped' : false;

describe('API integration', { skip, concurrency: false }, async () => {
  process.env.DATABASE_URL = TEST_DB;
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-123';
  process.env.AVATAR_STORAGE = 'local';
  process.env.UPLOAD_DIR = (await import('node:fs')).mkdtempSync((await import('node:path')).join((await import('node:os')).tmpdir(), 'ba-avatars-'));
  const { default: request } = await import('supertest');
  const { createApp } = await import('../app.ts');
  const { prisma } = await import('../lib/prisma.ts');
  const { hashPassword } = await import('../lib/password.ts');
  const app = createApp();

  const PASSWORD = 'Test@123456';
  const ids: Record<string, string> = {};
  const tokens: Record<string, string> = {};

  const as = (who: string) => ({
    get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${tokens[who]}`),
    post: (url: string, body: object = {}) => request(app).post(url).set('Authorization', `Bearer ${tokens[who]}`).send(body),
    patch: (url: string, body: object = {}) => request(app).patch(url).set('Authorization', `Bearer ${tokens[who]}`).send(body),
  });
  const coord = as('coord');
  const admin = as('admin');
  const tech1 = as('tech1');
  const tech2 = as('tech2');

  const today = new Date();
  const day = (offset: number) => new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

  /** Registers a complaint and returns { id, version } */
  async function register(systemKey: string, extra: object = {}) {
    const res = await coord.post('/api/complaints', {
      installedSystemId: ids[systemKey],
      source: 'PHONE',
      category: 'NOT_WORKING',
      priority: 'HIGH',
      description: 'Lights are not responding to the keypad at all.',
      acknowledgeDuplicate: true,
      ...extra,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return { id: res.body.data.complaint.id as string, version: res.body.data.complaint.version as number, body: res.body.data };
  }
  const v = (res: { body: { data: { version: number } } }) => res.body.data.version;

  async function completeVisit(who: ReturnType<typeof as>, complaintId: string, outcome = 'RESOLVED_ON_VISIT') {
    const sched = await who.post(`/api/complaints/${complaintId}/visits`, { scheduledAt: new Date().toISOString() });
    assert.equal(sched.status, 200, JSON.stringify(sched.body));
    const visit = sched.body.data.visits.at(-1);
    const upd = await who.patch(`/api/complaints/${complaintId}/visits/${visit.id}`, {
      outcome,
      diagnosis: 'Loose bus terminal on dimmer rack.',
      workPerformed: 'Re-terminated and tested all circuits.',
      partsRequired: outcome === 'AWAITING_PARTS' ? 'Dimmer module DM-4' : undefined,
    });
    assert.equal(upd.status, 200, JSON.stringify(upd.body));
    return upd;
  }

  /** Assign -> accept -> start. Returns the latest version. */
  async function toInProgress(complaintId: string, version: number, tech = 'tech1') {
    let r = await coord.post(`/api/complaints/${complaintId}/assign`, { version, technicianId: ids[tech] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    r = await as(tech).post(`/api/complaints/${complaintId}/respond`, { version: v(r), decision: 'ACCEPT' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    r = await as(tech).post(`/api/complaints/${complaintId}/start`, { version: v(r) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.data.status, 'IN_PROGRESS');
    return v(r);
  }

  before(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE activity_log, resolution_confirmations, service_approvals, complaint_status_history, service_visits,
       complaint_assignments, complaints, service_contracts, installed_systems, properties, customers, users, sla_targets RESTART IDENTITY CASCADE`,
    );
    const hash = await hashPassword(PASSWORD);
    const mk = (key: string, role: 'ADMIN' | 'COORDINATOR' | 'TECHNICIAN', availability: 'AVAILABLE' | 'ON_LEAVE' | null = null) =>
      prisma.user.create({ data: { name: key, email: `${key}@test.local`, passwordHash: hash, role, availability } }).then((u) => (ids[key] = u.id));
    await mk('admin', 'ADMIN');
    await mk('coord', 'COORDINATOR');
    await mk('tech1', 'TECHNICIAN', 'AVAILABLE');
    await mk('tech2', 'TECHNICIAN', 'AVAILABLE');
    await mk('tech3', 'TECHNICIAN', 'ON_LEAVE');
    for (const key of ['admin', 'coord', 'tech1', 'tech2']) {
      const res = await request(app).post('/api/auth/login').send({ email: `${key}@test.local`, password: PASSWORD });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      tokens[key] = res.body.data.token;
    }
    // Customer + property via the API, systems + contracts via the API
    const cust = await coord.post('/api/customers', {
      name: 'Test Customer',
      phone: '+91 98000 11111',
      property: { label: 'Test Home', addressLine: '1 Test Street', city: 'Mumbai' },
    });
    assert.equal(cust.status, 201, JSON.stringify(cust.body));
    ids.customer = cust.body.data.id;
    ids.property = cust.body.data.properties[0].id;
    const sys = async (key: string, systemType: string) => {
      const r = await coord.post(`/api/customers/${ids.customer}/properties/${ids.property}/systems`, { systemType, name: key });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      ids[key] = r.body.data.id;
    };
    for (const k of ['sysWarranty', 'sysAmc', 'sysPaid', 'sysNone', 'sysA', 'sysB', 'sysC', 'sysD', 'sysE', 'sysF', 'sysG', 'sysH', 'sysI']) {
      await sys(k, 'LIGHTING_AUTOMATION');
    }
    const contract = async (key: string, contractType: string, startDate: string, endDate: string) => {
      const r = await coord.post(`/api/systems/${ids[key]}/contracts`, { contractType, startDate, endDate });
      assert.equal(r.status, 201, JSON.stringify(r.body));
    };
    for (const k of ['sysWarranty', 'sysA', 'sysB', 'sysC', 'sysD', 'sysE', 'sysF', 'sysG', 'sysH', 'sysI']) await contract(k, 'WARRANTY', day(-30), day(300));
    await contract('sysAmc', 'AMC', day(-10), day(200));
    await contract('sysPaid', 'WARRANTY', day(-400), day(-35));
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it('rejects unauthenticated and unauthorised access', async () => {
    assert.equal((await request(app).get('/api/complaints')).status, 401);
    assert.equal((await request(app).get('/api/complaints').set('Authorization', 'Bearer not-a-token')).status, 401);
    assert.equal((await tech1.get('/api/customers')).status, 403);
    assert.equal((await tech1.get('/api/users')).status, 403);
    assert.equal((await coord.get('/api/users')).status, 403);
    const { id } = await register('sysA');
    assert.equal((await tech1.get(`/api/complaints/${id}`)).status, 404, 'technician cannot see unassigned complaint');
    const techList = await tech1.get('/api/complaints');
    assert.equal(techList.body.data.length, 0);
  });

  it('validates input and returns field errors', async () => {
    const res = await coord.post('/api/complaints', { installedSystemId: ids.sysA, source: 'FAX', category: 'NOT_WORKING', priority: 'HIGH', description: 'short' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    assert.ok(fields.includes('source') && fields.includes('description'));
    const bad = await coord.post(`/api/systems/${ids.sysA}/contracts`, { contractType: 'AMC', startDate: day(10), endDate: day(1) });
    assert.equal(bad.status, 400);
  });

  it('warranty complaint: registration to closure only after customer confirmation', async () => {
    const { id, version, body } = await register('sysWarranty');
    assert.equal(body.complaint.coverageClassification, 'UNDER_WARRANTY');
    assert.match(body.complaint.reference, /^BA-\d{4}-\d{6}$/);
    let ver = await toInProgress(id, version);
    let r = await tech1.post(`/api/complaints/${id}/resolve`, { version: ver });
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, 'VISIT_REQUIRED');
    r = await completeVisit(tech1, id);
    r = await tech1.post(`/api/complaints/${id}/resolve`, { version: v(r) });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.status, 'RESOLVED');
    ver = v(r);
    assert.equal((await tech1.post(`/api/complaints/${id}/close`, { version: ver })).status, 403, 'technician cannot close');
    r = await coord.post(`/api/complaints/${id}/close`, { version: ver });
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, 'CONFIRMATION_REQUIRED');
    r = await coord.post(`/api/complaints/${id}/confirmations`, { version: ver, outcome: 'NO_RESPONSE', method: 'PHONE' });
    assert.equal(r.body.data.status, 'RESOLVED', 'no response keeps it open');
    r = await coord.post(`/api/complaints/${id}/confirmations`, { version: v(r), outcome: 'ACCEPTED', method: 'WHATSAPP', feedback: 'All good' });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.status, 'CLOSED');
    const statuses = r.body.data.statusHistory.map((h: { toStatus: string }) => h.toStatus);
    assert.deepEqual(statuses, ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);
    assert.ok(r.body.data.statusHistory.every((h: { changedById: string }) => h.changedById));
  });

  it('AMC complaint is classified under AMC', async () => {
    const { body } = await register('sysAmc');
    assert.equal(body.complaint.coverageClassification, 'UNDER_AMC');
    assert.equal(body.complaint.coverageContractType, 'AMC');
  });

  it('paid complaint needs approval before assignment', async () => {
    const { id, version, body } = await register('sysPaid');
    assert.equal(body.complaint.coverageClassification, 'PAID_SERVICE');
    let r = await coord.post(`/api/complaints/${id}/assign`, { version, technicianId: ids.tech1 });
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, 'APPROVAL_REQUIRED');
    r = await coord.post(`/api/complaints/${id}/estimates`, { version, amount: 3500, description: 'Visit and labour' });
    assert.equal(r.body.data.status, 'AWAITING_APPROVAL');
    assert.equal(r.body.data.approvalStatus, 'PENDING');
    const approvalId = r.body.data.approvals[0].id;
    r = await coord.post(`/api/complaints/${id}/estimates/${approvalId}/decision`, { version: v(r), decision: 'APPROVED', method: 'PHONE' });
    assert.equal(r.body.data.status, 'OPEN');
    r = await coord.post(`/api/complaints/${id}/assign`, { version: v(r), technicianId: ids.tech1 });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.status, 'ASSIGNED');
  });

  it('customer rejecting charges blocks work; complaint can be cancelled with a reason', async () => {
    const { id, version } = await register('sysPaid');
    let r = await coord.post(`/api/complaints/${id}/estimates`, { version, amount: 9000, description: 'Replace module' });
    const approvalId = r.body.data.approvals[0].id;
    r = await coord.post(`/api/complaints/${id}/estimates/${approvalId}/decision`, { version: v(r), decision: 'REJECTED', method: 'PHONE', remarks: 'Too expensive' });
    assert.equal(r.body.data.approvalStatus, 'REJECTED');
    assert.equal(r.body.data.status, 'AWAITING_APPROVAL');
    assert.equal((await coord.post(`/api/complaints/${id}/cancel`, { version: v(r) })).status, 400, 'reason required');
    r = await coord.post(`/api/complaints/${id}/cancel`, { version: v(r), reason: 'Customer declined charges' });
    assert.equal(r.body.data.status, 'CANCELLED');
    assert.equal(r.body.data.cancellationReason, 'Customer declined charges');
  });

  it('technician rejecting an assignment returns the complaint to the queue', async () => {
    const { id, version } = await register('sysB');
    let r = await coord.post(`/api/complaints/${id}/assign`, { version, technicianId: ids.tech1 });
    assert.equal((await tech1.post(`/api/complaints/${id}/respond`, { version: v(r), decision: 'REJECT' })).status, 400);
    r = await tech1.post(`/api/complaints/${id}/respond`, { version: v(r), decision: 'REJECT', reason: 'Out of town today' });
    assert.equal(r.status, 200, 'the rejection succeeded');
    assert.equal(r.body.data, null, 'technician no longer has access, so no complaint body is returned');
    assert.equal((await tech1.get(`/api/complaints/${id}`)).status, 404);
    r = await coord.get(`/api/complaints/${id}`);
    assert.equal(r.body.data.status, 'OPEN');
    assert.equal(r.body.data.currentTechnicianId, null);
    assert.equal(r.body.data.assignments[0].status, 'REJECTED');
    assert.equal(r.body.data.assignments[0].responseReason, 'Out of town today');
  });

  it('reassignment requires a reason and an available technician, and keeps history', async () => {
    const { id, version } = await register('sysC');
    const ver = await toInProgress(id, version);
    assert.equal((await coord.post(`/api/complaints/${id}/reassign`, { version: ver, technicianId: ids.tech2 })).status, 400);
    let r = await coord.post(`/api/complaints/${id}/reassign`, { version: ver, technicianId: ids.tech3, reason: 'Skills' });
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, 'TECHNICIAN_UNAVAILABLE');
    r = await coord.post(`/api/complaints/${id}/reassign`, { version: ver, technicianId: ids.tech2, reason: 'Vikram is unwell' });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.status, 'ASSIGNED');
    assert.equal(r.body.data.currentTechnicianId, ids.tech2);
    assert.deepEqual(r.body.data.assignments.map((a: { status: string }) => a.status), ['REMOVED', 'PENDING']);
    assert.equal((await tech1.get(`/api/complaints/${id}`)).status, 404);
    assert.equal((await tech2.get(`/api/complaints/${id}`)).status, 200);
  });

  it('multiple visits with an on-hold period waiting for parts', async () => {
    const { id, version } = await register('sysD');
    await toInProgress(id, version);
    let r = await completeVisit(tech1, id, 'AWAITING_PARTS');
    r = await tech1.post(`/api/complaints/${id}/hold`, { version: v(r), holdReason: 'AWAITING_PARTS', reason: 'Dimmer module ordered' });
    assert.equal(r.body.data.status, 'ON_HOLD');
    assert.equal(r.body.data.holdReason, 'AWAITING_PARTS');
    r = await tech1.post(`/api/complaints/${id}/resume`, { version: v(r) });
    assert.equal(r.body.data.status, 'IN_PROGRESS');
    assert.equal(r.body.data.holdReason, null);
    r = await completeVisit(tech1, id);
    assert.equal(r.body.data.visits.length, 2);
    r = await tech1.post(`/api/complaints/${id}/resolve`, { version: v(r) });
    assert.equal(r.body.data.status, 'RESOLVED');
  });

  it('customer rejecting the resolution reopens it and a new visit is required', async () => {
    const { id, version } = await register('sysE');
    await toInProgress(id, version);
    let r = await completeVisit(tech1, id);
    r = await tech1.post(`/api/complaints/${id}/resolve`, { version: v(r) });
    assert.equal(
      (await coord.post(`/api/complaints/${id}/confirmations`, { version: v(r), outcome: 'REJECTED', method: 'PHONE' })).status,
      400,
      'feedback required',
    );
    r = await coord.post(`/api/complaints/${id}/confirmations`, { version: v(r), outcome: 'REJECTED', method: 'PHONE', feedback: 'Still flickers' });
    assert.equal(r.body.data.status, 'REOPENED');
    assert.equal(r.body.data.reopenCount, 1);
    const ver = await toInProgress(id, v(r), 'tech2');
    r = await tech2.post(`/api/complaints/${id}/resolve`, { version: ver });
    assert.equal(r.status, 422, 'old visit does not count after reopening');
    assert.equal(r.body.error.code, 'VISIT_REQUIRED');
  });

  it('a closed complaint can be reopened within 30 days', async () => {
    const { id, version } = await register('sysF');
    await toInProgress(id, version);
    let r = await completeVisit(tech1, id);
    r = await tech1.post(`/api/complaints/${id}/resolve`, { version: v(r) });
    r = await coord.post(`/api/complaints/${id}/confirmations`, { version: v(r), outcome: 'ACCEPTED', method: 'PHONE' });
    assert.equal(r.body.data.status, 'CLOSED');
    r = await coord.post(`/api/complaints/${id}/reopen`, { version: v(r), reason: 'Same issue returned' });
    assert.equal(r.body.data.status, 'REOPENED');
    assert.equal(r.body.data.closedAt, null);
  });

  it('an acceptance from before a reopen cannot close the complaint again', async () => {
    const { id, version } = await register('sysG');
    await toInProgress(id, version);
    let r = await completeVisit(tech1, id);
    r = await tech1.post(`/api/complaints/${id}/resolve`, { version: v(r) });
    r = await coord.post(`/api/complaints/${id}/confirmations`, { version: v(r), outcome: 'ACCEPTED', method: 'PHONE', closeNow: false });
    assert.equal(r.body.data.status, 'RESOLVED');
    r = await coord.post(`/api/complaints/${id}/reopen`, { version: v(r), reason: 'Customer called back: fault returned' });
    assert.equal(r.body.data.status, 'REOPENED');
    const ver = await toInProgress(id, v(r));
    r = await completeVisit(tech1, id);
    r = await tech1.post(`/api/complaints/${id}/resolve`, { version: v(r) });
    assert.equal(r.body.data.status, 'RESOLVED');
    r = await coord.post(`/api/complaints/${id}/close`, { version: v(r) });
    assert.equal(r.status, 422, 'the earlier acceptance belongs to the first resolution');
    assert.equal(r.body.error.code, 'CONFIRMATION_REQUIRED');
    assert.ok(ver > version);
  });

  it('work cannot be held before acceptance, and a pending technician can accept while the job waits for an estimate', async () => {
    const { id, version } = await register('sysH');
    let r = await coord.post(`/api/complaints/${id}/assign`, { version, technicianId: ids.tech1 });
    const held = await coord.post(`/api/complaints/${id}/hold`, { version: v(r), holdReason: 'OTHER', reason: 'Customer away this week' });
    assert.equal(held.status, 422);
    assert.equal(held.body.error.code, 'ASSIGNMENT_NOT_ACCEPTED');
    r = await coord.post(`/api/complaints/${id}/estimates`, { version: v(r), amount: 1200, description: 'Extra parts not covered' });
    assert.equal(r.body.data.status, 'ON_HOLD');
    const approvalId = r.body.data.approvals[0].id;
    r = await tech1.post(`/api/complaints/${id}/respond`, { version: v(r), decision: 'ACCEPT' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.data.status, 'ON_HOLD');
    r = await coord.post(`/api/complaints/${id}/estimates/${approvalId}/decision`, { version: v(r), decision: 'APPROVED', method: 'PHONE' });
    r = await tech1.post(`/api/complaints/${id}/resume`, { version: v(r) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.data.status, 'IN_PROGRESS');
  });

  it('coverage changed to paid after assignment still needs an approved estimate before work starts', async () => {
    const { id, version } = await register('sysI');
    let r = await coord.post(`/api/complaints/${id}/assign`, { version, technicianId: ids.tech1 });
    r = await tech1.post(`/api/complaints/${id}/respond`, { version: v(r), decision: 'ACCEPT' });
    r = await coord.post(`/api/complaints/${id}/coverage`, { version: v(r), classification: 'PAID_SERVICE', reason: 'Warranty voided by water damage' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const start = await tech1.post(`/api/complaints/${id}/start`, { version: v(r) });
    assert.equal(start.status, 422);
    assert.equal(start.body.error.code, 'APPROVAL_REQUIRED');
  });

  it('escalation is recorded once and logged', async () => {
    const { id, version } = await register('sysA');
    let r = await coord.post(`/api/complaints/${id}/escalate`, { version, reason: 'Customer called three times' });
    assert.equal(r.body.data.isEscalated, true);
    assert.ok(r.body.data.activities.some((a: { action: string }) => a.action === 'ESCALATED'));
    r = await coord.post(`/api/complaints/${id}/escalate`, { version: v(r), reason: 'Again' });
    assert.equal(r.status, 422);
  });

  it('warns about duplicates unless acknowledged', async () => {
    await register('sysB');
    const body = { installedSystemId: ids.sysB, source: 'WHATSAPP', category: 'NOT_WORKING', priority: 'LOW', description: 'Same customer messaged on WhatsApp too.' };
    let r = await coord.post('/api/complaints', body);
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'DUPLICATE_WARNING');
    assert.ok(r.body.error.details.duplicates.length >= 1);
    r = await coord.post('/api/complaints', { ...body, acknowledgeDuplicate: true });
    assert.equal(r.status, 201);
    const pre = await coord.get(`/api/complaints/precheck?installedSystemId=${ids.sysB}`);
    assert.ok(pre.body.data.duplicates.length >= 2);
  });

  it('rejects invalid status transitions', async () => {
    const { id, version } = await register('sysA');
    const r = await coord.post(`/api/complaints/${id}/close`, { version });
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, 'INVALID_TRANSITION');
    assert.ok(Array.isArray(r.body.error.details.allowed));
  });

  it('manual verification blocks assignment until coverage is set', async () => {
    const { id, version, body } = await register('sysNone');
    assert.equal(body.complaint.coverageClassification, 'MANUAL_VERIFICATION');
    let r = await coord.post(`/api/complaints/${id}/assign`, { version, technicianId: ids.tech1 });
    assert.equal(r.body.error.code, 'COVERAGE_UNVERIFIED');
    r = await coord.post(`/api/complaints/${id}/coverage`, { version, classification: 'UNDER_AMC', reason: 'AMC on paper' });
    assert.equal(r.status, 422, 'covered classification needs a contract of that system');
    r = await coord.post(`/api/complaints/${id}/coverage`, { version, classification: 'PAID_SERVICE', reason: 'Customer confirmed no cover' });
    assert.equal(r.body.data.coverageClassification, 'PAID_SERVICE');
    assert.equal(r.body.data.coverageOverridden, true);
  });

  it('concurrent updates: exactly one wins, the other gets 409', async () => {
    const { id, version } = await register('sysC');
    const [a, b] = await Promise.all([
      coord.patch(`/api/complaints/${id}`, { version, priority: 'URGENT', reason: 'Customer escalated' }),
      admin.patch(`/api/complaints/${id}`, { version, priority: 'LOW', reason: 'Not urgent' }),
    ]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    const latest = await coord.get(`/api/complaints/${id}`);
    assert.equal(latest.body.data.version, version + 1);
  });

  it('dashboard metrics match the database', async () => {
    const r = await coord.get('/api/dashboard');
    assert.equal(r.status, 200);
    const total = await prisma.complaint.count();
    const closed = await prisma.complaint.count({ where: { status: 'CLOSED' } });
    const reopened = await prisma.complaint.count({ where: { status: 'REOPENED' } });
    assert.equal(r.body.data.current.total, total);
    assert.equal(r.body.data.current.byStatus.CLOSED, closed);
    assert.equal(r.body.data.current.byStatus.REOPENED, reopened);
    assert.equal(r.body.data.period.created, total);
    assert.equal((await tech1.get('/api/dashboard')).status, 403);
  });

  it('overdue filter finds complaints past their SLA target', async () => {
    const { id } = await register('sysD', { priority: 'URGENT' });
    await prisma.complaint.update({ where: { id }, data: { createdAt: new Date(Date.now() - 3 * 3_600_000) } });
    const r = await coord.get('/api/complaints?overdue=true&pageSize=100');
    const hit = r.body.data.find((c: { id: string }) => c.id === id);
    assert.ok(hit, 'urgent complaint 3h old with no response must be overdue');
    assert.equal(hit.sla.responseOverdue, true);
    const csv = await coord.get('/api/reports/overdue?format=csv');
    assert.match(csv.headers['content-type'], /text\/csv/);
    assert.match(csv.text, /reference,customer/);
  });

  // ---------- My Profile ----------
  const pngBytes = (w: number, h: number) => {
    const b = Buffer.alloc(64);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
    b.writeUInt32BE(13, 8);
    b.write('IHDR', 12, 'latin1');
    b.writeUInt32BE(w, 16);
    b.writeUInt32BE(h, 20);
    return b;
  };
  const webpBytes = (w: number, h: number) => {
    const b = Buffer.alloc(40);
    b.write('RIFF', 0, 'latin1');
    b.write('WEBP', 8, 'latin1');
    b.write('VP8X', 12, 'latin1');
    b.writeUIntLE(w - 1, 24, 3);
    b.writeUIntLE(h - 1, 27, 3);
    return b;
  };
  const upload = (who: string, bytes: Buffer, type: string) =>
    request(app).put('/api/users/me/avatar').set('Authorization', `Bearer ${tokens[who]}`).set('Content-Type', type).send(bytes);

  it('profile: every role reads its own profile; no secrets in the response; unauthenticated is 401', async () => {
    for (const who of ['admin', 'coord', 'tech1']) {
      const r = await as(who).get('/api/users/me');
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.data.id, ids[who]);
      assert.equal('passwordHash' in r.body.data, false);
      assert.equal('avatarStorageKey' in r.body.data, false);
    }
    assert.equal((await request(app).get('/api/users/me')).status, 401);
    assert.equal((await request(app).patch('/api/users/me').send({ name: 'Nope Nope' })).status, 401);
  });

  it('profile: allowed fields persist; role, email and status cannot be changed; no access to other users', async () => {
    const r = await coord.patch('/api/users/me', { name: 'Coord Updated', phone: '+91 98200 12345', bio: 'Handles north Mumbai.' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const again = await coord.get('/api/users/me');
    assert.equal(again.body.data.name, 'Coord Updated');
    assert.equal(again.body.data.phone, '+91 98200 12345');
    assert.equal((await coord.get('/api/auth/me')).body.data.name, 'Coord Updated');

    for (const body of [{ role: 'ADMIN' }, { email: 'evil@test.local' }, { isActive: false }, { name: 'X Y', role: 'ADMIN' }, { id: ids.admin, name: 'Taken Over' }]) {
      assert.equal((await coord.patch('/api/users/me', body)).status, 400, JSON.stringify(body));
    }
    const db = await prisma.user.findUniqueOrThrow({ where: { id: ids.coord } });
    assert.equal(db.role, 'COORDINATOR');
    assert.equal(db.email, 'coord@test.local');
    assert.equal(db.isActive, true);
    // The admin-only route stays admin-only: a technician cannot edit another user.
    assert.equal((await tech1.patch(`/api/users/${ids.admin}`, { name: 'Hacked' })).status, 403);
    assert.equal((await coord.patch('/api/users/me', { phone: 'not a phone' })).status, 400);
  });

  it('profile: photo upload, replacement, invalid files and removal', async () => {
    const first = await upload('tech1', pngBytes(256, 256), 'image/png');
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const url1: string = first.body.data.avatarUrl;
    assert.match(url1, /^\/api\/uploads\/avatars\/[0-9a-f-]{36}\.png$/);
    const file1 = await request(app).get(url1);
    assert.equal(file1.status, 200);
    assert.match(file1.headers['content-type'], /image\/png/);
    assert.equal(file1.headers['x-content-type-options'], 'nosniff');
    assert.equal((await tech1.get('/api/auth/me')).body.data.avatarUrl, url1);

    const second = await upload('tech1', webpBytes(400, 400), 'image/webp');
    assert.equal(second.status, 200, JSON.stringify(second.body));
    assert.notEqual(second.body.data.avatarUrl, url1);
    assert.equal((await request(app).get(url1)).status, 404, 'the replaced photo is deleted');

    assert.equal((await upload('tech1', Buffer.from('hello'), 'text/plain')).status, 415);
    assert.equal((await upload('tech1', Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(64)]), 'image/png')).status, 422);
    assert.equal((await upload('tech1', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64)]), 'image/jpeg')).status, 422);
    assert.equal((await upload('tech1', pngBytes(100, 100), 'image/jpeg')).status, 422, 'declared type must match content');
    assert.equal((await upload('tech1', Buffer.concat([pngBytes(100, 100), Buffer.alloc(5 * 1024 * 1024)]), 'image/png')).status, 413);
    assert.equal((await request(app).get('/api/uploads/avatars/..%2F..%2Fpackage.json')).status, 404);

    const removed = await request(app).delete('/api/users/me/avatar').set('Authorization', `Bearer ${tokens.tech1}`);
    assert.equal(removed.status, 200);
    assert.equal(removed.body.data.avatarUrl, null);
    assert.equal((await request(app).get(second.body.data.avatarUrl)).status, 404);
  });

  it('profile: work overview per role', async () => {
    const a = await admin.get('/api/users/me/overview');
    assert.equal(a.status, 200);
    assert.deepEqual(a.body.data.metrics.map((m: { key: string }) => m.key), ['teamSize', 'activeTechnicians', 'totalComplaints', 'openComplaints', 'escalated', 'closed']);
    assert.equal(a.body.data.metrics[2].value, await prisma.complaint.count());
    const c = await coord.get('/api/users/me/overview');
    assert.equal(c.body.data.metrics[0].value, await prisma.complaint.count({ where: { createdById: ids.coord } }));
    const t = await tech1.get('/api/users/me/overview');
    assert.equal(t.body.data.availability, 'AVAILABLE');
    assert.equal(t.body.data.metrics.length, 4);
  });

  it('profile: change password verifies the current one and signs out older sessions', async () => {
    const mkUser = await admin.post('/api/users', { name: 'Pw Tester', email: 'pw@test.local', role: 'COORDINATOR', password: PASSWORD });
    assert.equal(mkUser.status, 201, JSON.stringify(mkUser.body));
    const login = await request(app).post('/api/auth/login').send({ email: 'pw@test.local', password: PASSWORD });
    const oldToken: string = login.body.data.token;
    const pw = (token: string, body: object) => request(app).post('/api/users/me/change-password').set('Authorization', `Bearer ${token}`).send(body);

    const wrong = await pw(oldToken, { currentPassword: 'Wrong@123456', newPassword: 'Brand-new-pass1', confirmPassword: 'Brand-new-pass1' });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.error.details[0].field, 'currentPassword');
    assert.equal((await pw(oldToken, { currentPassword: PASSWORD, newPassword: 'Brand-new-pass1', confirmPassword: 'Mismatch-pass1' })).status, 400);

    await new Promise((r) => setTimeout(r, 1100)); // tokens have 1-second resolution
    const okRes = await pw(oldToken, { currentPassword: PASSWORD, newPassword: 'Brand-new-pass1', confirmPassword: 'Brand-new-pass1' });
    assert.equal(okRes.status, 200, JSON.stringify(okRes.body));
    assert.equal(JSON.stringify(okRes.body).includes('scrypt$'), false);
    assert.equal((await request(app).get('/api/users/me').set('Authorization', `Bearer ${oldToken}`)).status, 401, 'old session is signed out');
    assert.equal((await request(app).get('/api/users/me').set('Authorization', `Bearer ${okRes.body.data.token}`)).status, 200, 'this browser stays signed in');
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'pw@test.local', password: PASSWORD })).status, 401);
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'pw@test.local', password: 'Brand-new-pass1' })).status, 200);
  });

  it('rate-limits repeated failed logins', async () => {
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await request(app).post('/api/auth/login').send({ email: 'nobody@test.local', password: 'wrong-password' })).status;
    }
    assert.equal(last, 429);
  });
});
