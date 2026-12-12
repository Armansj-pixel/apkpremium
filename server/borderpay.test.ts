import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BorderpayOrderRegistry,
  createBorderpayHandlers,
  getGatewayMode,
  verifyWebhookToken,
} from './borderpay.ts';

test('getGatewayMode detects live, test, and preview modes accurately', () => {
  assert.equal(getGatewayMode(''), 'preview');
  assert.equal(getGatewayMode('bp_test_abc123'), 'test');
  assert.equal(getGatewayMode('bp_live_xyz999'), 'live');
});

test('verifyWebhookToken validates x-borderpay-token strictly', () => {
  assert.equal(verifyWebhookToken('secret123', 'secret123'), true);
  assert.equal(verifyWebhookToken('wrong', 'secret123'), false);
  assert.equal(verifyWebhookToken(undefined, 'secret123'), false);
});

test('createPayment and webhook transition forward paid order to admin without auto-credentials', async () => {
  const registry = new BorderpayOrderRegistry();
  const handlers = createBorderpayHandlers(
    () => ({
      apiKey: '',
      webhookToken: 'wh_tok_123',
      appUrl: 'http://localhost:3000',
    }),
    registry
  );

  const { order, invoice } = await handlers.createPayment({
    referenceId: 'VP-261212-TEST01',
    amount: 45000,
    customerName: 'Ayu Isma',
    customerWhatsapp: '081234567890',
    items: [
      {
        productId: 'netflix-uhd-4k',
        productName: 'Netflix Premium 4K UHD',
        planId: '1m-share',
        planLabel: '1 Bulan',
        unitPrice: 45000,
        quantity: 1,
      },
    ],
  });

  assert.equal(order.status, 'pending');
  assert.equal(invoice.mode, 'preview');
  assert.ok(invoice.qr_string.includes('VELAPASS'));

  const unauthorizedWebhook = handlers.handleWebhook('bad_token', 'payment.paid', {
    reference_id: 'VP-261212-TEST01',
    status: 'paid',
  });
  assert.equal(unauthorizedWebhook.statusCode, 401);

  const paidWebhook = handlers.handleWebhook('wh_tok_123', 'payment.paid', {
    reference_id: 'VP-261212-TEST01',
    status: 'paid',
  });
  assert.equal(paidWebhook.statusCode, 200);
  assert.equal(paidWebhook.order?.status, 'paid');
  assert.ok(paidWebhook.order?.deliverySummary?.includes('WhatsApp'));

  const completed = registry.updateByAdmin('VP-261212-TEST01', 'completed', 'Akun dikirim via WA');
  assert.equal(completed?.status, 'completed');
});
