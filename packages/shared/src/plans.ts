/**
 * Plans are 30-day passes paid in rupiah through Midtrans (QRIS, GoPay,
 * virtual accounts, cards). Passes, not subscriptions: recurring charges on
 * Midtrans need the bank's approval per merchant, and a pass works for every
 * payment method on day one.
 */
export const PLAN_IDS = ['free', 'shop', 'studio'] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type PaidPlanId = Exclude<PlanId, 'free'>;

export type Plan = {
  id: PlanId;
  name: string;
  priceIdr: number;
  /** Active hosts the shop may keep on the roster. */
  hostLimit: number;
  /** Host payslip share links (the host opens theirs without an account). */
  payslipLinks: boolean;
  /** Commission tier ladders on a host's pay scheme. */
  tiers: boolean;
  /** The GMV-per-hour host ranking on the dashboard. */
  ranking: boolean;
  tagline: string;
  features: string[];
};

export const PASS_DAYS = 30;

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    priceIdr: 0,
    hostLimit: 2,
    payslipLinks: false,
    tiers: false,
    ranking: false,
    tagline: 'For shops just starting to sell live.',
    features: [
      '2 active hosts',
      'Weekly live schedule',
      'GMV logged per session',
      'Monthly pay worked out for you',
    ],
  },
  shop: {
    id: 'shop',
    name: 'Shop',
    priceIdr: 149_000,
    hostLimit: 10,
    payslipLinks: true,
    tiers: true,
    ranking: false,
    tagline: 'For brands with their own live team.',
    features: [
      '10 active hosts',
      'Everything in Free',
      'Tiered commission per host',
      'Payslip links for hosts',
      'CSV export for your books',
    ],
  },
  studio: {
    id: 'studio',
    name: 'Studio',
    priceIdr: 349_000,
    hostLimit: 40,
    payslipLinks: true,
    tiers: true,
    ranking: true,
    tagline: 'For agencies and studios running many accounts.',
    features: [
      '40 active hosts',
      'Everything in Shop',
      'Many shop accounts on one schedule',
      'Host ranking by GMV per hour',
      'Priority support on WhatsApp',
    ],
  },
};

export function isPaidPlan(id: string): id is PaidPlanId {
  return id === 'shop' || id === 'studio';
}

/** The plan in force: a paid plan counts only until its pass ends (then Free). */
export function effectivePlan(plan: PlanId, planUntil: number | null, now = Date.now()): PlanId {
  if (plan === 'free') return 'free';
  return planUntil !== null && planUntil > now ? plan : 'free';
}
