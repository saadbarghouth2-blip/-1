import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Local-only validation: no network, database, charge, deployment or secret output.
const filename = resolve(process.argv[2] || '.env.ngenius.local');
let contents;
try { contents = await readFile(filename, 'utf8'); }
catch { console.error('Missing local N-Genius settings. Copy .env.ngenius.example to .env.ngenius.local and fill it securely.'); process.exit(1); }
const entries = contents.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#')).map((line) => {
  const separator = line.indexOf('=');
  const key = line.slice(0, separator).trim();
  let value = line.slice(separator + 1).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
  return [key, value];
});
const config = Object.fromEntries(entries);
const failures = [];
for (const key of ['NGENIUS_API_KEY', 'NGENIUS_OUTLET_REFERENCE', 'NGENIUS_WEBHOOK_HEADER_VALUE']) {
  if (!config[key] || /REPLACE|YOUR_|EXAMPLE/i.test(config[key])) failures.push(`${key}: missing or placeholder`);
}
if (!['sandbox', 'live'].includes(config.NGENIUS_ENVIRONMENT)) failures.push('NGENIUS_ENVIRONMENT: choose sandbox or live');
if (!['true', 'false'].includes(config.NGENIUS_PAYMENTS_ENABLED)) failures.push('NGENIUS_PAYMENTS_ENABLED: explicit true/false required');
if (!config.NGENIUS_REALM) failures.push('NGENIUS_REALM: missing');
if ((config.NGENIUS_WEBHOOK_HEADER_VALUE || '').length < 32) failures.push('NGENIUS_WEBHOOK_HEADER_VALUE: at least 32 random characters required');
if (!/^[A-Za-z0-9-]+$/.test(config.NGENIUS_WEBHOOK_HEADER_NAME || '')) failures.push('NGENIUS_WEBHOOK_HEADER_NAME: invalid');
try {
  const site = new URL(config.NGENIUS_SITE_URL);
  if (site.protocol !== 'https:' || site.username || site.password || site.search || site.hash) throw new Error();
} catch { failures.push('NGENIUS_SITE_URL: secure HTTPS store origin required'); }
if (config.NGENIUS_ENVIRONMENT === 'sandbox' && !(config.NGENIUS_TEST_USER_IDS || '').split(',').some((id) => /^[0-9a-f-]{36}$/i.test(id.trim()))) failures.push('NGENIUS_TEST_USER_IDS: specify at least one test user UUID');
if (Object.keys(config).some((key) => key.startsWith('VITE_'))) failures.push('This file must contain server-only variables, not VITE_* browser settings');
if (failures.length) {
  console.error('N-Genius preflight failed (values are never displayed):\n' + failures.map((failure) => `- ${failure}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Local settings validated. Environment: ${config.NGENIUS_ENVIRONMENT}. New payments: ${config.NGENIUS_PAYMENTS_ENABLED === 'true' ? 'enabled in this file' : 'disabled in this file'}.`);
  console.log('No network request or database change was made. Deployment, provider credentials, webhooks and UAT remain unverified.');
}
