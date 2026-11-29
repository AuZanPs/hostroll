import { useEffect, useId, useState, type ReactNode } from 'react';
import { groupDigits, parseRupiah } from '../lib/format';
import { cn } from '../lib/cn';

/**
 * A label, the control, then either its error or its hint. The render prop
 * gets the control's id, the ids that describe it, and whether it is invalid,
 * so the control can carry aria-describedby and aria-invalid.
 */
export function Field({
  label,
  hint,
  error,
  children,
  className,
  optional,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (id: string, describedBy: string | undefined, invalid: boolean) => ReactNode;
  className?: string;
  optional?: boolean;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
        {optional ? <span className="font-normal text-muted-foreground"> (optional)</span> : null}
      </label>
      {children(id, describedBy, Boolean(error))}
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
      {hint && !error ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Move focus to the first control marked invalid inside a form. */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

/** A rupiah amount typed with grouping dots ("1.500.000"), held as an integer. */
export function RupiahInput({
  id,
  value,
  onChange,
  describedBy,
  invalid,
  placeholder = '0',
  onBlur,
}: {
  id: string;
  value: number;
  onChange: (n: number) => void;
  describedBy?: string;
  invalid?: boolean;
  placeholder?: string;
  onBlur?: () => void;
}) {
  const [text, setText] = useState(groupDigits(value));
  // Follow the value when it changes from outside (a row removed above this
  // one hands this input a different amount).
  useEffect(() => {
    if (parseRupiah(text) !== value) setText(groupDigits(value));
  }, [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[15px] text-muted-foreground">
        Rp
      </span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        className="control pl-10 tabular-nums"
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        placeholder={placeholder}
        value={text}
        onBlur={onBlur}
        onChange={(e) => {
          const n = parseRupiah(e.target.value);
          setText(groupDigits(n));
          onChange(n);
        }}
      />
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div className={cn('segmented', className)} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
