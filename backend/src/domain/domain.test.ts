import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TRANSITIONS,
  allowedTransitions,
  assertTransition,
  guardAssign,
  guardClose,
  guardHoldAfterAcceptance,
  guardPaidWorkApproved,
  guardIsAssignedTechnician,
  guardReopenClosed,
  guardResolve,
  guardResume,
  guardTechnicianAssignable,
  guardStartWork,
  statusAfterRejection,
} from './complaintStatus.ts';
import { evaluateCoverage, toBusinessDate, type ContractInput } from './coverage.ts';
import { DomainError } from './errors.ts';
import { can, canViewComplaint } from './permissions.ts';
import { DEMO_SLA_TARGETS, computeSla } from './sla.ts';
import { COMPLAINT_STATUSES } from './types.ts';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return 'OK';
};

describe('state machine', () => {
  it('defines rules for every status and only targets known statuses', () => {
    for (const s of COMPLAINT_STATUSES) {
      assert.ok(Array.isArray(TRANSITIONS[s]), `missing ${s}`);
      for (const r of TRANSITIONS[s]) assert.ok(COMPLAINT_STATUSES.includes(r.to));
    }
  });

  it('rejects skipping straight from OPEN to CLOSED or RESOLVED (invalid transition)', () => {
    assert.equal(code(() => assertTransition('OPEN', 'CLOSED', 'ADMIN')), 'INVALID_TRANSITION');
    assert.equal(code(() => assertTransition('OPEN', 'RESOLVED', 'COORDINATOR')), 'INVALID_TRANSITION');
    assert.equal(code(() => assertTransition('IN_PROGRESS', 'CLOSED', 'ADMIN')), 'INVALID_TRANSITION');
  });

  it('CANCELLED is terminal and CLOSED can only be reopened', () => {
    assert.deepEqual(allowedTransitions('CANCELLED', 'ADMIN'), []);
    assert.deepEqual(allowedTransitions('CLOSED', 'COORDINATOR'), ['REOPENED']);
  });

  it('technicians can never close, cancel or reopen', () => {
    for (const from of COMPLAINT_STATUSES) {
      const allowed = allowedTransitions(from, 'TECHNICIAN');
      assert.ok(!allowed.includes('CLOSED'), `tech could close from ${from}`);
      assert.ok(!allowed.includes('CANCELLED'), `tech could cancel from ${from}`);
      if (from !== 'ASSIGNED') assert.ok(!allowed.includes('REOPENED'), `tech could reopen from ${from}`);
    }
    assert.equal(code(() => assertTransition('RESOLVED', 'CLOSED', 'TECHNICIAN')), 'FORBIDDEN');
  });

  it('only the technician marks resolved; staff cannot fake it', () => {
    assert.equal(code(() => assertTransition('IN_PROGRESS', 'RESOLVED', 'TECHNICIAN')), 'OK');
    assert.equal(code(() => assertTransition('IN_PROGRESS', 'RESOLVED', 'COORDINATOR')), 'FORBIDDEN');
  });

  it('requires reasons for cancel, hold, reopen, reassign and rejection', () => {
    assert.equal(code(() => assertTransition('OPEN', 'CANCELLED', 'COORDINATOR')), 'REASON_REQUIRED');
    assert.equal(code(() => assertTransition('OPEN', 'CANCELLED', 'COORDINATOR', '  ')), 'REASON_REQUIRED');
    assert.equal(code(() => assertTransition('IN_PROGRESS', 'ON_HOLD', 'TECHNICIAN')), 'REASON_REQUIRED');
    assert.equal(code(() => assertTransition('RESOLVED', 'REOPENED', 'COORDINATOR')), 'REASON_REQUIRED');
    assert.equal(code(() => assertTransition('IN_PROGRESS', 'ASSIGNED', 'ADMIN')), 'REASON_REQUIRED');
    assert.equal(code(() => assertTransition('ASSIGNED', 'OPEN', 'TECHNICIAN')), 'REASON_REQUIRED');
    assert.equal(code(() => assertTransition('OPEN', 'CANCELLED', 'COORDINATOR', 'Duplicate')), 'OK');
  });

  it('a resolved complaint cannot be cancelled or sent back to in-progress', () => {
    assert.equal(code(() => assertTransition('RESOLVED', 'CANCELLED', 'ADMIN', 'x')), 'INVALID_TRANSITION');
    assert.equal(code(() => assertTransition('RESOLVED', 'IN_PROGRESS', 'TECHNICIAN')), 'INVALID_TRANSITION');
  });

  it('rejection returns to OPEN, or REOPENED for reopened complaints', () => {
    assert.equal(statusAfterRejection(0), 'OPEN');
    assert.equal(statusAfterRejection(2), 'REOPENED');
  });
});

