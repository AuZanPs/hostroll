/**
 * Midtrans over `fetch`: a Snap checkout for each 30-day pass, the status API
 * every notification is re-checked against, and the notification signature.
 * Sandbox unless MIDTRANS_IS_PRODUCTION is "true".
 */
import type { Bindings } from '../types';
import { sha512Hex, timingSafeEqual } from './crypto';

type Env = Pick<Bindings, 'MIDTRANS_SERVER_KEY' | 'MIDTRANS_IS_PRODUCTION'>;

const live = (env: Env) => env.MIDTRANS_IS_PRODUCTION === 'true';
const snapBase = (env: Env) =>
  live(env) ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
const coreBase = (env: Env) =>
  live(env) ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';

export const midtransConfigured = (env: Env) => Boolean(env.MIDTRANS_SERVER_KEY);

async function call<T>(env: Env, url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${btoa(`${env.MIDTRANS_SERVER_KEY}:`)}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => null)) as T | null;
  if (!res.ok || json === null) throw new Error(`midtrans_${res.status}`);
  return json;
}

export function createSnap(
  env: Env,
  input: { orderId: string; amount: number; itemName: string; email: string; finishUrl: string },
) {
  return call<{ token: string; redirect_url: string }>(
    env,
    `${snapBase(env)}/snap/v1/transactions`,
    'POST',
    {
      transaction_details: { order_id: input.orderId, gross_amount: input.amount },
      item_details: [
        { id: input.orderId, price: input.amount, quantity: 1, name: input.itemName.slice(0, 50) },
      ],
      customer_details: { email: input.email },
      callbacks: { finish: input.finishUrl },
      credit_card: { secure: true },
      expiry: { unit: 'hours', duration: 24 },
    },
  );
}

export type MidtransStatus = {
  order_id: string;
  status_code?: string;
  transaction_status?: string;
  fraud_status?: string;
  gross_amount?: string;
  payment_type?: string;
};

export function getStatus(env: Env, orderId: string) {
  return call<MidtransStatus>(env, `${coreBase(env)}/v2/${encodeURIComponent(orderId)}/status`, 'GET');
}

/** signature_key = SHA512(order_id + status_code + gross_amount + server key). */
export async function verifyNotification(
  env: Env,
  body: { order_id?: string; status_code?: string; gross_amount?: string; signature_key?: string },
): Promise<boolean> {
  if (!env.MIDTRANS_SERVER_KEY || !body.order_id || !body.signature_key) return false;
  const expected = await sha512Hex(
    `${body.order_id}${body.status_code ?? ''}${body.gross_amount ?? ''}${env.MIDTRANS_SERVER_KEY}`,
  );
  return timingSafeEqual(expected, body.signature_key);
}

/** Paid means settled, or a card capture Midtrans' fraud check accepted. */
export function isPaid(s: MidtransStatus): boolean {
  if (s.transaction_status === 'settlement') return true;
  return s.transaction_status === 'capture' && s.fraud_status === 'accept';
}

/** Money went back to the buyer after the order was paid. */
export function isReversed(s: MidtransStatus): boolean {
  return ['refund', 'partial_refund', 'chargeback', 'partial_chargeback'].includes(s.transaction_status ?? '');
}

export function isDead(s: MidtransStatus): boolean {
  return ['deny', 'cancel', 'expire', 'failure'].includes(s.transaction_status ?? '');
}
