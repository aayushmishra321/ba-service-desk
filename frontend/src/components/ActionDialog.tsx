import { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Alert, Button, FormField, Input, Select, Textarea } from '@/components/ui/primitives';
import { ApiError } from '@/lib/api';
import type { ActionDef } from '@/pages/complaintActions';

export type FormSpec = Pick<ActionDef, 'title' | 'description' | 'confirmLabel' | 'destructive' | 'fields'>;

type Values = Record<string, string | boolean>;

/** Renders an ActionDef as a confirmation/form dialog and runs it. */
export function ActionDialog({ action, onClose, onSubmit }: { action: FormSpec | null; onClose: () => void; onSubmit: (values: Values) => Promise<void> }) {
  const [values, setValues] = useState<Values>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  // Reset the form whenever a different action is opened.
  const [shown, setShown] = useState<FormSpec | null>(null);
  if (action !== shown) {
    setShown(action);
    if (action) {
      setValues(Object.fromEntries(action.fields.map((f) => [f.name, f.initial ?? (f.type === 'checkbox' ? false : '')])));
      setError(null);
    }
  }

  if (!action) return null;
  const visible = action.fields.filter((f) => !f.showIf || f.showIf(values));
  const missing = visible.some((f) => f.required && (values[f.name] === '' || values[f.name] === undefined));
  const fieldError = (name: string) => error?.fieldErrors.find((e) => e.field === name)?.message;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(values);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'ERROR', 'Unexpected error.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={action.title}
      description={action.description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Back
          </Button>
          <Button variant={action.destructive ? 'destructive' : 'default'} onClick={submit} disabled={busy || missing}>
            {busy ? 'Saving…' : action.confirmLabel}
          </Button>
        </>
      }
    >
      {error && (
        <Alert tone="red" title={error.status === 409 ? 'Changed by someone else' : undefined}>
          {error.message}
          {error.status === 409 && ' Close this dialog; the page will reload with the latest data.'}
        </Alert>
      )}
      {visible.map((f) => {
        const id = `f-${f.name}`;
        const val = values[f.name];
        const set = (v: string | boolean) => setValues((s) => ({ ...s, [f.name]: v }));
        if (f.type === 'checkbox') {
          return (
            <label key={f.name} className="flex items-center gap-2 text-sm">
              <input id={id} type="checkbox" checked={val === true} onChange={(e) => set(e.target.checked)} />
              {f.label}
            </label>
          );
        }
        return (
          <FormField key={f.name} label={`${f.label}${f.required ? ' *' : ''}`} htmlFor={id} hint={f.hint} error={fieldError(f.name)}>
            {f.type === 'textarea' ? (
              <Textarea id={id} rows={3} value={String(val ?? '')} onChange={(e) => set(e.target.value)} />
            ) : f.type === 'select' ? (
              <Select id={id} value={String(val ?? '')} onChange={(e) => set(e.target.value)}>
                <option value="">Select…</option>
                {f.options?.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                id={id}
                type={f.type === 'number' ? 'number' : f.type === 'datetime' ? 'datetime-local' : 'text'}
                min={f.type === 'number' ? 0 : undefined}
                value={String(val ?? '')}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </FormField>
        );
      })}
      {action.fields.length === 0 && !error && <p className="text-sm text-muted">Please confirm.</p>}
    </Dialog>
  );
}
