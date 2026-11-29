import { Hono } from 'hono';
import { and, asc, count, eq, getTableColumns, gt, lt, ne } from 'drizzle-orm';
import { z } from 'zod';
import {
  DAY_MS,
  MAX_SESSIONS_PER_WEEK,
  addDays,
  day,
  inSessionWindow,
  sessionSpan,
  weekStart,
  wibDate,
  wibToMs,
  type LiveSession,
  type SessionInput,
} from '@hostroll/shared';
import type { Db } from '../db';
import { schema } from '../db';
import { sessionResultWrite, sessionWrite, weekInput } from '../lib/limits';
import { requireUser, requireWorkspace } from '../lib/session';
import { body } from '../lib/validate';
import type { AppContext } from '../types';

const app = new Hono<AppContext>();
app.use('*', requireUser, requireWorkspace);

export function toSession(row: typeof schema.liveSessions.$inferSelect): LiveSession {
  return {
    id: row.id,
    hostId: row.hostId,
    platform: row.platform,
    channel: row.channel,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status,
    gmv: row.gmv,
    orders: row.orders,
    viewers: row.viewers,
    notes: row.notes,
  };
}

const span = (input: Pick<SessionInput, 'date' | 'start' | 'end'>) =>
  sessionSpan(input.date, input.start, input.end);

/** The Monday-to-Sunday WIB week an instant falls in, as instants. */
function weekOf(ms: number) {
  const from = wibToMs(weekStart(wibDate(ms)));
  return { from, to: from + 7 * DAY_MS };
}

/** Live (not cancelled) sessions that start in the week holding `startsAt`. */
async function weekLoad(db: Db, workspaceId: string, startsAt: number, exceptId?: string) {
  const { from, to } = weekOf(startsAt);
  const conditions = [
    eq(schema.liveSessions.workspaceId, workspaceId),
    ne(schema.liveSessions.status, 'cancelled'),
    gt(schema.liveSessions.startsAt, from - 1),
    lt(schema.liveSessions.startsAt, to),
  ];
  if (exceptId) conditions.push(ne(schema.liveSessions.id, exceptId));
  const [row] = await db
    .select({ n: count() })
    .from(schema.liveSessions)
    .where(and(...conditions));
  return row?.n ?? 0;
}

async function hostBelongs(db: Db, workspaceId: string, hostId: string | null) {
  if (hostId === null) return true;
  const [row] = await db
    .select({ id: schema.hosts.id })
    .from(schema.hosts)
    .where(and(eq(schema.hosts.id, hostId), eq(schema.hosts.workspaceId, workspaceId)))
    .limit(1);
  return Boolean(row);
}

/** A host cannot be on two lives at once; a cancelled slot does not count. */
async function findClash(
  db: Db,
  workspaceId: string,
  hostId: string | null,
  startsAt: number,
  endsAt: number,
  exceptId?: string,
) {
  if (hostId === null) return null;
  const conditions = [
    eq(schema.liveSessions.workspaceId, workspaceId),
    eq(schema.liveSessions.hostId, hostId),
    ne(schema.liveSessions.status, 'cancelled'),
    lt(schema.liveSessions.startsAt, endsAt),
    gt(schema.liveSessions.endsAt, startsAt),
  ];
  if (exceptId) conditions.push(ne(schema.liveSessions.id, exceptId));
  const [clash] = await db
    .select()
    .from(schema.liveSessions)
    .where(and(...conditions))
    .limit(1);
  return clash ? toSession(clash) : null;
}

const range = z.object({ from: day, to: day });

/** Sessions that start between `from` and `to` (both WIB days, inclusive). */
app.get('/', async (c) => {
  const parsed = range.safeParse({ from: c.req.query('from'), to: c.req.query('to') });
  if (!parsed.success) return c.json({ error: 'invalid_range' }, 400);
  const from = wibToMs(parsed.data.from);
  const to = wibToMs(addDays(parsed.data.to, 1));
  if (to <= from || to - from > 62 * DAY_MS) return c.json({ error: 'invalid_range' }, 400);
  const rows = await c.var.db
    .select()
    .from(schema.liveSessions)
    .where(
      and(
        eq(schema.liveSessions.workspaceId, c.var.workspaceId),
        gt(schema.liveSessions.startsAt, from - 1),
        lt(schema.liveSessions.startsAt, to),
      ),
    )
    .orderBy(asc(schema.liveSessions.startsAt));
  return c.json({ sessions: rows.map(toSession) });
});

