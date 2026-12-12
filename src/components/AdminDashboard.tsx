import {
  CheckCircle2,
  Database,
  KeyRound,
  LogOut,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Settings,
  ShoppingCart,
  Trash2,
  Edit3,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { CATEGORY_IMAGES } from '../data/seedCatalog';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  createStockItemAdmin,
  deleteProductAdmin,
  deleteStockItemAdmin,
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchStockItemsAdmin,
  saveProductAdmin,
  saveStoreSettingsAdmin,
  seedInitialCatalogToFirestore,
  signInWithGoogle,
  signOutAccount,
  updateOrderAdmin,
  updateStockStatusAdmin,
} from '../lib/firebase';
import type {
  DeliveryType,
  OrderStatus,
  Product,
  ProductCategory,
  ProductPlan,
  StockItem,
  StoreOrder,
  StoreSettings,
} from '../types/store';
import {
  buildAdminDeliveryWhatsappMessage,
  buildWhatsappLink,
  formatIDR,
  sanitizeSlugId,
} from '../utils/commerce';

interface AdminDashboardProps {
  currentUser: User | null;
  isAdmin: boolean;
  authLoading: boolean;
  localOrders: StoreOrder[];
  storeSettings: StoreSettings;
  onRefreshStorefront: () => Promise<void>;
  onSettingsSaved: (settings: StoreSettings) => void;
}

type AdminTab = 'overview' | 'products' | 'stock' | 'orders' | 'settings';

const CATEGORIES: ProductCategory[] = [
  'Streaming',
  'Musik & Audio',
  'AI & Produktivitas',
  'Desain & Kreatif',
  'Utilitas & Cloud',
];

const DELIVERY_TYPES: DeliveryType[] = [
  'Akun Private',
  'Akun Sharing',
  'Invite Email',
  'Lisensi Resmi',
];

