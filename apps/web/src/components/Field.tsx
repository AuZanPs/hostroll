import { useEffect, useId, useState, type ReactNode } from 'react';
import { groupDigits, parseRupiah } from '../lib/format';
import { cn } from '../lib/cn';

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children(id, hintId)}
      {error ? <p className="field-error">{error}</p> : hint ? <p id={hintId} className="field-hint">{hint}</p> : null}
    </div>
  );
}

/** A rupiah amount typed with grouping dots ("1.500.000"), held as an integer. */
export function RupiahInput({
  id,
  value,
  onChange,
  describedBy,
  placeholder = '0',
}: {
  id: string;
  value: number;
  onChange: (n: number) => void;
  describedBy?: string;
  placeholder?: string;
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
        placeholder={placeholder}
        value={text}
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
