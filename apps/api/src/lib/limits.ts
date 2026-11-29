/**
 * The shared input schemas, tightened with the limits only the server can
 * check (today's date) or that guard pay arithmetic (rupiah ceilings).
 */
import { z } from 'zod';
import {
  MAX_BONUS_OR_PENALTY,
  MAX_HOURLY_RATE,
  MAX_SESSION_GMV,
  MAX_SESSION_MINUTES,
  MAX_SESSION_ORDERS,
  MAX_SESSION_VIEWERS,
  day,
  hostInput,
  inSessionWindow,
  sessionInput,
  sessionResultInput,
  sessionSpan,
} from '@hostroll/shared';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Collapse inner whitespace so "Rara  Putri" and "Rara Putri" are one name. */
export const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ');

export const hostWrite = hostInput.extend({
  hourlyRate: z.number().int().min(0).max(MAX_HOURLY_RATE),
  attendanceBonus: z.number().int().min(0).max(MAX_BONUS_OR_PENALTY).default(0),
  noShowPenalty: z.number().int().min(0).max(MAX_BONUS_OR_PENALTY).default(0),
});

export const sessionWrite = sessionInput.superRefine((v, ctx) => {
  if (!DAY_RE.test(v.date) || !CLOCK_RE.test(v.start) || !CLOCK_RE.test(v.end)) return;
  const { startsAt, endsAt } = sessionSpan(v.date, v.start, v.end);
  if (endsAt - startsAt > MAX_SESSION_MINUTES * 60_000) {
    ctx.addIssue({
      code: 'custom',
      path: ['end'],
      message: `A live can run at most ${MAX_SESSION_MINUTES / 60} hours`,
    });
  }
  if (!inSessionWindow(startsAt)) {
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'Date is too far from today' });
  }
});

export const sessionResultWrite = sessionResultInput.extend({
  gmv: z.number().int().min(0).max(MAX_SESSION_GMV).default(0),
  orders: z.number().int().min(0).max(MAX_SESSION_ORDERS).default(0),
  viewers: z.number().int().min(0).max(MAX_SESSION_VIEWERS).default(0),
});

export const weekInput = z.object({ weekStart: day });

/** True when a D1 error is a unique-index violation on the host name. */
export function isHostNameConflict(err: unknown): boolean {
  const text = [err, (err as { cause?: unknown } | null)?.cause]
    .map((e) => (e instanceof Error ? e.message : String(e ?? '')))
    .join(' ');
  return /UNIQUE constraint failed/i.test(text) && /hosts_workspace_name_idx|hosts\.name/i.test(text);
}
