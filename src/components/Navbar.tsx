import { ShoppingBag, Menu, X } from 'lucide-react';
import { useState } from 'react';

export type ActivePage = 'storefront' | 'orders' | 'admin';

interface NavbarProps {
  storeName: string;
  activePage: ActivePage;
  cartCount: number;
  onNavigate: (page: ActivePage, sectionId?: string) => void;
  onOpenCart: () => void;
}

export function Navbar({
  storeName,
  activePage,
  cartCount,
  onNavigate,
  onOpenCart,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinkClass = (isActive: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      isActive
        ? 'text-zinc-950 border-blue-700'
        : 'text-zinc-600 border-transparent hover:text-zinc-950'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onNavigate('storefront');
          }}
          className="text-xl font-bold tracking-tight text-zinc-950 font-display whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          {storeName}
        </button>

        {/* Zone 2: Clean Customer Navigation Links (Admin hidden from storefront) */}
        <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-8">
          <button
            type="button"
            onClick={() => onNavigate('storefront', 'katalog')}
            className={navLinkClass(activePage === 'storefront')}
          >
            Katalog
          </button>
          <button
            type="button"
            onClick={() => onNavigate('storefront', 'cara-order')}
            className={navLinkClass(false)}
          >
            Cara Order
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className={navLinkClass(activePage === 'orders')}
          >
            Cek Pesanan
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Buka keranjang belanja, ${cartCount} item`}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-zinc-950 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Keranjang</span>
            <span className="font-mono tabular-nums text-zinc-300">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 text-zinc-700 hover:text-zinc-950 rounded-lg border border-zinc-200"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Navigasi seluler"
          className="md:hidden border-t border-zinc-200 bg-white px-4 py-3 flex flex-col gap-1"
        >
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate('storefront', 'katalog');
            }}
            className="text-left px-3 py-2.5 text-sm font-medium text-zinc-900 rounded-lg hover:bg-zinc-100"
          >
            Katalog
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate('storefront', 'cara-order');
            }}
            className="text-left px-3 py-2.5 text-sm font-medium text-zinc-700 rounded-lg hover:bg-zinc-100"
          >
            Cara Order
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate('orders');
            }}
            className="text-left px-3 py-2.5 text-sm font-medium text-zinc-700 rounded-lg hover:bg-zinc-100"
          >
            Cek Pesanan
          </button>
        </nav>
      )}
    </header>
  );
}
