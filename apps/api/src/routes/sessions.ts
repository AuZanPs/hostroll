import { Hono } from 'hono';
import { and, asc, eq, gt, lt, ne } from 'drizzle-orm';
import { z } from 'zod';
import {
  DAY_MS,
  addDays,
  sessionInput,
  sessionResultInput,
  wibToMs,
  type LiveSession,
  type SessionInput,
} from '@sorot/shared';
import type { Db } from '../db';
import { schema } from '../db';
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

/** WIB wall-clock input to instants. An end at or before the start runs past midnight. */
function span(input: Pick<SessionInput, 'date' | 'start' | 'end'>) {
  const startsAt = wibToMs(input.date, input.start);
  let endsAt = wibToMs(input.date, input.end);
  if (endsAt <= startsAt) endsAt += DAY_MS;
  return { startsAt, endsAt };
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

const range = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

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

app.post('/', body(sessionInput), async (c) => {
  const input = c.req.valid('json');
  if (!(await hostBelongs(c.var.db, c.var.workspaceId, input.hostId))) {
    return c.json({ error: 'host_not_found' }, 400);
  }
  const { startsAt, endsAt } = span(input);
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

app.patch('/:id', body(sessionInput), async (c) => {
  const id = c.req.param('id');
  const input = c.req.valid('json');
  if (!(await hostBelongs(c.var.db, c.var.workspaceId, input.hostId))) {
    return c.json({ error: 'host_not_found' }, 400);
  }
  const { startsAt, endsAt } = span(input);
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
app.post('/:id/result', body(sessionResultInput), async (c) => {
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

/** Copy one week's schedule onto the next, skipping any slot that would clash. */
app.post('/copy-week', body(z.object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })), async (c) => {
  const from = wibToMs(c.req.valid('json').weekStart);
  const to = from + 7 * DAY_MS;
  const rows = await c.var.db
    .select()
    .from(schema.liveSessions)
    .where(
      and(
        eq(schema.liveSessions.workspaceId, c.var.workspaceId),
        gt(schema.liveSessions.startsAt, from - 1),
        lt(schema.liveSessions.startsAt, to),
        ne(schema.liveSessions.status, 'cancelled'),
      ),
    );
  let copied = 0;
  let skipped = 0;
  for (const r of rows) {
    const startsAt = r.startsAt + 7 * DAY_MS;
    const endsAt = r.endsAt + 7 * DAY_MS;
    const clash =
      r.hostId === null
        ? // An open slot has no host to clash with: skip it when the same slot
          // is already there, so copying twice does not duplicate it.
          (
            await c.var.db
              .select({ id: schema.liveSessions.id })
              .from(schema.liveSessions)
              .where(
                and(
                  eq(schema.liveSessions.workspaceId, c.var.workspaceId),
                  eq(schema.liveSessions.startsAt, startsAt),
                  eq(schema.liveSessions.endsAt, endsAt),
                  eq(schema.liveSessions.platform, r.platform),
                  eq(schema.liveSessions.channel, r.channel),
                  ne(schema.liveSessions.status, 'cancelled'),
                ),
              )
              .limit(1)
          )[0]
        : await findClash(c.var.db, c.var.workspaceId, r.hostId, startsAt, endsAt);
    if (clash) {
      skipped += 1;
      continue;
    }
    await c.var.db.insert(schema.liveSessions).values({
      workspaceId: c.var.workspaceId,
      hostId: r.hostId,
      platform: r.platform,
      channel: r.channel,
      startsAt,
      endsAt,
    });
    copied += 1;
  }
  return c.json({ copied, skipped });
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
