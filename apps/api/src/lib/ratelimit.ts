import type { Context } from 'hono';
import type { AppContext } from '../types';

export const clientIp = (c: Context<AppContext>) => c.req.header('cf-connecting-ip') ?? 'local';

/**
 * True when the caller is over the limit. A missing binding (tests, a deploy
 * without it) or a limiter that errors lets the request through: the fence is
 * a brake on abuse, not a reason to drop real traffic.
 */
export async function overLimit(binding: RateLimit | undefined, key: string): Promise<boolean> {
  if (!binding) return false;
  try {
    const { success } = await binding.limit({ key });
    return !success;
  } catch {
    return false;
  }
}