describe('action guards', () => {
  const tech = { role: 'TECHNICIAN' as const, isActive: true, availability: 'AVAILABLE' as const };

  it('blocks assignment while coverage is unverified', () => {
    assert.equal(
      code(() => guardAssign({ coverage: 'MANUAL_VERIFICATION', approvalStatus: 'NOT_REQUIRED', technician: tech })),
      'COVERAGE_UNVERIFIED',
    );
  });

  it('blocks paid work without approval, and allows it once approved', () => {
    assert.equal(
      code(() => guardAssign({ coverage: 'PAID_SERVICE', approvalStatus: 'NOT_REQUIRED', technician: tech })),
      'APPROVAL_REQUIRED',
    );
    assert.equal(
      code(() => guardAssign({ coverage: 'PAID_SERVICE', approvalStatus: 'REJECTED', technician: tech })),
      'APPROVAL_REQUIRED',
    );
    assert.equal(code(() => guardAssign({ coverage: 'PAID_SERVICE', approvalStatus: 'APPROVED', technician: tech })), 'OK');
  });

  it('blocks a pending estimate even on covered work (e.g. parts not covered)', () => {
    assert.equal(
      code(() => guardAssign({ coverage: 'UNDER_AMC', approvalStatus: 'PENDING', technician: tech })),
      'APPROVAL_REQUIRED',
    );
  });

  it('blocks unavailable, inactive or non-technician assignees', () => {
    const base = { coverage: 'UNDER_WARRANTY' as const, approvalStatus: 'NOT_REQUIRED' as const };
    assert.equal(code(() => guardAssign({ ...base, technician: { ...tech, availability: 'ON_LEAVE' } })), 'TECHNICIAN_UNAVAILABLE');
    assert.equal(code(() => guardAssign({ ...base, technician: { ...tech, isActive: false } })), 'TECHNICIAN_UNAVAILABLE');
    assert.equal(
      code(() => guardAssign({ ...base, technician: { role: 'COORDINATOR', isActive: true, availability: null } })),
      'TECHNICIAN_UNAVAILABLE',
    );
  });

  it('only the assigned technician acts, and only after accepting', () => {
    assert.equal(code(() => guardIsAssignedTechnician('t1', 't2')), 'NOT_ASSIGNED_TECHNICIAN');
    assert.equal(code(() => guardIsAssignedTechnician('t1', null)), 'NOT_ASSIGNED_TECHNICIAN');
    assert.equal(code(() => guardStartWork('PENDING')), 'ASSIGNMENT_NOT_ACCEPTED');
    assert.equal(code(() => guardStartWork('ACCEPTED')), 'OK');
  });

  it('cannot resume while an estimate is pending; can resume after a decision', () => {
    assert.equal(code(() => guardResume('PENDING')), 'APPROVAL_REQUIRED');
    assert.equal(code(() => guardResume('APPROVED')), 'OK');
    assert.equal(code(() => guardResume('REJECTED')), 'OK'); // continue on approved scope only
    assert.equal(code(() => guardResume('NOT_REQUIRED')), 'OK');
  });

  it('paid work cannot start or resume without an approved estimate, even if coverage changed later', () => {
    assert.equal(code(() => guardPaidWorkApproved('PAID_SERVICE', 'NOT_REQUIRED')), 'APPROVAL_REQUIRED');
    assert.equal(code(() => guardPaidWorkApproved('PAID_SERVICE', 'REJECTED')), 'APPROVAL_REQUIRED');
    assert.equal(code(() => guardPaidWorkApproved('PAID_SERVICE', 'APPROVED')), 'OK');
    assert.equal(code(() => guardPaidWorkApproved('UNDER_WARRANTY', 'NOT_REQUIRED')), 'OK');
  });

  it('work can only be put on hold after the technician accepted', () => {
    assert.equal(code(() => guardHoldAfterAcceptance('PENDING')), 'ASSIGNMENT_NOT_ACCEPTED');
    assert.equal(code(() => guardHoldAfterAcceptance(null)), 'ASSIGNMENT_NOT_ACCEPTED');
    assert.equal(code(() => guardHoldAfterAcceptance('ACCEPTED')), 'OK');
  });

  it('reassignment checks only the new technician, not the approval state', () => {
    assert.equal(code(() => guardTechnicianAssignable(tech)), 'OK');
    assert.equal(code(() => guardTechnicianAssignable({ ...tech, availability: 'OFF_DUTY' })), 'TECHNICIAN_UNAVAILABLE');
  });

  it('cannot resolve without a completed visit', () => {
    assert.equal(code(() => guardResolve(0)), 'VISIT_REQUIRED');
    assert.equal(code(() => guardResolve(1)), 'OK');
  });

  it('cannot close without accepted customer confirmation', () => {
    assert.equal(code(() => guardClose({ latestConfirmation: null, role: 'COORDINATOR' })), 'CONFIRMATION_REQUIRED');
    assert.equal(code(() => guardClose({ latestConfirmation: 'NO_RESPONSE', role: 'COORDINATOR' })), 'CONFIRMATION_REQUIRED');
    assert.equal(code(() => guardClose({ latestConfirmation: 'REJECTED', role: 'ADMIN' })), 'CONFIRMATION_REQUIRED');
    assert.deepEqual(guardClose({ latestConfirmation: 'ACCEPTED', role: 'COORDINATOR' }), { overridden: false });
  });

  it('coordinators cannot override closure; admins can only with a reason', () => {
    assert.equal(
      code(() => guardClose({ latestConfirmation: 'NO_RESPONSE', role: 'COORDINATOR', overrideReason: 'x' })),
      'CONFIRMATION_REQUIRED',
    );
    assert.deepEqual(
      guardClose({ latestConfirmation: 'NO_RESPONSE', role: 'ADMIN', overrideReason: 'Customer emailed thanks' }),
      { overridden: true },
    );
  });

  it('reopening a closed complaint is limited to 30 days', () => {
    const now = new Date('2026-12-12T10:00:00Z');
    assert.equal(code(() => guardReopenClosed(new Date('2026-11-20T10:00:00Z'), now)), 'OK');
    assert.equal(code(() => guardReopenClosed(new Date('2026-11-01T10:00:00Z'), now)), 'REOPEN_WINDOW_EXPIRED');
  });
});

