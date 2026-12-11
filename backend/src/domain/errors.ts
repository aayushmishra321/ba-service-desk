/** Business-rule violation. Mapped to an HTTP status by the error handler. */
export type DomainErrorCode =
  | 'INVALID_TRANSITION'
  | 'FORBIDDEN'
  | 'REASON_REQUIRED'
  | 'COVERAGE_UNVERIFIED'
  | 'APPROVAL_REQUIRED'
  | 'TECHNICIAN_UNAVAILABLE'
  | 'ASSIGNMENT_NOT_ACCEPTED'
  | 'VISIT_REQUIRED'
  | 'CONFIRMATION_REQUIRED'
  | 'REOPEN_WINDOW_EXPIRED'
  | 'NOT_ASSIGNED_TECHNICIAN'
  | 'BUSINESS_RULE';

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: DomainErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
  }
}
