import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractFirebaseErrorCode,
  formatFirebaseAuthError,
  formatFirestoreSyncError,
  sanitizeFirestoreDocId,
  sanitizeStoreSlug,
  sortByTimestampDesc,
} from './firebaseHelpers';

test('sanitizeFirestoreDocId strips unsafe characters and enforces minimum length', () => {
  assert.equal(sanitizeFirestoreDocId('LN-SIM-123456'), 'LN-SIM-123456');
  assert.equal(sanitizeFirestoreDocId('ref/with spaces#1'), 'ref-with-spaces-1');
  const shortFallback = sanitizeFirestoreDocId('a', 'tx');
  assert.ok(shortFallback.startsWith('tx-'));
  assert.ok(shortFallback.length >= 3);
});

test('sanitizeStoreSlug enforces firestore.rules minLength 2 and allowed pattern', () => {
  assert.equal(sanitizeStoreSlug('toko_digital-01'), 'toko_digital-01');
  assert.equal(sanitizeStoreSlug('a'), 'kantorlynk');
  assert.equal(sanitizeStoreSlug('   '), 'kantorlynk');
  assert.equal(sanitizeStoreSlug('lynk.id/toko-saya!'), 'lynkidtoko-saya');
});

test('sortByTimestampDesc sorts newest items first without mutating input array', () => {
  const input = [
    { id: 'old', ts: 1000 },
    { id: 'newest', ts: 3000 },
    { id: 'mid', ts: 2000 },
  ];
  const sorted = sortByTimestampDesc(input, (item) => item.ts);
  assert.deepEqual(
    sorted.map((i) => i.id),
    ['newest', 'mid', 'old']
  );
  assert.equal(input[0].id, 'old');
});

test('formatFirebaseAuthError maps popup-blocked and unauthorized-domain with new-tab suggestion', () => {
  const popupErr = formatFirebaseAuthError({ code: 'auth/popup-blocked' });
  assert.equal(popupErr.code, 'auth/popup-blocked');
  assert.equal(popupErr.suggestNewTab, true);
  assert.match(popupErr.message, /Popup login Google diblokir/i);

  const domainErr = formatFirebaseAuthError(
    new Error('Firebase: Error (auth/unauthorized-domain).')
  );
  assert.equal(extractFirebaseErrorCode(new Error('Firebase: Error (auth/unauthorized-domain).')), 'auth/unauthorized-domain');
  assert.equal(domainErr.suggestNewTab, true);
  assert.match(domainErr.message, /Domain ini belum terdaftar/i);

  const closedErr = formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' });
  assert.equal(closedErr.suggestNewTab, false);
});

test('formatFirestoreSyncError parses JSON FirestoreErrorInfo cleanly', () => {
  const jsonErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'get',
      path: 'users/abc/settings/lynk',
    })
  );
  assert.match(formatFirestoreSyncError(jsonErr), /Izin akses Cloud Firestore ditolak/i);

  const indexErr = new Error(
    JSON.stringify({
      error: 'The query requires an index.',
      operationType: 'list',
      path: 'users/abc/transactions',
    })
  );
  assert.match(formatFirestoreSyncError(indexErr), /membutuhkan indeks/i);
});
