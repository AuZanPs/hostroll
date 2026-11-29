import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  PLATFORMS,
  PLATFORM_LABELS,
  STATUS_LABELS,
  WEEKDAYS_ID,
  addDays,
  formatDateId,
  formatRupiahShort,
  weekStart,
  wibDate,
  wibTime,
  type Host,
  type LiveSession,
  type Platform,
  type SessionStatus,
} from '@sorot/shared';
import { Button } from '../components/Button';
import { Loading, PageHead } from '../components/Chrome';
import { Dialog } from '../components/Dialog';
import { Field, RupiahInput, Segmented } from '../components/Field';
import { ChevronLeftIcon, ChevronRightIcon, CopyIcon, PlusIcon, TrashIcon } from '../components/icons';
import { api, errorText } from '../lib/api';
import { useHosts, useSessions } from '../lib/queries';

const STATUS_CHIP: Record<SessionStatus, string> = {
  scheduled: 'chip',
  done: 'chip chip--ok',
  no_show: 'chip chip--bad',
  cancelled: 'chip',
};

type Draft = { mode: 'new'; date: string } | { mode: 'edit'; session: LiveSession };

export function Schedule() {
  const [params, setParams] = useSearchParams();
  const today = wibDate(Date.now());
  const monday = weekStart(params.get('minggu') ?? today);
  const sunday = addDays(monday, 6);
  const sessions = useSessions(monday, sunday);
  const hosts = useHosts();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Opened from the dashboard: ?sesi=<id> opens that session.
  const wanted = params.get('sesi');
  useEffect(() => {
    if (!wanted || !sessions.data) return;
    const s = sessions.data.find((x) => x.id === wanted);
    if (s) setDraft({ mode: 'edit', session: s });
    const next = new URLSearchParams(params);
    next.delete('sesi');
    setParams(next, { replace: true });
  }, [wanted, sessions.data, params, setParams]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);
  const byDay = useMemo(() => {
    const map = new Map<string, LiveSession[]>();
    for (const s of sessions.data ?? []) {
      const d = wibDate(s.startsAt);
      map.set(d, [...(map.get(d) ?? []), s]);
    }
    return map;
  }, [sessions.data]);
  const hostName = (id: string | null) => (id ? (hosts.data?.find((h) => h.id === id)?.name ?? 'Host dihapus') : null);

  const copy = useMutation({
    mutationFn: () => api<{ copied: number; skipped: number }>('/api/sessions/copy-week', { method: 'POST', json: { weekStart: monday } }),
    onSuccess: async (r) => {
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
      setNotice(
        r.copied === 0 && r.skipped === 0
          ? 'Minggu ini belum ada jadwal untuk disalin.'
          : `${r.copied} sesi disalin ke minggu depan${r.skipped ? `, ${r.skipped} dilewati karena bentrok` : ''}.`,
      );
    },
    onError: (err) => setNotice(errorText(err)),
  });

  const go = (date: string) => setParams({ minggu: date });

  return (
    <>
      <PageHead
        title="Jadwal live"
        description={`${formatDateId(monday)} sampai ${formatDateId(sunday)}`}
        action={
          <>
            <div className="flex">
              <Button variant="secondary" size="icon" aria-label="Minggu sebelumnya" onClick={() => go(addDays(monday, -7))}>
                <ChevronLeftIcon />
              </Button>
              <Button variant="secondary" className="mx-1" onClick={() => go(today)}>
                Minggu ini
              </Button>
              <Button variant="secondary" size="icon" aria-label="Minggu berikutnya" onClick={() => go(addDays(monday, 7))}>
                <ChevronRightIcon />
              </Button>
            </div>
            <Button variant="secondary" onClick={() => copy.mutate()} pending={copy.isPending}>
              <CopyIcon />
              Salin ke minggu depan
            </Button>
            <Button variant="primary" onClick={() => setDraft({ mode: 'new', date: today >= monday && today <= sunday ? today : monday })}>
              <PlusIcon />
              Tambah sesi
            </Button>
          </>
        }
      />
      {notice ? (
        <p className="notice mb-6" role="status">
          {notice}
        </p>
      ) : null}
      {sessions.isPending ? (
        <Loading />
      ) : sessions.isError ? (
        <p className="notice notice--error">Jadwal gagal dimuat.</p>
      ) : (
        <div className="week-grid">
          {days.map((d, i) => {
            const list = byDay.get(d) ?? [];
            return (
              <section key={d} className="day-col" data-today={d === today} aria-label={formatDateId(d)}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold">{WEEKDAYS_ID[i]}</span>
                  <span className="text-[13px] text-muted-foreground tabular-nums">{Number(d.slice(8))}</span>
                </div>
                {list.map((s) => (
                  <button key={s.id} type="button" className="slot" data-status={s.status} onClick={() => setDraft({ mode: 'edit', session: s })}>
                    <div className="font-semibold tabular-nums">
                      {wibTime(s.startsAt)}–{wibTime(s.endsAt)}
                    </div>
                    <div className={hostName(s.hostId) ? '' : 'text-error'}>{hostName(s.hostId) ?? 'Belum ada host'}</div>
                    <div className="text-muted-foreground">
                      {PLATFORM_LABELS[s.platform]}
                      {s.channel ? ` · ${s.channel}` : ''}
                    </div>
                    {s.status === 'done' ? (
                      <div className="mt-1 font-medium tabular-nums">{formatRupiahShort(s.gmv)}</div>
                    ) : s.status !== 'scheduled' ? (
                      <div className="mt-1 text-[12px]">{STATUS_LABELS[s.status]}</div>
                    ) : null}
                  </button>
                ))}
                <button
                  type="button"
                  className="mt-auto flex min-h-[36px] items-center justify-center gap-1 rounded-[var(--radius-inner)] text-[13px] text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
                  onClick={() => setDraft({ mode: 'new', date: d })}
                  aria-label={`Tambah sesi ${formatDateId(d)}`}
                >
                  <PlusIcon size={16} />
                  Sesi
                </button>
              </section>
            );
          })}
        </div>
      )}
      {draft ? (
        <SessionDialog
          key={draft.mode === 'new' ? `new-${draft.date}` : draft.session.id}
          draft={draft}
          hosts={(hosts.data ?? []).filter((h) => h.active || (draft.mode === 'edit' && h.id === draft.session.hostId))}
          onClose={() => setDraft(null)}
        />
      ) : null}
    </>
  );
}

