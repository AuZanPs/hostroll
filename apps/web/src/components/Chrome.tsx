import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { PLANS } from '@sorot/shared';
import { signOut, useSession } from '../lib/auth-client';
import { useMe } from '../lib/queries';
import { currentMode, setMode, type Mode } from '../lib/theme';
import { Button, ButtonLink } from './Button';
import {
  CalendarIcon,
  CardIcon,
  HomeIcon,
  HostsIcon,
  LogOutIcon,
  LogoMark,
  MoonIcon,
  SunIcon,
  WalletIcon,
} from './icons';
import { Onboarding } from '../screens/Onboarding';

export function Wordmark() {
  return (
    <span className="wordmark">
      <LogoMark className="wordmark__mark" size={24} />
      <span>Sorot</span>
    </span>
  );
}

export function ThemeToggle() {
  const [mode, setLocal] = useState<Mode>('light');
  useEffect(() => setLocal(currentMode()), []);
  const next = mode === 'dark' ? 'light' : 'dark';
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={mode === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap'}
      onClick={() => {
        setMode(next);
        setLocal(next);
      }}
    >
      {mode === 'dark' ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}

export function Loading({ label = 'Memuat' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
      <span className="size-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-r-transparent" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

// ─── Public pages ─────────────────────────────────────────────────────────
export function PublicLayout() {
  const { data } = useSession();
  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">
          <Link to="/" aria-label="Sorot, beranda">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Utama">
            <a className="nav-link" href="/#cara-kerja">
              Cara kerja
            </a>
            <a className="nav-link" href="/#harga">
              Harga
            </a>
            <a className="nav-link" href="/#tanya">
              Tanya jawab
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            {data?.user ? (
              <ButtonLink to="/app" variant="primary" size="sm" className="rounded-full px-4">
                Buka dasbor
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/masuk" variant="ghost" size="sm" className="rounded-full px-4">
                  Masuk
                </ButtonLink>
                <ButtonLink to="/daftar" variant="primary" size="sm" className="rounded-full px-4">
                  Coba gratis
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      <Outlet />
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
          <p className="mt-3 text-sm text-muted-foreground">
            Jadwal, GMV, dan gaji host live untuk toko online Indonesia.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground" aria-label="Kaki halaman">
          <a href="/#harga" className="hover:text-foreground">
            Harga
          </a>
          <Link to="/syarat" className="hover:text-foreground">
            Syarat layanan
          </Link>
          <Link to="/privasi" className="hover:text-foreground">
            Privasi
          </Link>
          <Link to="/refund" className="hover:text-foreground">
            Kebijakan refund
          </Link>
        </nav>
      </div>
    </footer>
  );
}

// ─── Signed-in workspace ──────────────────────────────────────────────────
const APP_LINKS = [
  { to: '/app', label: 'Ringkasan', short: 'Ringkasan', Icon: HomeIcon, end: true },
  { to: '/app/jadwal', label: 'Jadwal live', short: 'Jadwal', Icon: CalendarIcon, end: false },
  { to: '/app/host', label: 'Host', short: 'Host', Icon: HostsIcon, end: false },
  { to: '/app/gaji', label: 'Gaji', short: 'Gaji', Icon: WalletIcon, end: false },
  { to: '/app/langganan', label: 'Langganan', short: 'Paket', Icon: CardIcon, end: false },
];

export function AppLayout() {
  const session = useSession();
  const location = useLocation();
  const me = useMe();
  if (session.isPending) return <Loading />;
  if (!session.data?.user) {
    return <Navigate to={`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  if (me.isPending) return <Loading />;
  if (me.isError) {
    return (
      <div className="shell">
        <p className="notice notice--error">Dasbor gagal dimuat. Muat ulang halaman ini.</p>
      </div>
    );
  }
  if (!me.data.workspace) return <Onboarding />;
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
      <header className="site-header">
        <div className="site-header__inner">
          <Link to="/app" aria-label="Sorot, ringkasan">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Dasbor">
            {APP_LINKS.map(({ to, label, Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="nav-link">
                <Icon size={18} />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <div className="max-w-[180px] truncate text-sm font-medium">{shopName}</div>
              <div className="text-xs text-muted-foreground">Paket {plan}</div>
            </div>
            <ThemeToggle />
            <Button variant="ghost" size="icon-sm" onClick={out} aria-label="Keluar">
              <LogOutIcon />
            </Button>
          </div>
        </div>
      </header>
      <main className="shell">{children}</main>
      <nav className="dock lg:hidden" aria-label="Dasbor">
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
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="page-title">{title}</h1>
        {description ? <p className="mt-2 max-w-[65ch] text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}

export function Empty({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-start gap-4 p-6">
      <p className="text-muted-foreground">{title}</p>
      {action}
    </div>
  );
}
