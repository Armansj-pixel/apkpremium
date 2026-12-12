import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem } from '../types/store';
import { calculateCartTotals, formatIDR } from '../utils/commerce';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: string, planId: string, delta: number) => void;
  onRemoveItem: (productId: string, planId: string) => void;
  onProceedCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onProceedCheckout,
}: CartDrawerProps) {
  if (!isOpen) return null;

  const { subtotal, itemCount } = calculateCartTotals(items);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-zinc-200 shadow-2xl">
        <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-zinc-900" aria-hidden="true" />
            <h2
              id="cart-drawer-title"
              className="text-lg font-bold text-zinc-950 font-display"
            >
              Keranjang Belanja
            </h2>
            <span className="text-xs font-mono tabular-nums text-zinc-500">
              ({itemCount})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang belanja"
            className="p-2 text-zinc-500 hover:text-zinc-950 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <ShoppingBag className="w-10 h-10 text-zinc-300" aria-hidden="true" />
              <p className="text-sm font-semibold text-zinc-800">
                Keranjang Anda masih kosong
              </p>
              <p className="text-xs text-zinc-500 max-w-xs leading-relaxed">
                Pilih akun aplikasi premium dari katalog untuk memulai checkout instan via Borderpay.id.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.productId}-${item.planId}`}
                className="p-4 border border-zinc-200 rounded-xl bg-zinc-50/50 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-950 truncate">
                      {item.productName}
                    </h3>
                    <p className="text-xs text-zinc-500">
                      {item.planLabel} · {item.deliveryType}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.productId, item.planId)}
                    aria-label={`Hapus ${item.productName} ${item.planLabel} dari keranjang`}
                    className="p-1.5 text-zinc-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="inline-flex items-center border border-zinc-200 bg-white rounded-lg">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.productId, item.planId, -1)}
                      aria-label={`Kurangi jumlah ${item.productName}`}
                      className="p-1.5 text-zinc-600 hover:text-zinc-950"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-xs font-semibold font-mono tabular-nums text-zinc-900">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.productId, item.planId, 1)}
                      aria-label={`Tambah jumlah ${item.productName}`}
                      className="p-1.5 text-zinc-600 hover:text-zinc-950"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-sm font-bold text-zinc-950 font-mono tabular-nums">
                    {formatIDR(item.unitPrice * item.quantity)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 border-t border-zinc-200 bg-zinc-50 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-zinc-600">Total Pembayaran</span>
            <span className="text-xl font-bold text-zinc-950 font-mono tabular-nums">
              {formatIDR(subtotal)}
            </span>
          </div>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={onProceedCheckout}
            className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-zinc-300 disabled:text-zinc-500 transition-colors"
          >
            Lanjut ke Checkout Borderpay.id
          </button>
        </div>
      </div>
    </div>
  );
}
