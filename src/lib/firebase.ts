import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { SEED_PRODUCTS } from '../data/seedCatalog';
import type {
  OrderStatus,
  Product,
  StockItem,
  StoreOrder,
  StoreSettings,
} from '../types/store';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAPPED_ADMIN_EMAIL = 'ayuismaalabibbah@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchActiveProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(50)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductAdmin(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const path = `products/${product.id}`;
  const ref = doc(db, 'products', product.id);
  const sanitizedPayload = {
    id: product.id.slice(0, 128),
    name: product.name.trim().slice(0, 120),
    category: product.category,
    tagline: product.tagline.trim().slice(0, 180),
    description: product.description.trim().slice(0, 1200),
    imageUrl: (product.imageUrl || '').slice(0, 500),
    accentColor: (product.accentColor || '#1D4ED8').slice(0, 24),
    deliveryType: product.deliveryType,
    warrantyDays: Math.max(0, Math.min(3650, Math.round(product.warrantyDays))),
    startingPrice: Math.max(0, Math.min(100000000, Math.round(product.startingPrice))),
    stockCount: Math.max(0, Math.min(100000, Math.round(product.stockCount))),
    isActive: Boolean(product.isActive),
    isFeatured: Boolean(product.isFeatured),
    plans: product.plans.slice(0, 6),
  };

  try {
    if (isNew) {
      await setDoc(ref, {
        ...sanitizedPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...sanitizedPayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedInitialCatalogToFirestore(): Promise<number> {
  const path = 'products';
  try {
    const batch = writeBatch(db);
    for (const item of SEED_PRODUCTS.slice(0, 10)) {
      const ref = doc(db, path, item.id);
      batch.set(ref, {
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return SEED_PRODUCTS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchStockItemsAdmin(): Promise<StockItem[]> {
  const path = 'stock_items';
  try {
    const q = query(collection(db, path), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data() as StockItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStockItemAdmin(
  item: Omit<StockItem, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `stock_items/${item.id}`;
  try {
    await setDoc(doc(db, 'stock_items', item.id), {
      id: item.id.slice(0, 128),
      productId: item.productId.slice(0, 128),
      planLabel: item.planLabel.trim().slice(0, 80),
      accountIdentifier: item.accountIdentifier.trim().slice(0, 160),
      accountSecret: item.accountSecret.trim().slice(0, 200),
      notes: (item.notes || '').trim().slice(0, 400),
      status: item.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStockStatusAdmin(
  stockId: string,
  status: StockItem['status'],
  assignedOrderId?: string
): Promise<void> {
  const path = `stock_items/${stockId}`;
  try {
    await updateDoc(doc(db, 'stock_items', stockId), {
      status,
      ...(assignedOrderId ? { assignedOrderId: assignedOrderId.slice(0, 128) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStockItemAdmin(stockId: string): Promise<void> {
  const path = `stock_items/${stockId}`;
  try {
    await deleteDoc(doc(db, 'stock_items', stockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCustomerOrderInFirestore(
  order: StoreOrder
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = `orders/${order.id}`;
  try {
    await setDoc(doc(db, 'orders', order.id), {
      id: order.id.slice(0, 128),
      referenceId: order.referenceId.slice(0, 64),
      customerUid: uid,
      customerName: order.customerName.trim().slice(0, 100),
      customerEmail: (order.customerEmail || '').trim().slice(0, 160),
      customerWhatsapp: order.customerWhatsapp.trim().slice(0, 30),
      items: order.items.slice(0, 20),
      totalAmount: Math.round(order.totalAmount),
      status: 'pending',
      paymentGateway: 'borderpay',
      payUrl: (order.payUrl || '').slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyOrdersFirestore(): Promise<StoreOrder[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('customerUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        ...raw,
        createdAtIso: raw.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAtIso: raw.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      } as StoreOrder;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<StoreOrder[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        ...raw,
        createdAtIso: raw.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAtIso: raw.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      } as StoreOrder;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderAdmin(
  orderId: string,
  status: OrderStatus,
  deliverySummary?: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      ...(deliverySummary !== undefined
        ? { deliverySummary: deliverySummary.trim().slice(0, 1000) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  const path = 'store_settings/default';
  try {
    const snap = await getDoc(doc(db, 'store_settings', 'default'));
    return snap.exists() ? (snap.data() as StoreSettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStoreSettingsAdmin(
  settings: Omit<StoreSettings, 'updatedAt'>
): Promise<void> {
  const path = 'store_settings/default';
  try {
    await setDoc(doc(db, 'store_settings', 'default'), {
      storeName: settings.storeName.trim().slice(0, 80),
      whatsappSupport: settings.whatsappSupport.trim().slice(0, 30),
      announcement: (settings.announcement || '').trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
