import { and, eq, gt, lt } from 'drizzle-orm';
import {
  addDays,
  computePay,
  gmvPerHour,
  monthRange,
  wibToMs,
  type PayScheme,
  type PayrollRow,
} from '@hostroll/shared';
import type { Db } from '../db';
import { schema } from '../db';

export const schemeOf = (h: typeof schema.hosts.$inferSelect): PayScheme => ({
  hourlyRate: h.hourlyRate,
  commissionBps: h.commissionBps,
  tiers: h.tiers,
  attendanceBonus: h.attendanceBonus,
  noShowPenalty: h.noShowPenalty,
});

/** A month's pay for every host who was on the roster or on the schedule. */
export async function payrollFor(db: Db, workspaceId: string, month: string): Promise<PayrollRow[]> {
  const { start, end } = monthRange(month);
  const from = wibToMs(start);
  const to = wibToMs(addDays(end, 1));
  const [hostRows, sessionRows, slipRows] = await Promise.all([
    db.select().from(schema.hosts).where(eq(schema.hosts.workspaceId, workspaceId)),
    db
      .select()
      .from(schema.liveSessions)
      .where(
        and(
          eq(schema.liveSessions.workspaceId, workspaceId),
          gt(schema.liveSessions.startsAt, from - 1),
          lt(schema.liveSessions.startsAt, to),
        ),
      ),
    db
      .select()
      .from(schema.payslips)
      .where(and(eq(schema.payslips.workspaceId, workspaceId), eq(schema.payslips.month, month))),
  ]);
  const byHost = new Map<string, typeof sessionRows>();
  for (const s of sessionRows) {
    if (!s.hostId) continue;
    const list = byHost.get(s.hostId) ?? [];
    list.push(s);
    byHost.set(s.hostId, list);
  }
  return hostRows
    .filter((h) => h.active || byHost.has(h.id))
    .map((h) => {
      const breakdown = computePay(schemeOf(h), byHost.get(h.id) ?? []);
      const slip = slipRows.find((p) => p.hostId === h.id);
      return {
        hostId: h.id,
        hostName: h.name,
        breakdown,
        gmvPerHour: gmvPerHour(breakdown),
        payslip: slip ? { id: slip.id, token: slip.token, total: slip.total } : null,
      };
    })
    .sort((a, b) => b.breakdown.total - a.breakdown.total);
}

/** RFC 4180 field: quote when needed, and defuse spreadsheet formulas. */
export function csvField(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
