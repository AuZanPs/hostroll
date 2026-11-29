import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  PLANS,
  formatBps,
  formatDuration,
  formatMonthId,
  formatRupiah,
  formatRupiahShort,
  wibDate,
  type PayrollRow,
} from '@hostroll/shared';
import { Button, ButtonLink, button } from '../components/Button';
import { Empty, ErrorState, PageHead } from '../components/Chrome';
import { Dialog } from '../components/Dialog';
import { PayslipReceipt } from '../components/Receipt';
import { ReceiptSkeleton, TablePageSkeleton } from '../components/Skeleton';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  LinkIcon,
  SlipIcon,
} from '../components/icons';
import { api, errorText } from '../lib/api';
import { useHosts, useMe } from '../lib/queries';
import { useTitle } from '../lib/title';

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const slipUrl = (token: string) => `${window.location.origin}/slip/${token}`;

export function Payroll() {
  useTitle('Payroll');
  const [params, setParams] = useSearchParams();
  const thisMonth = wibDate(Date.now()).slice(0, 7);
  const wanted = params.get('month') ?? '';
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(wanted) ? wanted : thisMonth;
  const me = useMe();
  const plan = PLANS[me.data?.workspace?.effectivePlan ?? 'free'];
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ['payroll', month],
    queryFn: () => api<{ rows: PayrollRow[] }>(`/api/payroll?month=${month}`).then((r) => r.rows),
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data?.find((r) => r.hostId === openId) ?? null;
  const total = data?.reduce((n, r) => n + r.breakdown.total, 0) ?? 0;
  const gmv = data?.reduce((n, r) => n + r.breakdown.gmv, 0) ?? 0;
  const isThisMonth = month === thisMonth;

  return (
    <>
      <PageHead
        title="Payroll"
        description="Worked out from every session with a recorded result."
        action={
          plan.id === 'free' ? (
            <Button variant="secondary" disabled title={`On the ${PLANS.shop.name} and ${PLANS.studio.name} plans`}>
              <DownloadIcon />
              Export CSV
            </Button>
          ) : (
            <a className={button({ variant: 'secondary' })} href={`/api/payroll/export.csv?month=${month}`} download>
              <DownloadIcon />
              Export CSV
            </a>
          )
        }
      />
      <div className="toolbar" role="group" aria-label="Month">
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="icon" aria-label="Previous month" onClick={() => setParams({ month: shiftMonth(month, -1) })}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="secondary" onClick={() => setParams({ month: thisMonth })} disabled={isThisMonth}>
            This month
          </Button>
          <Button variant="secondary" size="icon" aria-label="Next month" onClick={() => setParams({ month: shiftMonth(month, 1) })}>
            <ChevronRightIcon />
          </Button>
        </div>
        <p className="toolbar__range" aria-live="polite">
          {formatMonthId(month)}
        </p>
      </div>
      {plan.id === 'free' ? (
        <p className="mb-6 text-sm text-muted-foreground">
          Payslip links and CSV export are on the {PLANS.shop.name} plan.
        </p>
      ) : null}
      {isPending ? (
        <TablePageSkeleton label="Loading payroll" metrics={3} cols={7} />
      ) : isError ? (
        <ErrorState message="This month’s payroll did not load." onRetry={() => refetch()} retrying={isFetching} />
      ) : data.length === 0 ? (
        <Empty
          title="No active hosts or recorded sessions this month."
          action={
            <ButtonLink to="/app/schedule" variant="secondary">
              Open schedule
            </ButtonLink>
          }
        />
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <div className="card p-5">
              <div className="metric__label">Total pay</div>
              <div className="metric__value mt-1 text-gold">{formatRupiahShort(total)}</div>
              <div className="mt-1 text-sm text-muted-foreground tabular-nums">{formatRupiah(total)}</div>
            </div>
            <div className="card p-5">
              <div className="metric__label">GMV from lives</div>
              <div className="metric__value mt-1">{formatRupiahShort(gmv)}</div>
              <div className="mt-1 text-sm text-muted-foreground tabular-nums">{formatRupiah(gmv)}</div>
            </div>
            <div className="card p-5">
              <div className="metric__label">Host cost as share of GMV</div>
              <div className="metric__value mt-1">
                {gmv > 0 ? `${((total / gmv) * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })}%` : '–'}
              </div>
            </div>
          </div>

          <ul className="row-list sm:hidden">
            {data.map((r) => (
              <li key={r.hostId}>
                <button type="button" className="row-list__item" onClick={() => setOpenId(r.hostId)}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{r.hostName}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {formatDuration(r.breakdown.minutes)} · GMV {formatRupiahShort(r.breakdown.gmv)}
                      {r.breakdown.noShows ? ` · ${r.breakdown.noShows} no-show` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold">{formatRupiah(r.breakdown.total)}</span>
                    <span className="mt-0.5 flex items-center justify-end gap-1 text-[13px] text-muted-foreground">
                      {r.payslip ? <CheckIcon size={14} /> : null}
                      {r.payslip ? 'Issued' : 'Not issued'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="card hidden overflow-x-auto sm:block">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Host</th>
                  <th className="num">Hours live</th>
                  <th className="num">GMV</th>
                  <th className="num">Base</th>
                  <th className="num">Commission</th>
                  <th className="num">Bonus</th>
                  <th className="num">Deduction</th>
                  <th className="num">Total</th>
                  <th>Payslip</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.hostId}>
                    <td>
                      <div className="font-medium">{r.hostName}</div>
                      <div className="text-[13px] text-muted-foreground">
                        {r.breakdown.doneSessions} {r.breakdown.doneSessions === 1 ? 'session' : 'sessions'}
                        {r.breakdown.noShows ? ` · ${r.breakdown.noShows} no-show` : ''}
                      </div>
                    </td>
                    <td className="num">{formatDuration(r.breakdown.minutes)}</td>
                    <td className="num">{formatRupiah(r.breakdown.gmv)}</td>
                    <td className="num">{formatRupiah(r.breakdown.basePay)}</td>
                    <td className="num">
                      {formatRupiah(r.breakdown.commission)}
                      <div className="text-[13px] text-muted-foreground">{formatBps(r.breakdown.appliedBps)}</div>
                    </td>
                    <td className="num">{formatRupiah(r.breakdown.attendanceBonus)}</td>
                    <td className="num">{r.breakdown.penalty ? `-${formatRupiah(r.breakdown.penalty)}` : formatRupiah(0)}</td>
                    <td className="num font-semibold">{formatRupiah(r.breakdown.total)}</td>
                    <td>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="h-10"
                        onClick={() => setOpenId(r.hostId)}
                        aria-label={`${r.payslip ? 'View' : 'Create'} payslip for ${r.hostName}`}
                      >
                        <SlipIcon />
                        {r.payslip ? 'View' : 'Create'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {open ? (
        <SlipDialog
          row={open}
          month={month}
          canShare={plan.payslipLinks}
          shopName={me.data?.workspace?.name ?? ''}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </>
  );
}

function SlipDialog({
  row,
  month,
  canShare,
  shopName,
  onClose,
}: {
  row: PayrollRow;
  month: string;
  canShare: boolean;
  shopName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const hosts = useHosts();
  const host = hosts.data?.find((h) => h.id === row.hostId);
  const [token, setToken] = useState(row.payslip?.token ?? null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const changed = row.payslip !== null && row.payslip.total !== row.breakdown.total;
  const issue = useMutation({
    mutationFn: () =>
      api<{ payslip: { token: string } }>('/api/payroll/issue', { method: 'POST', json: { hostId: row.hostId, month } }),
    onSuccess: async (r) => {
      const first = token === null;
      setToken(r.payslip.token);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['payroll', month] });
      setNotice(first ? 'Payslip issued. The link is ready to share.' : 'Payslip updated. The link stays the same.');
    },
    onError: (err) => setError(errorText(err)),
  });
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Copy did not work here. Select the link and copy it by hand.');
    }
  };
  const message = token ? `Hi ${row.hostName}, here is your live payslip for ${formatMonthId(month)}: ${slipUrl(token)}` : '';
  const phone = host?.phone.replace(/\D/g, '').replace(/^0/, '62') ?? '';

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Payslip for ${row.hostName}`}
      description={formatMonthId(month)}
      footer={
        canShare ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button variant="primary" pending={issue.isPending} onClick={() => issue.mutate()}>
              <LinkIcon />
              {token ? (changed ? 'Update payslip' : 'Issue again') : 'Issue payslip'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <ButtonLink to="/app/billing" variant="primary">
              Get payslip links
            </ButtonLink>
          </>
        )
      }
    >
      <div className="rounded-[var(--radius-card)] bg-muted px-4 py-6">
        {host ? (
          <PayslipReceipt
            shopName={shopName}
            hostName={row.hostName}
            month={month}
            breakdown={row.breakdown}
            scheme={{
              hourlyRate: host.hourlyRate,
              commissionBps: host.commissionBps,
              tiers: host.tiers,
              attendanceBonus: host.attendanceBonus,
              noShowPenalty: host.noShowPenalty,
            }}
          />
        ) : (
          <ReceiptSkeleton />
        )}
      </div>
      {!canShare ? (
        <p className="mt-4 text-sm text-muted-foreground">
          On the {PLANS.shop.name} plan you can send each host a link to their own payslip.
        </p>
      ) : null}
      {changed ? (
        <p className="notice notice--warn mt-4">
          The numbers changed since this payslip was issued. Update it so the host sees the latest.
        </p>
      ) : null}
      {notice ? (
        <p className="notice mt-4 flex items-center gap-2" role="status">
          <CheckIcon size={18} className="shrink-0 text-success" />
          {notice}
        </p>
      ) : null}
      {token ? (
        <div className="mt-5 space-y-3">
          <p className="text-sm text-muted-foreground">
            The host opens this payslip without an account. The link stays the same each time you update it.
          </p>
          <div className="flex gap-2">
            <input
              className="control min-w-0 flex-1 text-sm"
              readOnly
              value={slipUrl(token)}
              aria-label="Payslip link"
              onFocus={(e) => e.target.select()}
            />
            <Button variant="secondary" onClick={() => copy(slipUrl(token))} aria-label={copied ? 'Payslip link copied' : 'Copy payslip link'}>
              {copied ? <CheckIcon /> : <CopyIcon />}
              <span className="hidden min-[400px]:inline">{copied ? 'Copied' : 'Copy'}</span>
            </Button>
            <span className="sr-only" aria-live="polite">
              {copied ? 'Payslip link copied.' : ''}
            </span>
          </div>
          <a
            className={button({ variant: 'secondary', block: true })}
            href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Send on WhatsApp
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      ) : null}
      {error ? (
        <p className="notice notice--error mt-4" role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
