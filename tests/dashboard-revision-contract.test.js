const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const sales = fs.readFileSync(path.join(root, 'sales.html'), 'utf8');
const engine = require(path.join(root, 'assets/js/engine/business-engine.js'));

test('dashboard cards follow the November closing data and approved display scope', () => {
  for (const page of [admin, sales]) {
    assert.doesNotMatch(page, /data-kpi="invoices"/, 'Invoice & Outlet card is removed');
    assert.doesNotMatch(page, /2026-11-22|22 Nov|22\/11\/2026/, 'dashboard date cutoff is no longer stale');
    assert.match(page, /Collection/, 'payment KPI is labeled Collection');
    assert.match(page, /Achievement Collection belum tersedia · target belum ada di master/,
      'Collection target absence is shown instead of an invented percentage');
    assert.match(page, /QTY Pencapaian \/ QTY Target/,
      'sales KPI names the actual and target quantity ratio');
  }

  assert.equal(engine.averageAchievement(40, 60), 50);
  assert.equal(engine.averageAchievement(40, null), null,
    'combined achievement is not reported without Collection target data');
});

test('payment entry defaults to today instead of the November reporting cutoff', () => {
  assert.doesNotMatch(admin, /id="payDateInput"[^>]*value="2026-11-30"/);
  assert.match(admin, /function getTodayLocalIso\(\)/);
  assert.match(admin, /payDateInput'\)\.value = getTodayLocalIso\(\)/);
  assert.match(admin, /\.value \|\| getTodayLocalIso\(\)/);
});
