import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { PLANS, formatDateId, formatRupiah, wibDate, type PlanId } from '@sorot/shared';
import { Button } from '../components/Button';
import { Loading, PageHead } from '../components/Chrome';
import { api, errorText } from '../lib/api';
import { PricingCards } from './Landing';

type BillingData = {
  checkoutOpen: boolean;
  sandbox: boolean;
  devSettle: boolean;
  plan: PlanId;
  planUntil: number | null;
  payments: {
    id: string;
    plan: 'toko' | 'studio';
    amount: number;
    status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
    method: string | null;
    createdAt: number;
    paidAt: number | null;
  }[];
};

const STATUS: Record<BillingData['payments'][number]['status'], string> = {
  pending: 'Menunggu bayar',
  paid: 'Lunas',
  failed: 'Gagal',
  expired: 'Kedaluwarsa',
  refunded: 'Dikembalikan',
};

export function Billing() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [message, setMessage] = useState<string | null>(null);
  const { data, isPending, isError } = useQuery({
    queryKey: ['billing'],
    queryFn: () => api<BillingData>('/api/billing'),
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['billing'] });
    await queryClient.invalidateQueries({ queryKey: ['me'] });
  };

  // Back from Midtrans: ?order=<id>. Read its status once instead of waiting
  // for the notification.
  const order = params.get('order');
  const synced = useRef(false);
  useEffect(() => {
    if (!order || synced.current) return;
    synced.current = true;
    api<{ status: string }>(`/api/billing/sync/${encodeURIComponent(order)}`, { method: 'POST' })
      .then(async (r) => {
        setMessage(r.status === 'paid' ? 'Pembayaran diterima. Paket kamu sudah aktif.' : 'Pembayaran belum kami terima. Status di bawah akan berubah setelah lunas.');
        await refresh();
      })
      .catch(() => setMessage('Status pembayaran belum bisa dibaca. Coba muat ulang sebentar lagi.'));
    const next = new URLSearchParams(params);
    next.delete('order');
    setParams(next, { replace: true });
  }, [order]);

  const checkout = useMutation({
    mutationFn: (plan: 'toko' | 'studio') =>
      api<{ orderId: string; redirectUrl: string; simulated: boolean }>('/api/billing/checkout', {
        method: 'POST',
        json: { plan },
      }),
    onSuccess: async (r) => {
      if (r.simulated) {
        setMessage(`Pesanan ${r.orderId} dibuat dalam mode uji lokal. Tandai lunas di riwayat di bawah.`);
        await refresh();
        return;
      }
      window.location.assign(r.redirectUrl);
    },
    onError: (err) => setMessage(errorText(err)),
  });
  const devSettle = useMutation({
    mutationFn: (id: string) => api(`/api/billing/dev/settle/${encodeURIComponent(id)}`, { method: 'POST' }),
    onSuccess: async () => {
      setMessage('Pesanan uji ditandai lunas. Paket kamu sudah aktif.');
      await refresh();
    },
    onError: (err) => setMessage(errorText(err)),
  });

  // From the pricing page: /daftar?paket=toko lands here with the plan picked.
  const wantedPlan = params.get('paket');
  if (isPending) return <Loading />;
  if (isError) return <p className="notice notice--error">Data langganan gagal dimuat.</p>;

  const current = PLANS[data.plan];
  return (
    <>
      <PageHead
        title="Langganan"
        description={
          data.plan === 'gratis'
            ? 'Kamu di paket Gratis. Pilih paket untuk menambah host dan membuka link slip gaji.'
            : `Paket ${current.name} aktif sampai ${formatDateId(wibDate(data.planUntil ?? Date.now()))}.`
        }
      />
      {message ? (
        <p className="notice mb-6" role="status">
          {message}
        </p>
      ) : null}
      {!data.checkoutOpen && !data.devSettle ? (
        <p className="notice notice--warn mb-6">Pembayaran belum dibuka. Paket berbayar bisa dibeli segera.</p>
      ) : null}
      {data.checkoutOpen && data.sandbox ? (
        <p className="notice notice--warn mb-6">Midtrans masih mode sandbox: pembayaran ini tidak menarik uang sungguhan.</p>
      ) : null}
      {wantedPlan === 'toko' || wantedPlan === 'studio' ? (
        <p className="notice mb-6">
          Kamu memilih paket {PLANS[wantedPlan].name}.{' '}
          <button type="button" className="font-semibold underline underline-offset-4" onClick={() => checkout.mutate(wantedPlan)}>
            Bayar {formatRupiah(PLANS[wantedPlan].priceIdr)}
          </button>
        </p>
      ) : null}
      <PricingCards current={data.plan} onPick={(p) => checkout.mutate(p)} />
      <p className="mt-4 text-sm text-muted-foreground">
        Bayar dengan QRIS, GoPay, ShopeePay, virtual account bank, atau kartu. Pindah ke paket lain berlaku saat itu juga dan
        masa aktif dihitung ulang 30 hari.
      </p>

      <section className="mt-12">
        <h2 className="section-title">Riwayat pembayaran</h2>
        {data.payments.length === 0 ? (
          <p className="mt-3 text-muted-foreground">Belum ada pembayaran.</p>
        ) : (
          <div className="card mt-4 overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Paket</th>
                  <th className="num">Jumlah</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {formatDateId(wibDate(p.createdAt))}
                      <div className="text-[13px] text-muted-foreground">{p.id}</div>
                    </td>
                    <td>{PLANS[p.plan].name}</td>
                    <td className="num">{formatRupiah(p.amount)}</td>
                    <td>
                      <span className={p.status === 'paid' ? 'chip chip--ok' : p.status === 'pending' ? 'chip' : 'chip chip--bad'}>
                        {STATUS[p.status]}
                      </span>
                    </td>
                    <td className="num">
                      {p.status === 'pending' && data.devSettle && !data.checkoutOpen ? (
                        <Button size="sm" variant="secondary" pending={devSettle.isPending} onClick={() => devSettle.mutate(p.id)}>
                          Tandai lunas (uji)
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
