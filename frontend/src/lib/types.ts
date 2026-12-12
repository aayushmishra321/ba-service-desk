export type Role = 'ADMIN' | 'COORDINATOR' | 'TECHNICIAN';
export type Availability = 'AVAILABLE' | 'ON_LEAVE' | 'OFF_DUTY';
export type ComplaintStatus =
  | 'OPEN'
  | 'AWAITING_APPROVAL'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED'
  | 'CANCELLED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type Coverage = 'UNDER_WARRANTY' | 'UNDER_AMC' | 'PAID_SERVICE' | 'MANUAL_VERIFICATION';
export type ApprovalStatus = 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  availability: Availability | null;
  isActive?: boolean;
  avatarUrl?: string | null;
}

/** The signed-in user's own profile (GET /users/me). */
export interface Profile extends User {
  isActive: boolean;
  createdAt: string;
  phone: string | null;
  bio: string | null;
  avatarUrl: string | null;
  passwordChangedAt: string | null;
}

export interface WorkOverview {
  role: Role;
  availability?: Availability | null;
  metrics: { key: string; label: string; value: number; hint: string }[];
}

export interface Sla {
  responseDueAt: string;
  resolutionDueAt: string;
  responseOverdue: boolean;
  resolutionOverdue: boolean;
  overdue: boolean;
}

export interface ComplaintListItem {
  id: string;
  reference: string;
  status: ComplaintStatus;
  priority: Priority;
  category: string;
  coverageClassification: Coverage;
  approvalStatus: ApprovalStatus;
  holdReason: string | null;
  isEscalated: boolean;
  reopenCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
  currentTechnician: { id: string; name: string } | null;
  installedSystem: {
    id: string;
    name: string;
    systemType: string;
    property: { id: string; label: string; city: string; customer: { id: string; name: string } };
  };
  sla: Sla;
}

export interface Contract {
  id: string;
  contractType: 'WARRANTY' | 'AMC';
  contractRef: string | null;
  startDate: string;
  endDate: string;
  coversLabour: boolean;
  coversParts: boolean;
  coversVisit: boolean;
  terms: string | null;
}

export interface Visit {
  id: string;
  technicianId: string;
  technician: { id: string; name: string };
  scheduledAt: string;
  outcome: string;
  diagnosis: string | null;
  workPerformed: string | null;
  partsRequired: string | null;
  followUpRequired: boolean;
  followUpNotes: string | null;
  completedAt: string | null;
}

export interface Approval {
  id: string;
  estimatedAmount: string;
  currency: string;
  description: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';
  requestedAt: string;
  requestedBy: { name: string };
  decidedAt: string | null;
  decisionMethod: string | null;
  customerRemarks: string | null;
  decisionRecordedBy: { name: string } | null;
}

export interface Assignment {
  id: string;
  status: string;
  activeFlag: boolean | null;
  assignedAt: string;
  respondedAt: string | null;
  responseReason: string | null;
  endedAt: string | null;
  endReason: string | null;
  technician: { id: string; name: string };
  assignedBy: { id: string; name: string };
}

export interface TimelineEvent {
  at: string;
  type: string;
  title: string;
  detail?: string | null;
  actor?: string | null;
}

export interface ComplaintDetail {
  id: string;
  reference: string;
  status: ComplaintStatus;
  priority: Priority;
  category: string;
  source: string;
  description: string;
  holdReason: string | null;
  approvalStatus: ApprovalStatus;
  coverageClassification: Coverage;
  coverageContractType: 'WARRANTY' | 'AMC' | null;
  coverageStartDate: string | null;
  coverageEndDate: string | null;
  coverageCoversLabour: boolean | null;
  coverageCoversParts: boolean | null;
  coverageCoversVisit: boolean | null;
  coverageNote: string | null;
  coverageOverridden: boolean;
  coverageEvaluatedAt: string;
  coverageEvaluatedBy: { name: string };
  currentTechnicianId: string | null;
  currentTechnician: { id: string; name: string; availability: Availability | null } | null;
  isEscalated: boolean;
  escalatedAt: string | null;
  escalationReason: string | null;
  escalatedBy: { name: string } | null;
  reopenCount: number;
  resolvedAt: string | null;
  closedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: { name: string };
  relatedComplaint: { id: string; reference: string; status: ComplaintStatus } | null;
  linkedComplaints: { id: string; reference: string; status: ComplaintStatus }[];
  installedSystem: {
    id: string;
    name: string;
    systemType: string;
    brand: string | null;
    model: string | null;
    serialNumber: string | null;
    contracts: Contract[];
    property: {
      id: string;
      label: string;
      addressLine: string;
      city: string;
      postcode: string | null;
      customer: { id: string; name: string; phone: string; altPhone: string | null; email?: string | null; notes?: string | null };
    };
  };
  assignments: Assignment[];
  activeAssignment: Assignment | null;
  visits: Visit[];
  approvals: Approval[];
  confirmations: { id: string; outcome: string; method: string; customerFeedback: string | null; createdAt: string; recordedBy: { name: string } }[];
  statusHistory: { id: string; fromStatus: ComplaintStatus | null; toStatus: ComplaintStatus; reason: string | null; createdAt: string; changedBy: { name: string } }[];
  timeline: TimelineEvent[];
  sla: Sla;
  allowedActions: { actions: string[]; blockers: Record<string, string> };
}

export interface Technician extends User {
  workload: { assigned: number; inProgress: number; onHold: number; total: number };
}
