import { useMemo, useState } from 'react';
import {
  computePay,
  formatBps,
  formatDuration,
  formatRupiah,
  PLANS,
  PLAN_IDS,
  type PaidPlanId,
  type PayScheme,
  type PaySession,
} from '@hostroll/shared';
import { Button, button, ButtonLink } from '../components/Button';
import { Segmented } from '../components/Field';
import { PayslipReceipt } from '../components/Receipt';
import {
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  LinkIcon,
  LiveIcon,
  PlusIcon,
  SlipIcon,
  WalletIcon,
} from '../components/icons';
import { useTitle } from '../lib/title';

const HOUR = 3_600_000;

const DEMO_SCHEME: PayScheme = {
  hourlyRate: 22_000,
  commissionBps: 100,
  tiers: [{ minGmv: 60_000_000, bps: 150 }],
  attendanceBonus: 500_000,
  noShowPenalty: 150_000,
};
const DEMO = computePay(
  DEMO_SCHEME,
  Array.from({ length: 22 }, (_, i) => ({ status: 'done' as const, startsAt: 0, endsAt: 4 * HOUR, gmv: 2_900_000 + i * 35_000 })),
);

/** The worked example: 20 four-hour sessions at Rp3.2 million each, with or without one missed shift. */
const EXAMPLE_DONE: PaySession[] = Array.from({ length: 20 }, () => ({
  status: 'done',
  startsAt: 0,
  endsAt: 4 * HOUR,
  gmv: 3_200_000,
}));
const EXAMPLE_NO_SHOW: PaySession = { status: 'no_show', startsAt: 0, endsAt: 4 * HOUR, gmv: 0 };

const STEPS = [
  {
    Icon: CalendarIcon,
    title: 'Build the weekly schedule',
    text: 'Put hosts on TikTok Shop, Shopee Live or Lazada slots. Hostroll refuses double bookings, and one tap copies this week into next week.',
  },
  {
    Icon: ChartIcon,
    title: 'Record every live',
    text: 'When a live ends, enter GMV, orders and viewers from Seller Center. Hosts who did not show up get marked, so nothing slips.',
  },
  {
    Icon: SlipIcon,
    title: 'Send the payslips',
    text: 'At month end, hourly base pay, tiered commission, attendance bonus and deductions are already worked out. Share each payslip link on WhatsApp.',
  },
];

const FEATURES = [
  { Icon: WalletIcon, title: 'Tiered commission', text: 'Reach a GMV tier and all of that month’s GMV moves to the new rate.' },
  { Icon: ClockIcon, title: 'Accurate live hours', text: 'Hours on air come from the schedule, including sessions past midnight.' },
  { Icon: LiveIcon, title: 'GMV per hour', text: 'Compare hosts fairly, whatever the length of their shifts.' },
  { Icon: LinkIcon, title: 'Payslips without accounts', text: 'Hosts open their own payslip from a link, with no sign-up.' },
  { Icon: DownloadIcon, title: 'CSV export', text: 'A payroll summary ready for your spreadsheet or accounting software.' },
  { Icon: CheckIcon, title: 'Pay with QRIS', text: 'Plans are paid per 30 days with QRIS, e-wallets or virtual accounts.' },
];

const FAQ = [
  {
    q: 'Does Hostroll connect directly to TikTok Shop or Shopee?',
    a: 'Not yet. For now you enter each session’s GMV from Seller Center, one number per live.',
  },
  {
    q: 'What if each of my hosts is paid differently?',
    a: 'Every host has their own scheme: hourly rate, commission percent, commission tiers, attendance bonus and no-show deduction.',
  },
  {
    q: 'How do hosts see their payslip?',
    a: 'You issue the payslip and send its link, for example on WhatsApp. The host opens it in a browser without an account.',
  },
  {
    q: 'Do plans renew automatically?',
    a: 'No. Plans are bought for 30 days at a time. When a plan ends, your shop goes back to the free plan and your data stays.',
  },
  {
    q: 'Can an agency with many brands use it?',
    a: `Yes. The ${PLANS.studio.name} plan holds ${PLANS.studio.hostLimit} hosts, and every session can carry the shop account or brand it runs on.`,
  },
  {
    q: 'Can I delete my account?',
    a: 'Yes, at any time from Settings. It removes your shop, hosts, schedule and payslips.',
  },
];

