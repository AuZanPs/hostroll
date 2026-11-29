import { Hono } from 'hono';
import { and, asc, eq } from 'drizzle-orm';
import type { Plan } from '@sorot/shared';
import { hostInput, type Host } from '@sorot/shared';
import { schema } from '../db';
import { activeHostCount, workspacePlan } from '../lib/plan';
import { requireUser, requireWorkspace } from '../lib/session';
import { body } from '../lib/validate';
import type { AppContext } from '../types';

const app = new Hono<AppContext>();
app.use('*', requireUser, requireWorkspace);

export function toHost(row: typeof schema.hosts.$inferSelect): Host {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    active: row.active,
    hourlyRate: row.hourlyRate,
    commissionBps: row.commissionBps,
    tiers: row.tiers,
    attendanceBonus: row.attendanceBonus,
    noShowPenalty: row.noShowPenalty,
    createdAt: row.createdAt,
  };
}

const sortTiers = <T extends { minGmv: number }>(tiers: T[]) =>
  [...tiers].sort((a, b) => a.minGmv - b.minGmv);

/** Tier ladders are a Toko and Studio feature; on Gratis a write keeps none. */
const allowedTiers = <T extends { minGmv: number }>(plan: Plan, tiers: T[]) =>
  plan.tiers ? sortTiers(tiers) : [];

app.get('/', async (c) => {
  const rows = await c.var.db
    .select()
    .from(schema.hosts)
    .where(eq(schema.hosts.workspaceId, c.var.workspaceId))
    .orderBy(asc(schema.hosts.name));
  return c.json({ hosts: rows.map(toHost) });
});

app.post('/', body(hostInput), async (c) => {
  const input = c.req.valid('json');
  const plan = await workspacePlan(c.var.db, c.var.workspaceId);
  if (input.active && (await activeHostCount(c.var.db, c.var.workspaceId)) >= plan.hostLimit) {
    return c.json({ error: 'host_limit', limit: plan.hostLimit, plan: plan.id }, 402);
  }
  const [row] = await c.var.db
    .insert(schema.hosts)
    .values({ ...input, tiers: allowedTiers(plan, input.tiers), workspaceId: c.var.workspaceId })
    .returning();
  return c.json({ host: toHost(row!) }, 201);
});

app.patch('/:id', body(hostInput), async (c) => {
  const id = c.req.param('id');
  const input = c.req.valid('json');
  const [current] = await c.var.db
    .select()
    .from(schema.hosts)
    .where(and(eq(schema.hosts.id, id), eq(schema.hosts.workspaceId, c.var.workspaceId)))
    .limit(1);
  if (!current) return c.json({ error: 'not_found' }, 404);
  const plan = await workspacePlan(c.var.db, c.var.workspaceId);
  // Only turning a host on counts against the limit, so a shop whose pass
  // lapsed can still edit the hosts it already has.
  if (
    input.active &&
    !current.active &&
    (await activeHostCount(c.var.db, c.var.workspaceId)) >= plan.hostLimit
  ) {
    return c.json({ error: 'host_limit', limit: plan.hostLimit, plan: plan.id }, 402);
  }
  // On Gratis the ladder cannot be changed, but one set on a paid plan stays.
  const tiers = plan.tiers ? sortTiers(input.tiers) : current.tiers;
  const [row] = await c.var.db
    .update(schema.hosts)
    .set({ ...input, tiers })
    .where(and(eq(schema.hosts.id, id), eq(schema.hosts.workspaceId, c.var.workspaceId)))
    .returning();
  if (!row) return c.json({ error: 'not_found' }, 404);
  return c.json({ host: toHost(row) });
});

/**
 * Delete only a host with no history. One with past sessions or payslips is
 * deactivated instead, so earlier months' pay and slip links stay intact.
 */
app.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const [used] = await c.var.db
    .select({ id: schema.liveSessions.id })
    .from(schema.liveSessions)
    .where(and(eq(schema.liveSessions.hostId, id), eq(schema.liveSessions.workspaceId, c.var.workspaceId)))
    .limit(1);
  const [slip] = await c.var.db
    .select({ id: schema.payslips.id })
    .from(schema.payslips)
    .where(and(eq(schema.payslips.hostId, id), eq(schema.payslips.workspaceId, c.var.workspaceId)))
    .limit(1);
  if (used || slip) return c.json({ error: 'host_has_history' }, 409);
  const [row] = await c.var.db
    .delete(schema.hosts)
    .where(
      and(eq(schema.hosts.id, c.req.param('id')), eq(schema.hosts.workspaceId, c.var.workspaceId)),
    )
    .returning({ id: schema.hosts.id });
  if (!row) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

export default app;
