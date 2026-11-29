import { and, count, eq } from 'drizzle-orm';
import { effectivePlan, PLANS, type Plan } from '@hostroll/shared';
import type { Db } from '../db';
import { schema } from '../db';

export async function workspacePlan(db: Db, workspaceId: string): Promise<Plan> {
  const [ws] = await db
    .select({ plan: schema.workspaces.plan, planUntil: schema.workspaces.planUntil })
    .from(schema.workspaces)
    .where(eq(schema.workspaces.id, workspaceId))
    .limit(1);
  return PLANS[effectivePlan(ws?.plan ?? 'free', ws?.planUntil ?? null)];
}

export async function activeHostCount(db: Db, workspaceId: string, exceptId?: string) {
  const [row] = await db
    .select({ n: count() })
    .from(schema.hosts)
    .where(and(eq(schema.hosts.workspaceId, workspaceId), eq(schema.hosts.active, true)));
  let n = row?.n ?? 0;
  if (exceptId) {
    const [self] = await db
      .select({ active: schema.hosts.active })
      .from(schema.hosts)
      .where(eq(schema.hosts.id, exceptId))
      .limit(1);
    if (self?.active) n -= 1;
  }
  return n;
}
