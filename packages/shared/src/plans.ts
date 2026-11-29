/**
 * Plans are 30-day passes paid in rupiah through Midtrans (QRIS, GoPay,
 * virtual accounts, cards). Passes, not subscriptions: recurring charges on
 * Midtrans need the bank's approval per merchant, and a pass works for every
 * payment method on day one.
 */
export const PLAN_IDS = ['gratis', 'toko', 'studio'] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type PaidPlanId = Exclude<PlanId, 'gratis'>;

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
  gratis: {
    id: 'gratis',
    name: 'Gratis',
    priceIdr: 0,
    hostLimit: 2,
    payslipLinks: false,
    tiers: false,
    ranking: false,
    tagline: 'Untuk toko yang baru mulai live.',
    features: [
      '2 host aktif',
      'Jadwal live mingguan',
      'Catat GMV per sesi',
      'Hitung gaji bulanan',
    ],
  },
  toko: {
    id: 'toko',
    name: 'Toko',
    priceIdr: 149_000,
    hostLimit: 10,
    payslipLinks: true,
    tiers: true,
    ranking: false,
    tagline: 'Untuk brand dengan tim live sendiri.',
    features: [
      '10 host aktif',
      'Semua fitur Gratis',
      'Komisi bertingkat per host',
      'Link slip gaji untuk host',
      'Ekspor CSV untuk pembukuan',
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
    tagline: 'Untuk agensi dan studio live banyak akun.',
    features: [
      '40 host aktif',
      'Semua fitur Toko',
      'Banyak akun toko dalam satu jadwal',
      'Peringkat GMV per jam antar host',
      'Bantuan prioritas lewat WhatsApp',
    ],
  },
};

export function isPaidPlan(id: string): id is PaidPlanId {
  return id === 'toko' || id === 'studio';
}

/** The plan in force: a paid plan counts only until its pass ends. */
export function effectivePlan(plan: PlanId, planUntil: number | null, now = Date.now()): PlanId {
  if (plan === 'gratis') return 'gratis';
  return planUntil !== null && planUntil > now ? plan : 'gratis';
}
