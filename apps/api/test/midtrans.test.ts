import { describe, expect, it } from 'vitest';
import { isDead, isPaid, verifyNotification } from '../src/lib/midtrans';
import { sha512Hex } from '../src/lib/crypto';
import { csvField } from '../src/lib/payroll';

const env = { MIDTRANS_SERVER_KEY: 'SB-Mid-server-test', MIDTRANS_IS_PRODUCTION: 'false' };

describe('Midtrans notification', () => {
  it('accepts the documented signature and rejects a tampered one', async () => {
    const body = { order_id: 'HRL-1', status_code: '200', gross_amount: '149000.00' };
    const signature_key = await sha512Hex(`HRL-1200149000.00${env.MIDTRANS_SERVER_KEY}`);
    expect(await verifyNotification(env, { ...body, signature_key })).toBe(true);
    expect(await verifyNotification(env, { ...body, gross_amount: '1.00', signature_key })).toBe(false);
    expect(await verifyNotification({ MIDTRANS_SERVER_KEY: '' }, { ...body, signature_key })).toBe(false);
  });

  it('reads paid and dead states', () => {
    expect(isPaid({ order_id: 'a', transaction_status: 'settlement' })).toBe(true);
    expect(isPaid({ order_id: 'a', transaction_status: 'capture', fraud_status: 'accept' })).toBe(true);
    expect(isPaid({ order_id: 'a', transaction_status: 'capture', fraud_status: 'challenge' })).toBe(false);
    expect(isPaid({ order_id: 'a', transaction_status: 'pending' })).toBe(false);
    expect(isDead({ order_id: 'a', transaction_status: 'expire' })).toBe(true);
  });
});

describe('csvField', () => {
  it('quotes and defuses spreadsheet formulas', () => {
    expect(csvField('Rara')).toBe('Rara');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvField(1500)).toBe('1500');
  });
});
