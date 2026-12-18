import { readFile } from 'node:fs/promises';

// Safe deployment smoke check. An anonymous API key is NOT a customer JWT;
// the deliberately nonexistent reference can never start a real payment.
const source = await readFile('.env.production', 'utf8');
const config = Object.fromEntries(source.split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line)).map((line) => {
  const split = line.indexOf('=');
  return [line.slice(0, split), line.slice(split + 1).trim().replace(/^['"]|['"]$/g, '')];
}));
const url = new URL('/functions/v1/ngenius-create-payment', config.VITE_SUPABASE_URL);
const publicKey = config.VITE_SUPABASE_ANON_KEY;
if (!publicKey) throw new Error('A public Supabase anonymous key is required. No secret key is used.');
const response = await fetch(url, {
  method: 'POST', signal: AbortSignal.timeout(15000),
  headers: { apikey: publicKey, Authorization: `Bearer ${publicKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ paymentReference: 'preflight-disabled-check-nonexistent' }),
});
const data = await response.json();
if (response.status !== 503 || data.error !== 'Online payment is not available yet.') throw new Error(`Disabled-payment check did not pass (HTTP ${response.status}); no customer checkout was attempted.`);
console.log('PASS: deployed function refuses new payments because the server switch is off. No order, payment or database write was performed.');
