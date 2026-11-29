import { describe, expect, it } from 'vitest';
import {
  MAX_SESSION_MINUTES,
  accountDeleteInput,
  confirmsDeletion,
  inSessionWindow,
  sessionSpan,
} from './limits';
import { DAY_MS, wibToMs } from './time';

describe('sessionSpan', () => {
  it('keeps a same-day live on its day', () => {
    const { startsAt, endsAt } = sessionSpan('2026-12-01', '19:00', '21:30');
    expect(startsAt).toBe(wibToMs('2026-12-01', '19:00'));
    expect((endsAt - startsAt) / 60_000).toBe(150);
  });

  it('runs an end before the start past midnight', () => {
    const { startsAt, endsAt } = sessionSpan('2026-12-01', '22:00', '02:00');
    expect(endsAt).toBe(wibToMs('2026-12-02', '02:00'));
    expect((endsAt - startsAt) / 60_000).toBeLessThanOrEqual(MAX_SESSION_MINUTES);
  });

  it('makes 20:00 to 09:00 a 13 hour live, over the cap', () => {
    const { startsAt, endsAt } = sessionSpan('2026-12-01', '20:00', '09:00');
    expect((endsAt - startsAt) / 60_000).toBe(13 * 60);
  });
});

describe('inSessionWindow', () => {
  const now = wibToMs('2026-12-01');
  it('accepts 400 days either way and rejects further', () => {
    expect(inSessionWindow(now + 400 * DAY_MS, now)).toBe(true);
    expect(inSessionWindow(now - 400 * DAY_MS, now)).toBe(true);
    expect(inSessionWindow(now + 401 * DAY_MS, now)).toBe(false);
    expect(inSessionWindow(now - 401 * DAY_MS, now)).toBe(false);
  });
});

describe('confirmsDeletion', () => {
  it('matches the shop name trimmed and in any case', () => {
    expect(confirmsDeletion('  rara STORE ', 'Rara Store', 'a@b.co')).toBe(true);
    expect(confirmsDeletion('Rara Stor', 'Rara Store', 'a@b.co')).toBe(false);
  });
  it('falls back to the email with no shop', () => {
    expect(confirmsDeletion('A@B.co', null, 'a@b.co')).toBe(true);
    expect(confirmsDeletion('Rara Store', null, 'a@b.co')).toBe(false);
  });
  it('requires a non-empty confirm', () => {
    expect(accountDeleteInput.safeParse({ confirm: '   ' }).success).toBe(false);
    expect(accountDeleteInput.safeParse({}).success).toBe(false);
  });
});
