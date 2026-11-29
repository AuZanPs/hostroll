import { z } from 'zod';
import { PLAN_IDS } from './plans';
import { wibDate, wibToMs } from './time';

const rupiah = z.number().int().min(0).max(100_000_000_000);
// A real calendar day: 2026-02-31 matches the pattern but not the round trip.
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus YYYY-MM-DD')
  .refine((d) => wibDate(wibToMs(d)) === d, 'Tanggal tidak ada di kalender');
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Jam harus HH:MM');

export const PLATFORMS = ['tiktok', 'shopee', 'lazada', 'tokopedia', 'lainnya'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABELS: Record<Platform, string> = {
  tiktok: 'TikTok Shop',
  shopee: 'Shopee Live',
  lazada: 'Lazada Live',
  tokopedia: 'Tokopedia Play',
  lainnya: 'Lainnya',
};

export const SESSION_STATUSES = ['scheduled', 'done', 'no_show', 'cancelled'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export const STATUS_LABELS: Record<SessionStatus, string> = {
  scheduled: 'Terjadwal',
  done: 'Selesai',
  no_show: 'Tidak hadir',
  cancelled: 'Dibatalkan',
};

export const tierSchema = z.object({
  minGmv: rupiah,
  bps: z.number().int().min(0).max(5_000),
});

export const hostInput = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^[0-9+ -]*$/, 'Nomor hanya angka')
    .optional()
    .default(''),
  hourlyRate: rupiah,
  commissionBps: z.number().int().min(0).max(5_000),
  tiers: z.array(tierSchema).max(6).default([]),
  attendanceBonus: rupiah.default(0),
  noShowPenalty: rupiah.default(0),
  active: z.boolean().default(true),
});
export type HostInput = z.infer<typeof hostInput>;

export const sessionInput = z
  .object({
    hostId: z.string().min(1).nullable(),
    platform: z.enum(PLATFORMS),
    channel: z.string().trim().max(60).default(''),
    date: day,
    start: clock,
    end: clock,
    notes: z.string().trim().max(500).default(''),
  })
  .refine((v) => v.start !== v.end, { message: 'Jam selesai harus beda dengan jam mulai', path: ['end'] });
export type SessionInput = z.infer<typeof sessionInput>;

export const sessionResultInput = z.object({
  status: z.enum(SESSION_STATUSES),
  gmv: rupiah.default(0),
  orders: z.number().int().min(0).max(1_000_000).default(0),
  viewers: z.number().int().min(0).max(100_000_000).default(0),
  notes: z.string().trim().max(500).optional(),
});
export type SessionResultInput = z.infer<typeof sessionResultInput>;

export const workspaceInput = z.object({
  name: z.string().trim().min(1, 'Nama toko wajib diisi').max(80),
});

export const checkoutInput = z.object({
  plan: z.enum(PLAN_IDS).exclude(['gratis']),
});

export const monthParam = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

// ─── Response shapes the web app reads ─────────────────────────────────────
export type Workspace = {
  id: string;
  name: string;
  plan: (typeof PLAN_IDS)[number];
  planUntil: number | null;
  effectivePlan: (typeof PLAN_IDS)[number];
};

export type Host = HostInput & { id: string; createdAt: number };

export type LiveSession = {
  id: string;
  hostId: string | null;
  platform: Platform;
  channel: string;
  startsAt: number;
  endsAt: number;
  status: SessionStatus;
  gmv: number;
  orders: number;
  viewers: number;
  notes: string;
};

export type PayrollRow = {
  hostId: string;
  hostName: string;
  breakdown: import('./payroll').PayBreakdown;
  gmvPerHour: number;
  payslip: { id: string; token: string; total: number } | null;
};

export type Payslip = {
  id: string;
  token: string;
  shopName: string;
  hostName: string;
  month: string;
  breakdown: import('./payroll').PayBreakdown;
  scheme: import('./payroll').PayScheme;
  issuedAt: number;
};
