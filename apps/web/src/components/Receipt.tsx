import {
  formatBps,
  formatDuration,
  formatMonthId,
  formatRupiah,
  type PayBreakdown,
  type PayScheme,
} from '@sorot/shared';

/** A host's payslip as a thermal receipt: paper white in both modes. */
export function PayslipReceipt({
  shopName,
  hostName,
  month,
  breakdown: b,
  scheme,
  issued,
}: {
  shopName: string;
  hostName: string;
  month: string;
  breakdown: PayBreakdown;
  scheme: PayScheme;
  issued?: string;
}) {
  return (
    <article className="receipt" aria-label={`Slip gaji ${hostName}, ${formatMonthId(month)}`}>
      <div className="text-center">
        <div className="receipt__caps">{shopName}</div>
        <div className="mt-1 text-[12px] opacity-70">Slip gaji host live</div>
      </div>
      <div className="receipt__rule" />
      <div className="receipt__row">
        <span>Host</span>
        <span>{hostName}</span>
      </div>
      <div className="receipt__row">
        <span>Periode</span>
        <span>{formatMonthId(month)}</span>
      </div>
      <div className="receipt__row">
        <span>Sesi selesai</span>
        <span>{b.doneSessions}</span>
      </div>
      <div className="receipt__row">
        <span>Jam live</span>
        <span>{formatDuration(b.minutes)}</span>
      </div>
      <div className="receipt__row">
        <span>GMV</span>
        <span>{formatRupiah(b.gmv)}</span>
      </div>
      <div className="receipt__rule" />
      <div className="receipt__row">
        <span>Gaji pokok ({formatRupiah(scheme.hourlyRate)}/jam)</span>
        <span>{formatRupiah(b.basePay)}</span>
      </div>
      <div className="receipt__row">
        <span>Komisi {formatBps(b.appliedBps)}</span>
        <span>{formatRupiah(b.commission)}</span>
      </div>
      <div className="receipt__row">
        <span>Bonus kehadiran</span>
        <span>{formatRupiah(b.attendanceBonus)}</span>
      </div>
      {b.penalty > 0 ? (
        <div className="receipt__row">
          <span>Potongan ({b.noShows}x tidak hadir)</span>
          <span>-{formatRupiah(b.penalty)}</span>
        </div>
      ) : null}
      <div className="receipt__rule" />
      <div className="receipt__row receipt__total">
        <span>TOTAL</span>
        <span>{formatRupiah(b.total)}</span>
      </div>
      <div className="receipt__rule" />
      <p className="text-center text-[12px] opacity-70">
        {issued ? `Diterbitkan ${issued}` : 'Contoh slip'} · dihitung oleh Sorot
      </p>
    </article>
  );
}
