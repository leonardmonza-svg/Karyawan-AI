import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLynkSignature,
  parseLynkWebhookPayload,
  verifyLynkSignature,
} from './lynkWebhook';

test('verifyLynkSignature accepts valid HMAC-SHA256 hex signature and rejects invalid ones', () => {
  const secret = 'test-merchant-key-lynk-9988';
  const rawBody = JSON.stringify({ event: 'payment.received', data: { refId: 'LN-1001' } });
  const sig = computeLynkSignature(rawBody, secret);

  assert.equal(verifyLynkSignature(rawBody, sig, secret), true);
  assert.equal(verifyLynkSignature(rawBody, `sha256=${sig}`, secret), true);
  assert.equal(verifyLynkSignature(rawBody, 'deadbeef', secret), false);
  assert.equal(verifyLynkSignature(rawBody, sig, 'wrong-secret'), false);
  assert.equal(verifyLynkSignature(rawBody, undefined, secret), false);
  assert.equal(verifyLynkSignature(rawBody, sig, ''), false);
});

test('parseLynkWebhookPayload parses nested official Lynk.id message_data structure', () => {
  const payload = {
    event: 'payment.received',
    data: {
      message_id: 'MSG-2026-881',
      message_data: {
        refId: 'LN-88123',
        customer: {
          name: 'Rina Kusuma',
          email: 'rina@example.com',
          phone: '+628123456789',
        },
        items: [{ title: 'Playbook Scale-Up Konten Kreator 2026', price: 129000 }],
        totals: { grandTotal: 129000 },
        payment_method: 'QRIS',
      },
    },
  };

  const parsed = parseLynkWebhookPayload(payload, {
    source: 'lynk_webhook',
    verifiedSignature: true,
  });

  assert.ok(parsed);
  assert.equal(parsed.referenceId, 'LN-88123');
  assert.equal(parsed.productTitle, 'Playbook Scale-Up Konten Kreator 2026');
  assert.equal(parsed.buyerName, 'Rina Kusuma');
  assert.equal(parsed.buyerEmail, 'rina@example.com');
  assert.equal(parsed.amount, 129000);
  assert.equal(parsed.verifiedSignature, true);
  assert.equal(parsed.supportStatus, 'auto_replied');
  assert.ok(parsed.autoReplyText.includes('Rina Kusuma'));
});

test('parseLynkWebhookPayload rejects empty or malformed payloads', () => {
  assert.equal(
    parseLynkWebhookPayload(null, { source: 'lynk_webhook', verifiedSignature: false }),
    null
  );
  assert.equal(
    parseLynkWebhookPayload({ data: {} }, { source: 'lynk_webhook', verifiedSignature: false }),
    null
  );
});
