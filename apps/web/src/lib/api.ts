/**
 * Every server call goes through `api()`. Same origin in production (the
 * Worker serves the app) and in dev (Vite proxies /api to wrangler dev), so
 * the session cookie always travels.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: { error?: string; [key: string]: unknown },
  ) {
    super(body.error ?? `http_${status}`);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(path, {
    credentials: 'include',
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, data as { error?: string });
  return data;
}

/** One sentence for the person, from an API error code. */
export function errorText(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Koneksi terputus. Coba lagi sebentar lagi.';
  switch (err.body.error) {
    case 'host_limit':
      return `Paket kamu memuat ${String(err.body.limit)} host aktif. Naikkan paket atau nonaktifkan host lain.`;
    case 'host_clash':
      return 'Host ini sudah punya jadwal live di jam yang sama.';
    case 'plan_required':
      return 'Fitur ini ada di paket Toko dan Studio.';
    case 'host_has_history':
      return 'Host ini sudah punya jadwal atau slip gaji. Nonaktifkan saja supaya riwayat gajinya tetap ada.';
    case 'rate_limited':
      return 'Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi.';
    case 'checkout_closed':
      return 'Pembayaran belum dibuka. Coba lagi nanti.';
    case 'invalid': {
      const issues = err.body.issues as { message: string }[] | undefined;
      return issues?.[0]?.message ?? 'Periksa lagi isian kamu.';
    }
    case 'unauthorized':
      return 'Sesi kamu berakhir. Masuk lagi.';
    default:
      return 'Ada yang salah di server. Coba lagi.';
  }
}
