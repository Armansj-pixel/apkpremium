import { Check, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import type { Product, ProductPlan } from '../types/store';
import { formatIDR } from '../utils/commerce';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, plan: ProductPlan) => void;
  onBuyNow: (product: Product, plan: ProductPlan) => void;
}

export function ProductModal({
  product,
  onClose,
  onAddToCart,
  onBuyNow,
}: ProductModalProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');

  if (!product) return null;

  const activePlan =
    product.plans.find((p) => p.id === selectedPlanId) || product.plans[0];
  const outOfStock = product.stockCount <= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="bg-white border border-zinc-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-start justify-between gap-4 p-6 border-b border-zinc-200">
          <div className="space-y-1">
            <p className="text-xs text-zinc-500">
              {product.category} · {product.deliveryType} · Stok {product.stockCount}
            </p>
            <h2
              id="product-modal-title"
              className="text-xl font-bold text-zinc-950 font-display"
            >
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail produk"
            className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <p className="text-sm text-zinc-600 leading-relaxed">
            {product.description}
          </p>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-zinc-900 tracking-wide">
              Pilih Durasi & Tipe Paket
            </p>
            <div className="space-y-2.5">
              {product.plans.map((plan) => {
                const isSelected = activePlan?.id === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50/60'
                        : 'border-zinc-200 bg-white hover:border-zinc-300'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-zinc-950">
                          {plan.label}
                        </span>
                        {isSelected && (
                          <Check className="w-4 h-4 text-blue-700" aria-hidden="true" />
                        )}
                      </div>
                      {plan.note && (
                        <p className="text-xs text-zinc-500">{plan.note}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-zinc-950 font-mono tabular-nums">
                        {formatIDR(plan.price)}
                      </p>
                      {plan.originalPrice && plan.originalPrice > plan.price && (
                        <p className="text-xs text-zinc-400 line-through font-mono tabular-nums">
                          {formatIDR(plan.originalPrice)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-700">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Garansi penuh {product.warrantyDays} hari. Pembayaran aman & otomatis terverifikasi lewat Borderpay.id.
            </span>
          </div>
        </div>

        <div className="p-6 border-t border-zinc-200 bg-zinc-50 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-500">Total Paket Dipilih</p>
            <p className="text-xl font-bold text-zinc-950 font-mono tabular-nums">
              {activePlan ? formatIDR(activePlan.price) : '-'}
            </p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              disabled={outOfStock || !activePlan}
              onClick={() => {
                if (activePlan) {
                  onAddToCart(product, activePlan);
                  onClose();
                }
              }}
              className="flex-1 sm:flex-initial px-4 py-2.5 text-sm font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap"
            >
              Tambah ke Keranjang
            </button>
            <button
              type="button"
              disabled={outOfStock || !activePlan}
              onClick={() => {
                if (activePlan) {
                  onBuyNow(product, activePlan);
                  onClose();
                }
              }}
              className="flex-1 sm:flex-initial px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-zinc-300 whitespace-nowrap"
            >
              {outOfStock ? 'Stok Habis' : 'Beli Sekarang'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
