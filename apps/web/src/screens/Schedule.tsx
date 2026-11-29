import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  PLATFORMS,
  PLATFORM_LABELS,
  STATUS_LABELS,
  MAX_SESSION_MINUTES,
  SESSION_WINDOW_DAYS,
  WEEKDAYS_ID,
  addDays,
  inSessionWindow,
  sessionSpan,
  formatDateId,
  formatRupiahShort,
  weekStart,
  wibDate,
  wibTime,
  type Host,
  type LiveSession,
  type Platform,
  type SessionStatus,
} from '@hostroll/shared';
import { Button } from '../components/Button';
import { ErrorState, PageHead } from '../components/Chrome';
import { AlertDialog, Dialog } from '../components/Dialog';
import { Field, RupiahInput, Segmented, focusFirstInvalid } from '../components/Field';
import { WeekSkeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { ChevronLeftIcon, ChevronRightIcon, CopyIcon, PlusIcon, TrashIcon } from '../components/icons';
import { api, errorText } from '../lib/api';
import { useHosts, useSessions } from '../lib/queries';
import { useTitle } from '../lib/title';

const STATUS_CHIP: Record<SessionStatus, string> = {
  scheduled: 'chip',
  done: 'chip chip--ok',
  no_show: 'chip chip--bad',
  cancelled: 'chip',
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

type Draft = { mode: 'new'; date: string } | { mode: 'edit'; session: LiveSession };

export function Schedule() {
  useTitle('Schedule');
  const [params, setParams] = useSearchParams();
  const today = wibDate(Date.now());
  const wantedWeek = params.get('week');
  const monday = weekStart(wantedWeek && DAY_RE.test(wantedWeek) ? wantedWeek : today);
  const sunday = addDays(monday, 6);
  const sessions = useSessions(monday, sunday);
  const hosts = useHosts();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Opened from the overview: ?session=<id> opens that session.
  const wanted = params.get('session');
  useEffect(() => {
    if (!wanted || !sessions.data) return;
    const s = sessions.data.find((x) => x.id === wanted);
    if (s) setDraft({ mode: 'edit', session: s });
    const next = new URLSearchParams(params);
    next.delete('session');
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
  const hostName = (id: string | null) => (id ? (hosts.data?.find((h) => h.id === id)?.name ?? 'Removed host') : null);

  const copy = useMutation({
    mutationFn: () =>
      api<{ copied: number; skipped: number; full?: boolean }>('/api/sessions/copy-week', { method: 'POST', json: { weekStart: monday } }),
    onSuccess: async (r) => {
      setNotice(null);
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
      if (r.copied === 0 && r.skipped === 0) {
        setNotice('This week has no sessions to copy yet.');
        return;
      }
      if (r.full) setNotice('Next week is full, so some sessions were not copied.');
      toast(
        `${r.copied} ${r.copied === 1 ? 'session' : 'sessions'} copied to next week${
          r.skipped ? `, ${r.skipped} skipped because of a clash` : ''
        }.`,
      );
    },
    onError: (err) => setNotice(errorText(err)),
  });

  const go = (date: string) => {
    setNotice(null);
    setParams({ week: date });
  };
  const thisWeek = today >= monday && today <= sunday;
  const total = sessions.data?.length ?? 0;
  const noHosts = hosts.data !== undefined && hosts.data.filter((h) => h.active).length === 0;

  return (
    <>
      <PageHead
        title="Schedule"
        description="Every time is in WIB. Tap a session to record its result."
        action={
          <Button
            variant="primary"
            onClick={() => setDraft({ mode: 'new', date: thisWeek ? today : monday })}
          >
            <PlusIcon />
            Add session
          </Button>
        }
      />
      <div className="toolbar" role="group" aria-label="Week">
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="icon" aria-label="Previous week" onClick={() => go(addDays(monday, -7))}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="secondary" onClick={() => go(today)} aria-pressed={thisWeek} disabled={thisWeek}>
            This week
          </Button>
          <Button variant="secondary" size="icon" aria-label="Next week" onClick={() => go(addDays(monday, 7))}>
            <ChevronRightIcon />
          </Button>
        </div>
        <p className="toolbar__range order-first w-full sm:order-none sm:w-auto sm:flex-1" aria-live="polite">
          {formatDateId(monday)} – {formatDateId(sunday)}
        </p>
        <Button
          variant="ghost"
          className="ml-auto px-3 sm:ml-0 sm:px-4"
          onClick={() => copy.mutate()}
          pending={copy.isPending}
          disabled={!sessions.data || total === 0}
          aria-label="Copy this week’s sessions to next week"
          title="Copy every session of this week into next week"
        >
          <CopyIcon />
          <span className="hidden sm:inline">Copy to next week</span>
        </Button>
      </div>
      {notice ? (
        <p className="notice mb-6" role="status">
          {notice}
        </p>
      ) : null}
      {noHosts ? (
        <p className="notice mb-6">
          You have no active hosts yet, so new sessions start without one.{' '}
          <Link to="/app/hosts?new=1" className="font-semibold underline underline-offset-4">
            Add a host
          </Link>
        </p>
      ) : null}
      {sessions.isPending ? (
        <WeekSkeleton />
      ) : sessions.isError ? (
        <ErrorState
          message="This week’s schedule did not load."
          onRetry={() => sessions.refetch()}
          retrying={sessions.isFetching}
        />
      ) : (
        <>
          {total === 0 ? (
            <p className="mb-4 text-muted-foreground">Nothing is scheduled this week. Add a session on any day below.</p>
          ) : null}
          <div className="week-grid">
            {days.map((d, i) => {
              const list = byDay.get(d) ?? [];
              const isToday = d === today;
              return (
                <section
                  key={d}
                  className="day-col"
                  data-today={isToday}
                  aria-label={`${formatDateId(d)}${isToday ? ', today' : ''}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {WEEKDAYS_ID[i]}
                      {isToday ? <span className="ml-2 font-medium text-muted-foreground md:hidden">Today</span> : null}
                    </span>
                    <span className="text-[13px] text-muted-foreground tabular-nums">{Number(d.slice(8))}</span>
                  </div>
                  {list.length > 0 ? (
                    <div className="day-col__list">
                      {list.map((s) => {
                        const name = hostName(s.hostId);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            className="slot"
                            data-status={s.status}
                            onClick={() => setDraft({ mode: 'edit', session: s })}
                          >
                            <div className="font-semibold tabular-nums">
                              {wibTime(s.startsAt)}–{wibTime(s.endsAt)}
                            </div>
                            <div className={`break-words ${name ? '' : 'text-error'}`}>{name ?? 'No host yet'}</div>
                            <div className="break-words text-muted-foreground">
                              {PLATFORM_LABELS[s.platform]}
                              {s.channel ? ` · ${s.channel}` : ''}
                            </div>
                            {s.status === 'done' ? (
                              <div className="mt-1 font-medium tabular-nums">{formatRupiahShort(s.gmv)}</div>
                            ) : s.status !== 'scheduled' ? (
                              <div className="mt-1 text-[12px]">{STATUS_LABELS[s.status]}</div>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    className="mt-auto flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-inner)] text-[13px] text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
                    onClick={() => setDraft({ mode: 'new', date: d })}
                    aria-label={`Add a session on ${formatDateId(d)}`}
                  >
                    <PlusIcon size={16} />
                    Session
                  </button>
                </section>
              );
            })}
          </div>
        </>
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
  const toast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const existing = draft.mode === 'edit' ? draft.session : null;
  const isPast = existing ? existing.endsAt < Date.now() : false;
  const [tab, setTab] = useState<'result' | 'schedule'>(
    existing && (isPast || existing.status !== 'scheduled') ? 'result' : 'schedule',
  );
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [hostId, setHostId] = useState<string>(existing?.hostId ?? hosts[0]?.id ?? '');
  const [platform, setPlatform] = useState<Platform>(existing?.platform ?? 'tiktok');
  const [channel, setChannel] = useState(existing?.channel ?? '');
  const [date, setDate] = useState(existing ? wibDate(existing.startsAt) : draft.mode === 'new' ? draft.date : '');
  const [start, setStart] = useState(existing ? wibTime(existing.startsAt) : '19:00');
  const [end, setEnd] = useState(existing ? wibTime(existing.endsAt) : '22:00');
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const [status, setStatus] = useState<SessionStatus>(existing && existing.status !== 'scheduled' ? existing.status : 'done');
  const [gmv, setGmv] = useState(existing?.gmv ?? 0);
  const [orders, setOrders] = useState(existing?.orders ? String(existing.orders) : '');
  const [viewers, setViewers] = useState(existing?.viewers ? String(existing.viewers) : '');

  const span = date && DAY_RE.test(date) && start && end ? sessionSpan(date, start, end) : null;
  const errors = {
    date: !date
      ? 'Pick a date.'
      : !DAY_RE.test(date)
        ? 'Use a real calendar date.'
        : span && !inSessionWindow(span.startsAt)
          ? `Pick a date within ${SESSION_WINDOW_DAYS} days of today.`
          : null,
    start: !start ? 'Pick a start time.' : null,
    end: !end
      ? 'Pick an end time.'
      : end === start
        ? 'The end time has to differ from the start.'
        : span && span.endsAt - span.startsAt > MAX_SESSION_MINUTES * 60_000
          ? `A live can run up to ${MAX_SESSION_MINUTES / 60} hours.`
          : null,
  };
  const scheduleInvalid = Boolean(errors.date || errors.start || errors.end);
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : null);
  const overnight = Boolean(start && end && end < start);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    await queryClient.invalidateQueries({ queryKey: ['payroll'] });
  };
  const onError = (err: unknown) => setError(errorText(err));

  const saveSchedule = useMutation({
    mutationFn: () => {
      const json = { hostId: hostId || null, platform, channel, date, start, end, notes };
      return existing
        ? api(`/api/sessions/${existing.id}`, { method: 'PATCH', json })
        : api('/api/sessions', { method: 'POST', json });
    },
    onSuccess: async () => {
      await refresh();
      toast(existing ? 'Session updated.' : 'Session added to the schedule.');
      onClose();
    },
    onError,
  });
  const saveResult = useMutation({
    mutationFn: () =>
      api(`/api/sessions/${existing!.id}/result`, {
        method: 'POST',
        json: { status, gmv, orders: Number(orders || 0), viewers: Number(viewers || 0) },
      }),
    onSuccess: async () => {
      await refresh();
      toast('Result saved.');
      onClose();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: () => api(`/api/sessions/${existing!.id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setConfirming(false);
      await refresh();
      toast('Session deleted.');
      onClose();
    },
    onError: (err) => setError(errorText(err)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (tab === 'result' && existing) {
      saveResult.mutate();
      return;
    }
    setSubmitted(true);
    if (scheduleInvalid) {
      focusFirstInvalid(form.current);
      return;
    }
    saveSchedule.mutate();
  };

  const when = existing
    ? `${formatDateId(wibDate(existing.startsAt))}, ${wibTime(existing.startsAt)}–${wibTime(existing.endsAt)} WIB`
    : 'Every time is in WIB.';

  return (
    <>
      <Dialog
        open={!confirming}
        onClose={onClose}
        title={existing ? 'Live session' : 'Add a live session'}
        description={when}
        footer={
          <>
            {existing ? (
              <Button variant="quiet" className="mr-auto text-error" onClick={() => setConfirming(true)}>
                <TrashIcon />
                Delete
              </Button>
            ) : null}
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="session-form"
              pending={saveSchedule.isPending || saveResult.isPending}
              disabled={tab === 'schedule' && submitted && scheduleInvalid}
            >
              {tab === 'result' ? 'Save result' : existing ? 'Save changes' : 'Add session'}
            </Button>
          </>
        }
      >
        {existing ? (
          <Segmented
            className="mb-6 flex w-full [&>button]:flex-1 sm:inline-flex sm:w-auto"
            label="Section"
            value={tab}
            onChange={(t) => {
              setTab(t);
              setError(null);
            }}
            options={[
              { value: 'result', label: 'Result' },
              { value: 'schedule', label: 'Schedule' },
            ]}
          />
        ) : null}
        <form id="session-form" ref={form} onSubmit={submit} className="grid gap-5 sm:grid-cols-2" noValidate>
          {tab === 'schedule' ? (
            <>
              <Field
                label="Host"
                className="sm:col-span-2"
                hint={hosts.length === 0 ? 'Add a host first on the Hosts page.' : undefined}
              >
                {(id, d) => (
                  <select id={id} className="control" aria-describedby={d} value={hostId} onChange={(e) => setHostId(e.target.value)}>
                    <option value="">No host yet</option>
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
              <Field label="Account or brand" optional>
                {(id, d) => (
                  <input
                    id={id}
                    className="control"
                    aria-describedby={d}
                    maxLength={60}
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    placeholder="@yourshop"
                  />
                )}
              </Field>
              <Field label="Date" className="sm:col-span-2" error={show('date')}>
                {(id, d, invalid) => (
                  <input
                    id={id}
                    type="date"
                    className="control"
                    required
                    aria-describedby={d}
                    aria-invalid={invalid || undefined}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Starts" error={show('start')}>
                {(id, d, invalid) => (
                  <input
                    id={id}
                    type="time"
                    className="control"
                    required
                    aria-describedby={d}
                    aria-invalid={invalid || undefined}
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                )}
              </Field>
              <Field
                label="Ends"
                error={show('end')}
                hint={overnight ? 'Ends the next day, after midnight.' : 'Past midnight? Just enter the end time.'}
              >
                {(id, d, invalid) => (
                  <input
                    id={id}
                    type="time"
                    className="control"
                    required
                    aria-describedby={d}
                    aria-invalid={invalid || undefined}
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Notes" className="sm:col-span-2" optional>
                {(id) => (
                  <textarea
                    id={id}
                    className="control"
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Featured products, voucher codes and so on."
                  />
                )}
              </Field>
            </>
          ) : (
            <>
              <div className="sm:col-span-2">
                <span className="field-label" id="status-label">
                  Status
                </span>
                <Segmented
                  label="Status"
                  className="flex w-full flex-wrap [&>button]:flex-1"
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: 'done', label: STATUS_LABELS.done },
                    { value: 'no_show', label: STATUS_LABELS.no_show },
                    { value: 'cancelled', label: STATUS_LABELS.cancelled },
                  ]}
                />
                {existing && existing.status !== 'scheduled' ? (
                  <p className="field-hint">
                    Recorded as <span className={STATUS_CHIP[existing.status]}>{STATUS_LABELS[existing.status]}</span>
                  </p>
                ) : null}
              </div>
              {status === 'done' ? (
                <>
                  <Field label="GMV for this session" className="sm:col-span-2" hint="From Seller Center or the live dashboard.">
                    {(id, d) => <RupiahInput id={id} describedBy={d} value={gmv} onChange={setGmv} />}
                  </Field>
                  <Field label="Orders" optional>
                    {(id) => (
                      <input
                        id={id}
                        className="control tabular-nums"
                        inputMode="numeric"
                        value={orders}
                        onChange={(e) => setOrders(e.target.value.replace(/\D/g, '').slice(0, 7))}
                      />
                    )}
                  </Field>
                  <Field label="Viewers" optional>
                    {(id) => (
                      <input
                        id={id}
                        className="control tabular-nums"
                        inputMode="numeric"
                        value={viewers}
                        onChange={(e) => setViewers(e.target.value.replace(/\D/g, '').slice(0, 9))}
                      />
                    )}
                  </Field>
                </>
              ) : status === 'no_show' ? (
                <p className="notice notice--warn sm:col-span-2">
                  These hours are not paid. The no-show deduction applies, and this month’s attendance bonus is lost.
                </p>
              ) : (
                <p className="notice sm:col-span-2">A cancelled session does not count toward anyone’s pay.</p>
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
      {existing ? (
        <AlertDialog
          open={confirming}
          onClose={() => {
            setConfirming(false);
            setError(null);
          }}
          onConfirm={() => remove.mutate()}
          pending={remove.isPending}
          error={confirming ? error : null}
          title="Delete this session?"
          description={`${when}. It leaves the schedule and no longer counts toward pay. This cannot be undone.`}
          confirmLabel="Delete session"
        />
      ) : null}
    </>
  );
}
