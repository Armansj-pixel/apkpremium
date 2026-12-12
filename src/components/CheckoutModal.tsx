import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { BorderpayInvoice, CartItem, StoreOrder } from '../types/store';
import {
  buildCustomerSupportWhatsappMessage,
  buildWhatsappLink,
  calculateCartTotals,
  formatIDR,
  generateReferenceId,
  validateCheckoutInput,
} from '../utils/commerce';

interface CheckoutModalProps {
  isOpen: boolean;
  items: CartItem[];
  whatsappSupport: string;
  onClose: () => void;
  onOrderCreated: (order: StoreOrder) => void;
  onOrderUpdated: (order: StoreOrder) => void;
  onClearCart: () => void;
  onOpenOrderLookup: (referenceId: string) => void;
}

type CheckoutStep = 'form' | 'payment' | 'paid';

export function CheckoutModal({
  isOpen,
  items,
  whatsappSupport,
  onClose,
  onOrderCreated,
  onOrderUpdated,
  onClearCart,
  onOpenOrderLookup,
}: CheckoutModalProps) {
  const [step, setStep] = useState<CheckoutStep>('form');
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [invoice, setInvoice] = useState<BorderpayInvoice | null>(null);
  const [order, setOrder] = useState<StoreOrder | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  useEffect(() => {
    if (invoice?.qr_string) {
      QRCode.toDataURL(invoice.qr_string, { width: 220, margin: 1 })
        .then((url) => setQrDataUrl(url))
        .catch(() => setQrDataUrl(''));
    } else {
      setQrDataUrl('');
    }
  }, [invoice?.qr_string]);

  useEffect(() => {
    if (!isOpen || step !== 'payment' || !order || order.status !== 'pending') {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/payments/status/${encodeURIComponent(order.referenceId)}`);
        if (!res.ok) return;
        const data = await res.json();
        const latest: StoreOrder | undefined = data.order;
        if (latest && (latest.status === 'paid' || latest.status === 'completed')) {
          const merged: StoreOrder = {
            ...order,
            ...latest,
            customerName:
              latest.customerName && latest.customerName !== 'Pelanggan Borderpay'
                ? latest.customerName
                : order.customerName,
            customerWhatsapp:
              latest.customerWhatsapp && latest.customerWhatsapp !== '-'
                ? latest.customerWhatsapp
                : order.customerWhatsapp,
            items: latest.items.length > 0 ? latest.items : order.items,
            totalAmount: latest.totalAmount > 0 ? latest.totalAmount : order.totalAmount,
          };
          setOrder(merged);
          onOrderUpdated(merged);
          setStep('paid');
        }
      } catch {
        // Ignore transient poll failure
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isOpen, step, order?.referenceId, order?.status, onOrderUpdated]);

  if (!isOpen) return null;

  const { subtotal } = calculateCartTotals(items);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const validation = validateCheckoutInput({ name, whatsapp });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});

    if (items.length === 0) {
      setSubmitError('Keranjang kosong. Tambahkan produk terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const referenceId = generateReferenceId('VP');
      const orderItems = items.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        planId: item.planId,
        planLabel: item.planLabel,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      }));

      const res = await fetch('/api/payments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceId,
          amount: subtotal,
          customerName: name.trim(),
          customerWhatsapp: whatsapp.trim(),
          customerUid: 'guest',
          items: orderItems,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membuat tagihan Borderpay.id');
      }

      const createdOrder: StoreOrder = data.order;
      const createdInvoice: BorderpayInvoice = data.invoice;

      setOrder(createdOrder);
      setInvoice(createdInvoice);
      onOrderCreated(createdOrder);
      onClearCart();
      setStep('payment');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungi gateway pembayaran Borderpay.id.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckStatus = async () => {
    if (!order) return;
    setIsCheckingStatus(true);
    setSubmitError('');
    try {
      const res = await fetch(`/api/payments/status/${encodeURIComponent(order.referenceId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memeriksa status');
      const latest: StoreOrder = data.order;
      const merged: StoreOrder = {
        ...order,
        ...latest,
        customerName:
          latest.customerName && latest.customerName !== 'Pelanggan Borderpay'
            ? latest.customerName
            : order.customerName,
        customerWhatsapp:
          latest.customerWhatsapp && latest.customerWhatsapp !== '-'
            ? latest.customerWhatsapp
            : order.customerWhatsapp,
        items: latest.items.length > 0 ? latest.items : order.items,
        totalAmount: latest.totalAmount > 0 ? latest.totalAmount : order.totalAmount,
      };
      setOrder(merged);
      onOrderUpdated(merged);
      if (merged.status === 'paid' || merged.status === 'completed') {
        setStep('paid');
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal cek status pembayaran.');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleSimulatePaid = async () => {
    if (!order) return;
    setIsSimulating(true);
    setSubmitError('');
    try {
      const res = await fetch(`/api/payments/simulate/${encodeURIComponent(order.referenceId)}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Simulasi pembayaran gagal');
      const paidOrder: StoreOrder = data.order;
      setOrder(paidOrder);
      onOrderUpdated(paidOrder);
      setStep('paid');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Simulasi pembayaran gagal.');
    } finally {
      setIsSimulating(false);
    }
  };

  const resetAndClose = () => {
    setStep('form');
    setInvoice(null);
    setOrder(null);
    setSubmitError('');
    setErrors({});
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="bg-white border border-zinc-200 rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-zinc-500">
              Pembayaran Instan · Borderpay.id
            </p>
            <h2
              id="checkout-modal-title"
              className="text-lg font-bold text-zinc-950 font-display"
            >
              {step === 'form' && 'Data Pemesan & Ringkasan'}
              {step === 'payment' && 'Selesaikan Pembayaran QRIS / VA'}
              {step === 'paid' && 'Pembayaran Lunas Terkonfirmasi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Tutup jendela checkout"
            className="p-2 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'form' && (
          <form onSubmit={handleCreateInvoice} className="p-6 space-y-5" noValidate>
            <div className="space-y-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-semibold text-zinc-800 mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
                {errors.name && (
                  <p className="text-xs text-red-600 mt-1">{errors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="checkout-wa" className="block text-xs font-semibold text-zinc-800 mb-1.5">
                  Nomor HP / WhatsApp Aktif
                </label>
                <input
                  id="checkout-wa"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="081234567890"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-blue-700"
                />
                <p className="text-xs text-zinc-500 mt-1">
                  Admin kami akan menghubungi dan mengirimkan detail akun ke nomor WhatsApp ini setelah pembayaran lunas.
                </p>
                {errors.whatsapp && (
                  <p className="text-xs text-red-600 mt-1">{errors.whatsapp}</p>
                )}
              </div>
            </div>

            <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2.5">
              <p className="text-xs font-semibold text-zinc-700">Ringkasan Pesanan</p>
              <div className="divide-y divide-zinc-200">
                {items.map((item) => (
                  <div
                    key={`${item.productId}-${item.planId}`}
                    className="py-2 flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="text-zinc-800">
                      {item.productName} ({item.planLabel}) × {item.quantity}
                    </span>
                    <span className="font-mono tabular-nums font-medium text-zinc-950">
                      {formatIDR(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-zinc-300 flex items-center justify-between">
                <span className="text-sm font-semibold text-zinc-900">Total Tagihan</span>
                <span className="text-lg font-bold text-blue-700 font-mono tabular-nums">
                  {formatIDR(subtotal)}
                </span>
              </div>
            </div>

            {submitError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-blue-400 transition-colors inline-flex items-center justify-center gap-2"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSubmitting ? 'Membuat Tagihan Borderpay.id...' : 'Bayar via Borderpay.id'}</span>
            </button>
          </form>
        )}

        {step === 'payment' && invoice && order && (
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between p-4 bg-zinc-50 border border-zinc-200 rounded-xl">
              <div>
                <p className="text-xs text-zinc-500">Kode Referensi Pesanan</p>
                <p className="text-sm font-bold font-mono text-zinc-950 mt-0.5">
                  {invoice.reference_id}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-zinc-500">Status Pembayaran</p>
                <p className="text-xs font-semibold text-amber-700 mt-0.5">
                  Menunggu Pembayaran ({order.status})
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center p-6 border border-zinc-200 rounded-xl bg-white space-y-3">
              <p className="text-xs font-semibold text-zinc-800">
                Pindai QRIS Borderpay.id
              </p>
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QRIS Pembayaran ${invoice.reference_id}`}
                  className="w-52 h-52 border border-zinc-200 rounded-lg p-2 bg-white"
                />
              ) : (
                <div className="w-52 h-52 bg-zinc-100 rounded-lg flex items-center justify-center text-xs text-zinc-500">
                  Memuat QRIS...
                </div>
              )}
              <div className="text-center">
                <p className="text-xs text-zinc-500">Nominal Pembayaran</p>
                <p className="text-2xl font-bold text-zinc-950 font-mono tabular-nums">
                  {formatIDR(invoice.customer_pays)}
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  Biaya layanan gateway ditanggung merchant · {invoice.mode === 'live' ? 'Mode Live' : invoice.mode === 'test' ? 'Mode Sandbox Borderpay' : 'Mode Pratinjau Sandbox'}
                </p>
              </div>
            </div>

            {submitError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCheckStatus}
                disabled={isCheckingStatus}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50"
              >
                <RefreshCw className={`w-4 h-4 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                <span>Cek Status Pembayaran</span>
              </button>

              {invoice.mode !== 'live' ? (
                <button
                  type="button"
                  onClick={handleSimulatePaid}
                  disabled={isSimulating}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:bg-emerald-400"
                >
                  {isSimulating && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simulasi Bayar Lunas</span>
                </button>
              ) : (
                <a
                  href={invoice.pay_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                >
                  <span>Buka Halaman Borderpay</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        )}

        {step === 'paid' && order && (
          <div className="p-6 space-y-5">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-emerald-950">
                  Pembayaran Lunas & Pesanan Diteruskan ke Admin
                </p>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  Pesanan <span className="font-mono font-semibold">{order.referenceId}</span> sebesar{' '}
                  <span className="font-mono font-semibold">{formatIDR(order.totalAmount)}</span> telah diterima oleh Borderpay.id.
                </p>
              </div>
            </div>

            <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2.5">
              <h3 className="text-sm font-bold text-zinc-950 font-display">
                Langkah Selanjutnya
              </h3>
              <p className="text-xs text-zinc-700 leading-relaxed">
                Admin kami akan segera menghubungi dan mengirimkan detail akun pesanan Anda melalui WhatsApp ke nomor{' '}
                <span className="font-mono font-semibold text-zinc-950">{order.customerWhatsapp}</span>.
              </p>
              <div className="pt-1 text-xs text-zinc-600 space-y-1">
                {order.items.map((item, idx) => (
                  <p key={idx}>
                    • {item.productName} ({item.planLabel}) × {item.quantity}
                  </p>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-zinc-600">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Jika ada kendala atau ingin konfirmasi cepat, silakan hubungi admin lewat WhatsApp di bawah ini.</span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <a
                href={buildWhatsappLink(
                  whatsappSupport,
                  buildCustomerSupportWhatsappMessage(order)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat Admin via WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  const ref = order.referenceId;
                  resetAndClose();
                  onOpenOrderLookup(ref);
                }}
                className="px-4 py-2.5 text-sm font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50"
              >
                Cek Pesanan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
