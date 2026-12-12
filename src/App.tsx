import { onAuthStateChanged, type User } from 'firebase/auth';
import { Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { HeroSection } from './components/HeroSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { Navbar, type ActivePage } from './components/Navbar';
import { OrderLookupView } from './components/OrderLookupView';
import { ProductCard } from './components/ProductCard';
import { ProductModal } from './components/ProductModal';
import { SEED_PRODUCTS } from './data/seedCatalog';
import {
  auth,
  checkIsAdmin,
  fetchActiveProducts,
  fetchStoreSettings,
} from './lib/firebase';
import type {
  CartItem,
  Product,
  ProductPlan,
  StoreOrder,
  StoreSettings,
} from './types/store';
import { calculateCartTotals, filterProducts } from './utils/commerce';

const CATEGORIES = [
  'Semua',
  'Streaming',
  'Musik & Audio',
  'AI & Produktivitas',
  'Desain & Kreatif',
];

const CART_STORAGE_KEY = 'velapass_cart_v1';
const ORDERS_STORAGE_KEY = 'velapass_orders_v1';

function getPageFromLocation(): ActivePage {
  if (typeof window === 'undefined') return 'storefront';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/admin' || path.startsWith('/admin/') || hash === '#/admin') {
    return 'admin';
  }
  if (path === '/pesanan' || path === '/orders' || hash === '#/orders') {
    return 'orders';
  }
  return 'storefront';
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>(() => getPageFromLocation());
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [localOrders, setLocalOrders] = useState<StoreOrder[]>(() => {
    try {
      const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StoreOrder[]) : [];
    } catch {
      return [];
    }
  });

  const [lookupInitialRef, setLookupInitialRef] = useState('');

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  const [storeSettings, setStoreSettings] = useState<StoreSettings>({
    storeName: 'VelaPass',
    whatsappSupport: '6281234567890',
    announcement: 'Langganan Digital Resmi · Checkout QRIS & VA Borderpay.id',
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(localOrders.slice(0, 30)));
    } catch {
      // ignore storage quota errors
    }
  }, [localOrders]);

  const loadCatalogAndSettings = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [remoteProducts, remoteSettings] = await Promise.all([
        fetchActiveProducts().catch(() => []),
        fetchStoreSettings().catch(() => null),
      ]);
      if (remoteProducts.length > 0) {
        setProducts(remoteProducts);
      } else {
        setProducts(SEED_PRODUCTS);
      }
      if (remoteSettings) {
        setStoreSettings(remoteSettings);
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadCatalogAndSettings();
  }, [loadCatalogAndSettings]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const adminStatus = await checkIsAdmin(user).catch(() => false);
          setIsAdmin(adminStatus);
        } finally {
          setAuthLoading(false);
        }
      } else {
        setIsAdmin(false);
        setAuthLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const onLocationChange = () => {
      setActivePage(getPageFromLocation());
    };
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

  const syncOrderFromServer = useCallback(async (referenceId: string): Promise<StoreOrder | null> => {
    const res = await fetch(`/api/payments/status/${encodeURIComponent(referenceId)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const updated: StoreOrder | undefined = data.order;
    if (!updated) return null;

    setLocalOrders((prev) => {
      const existing = prev.find((o) => o.referenceId === updated.referenceId);
      if (existing) {
        const merged: StoreOrder = {
          ...existing,
          ...updated,
          customerName:
            updated.customerName && updated.customerName !== 'Pelanggan Borderpay'
              ? updated.customerName
              : existing.customerName,
          customerWhatsapp:
            updated.customerWhatsapp && updated.customerWhatsapp !== '-'
              ? updated.customerWhatsapp
              : existing.customerWhatsapp,
          items: updated.items.length > 0 ? updated.items : existing.items,
          totalAmount: updated.totalAmount > 0 ? updated.totalAmount : existing.totalAmount,
        };
        return prev.map((o) => (o.referenceId === updated.referenceId ? merged : o));
      }
      return [updated, ...prev];
    });
    return updated;
  }, []);

  // Handle Borderpay.id return_url (?order=VP-...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedOrderRef = params.get('order');
    if (returnedOrderRef) {
      setLookupInitialRef(returnedOrderRef);
      setActivePage('orders');
      syncOrderFromServer(returnedOrderRef).catch(() => undefined);
    }
  }, [syncOrderFromServer]);

  const filteredProducts = useMemo(
    () => filterProducts(products, searchQuery, selectedCategory),
    [products, searchQuery, selectedCategory]
  );

  const { itemCount } = useMemo(() => calculateCartTotals(cart), [cart]);

  const addItemToCart = (product: Product, plan: ProductPlan) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === product.id && i.planId === plan.id
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          category: product.category,
          deliveryType: product.deliveryType,
          planId: plan.id,
          planLabel: plan.label,
          unitPrice: plan.price,
          quantity: 1,
          imageUrl: product.imageUrl,
          accentColor: product.accentColor,
        },
      ];
    });
  };

  const handleQuickAdd = (product: Product) => {
    const defaultPlan = product.plans[0];
    if (!defaultPlan) return;
    addItemToCart(product, defaultPlan);
    setCartOpen(true);
  };

  const handleBuyNow = (product: Product, plan: ProductPlan) => {
    addItemToCart(product, plan);
    setCheckoutOpen(true);
  };

  const handleUpdateQty = (productId: string, planId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.planId === planId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string, planId: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.planId === planId))
    );
  };

  const handleNavigate = (page: ActivePage, sectionId?: string) => {
    setActivePage(page);
    const targetPath = page === 'admin' ? '/admin' : page === 'orders' ? '/pesanan' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    if (page === 'storefront' && sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#111315]">
      <Navbar
        storeName={storeSettings.storeName}
        activePage={activePage}
        cartCount={itemCount}
        onNavigate={handleNavigate}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1">
        {activePage === 'storefront' && (
          <>
            <HeroSection
              announcement={storeSettings.announcement}
              onExploreCatalog={() => handleNavigate('storefront', 'katalog')}
              onOpenOrderLookup={() => handleNavigate('orders')}
            />

            {/* Katalog Produk */}
            <section id="katalog" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-blue-700">Katalog Aplikasi Premium</p>
                  <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950 font-display">
                    Pilihan Langganan Terpopuler
                  </h2>
                </div>

                {/* Search Input */}
                <div className="relative w-full md:w-72">
                  <label htmlFor="catalog-search" className="sr-only">
                    Cari aplikasi premium
                  </label>
                  <Search
                    className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="catalog-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari Netflix, ChatGPT, Canva..."
                    className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>
              </div>

              {/* Segmented Category Filter */}
              <div
                role="group"
                aria-label="Filter kategori produk"
                className="flex items-center gap-1.5 p-1.5 bg-zinc-200/70 rounded-xl max-w-full w-fit overflow-x-auto"
              >
                {CATEGORIES.map((category) => {
                  const active = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>

              {/* Product Grid */}
              {loadingCatalog ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-96 bg-white border border-zinc-200 rounded-xl animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-zinc-900">
                    Produk tidak ditemukan untuk pencarian "{searchQuery}"
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('Semua');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100"
                  >
                    Tampilkan Semua Produk
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelectProduct={(p) => setSelectedProduct(p)}
                      onQuickAdd={handleQuickAdd}
                    />
                  ))}
                </div>
              )}
            </section>

            <HowItWorksSection />
          </>
        )}

        {activePage === 'orders' && (
          <OrderLookupView
            localOrders={localOrders}
            whatsappSupport={storeSettings.whatsappSupport}
            initialSearchRef={lookupInitialRef}
            onSyncOrderFromServer={syncOrderFromServer}
          />
        )}

        {activePage === 'admin' && (
          <AdminDashboard
            currentUser={currentUser}
            isAdmin={isAdmin}
            authLoading={authLoading}
            localOrders={localOrders}
            storeSettings={storeSettings}
            onRefreshStorefront={loadCatalogAndSettings}
            onSettingsSaved={(s) => setStoreSettings(s)}
          />
        )}
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="space-y-1">
            <p className="font-semibold text-zinc-900 font-display">
              {storeSettings.storeName}
            </p>
            <p>Langganan aplikasi premium bergaransi · Pembayaran resmi via Borderpay.id</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('storefront', 'katalog')}
              className="hover:text-zinc-900"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('orders')}
              className="hover:text-zinc-900"
            >
              Cek Pesanan
            </button>
            <a
              href={`https://wa.me/${storeSettings.whatsappSupport.replace(/\D/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-900"
            >
              Bantuan WhatsApp
            </a>
          </div>
        </div>
      </footer>

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(prod, plan) => {
          addItemToCart(prod, plan);
          setCartOpen(true);
        }}
        onBuyNow={handleBuyNow}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onProceedCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        isOpen={checkoutOpen}
        items={cart}
        whatsappSupport={storeSettings.whatsappSupport}
        onClose={() => setCheckoutOpen(false)}
        onOrderCreated={(ord) => {
          setLocalOrders((prev) => [ord, ...prev]);
        }}
        onOrderUpdated={(ord) => {
          setLocalOrders((prev) =>
            prev.map((o) => (o.referenceId === ord.referenceId ? ord : o))
          );
        }}
        onClearCart={() => setCart([])}
        onOpenOrderLookup={(refId) => {
          setLookupInitialRef(refId);
          handleNavigate('orders');
        }}
      />
    </div>
  );
}