export function Landing() {
  useTitle(null);
  return (
    <main>
      <section className="hero">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-6 py-16 md:grid-cols-[1.1fr_0.9fr] md:px-11 md:py-24">
          <div>
            <p className="chip chip--live mb-6">
              <span className="live-dot" aria-hidden="true" />
              For shops that sell live
            </p>
            <h1 className="hero__title max-w-[16ch]">A tidy live host schedule. Pay that works itself out.</h1>
            <p className="mt-6 max-w-[52ch] text-[17px] text-[var(--on-hero-muted)]">
              Hostroll schedules your TikTok Shop and Shopee Live hosts, records GMV for every session, then works out base
              pay, commission, attendance bonus and deductions. The payslip is ready to send.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/sign-up" variant="brand" size="lg" className="rounded-full">
                Start free
              </ButtonLink>
              <a href="#how-it-works" className={button({ variant: 'hero', size: 'lg', class: 'rounded-full' })}>
                See how it works
              </a>
            </div>
            <p className="mt-4 text-sm text-[var(--on-hero-muted)]">
              Free for {PLANS.free.hostLimit} hosts. No card needed.
            </p>
          </div>
          <div className="py-2">
            <PayslipReceipt shopName="Sample Shop" hostName="Sample host" month="2026-11" breakdown={DEMO} scheme={DEMO_SCHEME} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 py-16 md:px-11 md:py-24">
        <h2 className="display max-w-[24ch]">Still running the schedule in a WhatsApp group and pay in a spreadsheet?</h2>
        <div className="mt-10 grid gap-8 md:grid-cols-3">
          {[
            ['Double bookings', 'One host is put on two accounts at the same hour, and nobody notices until the live starts.'],
            ['Commission mistakes', 'The spreadsheet formula changes every month, hosts complain, and admin recounts all night.'],
            ['Scattered GMV', 'Session numbers live in screenshots, so it is hard to tell which host earns the most.'],
          ].map(([title, text]) => (
            <div key={title} className="border-t border-border pt-5">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="border-y border-border bg-muted">
        <div className="mx-auto max-w-[1200px] px-6 py-16 md:px-11 md:py-24">
          <h2 className="display">Three steps, every week</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map(({ Icon, title, text }, i) => (
              <li key={title} className="border-t border-[var(--line-strong)] pt-5">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-[var(--radius-button)] bg-background shadow-[inset_0_0_0_1px_var(--line)]">
                    <Icon />
                  </span>
                  <span className="text-sm text-muted-foreground">Step {i + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <PayExample />

      <section className="border-t border-border">
        <div className="mx-auto max-w-[1200px] px-6 py-16 md:px-11 md:py-24">
          <h2 className="display max-w-[22ch]">Built for the way shops pay live hosts</h2>
          <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ Icon, title, text }) => (
              <div key={title}>
                <Icon />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="border-t border-border bg-muted">
        <div className="mx-auto max-w-[1200px] px-6 py-16 md:px-11 md:py-24">
          <h2 className="display">Pricing</h2>
          <p className="mt-3 max-w-[60ch] text-muted-foreground">
            Paid per 30 days in rupiah. Nothing renews by itself, so there are no surprise charges.
          </p>
          <PricingCards />
        </div>
      </section>

      <section id="faq" className="border-t border-border">
        <div className="mx-auto max-w-[860px] px-6 py-16 md:px-11 md:py-24">
          <h2 className="display">Questions</h2>
          <div className="faq mt-8 divide-y divide-[var(--line)] border-y border-border">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="py-1">
                <summary>
                  {q}
                  <PlusIcon size={20} className="faq__mark" />
                </summary>
                <p className="max-w-[65ch] pb-5 text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border">
        <div className="mx-auto max-w-[1200px] px-6 py-16 text-center md:px-11 md:py-24">
          <h2 className="display mx-auto max-w-[20ch]">Tonight’s live and month-end pay, in one place.</h2>
          <div className="mt-8 flex justify-center">
            <ButtonLink to="/sign-up" variant="primary" size="lg" className="rounded-full">
              Sign up free
            </ButtonLink>
          </div>
        </div>
      </section>
    </main>
  );
}

/** A worked month of pay, computed with the same function the payslips use. */
function PayExample() {
  const [missed, setMissed] = useState<'none' | 'one'>('none');
  const b = useMemo(
    () => computePay(DEMO_SCHEME, missed === 'one' ? [...EXAMPLE_DONE, EXAMPLE_NO_SHOW] : EXAMPLE_DONE),
    [missed],
  );
  const tier = DEMO_SCHEME.tiers[0]!;
  const lines: { label: string; detail: string; amount: string }[] = [
    {
      label: 'Base pay',
      detail: `${formatDuration(b.minutes)} live × ${formatRupiah(DEMO_SCHEME.hourlyRate)} per hour`,
      amount: formatRupiah(b.basePay),
    },
    {
      label: `Commission ${formatBps(b.appliedBps)}`,
      detail:
        b.gmv >= tier.minGmv
          ? `GMV ${formatRupiah(b.gmv)} passed the ${formatRupiah(tier.minGmv)} tier, so all of it earns ${formatBps(tier.bps)}`
          : `GMV ${formatRupiah(b.gmv)} at the flat ${formatBps(DEMO_SCHEME.commissionBps)}`,
      amount: formatRupiah(b.commission),
    },
    {
      label: 'Attendance bonus',
      detail: b.noShows === 0 ? 'Every session attended' : 'Lost this month after a no-show',
      amount: formatRupiah(b.attendanceBonus),
    },
  ];
  if (b.penalty > 0) {
    lines.push({
      label: 'No-show deduction',
      detail: `${b.noShows} × ${formatRupiah(DEMO_SCHEME.noShowPenalty)}`,
      amount: `-${formatRupiah(b.penalty)}`,
    });
  }
  return (
    <section id="example" className="mx-auto max-w-[1200px] px-6 py-16 md:px-11 md:py-24">
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div>
          <h2 className="display">A worked example</h2>
          <p className="mt-3 max-w-[52ch] text-muted-foreground">
            One host, one month: 20 lives of 4 hours, each selling {formatRupiah(EXAMPLE_DONE[0]!.gmv)}. This is the same
            calculation Hostroll runs for every payslip.
          </p>
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-6 text-sm">
            <div>
              <dt className="text-muted-foreground">Hourly rate</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{formatRupiah(DEMO_SCHEME.hourlyRate)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Commission</dt>
              <dd className="mt-0.5 font-medium tabular-nums">
                {formatBps(DEMO_SCHEME.commissionBps)}, {formatBps(tier.bps)} from {formatRupiah(tier.minGmv)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Attendance bonus</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{formatRupiah(DEMO_SCHEME.attendanceBonus)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">No-show deduction</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{formatRupiah(DEMO_SCHEME.noShowPenalty)}</dd>
            </div>
          </dl>
        </div>
        <div className="card p-5 sm:p-6">
          <Segmented
            label="Attendance in the example"
            value={missed}
            onChange={setMissed}
            className="flex w-full [&>button]:flex-1"
            options={[
              { value: 'none', label: 'Full attendance' },
              { value: 'one', label: 'One no-show' },
            ]}
          />
          <ul className="mt-6 divide-y divide-[var(--line)]" aria-live="polite">
            {lines.map((l) => (
              <li key={l.label} className="flex items-start justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <div className="font-medium">{l.label}</div>
                  <div className="mt-0.5 text-sm text-muted-foreground">{l.detail}</div>
                </div>
                <div className="shrink-0 font-medium tabular-nums">{l.amount}</div>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[var(--line-strong)] pt-4">
            <span className="font-semibold">Take-home for the month</span>
            <span className="text-2xl font-semibold tracking-tight text-gold tabular-nums">{formatRupiah(b.total)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PricingCards({
  current,
  onPick,
  pendingPlan,
  disabled,
}: {
  current?: string;
  onPick?: (plan: PaidPlanId) => void;
  pendingPlan?: PaidPlanId | null;
  disabled?: boolean;
}) {
  return (
    <div className="mt-10 grid gap-4 lg:grid-cols-3">
      {PLAN_IDS.map((id) => {
        const plan = PLANS[id];
        const featured = id === 'shop';
        const isCurrent = current === id;
        return (
          <div
            key={id}
            className={`card flex flex-col p-6 ${featured ? 'shadow-[inset_0_0_0_1.5px_var(--accent)]' : ''}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              {isCurrent ? (
                <span className="chip chip--ok">Your plan</span>
              ) : featured ? (
                <span className="chip">Most picked</span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>
            <p className="mt-6 flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-[32px] leading-none font-semibold tracking-tight tabular-nums">
                {formatRupiah(plan.priceIdr)}
              </span>
              <span className="text-muted-foreground">per 30 days</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 border-t border-border pt-6 text-[15px]">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckIcon size={18} className="mt-0.5 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              {onPick ? (
                id === 'free' ? (
                  <p className="flex min-h-11 items-center text-sm text-muted-foreground">
                    {isCurrent ? 'You are on this plan now.' : 'You return to this plan when a paid plan ends.'}
                  </p>
                ) : (
                  <Button
                    variant={featured ? 'primary' : 'secondary'}
                    block
                    disabled={disabled}
                    pending={pendingPlan === id}
                    onClick={() => onPick(id)}
                  >
                    {isCurrent ? `Extend ${plan.name}` : `Choose ${plan.name}`}
                  </Button>
                )
              ) : (
                <ButtonLink
                  to={id === 'free' ? '/sign-up' : `/sign-up?plan=${id}`}
                  variant={featured ? 'primary' : 'secondary'}
                  block
                >
                  {id === 'free' ? 'Start free' : `Try ${plan.name}`}
                </ButtonLink>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