export function AdminDashboard({
  currentUser,
  isAdmin,
  authLoading,
  localOrders,
  storeSettings,
  onRefreshStorefront,
  onSettingsSaved,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [products, setProducts] = useState<Product[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [cloudOrders, setCloudOrders] = useState<StoreOrder[]>([]);
  const [serverOrders, setServerOrders] = useState<StoreOrder[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  // Borderpay config status from server
  const [bpConfig, setBpConfig] = useState<{
    configured: boolean;
    mode: string;
    webhookConfigured: boolean;
    webhookPath: string;
  } | null>(null);

  // Product editor modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [productFormOpen, setProductFormOpen] = useState(false);

  // Stock item form
  const [stockProductId, setStockProductId] = useState('');
  const [stockPlanLabel, setStockPlanLabel] = useState('1 Bulan');
  const [stockIdentifier, setStockIdentifier] = useState('');
  const [stockSecret, setStockSecret] = useState('');
  const [stockNotes, setStockNotes] = useState('');

  // Store settings form
  const [cfgStoreName, setCfgStoreName] = useState(storeSettings.storeName);
  const [cfgWhatsapp, setCfgWhatsapp] = useState(storeSettings.whatsappSupport);
  const [cfgAnnouncement, setCfgAnnouncement] = useState(storeSettings.announcement || '');

  // Order inline delivery note edit
  const [orderNotes, setOrderNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    setCfgStoreName(storeSettings.storeName);
    setCfgWhatsapp(storeSettings.whatsappSupport);
    setCfgAnnouncement(storeSettings.announcement || '');
  }, [storeSettings]);

  const loadAdminData = async () => {
    if (!isAdmin || !currentUser) return;
    setIsLoadingData(true);
    setActionError('');
    try {
      const idToken = await currentUser.getIdToken();
      const [prods, stocks, ords, srvOrdRes, bpRes] = await Promise.all([
        fetchAllProductsAdmin(),
        fetchStockItemsAdmin(),
        fetchAllOrdersAdmin(),
        fetch('/api/admin/orders', {
          headers: { Authorization: `Bearer ${idToken}` },
        })
          .then((r) => (r.ok ? r.json() : { orders: [] }))
          .catch(() => ({ orders: [] })),
        fetch('/api/payments/config').then((r) => r.json()).catch(() => null),
      ]);
      setProducts(prods);
      setStockItems(stocks);
      setCloudOrders(ords);
      setServerOrders(Array.isArray(srvOrdRes?.orders) ? srvOrdRes.orders : []);
      if (bpRes) setBpConfig(bpRes);
      if (prods.length > 0 && !stockProductId) {
        setStockProductId(prods[0].id);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memuat data admin.');
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadAdminData();
    } else {
      fetch('/api/payments/config')
        .then((r) => r.json())
        .then((data) => setBpConfig(data))
        .catch(() => undefined);
    }
  }, [isAdmin]);

  const notify = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage(''), 3500);
  };

  const handleSeedCatalog = async () => {
    setActionError('');
    try {
      const count = await seedInitialCatalogToFirestore();
      notify(`${count} produk awal berhasil disimpan ke Firestore.`);
      await loadAdminData();
      await onRefreshStorefront();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengisi katalog awal.');
    }
  };

  const openCreateProduct = () => {
    setIsNewProduct(true);
    setEditingProduct({
      id: '',
      name: '',
      category: 'Streaming',
      tagline: '',
      description: '',
      imageUrl: CATEGORY_IMAGES['Streaming'],
      accentColor: '#1D4ED8',
      deliveryType: 'Akun Private',
      warrantyDays: 30,
      startingPrice: 35000,
      stockCount: 10,
      isActive: true,
      isFeatured: false,
      plans: [{ id: '1m', label: '1 Bulan', durationDays: 30, price: 35000 }],
    });
    setProductFormOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setIsNewProduct(false);
    setEditingProduct({
      ...prod,
      plans: prod.plans.map((p) => ({ ...p })),
    });
    setProductFormOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setActionError('');

    const id = isNewProduct
      ? sanitizeSlugId(editingProduct.id || editingProduct.name)
      : editingProduct.id;

    if (!editingProduct.name.trim() || editingProduct.plans.length === 0) {
      setActionError('Nama produk dan minimal 1 paket harga wajib diisi.');
      return;
    }

    const minPrice = Math.min(...editingProduct.plans.map((p) => Number(p.price) || 0));
    const imageUrl =
      editingProduct.imageUrl || CATEGORY_IMAGES[editingProduct.category] || '';

    try {
      await saveProductAdmin(
        {
          ...editingProduct,
          id,
          imageUrl,
          startingPrice: minPrice,
        },
        isNewProduct
      );
      setProductFormOpen(false);
      notify(isNewProduct ? 'Produk baru ditambahkan.' : 'Perubahan produk disimpan.');
      await loadAdminData();
      await onRefreshStorefront();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await deleteProductAdmin(productId);
      notify('Produk dihapus dari katalog.');
      await loadAdminData();
      await onRefreshStorefront();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus produk.');
    }
  };

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockProductId || !stockIdentifier.trim() || !stockSecret.trim()) {
      setActionError('Pilih produk serta isi email/username dan password stok.');
      return;
    }
    setActionError('');
    try {
      const id = `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await createStockItemAdmin({
        id,
        productId: stockProductId,
        planLabel: stockPlanLabel.trim() || '1 Bulan',
        accountIdentifier: stockIdentifier.trim(),
        accountSecret: stockSecret.trim(),
        notes: stockNotes.trim(),
        status: 'available',
      });
      setStockIdentifier('');
      setStockSecret('');
      setStockNotes('');
      notify('Stok akun digital berhasil ditambahkan.');
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan stok.');
    }
  };

  const handleUpdateOrder = async (
    ord: StoreOrder,
    nextStatus: OrderStatus,
    nextNote?: string
  ) => {
    if (!currentUser) return;
    setActionError('');
    try {
      const idToken = await currentUser.getIdToken();
      const tasks: Promise<unknown>[] = [
        fetch(`/api/admin/orders/${encodeURIComponent(ord.referenceId)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            status: nextStatus,
            ...(nextNote !== undefined ? { deliverySummary: nextNote } : {}),
          }),
        }),
      ];

      if (cloudOrders.some((c) => c.id === ord.id)) {
        tasks.push(updateOrderAdmin(ord.id, nextStatus, nextNote));
      }

      await Promise.all(tasks);
      await loadAdminData();
      notify(`Pesanan ${ord.referenceId} diperbarui (${nextStatus}).`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui pesanan.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        storeName: cfgStoreName.trim() || 'VelaPass',
        whatsappSupport: cfgWhatsapp.trim() || '6281234567890',
        announcement: cfgAnnouncement.trim(),
      };
      await saveStoreSettingsAdmin(payload);
      onSettingsSaved(payload);
      notify('Pengaturan toko diperbarui.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-zinc-500">
        Memeriksa sesi autentikasi...
      </div>
    );
  }

  if (!currentUser || !isAdmin) {
    return (
      <section className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-zinc-200 rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-blue-700">Portal Pengelola Toko</p>
            <h1 className="text-2xl font-bold text-zinc-950 font-display">
              Masuk Panel Admin
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Kelola produk aplikasi premium, variasi harga, stok kredensial digital, status pesanan Borderpay.id, serta pengaturan toko.
            </p>
          </div>

          {currentUser && !isAdmin ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
              <p className="text-xs text-amber-900 leading-relaxed">
                Akun <span className="font-mono font-semibold">{currentUser.email}</span> belum terdaftar sebagai admin. Gunakan akun admin utama (<span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>) untuk masuk.
              </p>
              <button
                type="button"
                onClick={() => signOutAccount()}
                className="px-4 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100"
              >
                Keluar & Ganti Akun
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => signInWithGoogle().catch(() => undefined)}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-zinc-950 rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Masuk dengan Google Admin
            </button>
          )}

          <div className="pt-4 border-t border-zinc-100 text-xs text-zinc-500 space-y-1">
            <p>
              Akses terverifikasi Firebase Auth. Email admin utama:{' '}
              <span className="font-mono text-zinc-700">{BOOTSTRAPPED_ADMIN_EMAIL}</span>
            </p>
          </div>
        </div>
      </section>
    );
  }

  // Merge local + cloud + server orders for complete admin visibility (server queue authoritative)
  const allOrdersMap = new Map<string, StoreOrder>();
  for (const ord of [...localOrders, ...cloudOrders, ...serverOrders]) {
    allOrdersMap.set(ord.referenceId, ord);
  }
  const combinedOrders = Array.from(allOrdersMap.values()).sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso)
  );
  const paidOrders = combinedOrders.filter(
    (o) => o.status === 'paid' || o.status === 'completed'
  );
  const awaitingDeliveryOrders = combinedOrders.filter((o) => o.status === 'paid');
  const totalRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const availableStockCount = stockItems.filter((s) => s.status === 'available').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar Navigation */}
        <aside className="lg:w-64 shrink-0 space-y-4">
          <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-1">
            <p className="px-3 py-1 text-xs font-medium text-zinc-500">
              Admin · {currentUser.email}
            </p>
            {[
              { id: 'overview', label: 'Ringkasan', icon: Database },
              { id: 'products', label: 'Produk & Paket', icon: Package },
              { id: 'stock', label: 'Stok Akun Digital', icon: KeyRound },
              { id: 'orders', label: 'Pesanan', icon: ShoppingCart },
              { id: 'settings', label: 'Borderpay & Toko', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as AdminTab)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-zinc-950 text-white'
                      : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-zinc-200">
              <button
                type="button"
                onClick={() => signOutAccount()}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-red-700 rounded-lg hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Keluar Admin</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Admin Workspace */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Top Breadcrumb Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200">
            <div>
              <p className="text-xs text-zinc-500">Admin / {activeTab}</p>
              <h1 className="text-2xl font-bold text-zinc-950 font-display">
                {activeTab === 'overview' && 'Ringkasan Operasional'}
                {activeTab === 'products' && 'Kelola Produk & Harga'}
                {activeTab === 'stock' && 'Inventaris Akun Digital'}
                {activeTab === 'orders' && 'Daftar Pesanan Pelanggan'}
                {activeTab === 'settings' && 'Pengaturan Borderpay.id & Toko'}
              </h1>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={loadAdminData}
                disabled={isLoadingData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingData ? 'animate-spin' : ''}`} />
                <span>Muat Ulang</span>
              </button>
              {activeTab === 'products' && (
                <button
                  type="button"
                  onClick={openCreateProduct}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Produk</span>
                </button>
              )}
            </div>
          </div>

          {actionMessage && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{actionMessage}</span>
            </div>
          )}

          {actionError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-800">
              {actionError}
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs text-zinc-500">Produk di Firestore</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 mt-1">
                    {products.length}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs text-zinc-500">Stok Akun Tersedia</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 mt-1">
                    {availableStockCount}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs text-zinc-500">Perlu Kirim ke WhatsApp</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-1">
                    {awaitingDeliveryOrders.length}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-4">
                  <p className="text-xs text-zinc-500">Omzet Terkonfirmasi</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 mt-1">
                    {formatIDR(totalRevenue)}
                  </p>
                </div>
              </div>

              {products.length === 0 && (
                <div className="bg-white border border-zinc-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-zinc-950">
                      Database Produk Firestore Masih Kosong
                    </h2>
                    <p className="text-xs text-zinc-600">
                      Muat 8 produk unggulan (Netflix, ChatGPT Plus, Spotify, Canva Pro, dll) ke Firestore agar Anda dapat mengedit harga dan stok secara langsung.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSeedCatalog}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    Muat Katalog Awal
                  </button>
                </div>
              )}

              <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-zinc-950">Pesanan Terbaru</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    Kelola Semua
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Referensi</th>
                        <th className="px-4 py-2.5 font-medium">Pelanggan</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium text-right">Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {combinedOrders.slice(0, 6).map((ord) => (
                        <tr key={ord.referenceId} className="hover:bg-zinc-50">
                          <td className="px-4 py-2.5 font-mono font-medium text-zinc-900">
                            {ord.referenceId}
                          </td>
                          <td className="px-4 py-2.5 text-zinc-700">{ord.customerName}</td>
                          <td className="px-4 py-2.5 font-medium text-zinc-800">{ord.status}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-zinc-950">
                            {formatIDR(ord.totalAmount)}
                          </td>
                        </tr>
                      ))}
                      {combinedOrders.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                            Belum ada pesanan masuk.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'products' && (
            <div className="space-y-4">
              {products.length === 0 ? (
                <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-3">
                  <p className="text-sm font-semibold text-zinc-900">
                    Belum ada produk tersimpan di Firestore
                  </p>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleSeedCatalog}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                    >
                      Muat Katalog Awal (8 Produk)
                    </button>
                    <button
                      type="button"
                      onClick={openCreateProduct}
                      className="px-4 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50"
                    >
                      Buat Manual
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200">
                        <tr>
                          <th className="px-4 py-3 font-medium">Aplikasi</th>
                          <th className="px-4 py-3 font-medium">Kategori</th>
                          <th className="px-4 py-3 font-medium">Pengiriman</th>
                          <th className="px-4 py-3 font-medium text-right">Mulai Harga</th>
                          <th className="px-4 py-3 font-medium text-right">Stok</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {products.map((prod) => (
                          <tr key={prod.id} className="hover:bg-zinc-50">
                            <td className="px-4 py-3 font-semibold text-zinc-950">
                              {prod.name}
                            </td>
                            <td className="px-4 py-3 text-zinc-600">{prod.category}</td>
                            <td className="px-4 py-3 text-zinc-600">{prod.deliveryType}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-zinc-900">
                              {formatIDR(prod.startingPrice)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-800">
                              {prod.stockCount}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={
                                  prod.isActive
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-zinc-400 font-medium'
                                }
                              >
                                {prod.isActive ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(prod)}
                                  aria-label={`Edit ${prod.name}`}
                                  className="p-1.5 text-zinc-600 hover:text-blue-700 rounded hover:bg-blue-50"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(prod.id)}
                                  aria-label={`Hapus ${prod.name}`}
                                  className="p-1.5 text-zinc-500 hover:text-red-700 rounded hover:bg-red-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'stock' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddStock}
                className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-bold text-zinc-950">
                  Tambah Kredensial Akun ke Gudang Stok
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="stk-prod" className="block text-xs font-medium text-zinc-700 mb-1">
                      Produk
                    </label>
                    <select
                      id="stk-prod"
                      value={stockProductId}
                      onChange={(e) => setStockProductId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                      {products.length === 0 && (
                        <option value="">Muat katalog produk terlebih dahulu</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="stk-plan" className="block text-xs font-medium text-zinc-700 mb-1">
                      Label Paket
                    </label>
                    <input
                      id="stk-plan"
                      type="text"
                      value={stockPlanLabel}
                      onChange={(e) => setStockPlanLabel(e.target.value)}
                      placeholder="Contoh: 1 Bulan Private"
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="stk-email" className="block text-xs font-medium text-zinc-700 mb-1">
                      Email / Username Akun
                    </label>
                    <input
                      id="stk-email"
                      type="text"
                      value={stockIdentifier}
                      onChange={(e) => setStockIdentifier(e.target.value)}
                      placeholder="akun@domain.com"
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="stk-pass" className="block text-xs font-medium text-zinc-700 mb-1">
                      Password / Voucher
                    </label>
                    <input
                      id="stk-pass"
                      type="text"
                      value={stockSecret}
                      onChange={(e) => setStockSecret(e.target.value)}
                      placeholder="Sandi rahasia"
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="stk-note" className="block text-xs font-medium text-zinc-700 mb-1">
                      Catatan Instruksi (Opsional)
                    </label>
                    <input
                      id="stk-note"
                      type="text"
                      value={stockNotes}
                      onChange={(e) => setStockNotes(e.target.value)}
                      placeholder="Profil 2 · PIN 1234"
                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={products.length === 0}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-zinc-300"
                >
                  Simpan Stok Akun
                </button>
              </form>

              <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200">
                      <tr>
                        <th className="px-4 py-3 font-medium">Produk</th>
                        <th className="px-4 py-3 font-medium">Paket</th>
                        <th className="px-4 py-3 font-medium">Akun</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {stockItems.map((stk) => (
                        <tr key={stk.id} className="hover:bg-zinc-50">
                          <td className="px-4 py-3 font-medium text-zinc-900">
                            {stk.productId}
                          </td>
                          <td className="px-4 py-3 text-zinc-600">{stk.planLabel}</td>
                          <td className="px-4 py-3 font-mono text-zinc-800">
                            {stk.accountIdentifier} / {stk.accountSecret}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              aria-label={`Ubah status stok ${stk.accountIdentifier}`}
                              value={stk.status}
                              onChange={async (e) => {
                                await updateStockStatusAdmin(
                                  stk.id,
                                  e.target.value as StockItem['status']
                                );
                                await loadAdminData();
                              }}
                              className="px-2 py-1 text-xs border border-zinc-200 rounded bg-white"
                            >
                              <option value="available">Tersedia</option>
                              <option value="assigned">Terjual</option>
                              <option value="revoked">Dicabut</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteStockItemAdmin(stk.id);
                                await loadAdminData();
                              }}
                              aria-label={`Hapus stok ${stk.accountIdentifier}`}
                              className="p-1.5 text-zinc-400 hover:text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {stockItems.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-zinc-500">
                            Belum ada data stok kredensial tersimpan.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200">
                    <tr>
                      <th className="px-4 py-3 font-medium">Referensi</th>
                      <th className="px-4 py-3 font-medium">Pemesan & WhatsApp</th>
                      <th className="px-4 py-3 font-medium">Item</th>
                      <th className="px-4 py-3 font-medium text-right">Total</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Pengiriman WhatsApp & Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {combinedOrders.map((ord) => (
                      <tr key={ord.referenceId} className="hover:bg-zinc-50 align-top">
                        <td className="px-4 py-3 font-mono font-semibold text-zinc-950">
                          {ord.referenceId}
                        </td>
                        <td className="px-4 py-3 text-zinc-700">
                          <div className="font-medium text-zinc-900">{ord.customerName}</div>
                          <div className="font-mono text-zinc-800">{ord.customerWhatsapp}</div>
                          {ord.customerEmail && (
                            <div className="text-zinc-500">{ord.customerEmail}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-zinc-700">
                          {ord.items.map((i, idx) => (
                            <div key={idx}>
                              {i.productName} ({i.planLabel}) × {i.quantity}
                            </div>
                          ))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-zinc-950">
                          {formatIDR(ord.totalAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Ubah status pesanan ${ord.referenceId}`}
                            value={ord.status}
                            onChange={(e) =>
                              handleUpdateOrder(ord, e.target.value as OrderStatus)
                            }
                            className="px-2 py-1 text-xs border border-zinc-200 rounded bg-white"
                          >
                            <option value="pending">pending</option>
                            <option value="paid">paid</option>
                            <option value="completed">completed</option>
                            <option value="expired">expired</option>
                            <option value="failed">failed</option>
                            <option value="cancelled">cancelled</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={buildWhatsappLink(
                                ord.customerWhatsapp,
                                buildAdminDeliveryWhatsappMessage(ord)
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Kirim Akun via WhatsApp</span>
                            </a>
                            {ord.status === 'paid' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateOrder(
                                    ord,
                                    'completed',
                                    orderNotes[ord.referenceId] ??
                                      'Akun sudah dikirim ke WhatsApp pelanggan oleh admin.'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap"
                              >
                                Tandai Selesai
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label={`Catatan pengiriman ${ord.referenceId}`}
                              value={orderNotes[ord.referenceId] ?? ord.deliverySummary ?? ''}
                              onChange={(e) =>
                                setOrderNotes((prev) => ({
                                  ...prev,
                                  [ord.referenceId]: e.target.value,
                                }))
                              }
                              placeholder="Catatan admin / status kirim WA..."
                              className="px-2 py-1 text-xs border border-zinc-200 rounded w-52"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateOrder(
                                  ord,
                                  ord.status,
                                  orderNotes[ord.referenceId] ?? ord.deliverySummary ?? ''
                                )
                              }
                              className="px-2 py-1 text-xs font-medium bg-zinc-900 text-white rounded hover:bg-zinc-800"
                            >
                              Simpan
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {combinedOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                          Belum ada transaksi tercatat.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-zinc-950 font-display">
                  Integrasi Payment Gateway Borderpay.id
                </h2>
                <div className="space-y-2 text-xs text-zinc-600 leading-relaxed">
                  <div className="flex items-center justify-between py-2 border-b border-zinc-100">
                    <span>Status API Key Server</span>
                    <span className="font-mono font-semibold text-zinc-950">
                      {bpConfig?.configured ? `Aktif (${bpConfig.mode})` : 'Mode Pratinjau (Belum diatur)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-zinc-100">
                    <span>Token Verifikasi Webhook</span>
                    <span className="font-mono font-semibold text-zinc-950">
                      {bpConfig?.webhookConfigured ? 'Terpasang' : 'Belum diatur'}
                    </span>
                  </div>
                  <div className="pt-2 space-y-1.5">
                    <p className="font-semibold text-zinc-900">URL Webhook untuk Dashboard Borderpay.id:</p>
                    <code className="block p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg font-mono text-xs text-zinc-800 break-all">
                      {`${window.location.origin}/api/payments/webhook`}
                    </code>
                    <p className="text-zinc-500 pt-1">
                      Tambahkan <span className="font-mono">BORDERPAY_API_KEY</span> dan{' '}
                      <span className="font-mono">BORDERPAY_WEBHOOK_TOKEN</span> pada panel Secrets server agar transaksi langsung terhubung ke akun Borderpay.id Anda.
                    </p>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="text-base font-bold text-zinc-950 font-display">
                  Identitas & Pengumuman Toko
                </h2>
                <div>
                  <label htmlFor="cfg-name" className="block text-xs font-medium text-zinc-700 mb-1">
                    Nama Toko
                  </label>
                  <input
                    id="cfg-name"
                    type="text"
                    value={cfgStoreName}
                    onChange={(e) => setCfgStoreName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-wa" className="block text-xs font-medium text-zinc-700 mb-1">
                    Nomor WhatsApp Support
                  </label>
                  <input
                    id="cfg-wa"
                    type="text"
                    value={cfgWhatsapp}
                    onChange={(e) => setCfgWhatsapp(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-ann" className="block text-xs font-medium text-zinc-700 mb-1">
                    Teks Kicker Hero
                  </label>
                  <input
                    id="cfg-ann"
                    type="text"
                    value={cfgAnnouncement}
                    onChange={(e) => setCfgAnnouncement(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                >
                  Simpan Pengaturan Toko
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Product Create / Edit Modal */}
      {productFormOpen && editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-prod-modal-title"
        >
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-zinc-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h2 id="admin-prod-modal-title" className="text-lg font-bold text-zinc-950 font-display">
                {isNewProduct ? 'Tambah Produk Premium' : `Edit ${editingProduct.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                aria-label="Tutup form produk"
                className="p-1.5 text-zinc-500 hover:text-zinc-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prod-name" className="block text-xs font-medium text-zinc-700 mb-1">
                    Nama Aplikasi
                  </label>
                  <input
                    id="prod-name"
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-medium text-zinc-700 mb-1">
                    Kategori
                  </label>
                  <select
                    id="prod-cat"
                    value={editingProduct.category}
                    onChange={(e) => {
                      const cat = e.target.value as ProductCategory;
                      setEditingProduct({
                        ...editingProduct,
                        category: cat,
                        imageUrl: CATEGORY_IMAGES[cat] || editingProduct.imageUrl,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prod-deliv" className="block text-xs font-medium text-zinc-700 mb-1">
                    Metode Pengiriman
                  </label>
                  <select
                    id="prod-deliv"
                    value={editingProduct.deliveryType}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        deliveryType: e.target.value as DeliveryType,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                  >
                    {DELIVERY_TYPES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="prod-warr" className="block text-xs font-medium text-zinc-700 mb-1">
                      Garansi (Hari)
                    </label>
                    <input
                      id="prod-warr"
                      type="number"
                      min={0}
                      value={editingProduct.warrantyDays}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          warrantyDays: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="prod-stk" className="block text-xs font-medium text-zinc-700 mb-1">
                      Stok Tampil
                    </label>
                    <input
                      id="prod-stk"
                      type="number"
                      min={0}
                      value={editingProduct.stockCount}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          stockCount: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="prod-tag" className="block text-xs font-medium text-zinc-700 mb-1">
                  Tagline Singkat
                </label>
                <input
                  id="prod-tag"
                  type="text"
                  required
                  value={editingProduct.tagline}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, tagline: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-medium text-zinc-700 mb-1">
                  Deskripsi Lengkap
                </label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  required
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-zinc-900">
                    Daftar Paket & Harga (Maks 6)
                  </p>
                  {editingProduct.plans.length < 6 && (
                    <button
                      type="button"
                      onClick={() => {
                        const newPlan: ProductPlan = {
                          id: `plan-${Date.now()}`,
                          label: '1 Bulan Baru',
                          durationDays: 30,
                          price: 45000,
                        };
                        setEditingProduct({
                          ...editingProduct,
                          plans: [...editingProduct.plans, newPlan],
                        });
                      }}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      + Tambah Paket
                    </button>
                  )}
                </div>

                {editingProduct.plans.map((plan, idx) => (
                  <div
                    key={plan.id}
                    className="grid grid-cols-12 gap-2 items-center bg-zinc-50 p-2.5 rounded-lg border border-zinc-200"
                  >
                    <input
                      type="text"
                      aria-label={`Nama paket ${idx + 1}`}
                      value={plan.label}
                      onChange={(e) => {
                        const copy = [...editingProduct.plans];
                        copy[idx] = { ...plan, label: e.target.value };
                        setEditingProduct({ ...editingProduct, plans: copy });
                      }}
                      placeholder="Label Paket"
                      className="col-span-6 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded"
                    />
                    <input
                      type="number"
                      aria-label={`Harga paket ${idx + 1}`}
                      value={plan.price}
                      onChange={(e) => {
                        const copy = [...editingProduct.plans];
                        copy[idx] = { ...plan, price: Number(e.target.value) };
                        setEditingProduct({ ...editingProduct, plans: copy });
                      }}
                      placeholder="Harga IDR"
                      className="col-span-4 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded font-mono"
                    />
                    <div className="col-span-2 text-right">
                      {editingProduct.plans.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const copy = editingProduct.plans.filter((_, i) => i !== idx);
                            setEditingProduct({ ...editingProduct, plans: copy });
                          }}
                          aria-label={`Hapus paket ${plan.label}`}
                          className="p-1 text-zinc-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800">
                <input
                  type="checkbox"
                  checked={editingProduct.isActive}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, isActive: e.target.checked })
                  }
                  className="rounded border-zinc-300"
                />
                <span>Tampilkan produk di etalase pelanggan</span>
              </label>
            </div>

            <div className="px-6 py-4 border-t border-zinc-200 bg-zinc-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                className="px-4 py-2 text-sm font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
