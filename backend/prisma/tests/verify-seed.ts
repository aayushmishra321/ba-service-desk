// Cross-checks seeded data against the domain rules (state machine + SLA).
// Input: JSON produced by verify-seed.sh via psql. Run: node prisma/tests/verify-seed.ts <file>
import { readFileSync } from 'node:fs';
import { assertTransition } from '../../src/domain/complaintStatus.ts';
import { DEMO_SLA_TARGETS, computeSla } from '../../src/domain/sla.ts';
import type { ComplaintStatus, Priority, Role } from '../../src/domain/types.ts';

interface Row {
  id: string;
  reference: string;
  status: ComplaintStatus;
  priority: Priority;
  created_at: string;
  first_responded_at: string | null;
  resolved_at: string | null;
  sql_overdue: boolean;
  history: { from: ComplaintStatus | null; to: ComplaintStatus; role: Role; reason: string | null }[];
}

const rows: Row[] = JSON.parse(readFileSync(process.argv[2] as string, 'utf8'));
const now = new Date(process.argv[3] as string);
let failures = 0;
const fail = (msg: string) => {
  failures++;
  console.log(`FAIL  ${msg}`);
};

for (const r of rows) {
  const h = r.history;
  if (h[0]?.from !== null || h[0]?.to !== 'OPEN') fail(`${r.reference}: history must start with NULL -> OPEN`);
  for (let i = 1; i < h.length; i++) {
    const step = h[i]!;
    if (step.from !== h[i - 1]!.to) fail(`${r.reference}: history gap ${h[i - 1]!.to} then ${step.from}`);
    try {
      assertTransition(step.from as ComplaintStatus, step.to, step.role, step.reason);
    } catch (e) {
      fail(`${r.reference}: ${step.from} -> ${step.to} by ${step.role}: ${(e as Error).message}`);
    }
  }
  if (h.at(-1)?.to !== r.status) fail(`${r.reference}: last history status ${h.at(-1)?.to} != current ${r.status}`);
  const sla = computeSla(
    {
      status: r.status,
      createdAt: new Date(r.created_at),
      firstRespondedAt: r.first_responded_at ? new Date(r.first_responded_at) : null,
      resolvedAt: r.resolved_at ? new Date(r.resolved_at) : null,
    },
    DEMO_SLA_TARGETS[r.priority],
    now,
  );
  if (sla.overdue !== r.sql_overdue) fail(`${r.reference}: domain overdue=${sla.overdue} but SQL overdue filter=${r.sql_overdue}`);
}
const overdue = rows.filter((r) => r.sql_overdue).map((r) => `${r.reference}(${r.status},${r.priority})`);
console.log(`checked ${rows.length} complaints, ${rows.reduce((n, r) => n + r.history.length, 0)} history rows`);
console.log(`overdue (domain = SQL): ${overdue.join(', ') || 'none'}`);
console.log(failures === 0 ? 'seed verification: all checks passed' : `seed verification: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
