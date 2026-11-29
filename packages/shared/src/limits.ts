/**
 * Hard limits the API enforces, shared so the web app can check the same
 * numbers before it sends a request.
 */
import { z } from 'zod';
import { DAY_MS, wibToMs } from './time';

/** Longest single live, overnight ones included. */
export const MAX_SESSION_MINUTES = 12 * 60;
/** How far into the past or the future a session may be scheduled. */
export const SESSION_WINDOW_DAYS = 400;
/** Hosts on one shop's roster, active or not (the plan limit counts active ones). */
export const MAX_HOSTS_PER_WORKSPACE = 200;
/** Sessions that may start in one WIB week, across every host. */
export const MAX_SESSIONS_PER_WEEK = 1_000;
/** GMV recorded for one session, in rupiah. */
export const MAX_SESSION_GMV = 10_000_000_000;
export const MAX_SESSION_ORDERS = 1_000_000;
export const MAX_SESSION_VIEWERS = 100_000_000;
/** Pay scheme ceilings, in rupiah. */
export const MAX_HOURLY_RATE = 10_000_000;
export const MAX_BONUS_OR_PENALTY = 1_000_000_000;

/**
 * WIB wall-clock input to instants. An end at or before the start runs past
 * midnight into the next day.
 */
export function sessionSpan(date: string, start: string, end: string) {
  const startsAt = wibToMs(date, start);
  let endsAt = wibToMs(date, end);
  if (endsAt <= startsAt) endsAt += DAY_MS;
  return { startsAt, endsAt };
}

/** Whether a session starts inside the schedulable window around `now`. */
export function inSessionWindow(startsAt: number, now = Date.now()) {
  return Math.abs(startsAt - now) <= SESSION_WINDOW_DAYS * DAY_MS;
}

/**
 * DELETE /api/account. `confirm` must equal the shop name (trimmed, any
 * case), or the account email when no shop was ever named.
 */
export const accountDeleteInput = z.object({
  confirm: z.string().trim().min(1).max(200),
});
export type AccountDeleteInput = z.infer<typeof accountDeleteInput>;

/** True when `typed` confirms deleting an account with this shop name or email. */
export function confirmsDeletion(typed: string, shopName: string | null, email: string) {
  const want = (shopName ?? email).trim().toLowerCase();
  return want.length > 0 && typed.trim().toLowerCase() === want;
}

/** Every `error` code the API returns in a JSON body. */
export const API_ERROR_CODES = [
  'invalid',
  'invalid_range',
  'invalid_month',
  'invalid_body',
  'unauthorized',
  'forbidden',
  'too_large',
  'no_workspace',
  'not_found',
  'host_limit',
  'host_name_taken',
  'too_many_hosts',
  'host_has_history',
  'host_not_found',
  'host_clash',
  'week_full',
  'plan_required',
  'confirm_mismatch',
  'checkout_closed',
  'checkout_failed',
  'too_many_orders',
  'bad_signature',
  'amount_mismatch',
  'status_unavailable',
  'rate_limited',
  'server_error',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];
