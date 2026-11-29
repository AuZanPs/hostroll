/**
 * Host pay, as Indonesian live-selling shops pay it: an hourly base for the
 * hours on air, a commission on the GMV the host sold, an attendance bonus
 * for a period with no missed shift, and a fixed cut for each no-show.
 *
 * Commission can be a ladder: the highest tier the period's GMV reaches sets
 * the rate for all of that GMV (the common "naik tier, semua GMV ikut naik"
 * scheme). With no tiers the host's flat rate applies.
 *
 * Pure and integer-only so the API, the payslip and the tests agree to the
 * rupiah.
 */
export type CommissionTier = {
  /** GMV in the period at which this tier starts, in rupiah. */
  minGmv: number;
  /** Rate in basis points: 100 = 1%. */
  bps: number;
};

export type PayScheme = {
  hourlyRate: number;
  commissionBps: number;
  tiers: CommissionTier[];
  attendanceBonus: number;
  noShowPenalty: number;
};

export type PaySession = {
  status: 'scheduled' | 'done' | 'no_show' | 'cancelled';
  startsAt: number;
  endsAt: number;
  gmv: number;
};

export type PayBreakdown = {
  doneSessions: number;
  noShows: number;
  minutes: number;
  gmv: number;
  basePay: number;
  appliedBps: number;
  commission: number;
  attendanceBonus: number;
  penalty: number;
  total: number;
};

export function commissionRate(scheme: Pick<PayScheme, 'commissionBps' | 'tiers'>, gmv: number) {
  const reached = scheme.tiers
    .filter((t) => gmv >= t.minGmv)
    .sort((a, b) => b.minGmv - a.minGmv)[0];
  return reached ? reached.bps : scheme.commissionBps;
}

export function computePay(scheme: PayScheme, sessions: PaySession[]): PayBreakdown {
  let minutes = 0;
  let gmv = 0;
  let doneSessions = 0;
  let noShows = 0;
  for (const s of sessions) {
    if (s.status === 'done') {
      doneSessions += 1;
      minutes += Math.max(0, Math.round((s.endsAt - s.startsAt) / 60_000));
      gmv += Math.max(0, Math.round(s.gmv));
    } else if (s.status === 'no_show') {
      noShows += 1;
    }
  }
  const basePay = Math.round((scheme.hourlyRate * minutes) / 60);
  const appliedBps = commissionRate(scheme, gmv);
  const commission = Math.floor((gmv * appliedBps) / 10_000);
  const attendanceBonus = doneSessions > 0 && noShows === 0 ? scheme.attendanceBonus : 0;
  const penalty = noShows * scheme.noShowPenalty;
  const total = Math.max(0, basePay + commission + attendanceBonus - penalty);
  return {
    doneSessions,
    noShows,
    minutes,
    gmv,
    basePay,
    appliedBps,
    commission,
    attendanceBonus,
    penalty,
    total,
  };
}

/** GMV per hour on air: the fairest way to compare hosts with different shifts. */
export function gmvPerHour(b: Pick<PayBreakdown, 'gmv' | 'minutes'>): number {
  return b.minutes === 0 ? 0 : Math.round((b.gmv * 60) / b.minutes);
}
