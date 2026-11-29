/** Rupiah amounts are whole integers everywhere: no sen, no floats. */
const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  // Intl puts a non-breaking space after "Rp"; keep it so the figure never wraps.
  return rupiah.format(Math.round(amount));
}

/** "Rp12,5 jt" style for dashboard tiles where space is tight. */
export function formatRupiahShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (abs >= 1_000_000_000) return `${sign}Rp${fmt(abs / 1_000_000_000)} M`;
  if (abs >= 1_000_000) return `${sign}Rp${fmt(abs / 1_000_000)} jt`;
  if (abs >= 1_000) return `${sign}Rp${fmt(abs / 1_000)} rb`;
  return formatRupiah(amount);
}

/** Basis points to a readable percent: 150 -> "1,5%". */
export function formatBps(bps: number): string {
  return `${(bps / 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
}
