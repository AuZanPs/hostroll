import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { PLANS } from '@hostroll/shared';
import { signOut, useSession } from '../lib/auth-client';
import { useMe } from '../lib/queries';
import { currentMode, setMode, type Mode } from '../lib/theme';
import { Button, ButtonLink, button } from './Button';
import {
  AlertIcon,
  CalendarIcon,
  CardIcon,
  HomeIcon,
  HostsIcon,
  LogOutIcon,
  LogoMark,
  MoonIcon,
  RefreshIcon,
  SettingsIcon,
  SunIcon,
  WalletIcon,
} from './icons';
import { DashboardSkeleton } from './Skeleton';
import { Onboarding } from '../screens/Onboarding';

export function Wordmark() {
  return (
    <span className="wordmark">
      <LogoMark className="wordmark__mark" size={24} />
      <span>Hostroll</span>
    </span>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const [mode, setLocal] = useState<Mode>('light');
  useEffect(() => setLocal(currentMode()), []);
  const next = mode === 'dark' ? 'light' : 'dark';
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => {
        setMode(next);
        setLocal(next);
      }}
    >
      {mode === 'dark' ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}

/** A small spinner, for a button-sized or receipt-sized wait. */
export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[160px] items-center justify-center" role="status" aria-live="polite">
      <span className="size-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-r-transparent" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** What failed, in a sentence, and one way to try again. */
export function ErrorState({
  message,
  onRetry,
  retrying,
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-4 border-y border-border py-6" role="alert">
      <p className="flex items-start gap-2">
        <AlertIcon size={20} className="mt-0.5 shrink-0 text-error" />
        <span>{message}</span>
      </p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} pending={retrying}>
          <RefreshIcon />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

function SkipLink() {
  return (
    <a href="#main" className="skip-link">
      Skip to content
    </a>
  );
}

// ─── Public pages ─────────────────────────────────────────────────────────
export function PublicLayout() {
  const { data } = useSession();
  return (
    <>
      <SkipLink />
      <ScrollRestoration />
      <header className="site-header">
        <div className="site-header__inner">
          <Link to="/" aria-label="Hostroll, home" className="shrink-0 rounded-[var(--radius-button)]">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            <a className="nav-link" href="/#how-it-works">
              How it works
            </a>
            <a className="nav-link" href="/#example">
              Pay example
            </a>
            <a className="nav-link" href="/#pricing">
              Pricing
            </a>
            <a className="nav-link" href="/#faq">
              FAQ
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="hidden min-[400px]:inline-flex" />
            {data?.user ? (
              <ButtonLink to="/app" variant="primary" size="sm" className="h-10 rounded-full px-4">
                Open dashboard
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/sign-in" variant="ghost" size="sm" className="h-10 rounded-full px-3 sm:px-4">
                  Sign in
                </ButtonLink>
                <ButtonLink to="/sign-up" variant="primary" size="sm" className="h-10 rounded-full px-3 sm:px-4">
                  Try it free
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      <div id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </div>
      <SiteFooter />
    </>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-10 md:flex-row md:items-start md:justify-between md:px-11">
        <div className="max-w-sm">
          <Wordmark />
          <p className="mt-3 text-sm text-muted-foreground">Schedules, GMV and pay for live-selling hosts.</p>
        </div>
        <div className="flex flex-col gap-4 md:items-end">
          <nav className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground" aria-label="Footer">
            <a href="/#pricing" className="inline-flex min-h-11 items-center hover:text-foreground">
              Pricing
            </a>
            <Link to="/terms" className="inline-flex min-h-11 items-center hover:text-foreground">
              Terms of service
            </Link>
            <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-foreground">
              Privacy
            </Link>
            <Link to="/refunds" className="inline-flex min-h-11 items-center hover:text-foreground">
              Refund policy
            </Link>
          </nav>
          <div className="flex items-center gap-2 text-sm text-muted-foreground min-[400px]:hidden">
            Theme
            <ThemeToggle />
          </div>
        </div>
      </div>
    </footer>
  );
}

// ─── Signed-in workspace ──────────────────────────────────────────────────
const APP_LINKS = [
  { to: '/app', label: 'Overview', short: 'Overview', Icon: HomeIcon, end: true },
  { to: '/app/schedule', label: 'Schedule', short: 'Schedule', Icon: CalendarIcon, end: false },
  { to: '/app/hosts', label: 'Hosts', short: 'Hosts', Icon: HostsIcon, end: false },
  { to: '/app/payroll', label: 'Payroll', short: 'Payroll', Icon: WalletIcon, end: false },
  { to: '/app/billing', label: 'Billing', short: 'Plan', Icon: CardIcon, end: false },
];

export function AppLayout() {
  const session = useSession();
  const location = useLocation();
  const me = useMe();
  if (session.isPending || (session.data?.user && me.isPending)) {
    return (
      <main className="shell">
        <DashboardSkeleton />
      </main>
    );
  }
  if (!session.data?.user) {
    return <Navigate to={`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  if (me.isError) {
    return (
      <main className="shell">
        <ErrorState
          message="Your dashboard did not load."
          onRetry={() => me.refetch()}
          retrying={me.isFetching}
        />
      </main>
    );
  }
  if (!me.data?.workspace) return <Onboarding />;
  return (
    <AppChrome shopName={me.data.workspace.name} plan={PLANS[me.data.workspace.effectivePlan].name}>
      <Outlet />
    </AppChrome>
  );
}

function AppChrome({ children, shopName, plan }: { children: ReactNode; shopName: string; plan: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const out = async () => {
    await signOut();
    queryClient.clear();
    navigate('/');
  };
  return (
    <>
      <SkipLink />
      <ScrollRestoration />
      <header className="site-header">
        <div className="site-header__inner">
          <Link to="/app" aria-label="Hostroll, overview" className="shrink-0 rounded-[var(--radius-button)]">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Dashboard">
            {APP_LINKS.map(({ to, label, Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="nav-link">
                <Icon size={18} />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
            <Link
              to="/app/settings"
              className="hidden min-w-0 rounded-[var(--radius-button)] px-2 py-1 text-right sm:block lg:hidden xl:block"
            >
              <div className="max-w-[180px] truncate text-sm font-medium">{shopName}</div>
              <div className="text-xs text-muted-foreground">{plan} plan</div>
            </Link>
            <ThemeToggle />
            <NavLink
              to="/app/settings"
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) =>
                button({ variant: 'ghost', size: 'icon', class: isActive ? 'bg-[var(--selection)]' : '' })
              }
            >
              <SettingsIcon />
            </NavLink>
            <Button variant="ghost" size="icon" className="hidden sm:inline-flex" onClick={out} aria-label="Sign out" title="Sign out">
              <LogOutIcon />
            </Button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="shell outline-none">
        {children}
      </main>
      <nav className="dock lg:hidden" aria-label="Dashboard">
        {APP_LINKS.map(({ to, short, Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon size={22} />
            {short}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export function PageHead({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {description ? <p className="mt-2 max-w-[65ch] text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}

/** One sentence and, where there is one, the next thing to do. */
export function Empty({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 border-y border-border py-8">
      <p className="max-w-[60ch] text-muted-foreground">{title}</p>
      {action}
    </div>
  );
}
