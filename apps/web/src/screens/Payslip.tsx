import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { formatDateId, wibDate, type Payslip as PayslipData } from '@hostroll/shared';
import { ErrorState, Wordmark } from '../components/Chrome';
import { PayslipReceipt } from '../components/Receipt';
import { ReceiptSkeleton } from '../components/Skeleton';
import { api, ApiError } from '../lib/api';
import { useTitle } from '../lib/title';

/** The page a host opens from the link their shop sent. No account needed. */
export function Payslip() {
  const { token = '' } = useParams();
  const { data, isPending, error, refetch, isFetching } = useQuery({
    queryKey: ['slip', token],
    queryFn: () => api<{ payslip: PayslipData }>(`/api/public/payslip/${encodeURIComponent(token)}`).then((r) => r.payslip),
    retry: false,
  });
  useTitle(data ? `Payslip for ${data.hostName}` : 'Payslip');
  const missing = error instanceof ApiError && error.status === 404;
  return (
    <main id="main" className="min-h-dvh bg-muted px-4 pt-12 pb-[max(48px,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-[420px]">
        <div className="mb-8 flex justify-center">
          <Wordmark />
        </div>
        {isPending ? (
          <ReceiptSkeleton />
        ) : error ? (
          missing ? (
            <div className="border-y border-border py-6 text-center" role="alert">
              <p className="font-medium">We could not find this payslip.</p>
              <p className="mt-2 text-muted-foreground">Ask your shop to send you the latest link.</p>
            </div>
          ) : (
            <ErrorState message="This payslip did not open." onRetry={() => refetch()} retrying={isFetching} />
          )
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
              Something looks wrong? Contact your shop’s admin. Hostroll only works out pay from the schedule and GMV your shop
              recorded.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
