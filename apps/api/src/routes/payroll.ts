import { Hono } from 'hono';
import { and, eq, gt, lt } from 'drizzle-orm';
import { z } from 'zod';
import { addDays, computePay, monthParam, monthRange, wibToMs } from '@hostroll/shared';
import { schema } from '../db';
import { randomToken } from '../lib/crypto';
import { csvField, payrollFor, schemeOf } from '../lib/payroll';
import { workspacePlan } from '../lib/plan';
import { requireUser, requireWorkspace } from '../lib/session';
import { body } from '../lib/validate';
import type { AppContext } from '../types';

const app = new Hono<AppContext>();
app.use('*', requireUser, requireWorkspace);

app.get('/', async (c) => {
  const month = monthParam.safeParse(c.req.query('month'));
  if (!month.success) return c.json({ error: 'invalid_month' }, 400);
  const rows = await payrollFor(c.var.db, c.var.workspaceId, month.data);
  return c.json({ month: month.data, rows });
});

app.get('/export.csv', async (c) => {
  const month = monthParam.safeParse(c.req.query('month'));
  if (!month.success) return c.json({ error: 'invalid_month' }, 400);
  const plan = await workspacePlan(c.var.db, c.var.workspaceId);
  if (plan.id === 'free') return c.json({ error: 'plan_required', plan: 'shop' }, 402);
  const rows = await payrollFor(c.var.db, c.var.workspaceId, month.data);
  const header = [
    'host',
    'sessions_done',
    'no_shows',
    'live_minutes',
    'gmv',
    'base_pay',
    'commission_percent',
    'commission',
    'attendance_bonus',
    'penalty',
    'total',
  ];
  const lines = rows.map((r) =>
    [
      r.hostName,
      r.breakdown.doneSessions,
      r.breakdown.noShows,
      r.breakdown.minutes,
      r.breakdown.gmv,
      r.breakdown.basePay,
      (r.breakdown.appliedBps / 100).toFixed(2),
      r.breakdown.commission,
      r.breakdown.attendanceBonus,
      r.breakdown.penalty,
      r.breakdown.total,
    ]
      .map(csvField)
      .join(','),
  );
  return new Response(`﻿${[header.join(','), ...lines].join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename="host-payroll-${month.data}.csv"`,
    },
  });
});

/**
 * Issue (or re-issue) one host's payslip for a month: freezes the figures and
 * returns a share link the host opens without an account. Re-issuing keeps
 * the same link, so a corrected slip reaches the host at the same address.
 */
app.post('/issue', body(z.object({ hostId: z.string().min(1), month: monthParam })), async (c) => {
  const { hostId, month } = c.req.valid('json');
  const plan = await workspacePlan(c.var.db, c.var.workspaceId);
  if (!plan.payslipLinks) return c.json({ error: 'plan_required', plan: 'shop' }, 402);
  const [host] = await c.var.db
    .select()
    .from(schema.hosts)
    .where(and(eq(schema.hosts.id, hostId), eq(schema.hosts.workspaceId, c.var.workspaceId)))
    .limit(1);
  if (!host) return c.json({ error: 'not_found' }, 404);
  const { start, end } = monthRange(month);
  const sessions = await c.var.db
    .select()
    .from(schema.liveSessions)
    .where(
      and(
        eq(schema.liveSessions.workspaceId, c.var.workspaceId),
        eq(schema.liveSessions.hostId, hostId),
        gt(schema.liveSessions.startsAt, wibToMs(start) - 1),
        lt(schema.liveSessions.startsAt, wibToMs(addDays(end, 1))),
      ),
    );
  const scheme = schemeOf(host);
  const breakdown = computePay(scheme, sessions);
  const [slip] = await c.var.db
    .insert(schema.payslips)
    .values({
      workspaceId: c.var.workspaceId,
      hostId,
      hostName: host.name,
      month,
      scheme,
      breakdown,
      total: breakdown.total,
      token: randomToken(),
    })
    .onConflictDoUpdate({
      target: [schema.payslips.hostId, schema.payslips.month],
      set: { hostName: host.name, scheme, breakdown, total: breakdown.total, issuedAt: Date.now() },
    })
    .returning();
  return c.json({ payslip: { id: slip!.id, token: slip!.token, total: slip!.total } });
});

export default app;
