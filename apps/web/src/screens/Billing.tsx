import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { PLANS, formatDateId, formatRupiah, isPaidPlan, wibDate, type PaidPlanId, type PlanId } from '@hostroll/shared';
import { Button } from '../components/Button';
import { ErrorState, PageHead } from '../components/Chrome';
import { HeadSkeleton, Skeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { api, errorText } from '../lib/api';
import { useTitle } from '../lib/title';
import { PricingCards } from './Landing';

type Payment = {
  id: string;
  plan: PaidPlanId;
  amount: number;
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
  method: string | null;
  createdAt: number;
  paidAt: number | null;
};

type BillingData = {
  checkoutOpen: boolean;
  sandbox: boolean;
  devSettle: boolean;
  plan: PlanId;
  planUntil: number | null;
  payments: Payment[];
};

const STATUS: Record<Payment['status'], string> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  failed: 'Failed',
  expired: 'Expired',
  refunded: 'Refunded',
};

const STATUS_CHIP: Record<Payment['status'], string> = {
  pending: 'chip',
  paid: 'chip chip--ok',
  failed: 'chip chip--bad',
  expired: 'chip',
  refunded: 'chip',
};

function methodLabel(method: string | null) {
  if (!method) return null;
  if (method === 'simulated') return 'Test payment';
  return method.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export function Billing() {
  useTitle('Billing');
  const queryClient = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'warn' | 'error' } | null>(null);
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ['billing'],
    queryFn: () => api<BillingData>('/api/billing'),
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['billing'] });
    await queryClient.invalidateQueries({ queryKey: ['me'] });
  };

  // Back from Midtrans: ?order=<id>. Read its status once instead of waiting
  // for the notification.
  const order = params.get('order');
  const synced = useRef(false);
  useEffect(() => {
    if (!order || synced.current) return;
    synced.current = true;
    api<{ status: string }>(`/api/billing/sync/${encodeURIComponent(order)}`, { method: 'POST' })
      .then(async (r) => {
        setMessage(
          r.status === 'paid'
            ? { text: 'Payment received. Your plan is active now.', tone: 'ok' }
            : { text: 'We have not received the payment yet. The status below updates once it is paid.', tone: 'warn' },
        );
        await refresh();
      })
      .catch(() => setMessage({ text: 'We could not read the payment status yet. Reload in a moment.', tone: 'error' }));
    const next = new URLSearchParams(params);
    next.delete('order');
    setParams(next, { replace: true });
  }, [order]);

  const checkout = useMutation({
    mutationFn: (plan: PaidPlanId) =>
      api<{ orderId: string; redirectUrl: string; simulated: boolean }>('/api/billing/checkout', {
        method: 'POST',
        json: { plan },
      }),
    onSuccess: async (r) => {
      if (r.simulated) {
        await refresh();
        toast('Test order created. Mark it paid in the history below.');
        return;
      }
      window.location.assign(r.redirectUrl);
    },
    onError: (err) => setMessage({ text: errorText(err), tone: 'error' }),
  });
  const devSettle = useMutation({
    mutationFn: (id: string) => api(`/api/billing/dev/settle/${encodeURIComponent(id)}`, { method: 'POST' }),
    onSuccess: async () => {
      await refresh();
      toast('Test order marked paid. Your plan is active.');
    },
    onError: (err) => setMessage({ text: errorText(err), tone: 'error' }),
  });

  const pick = (plan: PaidPlanId) => {
    setMessage(null);
    checkout.mutate(plan);
  };

  // From the pricing page: /sign-up?plan=shop lands here with the plan picked.
  const wantedPlan = params.get('plan');

  if (isPending) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">Loading billing</span>
        <HeadSkeleton action={false} />
        <div className="mt-10 grid gap-4 lg:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card space-y-4 p-6">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <>
        <PageHead title="Billing" />
        <ErrorState message="Your billing details did not load." onRetry={() => refetch()} retrying={isFetching} />
      </>
    );
  }

  const current = PLANS[data.plan];
  const canPay = data.checkoutOpen || data.devSettle;
  return (
    <>
      <PageHead
        title="Billing"
        description={
          data.plan === 'free'
            ? `You are on the ${current.name} plan. Pick a plan to add more hosts and turn on payslip links.`
            : `Your ${current.name} plan is active until ${formatDateId(wibDate(data.planUntil ?? Date.now()))}.`
        }
      />
      {message ? (
        <p
          className={`notice mb-6 ${message.tone === 'warn' ? 'notice--warn' : message.tone === 'error' ? 'notice--error' : ''}`}
          role={message.tone === 'error' ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      ) : null}
      {!canPay ? <p className="notice notice--warn mb-6">Payments are not open yet. Paid plans will be available soon.</p> : null}
      {data.checkoutOpen && data.sandbox ? (
        <p className="notice notice--warn mb-6">Midtrans is in sandbox mode: these payments do not move real money.</p>
      ) : null}
      {wantedPlan && isPaidPlan(wantedPlan) && canPay ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-y border-border py-4">
          <p>
            You picked the {PLANS[wantedPlan].name} plan, {formatRupiah(PLANS[wantedPlan].priceIdr)} for 30 days.
          </p>
          <Button variant="primary" pending={checkout.isPending} onClick={() => pick(wantedPlan)}>
            Pay {formatRupiah(PLANS[wantedPlan].priceIdr)}
          </Button>
        </div>
      ) : null}
      <PricingCards
        current={data.plan}
        onPick={pick}
        disabled={!canPay || checkout.isPending}
        pendingPlan={checkout.isPending ? (checkout.variables ?? null) : null}
      />
      <p className="mt-4 max-w-[70ch] text-sm text-muted-foreground">
        Pay with QRIS, GoPay, ShopeePay, a bank virtual account or a card. Switching plans takes effect at once, and the 30
        days start again from the payment.
      </p>

      <section className="mt-12">
        <h2 className="section-title">Payment history</h2>
        {data.payments.length === 0 ? (
          <p className="mt-3 text-muted-foreground">No payments yet.</p>
        ) : (
          <>
            <ul className="row-list mt-4 sm:hidden">
              {data.payments.map((p) => (
                <li key={p.id} className="row-list__item flex-wrap">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {PLANS[p.plan].name} · {formatRupiah(p.amount)}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {formatDateId(wibDate(p.createdAt))}
                      {methodLabel(p.method) ? ` · ${methodLabel(p.method)}` : ''}
                    </span>
                  </span>
                  <span className={STATUS_CHIP[p.status]}>{STATUS[p.status]}</span>
                  {p.status === 'pending' && data.devSettle && !data.checkoutOpen ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-10 w-full"
                      pending={devSettle.isPending && devSettle.variables === p.id}
                      onClick={() => devSettle.mutate(p.id)}
                    >
                      Mark paid (test)
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="card mt-4 hidden overflow-x-auto sm:block">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Plan</th>
                    <th className="num">Amount</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {formatDateId(wibDate(p.createdAt))}
                        <div className="text-[13px] break-all text-muted-foreground">{p.id}</div>
                      </td>
                      <td>
                        {PLANS[p.plan].name}
                        {methodLabel(p.method) ? (
                          <div className="text-[13px] text-muted-foreground">{methodLabel(p.method)}</div>
                        ) : null}
                      </td>
                      <td className="num">{formatRupiah(p.amount)}</td>
                      <td>
                        <span className={STATUS_CHIP[p.status]}>{STATUS[p.status]}</span>
                      </td>
                      <td className="num">
                        {p.status === 'pending' && data.devSettle && !data.checkoutOpen ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-10"
                            pending={devSettle.isPending && devSettle.variables === p.id}
                            onClick={() => devSettle.mutate(p.id)}
                          >
                            Mark paid (test)
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
