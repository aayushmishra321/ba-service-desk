import { useState } from 'react';
import { Link } from 'react-router';
import { ActionDialog, type FormSpec } from '@/components/ActionDialog';
import { Avatar, ErrorState, Loading, PageHeader, useToast } from '@/components/shared';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Select, Table, Td, Th } from '@/components/ui/primitives';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PRIORITY_LABEL } from '@/lib/format';
import type { Availability, Priority, Technician, User } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const AVAIL: [Availability, string][] = [
  ['AVAILABLE', 'Available'],
  ['ON_LEAVE', 'On leave'],
  ['OFF_DUTY', 'Off duty'],
];
const ROLES: [string, string][] = [
  ['ADMIN', 'Service manager (admin)'],
  ['COORDINATOR', 'Service coordinator'],
  ['TECHNICIAN', 'Technician'],
];
type Dialog = { spec: FormSpec; submit: (v: Record<string, string | boolean>) => Promise<unknown>; success: string } | null;
const s = (v: string | boolean | undefined) => (typeof v === 'string' ? v.trim() : '');
const PASSWORD_HINT = 'At least 10 characters with a letter and a number.';

export function TechniciansPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const techs = useApi<Technician[]>('/technicians');
  const users = useApi<(User & { isActive: boolean; createdAt: string })[]>(isAdmin ? '/users' : null);
  const sla = useApi<{ priority: Priority; responseMinutes: number; resolutionMinutes: number }[]>('/sla-targets');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  async function setAvailability(id: string, availability: string) {
    setSavingId(id);
    try {
      await api.patch(`/technicians/${id}/availability`, { availability });
      toast('Availability updated.');
      await techs.reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not update availability.', 'red');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Technicians & users"
        description="Availability controls who can be assigned. Workload counts assigned, in-progress and on-hold complaints."
        actions={
          isAdmin && (
            <Button
              icon="plus"
              onClick={() =>
                setDialog({
                  spec: {
                    title: 'Add user',
                    confirmLabel: 'Create user',
                    fields: [
                      { name: 'name', label: 'Full name', type: 'text', required: true },
                      { name: 'email', label: 'Email', type: 'text', required: true },
                      { name: 'role', label: 'Role', type: 'select', required: true, options: ROLES },
                      { name: 'password', label: 'Initial password', type: 'text', required: true, hint: PASSWORD_HINT },
                    ],
                  },
                  submit: (v) => api.post('/users', { name: s(v.name), email: s(v.email), role: v.role, password: s(v.password) }),
                  success: 'User created.',
                })
              }
            >
              Add user
            </Button>
          )
        }
      />

      <Card className="mb-4">
        <CardHeader title="Technicians" />
        {techs.loading && !techs.data ? (
          <Loading />
        ) : techs.error ? (
          <ErrorState error={techs.error} onRetry={techs.reload} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Availability</Th>
                <Th>Assigned</Th>
                <Th>In progress</Th>
                <Th>On hold</Th>
                <Th>Total active</Th>
              </tr>
            </thead>
            <tbody>
              {techs.data?.map((t) => (
                <tr key={t.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={t.name} src={t.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{t.name}</p>
                        <p className="truncate text-xs text-muted">{t.email}</p>
                        {t.isActive === false && <Badge tone="slate">Deactivated</Badge>}
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Select
                      aria-label={`Availability of ${t.name}`}
                      className={`h-9 w-40 ${t.availability === 'AVAILABLE' ? 'border-emerald-200 bg-emerald-50/60' : ''}`}
                      value={t.availability ?? 'AVAILABLE'}
                      disabled={savingId === t.id || t.isActive === false}
                      onChange={(e) => setAvailability(t.id, e.target.value)}
                    >
                      {AVAIL.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </Td>
                  <Td className="tabular">{t.workload.assigned}</Td>
                  <Td className="tabular">{t.workload.inProgress}</Td>
                  <Td className="tabular">{t.workload.onHold}</Td>
                  <Td>
                    <Link to={`/complaints?technicianId=${t.id}&status=ASSIGNED,IN_PROGRESS,ON_HOLD`} className="hover:underline" aria-label={`View ${t.name}'s active complaints`}>
                      <Badge tone={t.workload.total >= 5 ? 'amber' : 'slate'}>{t.workload.total}</Badge>
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {isAdmin && (
        <Card className="mb-4">
          <CardHeader title="All users" description="Deactivated users cannot sign in. Technicians with active work must be reassigned first." />
          {users.loading && !users.data ? (
            <Loading />
          ) : users.error ? (
            <ErrorState error={users.error} onRetry={users.reload} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Role</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {users.data?.map((u) => (
                  <tr key={u.id}>
                    <Td>
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-muted">{u.email}</p>
                    </Td>
                    <Td>{ROLES.find(([r]) => r === u.role)?.[1]}</Td>
                    <Td>{u.isActive ? <Badge tone="green" dot>Active</Badge> : <Badge tone="slate" dot>Deactivated</Badge>}</Td>
                    <Td className="space-x-2 whitespace-nowrap text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setDialog({
                            spec: {
                              title: `Edit ${u.name}`,
                              confirmLabel: 'Save',
                              fields: [
                                { name: 'name', label: 'Full name', type: 'text', required: true, initial: u.name },
                                { name: 'role', label: 'Role', type: 'select', required: true, initial: u.role, options: ROLES },
                                { name: 'isActive', label: 'Account active', type: 'checkbox', initial: u.isActive },
                              ],
                            },
                            submit: (v) => api.patch(`/users/${u.id}`, { name: s(v.name), role: v.role, isActive: v.isActive === true }),
                            success: 'User updated.',
                          })
                        }
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setDialog({
                            spec: {
                              title: `Reset password for ${u.name}`,
                              description: 'Share the new password with the user through a secure channel.',
                              confirmLabel: 'Reset password',
                              fields: [{ name: 'password', label: 'New password', type: 'text', required: true, hint: PASSWORD_HINT }],
                            },
                            submit: (v) => api.post(`/users/${u.id}/reset-password`, { password: s(v.password) }),
                            success: 'Password reset.',
                          })
                        }
                      >
                        Reset password
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      <Card>
        <CardHeader title="SLA targets" description="Used for overdue alerts." />
        <CardBody className="space-y-3">
          <Alert>These are demonstration values (assumption), not Beyond Alliance policy.</Alert>
          {sla.data && (
            <Table>
              <thead>
                <tr>
                  <Th>Priority</Th>
                  <Th>Response target</Th>
                  <Th>Resolution target</Th>
                  {isAdmin && <Th />}
                </tr>
              </thead>
              <tbody>
                {sla.data.map((t) => (
                  <tr key={t.priority}>
                    <Td>{PRIORITY_LABEL[t.priority]}</Td>
                    <Td>{t.responseMinutes / 60} h</Td>
                    <Td>{t.resolutionMinutes / 60} h</Td>
                    {isAdmin && (
                      <Td className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setDialog({
                              spec: {
                                title: `SLA target — ${PRIORITY_LABEL[t.priority]}`,
                                confirmLabel: 'Save',
                                fields: [
                                  { name: 'response', label: 'Response target (hours)', type: 'number', required: true, initial: String(t.responseMinutes / 60) },
                                  { name: 'resolution', label: 'Resolution target (hours)', type: 'number', required: true, initial: String(t.resolutionMinutes / 60) },
                                ],
                              },
                              submit: (v) =>
                                api.put(`/sla-targets/${t.priority}`, {
                                  responseMinutes: Math.round(Number(v.response) * 60),
                                  resolutionMinutes: Math.round(Number(v.resolution) * 60),
                                }),
                              success: 'SLA target updated.',
                            })
                          }
                        >
                          Edit
                        </Button>
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>

      <ActionDialog
        action={dialog?.spec ?? null}
        onClose={() => setDialog(null)}
        onSubmit={async (v) => {
          if (!dialog) return;
          await dialog.submit(v);
          toast(dialog.success);
          setDialog(null);
          await Promise.all([techs.reload(), users.reload(), sla.reload()]);
        }}
      />
    </>
  );
}
