
- Merchant types (restaurant/canteen/grocery) share one dashboard; admins reuse the same catalogue editor and existing menu tables for verified outlets — avoids duplicate dashboards and catalogues.
- Grocery preset options live in menu_items.quantity_options; the server prices each order line from order_items.option_label — prevents client price tampering.
- Merchant navigation uses four shared destinations (Home, Orders, Menu/Products, More), with type-specific wording from merchantTerms — keeps one operational workspace.
- Route all user-selected images through the shared pre-upload optimizer with a purpose preset — keeps storage and mobile image payloads bounded without changing existing URLs.
- Scope customer typography with a route/account-aware body class and bundled fonts — includes portal dialogs and native offline loading without changing merchant/admin styling.
- Staff accounts are auth users with role 'staff' and a restaurant_staff row, created only by the manage-staff edge function using a synthetic email (src/lib/staff.ts) — no email/OTP needed and owners control access.
- Staff order access goes through private.is_restaurant_staff in RLS plus guard_staff_order_update (accept/reject/prepare/ready, with handover completed only through confirm_pickup OTP verification) — keeps payouts, menu and settings owner-only.
- Menu photo imports use lazy browser-only OCR and a human-reviewed atomic batch with stable IDs; imported items stay unavailable until individually photographed and enabled — avoids publishing OCR mistakes and retry duplicates.

- Customer product detail URLs use the existing outlet route with a product query parameter and shared live catalogue queries; variant labels remain the existing server-priced option_label, avoiding duplicate catalogues or schema changes.
- Shopping and merchant order views share an image placeholder and order-line renderer; absent brand, add-on and instruction fields must not be fabricated or encoded into pricing labels.
- Outlet catalogue search goes through the `smart_food_search` RPC (outlet-scoped, available items only) with product `search_tags` and the shared `search_synonyms` dictionary; the client only maps returned ids onto the already-loaded menu — keeps one catalogue and server-side ranking.
- Mart CSV import uses the existing menu_items table and owner-scoped insert-only RPC batches with stable IDs; Mart photos use lazy single-thread WASM removal and the existing Backblaze namespace, deleting only unreferenced generated photos — avoids duplicate catalogues, overwrites and broken image links.
- Coin balances use the existing user_wallet plus coin_lots and immutable coin_transactions; all earning, redemption, transfers, reversals, funding and settlement mutations go through server-side functions so outlet origin and idempotency are preserved.
- Coin wallet cards and checkout source selection derive from the existing coin_lots and coin_lot_consumptions; multi-source redemption and transfer eligibility/limits stay in server functions — preserves outlet origin, balances and idempotency.
- Google customer sign-in uses native SocialLogin ID tokens on Capacitor and Supabase OAuth on web; customers without a username go through the shared setup route before the dashboard — keeps one account/profile flow across platforms.
