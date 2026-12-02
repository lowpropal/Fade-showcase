'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const auth = fs.readFileSync(path.join(root, 'assets/js/supabase-auth.js'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/202612020004_fade_master_upsert_deduplicate_payload.sql'), 'utf8');

for (const [sheet, message] of [
  ['Invoice_Collection', 'invoice yang sudah tersimpan dipertahankan'],
  ['Sales_Monthly', 'target dan rekap sebelumnya dipertahankan'],
  ['Invoice_Detail', 'rincian produk yang sudah tersimpan dipertahankan'],
  ['Client_Reward_Tracking', 'data reward sebelumnya dipertahankan'],
  ['Consignment_Saldo', 'saldo Consignment sebelumnya dipertahankan']
]) {
  assert.match(admin, new RegExp(sheet + '[\\s\\S]{0,180}' + message, 'i'), `${sheet} must warn and preserve data when the sheet is absent`);
}

assert.match(admin, /preserveSalesMonthlyValues\(newTargets, FADE_STORE\.getSalesMonthlyMetrics\(\)\)/, 'Sales_Monthly import must merge blanks by Sales/month key');
assert.match(admin, /preserveRewardValues\(newRewards, FADE_STORE\.getRewards\(\)\)/, 'reward import must merge blank/invalid fields by Reward_ID');
assert.match(admin, /previous\[property\] != null/, 'blank Consignment fields must retain the previous client/SKU values');
assert.match(admin, /function keepPrevious\(field, value\)[\s\S]{0,120}missingFields\.has\(field\) && existingInvoice/, 'blank invoice fields must retain the prior Invoice_ID values');
assert.match(admin, /existingInvoice && existingInvoice\.productItems/, 'missing or invalid invoice details must retain the existing detail set');
assert.match(auth, /\['rewards', 'targets', 'payments', 'consignment'\][\s\S]{0,150}if \(payload\[key\] === null\) delete payload\[key\]/, 'absent optional sheets must be omitted from the import RPC payload');

for (const table of ['fade_invoices', 'fade_rewards', 'fade_targets', 'fade_payment_ledger', 'fade_consignment_balances']) {
  assert.doesNotMatch(migration, new RegExp(`delete\\s+from\\s+public\\.${table}\\b`, 'i'), `${table} import must not clear rows omitted from a workbook`);
}

console.log('PASS: missing sheets and blank stable-ID fields preserve existing data; imports use upsert-only dataset writes.');
