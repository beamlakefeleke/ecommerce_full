/**
 * Adds the multi-actor token/id variables to the Postman environment so it matches the
 * collection. Idempotent. Run: node postman/add-env-vars.mjs (from backend/).
 */
import { readFileSync, writeFileSync } from 'fs';

const FILE = new URL('./6amMart.postman_environment.json', import.meta.url);
const env = JSON.parse(readFileSync(FILE, 'utf8'));

const add = [
  ['vendor_token', ''],
  ['vendor_refresh_token', ''],
  ['delivery_token', ''],
  ['delivery_refresh_token', ''],
  ['admin_token', ''],
  ['admin_refresh_token', ''],
  ['vendor_email', 'vendor@example.com'],
  ['vendor_phone', '+15550000002'],
  ['driver_phone', '+15550000003'],
  ['admin_email', 'admin@addismart.com'],
  ['last_approval_id', ''],
  ['last_category_id', ''],
  ['last_withdraw_id', ''],
  ['last_zone_id', ''],
];

env.values = env.values || [];
const have = new Set(env.values.map((v) => v.key));
for (const [key, value] of add) {
  if (!have.has(key)) {
    env.values.push({ key, value, type: key.includes('token') ? 'secret' : 'default', enabled: true });
  }
}

writeFileSync(FILE, JSON.stringify(env, null, 2) + '\n', 'utf8');
console.log(`Environment updated: ${env.values.length} variables.`);
