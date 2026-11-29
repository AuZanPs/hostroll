import { Hono } from 'hono';
import { and, eq, gt, lt } from 'drizzle-orm';
import { DAY_MS, addDays, computePay, gmvPerHour, weekStart, wibDate, wibToMs } from '@hostroll/shared';
import { schema } from '../db';
import { schemeOf } from '../lib/payroll';
import { workspacePlan } from '../lib/plan';
import { requireUser, requireWorkspace } from '../lib/session';
import type { AppContext } from '../types';
import { toSession } from './sessions';

const app = new Hono<AppContext>();
app.use('*', requireUser, requireWorkspace);

/** This week at a glance, plus the last 30 days' host ranking by GMV per hour. */
app.get('/', async (c) => {
  const now = Date.now();
  const monday = weekStart(wibDate(now));
  const weekFrom = wibToMs(monday);
  const weekTo = wibToMs(addDays(monday, 7));
  const rankFrom = now - 30 * DAY_MS;
  const db = c.var.db;
  const ws = c.var.workspaceId;

  const plan = await workspacePlan(db, ws);
  const [week, recent, hostRows] = await Promise.all([
    db
      .select()
      .from(schema.liveSessions)
      .where(
        and(
          eq(schema.liveSessions.workspaceId, ws),
          gt(schema.liveSessions.startsAt, weekFrom - 1),
          lt(schema.liveSessions.startsAt, weekTo),
        ),
      ),
    db
      .select()
      .from(schema.liveSessions)
      .where(
        and(
          eq(schema.liveSessions.workspaceId, ws),
          gt(schema.liveSessions.startsAt, rankFrom),
          lt(schema.liveSessions.startsAt, now),
        ),
      ),
    db.select().from(schema.hosts).where(eq(schema.hosts.workspaceId, ws)),
  ]);

  const done = week.filter((s) => s.status === 'done');
  const minutes = done.reduce((n, s) => n + Math.round((s.endsAt - s.startsAt) / 60_000), 0);
  const gmv = done.reduce((n, s) => n + s.gmv, 0);
  const needsResult = recent
    .filter((s) => s.status === 'scheduled' && s.endsAt < now)
    .sort((a, b) => b.startsAt - a.startsAt)
    .slice(0, 8)
    .map(toSession);
  const upcoming = week
    .filter((s) => s.status === 'scheduled' && s.startsAt >= now)
    .sort((a, b) => a.startsAt - b.startsAt);
  const ranking = hostRows
    .map((h) => {
      const b = computePay(
        schemeOf(h),
        recent.filter((s) => s.hostId === h.id),
      );
      return { hostId: h.id, hostName: h.name, gmv: b.gmv, minutes: b.minutes, gmvPerHour: gmvPerHour(b) };
    })
    .filter((r) => r.minutes > 0)
    .sort((a, b) => b.gmvPerHour - a.gmvPerHour)
    .slice(0, 5);

  return c.json({
    weekStart: monday,
    week: {
      gmv,
      minutes,
      sessionsDone: done.length,
      noShows: week.filter((s) => s.status === 'no_show').length,
      scheduled: week.filter((s) => s.status === 'scheduled').length,
      unassigned: upcoming.filter((s) => s.hostId === null).length,
    },
    next: upcoming.slice(0, 5).map(toSession),
    needsResult,
    // The GMV-per-hour ranking is a Studio feature.
    ranking: plan.ranking ? ranking : [],
    rankingLocked: !plan.ranking,
    hostCount: hostRows.filter((h) => h.active).length,
  });
});

export default app;
