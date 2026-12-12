import { Plus, Layers } from 'lucide-react';
import { useState } from 'react';
import type { Product } from '../types/store';
import { formatIDR } from '../utils/commerce';

interface ProductCardProps {
  product: Product;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export function ProductCard({
  product,
  onSelectProduct,
  onQuickAdd,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const lowestPlan = product.plans[0];
  const outOfStock = product.stockCount <= 0;

  return (
    <article className="group bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:border-zinc-300">
      {/* 4:3 Visual Container */}
      <div className="relative aspect-[4/3] bg-zinc-100 overflow-hidden border-b border-zinc-100">
        {!imgFailed && product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-100 text-zinc-500 p-6 text-center">
            <Layers className="w-8 h-8 mb-2 text-zinc-400" aria-hidden="true" />
            <span className="text-sm font-semibold text-zinc-700">{product.name}</span>
          </div>
        )}

        {/* Crisp Monogram Tile */}
        <div
          className="absolute top-3 left-3 w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-sm font-display shadow-sm"
          style={{ backgroundColor: product.accentColor || '#1D4ED8' }}
          aria-hidden="true"
        >
          {product.name.slice(0, 2).toUpperCase()}
        </div>

        {/* Subtle bottom-right plan count label */}
        <div
          className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded bg-zinc-950/75 text-white text-[11px] font-medium backdrop-blur-xs"
          aria-hidden="true"
        >
          {product.plans.length} Opsi Paket
        </div>
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          {/* Unboxed Metadata with middot separators (Zero-Pill Discipline) */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{product.deliveryType}</span>
            <span aria-hidden="true">·</span>
            <span>Garansi {product.warrantyDays} Hari</span>
          </div>

          <h3 className="text-base font-semibold text-zinc-950 font-display leading-snug">
            <button
              type="button"
              onClick={() => onSelectProduct(product)}
              className="text-left hover:text-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              {product.name}
            </button>
          </h3>

          <p className="text-sm text-zinc-600 line-clamp-2 leading-relaxed">
            {product.tagline}
          </p>
        </div>

        <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-zinc-500">Mulai dari</p>
            <p className="text-base font-bold text-zinc-950 font-mono tabular-nums">
              {formatIDR(product.startingPrice)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectProduct(product)}
              className="px-3 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 rounded-lg hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
            >
              Pilih Paket
            </button>
            <button
              type="button"
              disabled={outOfStock || !lowestPlan}
              onClick={() => onQuickAdd(product)}
              aria-label={`Tambah ${product.name} ke keranjang`}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-zinc-300 disabled:text-zinc-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{outOfStock ? 'Habis' : 'Tambah'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
