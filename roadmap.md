
- [x] Redesign merchant UI only around existing orders, pickup, catalog, payouts, and settings; exclude teams and shifts.
- [x] Add compact grocery category browsing and optimize all new image uploads before storage.
- [x] Refresh customer typography only with Plus Jakarta Sans, lighter weights and restrained headings; preserve branding and behavior (public-page preview verified; signed-in preview unavailable).
- [x] Single type-aware order tracker; reorder respects availability, pause, discounts and instant items.
- [x] Merchant "New Order" alert fires once payment is confirmed (device test pending).
- [x] Add/edit product buttons hardened; "Ready instantly" option for food outlets.
- [x] Remove cash-on-pickup wording; instant items skip prep and buffer time.
- [x] Admin per-merchant 5% commission toggle applied to earnings, payouts and alerts.
- [x] Verify Order Placed screen buttons (Track Order, Back to Home) — routes and links confirmed working.
- [x] Full app audit: customer, merchant and admin buttons/flows traced end to end — no broken handlers found; console clean on the live site.
- Merchant staff accounts: owners create/remove/reset staff from More → Manage Staff; staff use Staff Login (Outlet Code + username + password).
- [x] Add local menu-photo OCR with scanning and editable review; parser and browser checks pass.
- [ ] Verify imported items save/read back as an authenticated merchant — blocked by external unmanaged sign-in access.
- [x] Add admin catalogue management for verified outlets using the existing menu editor, Menu Scan, tables and image storage; propagate changes live to customer and merchant screens.
- [ ] Verify an authenticated admin catalogue edit and Menu Scan save/read-back — blocked by external unmanaged sign-in access.
- [x] Add live product detail views and separate vertical grocery / food section browsing.
- [x] Add catalogue thumbnails and variants to cart, checkout and merchant orders without changing payment or database logic; absent brand, add-on and instruction fields remain unsupported rather than fabricated.
- [x] Verify pickup timing, shopping interactions and mobile layouts with 10 passing tests and simulated browser checks.
- [ ] Verify shopping and merchant order displays with real signed-in accounts and payments — blocked by externally managed sign-in access; simulated UI checks passed.
- [x] Require an outlet photo/logo after approval and before going online; remove stock outlet image fallbacks. Approval starts offline; upload, online toggle and database guard verified with tests and simulated browser flow.
- [x] Simplify merchant pause/resume controls with 30-minute, 1-hour and indefinite pauses; saving, feedback, resume and automatic timed state verified in the preview.

- [x] Add Mart CSV template, editable validation preview, insert-only batches, paginated review and downloadable error/results reports; database regression checks passed.
- [x] Add MIT/Apache-2.0 on-device photo processing, verified AVIF/WebP encoding, Accept/Retry/Use Original and compact animated guidance; keep Backblaze as requested.
- [x] Clarify menu scan instructions before photo selection: each item name and single price on the same line.
- [x] Verify mobile CSV downloads, 25-row batches, interrupted import/upload retries, real local background removal, camera selection, Use Original and Add/Edit image linking; 31 tests passed.
- [ ] Verify real signed-in merchant saves and Backblaze deletion permissions, plus a physical Android device — external user-managed sign-in prevents minting a test session; browser simulation and rollback-only database checks passed.
- [x] Move outlet identity and new-order pause controls into the shared merchant header on every management view.
- [x] Add Active, Scheduled and Past merchant order views with chronological pickup-slot groups while preserving order photos and actions.

- [x] Extend the existing Coins wallet and ledger with outlet-aware earning, redemption, transfers, reversals and grocery funding/settlement.
- [x] Add Merchant Coin Studio and Munchii-only controls for Coin rules, cross-outlet participation and the unset grocery funding split.
- [x] Verify Coin calculations and duplicate-protection paths with 38 tests, mobile merchant/customer checks and deployed server functions.
- [ ] Verify real signed-in Coin redemption, order completion and payment behavior — external user-managed sign-in access is unavailable; simulated checks passed.
- [x] Build per-outlet Coin wallet cards, eligible transfers and multi-source checkout; monthly transfer limit set to 1,000 Coins; 40 tests and simulated mobile browser checks passed.
- [x] Add Google customer authentication on web and native Android, with the shared username gate before the customer dashboard.
- [ ] Verify Google sign-in with the live Supabase provider settings and a signed Android build; web UI and simulated native checks are covered locally.

- [ ] Verify selected security fixes for offline search, reward-tier changes and forward-only order progress; keep intentional staff sign-in exclusions and external leaked-password setting separate.