describe('coverage evaluation', () => {
  const c = (over: Partial<ContractInput>): ContractInput => ({
    id: 'c',
    contractType: 'WARRANTY',
    startDate: '2025-01-01',
    endDate: '2026-12-31',
    coversLabour: true,
    coversParts: true,
    coversVisit: true,
    ...over,
  });

  it('no contract records -> manual verification', () => {
    assert.equal(evaluateCoverage([], '2026-06-01').classification, 'MANUAL_VERIFICATION');
  });

  it('active warranty -> under warranty, inclusive of the end date', () => {
    const r = evaluateCoverage([c({ id: 'w' })], '2026-12-31');
    assert.equal(r.classification, 'UNDER_WARRANTY');
    assert.equal(r.contract?.id, 'w');
    assert.equal(r.approvalRequired, false);
  });

  it('warranty expired, AMC active -> under AMC', () => {
    const r = evaluateCoverage(
      [c({ id: 'w', endDate: '2025-12-31' }), c({ id: 'a', contractType: 'AMC', startDate: '2026-01-01', endDate: '2026-12-31' })],
      '2026-06-01',
    );
    assert.equal(r.classification, 'UNDER_AMC');
    assert.equal(r.contract?.id, 'a');
  });

  it('warranty and AMC overlap -> warranty applied, overlap noted', () => {
    const r = evaluateCoverage([c({ id: 'w' }), c({ id: 'a', contractType: 'AMC' })], '2026-06-01');
    assert.equal(r.classification, 'UNDER_WARRANTY');
    assert.match(r.note, /AMC is also active/);
  });

  it('everything expired -> paid service requiring approval, with expiry note', () => {
    const r = evaluateCoverage([c({ contractType: 'AMC', endDate: '2026-03-31' })], '2026-06-01');
    assert.equal(r.classification, 'PAID_SERVICE');
    assert.equal(r.approvalRequired, true);
    assert.match(r.note, /AMC expired on 2026-03-31/);
  });

  it('contract not yet started -> paid service', () => {
    const r = evaluateCoverage([c({ contractType: 'AMC', startDate: '2027-01-01', endDate: '2027-12-31' })], '2026-06-01');
    assert.equal(r.classification, 'PAID_SERVICE');
    assert.match(r.note, /starts on 2027-01-01/);
  });

  it('uses the business time zone for the coverage date', () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in India.
    assert.equal(toBusinessDate(new Date('2026-12-31T20:00:00Z')), '2027-01-01');
  });
});

