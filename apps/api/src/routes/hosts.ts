import { Hono } from 'hono';
import { and, asc, count, eq, ne, sql } from 'drizzle-orm';
import { MAX_HOSTS_PER_WORKSPACE, type Host, type Plan } from '@hostroll/shared';
import type { Db } from '../db';
import { schema } from '../db';
import { hostWrite, isHostNameConflict, normalizeName } from '../lib/limits';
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

/** Tier ladders are a Shop and Studio feature; on Free a write keeps none. */
const allowedTiers = <T extends { minGmv: number }>(plan: Plan, tiers: T[]) =>
  plan.tiers ? sortTiers(tiers) : [];

/** Another host in this shop already has this name (any case). */
async function nameTaken(db: Db, workspaceId: string, name: string, exceptId?: string) {
  const conditions = [
    eq(schema.hosts.workspaceId, workspaceId),
    sql`lower(${schema.hosts.name}) = lower(${name})`,
  ];
  if (exceptId) conditions.push(ne(schema.hosts.id, exceptId));
  const [row] = await db
    .select({ id: schema.hosts.id })
    .from(schema.hosts)
    .where(and(...conditions))
    .limit(1);
  return Boolean(row);
}

app.get('/', async (c) => {
  const rows = await c.var.db
    .select()
    .from(schema.hosts)
    .where(eq(schema.hosts.workspaceId, c.var.workspaceId))
    .orderBy(asc(sql`lower(${schema.hosts.name})`));
  return c.json({ hosts: rows.map(toHost) });
});

app.post('/', body(hostWrite), async (c) => {
  const input = { ...c.req.valid('json') };
  input.name = normalizeName(input.name);
  const [total] = await c.var.db
    .select({ n: count() })
    .from(schema.hosts)
    .where(eq(schema.hosts.workspaceId, c.var.workspaceId));
  if ((total?.n ?? 0) >= MAX_HOSTS_PER_WORKSPACE) {
    return c.json({ error: 'too_many_hosts', limit: MAX_HOSTS_PER_WORKSPACE }, 409);
  }
  if (await nameTaken(c.var.db, c.var.workspaceId, input.name)) {
    return c.json({ error: 'host_name_taken' }, 409);
  }
  const plan = await workspacePlan(c.var.db, c.var.workspaceId);
  if (input.active && (await activeHostCount(c.var.db, c.var.workspaceId)) >= plan.hostLimit) {
    return c.json({ error: 'host_limit', limit: plan.hostLimit, plan: plan.id }, 402);
  }
  try {
    const [row] = await c.var.db
      .insert(schema.hosts)
      .values({ ...input, tiers: allowedTiers(plan, input.tiers), workspaceId: c.var.workspaceId })
      .returning();
    return c.json({ host: toHost(row!) }, 201);
  } catch (err) {
    // Two creates with one name at the same moment: the index decides.
    if (isHostNameConflict(err)) return c.json({ error: 'host_name_taken' }, 409);
    throw err;
  }
});

app.patch('/:id', body(hostWrite), async (c) => {
  const id = c.req.param('id');
  const input = { ...c.req.valid('json') };
  input.name = normalizeName(input.name);
  const [current] = await c.var.db
    .select()
    .from(schema.hosts)
    .where(and(eq(schema.hosts.id, id), eq(schema.hosts.workspaceId, c.var.workspaceId)))
    .limit(1);
  if (!current) return c.json({ error: 'not_found' }, 404);
  if (await nameTaken(c.var.db, c.var.workspaceId, input.name, id)) {
    return c.json({ error: 'host_name_taken' }, 409);
  }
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
  // On Free the ladder cannot be changed, but one set on a paid plan stays.
  const tiers = plan.tiers ? sortTiers(input.tiers) : current.tiers;
  let row: typeof schema.hosts.$inferSelect | undefined;
  try {
    [row] = await c.var.db
      .update(schema.hosts)
      .set({ ...input, tiers })
      .where(and(eq(schema.hosts.id, id), eq(schema.hosts.workspaceId, c.var.workspaceId)))
      .returning();
  } catch (err) {
    if (isHostNameConflict(err)) return c.json({ error: 'host_name_taken' }, 409);
    throw err;
  }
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
      and(eq(schema.hosts.id, id), eq(schema.hosts.workspaceId, c.var.workspaceId)),
    )
    .returning({ id: schema.hosts.id });
  if (!row) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

export default app;
