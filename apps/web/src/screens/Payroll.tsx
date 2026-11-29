import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  PLANS,
  formatBps,
  formatDuration,
  formatMonthId,
  formatRupiah,
  formatRupiahShort,
  wibDate,
  type PayrollRow,
} from '@sorot/shared';
import { Button } from '../components/Button';
import { Empty, Loading, PageHead } from '../components/Chrome';
import { Dialog } from '../components/Dialog';
import { PayslipReceipt } from '../components/Receipt';
import { ChevronLeftIcon, ChevronRightIcon, CopyIcon, DownloadIcon, LinkIcon, SlipIcon } from '../components/icons';
import { api, errorText } from '../lib/api';
import { useHosts, useMe } from '../lib/queries';

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const slipUrl = (token: string) => `${window.location.origin}/slip/${token}`;

export function Payroll() {
  const [params, setParams] = useSearchParams();
  const thisMonth = wibDate(Date.now()).slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(params.get('bulan') ?? '') ? params.get('bulan')! : thisMonth;
  const me = useMe();
  const plan = PLANS[me.data?.workspace?.effectivePlan ?? 'gratis'];
  const { data, isPending, isError } = useQuery({
    queryKey: ['payroll', month],
    queryFn: () => api<{ rows: PayrollRow[] }>(`/api/payroll?month=${month}`).then((r) => r.rows),
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data?.find((r) => r.hostId === openId) ?? null;
  const total = data?.reduce((n, r) => n + r.breakdown.total, 0) ?? 0;
  const gmv = data?.reduce((n, r) => n + r.breakdown.gmv, 0) ?? 0;

  return (
    <>
      <PageHead
        title="Gaji host"
        description={`Periode ${formatMonthId(month)}. Dihitung dari sesi yang sudah diisi hasilnya.`}
        action={
          <>
            <div className="flex">
              <Button variant="secondary" size="icon" aria-label="Bulan sebelumnya" onClick={() => setParams({ bulan: shiftMonth(month, -1) })}>
                <ChevronLeftIcon />
              </Button>
              <Button variant="secondary" className="mx-1" onClick={() => setParams({ bulan: thisMonth })}>
                Bulan ini
              </Button>
              <Button variant="secondary" size="icon" aria-label="Bulan berikutnya" onClick={() => setParams({ bulan: shiftMonth(month, 1) })}>
                <ChevronRightIcon />
              </Button>
            </div>
            {plan.id === 'gratis' ? (
              <Button variant="secondary" disabled title="Ada di paket Toko dan Studio">
                <DownloadIcon />
                Ekspor CSV
              </Button>
            ) : (
              <a className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-button)] bg-secondary px-4 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--line)] hover:bg-accent" href={`/api/payroll/export.csv?month=${month}`}>
                <DownloadIcon size={18} />
                Ekspor CSV
              </a>
            )}
          </>
        }
      />
      {isPending ? (
        <Loading />
      ) : isError ? (
        <p className="notice notice--error">Rekap gaji gagal dimuat.</p>
      ) : data.length === 0 ? (
        <Empty title="Belum ada host aktif atau sesi di bulan ini." />
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <div className="card p-5">
              <div className="metric__label">Total gaji</div>
              <div className="metric__value mt-1 text-gold">{formatRupiahShort(total)}</div>
              <div className="mt-1 text-sm text-muted-foreground">{formatRupiah(total)}</div>
            </div>
            <div className="card p-5">
              <div className="metric__label">GMV dari live</div>
              <div className="metric__value mt-1">{formatRupiahShort(gmv)}</div>
            </div>
            <div className="card p-5">
              <div className="metric__label">Biaya host terhadap GMV</div>
              <div className="metric__value mt-1">{gmv > 0 ? `${((total / gmv) * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : '–'}</div>
            </div>
          </div>
          <div className="card overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Host</th>
                  <th className="num">Jam live</th>
                  <th className="num">GMV</th>
                  <th className="num">Pokok</th>
                  <th className="num">Komisi</th>
                  <th className="num">Bonus</th>
                  <th className="num">Potongan</th>
                  <th className="num">Total</th>
                  <th>Slip</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.hostId}>
                    <td>
                      <button type="button" className="text-left font-medium underline-offset-4 hover:underline" onClick={() => setOpenId(r.hostId)}>
                        {r.hostName}
                      </button>
                      <div className="text-[13px] text-muted-foreground">
                        {r.breakdown.doneSessions} sesi{r.breakdown.noShows ? ` · ${r.breakdown.noShows} absen` : ''}
                      </div>
                    </td>
                    <td className="num">{formatDuration(r.breakdown.minutes)}</td>
                    <td className="num">{formatRupiah(r.breakdown.gmv)}</td>
                    <td className="num">{formatRupiah(r.breakdown.basePay)}</td>
                    <td className="num">
                      {formatRupiah(r.breakdown.commission)}
                      <div className="text-[13px] text-muted-foreground">{formatBps(r.breakdown.appliedBps)}</div>
                    </td>
                    <td className="num">{formatRupiah(r.breakdown.attendanceBonus)}</td>
                    <td className="num">{r.breakdown.penalty ? `-${formatRupiah(r.breakdown.penalty)}` : formatRupiah(0)}</td>
                    <td className="num font-semibold">{formatRupiah(r.breakdown.total)}</td>
                    <td>
                      <Button variant="secondary" size="sm" onClick={() => setOpenId(r.hostId)}>
                        <SlipIcon />
                        {r.payslip ? 'Lihat' : 'Buat'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {open ? <SlipDialog row={open} month={month} canShare={plan.payslipLinks} shopName={me.data?.workspace?.name ?? ''} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

function SlipDialog({
  row,
  month,
  canShare,
  shopName,
  onClose,
}: {
  row: PayrollRow;
  month: string;
  canShare: boolean;
  shopName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const hosts = useHosts();
  const host = hosts.data?.find((h) => h.id === row.hostId);
  const [token, setToken] = useState(row.payslip?.token ?? null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = row.payslip !== null && row.payslip.total !== row.breakdown.total;
  const issue = useMutation({
    mutationFn: () =>
      api<{ payslip: { token: string } }>('/api/payroll/issue', { method: 'POST', json: { hostId: row.hostId, month } }),
    onSuccess: async (r) => {
      setToken(r.payslip.token);
      await queryClient.invalidateQueries({ queryKey: ['payroll', month] });
    },
    onError: (err) => setError(errorText(err)),
  });
  const message = token
    ? `Halo ${row.hostName}, ini slip gaji live ${formatMonthId(month)}: ${slipUrl(token)}`
    : '';
  const phone = host?.phone.replace(/\D/g, '').replace(/^0/, '62') ?? '';

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Slip gaji ${row.hostName}`}
      description={formatMonthId(month)}
      footer={
        canShare ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Tutup
            </Button>
            <Button variant="primary" pending={issue.isPending} onClick={() => issue.mutate()}>
              <LinkIcon />
              {token ? (changed ? 'Perbarui slip' : 'Terbitkan ulang') : 'Terbitkan slip'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Tutup
            </Button>
            <Link to="/app/langganan" className="inline-flex h-11 items-center rounded-[var(--radius-button)] bg-primary px-4 text-sm font-semibold text-primary-foreground">
              Buka link slip di paket Toko
            </Link>
          </>
        )
      }
    >
      <div className="rounded-[var(--radius-card)] bg-muted px-4 py-6">
        {host ? (
          <PayslipReceipt
            shopName={shopName}
            hostName={row.hostName}
            month={month}
            breakdown={row.breakdown}
            scheme={{
              hourlyRate: host.hourlyRate,
              commissionBps: host.commissionBps,
              tiers: host.tiers,
              attendanceBonus: host.attendanceBonus,
              noShowPenalty: host.noShowPenalty,
            }}
          />
        ) : (
          <Loading />
        )}
      </div>
      {changed ? (
        <p className="notice notice--warn mt-4">Angka berubah sejak slip terakhir diterbitkan. Perbarui supaya host melihat yang terbaru.</p>
      ) : null}
      {token ? (
        <div className="mt-5 space-y-3">
          <p className="text-sm text-muted-foreground">Host membuka slip ini tanpa perlu akun. Link tetap sama setiap kali diperbarui.</p>
          <div className="flex gap-2">
            <input className="control flex-1 text-sm" readOnly value={slipUrl(token)} aria-label="Link slip" onFocus={(e) => e.target.select()} />
            <Button
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(slipUrl(token));
                setCopied(true);
              }}
            >
              <CopyIcon />
              {copied ? 'Tersalin' : 'Salin'}
            </Button>
          </div>
          <a
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-button)] bg-secondary text-sm font-semibold shadow-[inset_0_0_0_1px_var(--line)] hover:bg-accent"
            href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Kirim lewat WhatsApp
          </a>
        </div>
      ) : null}
      {error ? (
        <p className="notice notice--error mt-4" role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
