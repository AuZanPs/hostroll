import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { formatBps, formatRupiah, PLANS, type CommissionTier, type Host, type HostInput } from '@hostroll/shared';
import { Button } from '../components/Button';
import { Empty, ErrorState, PageHead } from '../components/Chrome';
import { AlertDialog, Dialog } from '../components/Dialog';
import { Field, RupiahInput, focusFirstInvalid } from '../components/Field';
import { TablePageSkeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { ChevronRightIcon, EditIcon, PlusIcon, TrashIcon } from '../components/icons';
import { api, ApiError, errorText } from '../lib/api';
import { bpsToPercent, isPercent, percentToBps } from '../lib/format';
import { useHosts, useMe } from '../lib/queries';
import { useTitle } from '../lib/title';

const BLANK: HostInput = {
  name: '',
  phone: '',
  hourlyRate: 20_000,
  commissionBps: 100,
  tiers: [],
  attendanceBonus: 0,
  noShowPenalty: 0,
  active: true,
};

export function Hosts() {
  useTitle('Hosts');
  const hosts = useHosts();
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Host | 'new' | null>(null);
  useEffect(() => {
    if (params.get('new') === '1') {
      setEditing('new');
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const plan = PLANS[me.data?.workspace?.effectivePlan ?? 'free'];
  const active = hosts.data?.filter((h) => h.active).length ?? 0;
  const full = active >= plan.hostLimit;

  return (
    <>
      <PageHead
        title="Hosts"
        description={`${active} of ${plan.hostLimit} active hosts on the ${plan.name} plan.`}
        action={
          <Button variant="primary" onClick={() => setEditing('new')} disabled={full || hosts.isPending}>
            <PlusIcon />
            Add host
          </Button>
        }
      />
      {full ? (
        <p className="notice notice--warn mb-6">
          Your {plan.name} plan is full.{' '}
          <Link to="/app/billing" className="font-semibold underline underline-offset-4">
            See plans
          </Link>{' '}
          or deactivate a host to add another.
        </p>
      ) : null}
      {hosts.isPending ? (
        <TablePageSkeleton label="Loading hosts" cols={6} />
      ) : hosts.isError ? (
        <ErrorState message="Your host list did not load." onRetry={() => hosts.refetch()} retrying={hosts.isFetching} />
      ) : hosts.data.length === 0 ? (
        <Empty
          title="No hosts yet. Add your first host and how they are paid."
          action={
            <Button variant="primary" onClick={() => setEditing('new')}>
              <PlusIcon />
              Add host
            </Button>
          }
        />
      ) : (
        <>
          <ul className="row-list sm:hidden">
            {hosts.data.map((h) => (
              <li key={h.id}>
                <button type="button" className="row-list__item" onClick={() => setEditing(h)}>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium break-words">{h.name}</span>
                      {h.active ? null : <span className="chip">Inactive</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {formatRupiah(h.hourlyRate)}/hr · {formatBps(h.commissionBps)}
                      {h.tiers.length ? ` + ${h.tiers.length} ${h.tiers.length === 1 ? 'tier' : 'tiers'}` : ''}
                    </span>
                  </span>
                  <ChevronRightIcon size={18} className="shrink-0 text-muted-foreground" />
                  <span className="sr-only">Edit {h.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="card hidden overflow-x-auto sm:block">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th className="num">Per hour</th>
                  <th className="num">Commission</th>
                  <th className="num">Attendance bonus</th>
                  <th className="num">No-show deduction</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {hosts.data.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <div className="font-medium">{h.name}</div>
                      {h.phone ? <div className="text-[13px] text-muted-foreground">{h.phone}</div> : null}
                    </td>
                    <td className="num">{formatRupiah(h.hourlyRate)}</td>
                    <td className="num">
                      {formatBps(h.commissionBps)}
                      {h.tiers.length > 0 ? (
                        <div className="text-[13px] text-muted-foreground">
                          +{h.tiers.length} {h.tiers.length === 1 ? 'tier' : 'tiers'}
                        </div>
                      ) : null}
                    </td>
                    <td className="num">{formatRupiah(h.attendanceBonus)}</td>
                    <td className="num">{formatRupiah(h.noShowPenalty)}</td>
                    <td>{h.active ? <span className="chip chip--ok">Active</span> : <span className="chip">Inactive</span>}</td>
                    <td className="num">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${h.name}`} onClick={() => setEditing(h)}>
                        <EditIcon />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <HostDialog
        key={editing === 'new' ? 'new' : (editing?.id ?? 'none')}
        host={editing}
        tiersAllowed={plan.tiers}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

type Errors = { name?: string; commission?: string; tiers?: string };

function HostDialog({
  host,
  tiersAllowed,
  onClose,
}: {
  host: Host | 'new' | null;
  tiersAllowed: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const existing = host && host !== 'new' ? host : null;
  const initial: HostInput = existing ?? BLANK;
  const [form, setForm] = useState<HostInput>(initial);
  const [commission, setCommission] = useState(bpsToPercent(initial.commissionBps));
  const [tierPct, setTierPct] = useState(initial.tiers.map((t) => bpsToPercent(t.bps)));
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [hasHistory, setHasHistory] = useState(false);
  const set = <K extends keyof HostInput>(k: K, v: HostInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const errors: Errors = {};
  if (!form.name.trim()) errors.name = 'Enter the host’s name.';
  if (!isPercent(commission)) errors.commission = 'Use a percent from 0 to 50, like 1 or 1.5.';
  if (
    tiersAllowed &&
    form.tiers.some((t, i) => t.minGmv <= 0 || !tierPct[i]?.trim() || !isPercent(tierPct[i] ?? '') || percentToBps(tierPct[i] ?? '') <= 0)
  ) {
    errors.tiers = 'Give every tier a GMV above zero and a percent from 0 to 50, or remove it.';
  }
  const invalid = Object.keys(errors).length > 0;
  const show = (k: keyof Errors) => (submitted ? errors[k] : undefined);

  const save = useMutation({
    mutationFn: (input: HostInput) =>
      existing
        ? api(`/api/hosts/${existing.id}`, { method: 'PATCH', json: input })
        : api('/api/hosts', { method: 'POST', json: input }),
    onSuccess: async (_, input) => {
      await queryClient.invalidateQueries({ queryKey: ['hosts'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['payroll'] });
      toast(existing ? `${input.name} saved.` : `${input.name} added.`);
      onClose();
    },
    onError: (err) => setError(errorText(err)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/hosts/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setConfirming(false);
      await queryClient.invalidateQueries();
      toast(`${existing?.name ?? 'Host'} deleted.`);
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.body.error === 'host_has_history') setHasHistory(true);
      setError(errorText(err));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitted(true);
    if (invalid) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const tiers: CommissionTier[] = tiersAllowed
      ? form.tiers.map((t, i) => ({ minGmv: t.minGmv, bps: percentToBps(tierPct[i] ?? '') }))
      : form.tiers;
    save.mutate({ ...form, name: form.name.trim(), commissionBps: percentToBps(commission), tiers });
  };

  const deactivate = () => {
    if (!existing) return;
    setConfirming(false);
    setHasHistory(false);
    setError(null);
    save.mutate({ ...existing, active: false });
  };
  const blocked = hasHistory && confirming;

  return (
    <>
      <Dialog
        open={host !== null && !confirming}
        onClose={onClose}
        title={existing ? `Edit ${existing.name}` : 'Add a host'}
        description="This pay scheme is used to work out every monthly payslip."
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
              form="host-form"
              pending={save.isPending}
              disabled={submitted && invalid}
            >
              {existing ? 'Save changes' : 'Add host'}
            </Button>
          </>
        }
      >
        <form id="host-form" ref={formRef} onSubmit={submit} className="grid gap-5 sm:grid-cols-2" noValidate>
          <Field label="Host name" className="sm:col-span-2" error={show('name')}>
            {(id, d, inv) => (
              <input
                id={id}
                className="control"
                required
                maxLength={80}
                autoComplete="off"
                aria-describedby={d}
                aria-invalid={inv || undefined}
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
              />
            )}
          </Field>
          <Field label="WhatsApp number" optional hint="Used to send the payslip link." className="sm:col-span-2">
            {(id, d) => (
              <input
                id={id}
                className="control"
                inputMode="tel"
                type="tel"
                autoComplete="off"
                aria-describedby={d}
                maxLength={20}
                placeholder="0812…"
                value={form.phone}
                onChange={(e) => set('phone', e.target.value.replace(/[^0-9+ -]/g, ''))}
              />
            )}
          </Field>
          <Field label="Base pay per live hour">
            {(id) => <RupiahInput id={id} value={form.hourlyRate} onChange={(n) => set('hourlyRate', n)} />}
          </Field>
          <Field label="Commission on GMV" hint="A percent, like 1 or 1.5." error={show('commission')}>
            {(id, d, inv) => (
              <div className="relative">
                <input
                  id={id}
                  className="control pr-9 tabular-nums"
                  inputMode="decimal"
                  aria-describedby={d}
                  aria-invalid={inv || undefined}
                  value={commission}
                  onChange={(e) => setCommission(e.target.value.replace(/[^0-9,.]/g, ''))}
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground">%</span>
              </div>
            )}
          </Field>
          <Field label="Monthly attendance bonus" hint="Paid when the month has no no-shows.">
            {(id, d) => (
              <RupiahInput id={id} describedBy={d} value={form.attendanceBonus} onChange={(n) => set('attendanceBonus', n)} />
            )}
          </Field>
          <Field label="Deduction per no-show">
            {(id) => <RupiahInput id={id} value={form.noShowPenalty} onChange={(n) => set('noShowPenalty', n)} />}
          </Field>

          {!tiersAllowed ? (
            <p className="notice sm:col-span-2">
              Commission tiers are on the {PLANS.shop.name} and {PLANS.studio.name} plans.{' '}
              <Link to="/app/billing" className="font-semibold underline underline-offset-4">
                See plans
              </Link>
            </p>
          ) : (
            <fieldset className="sm:col-span-2">
              <legend className="field-label">Commission tiers</legend>
              <p className="field-hint mt-0 mb-3">
                When a month’s GMV reaches a tier, all of that month’s GMV earns the tier’s percent.
              </p>
              <div className="space-y-3">
                {form.tiers.map((t, i) => {
                  const bad = submitted && Boolean(errors.tiers) && (t.minGmv <= 0 || percentToBps(tierPct[i] ?? '') <= 0 || !isPercent(tierPct[i] ?? ''));
                  return (
                    <div key={i} className="flex items-end gap-2">
                      <Field label={`Tier ${i + 1} starts at GMV`} className="min-w-0 flex-1">
                        {(id) => (
                          <RupiahInput
                            id={id}
                            invalid={bad && t.minGmv <= 0}
                            value={t.minGmv}
                            onChange={(n) => set('tiers', form.tiers.map((x, j) => (j === i ? { ...x, minGmv: n } : x)))}
                          />
                        )}
                      </Field>
                      <Field label="Percent" className="w-24 shrink-0">
                        {(id) => (
                          <input
                            id={id}
                            className="control tabular-nums"
                            inputMode="decimal"
                            aria-invalid={bad && percentToBps(tierPct[i] ?? '') <= 0 ? true : undefined}
                            value={tierPct[i] ?? ''}
                            onChange={(e) =>
                              setTierPct(tierPct.map((p, j) => (j === i ? e.target.value.replace(/[^0-9,.]/g, '') : p)))
                            }
                          />
                        )}
                      </Field>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0"
                        aria-label={`Remove tier ${i + 1}`}
                        onClick={() => {
                          set('tiers', form.tiers.filter((_, j) => j !== i));
                          setTierPct(tierPct.filter((_, j) => j !== i));
                        }}
                      >
                        <TrashIcon />
                      </Button>
                    </div>
                  );
                })}
                {show('tiers') ? <p className="field-error">{errors.tiers}</p> : null}
                {form.tiers.length < 6 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10"
                    onClick={() => {
                      set('tiers', [...form.tiers, { minGmv: 0, bps: 0 }]);
                      setTierPct([...tierPct, '']);
                    }}
                  >
                    <PlusIcon />
                    Add tier
                  </Button>
                ) : null}
              </div>
            </fieldset>
          )}

          <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-[var(--accent)]"
              checked={form.active}
              onChange={(e) => set('active', e.target.checked)}
            />
            <span>Active host (shows up in the schedule and counts toward your plan)</span>
          </label>
          {error && !confirming ? (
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
            setHasHistory(false);
            setError(null);
          }}
          onConfirm={() => (blocked && existing.active ? deactivate() : remove.mutate(existing.id))}
          pending={remove.isPending || save.isPending}
          error={confirming ? error : null}
          title={blocked && existing.active ? `Deactivate ${existing.name} instead?` : `Delete ${existing.name}?`}
          description={
            blocked
              ? undefined
              : 'A host who already has sessions or payslips cannot be deleted. You can deactivate them instead, and their pay history stays.'
          }
          confirmLabel={blocked && existing.active ? 'Deactivate host' : 'Delete host'}
          destructive={!(blocked && existing.active)}
          confirmDisabled={blocked && !existing.active}
        />
      ) : null}
    </>
  );
}
