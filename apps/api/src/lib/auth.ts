/**
 * Better Auth, built per request (Workers keep no state between requests).
 * Email and password only for the MVP; Google sign-in can be added with a
 * client id and secret.
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Db } from '../db';
import { schema } from '../db';
import type { Bindings } from '../types';

export function trustedOrigins(env: Pick<Bindings, 'CORS_ORIGINS' | 'BETTER_AUTH_URL'>) {
  const list = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return list.length > 0 ? list : [env.BETTER_AUTH_URL];
}

export function createAuth(db: Db, env: Bindings) {
  if (env.BETTER_AUTH_URL.startsWith('https://') && (env.BETTER_AUTH_SECRET ?? '').length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters on an https deployment.');
  }
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    trustedOrigins: trustedOrigins(env),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