function SessionDialog({ draft, hosts, onClose }: { draft: Draft; hosts: Host[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const existing = draft.mode === 'edit' ? draft.session : null;
  const isPast = existing ? existing.endsAt < Date.now() : false;
  const [tab, setTab] = useState<'hasil' | 'jadwal'>(existing && (isPast || existing.status !== 'scheduled') ? 'hasil' : 'jadwal');
  const [error, setError] = useState<string | null>(null);

  const [hostId, setHostId] = useState<string>(existing?.hostId ?? hosts[0]?.id ?? '');
  const [platform, setPlatform] = useState<Platform>(existing?.platform ?? 'tiktok');
  const [channel, setChannel] = useState(existing?.channel ?? '');
  const [date, setDate] = useState(existing ? wibDate(existing.startsAt) : draft.mode === 'new' ? draft.date : '');
  const [start, setStart] = useState(existing ? wibTime(existing.startsAt) : '19:00');
  const [end, setEnd] = useState(existing ? wibTime(existing.endsAt) : '22:00');
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const [status, setStatus] = useState<SessionStatus>(
    existing && existing.status !== 'scheduled' ? existing.status : 'done',
  );
  const [gmv, setGmv] = useState(existing?.gmv ?? 0);
  const [orders, setOrders] = useState(existing?.orders ? String(existing.orders) : '');
  const [viewers, setViewers] = useState(existing?.viewers ? String(existing.viewers) : '');

  const done = async () => {
    await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    onClose();
  };
  const onError = (err: unknown) => setError(errorText(err));

  const saveSchedule = useMutation({
    mutationFn: () => {
      const json = { hostId: hostId || null, platform, channel, date, start, end, notes };
      return existing
        ? api(`/api/sessions/${existing.id}`, { method: 'PATCH', json })
        : api('/api/sessions', { method: 'POST', json });
    },
    onSuccess: done,
    onError,
  });
  const saveResult = useMutation({
    mutationFn: () =>
      api(`/api/sessions/${existing!.id}/result`, {
        method: 'POST',
        json: { status, gmv, orders: Number(orders || 0), viewers: Number(viewers || 0) },
      }),
    onSuccess: done,
    onError,
  });
  const remove = useMutation({
    mutationFn: () => api(`/api/sessions/${existing!.id}`, { method: 'DELETE' }),
    onSuccess: done,
    onError,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (tab === 'hasil' && existing) saveResult.mutate();
    else saveSchedule.mutate();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={existing ? 'Sesi live' : 'Tambah sesi live'}
      description={existing ? `${formatDateId(wibDate(existing.startsAt))}, ${wibTime(existing.startsAt)}–${wibTime(existing.endsAt)} WIB` : 'Semua jam dalam WIB.'}
      footer={
        <>
          {existing ? (
            <Button
              variant="quiet"
              className="mr-auto text-error"
              pending={remove.isPending}
              onClick={() => {
                if (window.confirm('Hapus sesi ini dari jadwal?')) remove.mutate();
              }}
            >
              <TrashIcon />
              Hapus
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" type="submit" form="session-form" pending={saveSchedule.isPending || saveResult.isPending}>
            {tab === 'hasil' ? 'Simpan hasil' : 'Simpan jadwal'}
          </Button>
        </>
      }
    >
      {existing ? (
        <Segmented
          className="mb-6"
          label="Bagian"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'hasil', label: 'Hasil live' },
            { value: 'jadwal', label: 'Jadwal' },
          ]}
        />
      ) : null}
      <form id="session-form" onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
        {tab === 'jadwal' ? (
          <>
            <Field label="Host" className="sm:col-span-2" hint={hosts.length === 0 ? 'Tambahkan host dulu di halaman Host.' : undefined}>
              {(id, d) => (
                <select id={id} className="control" aria-describedby={d} value={hostId} onChange={(e) => setHostId(e.target.value)}>
                  <option value="">Belum ada host</option>
                  {hosts.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Platform">
              {(id) => (
                <select id={id} className="control" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {PLATFORM_LABELS[p]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Akun atau brand" hint="Opsional.">
              {(id, d) => (
                <input id={id} className="control" aria-describedby={d} maxLength={60} value={channel} onChange={(e) => setChannel(e.target.value)} placeholder="@tokokainnusa" />
              )}
            </Field>
            <Field label="Tanggal" className="sm:col-span-2">
              {(id) => <input id={id} type="date" className="control" required value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
            <Field label="Mulai">
              {(id) => <input id={id} type="time" className="control" required value={start} onChange={(e) => setStart(e.target.value)} />}
            </Field>
            <Field label="Selesai" hint="Lewat tengah malam? Isi jam selesainya saja.">
              {(id, d) => <input id={id} type="time" className="control" aria-describedby={d} required value={end} onChange={(e) => setEnd(e.target.value)} />}
            </Field>
            <Field label="Catatan" className="sm:col-span-2">
              {(id) => <textarea id={id} className="control" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Produk fokus, kode voucher, dll." />}
            </Field>
          </>
        ) : (
          <>
            <div className="sm:col-span-2">
              <span className="field-label">Status</span>
              <Segmented
                label="Status"
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'done', label: 'Selesai' },
                  { value: 'no_show', label: 'Tidak hadir' },
                  { value: 'cancelled', label: 'Batal' },
                ]}
              />
              {existing && existing.status !== 'scheduled' ? (
                <p className="field-hint">
                  Tercatat: <span className={STATUS_CHIP[existing.status]}>{STATUS_LABELS[existing.status]}</span>
                </p>
              ) : null}
            </div>
            {status === 'done' ? (
              <>
                <Field label="GMV sesi ini" className="sm:col-span-2" hint="Dari Seller Center atau dasbor live.">
                  {(id, d) => <RupiahInput id={id} describedBy={d} value={gmv} onChange={setGmv} />}
                </Field>
                <Field label="Jumlah order">
                  {(id) => <input id={id} className="control" inputMode="numeric" value={orders} onChange={(e) => setOrders(e.target.value.replace(/\D/g, '').slice(0, 7))} />}
                </Field>
                <Field label="Penonton">
                  {(id) => <input id={id} className="control" inputMode="numeric" value={viewers} onChange={(e) => setViewers(e.target.value.replace(/\D/g, '').slice(0, 9))} />}
                </Field>
              </>
            ) : status === 'no_show' ? (
              <p className="notice notice--warn sm:col-span-2">
                Sesi ini tidak dihitung jam kerjanya. Potongan tidak hadir berlaku dan bonus kehadiran bulan ini hilang.
              </p>
            ) : (
              <p className="notice sm:col-span-2">Sesi batal tidak dihitung ke gaji siapa pun.</p>
            )}
          </>
        )}
        {error ? (
          <p className="notice notice--error sm:col-span-2" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