describe('permissions', () => {
  it('only admins manage users; technicians cannot read customers or manage complaints', () => {
    assert.equal(can('ADMIN', 'users:manage'), true);
    assert.equal(can('COORDINATOR', 'users:manage'), false);
    assert.equal(can('TECHNICIAN', 'customers:read'), false);
    assert.equal(can('TECHNICIAN', 'complaints:manage'), false);
    assert.equal(can('TECHNICIAN', 'complaints:work'), true);
  });

  it('technicians only see complaints assigned to them', () => {
    const tech = { id: 't1', role: 'TECHNICIAN' as const };
    assert.equal(canViewComplaint(tech, { currentTechnicianId: 't1' }), true);
    assert.equal(canViewComplaint(tech, { currentTechnicianId: 't2' }), false);
    assert.equal(canViewComplaint({ id: 'c', role: 'COORDINATOR' }, { currentTechnicianId: null }), true);
  });
});

describe('SLA', () => {
  const created = new Date('2026-12-10T09:00:00Z');
  const high = DEMO_SLA_TARGETS.HIGH; // 4h response, 48h resolution

  it('flags response overdue when nobody accepted within target', () => {
    const s = computeSla({ status: 'OPEN', createdAt: created, firstRespondedAt: null, resolvedAt: null }, high, new Date('2026-12-10T14:00:00Z'));
    assert.equal(s.responseOverdue, true);
    assert.equal(s.resolutionOverdue, false);
  });

  it('flags resolution overdue after the resolution target, even if on hold', () => {
    const s = computeSla(
      { status: 'ON_HOLD', createdAt: created, firstRespondedAt: new Date('2026-12-10T10:00:00Z'), resolvedAt: null },
      high,
      new Date('2026-12-12T10:00:00Z'),
    );
    assert.equal(s.responseOverdue, false);
    assert.equal(s.resolutionOverdue, true);
  });

  it('closed, cancelled and resolved-awaiting-confirmation are not resolution-overdue', () => {
    const late = new Date('2026-12-20T00:00:00Z');
    for (const status of ['CLOSED', 'CANCELLED', 'RESOLVED'] as const) {
      const s = computeSla({ status, createdAt: created, firstRespondedAt: created, resolvedAt: created }, high, late);
      assert.equal(s.resolutionOverdue, false, status);
    }
  });
});
