import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icons';

/** Accessible modal (Radix Dialog): focus trap, Esc to close, labelled title, short enter/exit motion. */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ba-overlay fixed inset-0 z-40 bg-navy/30 backdrop-blur-[2px]" />
        <DialogPrimitive.Content className="ba-pop glass-strong fixed left-1/2 top-1/2 z-50 flex max-h-[min(88vh,760px)] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-line/80 px-6 pb-4 pt-5">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-base font-semibold text-ink">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1 text-sm leading-5 text-muted">{description}</DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close className="ba-transition -mr-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-slate-900/5 hover:text-ink" aria-label="Close">
              <Icon name="close" className="size-4" />
            </DialogPrimitive.Close>
          </div>
          {children && <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white/70 px-6 py-5">{children}</div>}
          {footer && <div className="flex justify-end gap-2 border-t border-line/80 bg-surface-muted/80 px-6 py-3.5">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
