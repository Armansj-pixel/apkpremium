import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('rules enforce default-deny global safety net and rules_version 2', () => {
  assert.match(rulesContent, /rules_version = '2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('rules validate all blueprint collections and enforce email_verified', () => {
  const requiredCollections = ['products', 'stock_items', 'orders', 'admins', 'store_settings', 'test'];
  for (const col of requiredCollections) {
    assert.ok(rulesContent.includes(`match /${col}/`), `Missing match block for ${col}`);
  }
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));
});

test('rules enforce hasOnly, isValidId, and terminal state locking on orders', () => {
  assert.ok(rulesContent.includes('isValidProduct(incoming())'));
  assert.ok(rulesContent.includes('isValidStockItem(incoming())'));
  assert.ok(rulesContent.includes('isValidOrder(incoming())'));
  assert.ok(rulesContent.includes("existing().status == 'pending'"));
  assert.ok(rulesContent.includes("affectedKeys().hasOnly(['status', 'payUrl', 'updatedAt'])"));
});
