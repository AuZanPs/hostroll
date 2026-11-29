import { PLANS } from '@hostroll/shared';

/**
 * Every server call goes through `api()`. Same origin in production (the
 * Worker serves the app) and in dev (Vite proxies /api to wrangler dev), so
 * the session cookie always travels.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: { error?: string; [key: string]: unknown },
  ) {
    super(body.error ?? `http_${status}`);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(path, {
    credentials: 'include',
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, data as { error?: string });
  return data;
}

/** One sentence for the person, from an API error code. */
export function errorText(err: unknown): string {
  if (!(err instanceof ApiError)) return 'The connection dropped. Try again in a moment.';
  switch (err.body.error) {
    case 'host_limit':
      return `Your plan covers ${String(err.body.limit)} active hosts. Upgrade, or deactivate another host first.`;
    case 'host_clash':
      return 'This host already has a live session at that time.';
    case 'plan_required':
      return `This feature is on the ${PLANS.shop.name} and ${PLANS.studio.name} plans.`;
    case 'host_has_history':
      return 'This host already has sessions or payslips. Deactivate them instead, so their pay history stays.';
    case 'rate_limited':
      return 'Too many attempts. Wait a minute, then try again.';
    case 'checkout_closed':
      return 'Payments are not open yet. Try again later.';
    case 'host_name_taken':
      return 'You already have a host with this name. Use a different name.';
    case 'too_many_hosts':
      return `A shop can keep up to ${String(err.body.limit)} hosts. Delete ones you no longer need.`;
    case 'week_full':
      return `A week can hold up to ${String(err.body.limit)} sessions.`;
    case 'checkout_failed':
      return 'The payment page did not open. Try again in a moment.';
    case 'too_many_orders':
      return 'You have started several payments in a short time. Wait a few minutes, then try again.';
    case 'confirm_mismatch':
      return 'The shop name you typed does not match.';
    case 'not_found':
      return 'We could not find that. It may have been deleted.';
    case 'invalid': {
      const issues = err.body.issues as { message: string }[] | undefined;
      return issues?.[0]?.message ?? 'Check the form and try again.';
    }
    case 'unauthorized':
      return 'Your session has ended. Sign in again.';
    default:
      return 'Something went wrong on our side. Try again.';
  }
}
