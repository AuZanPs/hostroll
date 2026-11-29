# Hostroll

Scheduling, GMV and payroll for live-selling hosts.

Hostroll is a SaaS for Indonesian brands and agencies that sell through TikTok Shop, Shopee Live, Lazada Live and Tokopedia Play. An owner schedules live hosts week by week, records how each session went (GMV, orders, viewers, or a no-show), and Hostroll works out each host's monthly pay: an hourly base for hours on air, commission on GMV with an optional tier ladder, an attendance bonus, and a cut per no-show. Payslips go to hosts as a share link they open without an account.

Why this product, with sources: [docs/RESEARCH.md](docs/RESEARCH.md).

## What works

- Landing page with a payslip demo, a worked pay example, pricing and FAQ; terms, privacy and refund pages (Midtrans asks for these before approving a merchant).
- Email and password accounts (Better Auth), a one-question onboarding that names the shop, and a settings page to rename the shop or delete the account and all its data.
- Hosts: roster with a pay scheme each (hourly rate, commission %, up to six commission tiers, attendance bonus, no-show penalty), active host limit per plan.
- Weekly schedule: seven-day board, sessions per platform and shop account, clash detection per host, sessions that run past midnight, copy a week to the next.
- Session results: done with GMV, orders and viewers; no-show; cancelled.
- Dashboard: this week's GMV, hours, scheduled and unassigned slots, past sessions still missing results, and a 30-day ranking by GMV per hour.
- Payroll: monthly table per host, totals and host cost as a share of GMV, payslip preview as a thermal receipt, issue or re-issue a payslip link, send it on WhatsApp, CSV export.
- Billing: Free, Shop (Rp149,000) and Studio (Rp349,000) as 30-day passes through a Midtrans Snap checkout. Notifications are signature-checked and re-read from the Midtrans status API before a pass is extended, and settlement is idempotent. Without Midtrans keys in local development, a simulated order and a "Mark paid (test)" button walk the flow end to end.
- Loading skeletons, empty and error states with retry, toasts, in-app confirmation dialogs, and table rows that become cards on phones.
- Light and dark mode on a black and white system, with one on-air red-orange accent; a bottom tab dock under 1024px.
- Hardening: unique host names per shop, 12-hour session cap, 400-day scheduling window, caps on hosts and weekly sessions, per-IP rate limits on sign-in, payslip lookups and payment notifications, consistent JSON errors.

## Stack

Same shape as Bukulist.

| Part | Choice |
| --- | --- |
| Web | Astro 7 static shell, React 19 SPA, React Router 7, TanStack Query 5, Tailwind CSS 4, tailwind-variants, Hugeicons |
| API | Hono 4 on Cloudflare Workers, served together with the web build (Workers static assets, SPA fallback) |
| Data | Cloudflare D1 with Drizzle ORM and Drizzle Kit migrations |
| Auth | Better Auth, email and password |
| Payments | Midtrans Snap (QRIS, GoPay, ShopeePay, virtual accounts, cards), rupiah only |
| Shared | `packages/shared`: zod schemas, WIB time helpers, plans, and the pay calculation used by both the API and the payslip |

All money is whole rupiah, commission is stored in basis points, and every calendar day is Jakarta time (WIB, UTC+7).

## Layout

```
apps/api      Hono Worker: routes, D1 schema, migrations, Midtrans client
apps/web      Astro shell + React app
packages/shared  pay calculation, schemas, plans, time and money helpers
docs          research and deployment notes
```

## Run it locally

Needs Node 22+ and pnpm 10.

```bash
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars   # set BETTER_AUTH_SECRET
pnpm -F @hostroll/web build                           # the Worker serves this build
pnpm db:migrate:local
pnpm dev                                           # web on :5173, API on :8787
```

Open http://localhost:5173. Vite proxies `/api` to the Worker, so cookies stay same-origin. To try checkout without Midtrans keys, pick a plan on the Billing page and press "Mark paid (test)" in the payment history.

Checks:

```bash
pnpm typecheck
pnpm test        # 59 tests, including route tests against a local D1
pnpm build
```

## Deploy

See [docs/DEPLOY.md](docs/DEPLOY.md): create the D1 database, set two secrets, apply migrations, deploy one Worker, point Midtrans' notification URL at `/api/billing/midtrans/notify`.

## Notes for production

- Better Auth hashes passwords with scrypt in plain JavaScript. That fits the Workers Paid CPU budget; on the Free plan's 10 ms it can fail sign-up and sign-in.
- Sign-in and sign-up are fenced per IP by the `AUTH_LIMIT` rate limiting binding (20 a minute).
- In production, checkout refuses a sandbox key or sandbox mode unless `ALLOW_SANDBOX_CHECKOUT` is `"true"`, so test payments can never unlock real passes.

## Next

- Import session GMV from a TikTok Shop or Shopee export (CSV) instead of typing it.
- Password reset and email verification (Cloudflare Email Service binding, as in Bukulist).
- Team members: an admin who schedules but cannot see pay.
- Host self-service page: upcoming shifts and past slips behind one link.
