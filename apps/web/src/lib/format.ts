/** Digits only, for rupiah inputs typed as "1.500.000". */
export function parseRupiah(text: string): number {
  const digits = text.replace(/[^0-9]/g, '');
  return digits ? Math.min(Number(digits), 100_000_000_000) : 0;
}

export function groupDigits(n: number): string {
  return n === 0 ? '' : n.toLocaleString('id-ID');
}

/** "1,5" (percent, Indonesian decimal comma) to basis points. */
export function percentToBps(text: string): number {
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? Math.round(Math.max(0, Math.min(n, 50)) * 100) : 0;
}

export function bpsToPercent(bps: number): string {
  return bps === 0 ? '' : String(bps / 100).replace('.', ',');
}
