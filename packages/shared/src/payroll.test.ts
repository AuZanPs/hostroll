import { describe, expect, it } from 'vitest';
import { commissionRate, computePay, gmvPerHour, type PayScheme } from './payroll';
import { monthRange, weekStart, wibDate, wibTime, wibToMs } from './time';
import { effectivePlan } from './plans';

const scheme: PayScheme = {
  hourlyRate: 25_000,
  commissionBps: 100,
  tiers: [],
  attendanceBonus: 500_000,
  noShowPenalty: 100_000,
};
const at = (h: number) => wibToMs('2026-12-01', `${String(h).padStart(2, '0')}:00`);

describe('computePay', () => {
  it('pays hours, flat commission and the attendance bonus', () => {
    const b = computePay(scheme, [
      { status: 'done', startsAt: at(9), endsAt: at(13), gmv: 4_000_000 },
      { status: 'done', startsAt: at(19), endsAt: at(21), gmv: 2_500_000 },
    ]);
    expect(b.minutes).toBe(360);
    expect(b.basePay).toBe(150_000);
    expect(b.gmv).toBe(6_500_000);
    expect(b.commission).toBe(65_000);
    expect(b.attendanceBonus).toBe(500_000);
    expect(b.total).toBe(715_000);
  });

  it('drops the bonus and cuts pay for a no-show', () => {
    const b = computePay({ ...scheme, noShowPenalty: 30_000 }, [
      { status: 'done', startsAt: at(9), endsAt: at(11), gmv: 1_000_000 },
      { status: 'no_show', startsAt: at(19), endsAt: at(21), gmv: 0 },
      { status: 'cancelled', startsAt: at(14), endsAt: at(16), gmv: 0 },
      { status: 'scheduled', startsAt: at(16), endsAt: at(18), gmv: 0 },
    ]);
    expect(b.doneSessions).toBe(1);
    expect(b.noShows).toBe(1);
    expect(b.attendanceBonus).toBe(0);
    expect(b.penalty).toBe(30_000);
    expect(b.total).toBe(30_000);
  });

  it('never goes below zero', () => {
    const b = computePay(scheme, [
      { status: 'no_show', startsAt: at(9), endsAt: at(11), gmv: 0 },
      { status: 'no_show', startsAt: at(12), endsAt: at(14), gmv: 0 },
    ]);
    expect(b.total).toBe(0);
  });

  it('applies the highest tier reached to all GMV', () => {
    const tiered = { ...scheme, tiers: [{ minGmv: 50_000_000, bps: 200 }, { minGmv: 20_000_000, bps: 150 }] };
    expect(commissionRate(tiered, 10_000_000)).toBe(100);
    expect(commissionRate(tiered, 20_000_000)).toBe(150);
    expect(commissionRate(tiered, 75_000_000)).toBe(200);
    const b = computePay(tiered, [{ status: 'done', startsAt: at(9), endsAt: at(10), gmv: 30_000_000 }]);
    expect(b.commission).toBe(450_000);
  });

  it('reports GMV per hour on air', () => {
    expect(gmvPerHour({ gmv: 3_000_000, minutes: 90 })).toBe(2_000_000);
    expect(gmvPerHour({ gmv: 1, minutes: 0 })).toBe(0);
  });
});

describe('WIB time helpers', () => {
  it('round-trips wall clock time', () => {
    const ms = wibToMs('2026-12-31', '23:30');
    expect(wibDate(ms)).toBe('2026-12-31');
    expect(wibTime(ms)).toBe('23:30');
    expect(new Date(ms).toISOString()).toBe('2026-12-31T16:30:00.000Z');
  });
  it('finds Monday and month ends', () => {
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(monthRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
});

describe('effectivePlan', () => {
  it('falls back to Gratis once the pass ends', () => {
    expect(effectivePlan('toko', 2_000, 1_000)).toBe('toko');
    expect(effectivePlan('toko', 500, 1_000)).toBe('gratis');
    expect(effectivePlan('studio', null, 1_000)).toBe('gratis');
  });
});
