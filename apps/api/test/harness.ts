/**
 * Runs the real Hono app against a real local D1 (miniflare, in memory),
 * with every migration in drizzle/ applied, the way `wrangler dev` would.
 */
import { getPlatformProxy } from 'wrangler';
import app from '../src/index';
import type { Bindings } from '../src/types';

const migrations = import.meta.glob<string>('../drizzle/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const ORIGIN = 'http://localhost:8787';

export async function startApi(overrides: Partial<Bindings> = {}) {
  const proxy = await getPlatformProxy<Bindings>({
    configPath: new URL('./wrangler.test.toml', import.meta.url).pathname,
    persist: false,
  });
  const db = proxy.env.DB;
  for (const file of Object.keys(migrations).sort()) {
    for (const stmt of migrations[file]!.split('--> statement-breakpoint')) {
      if (stmt.trim()) await db.prepare(stmt).run();
    }
  }
  const env: Bindings = {
    DB: db,
    ASSETS: { fetch: async () => new Response('page', { status: 200 }) } as unknown as Fetcher,
    APP_ENV: 'development',
    BETTER_AUTH_URL: ORIGIN,
    BETTER_AUTH_SECRET: 'test-secret-0123456789abcdef0123456789',
    CORS_ORIGINS: `http://localhost:5173,${ORIGIN}`,
    MIDTRANS_IS_PRODUCTION: 'false',
    MIDTRANS_SERVER_KEY: '',
    ...overrides,
  };
  return { env, db, ctx: proxy.ctx, dispose: () => proxy.dispose() };
}

export type Api = Awaited<ReturnType<typeof startApi>>;

export type Reply<T = any> = { status: number; json: T; headers: Headers; text: string };

/** One browser: keeps the cookies Better Auth sets, like a real client. */
export function client(api: Api, envOverrides: Partial<Bindings> = {}) {
  const jar = new Map<string, string>();
  async function call<T = any>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply<T>> {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const init: RequestInit = {
      method,
      headers: {
        origin: ORIGIN,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
    };
    if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
    const res = await app.fetch(new Request(`${ORIGIN}${path}`, init), { ...api.env, ...envOverrides }, api.ctx);
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';');
      const eq = pair!.indexOf('=');
      const name = pair!.slice(0, eq).trim();
      const value = pair!.slice(eq + 1).trim();
      const expired = attrs.some((a) => /max-age=0\b/i.test(a.trim())) || value === '';
      if (expired) jar.delete(name);
      else jar.set(name, value);
    }
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, json, headers: res.headers, text };
  }
  return {
    jar,
    get: <T = any>(p: string, h?: Record<string, string>) => call<T>('GET', p, undefined, h),
    post: <T = any>(p: string, b?: unknown, h?: Record<string, string>) => call<T>('POST', p, b ?? {}, h),
    patch: <T = any>(p: string, b?: unknown) => call<T>('PATCH', p, b ?? {}),
    del: <T = any>(p: string, b?: unknown) => call<T>('DELETE', p, b),
    raw: call,
    async signUp(email: string, password = 'rahasia-123') {
      const r = await call('POST', '/api/auth/sign-up/email', { email, password, name: email.split('@')[0] });
      if (r.status !== 200) throw new Error(`sign-up ${r.status}: ${r.text}`);
      return r;
    },
  };
}
