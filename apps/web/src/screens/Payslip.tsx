import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { formatDateId, wibDate, type Payslip as PayslipData } from '@sorot/shared';
import { Loading, Wordmark } from '../components/Chrome';
import { PayslipReceipt } from '../components/Receipt';
import { api, ApiError } from '../lib/api';

/** The page a host opens from the link their shop sent. No account needed. */
export function Payslip() {
  const { token = '' } = useParams();
  const { data, isPending, error } = useQuery({
    queryKey: ['slip', token],
    queryFn: () => api<{ payslip: PayslipData }>(`/api/public/payslip/${encodeURIComponent(token)}`).then((r) => r.payslip),
    retry: false,
  });
  return (
    <main className="min-h-dvh bg-muted px-4 py-12">
      <div className="mx-auto max-w-[420px]">
        <div className="mb-8 flex justify-center">
          <Wordmark />
        </div>
        {isPending ? (
          <Loading />
        ) : error ? (
          <p className="notice text-center">
            {error instanceof ApiError && error.status === 404
              ? 'Slip ini tidak ditemukan. Minta link terbaru ke toko kamu.'
              : 'Slip belum bisa dibuka. Coba lagi sebentar lagi.'}
          </p>
        ) : (
          <>
            <PayslipReceipt
              shopName={data.shopName}
              hostName={data.hostName}
              month={data.month}
              breakdown={data.breakdown}
              scheme={data.scheme}
              issued={formatDateId(wibDate(data.issuedAt))}
            />
            <p className="mt-10 text-center text-sm text-muted-foreground">
              Ada yang tidak sesuai? Hubungi admin toko kamu. Sorot hanya menghitung dari jadwal dan GMV yang dicatat toko.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
