import type { ContractType, CoverageClassification } from './types.ts';

export interface ContractInput {
  id: string;
  contractType: ContractType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD, inclusive
  coversLabour: boolean;
  coversParts: boolean;
  coversVisit: boolean;
}

export interface CoverageResult {
  classification: CoverageClassification;
  contract: ContractInput | null;
  note: string;
  /** True when the customer must approve an estimate before work (paid service). */
  approvalRequired: boolean;
}

export const BUSINESS_TIME_ZONE = 'Asia/Kolkata';

/** Calendar date (YYYY-MM-DD) of an instant in the business time zone. */
export function toBusinessDate(instant: Date, timeZone = BUSINESS_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    instant,
  );
}

const isActiveOn = (c: ContractInput, day: string) => c.startDate <= day && day <= c.endDate;
const latestEnd = (a: ContractInput, b: ContractInput) => (a.endDate >= b.endDate ? a : b);

/**
 * Proposes a coverage classification for one installed system on a given date.
 * Rules (ASSUMPTIONS Q6–Q8): no contract records -> manual verification;
 * an active warranty wins over an active AMC; otherwise paid service.
 */
export function evaluateCoverage(contracts: readonly ContractInput[], onDate: string): CoverageResult {
  if (contracts.length === 0) {
    return {
      classification: 'MANUAL_VERIFICATION',
      contract: null,
      note: 'No warranty or AMC record exists for this system. Verify coverage manually.',
      approvalRequired: false,
    };
  }
  const active = contracts.filter((c) => isActiveOn(c, onDate));
  const warranties = active.filter((c) => c.contractType === 'WARRANTY');
  const amcs = active.filter((c) => c.contractType === 'AMC');

  if (warranties.length > 0) {
    const contract = warranties.reduce(latestEnd);
    const overlap = amcs.length > 0 ? ' An AMC is also active; warranty applied first.' : '';
    return {
      classification: 'UNDER_WARRANTY',
      contract,
      note: `Warranty valid until ${contract.endDate}.${overlap}`,
      approvalRequired: false,
    };
  }
  if (amcs.length > 0) {
    const contract = amcs.reduce(latestEnd);
    return { classification: 'UNDER_AMC', contract, note: `AMC valid until ${contract.endDate}.`, approvalRequired: false };
  }

  const lastEnded = contracts.filter((c) => c.endDate < onDate).reduce<ContractInput | null>(
    (acc, c) => (acc === null ? c : latestEnd(acc, c)),
    null,
  );
  const future = contracts.find((c) => c.startDate > onDate);
  const note = lastEnded
    ? `${lastEnded.contractType === 'AMC' ? 'AMC' : 'Warranty'} expired on ${lastEnded.endDate}. Chargeable service.`
    : future
      ? `Coverage starts on ${future.startDate}. Chargeable service until then.`
      : 'No active coverage. Chargeable service.';
  return { classification: 'PAID_SERVICE', contract: null, note, approvalRequired: true };
}
