import { CheckCircle2, Clock, Copy, MessageCircle, Search, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { StoreOrder } from '../types/store';
import {
  buildCustomerSupportWhatsappMessage,
  buildWhatsappLink,
  formatIDR,
} from '../utils/commerce';

interface OrderLookupViewProps {
  localOrders: StoreOrder[];
  whatsappSupport: string;
  initialSearchRef?: string;
  onSyncOrderFromServer: (referenceId: string) => Promise<StoreOrder | null>;
}

export function OrderLookupView({
  localOrders,
  whatsappSupport,
  initialSearchRef = '',
  onSyncOrderFromServer,
}: OrderLookupViewProps) {
  const [searchRef, setSearchRef] = useState(initialSearchRef);
  const [lookupResult, setLookupResult] = useState<StoreOrder | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  const mergedMap = new Map<string, StoreOrder>();
  for (const ord of localOrders) {
    mergedMap.set(ord.referenceId, ord);
  }
  if (lookupResult) {
    mergedMap.set(lookupResult.referenceId, lookupResult);
  }
  const allOrders = Array.from(mergedMap.values()).sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso)
  );

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchRef.trim();
    if (!trimmed) return;
    setLookupError('');
    setIsSearching(true);

    try {
      const remote = await onSyncOrderFromServer(trimmed);
      if (remote) {
        setLookupResult(remote);
      } else {
        const localMatch = allOrders.find(
          (o) => o.referenceId.toLowerCase() === trimmed.toLowerCase()
        );
        if (localMatch) {
          setLookupResult(localMatch);
        } else {
          setLookupError(`Pesanan dengan kode referensi "${trimmed}" tidak ditemukan.`);
        }
      }
    } catch {
      setLookupError('Gagal memeriksa pesanan dari server.');
    } finally {
      setIsSearching(false);
    }
  };

  const renderStatus = (status: StoreOrder['status']) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Selesai · Akun Dikirim ke WhatsApp</span>
        </span>
      );
    }
    if (status === 'paid') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Lunas · Diteruskan ke Admin (Pengiriman WhatsApp)</span>
        </span>
      );
    }
    if (status === 'expired' || status === 'failed' || status === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{status === 'expired' ? 'Kedaluwarsa' : 'Gagal / Batal'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Menunggu Pembayaran</span>
      </span>
    );
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold text-zinc-950 font-display">
          Cek Status Pesanan
        </h1>
        <p className="text-sm text-zinc-600">
          Masukkan kode referensi transaksi Borderpay.id (contoh: <span className="font-mono">VP-261212-XXXXXX</span>) untuk memantau status pembayaran dan pengiriman akun oleh admin via WhatsApp.
        </p>
      </div>

      <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <label htmlFor="order-lookup-input" className="sr-only">
            Kode Referensi Pesanan
          </label>
          <input
            id="order-lookup-input"
            type="text"
            value={searchRef}
            onChange={(e) => setSearchRef(e.target.value)}
            placeholder="Masukkan kode referensi pesanan (VP-...)"
            className="w-full px-4 py-2.5 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-blue-700"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>{isSearching ? 'Mencari...' : 'Lacak Pesanan'}</span>
        </button>
      </form>

      {lookupError && (
        <div className="p-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
          {lookupError}
        </div>
      )}

      {allOrders.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-zinc-900">Belum ada riwayat pesanan</p>
          <p className="text-xs text-zinc-500">
            Pesanan yang Anda buat melalui Borderpay.id akan tampil di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {allOrders.map((order) => (
            <article
              key={order.referenceId}
              className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-zinc-100">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-zinc-950">
                      {order.referenceId}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(order.referenceId);
                        setCopiedId(order.referenceId);
                        setTimeout(() => setCopiedId(''), 1500);
                      }}
                      aria-label={`Salin kode referensi ${order.referenceId}`}
                      className="text-zinc-400 hover:text-zinc-700"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {copiedId === order.referenceId && (
                      <span className="text-xs text-emerald-700">Tersalin</span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500">
                    {order.customerName} · {order.customerWhatsapp} ·{' '}
                    {new Date(order.createdAtIso).toLocaleString('id-ID')}
                  </p>
                </div>

                <div className="text-right space-y-0.5">
                  {renderStatus(order.status)}
                  <p className="text-base font-bold text-zinc-950 font-mono tabular-nums">
                    {formatIDR(order.totalAmount)}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                {order.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="flex items-center justify-between text-sm text-zinc-700"
                  >
                    <span>
                      {item.productName} · {item.planLabel} × {item.quantity}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatIDR(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-zinc-600">
                  {order.deliverySummary ||
                    (order.status === 'paid'
                      ? 'Pembayaran lunas. Admin kami sedang menyiapkan dan akan mengirimkan akun ke WhatsApp Anda.'
                      : 'Selesaikan pembayaran atau hubungi admin bila ada kendala.')}
                </p>
                <a
                  href={buildWhatsappLink(
                    whatsappSupport,
                    buildCustomerSupportWhatsappMessage(order)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chat Admin di WhatsApp</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
