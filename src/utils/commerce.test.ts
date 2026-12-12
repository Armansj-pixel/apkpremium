import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsappLink,
  calculateCartTotals,
  filterProducts,
  formatIDR,
  generateReferenceId,
  mapBorderpayStatusToOrderStatus,
  normalizeWhatsappNumber,
  sanitizeSlugId,
  validateCheckoutInput,
} from './commerce';
import type { CartItem, Product } from '../types/store';

test('formatIDR formats Indonesian Rupiah without decimals', () => {
  const formatted = formatIDR(45000);
  assert.ok(formatted.includes('45.000'));
  assert.ok(formatted.includes('Rp'));
});

test('calculateCartTotals computes accurate subtotal and count', () => {
  const items: CartItem[] = [
    {
      productId: 'netflix-4k',
      productName: 'Netflix Premium',
      category: 'Streaming',
      deliveryType: 'Akun Private',
      planId: '1m',
      planLabel: '1 Bulan',
      unitPrice: 45000,
      quantity: 2,
      imageUrl: '',
      accentColor: '#DC2626',
    },
    {
      productId: 'spotify-duo',
      productName: 'Spotify Premium',
      category: 'Musik & Audio',
      deliveryType: 'Invite Email',
      planId: '3m',
      planLabel: '3 Bulan',
      unitPrice: 55000,
      quantity: 1,
      imageUrl: '',
      accentColor: '#16A34A',
    },
  ];
  assert.deepEqual(calculateCartTotals(items), {
    subtotal: 145000,
    itemCount: 3,
  });
});

test('generateReferenceId creates Firestore-safe alphanumeric IDs', () => {
  const ref = generateReferenceId('VP');
  assert.match(ref, /^VP-\d{6}-[A-Z0-9]{6}$/);
});

test('validateCheckoutInput requires name and valid phone number without email', () => {
  const invalid = validateCheckoutInput({
    name: 'A',
    whatsapp: '123',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.whatsapp);

  const valid = validateCheckoutInput({
    name: 'Budi Santoso',
    whatsapp: '081234567890',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('normalizeWhatsappNumber converts 08xxx to 628xxx and builds wa.me URL', () => {
  assert.equal(normalizeWhatsappNumber('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWhatsappNumber('+62 812 9999 0000'), '6281299990000');
  const url = buildWhatsappLink('081234567890', 'Halo Admin');
  assert.equal(url, 'https://wa.me/6281234567890?text=Halo%20Admin');
});

test('mapBorderpayStatusToOrderStatus prevents downgrading paid to expired', () => {
  assert.equal(mapBorderpayStatusToOrderStatus('payment.paid', 'pending'), 'paid');
  assert.equal(mapBorderpayStatusToOrderStatus('expired', 'paid'), 'paid');
  assert.equal(mapBorderpayStatusToOrderStatus('payment.expired', 'pending'), 'expired');
  assert.equal(mapBorderpayStatusToOrderStatus('payment.failed', 'pending'), 'failed');
  assert.equal(mapBorderpayStatusToOrderStatus('pending', 'completed'), 'completed');
});

test('filterProducts filters by active status, category, and search query', () => {
  const catalog: Product[] = [
    {
      id: 'p1',
      name: 'ChatGPT Plus',
      category: 'AI & Produktivitas',
      tagline: 'Akses GPT-4o penuh',
      description: 'Langganan AI cepat',
      imageUrl: '',
      accentColor: '#10A37F',
      deliveryType: 'Akun Private',
      warrantyDays: 30,
      startingPrice: 95000,
      stockCount: 12,
      isActive: true,
      isFeatured: true,
      plans: [{ id: '1m', label: '1 Bulan', durationDays: 30, price: 95000 }],
    },
    {
      id: 'p2',
      name: 'Draft App',
      category: 'Streaming',
      tagline: 'Hidden product',
      description: 'Inactive item',
      imageUrl: '',
      accentColor: '#000',
      deliveryType: 'Akun Sharing',
      warrantyDays: 30,
      startingPrice: 25000,
      stockCount: 0,
      isActive: false,
      isFeatured: false,
      plans: [{ id: '1m', label: '1 Bulan', durationDays: 30, price: 25000 }],
    },
  ];

  assert.equal(filterProducts(catalog, '', 'Semua').length, 1);
  assert.equal(filterProducts(catalog, 'gpt', 'AI & Produktivitas').length, 1);
  assert.equal(filterProducts(catalog, 'gpt', 'Streaming').length, 0);
  assert.equal(filterProducts(catalog, '', 'Semua', true).length, 2);
});

test('sanitizeSlugId produces clean URL-safe IDs', () => {
  assert.equal(sanitizeSlugId('Netflix Premium 4K!'), 'netflix-premium-4k');
});
