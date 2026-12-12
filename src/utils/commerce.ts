import type {
  CartItem,
  CheckoutCustomerInput,
  OrderStatus,
  Product,
  StoreOrder,
} from '../types/store';

export function formatIDR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

export function calculateCartTotals(items: CartItem[]): {
  subtotal: number;
  itemCount: number;
} {
  let subtotal = 0;
  let itemCount = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    const price = Math.max(0, Math.round(item.unitPrice));
    subtotal += qty * price;
    itemCount += qty;
  }

  return { subtotal, itemCount };
}

export function generateReferenceId(prefix = 'VP'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'VP';
  const now = new Date();
  const y = now.getUTCFullYear().toString().slice(-2);
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${cleanPrefix}-${y}${m}${d}-${rand}`;
}

export function validateCheckoutInput(input: CheckoutCustomerInput): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const whatsapp = input.whatsapp.trim();

  if (name.length < 2 || name.length > 100) {
    errors.name = 'Nama lengkap wajib diisi (minimal 2 karakter).';
  }

  const digits = whatsapp.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 16) {
    errors.whatsapp = 'Masukkan nomor HP / WhatsApp aktif (9–16 digit).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function normalizeWhatsappNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsappLink(phone: string, message: string): string {
  const normalized = normalizeWhatsappNumber(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildCustomerSupportWhatsappMessage(order: StoreOrder): string {
  const itemsText = order.items
    .map((item) => `- ${item.productName} (${item.planLabel}) x${item.quantity}`)
    .join('\n');
  return [
    `Halo Admin, saya ingin konfirmasi pesanan *${order.referenceId}*`,
    `Nama: ${order.customerName}`,
    `No. HP: ${order.customerWhatsapp}`,
    `Total: ${formatIDR(order.totalAmount)}`,
    `Status: ${order.status}`,
    `Pesanan:\n${itemsText}`,
  ].join('\n');
}

export function buildAdminDeliveryWhatsappMessage(order: StoreOrder): string {
  const itemsText = order.items
    .map((item) => `- ${item.productName} (${item.planLabel}) x${item.quantity}`)
    .join('\n');
  return [
    `Halo Kak ${order.customerName}, terima kasih sudah berbelanja di VelaPass.`,
    `Pembayaran untuk pesanan *${order.referenceId}* (${formatIDR(order.totalAmount)}) sudah kami terima.`,
    ``,
    `Pesanan Anda:`,
    itemsText,
    ``,
    `Berikut detail akses akun premium Anda:`,
    `(Isi email/password atau link invite di sini)`,
  ].join('\n');
}

export function mapBorderpayStatusToOrderStatus(
  bpStatus: string,
  currentStatus?: OrderStatus
): OrderStatus {
  const normalized = String(bpStatus || '').toLowerCase();
  if (currentStatus === 'completed') {
    return 'completed';
  }
  if (normalized === 'paid' || normalized === 'payment.paid') {
    return 'paid';
  }
  if (currentStatus === 'paid') {
    return 'paid';
  }
  if (normalized === 'expired' || normalized === 'payment.expired') {
    return 'expired';
  }
  if (normalized === 'failed' || normalized === 'payment.failed') {
    return 'failed';
  }
  return 'pending';
}

export function filterProducts(
  products: Product[],
  searchQuery: string,
  category: string,
  includeInactive = false
): Product[] {
  const q = searchQuery.trim().toLowerCase();
  return products.filter((product) => {
    if (!includeInactive && !product.isActive) {
      return false;
    }
    if (category && category !== 'Semua' && product.category !== category) {
      return false;
    }
    if (!q) {
      return true;
    }
    return (
      product.name.toLowerCase().includes(q) ||
      product.tagline.toLowerCase().includes(q) ||
      product.category.toLowerCase().includes(q) ||
      product.deliveryType.toLowerCase().includes(q)
    );
  });
}

export function sanitizeSlugId(raw: string): string {
  const slug = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || `prod-${Date.now()}`;
}
