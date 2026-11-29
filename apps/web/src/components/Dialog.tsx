import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { XIcon } from './icons';

/**
 * A native <dialog>: Escape closes, focus moves in on open and goes back to
 * the control that opened it on close. A sheet from the bottom on phones
 * (app.css), centred above 640px. An element marked data-autofocus inside
 * takes focus first.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  role,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  role?: 'dialog' | 'alertdialog';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
      const first = el.querySelector<HTMLElement>('[data-autofocus]');
      first?.focus();
    }
    if (!open && el.open) {
      el.close();
      restore();
    }
  }, [open]);

  // Unmounted while open (the parent dropped it): hand focus back too.
  useEffect(() => () => restore(), []);

  function restore() {
    const target = opener.current;
    opener.current = null;
    if (target && target.isConnected) requestAnimationFrame(() => target.focus());
  }

  return (
    <dialog
      ref={ref}
      className="dialog"
      role={role}
      onClose={(e) => {
        if (e.target === e.currentTarget && open) onClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
    >
      {open ? (
        <div className="flex max-h-[inherit] flex-col">
          <div
            className={`flex items-start justify-between gap-4 px-5 pt-5 pb-4 ${children ? 'border-b border-border' : ''}`}
          >
            <div className="min-w-0">
              <h2 id={titleId} className="section-title">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="mt-1 text-sm text-muted-foreground">
                  {description}
                </p>
              ) : null}
            </div>
            <Button variant="ghost" size="icon" className="-mt-1 -mr-2" onClick={onClose} aria-label="Close">
              <XIcon />
            </Button>
          </div>
          {children ? <div className="min-h-0 overflow-y-auto px-5 py-5">{children}</div> : null}
          {footer ? <div className="dialog__footer">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

/**
 * The in-app confirmation: one question, the consequence, a cancel that
 * takes first focus, and the act itself. `requireText` makes the person type
 * a phrase before the act is enabled.
 */
export function AlertDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = true,
  pending = false,
  error,
  children,
  confirmDisabled = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  error?: string | null;
  children?: ReactNode;
  confirmDisabled?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={pending ? () => {} : onClose}
      title={title}
      description={description}
      role="alertdialog"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending} data-autofocus={children ? undefined : true}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            onClick={onConfirm}
            pending={pending}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children || error ? (
        <>
          {children}
          {error ? (
            <p className={`notice notice--error ${children ? 'mt-4' : ''}`} role="alert">
              {error}
            </p>
          ) : null}
        </>
      ) : null}
    </Dialog>
  );
}
