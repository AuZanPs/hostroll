import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  formatBps,
  formatRupiah,
  PLANS,
  type CommissionTier,
  type Host,
  type HostInput,
} from '@sorot/shared';
import { Button } from '../components/Button';
import { Empty, Loading, PageHead } from '../components/Chrome';
import { Dialog } from '../components/Dialog';
import { Field, RupiahInput } from '../components/Field';
import { EditIcon, PlusIcon, TrashIcon } from '../components/icons';
import { api, ApiError, errorText } from '../lib/api';
import { bpsToPercent, percentToBps } from '../lib/format';
import { useHosts, useMe } from '../lib/queries';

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
  const hosts = useHosts();
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Host | 'new' | null>(null);
  useEffect(() => {
    if (params.get('baru') === '1') {
      setEditing('new');
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const plan = PLANS[me.data?.workspace?.effectivePlan ?? 'gratis'];
  const active = hosts.data?.filter((h) => h.active).length ?? 0;
  const full = active >= plan.hostLimit;

  return (
    <>
      <PageHead
        title="Host"
        description={`${active} dari ${plan.hostLimit} host aktif di paket ${plan.name}.`}
        action={
          <Button variant="primary" onClick={() => setEditing('new')} disabled={full}>
            <PlusIcon />
            Tambah host
          </Button>
        }
      />
      {full ? (
        <p className="notice notice--warn mb-6">
          Kuota host paket {plan.name} penuh.{' '}
          <Link to="/app/langganan" className="font-semibold underline underline-offset-4">
            Lihat paket
          </Link>
        </p>
      ) : null}
      {hosts.isPending ? (
        <Loading />
      ) : hosts.isError ? (
        <p className="notice notice--error">Daftar host gagal dimuat.</p>
      ) : hosts.data.length === 0 ? (
        <Empty
          title="Belum ada host. Tambahkan host pertama beserta skema gajinya."
          action={
            <Button variant="primary" onClick={() => setEditing('new')}>
              <PlusIcon />
              Tambah host
            </Button>
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nama</th>
                <th className="num">Per jam</th>
                <th className="num">Komisi</th>
                <th className="num">Bonus hadir</th>
                <th className="num">Potongan absen</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Aksi</span>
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
                      <div className="text-[13px] text-muted-foreground">+{h.tiers.length} tier</div>
                    ) : null}
                  </td>
                  <td className="num">{formatRupiah(h.attendanceBonus)}</td>
                  <td className="num">{formatRupiah(h.noShowPenalty)}</td>
                  <td>{h.active ? <span className="chip chip--ok">Aktif</span> : <span className="chip">Nonaktif</span>}</td>
                  <td className="num">
                    <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${h.name}`} onClick={() => setEditing(h)}>
                      <EditIcon />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
  const initial: HostInput = host && host !== 'new' ? host : BLANK;
  const [form, setForm] = useState<HostInput>(initial);
  const [commission, setCommission] = useState(bpsToPercent(initial.commissionBps));
  const [tierPct, setTierPct] = useState(initial.tiers.map((t) => bpsToPercent(t.bps)));
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof HostInput>(k: K, v: HostInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: (input: HostInput) =>
      host && host !== 'new'
        ? api(`/api/hosts/${host.id}`, { method: 'PATCH', json: input })
        : api('/api/hosts', { method: 'POST', json: input }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['hosts'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (err) => setError(errorText(err)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/hosts/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      onClose();
    },
    onError: (err) => setError(err instanceof ApiError ? errorText(err) : 'Gagal menghapus.'),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const tiers: CommissionTier[] = form.tiers
      .map((t, i) => ({ minGmv: t.minGmv, bps: percentToBps(tierPct[i] ?? '') }))
      .filter((t) => t.minGmv > 0 && t.bps > 0);
    save.mutate({ ...form, commissionBps: percentToBps(commission), tiers });
  };

  return (
    <Dialog
      open={host !== null}
      onClose={onClose}
      title={host === 'new' ? 'Tambah host' : `Ubah ${host?.name ?? 'host'}`}
      description="Skema gaji ini dipakai untuk menghitung slip tiap bulan."
      footer={
        <>
          {host && host !== 'new' ? (
            <Button
              variant="quiet"
              className="mr-auto text-error"
              pending={remove.isPending}
              onClick={() => {
                if (window.confirm(`Hapus ${host.name}? Host yang sudah punya jadwal atau slip tidak bisa dihapus, cukup dinonaktifkan.`)) {
                  remove.mutate(host.id);
                }
              }}
            >
              <TrashIcon />
              Hapus
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" type="submit" form="host-form" pending={save.isPending}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="host-form" onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
        <Field label="Nama host" className="sm:col-span-2">
          {(id) => (
            <input id={id} className="control" required maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} />
          )}
        </Field>
        <Field label="Nomor WhatsApp" hint="Opsional, untuk mengirim slip." className="sm:col-span-2">
          {(id, d) => (
            <input
              id={id}
              className="control"
              inputMode="tel"
              aria-describedby={d}
              maxLength={20}
              placeholder="0812..."
              value={form.phone}
              onChange={(e) => set('phone', e.target.value.replace(/[^0-9+ -]/g, ''))}
            />
          )}
        </Field>
        <Field label="Gaji pokok per jam live">
          {(id) => <RupiahInput id={id} value={form.hourlyRate} onChange={(n) => set('hourlyRate', n)} />}
        </Field>
        <Field label="Komisi dari GMV" hint="Persen. Contoh: 1 atau 1,5">
          {(id, d) => (
            <div className="relative">
              <input
                id={id}
                className="control pr-9"
                inputMode="decimal"
                aria-describedby={d}
                value={commission}
                onChange={(e) => setCommission(e.target.value.replace(/[^0-9,.]/g, ''))}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground">%</span>
            </div>
          )}
        </Field>
        <Field label="Bonus kehadiran per bulan" hint="Dibayar kalau tidak ada sesi yang bolos.">
          {(id) => <RupiahInput id={id} value={form.attendanceBonus} onChange={(n) => set('attendanceBonus', n)} />}
        </Field>
        <Field label="Potongan tiap tidak hadir">
          {(id) => <RupiahInput id={id} value={form.noShowPenalty} onChange={(n) => set('noShowPenalty', n)} />}
        </Field>

        {!tiersAllowed ? (
          <p className="notice sm:col-span-2">
            Tier komisi ada di paket Toko dan Studio.{' '}
            <Link to="/app/langganan" className="font-semibold underline underline-offset-4">
              Lihat paket
            </Link>
          </p>
        ) : null}
        <fieldset className={tiersAllowed ? 'sm:col-span-2' : 'hidden'}>
          <legend className="field-label">Tier komisi</legend>
          <p className="field-hint mt-0 mb-3">
            Kalau GMV sebulan mencapai batas tier, semua GMV bulan itu pakai persen tier tersebut.
          </p>
          <div className="space-y-3">
            {form.tiers.map((t, i) => (
              <div key={i} className="flex items-end gap-2">
                <Field label={`GMV mulai (tier ${i + 1})`} className="flex-1">
                  {(id) => (
                    <RupiahInput
                      id={id}
                      value={t.minGmv}
                      onChange={(n) => set('tiers', form.tiers.map((x, j) => (j === i ? { ...x, minGmv: n } : x)))}
                    />
                  )}
                </Field>
                <Field label="Komisi" className="w-24">
                  {(id) => (
                    <input
                      id={id}
                      className="control"
                      inputMode="decimal"
                      value={tierPct[i] ?? ''}
                      onChange={(e) => setTierPct(tierPct.map((p, j) => (j === i ? e.target.value.replace(/[^0-9,.]/g, '') : p)))}
                    />
                  )}
                </Field>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Hapus tier ${i + 1}`}
                  onClick={() => {
                    set('tiers', form.tiers.filter((_, j) => j !== i));
                    setTierPct(tierPct.filter((_, j) => j !== i));
                  }}
                >
                  <TrashIcon />
                </Button>
              </div>
            ))}
            {form.tiers.length < 6 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  set('tiers', [...form.tiers, { minGmv: 0, bps: 0 }]);
                  setTierPct([...tierPct, '']);
                }}
              >
                <PlusIcon />
                Tambah tier
              </Button>
            ) : null}
          </div>
        </fieldset>

        <label className="flex items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            className="size-5 accent-[var(--accent)]"
            checked={form.active}
            onChange={(e) => set('active', e.target.checked)}
          />
          <span>Host aktif (muncul di jadwal dan dihitung kuota paket)</span>
        </label>
        {error ? (
          <p className="notice notice--error sm:col-span-2" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
