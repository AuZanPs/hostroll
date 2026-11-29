/**
 * Hostroll — D1 (SQLite) schema.
 *
 * Instants are integer UTC milliseconds (Drizzle reads them as numbers here,
 * not Dates, so the shared WIB helpers work on them directly). Money is whole
 * rupiah; commission rates are basis points.
 */
import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { createId } from '@paralleldrive/cuid2';
import type { CommissionTier, PayBreakdown, PayScheme } from '@hostroll/shared';

const NOW_MS = sql`(CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))`;
const ts = (name: string) => integer(name, { mode: 'timestamp_ms' });
const ms = (name: string) => integer(name);
const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => createId());

// ─── Better Auth tables (user, session, account, verification) ───────────
export const users = sqliteTable('users', {
  id: id(),
  email: text('email').unique().notNull(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  name: text('name'),
  image: text('image'),
  createdAt: ts('created_at').notNull().default(NOW_MS),
  updatedAt: ts('updated_at').notNull().default(NOW_MS),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: ts('expires_at').notNull(),
    token: text('token').unique().notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const accounts = sqliteTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: ts('access_token_expires_at'),
    refreshTokenExpiresAt: ts('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

export const verifications = sqliteTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').default(NOW_MS),
    updatedAt: ts('updated_at').default(NOW_MS),
  },
  (t) => [index('verifications_identifier_idx').on(t.identifier)],
);

// ─── workspaces: one shop per owner for now ──────────────────────────────
export const workspaces = sqliteTable('workspaces', {
  id: id(),
  ownerId: text('owner_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  plan: text('plan', { enum: ['free', 'shop', 'studio'] })
    .notNull()
    .default('free'),
  planUntil: ms('plan_until'),
  createdAt: ms('created_at').notNull().default(NOW_MS),
});

// ─── hosts: the people on camera, each with their own pay scheme ─────────
export const hosts = sqliteTable(
  'hosts',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull().default(''),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    hourlyRate: integer('hourly_rate').notNull().default(0),
    commissionBps: integer('commission_bps').notNull().default(0),
    tiers: text('tiers', { mode: 'json' })
      .$type<CommissionTier[]>()
      .notNull()
      .default(sql`'[]'`),
    attendanceBonus: integer('attendance_bonus').notNull().default(0),
    noShowPenalty: integer('no_show_penalty').notNull().default(0),
    createdAt: ms('created_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('hosts_workspace_idx').on(t.workspaceId),
    // One name per shop, ignoring case, so payroll rows and slips never mix up two hosts.
    uniqueIndex('hosts_workspace_name_idx').on(t.workspaceId, sql`lower(${t.name})`),
  ],
);

// ─── live_sessions: one scheduled slot on air, and what it sold ──────────
export const liveSessions = sqliteTable(
  'live_sessions',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    hostId: text('host_id').references(() => hosts.id, { onDelete: 'set null' }),
    platform: text('platform', {
      enum: ['tiktok', 'shopee', 'lazada', 'tokopedia', 'other'],
    }).notNull(),
    channel: text('channel').notNull().default(''),
    startsAt: ms('starts_at').notNull(),
    endsAt: ms('ends_at').notNull(),
    status: text('status', { enum: ['scheduled', 'done', 'no_show', 'cancelled'] })
      .notNull()
      .default('scheduled'),
    gmv: integer('gmv').notNull().default(0),
    orders: integer('orders').notNull().default(0),
    viewers: integer('viewers').notNull().default(0),
    notes: text('notes').notNull().default(''),
    createdAt: ms('created_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('sessions_workspace_start_idx').on(t.workspaceId, t.startsAt),
    index('sessions_host_start_idx').on(t.hostId, t.startsAt),
  ],
);

// ─── payslips: a frozen copy of one host's pay for one month ─────────────
// The share token is the only key the host needs to open theirs.
export const payslips = sqliteTable(
  'payslips',
  {
    id: id(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    hostId: text('host_id')
      .notNull()
      .references(() => hosts.id, { onDelete: 'cascade' }),
    hostName: text('host_name').notNull(),
    month: text('month').notNull(),
    scheme: text('scheme', { mode: 'json' }).$type<PayScheme>().notNull(),
    breakdown: text('breakdown', { mode: 'json' }).$type<PayBreakdown>().notNull(),
    total: integer('total').notNull(),
    token: text('token').notNull().unique(),
    issuedAt: ms('issued_at').notNull().default(NOW_MS),
  },
  (t) => [uniqueIndex('payslips_host_month_idx').on(t.hostId, t.month)],
);

// ─── payments: Midtrans Snap orders for 30-day passes ────────────────────
export const payments = sqliteTable(
  'payments',
  {
    // The Midtrans order_id.
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    plan: text('plan', { enum: ['shop', 'studio'] }).notNull(),
    amount: integer('amount').notNull(),
    status: text('status', { enum: ['pending', 'paid', 'failed', 'expired', 'refunded'] })
      .notNull()
      .default('pending'),
    method: text('method'),
    redirectUrl: text('redirect_url'),
    // A random value written by the settle that won, so the pass extension in
    // the same batch runs only for that settle (billing.ts).
    settleRef: text('settle_ref'),
    createdAt: ms('created_at').notNull().default(NOW_MS),
    paidAt: ms('paid_at'),
  },
  (t) => [index('payments_workspace_idx').on(t.workspaceId)],
);