app.post('/', body(sessionWrite), async (c) => {
  const input = c.req.valid('json');
  if (!(await hostBelongs(c.var.db, c.var.workspaceId, input.hostId))) {
    return c.json({ error: 'host_not_found' }, 400);
  }
  const { startsAt, endsAt } = span(input);
  if ((await weekLoad(c.var.db, c.var.workspaceId, startsAt)) >= MAX_SESSIONS_PER_WEEK) {
    return c.json({ error: 'week_full', limit: MAX_SESSIONS_PER_WEEK }, 409);
  }
  const clash = await findClash(c.var.db, c.var.workspaceId, input.hostId, startsAt, endsAt);
  if (clash) return c.json({ error: 'host_clash', clash }, 409);
  const [row] = await c.var.db
    .insert(schema.liveSessions)
    .values({
      workspaceId: c.var.workspaceId,
      hostId: input.hostId,
      platform: input.platform,
      channel: input.channel,
      notes: input.notes,
      startsAt,
      endsAt,
    })
    .returning();
  return c.json({ session: toSession(row!) }, 201);
});

app.patch('/:id', body(sessionWrite), async (c) => {
  const id = c.req.param('id');
  const input = c.req.valid('json');
  const [current] = await c.var.db
    .select({ startsAt: schema.liveSessions.startsAt })
    .from(schema.liveSessions)
    .where(and(eq(schema.liveSessions.id, id), eq(schema.liveSessions.workspaceId, c.var.workspaceId)))
    .limit(1);
  if (!current) return c.json({ error: 'not_found' }, 404);
  if (!(await hostBelongs(c.var.db, c.var.workspaceId, input.hostId))) {
    return c.json({ error: 'host_not_found' }, 400);
  }
  const { startsAt, endsAt } = span(input);
  if (
    weekOf(startsAt).from !== weekOf(current.startsAt).from &&
    (await weekLoad(c.var.db, c.var.workspaceId, startsAt, id)) >= MAX_SESSIONS_PER_WEEK
  ) {
    return c.json({ error: 'week_full', limit: MAX_SESSIONS_PER_WEEK }, 409);
  }
  const clash = await findClash(c.var.db, c.var.workspaceId, input.hostId, startsAt, endsAt, id);
  if (clash) return c.json({ error: 'host_clash', clash }, 409);
  const [row] = await c.var.db
    .update(schema.liveSessions)
    .set({
      hostId: input.hostId,
      platform: input.platform,
      channel: input.channel,
      notes: input.notes,
      startsAt,
      endsAt,
    })
    .where(
      and(eq(schema.liveSessions.id, id), eq(schema.liveSessions.workspaceId, c.var.workspaceId)),
    )
    .returning();
  if (!row) return c.json({ error: 'not_found' }, 404);
  return c.json({ session: toSession(row) });
});

/** Record how a live went: done with its GMV, a no-show, or cancelled. */
app.post('/:id/result', body(sessionResultWrite), async (c) => {
  const input = c.req.valid('json');
  const sold = input.status === 'done';
  const [current] = await c.var.db
    .select()
    .from(schema.liveSessions)
    .where(
      and(
        eq(schema.liveSessions.id, c.req.param('id')),
        eq(schema.liveSessions.workspaceId, c.var.workspaceId),
      ),
    )
    .limit(1);
  if (!current) return c.json({ error: 'not_found' }, 404);
  // A cancelled slot never blocks a booking, so another live may now sit on
  // its hours. Bringing it back must not double-book (and double-pay) the host.
  if (current.status === 'cancelled' && input.status !== 'cancelled') {
    const clash = await findClash(
      c.var.db,
      c.var.workspaceId,
      current.hostId,
      current.startsAt,
      current.endsAt,
      current.id,
    );
    if (clash) return c.json({ error: 'host_clash', clash }, 409);
  }
  const [row] = await c.var.db
    .update(schema.liveSessions)
    .set({
      status: input.status,
      gmv: sold ? input.gmv : 0,
      orders: sold ? input.orders : 0,
      viewers: sold ? input.viewers : 0,
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    })
    .where(
      and(
        eq(schema.liveSessions.id, c.req.param('id')),
        eq(schema.liveSessions.workspaceId, c.var.workspaceId),
      ),
    )
    .returning();
  if (!row) return c.json({ error: 'not_found' }, 404);
  return c.json({ session: toSession(row) });
});

