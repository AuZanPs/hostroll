import { useQuery } from '@tanstack/react-query';
import {
  PLATFORM_LABELS,
  formatDuration,
  formatRupiah,
  formatRupiahShort,
  wibDate,
  wibTime,
  formatDateId,
  type LiveSession,
} from '@sorot/shared';
import { Link } from 'react-router';
import { ButtonLink } from '../components/Button';
import { Empty, Loading, PageHead } from '../components/Chrome';
import { AlertIcon, PlusIcon } from '../components/icons';
import { api } from '../lib/api';
import { useHosts } from '../lib/queries';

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
  const { data, isPending, isError } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<DashboardData>('/api/dashboard'),
  });
  const hosts = useHosts();
  const hostName = (id: string | null) =>
    id ? (hosts.data?.find((h) => h.id === id)?.name ?? 'Host dihapus') : 'Belum ada host';

  if (isPending) return <Loading />;
  if (isError) return <p className="notice notice--error">Ringkasan gagal dimuat. Muat ulang halaman ini.</p>;

  if (data.hostCount === 0) {
    return (
      <>
        <PageHead title="Ringkasan" description="Mulai dengan menambahkan host, lalu susun jadwal live minggu ini." />
        <Empty
          title="Belum ada host. Tambahkan host pertama beserta skema gajinya."
          action={
            <ButtonLink to="/app/host?baru=1" variant="primary">
              <PlusIcon />
              Tambah host
            </ButtonLink>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHead
        title="Ringkasan"
        description={`Minggu ini, mulai ${formatDateId(data.weekStart)}.`}
        action={
          <ButtonLink to="/app/jadwal" variant="primary">
            <PlusIcon />
            Atur jadwal
          </ButtonLink>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="GMV minggu ini" value={formatRupiahShort(data.week.gmv)} note={formatRupiah(data.week.gmv)} />
        <Metric label="Jam live" value={formatDuration(data.week.minutes)} note={`${data.week.sessionsDone} sesi selesai`} />
        <Metric
          label="Sesi terjadwal"
          value={String(data.week.scheduled)}
          note={data.week.unassigned > 0 ? `${data.week.unassigned} belum ada host` : 'Semua sudah ada host'}
        />
        <Metric label="Tidak hadir" value={String(data.week.noShows)} note="Minggu ini" />
      </div>

      {data.needsResult.length > 0 ? (
        <section className="mt-10">
          <h2 className="section-title flex items-center gap-2">
            <AlertIcon size={20} />
            Hasil live belum diisi
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Isi GMV-nya supaya gaji host terhitung benar.</p>
          <ul className="mt-4 divide-y divide-[var(--line)] border-y border-border">
            {data.needsResult.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/app/jadwal?minggu=${wibDate(s.startsAt)}&sesi=${s.id}`}
                  className="flex min-h-[56px] items-center justify-between gap-4 py-3 hover:bg-muted"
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
          <h2 className="section-title">Live berikutnya</h2>
          {data.next.length === 0 ? (
            <p className="mt-4 text-muted-foreground">Tidak ada live lagi minggu ini.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--line)] border-y border-border">
              {data.next.map((s) => (
                <li key={s.id} className="flex min-h-[56px] items-center justify-between gap-4 py-3">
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
          <h2 className="section-title">GMV per jam, 30 hari terakhir</h2>
          {data.rankingLocked ? (
            <p className="mt-4 text-muted-foreground">
              Peringkat host ada di paket Studio.{' '}
              <Link to="/app/langganan" className="font-medium text-foreground underline underline-offset-4">
                Lihat paket
              </Link>
            </p>
          ) : data.ranking.length === 0 ? (
            <p className="mt-4 text-muted-foreground">Peringkat muncul setelah ada live yang selesai.</p>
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
                      <span className="tabular-nums">{formatRupiahShort(r.gmvPerHour)}/jam</span>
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
