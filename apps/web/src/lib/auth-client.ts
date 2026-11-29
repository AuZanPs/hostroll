import { createAuthClient } from 'better-auth/react';

const authClient = createAuthClient({
  baseURL: typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
  basePath: '/api/auth',
});

export const { signIn, signUp, signOut, useSession } = authClient;

/** Only same-origin paths, so a crafted link cannot send anyone off-site. */
export function safeNext(raw: string | null): string {
  return raw && /^\/(?![/\\])/.test(raw) ? raw : '/app';
}
