import { Router, type Response } from 'express';
import { AppError } from '../../lib/errors.ts';
import { created, ok, parse, uuid } from '../../lib/http.ts';
import { currentUser, requirePermission, type AuthUser } from '../../middleware/auth.ts';
import * as S from './complaints.schemas.ts';
import * as svc from './complaints.service.ts';

export const complaintsRouter = Router();
const id = (p: Record<string, string>) => parse(uuid, p.id);

complaintsRouter.get('/', requirePermission('complaints:readAssigned'), async (req, res) => {
  const { items, meta } = await svc.listComplaints(parse(S.ListComplaintsQuery, req.query), currentUser(req));
  ok(res, items, meta);
});

complaintsRouter.get('/precheck', requirePermission('complaints:create'), async (req, res) => {
  ok(res, await svc.precheck(parse(S.PrecheckQuery, req.query).installedSystemId));
});

complaintsRouter.post('/', requirePermission('complaints:create'), async (req, res) => {
  created(res, await svc.createComplaint(parse(S.CreateComplaintBody, req.body), currentUser(req)));
});

complaintsRouter.get('/:id', requirePermission('complaints:readAssigned'), async (req, res) => {
  ok(res, await svc.getComplaint(id(req.params), currentUser(req)));
});

/**
 * Every mutation returns the refreshed complaint so the client always holds the latest version.
 * If the action removed the caller's access (a technician rejecting an assignment), the action
 * still succeeded: return 200 with data null instead of a misleading 404.
 */
async function respondWithComplaint(res: Response, complaintId: string, user: AuthUser) {
  try {
    ok(res, await svc.getComplaint(complaintId, user));
  } catch (e) {
    if (e instanceof AppError && e.status === 404) {
      ok(res, null, { message: 'Done. This complaint is no longer assigned to you.' });
      return;
    }
    throw e;
  }
}

type Action = (complaintId: string, body: unknown, user: AuthUser) => Promise<unknown>;
function action(path: string, permission: Parameters<typeof requirePermission>[0], run: Action) {
  complaintsRouter.post(`/:id/${path}`, requirePermission(permission), async (req, res) => {
    const user = currentUser(req);
    const complaintId = id(req.params);
    await run(complaintId, req.body, user);
    await respondWithComplaint(res, complaintId, user);
  });
}

complaintsRouter.patch('/:id', requirePermission('complaints:manage'), async (req, res) => {
  const user = currentUser(req);
  await svc.updateDetails(id(req.params), parse(S.UpdateDetailsBody, req.body), user);
  await respondWithComplaint(res, id(req.params), user);
});

action('coverage', 'complaints:manage', (cid, b, u) => svc.overrideCoverage(cid, parse(S.CoverageOverrideBody, b), u));
action('coverage/reevaluate', 'complaints:manage', (cid, b, u) => svc.reevaluateCoverage(cid, parse(S.VersionBody, b).version, u));
action('estimates', 'complaints:manage', (cid, b, u) => svc.raiseEstimate(cid, parse(S.EstimateBody, b), u));
complaintsRouter.post('/:id/estimates/:approvalId/decision', requirePermission('complaints:manage'), async (req, res) => {
  const user = currentUser(req);
  const cid = id(req.params);
  await svc.decideEstimate(cid, parse(uuid, req.params.approvalId), parse(S.DecideEstimateBody, req.body), user);
  await respondWithComplaint(res, cid, user);
});
action('assign', 'complaints:manage', (cid, b, u) => svc.assign(cid, parse(S.AssignBody, b), u));
action('reassign', 'complaints:manage', (cid, b, u) => svc.reassign(cid, parse(S.ReassignBody, b), u));
action('respond', 'complaints:work', (cid, b, u) => svc.respondToAssignment(cid, parse(S.RespondBody, b), u));
action('start', 'complaints:work', (cid, b, u) => svc.startWork(cid, parse(S.VersionBody, b).version, u));
action('hold', 'complaints:hold', (cid, b, u) => svc.hold(cid, parse(S.HoldBody, b), u));
action('resume', 'complaints:hold', (cid, b, u) => svc.resume(cid, parse(S.VersionBody, b).version, u));
action('resolve', 'complaints:work', (cid, b, u) => svc.resolve(cid, parse(S.VersionBody, b).version, u));
action('confirmations', 'complaints:manage', (cid, b, u) => svc.recordConfirmation(cid, parse(S.ConfirmationBody, b), u));
action('close', 'complaints:manage', (cid, b, u) => svc.close(cid, parse(S.CloseBody, b), u));
action('reopen', 'complaints:manage', (cid, b, u) => svc.reopen(cid, parse(S.ReasonBody, b), u));
action('cancel', 'complaints:manage', (cid, b, u) => svc.cancel(cid, parse(S.ReasonBody, b), u));
action('escalate', 'complaints:manage', (cid, b, u) => svc.escalate(cid, parse(S.ReasonBody, b), u));

action('visits', 'visits:write', (cid, b, u) => svc.scheduleVisit(cid, parse(S.ScheduleVisitBody, b), u));
complaintsRouter.patch('/:id/visits/:visitId', requirePermission('visits:write'), async (req, res) => {
  const user = currentUser(req);
  const cid = id(req.params);
  await svc.updateVisit(cid, parse(uuid, req.params.visitId), parse(S.UpdateVisitBody, req.body), user);
  await respondWithComplaint(res, cid, user);
});
