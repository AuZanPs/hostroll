import type { Db } from './db';
import type { Auth } from './lib/auth';

export type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_ENV: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ORIGINS?: string;
  /** Midtrans server key. Checkout opens only when it is set. */
  MIDTRANS_SERVER_KEY?: string;
  /** `true` uses the live Midtrans hosts; anything else, the sandbox. */
  MIDTRANS_IS_PRODUCTION?: string;
  /** "true" lets a production deploy take sandbox payments (staging tests only). */
  ALLOW_SANDBOX_CHECKOUT?: string;
  /** Per-IP limit on sign-in and sign-up (Workers rate limiting binding). */
  AUTH_LIMIT?: RateLimit;
  /** Per-IP limit on payslip share-link lookups and the Midtrans notification. */
  PUBLIC_LIMIT?: RateLimit;
};

export type SessionUser = { id: string; email: string; name: string | null };

export type AppContext = {
  Bindings: Bindings;
  Variables: {
    db: Db;
    auth: Auth;
    user: SessionUser;
    workspaceId: string;
  };
};
