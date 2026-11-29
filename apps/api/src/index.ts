/**
 * Hostroll API: Hono on Cloudflare Workers.
 *
 *   /api/auth/*        Better Auth (email and password)
 *   /api/me            the owner and their shop; POST/PATCH /api/workspace
 *   /api/account       DELETE: the owner's account and everything in it
 *   /api/hosts/*       the host roster and each host's pay scheme
 *   /api/sessions/*    the live schedule and each session's result
 *   /api/dashboard     this week at a glance
 *   /api/payroll/*     monthly pay, payslips, CSV export
 *   /api/billing/*     30-day passes through Midtrans, and its notification
 *   /api/public/*      a host's payslip by share link
 *
 * Every other path is the web app, served from the assets binding.
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { createDb } from './db';
import { createAuth, trustedOrigins } from './lib/auth';
import { clientIp, overLimit } from './lib/ratelimit';
import billing from './routes/billing';
import dashboard from './routes/dashboard';
import hosts from './routes/hosts';
import payroll from './routes/payroll';
import publicRoutes from './routes/public';
import sessions from './routes/sessions';
import workspace from './routes/workspace';
import type { AppContext } from './types';

const app = new Hono<AppContext>();

// The API answers JSON (and one CSV) only, so its pages load nothing and may
// not be framed; the SPA fallback below keeps the defaults.
const apiHeaders = secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  referrerPolicy: 'no-referrer',
});
const pageHeaders = secureHeaders();
app.use('*', (c, next) => (c.req.path.startsWith('/api/') ? apiHeaders(c, next) : pageHeaders(c, next)));

// Signed-in answers must never sit in a shared cache.
app.use('/api/*', async (c, next) => {
  await next();
  try {
    if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
  } catch {
    /* immutable headers on a passed-through response */
  }
});

app.use('/api/*', async (c, next) =>
  cors({
    // Only the configured origins get CORS headers; any other gets none.
    origin: (origin) => (trustedOrigins(c.env).includes(origin) ? origin : null),
    credentials: true,
    allowHeaders: ['Content-Type'],
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 600,
  })(c, next),
);
app.use('/api/*', async (c, next) => {
  const db = createDb(c.env.DB);
  c.set('db', db);
  c.set('auth', createAuth(db, c.env));
  await next();
});

app.get('/api/health', (c) => c.json({ ok: true }));
app.on(['GET', 'POST'], '/api/auth/*', async (c) => {
  // Better Auth's own limiter lives in one isolate's memory, so the per-IP
  // fence that counts across isolates is the Workers rate limiting binding.
  if (c.req.method === 'POST' && (await overLimit(c.env.AUTH_LIMIT, clientIp(c)))) {
    return c.json({ error: 'rate_limited' }, 429);
  }
  const res = await c.var.auth.handler(c.req.raw);
  // Better Auth's own 4xx bodies are fine to show; a 5xx may carry internals.
  if (res.status >= 500) {
    console.error(JSON.stringify({ msg: 'auth_error', path: c.req.path, status: res.status }));
    return c.json({ error: 'server_error' }, 500);
  }
  return res;
});

const routes = app
  .route('/api', workspace)
  .route('/api/hosts', hosts)
  .route('/api/sessions', sessions)
  .route('/api/dashboard', dashboard)
  .route('/api/payroll', payroll)
  .route('/api/billing', billing)
  .route('/api/public', publicRoutes);

app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
  // Malformed JSON and other request-level faults Hono raises itself.
  if (err instanceof HTTPException && err.status < 500) {
    const codes: Record<number, string> = {
      401: 'unauthorized',
      403: 'forbidden',
      404: 'not_found',
      413: 'too_large',
      429: 'rate_limited',
    };
    return c.json({ error: codes[err.status] ?? 'invalid' }, err.status);
  }
  console.error(JSON.stringify({ msg: 'unhandled', path: c.req.path, error: String(err) }));
  return c.json({ error: 'server_error' }, 500);
});

// Anything else is a page: hand it to the static assets (SPA fallback).
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export type AppType = typeof routes;
export default app;
