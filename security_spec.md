# Security Specification & Threat Model — VelaPass

## 1. Data Invariants
1. **Catalog Integrity**: Only verified admins (`isAdmin()`) may create, edit, or delete `/products/{productId}` records. Visitors may read products only when `resource.data.isActive == true`.
2. **Credential Isolation**: Digital account credentials in `/stock_items/{stockId}` contain sensitive access details and MUST NEVER be readable or listable by customers or unauthenticated visitors.
3. **Order Ownership & State Locking**: A customer order in `/orders/{orderId}` can only be created by a verified signed-in user with `customerUid == request.auth.uid` and `status == 'pending'`. Once an order reaches a terminal state (`paid`, `completed`, `cancelled`), non-admin users cannot mutate it.
4. **Admin Bootstrap & Spoof Resistance**: Admin privileges require `request.auth != null && request.auth.token.email_verified == true` AND either matching the bootstrapped owner email or existing in `/admins/{request.auth.uid}`.
5. **Payment Secrets Boundary**: `BORDERPAY_API_KEY` and `BORDERPAY_WEBHOOK_TOKEN` remain exclusively on the Node/Express server (`process.env`). Webhook payloads verify `x-borderpay-token` before updating payment status.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Product Write**: Anonymous POST to `/products/p1` -> `PERMISSION_DENIED`.
2. **Non-Admin Product Price Tampering**: Signed-in non-admin customer updates `/products/p1` `startingPrice` to `1` -> `PERMISSION_DENIED`.
3. **Customer Reading Secret Stock Inventory**: Signed-in customer lists `/stock_items` -> `PERMISSION_DENIED`.
4. **Order Identity Spoofing**: Customer A creates `/orders/ord_1` with `customerUid: "victim_uid"` -> `PERMISSION_DENIED`.
5. **Order Pre-Paid Forgery**: Customer creates `/orders/ord_1` with `status: "paid"` directly -> `PERMISSION_DENIED`.
6. **Shadow Field Injection on Order Create**: Customer adds `"isAdminOverride": true` to order create payload -> `PERMISSION_DENIED` (`hasOnly()` gate).
7. **Cross-Customer Order Read**: Customer A calls `get` or `list` on Customer B's order -> `PERMISSION_DENIED`.
8. **Terminal State Mutation**: Customer tries to alter `totalAmount` or `status` after order is `paid` -> `PERMISSION_DENIED`.
9. **Resource Poisoning / Oversized ID**: Write to `/orders/` with 200-char ID or invalid characters (`../admin`) -> `PERMISSION_DENIED` (`isValidId()`).
10. **Timestamp Backdating**: Customer creates order with custom `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
11. **Unverified Email Admin Spoof**: User with `email_verified: false` tries to access admin routes -> `PERMISSION_DENIED`.
12. **Self-Admin Escalation**: Customer writes own UID to `/admins/{uid}` -> `PERMISSION_DENIED`.
