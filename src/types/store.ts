export type ProductCategory =
  | 'Streaming'
  | 'Musik & Audio'
  | 'AI & Produktivitas'
  | 'Desain & Kreatif'
  | 'Utilitas & Cloud';

export type DeliveryType =
  | 'Akun Private'
  | 'Akun Sharing'
  | 'Invite Email'
  | 'Lisensi Resmi';

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'completed'
  | 'expired'
  | 'failed'
  | 'cancelled';

export interface ProductPlan {
  id: string;
  label: string;
  durationDays: number;
  price: number;
  originalPrice?: number;
  note?: string;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  tagline: string;
  description: string;
  imageUrl: string;
  accentColor: string;
  deliveryType: DeliveryType;
  warrantyDays: number;
  startingPrice: number;
  stockCount: number;
  isActive: boolean;
  isFeatured: boolean;
  plans: ProductPlan[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  productName: string;
  category: ProductCategory;
  deliveryType: DeliveryType;
  planId: string;
  planLabel: string;
  unitPrice: number;
  quantity: number;
  imageUrl: string;
  accentColor: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  planId: string;
  planLabel: string;
  unitPrice: number;
  quantity: number;
}

export interface BorderpayInvoice {
  reference_id: string;
  status: 'pending' | 'paid' | 'expired' | 'failed';
  amount: number;
  customer_pays: number;
  merchant_receives: number;
  fee: number;
  fee_borne_by: string;
  pay_url: string;
  return_url?: string;
  qr_string: string;
  expires_at: string;
  mode: 'live' | 'test' | 'preview';
}

export interface StoreOrder {
  id: string;
  referenceId: string;
  customerUid: string;
  customerName: string;
  customerWhatsapp: string;
  customerEmail?: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  paymentGateway: 'borderpay';
  payUrl?: string;
  qrString?: string;
  expiresAt?: string;
  fee?: number;
  gatewayMode?: 'live' | 'test' | 'preview';
  deliverySummary?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface StockItem {
  id: string;
  productId: string;
  planLabel: string;
  accountIdentifier: string;
  accountSecret: string;
  notes?: string;
  status: 'available' | 'assigned' | 'revoked';
  assignedOrderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreSettings {
  storeName: string;
  whatsappSupport: string;
  announcement?: string;
  updatedAt?: unknown;
}

export interface CheckoutCustomerInput {
  name: string;
  whatsapp: string;
}
