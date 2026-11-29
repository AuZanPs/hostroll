import { cn } from '../lib/cn';
import type { ReactNode } from 'react';

/** A flat placeholder block in the control fill. Pulses unless motion is reduced. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('skeleton block', className)} />;
}

function Busy({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** The page head: a title line and one line of description. */
export function HeadSkeleton({ action = true }: { action?: boolean }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between" aria-hidden="true">
      <div className="space-y-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      {action ? <Skeleton className="h-11 w-36" /> : null}
    </div>
  );
}

export function MetricsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={cn('grid gap-3 sm:grid-cols-2', count === 3 ? 'sm:grid-cols-3' : 'lg:grid-cols-4')} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card space-y-3 p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

export function RowsSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <ul className={cn('divide-y divide-[var(--line)] border-y border-border', className)} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex min-h-[56px] items-center justify-between gap-4 py-3">
          <Skeleton className="h-4 w-40 max-w-[50%]" />
          <Skeleton className="h-4 w-24" />
        </li>
      ))}
    </ul>
  );
}

/** A table's shape on wide screens, a list of rows on phones. */
export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="card overflow-hidden" aria-hidden="true">
      <div className="hidden border-b border-border px-3 py-3 sm:flex sm:gap-6">
        {Array.from({ length: cols }, (_, i) => (
          <Skeleton key={i} className={cn('h-4', i === 0 ? 'w-32' : 'w-20')} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-6 border-b border-border px-4 py-4 last:border-b-0 sm:px-3">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-36 max-w-full" />
            <Skeleton className="h-3 w-20" />
          </div>
          {Array.from({ length: cols - 1 }, (_, i) => (
            <Skeleton key={i} className={cn('h-4 w-20', i > 0 ? 'hidden sm:block' : '')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <Busy label="Loading overview">
      <HeadSkeleton />
      <MetricsSkeleton />
      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <div>
          <Skeleton className="h-6 w-40" />
          <RowsSkeleton className="mt-4" />
        </div>
        <div>
          <Skeleton className="h-6 w-56" />
          <RowsSkeleton className="mt-4" />
        </div>
      </div>
    </Busy>
  );
}

export function WeekSkeleton() {
  return (
    <Busy label="Loading schedule" className="week-grid">
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="day-col" aria-hidden="true">
          <div className="flex items-baseline justify-between">
            <Skeleton className="h-4 w-10" />
            <Skeleton className="h-4 w-5" />
          </div>
          {i % 3 !== 2 ? <Skeleton className="h-[72px] w-full rounded-[var(--radius-inner)]" /> : null}
          {i % 2 === 0 ? <Skeleton className="h-[72px] w-full rounded-[var(--radius-inner)]" /> : null}
        </div>
      ))}
    </Busy>
  );
}

export function TablePageSkeleton({ label, metrics = 0, cols = 5 }: { label: string; metrics?: number; cols?: number }) {
  return (
    <Busy label={label}>
      {metrics ? (
        <div className="mb-6">
          <MetricsSkeleton count={metrics} />
        </div>
      ) : null}
      <TableSkeleton cols={cols} />
    </Busy>
  );
}

export function ReceiptSkeleton() {
  return (
    <Busy label="Loading payslip">
      <div className="receipt space-y-3" aria-hidden="true">
        <Skeleton className="mx-auto h-4 w-32 bg-[rgb(0_0_0/0.06)]" />
        <Skeleton className="mx-auto h-3 w-24 bg-[rgb(0_0_0/0.06)]" />
        <div className="receipt__rule" />
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="flex justify-between gap-4">
            <Skeleton className="h-3.5 w-28 bg-[rgb(0_0_0/0.06)]" />
            <Skeleton className="h-3.5 w-20 bg-[rgb(0_0_0/0.06)]" />
          </div>
        ))}
        <div className="receipt__rule" />
        <div className="flex justify-between">
          <Skeleton className="h-5 w-16 bg-[rgb(0_0_0/0.06)]" />
          <Skeleton className="h-5 w-28 bg-[rgb(0_0_0/0.06)]" />
        </div>
      </div>
    </Busy>
  );
}