/**
 * Copy one week's schedule onto the next, skipping any slot that would clash
 * with the target week (or that is already there, for open slots), and
 * stopping at the weekly cap. Clashes are found in memory against one read of
 * the target week, and the copies go in as one batch, so a full week costs a
 * handful of queries rather than one per slot.
 */
app.post('/copy-week', body(weekInput), async (c) => {
  const db = c.var.db;
  const ws = c.var.workspaceId;
  const from = wibToMs(weekStart(c.req.valid('json').weekStart));
  const to = from + 7 * DAY_MS;
  if (!inSessionWindow(to)) return c.json({ error: 'invalid_range' }, 400);
  const notCancelled = ne(schema.liveSessions.status, 'cancelled');
  const [rows, existing] = await Promise.all([
    db
      .select()
      .from(schema.liveSessions)
      .where(
        and(
          eq(schema.liveSessions.workspaceId, ws),
          gt(schema.liveSessions.startsAt, from - 1),
          lt(schema.liveSessions.startsAt, to),
          notCancelled,
        ),
      )
      .orderBy(asc(schema.liveSessions.startsAt)),
    // The target week, plus a day either side for lives that cross into it.
    db
      .select()
      .from(schema.liveSessions)
      .where(
        and(
          eq(schema.liveSessions.workspaceId, ws),
          gt(schema.liveSessions.startsAt, to - DAY_MS - 1),
          lt(schema.liveSessions.startsAt, to + 8 * DAY_MS),
          notCancelled,
        ),
      ),
  ]);
  const taken = existing.map((r) => ({
    hostId: r.hostId,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    platform: r.platform,
    channel: r.channel,
  }));
  let room =
    MAX_SESSIONS_PER_WEEK - taken.filter((r) => r.startsAt >= to && r.startsAt < to + 7 * DAY_MS).length;
  const copies: (typeof schema.liveSessions.$inferInsert)[] = [];
  let skipped = 0;
  let full = false;
  for (const r of rows) {
    const startsAt = r.startsAt + 7 * DAY_MS;
    const endsAt = r.endsAt + 7 * DAY_MS;
    const clash = taken.some((t) =>
      r.hostId === null
        ? // An open slot has no host to clash with: skip it when the same slot
          // is already there, so copying twice does not duplicate it.
          t.hostId === null &&
          t.startsAt === startsAt &&
          t.endsAt === endsAt &&
          t.platform === r.platform &&
          t.channel === r.channel
        : t.hostId === r.hostId && t.startsAt < endsAt && t.endsAt > startsAt,
    );
    if (clash || room <= 0) {
      if (!clash) full = true;
      skipped += 1;
      continue;
    }
    room -= 1;
    taken.push({ hostId: r.hostId, startsAt, endsAt, platform: r.platform, channel: r.channel });
    copies.push({
      workspaceId: ws,
      hostId: r.hostId,
      platform: r.platform,
      channel: r.channel,
      startsAt,
      endsAt,
    });
  }
  // D1 takes at most 100 bound values per statement, and Drizzle binds every
  // column of every row in a multi-row insert.
  const CHUNK = Math.max(1, Math.floor(100 / Object.keys(getTableColumns(schema.liveSessions)).length));
  const inserts = [];
  for (let i = 0; i < copies.length; i += CHUNK) {
    inserts.push(db.insert(schema.liveSessions).values(copies.slice(i, i + CHUNK)));
  }
  if (inserts.length > 0) await db.batch(inserts as [(typeof inserts)[number], ...typeof inserts]);
  return c.json({ copied: copies.length, skipped, full });
});

app.delete('/:id', async (c) => {
  const [row] = await c.var.db
    .delete(schema.liveSessions)
    .where(
      and(
        eq(schema.liveSessions.id, c.req.param('id')),
        eq(schema.liveSessions.workspaceId, c.var.workspaceId),
      ),
    )
    .returning({ id: schema.liveSessions.id });
  if (!row) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

export default app;
