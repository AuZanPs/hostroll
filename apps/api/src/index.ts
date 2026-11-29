/**
 * Sorot API: Hono on Cloudflare Workers.
 *
 *   /api/auth/*        Better Auth (email and password)
 *   /api/me            the owner and their shop; POST/PATCH /api/workspace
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
import { secureHeaders } from 'hono/secure-headers';
import { createDb } from './db';
import { createAuth, trustedOrigins } from './lib/auth';
import billing from './routes/billing';
import dashboard from './routes/dashboard';
import hosts from './routes/hosts';
import payroll from './routes/payroll';
import publicRoutes from './routes/public';
import sessions from './routes/sessions';
import workspace from './routes/workspace';
import type { AppContext } from './types';

const app = new Hono<AppContext>();

app.use('*', secureHeaders());
app.use('/api/*', async (c, next) =>
  cors({
    origin: trustedOrigins(c.env),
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
  if (c.req.method === 'POST' && c.env.AUTH_LIMIT) {
    const ip = c.req.header('cf-connecting-ip') ?? 'local';
    const { success } = await c.env.AUTH_LIMIT.limit({ key: ip });
    if (!success) return c.json({ error: 'rate_limited' }, 429);
  }
  return c.var.auth.handler(c.req.raw);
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
  console.error(JSON.stringify({ msg: 'unhandled', path: c.req.path, error: String(err) }));
  return c.json({ error: 'server_error' }, 500);
});

// Anything else is a page: hand it to the static assets (SPA fallback).
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export type AppType = typeof routes;
export default app;
