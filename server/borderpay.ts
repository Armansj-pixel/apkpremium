import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BorderpayInvoice,
  OrderItem,
  OrderStatus,
  StoreOrder,
} from '../src/types/store';
import {
  mapBorderpayStatusToOrderStatus,
  validateCheckoutInput,
} from '../src/utils/commerce';

export interface BorderpayConfig {
  apiKey: string;
  webhookToken: string;
  appUrl: string;
}

export interface CreatePaymentPayload {
  referenceId: string;
  amount: number;
  customerName: string;
  customerWhatsapp: string;
  customerEmail?: string;
  customerUid?: string;
  items: OrderItem[];
}

export function getGatewayMode(apiKey: string): 'live' | 'test' | 'preview' {
  const trimmed = apiKey.trim();
  if (!trimmed) return 'preview';
  if (trimmed.startsWith('bp_live_')) return 'live';
  return 'test';
}

export function verifyWebhookToken(
  incomingHeader: string | undefined,
  expectedToken: string
): boolean {
  if (!expectedToken) {
    return true;
  }
  if (!incomingHeader) {
    return false;
  }
  const a = Buffer.from(incomingHeader, 'utf8');
  const b = Buffer.from(expectedToken, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function buildPreviewQrisString(referenceId: string, amount: number): string {
  const amtStr = String(Math.round(amount));
  const refTag = referenceId.replace(/[^A-Z0-9]/gi, '').slice(0, 18);
  return `00020101021226610016ID.CO.BORDERPAY.WWW01189360091430000123450215${refTag}52045732530336054${String(amtStr.length).padStart(2, '0')}${amtStr}5802ID5908VELAPASS6007JAKARTA6105121906304A1B2`;
}

export class BorderpayOrderRegistry {
  private orders = new Map<string, StoreOrder>();
  private readonly maxOrders = 500;
  private readonly storageFile?: string;

  constructor(storageFile?: string) {
    this.storageFile = storageFile;
    if (this.storageFile && fs.existsSync(this.storageFile)) {
      try {
        const raw = fs.readFileSync(this.storageFile, 'utf8');
        const parsed = JSON.parse(raw) as StoreOrder[];
        if (Array.isArray(parsed)) {
          for (const ord of parsed.slice(-this.maxOrders)) {
            if (ord && typeof ord.referenceId === 'string') {
              this.orders.set(ord.referenceId, ord);
            }
          }
        }
      } catch {
        // Ignore corrupt file on startup
      }
    }
  }

  private persist(): void {
    if (!this.storageFile) return;
    try {
      const dir = path.dirname(this.storageFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const list = Array.from(this.orders.values());
      fs.writeFileSync(this.storageFile, JSON.stringify(list, null, 2), 'utf8');
    } catch {
      // Ignore write failures in read-only environments
    }
  }

  save(order: StoreOrder): void {
    if (this.orders.size >= this.maxOrders && !this.orders.has(order.referenceId)) {
      const oldestKey = this.orders.keys().next().value;
      if (oldestKey) {
        this.orders.delete(oldestKey);
      }
    }
    this.orders.set(order.referenceId, order);
    this.persist();
  }

  get(referenceId: string): StoreOrder | undefined {
    return this.orders.get(referenceId);
  }

  listAll(): StoreOrder[] {
    return Array.from(this.orders.values()).sort((a, b) =>
      b.createdAtIso.localeCompare(a.createdAtIso)
    );
  }

  updateByAdmin(
    referenceId: string,
    status: OrderStatus,
    deliverySummary?: string
  ): StoreOrder | undefined {
    const existing = this.orders.get(referenceId);
    if (!existing) return undefined;
    const updated: StoreOrder = {
      ...existing,
      status,
      deliverySummary:
        deliverySummary !== undefined ? deliverySummary : existing.deliverySummary,
      updatedAtIso: new Date().toISOString(),
    };
    this.orders.set(referenceId, updated);
    this.persist();
    return updated;
  }

  applyGatewayStatus(
    referenceId: string,
    gatewayStatus: string,
    extra?: { payUrl?: string; qrString?: string }
  ): StoreOrder | undefined {
    const existing = this.orders.get(referenceId);
    if (!existing) {
      return undefined;
    }

    const nextStatus: OrderStatus = mapBorderpayStatusToOrderStatus(
      gatewayStatus,
      existing.status
    );

    let deliverySummary = existing.deliverySummary;
    if (nextStatus === 'paid' && !deliverySummary) {
      deliverySummary =
        'Pembayaran lunas terkonfirmasi via Borderpay.id. Pesanan diteruskan ke admin untuk pengiriman akun via WhatsApp.';
    }

    const updated: StoreOrder = {
      ...existing,
      status: nextStatus,
      payUrl: extra?.payUrl ?? existing.payUrl,
      qrString: extra?.qrString ?? existing.qrString,
      deliverySummary,
      updatedAtIso: new Date().toISOString(),
    };

    this.orders.set(referenceId, updated);
    this.persist();
    return updated;
  }
}

export function createBorderpayHandlers(
  configProvider: () => BorderpayConfig,
  registry: BorderpayOrderRegistry = new BorderpayOrderRegistry()
) {
  const BASE_URL = 'https://borderpay.id/api/v1';

  async function createPayment(payload: CreatePaymentPayload): Promise<{
    order: StoreOrder;
    invoice: BorderpayInvoice;
  }> {
    const ref = payload.referenceId.trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(ref)) {
      throw new Error('INVALID_REFERENCE_ID');
    }

    const customerCheck = validateCheckoutInput({
      name: payload.customerName,
      whatsapp: payload.customerWhatsapp,
    });
    if (!customerCheck.valid) {
      throw new Error('INVALID_CUSTOMER_INPUT');
    }

    if (!Array.isArray(payload.items) || payload.items.length === 0 || payload.items.length > 20) {
      throw new Error('INVALID_ITEMS');
    }

    const computedTotal = payload.items.reduce((sum, item) => {
      const qty = Math.max(1, Math.min(20, Math.floor(Number(item.quantity) || 1)));
      const price = Math.max(100, Math.round(Number(item.unitPrice) || 0));
      return sum + qty * price;
    }, 0);

    const amount = Math.round(Number(payload.amount));
    if (!Number.isFinite(amount) || amount < 1000 || amount !== computedTotal) {
      throw new Error('AMOUNT_MISMATCH');
    }

    const cfg = configProvider();
    const mode = getGatewayMode(cfg.apiKey);
    const returnUrl = `${cfg.appUrl.replace(/\/$/, '')}/?order=${encodeURIComponent(ref)}`;

    let invoice: BorderpayInvoice;

    if (mode === 'preview') {
      const fee = Math.round(amount * 0.007);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      invoice = {
        reference_id: ref,
        status: 'pending',
        amount,
        customer_pays: amount,
        merchant_receives: amount - fee,
        fee,
        fee_borne_by: 'merchant',
        pay_url: `https://borderpay.id/pay/${encodeURIComponent(ref)}`,
        return_url: returnUrl,
        qr_string: buildPreviewQrisString(ref, amount),
        expires_at: expiresAt,
        mode: 'preview',
      };
    } else {
      const response = await fetch(`${BASE_URL}/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reference_id: ref,
          amount,
          return_url: returnUrl,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`BORDERPAY_API_ERROR:${response.status}:${errText.slice(0, 160)}`);
      }

      const data = (await response.json()) as Record<string, unknown>;
      invoice = {
        reference_id: String(data.reference_id || ref),
        status: String(data.status || 'pending') as BorderpayInvoice['status'],
        amount: Number(data.amount ?? amount),
        customer_pays: Number(data.customer_pays ?? amount),
        merchant_receives: Number(data.merchant_receives ?? amount),
        fee: Number(data.fee ?? 0),
        fee_borne_by: String(data.fee_borne_by ?? 'merchant'),
        pay_url: String(data.pay_url || `https://borderpay.id/pay/${encodeURIComponent(ref)}`),
        return_url: String(data.return_url || returnUrl),
        qr_string: String(data.qr_string || buildPreviewQrisString(ref, amount)),
        expires_at: String(data.expires_at || new Date(Date.now() + 15 * 60 * 1000).toISOString()),
        mode,
      };
    }

    const nowIso = new Date().toISOString();
    const order: StoreOrder = {
      id: ref,
      referenceId: ref,
      customerUid: payload.customerUid || 'guest',
      customerName: payload.customerName.trim(),
      customerWhatsapp: payload.customerWhatsapp.trim(),
      customerEmail: payload.customerEmail ? payload.customerEmail.trim() : undefined,
      items: payload.items,
      totalAmount: amount,
      status: mapBorderpayStatusToOrderStatus(invoice.status),
      paymentGateway: 'borderpay',
      payUrl: invoice.pay_url,
      qrString: invoice.qr_string,
      expiresAt: invoice.expires_at,
      fee: invoice.fee,
      gatewayMode: mode,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    registry.save(order);
    return { order, invoice };
  }

  async function checkPaymentStatus(referenceId: string): Promise<StoreOrder | undefined> {
    const existing = registry.get(referenceId);
    const cfg = configProvider();
    const mode = getGatewayMode(cfg.apiKey);

    if (mode !== 'preview') {
      try {
        const res = await fetch(`${BASE_URL}/payments`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data?: Array<{ reference_id?: string; status?: string; amount?: number }>;
          };
          const matched = json.data?.find((item) => item.reference_id === referenceId);
          if (matched?.status) {
            const updated = registry.applyGatewayStatus(referenceId, matched.status);
            if (updated) return updated;

            const mappedStatus = mapBorderpayStatusToOrderStatus(matched.status);
            const nowIso = new Date().toISOString();
            const fallbackOrder: StoreOrder = {
              id: referenceId,
              referenceId,
              customerUid: 'guest',
              customerName: 'Pelanggan Borderpay',
              customerWhatsapp: '-',
              items: [],
              totalAmount: Number(matched.amount ?? 0),
              status: mappedStatus,
              paymentGateway: 'borderpay',
              gatewayMode: mode,
              deliverySummary:
                mappedStatus === 'paid'
                  ? 'Pembayaran lunas terkonfirmasi via Borderpay.id. Pesanan diteruskan ke admin untuk pengiriman akun via WhatsApp.'
                  : undefined,
              createdAtIso: nowIso,
              updatedAtIso: nowIso,
            };
            registry.save(fallbackOrder);
            return fallbackOrder;
          }
        }
      } catch {
        // Fall back to latest webhook/registry state if upstream poll fails transiently
      }
    }

    return existing;
  }

  async function syncAllGatewayStatuses(): Promise<StoreOrder[]> {
    const cfg = configProvider();
    const mode = getGatewayMode(cfg.apiKey);

    if (mode !== 'preview') {
      try {
        const res = await fetch(`${BASE_URL}/payments`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data?: Array<{ reference_id?: string; status?: string; amount?: number }>;
          };
          for (const item of json.data || []) {
            if (!item.reference_id || !item.status) continue;
            const existing = registry.get(item.reference_id);
            if (existing) {
              registry.applyGatewayStatus(item.reference_id, item.status);
            } else {
              const mappedStatus = mapBorderpayStatusToOrderStatus(item.status);
              const nowIso = new Date().toISOString();
              registry.save({
                id: item.reference_id,
                referenceId: item.reference_id,
                customerUid: 'guest',
                customerName: 'Pelanggan Borderpay',
                customerWhatsapp: '-',
                items: [],
                totalAmount: Number(item.amount ?? 0),
                status: mappedStatus,
                paymentGateway: 'borderpay',
                gatewayMode: mode,
                deliverySummary:
                  mappedStatus === 'paid'
                    ? 'Pembayaran lunas terkonfirmasi via Borderpay.id. Pesanan diteruskan ke admin untuk pengiriman akun via WhatsApp.'
                    : undefined,
                createdAtIso: nowIso,
                updatedAtIso: nowIso,
              });
            }
          }
        }
      } catch {
        // Return cached registry list if upstream request fails transiently
      }
    }

    return registry.listAll();
  }

  async function simulatePayment(referenceId: string): Promise<StoreOrder | undefined> {
    const cfg = configProvider();
    const mode = getGatewayMode(cfg.apiKey);

    if (mode === 'live') {
      throw new Error('SIMULATION_FORBIDDEN_IN_LIVE_MODE');
    }

    if (mode === 'test') {
      const res = await fetch(
        `${BASE_URL}/payments/${encodeURIComponent(referenceId)}/simulate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          signal: AbortSignal.timeout(10000),
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`BORDERPAY_SIMULATE_ERROR:${res.status}:${txt.slice(0, 120)}`);
      }
    }

    return registry.applyGatewayStatus(referenceId, 'paid');
  }

  function handleWebhook(
    tokenHeader: string | undefined,
    eventHeader: string | undefined,
    body: Record<string, unknown>
  ): { statusCode: number; order?: StoreOrder } {
    const cfg = configProvider();
    if (!verifyWebhookToken(tokenHeader, cfg.webhookToken)) {
      return { statusCode: 401 };
    }

    const referenceId = String(body.reference_id || '');
    const statusFromBody = String(body.status || eventHeader || '');
    if (!referenceId) {
      return { statusCode: 400 };
    }

    let updated = registry.applyGatewayStatus(referenceId, statusFromBody);
    if (!updated) {
      const mappedStatus = mapBorderpayStatusToOrderStatus(statusFromBody);
      const nowIso = new Date().toISOString();
      updated = {
        id: referenceId,
        referenceId,
        customerUid: 'guest',
        customerName: 'Pelanggan Borderpay',
        customerWhatsapp: '-',
        items: [],
        totalAmount: Number(body.amount ?? 0),
        status: mappedStatus,
        paymentGateway: 'borderpay',
        gatewayMode: getGatewayMode(cfg.apiKey),
        deliverySummary:
          mappedStatus === 'paid'
            ? 'Pembayaran lunas terkonfirmasi via Borderpay.id. Pesanan diteruskan ke admin untuk pengiriman akun via WhatsApp.'
            : undefined,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      registry.save(updated);
    }
    return { statusCode: 200, order: updated };
  }

  return {
    registry,
    createPayment,
    checkPaymentStatus,
    syncAllGatewayStatuses,
    simulatePayment,
    handleWebhook,
  };
}
