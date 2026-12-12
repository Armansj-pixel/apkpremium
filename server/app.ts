import crypto from 'node:crypto';
import express, { type Express, type Request } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { OrderStatus } from '../src/types/store';
import {
  BorderpayOrderRegistry,
  createBorderpayHandlers,
  getGatewayMode,
} from './borderpay';

const ADMIN_EMAIL = 'ayuismaalabibbah@gmail.com';

function resolveFirebaseProjectId(): string {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(import.meta.dirname, '..', 'firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as {
          projectId?: string;
        };
        if (parsed.projectId) return parsed.projectId;
      } catch {
        // ignore parse errors
      }
    }
  }
  return '';
}

const firebaseProjectId = resolveFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) {
    throw new Error('CERT_FETCH_FAILED');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64');
}

async function verifyFirebaseAdminRequest(
  authHeader: string | undefined
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED' };
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN_FORMAT' };
  }

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, status: 401, error: 'INVALID_TOKEN_HEADER' };
    }

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) {
      return { ok: false, status: 401, error: 'UNKNOWN_KEY_ID' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    const sigValid = verifier.verify(cert, decodeBase64Url(parts[2]));
    if (!sigValid) {
      return { ok: false, status: 401, error: 'INVALID_SIGNATURE' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) {
      return { ok: false, status: 401, error: 'TOKEN_EXPIRED' };
    }
    if (
      firebaseProjectId &&
      (payload.aud !== firebaseProjectId ||
        payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`)
    ) {
      return { ok: false, status: 401, error: 'INVALID_AUDIENCE' };
    }
    if (!payload.email_verified || payload.email !== ADMIN_EMAIL) {
      return { ok: false, status: 403, error: 'FORBIDDEN_NOT_ADMIN' };
    }

    return { ok: true, email: payload.email };
  } catch {
    return { ok: false, status: 401, error: 'TOKEN_VERIFICATION_FAILED' };
  }
}

function resolveRequestAppUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL.trim()) {
    return process.env.APP_URL.trim();
  }
  const protoHeader = req.header('x-forwarded-proto');
  const hostHeader = req.header('x-forwarded-host') || req.header('host');
  if (hostHeader) {
    const proto = protoHeader ? protoHeader.split(',')[0].trim() : 'https';
    return `${proto}://${hostHeader}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return `http://localhost:${process.env.PORT || 3000}`;
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  const storagePath = process.env.VERCEL
    ? '/tmp/velapass-orders.json'
    : path.resolve(process.cwd(), '.runtime', 'orders.json');

  const registry = new BorderpayOrderRegistry(storagePath);

  let latestAppUrl =
    process.env.APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : `http://localhost:${process.env.PORT || 3000}`);

  const borderpay = createBorderpayHandlers(
    () => ({
      apiKey: process.env.BORDERPAY_API_KEY || '',
      webhookToken: process.env.BORDERPAY_WEBHOOK_TOKEN || '',
      appUrl: latestAppUrl,
    }),
    registry
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'velapass-api' });
  });

  app.get('/api/payments/config', (_req, res) => {
    const apiKey = process.env.BORDERPAY_API_KEY || '';
    const webhookToken = process.env.BORDERPAY_WEBHOOK_TOKEN || '';
    res.json({
      configured: Boolean(apiKey.trim()),
      mode: getGatewayMode(apiKey),
      webhookConfigured: Boolean(webhookToken.trim()),
      webhookPath: '/api/payments/webhook',
    });
  });

  app.post('/api/payments/create', async (req, res) => {
    try {
      latestAppUrl = resolveRequestAppUrl(req);
      const body = req.body ?? {};
      const result = await borderpay.createPayment({
        referenceId: String(body.referenceId || ''),
        amount: Number(body.amount),
        customerName: String(body.customerName || ''),
        customerWhatsapp: String(body.customerWhatsapp || ''),
        customerEmail: body.customerEmail ? String(body.customerEmail) : undefined,
        customerUid: body.customerUid ? String(body.customerUid) : undefined,
        items: Array.isArray(body.items) ? body.items : [],
      });
      res.status(200).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PAYMENT_CREATE_FAILED';
      const status =
        msg.startsWith('INVALID_') || msg === 'AMOUNT_MISMATCH' ? 400 : 502;
      res.status(status).json({ error: msg });
    }
  });

  app.get('/api/payments/status/:referenceId', async (req, res) => {
    const ref = String(req.params.referenceId || '');
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(ref)) {
      res.status(400).json({ error: 'INVALID_REFERENCE_ID' });
      return;
    }
    const order = await borderpay.checkPaymentStatus(ref);
    if (!order) {
      res.status(404).json({ error: 'ORDER_NOT_FOUND' });
      return;
    }
    res.json({ order });
  });

  app.post('/api/payments/simulate/:referenceId', async (req, res) => {
    const ref = String(req.params.referenceId || '');
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(ref)) {
      res.status(400).json({ error: 'INVALID_REFERENCE_ID' });
      return;
    }
    try {
      const order = await borderpay.simulatePayment(ref);
      if (!order) {
        res.status(404).json({ error: 'ORDER_NOT_FOUND' });
        return;
      }
      res.json({ order });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SIMULATE_FAILED';
      const code = msg === 'SIMULATION_FORBIDDEN_IN_LIVE_MODE' ? 403 : 502;
      res.status(code).json({ error: msg });
    }
  });

  app.post('/api/payments/webhook', (req, res) => {
    const tokenHeader = req.header('x-borderpay-token');
    const eventHeader = req.header('x-borderpay-event');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = borderpay.handleWebhook(tokenHeader, eventHeader, body);
    if (result.statusCode !== 200) {
      res.status(result.statusCode).json({ error: 'WEBHOOK_REJECTED' });
      return;
    }
    res.status(200).json({ received: true, status: result.order?.status ?? 'ignored' });
  });

  app.get('/api/orders/:referenceId', async (req, res) => {
    const ref = String(req.params.referenceId || '');
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(ref)) {
      res.status(400).json({ error: 'INVALID_REFERENCE_ID' });
      return;
    }
    const order = await borderpay.checkPaymentStatus(ref);
    if (!order) {
      res.status(404).json({ error: 'ORDER_NOT_FOUND' });
      return;
    }
    res.json({ order });
  });

  app.get('/api/admin/orders', async (req, res) => {
    const authResult = await verifyFirebaseAdminRequest(req.header('authorization'));
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const orders = await borderpay.syncAllGatewayStatuses();
    res.json({ orders });
  });

  app.patch('/api/admin/orders/:referenceId', async (req, res) => {
    const authResult = await verifyFirebaseAdminRequest(req.header('authorization'));
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const ref = String(req.params.referenceId || '');
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(ref)) {
      res.status(400).json({ error: 'INVALID_REFERENCE_ID' });
      return;
    }
    const body = (req.body ?? {}) as { status?: string; deliverySummary?: string };
    const allowed: OrderStatus[] = [
      'pending',
      'paid',
      'completed',
      'expired',
      'failed',
      'cancelled',
    ];
    const nextStatus = String(body.status || '') as OrderStatus;
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({ error: 'INVALID_STATUS' });
      return;
    }
    const updated = registry.updateByAdmin(
      ref,
      nextStatus,
      typeof body.deliverySummary === 'string' ? body.deliverySummary.slice(0, 1000) : undefined
    );
    if (!updated) {
      res.status(404).json({ error: 'ORDER_NOT_FOUND' });
      return;
    }
    res.json({ order: updated });
  });

  return app;
}
