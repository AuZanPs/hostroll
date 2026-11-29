import { useQuery } from '@tanstack/react-query';
import {
  PLANS,
  PLATFORM_LABELS,
  formatDuration,
  formatRupiah,
  formatRupiahShort,
  wibDate,
  wibTime,
  formatDateId,
  type LiveSession,
} from '@hostroll/shared';
import { Link } from 'react-router';
import { ButtonLink } from '../components/Button';
import { Empty, ErrorState, PageHead } from '../components/Chrome';
import { DashboardSkeleton } from '../components/Skeleton';
import { AlertIcon, CalendarIcon, PlusIcon } from '../components/icons';
import { api } from '../lib/api';
import { useHosts } from '../lib/queries';
import { useTitle } from '../lib/title';

type DashboardData = {
  weekStart: string;
  week: {
    gmv: number;
    minutes: number;
    sessionsDone: number;
    noShows: number;
    scheduled: number;
    unassigned: number;
  };
  next: LiveSession[];
  needsResult: LiveSession[];
  ranking: { hostId: string; hostName: string; gmv: number; minutes: number; gmvPerHour: number }[];
  rankingLocked: boolean;
  hostCount: number;
};

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card p-5">
      <div className="metric__label">{label}</div>
      <div className="metric__value mt-1">{value}</div>
      {note ? <div className="mt-1 text-sm text-muted-foreground">{note}</div> : null}
    </div>
  );
}

export function Dashboard() {
  useTitle('Overview');
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<DashboardData>('/api/dashboard'),
  });
  const hosts = useHosts();
  const hostName = (id: string | null) =>
    id ? (hosts.data?.find((h) => h.id === id)?.name ?? 'Removed host') : 'No host yet';

  if (isPending) return <DashboardSkeleton />;
  if (isError)
    return (
      <>
        <PageHead title="Overview" />
        <ErrorState message="Your overview did not load." onRetry={() => refetch()} retrying={isFetching} />
      </>
    );

  if (data.hostCount === 0) {
    return (
      <>
        <PageHead title="Overview" description="Start by adding a host, then build this week’s live schedule." />
        <Empty
          title="No hosts yet. Add your first host and how they are paid."
          action={
            <ButtonLink to="/app/hosts?new=1" variant="primary">
              <PlusIcon />
              Add a host
            </ButtonLink>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHead
        title="Overview"
        description={`This week, from ${formatDateId(data.weekStart)}.`}
        action={
          <ButtonLink to="/app/schedule" variant="primary">
            <CalendarIcon />
            Open schedule
          </ButtonLink>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="GMV this week" value={formatRupiahShort(data.week.gmv)} note={formatRupiah(data.week.gmv)} />
        <Metric
          label="Hours live"
          value={formatDuration(data.week.minutes)}
          note={`${data.week.sessionsDone} ${data.week.sessionsDone === 1 ? 'session' : 'sessions'} done`}
        />
        <Metric
          label="Sessions scheduled"
          value={String(data.week.scheduled)}
          note={data.week.unassigned > 0 ? `${data.week.unassigned} without a host` : 'Every session has a host'}
        />
        <Metric label="No-shows" value={String(data.week.noShows)} note="This week" />
      </div>

      {data.needsResult.length > 0 ? (
        <section className="mt-10">
          <h2 className="section-title flex items-center gap-2">
            <AlertIcon size={20} />
            Results to fill in
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Enter their GMV so host pay adds up correctly.</p>
          <ul className="mt-4 divide-y divide-[var(--line)] border-y border-border">
            {data.needsResult.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/app/schedule?week=${wibDate(s.startsAt)}&session=${s.id}`}
                  className="-mx-2 flex min-h-[56px] flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[var(--radius-button)] px-2 py-3 hover:bg-muted"
                >
                  <span>
                    <span className="font-medium">{hostName(s.hostId)}</span>
                    <span className="text-muted-foreground">
                      {' '}
                      · {PLATFORM_LABELS[s.platform]}
                      {s.channel ? ` · ${s.channel}` : ''}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatDateId(wibDate(s.startsAt))}, {wibTime(s.startsAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="section-title">Up next</h2>
          {data.next.length === 0 ? (
            <div className="mt-4 flex flex-col items-start gap-3">
              <p className="text-muted-foreground">No more lives scheduled this week.</p>
              <ButtonLink to="/app/schedule" variant="secondary" size="sm">
                <PlusIcon />
                Add a session
              </ButtonLink>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--line)] border-y border-border">
              {data.next.map((s) => (
                <li key={s.id} className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                  <span>
                    <span className={s.hostId ? 'font-medium' : 'font-medium text-error'}>{hostName(s.hostId)}</span>
                    <span className="text-muted-foreground"> · {PLATFORM_LABELS[s.platform]}</span>
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatDateId(wibDate(s.startsAt))}, {wibTime(s.startsAt)}–{wibTime(s.endsAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="section-title">GMV per hour, last 30 days</h2>
          {data.rankingLocked ? (
            <p className="mt-4 text-muted-foreground">
              The host ranking is on the {PLANS.studio.name} plan.{' '}
              <Link to="/app/billing" className="font-medium text-foreground underline underline-offset-4">
                See plans
              </Link>
            </p>
          ) : data.ranking.length === 0 ? (
            <p className="mt-4 text-muted-foreground">The ranking appears once a live has been recorded as done.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {data.ranking.map((r, i) => {
                const top = data.ranking[0]!.gmvPerHour || 1;
                return (
                  <li key={r.hostId}>
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                      <span className="font-medium">
                        <span className={i === 0 ? 'text-gold' : 'text-muted-foreground'}>{i + 1}.</span> {r.hostName}
                      </span>
                      <span className="tabular-nums">{formatRupiahShort(r.gmvPerHour)}/hr</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[var(--line)]">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(4, Math.round((r.gmvPerHour / top) * 100))}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
