# Nexora Point of Sale - handoff notes (last updated 25 Dec 2026)

Read this and README.md before changing anything. The 25 Dec section is the latest; older sections below may be out of date.

## 25 Dec - start here
Branch `Development` (main branch `main`).
- All 25 Dec work (merge tables, split bill, table popup, theme colours, company details and logo) is committed and pushed.
- Restart the backend after pulling, then Ctrl+Shift+R.

**Start here tomorrow (26 Dec)**
1. Stop the backend, `npm run db:setup`, start it again (two new migrations). Not confirmed as done.
2. In the app: save Settings with a logo and details, then Print bill. Check the logo, details and the bold, centred bottom message. Then Remove logo and check again.
3. Fix whatever the test shows. The older POS to-do list is further below.

**Theme colour fix (done 25 Dec, option 3 chosen by the user)**
The first tile on a module screen follows the theme colour, the others stay mixed (`tileColour` in `components/ModuleLanding.jsx`). Button shadows, the Orders tab shadow and the till Home summary box follow the theme too. The logo, the kitchen display New column and chart colours were left alone.
Checked in the app on the green theme (Finance, Masters). Not checked: other themes, dark mode, the login page, the shadows and the Home summary box.

**Company details and Settings (25 Dec)**
- Colour pickers removed from Settings; colours are only in My Profile.
- Settings has logo upload / change / remove, address, phone, VAT registration number and bill message; they print on the bill (empty ones are left out; the bottom message is bold and centred). The logo is shrunk in the browser and stored as text in `Setting.logo`.
- Migrations `20261225000000_company_details` and `20261225010000_shop_logo`: stop the backend, run `npm run db:setup`, start it again. NOT yet run on the PC database; saving and printing not tried in the app.
- Not done: these details are not on the payslip or kitchen ticket; the app sidebar and login page keep the Nexora branding.

**Merge tables** (Tables > busy table > Merge tables, `POST /api/tables/merge`)
- Unpaid orders of both tables at the same stage; nothing on hold; no manager PIN.
- Items become one order on the chosen table (its oldest order number). Emptied orders are Cancelled, "Merged into #N". Paid orders still in the kitchen only change table.
- Same percentage discount stays a percentage; different discounts are kept as a fixed amount (it does not follow an item). The kept table's customer stays.
- Tried in the app: merge, change items, card payment, refusals. All worked.

**Split bill** (order card > Split bill, `POST /api/orders/:id/split`)
- Unpaid sent orders with 2 or more items. Pick quantities for the new numbered bill; same table and stage.
- A percentage discount applies to both. Offers already on the bill are shared by item value. The customer stays on the first bill. Totals can differ by 0.001 from rounding.
- Fixed discount, coupon or points must be removed first. Open point: they can only be removed while New or In preparation, so a Ready / Completed bill with one (also a merged one) cannot be split.
- Seen in the app: #1017 split into #1020 on Table 5, 10% kept on both. Refusals are covered by backend tests only.

**Table orders popup** (Tables > busy table > View orders, `components/TableOrdersDialog.jsx`)
- Only that table's orders, with To pay total, item prices, discount, VAT and the order buttons. Not checked in dark mode or Arabic.

**Small items noticed**
- A cancelled "Merged into" order still shows Print KOT (prints an empty ticket).
- Test orders from 25 Dec (#1010 onwards) are in the local database.

**Done on 23 Dec**
- Notification bell: list, then a centred popup with order details. Kitchen progress bar (Confirmed, Preparing, Ready, Completed) on order cards and the popup.
- My Profile: six ready-made colour themes with a preview; menu and highlight colours under "Customise".
- Product sold out: switch in Home > Product availability (migration `20261223000000_product_sold_out`). The server refuses new orders for a sold-out product.
- Cash counting by OMR notes and coins (open shift, spot check, Close Till). Only the total is saved.
- Kitchen display (KDS / KOT): full screen, New / Preparing / Ready columns, refreshes every 5 s, amber from 10 min, red from 20 min.
- Modifiers work at the till (required and optional groups, extra charges). Set up in Masters > Modifiers.
- "Order again" on cancelled orders only: copies the items into a new order at today's prices.
- Tables: tapping a busy table offers View orders or Move table (free tables only, `POST /api/tables/move`). Picking a busy table for a new order asks "Same guests?".
- The sent-order button is now "Add or change items" (was "Back: change ingredients").
- Old failing shared tests fixed (Settings is Manager / Admin only).

**Check / not verified**
- On the PC: `npm run db:setup` in backend (stop the backend first, or Prisma cannot replace its engine file), restart it, then `npm run build` in frontend if the app is served from `dist`.
- The choice from a modifier has not been checked on the printed ticket, bill or kitchen display.
- Cash counting was not viewed on the Open shift and Close Till windows.
- New Arabic and Hindi text is machine-written; a native speaker should check it.

## What this is
A separate Point of Sale (Nexora Point of Sale) with recipe / ingredient customisation (Foodics-style restaurant and bakery).
Folder: D:\narmatha\Recipe. Local PostgreSQL database `nexora_touch_pos`. Everything is in OMR (3 decimals, 1 OMR = 1000 baisa) with VAT 5%. There is no INR / exchange-rate logic anywhere.
It is NOT the Salesb2b / Kayal app. The old billing screen there was only used as a reference for payment modes.
Stack: Node/Express + Prisma 5.22 (backend, port 4100), React + Vite + MUI (frontend, port 5180),
shared/ holds the price and recipe rules used by both.

## Run it
1. backend:  npm install (first time), copy .env.example to .env (first time), npm run db:setup,
   npm run seed (first time), npm run dev
2. frontend: npm install (first time), npm run dev
3. After the 15 Dec login work, in backend: `npm install` (adds bcryptjs, jsonwebtoken), add `JWT_SECRET` to .env (already added on this PC), `npm run db:setup` (users table), `npm run seed` (creates the admin and cashier logins), then restart the backend.
4. Log in at http://localhost:5180 with admin / Admin@123 or cashier / Cashier@123 (change these).

## Built
- POS screen: categories, product photos, search / barcode, current order panel, discount, notes, KOT, bottom nav
- Ingredient panel: add, reduce or remove ingredients within recipe limits, extra charges, special instructions
- Collapsible sidebar, Recipes screen, Ingredients screen (Available switch = out of stock)
- Dine in / takeaway, tables, customers, hold / resume, kitchen statuses, orders list
- Payments: Cash (with change), Card, Wallet, Credit (needs customer, settle from Orders > Unpaid), bill print, F9
- "Back: change ingredients" on a sent order until billed, only while New or In preparation; reprint ticket = CHANGED ORDER
- Login (15 Dec): full-page login in the same style as the other Nexora POS (menu photos behind, Welcome back card, username + password, show/hide, Remember me, Forgot Password note, server status chip). JWT in the Authorization header, bcrypt passwords, `User` table, roles ADMIN / MANAGER / CASHIER. Cashiers do not see Recipes or Ingredients, and the API refuses their changes (403). Log out is at the bottom of the sidebar. A rejected token sends the user back to the login page. `npm run user:add` creates or resets a login.
- Products, Reports, Settings screens (15 Dec): Products (add / edit / hide, categories), Reports (sales summary by date range), Settings (shop, tables, currency, tax; admin only). Backend: backend/src/admin.js. Products and Reports are for ADMIN / MANAGER, Settings only ADMIN.
- Sidebar (15 Dec) grouped like the Kayal POS: Sales (Home, Orders, Tables - three views of the POS screen, chosen from the sidebar; the old bottom tabs are gone, only '+ New order' remains), Masters (Customers, Products, Ingredients, Recipes, Inventory - not built), Administration (Reports, Users & Roles, Settings, Sync - not built). Collapse arrow beside the logo. Customers and Users & Roles screens added (backend/src/people.js). Colour theme and sidebar colour pickers in Settings (theme.js: ACCENTS and SIDEBARS, per user in localStorage). Sidebar colours are dark, gradient or light (light ones switch the menu text to navy); the sidebar is 248px wide (72px collapsed). Not brought over from Kayal POS (not a fit for recipes yet): price lists, sales returns, expense book, shift management, synchronization.
- Promotions and Loyalty (17 Dec, modelled on the Kayal / Salesb2b POS). Masters > Promotions (ADMIN / MANAGER): 8 offer types - percent off products, flat amount off products, Buy X Get Y free, minimum-bill discount, coupon code, happy hours, weekend / day offer, category discount. Offers apply by themselves at billing, ONLY to the menu price (basePrice) of an item, never to paid extra ingredients, so recipe pricing is unchanged. Per line the biggest product / category offer wins; only the single biggest bill offer applies; every matching Buy X Get Y adds a free line (OrderLine.isFree, price 0, not restored when a held order is reopened - the offer adds it again). Cashier can type a coupon code (Coupon button on the cart). Masters > Loyalty: programs (earn points on the bill amount, as a % of the bill or per visit; spend points as a discount, e.g. 100 points = 1.000 OMR, min points, max discount per bill; welcome points), and a Customer points tab with history and manual adjust (ADMIN). Points are earned when a non-credit payment is saved (credit bills earn when settled), redeemed on the payment dialog (needs a customer), come off before tax. Files: shared/promotions.js, shared/loyalty.js (pure rules + tests), backend/src/offers.js (routes, order quote, payment points), frontend/src/pages/PromotionsPage.jsx and LoyaltyPage.jsx. Orders store promoDiscount, promoDetails, couponCode, pointsRedeemed, pointsDiscount, pointsEarned; order.discount is still only the manual % discount. Migration 20261217020000_promotions_loyalty. Not brought over from Kayal: slab, quantity, combo, mix and match, festival offers, points expiry, membership validity, items / category scoped earning, free-item redemption.
- seed:recipes adds made-up recipes to products with none (not Oat Milk, Almond Milk, Water Bottle)

## WHERE WE STOPPED (19 Dec) - start here

Phases 4, 5, 6 and 8 are built: **Purchase** (5 screens), **Inventory** (7), **Central Kitchen** (7) and **Payroll** (5, built 19 Dec). Next, in this order: **Finance & Accounts** (Phase 7, 11 screens, including POS posting and reading the `PayrollPosting` entries), **Reports & Analytics / MIS** additions (4), then the leftovers below. The user's complaint "nothing opens in the menu" was caused by unbuilt (dimmed, planned) tiles; every module still showing "planned" tiles is work still to do.

**Latest (19-20 Dec, end of day):** built after Payroll, all untested in a real browser/PostgreSQL: (1) Discounts Amount/Percent/Predefined (user confirmed working), (2) POS **Home** button with shifts, drawer, spot check, Close Till, product availability, manager PIN, plus Finance > Cash Register & Cash Closing / End of Day (see the Shifts section), (3) UI polish: smaller outlined orange module banner, darker "Coming soon" tiles with wrapped text, rounded/shadowed POS tiles, tables, orders, cart and action buttons, (4) **POS, Tables and Orders are now direct sidebar icons** (Shell `entries`); other modules keep the tiles page. Menu hover names: the user said the tooltip issue is cleared.
Next session, in order: 1) user runs `npm run db:setup` and clicks through shifts/Home/End of Day and the new look, reports problems; 2) ask whether Cash Register should also be a direct sidebar icon for cashiers; 3) Finance & Accounts (Phase 7); 4) Reports additions; 5) leftovers (manager PIN before a discount, Staff on Duty/Leftovers/Wastage payment types, denomination counting, Devices/Sync/Diagnostics/Support screens). Do not commit `frontend_snapshot.tgz` (scratch file, safe to delete) or `backend/.env`.

Before testing on the PC: in `backend` run `npm run db:setup` (new migrations `20261218200000_inventory`, `20261218300000_purchase`, `20261218400000_central_kitchen`, `20261219000000_payroll`, `20261219010000_shop_name`, `20261219020000_discount_presets`, `20261219030000_cash_shifts`, `20261219040000_grant_new_permissions`), restart the backend, then hard-reload the browser. Prisma was never run by the assistant (engine download blocked): migrations were checked on real PostgreSQL 16 (payroll migration written by hand on 19 Dec and NOT run on PostgreSQL yet) and routes with fake-prisma tests. Report any db:setup error. Payroll screens were checked only by parsing, import checks and the route tests; the Vite build could not run in the assistant's Linux workspace (Windows node_modules), so run `npm run dev` / `npm run build` in `frontend` and click through the five Payroll screens.

Browser note: the user's normal Chrome showed a menu that did not respond, while Edge, Chrome Incognito and the built-in browser worked, so it is a Chrome extension or saved site data on their PC, not the app. They were asked to switch extensions off to find it. Not confirmed yet.

Leftovers: stock is NOT reduced when a sale is made (recipes are not consumed at the POS; CONSUMPTION movements exist only for production batches); no finance posting from GRN/invoices/payments/production; Modifiers are not usable at the POS yet; Orders and Reports are not filtered by outlet; Promotions/Loyalty "Create" buttons issue and four window.confirm popups (see below); translations are machine-written and need a native-speaker review.

## 22 Dec - menu click problem and Open shift window
- **Menu not clickable in Chrome (Edge fine):** recording showed the page frozen for ~7 s (arrow cursor, no hover), then recovering. App render measured under 45 ms per click, so not an app bug. Turning off Chrome **Settings > System > Use graphics acceleration when available** fixed it on the user's PC (Chrome GPU / driver issue, began about 19 Dec). If it returns on a customer PC: that setting first, then Incognito test, then clear site data for localhost, then update the graphics driver. Edge is a good fallback browser.
- Earlier the same day, in `Shell.jsx`, removed fragile bits: full screen is no longer requested from a mouse click (key press only), the 2px hover slide on menu icons, and the redraw on every mouse move over menu icons.
- **Open shift window** (`CashDesk.jsx` OpenShiftDialog, `App.jsx`): added a **Use another menu** button so a cashier who opened POS by mistake can go to another menu without logging out. The window returns when they open POS again or press Collect Payment without an open shift (the server still refuses payment without a shift). Translation row in `rows12.js`. Not yet clicked through on the PC.

## 22 Dec - POS controls (focus: POS polish). Needs `npm run db:setup` + backend restart + `npm run build` in frontend
Built after the Chrome fix, all tested with stand-in database tests only (`npm run test:pos` in backend, plus the shared tests); NOT yet run on real PostgreSQL or clicked through in a browser. Migration `20261222000000_pos_controls` (hand-written ALTER TABLEs on "Order", schema validated with `prisma validate`).
- **Manager approval (PIN)**: a cashier's discount (amount, percent or preset), cancelling a sent order and a refund need a manager's PIN. Anyone with `drawer.payout` (Manager) needs none. Screen asks the PIN (`useApproval` in `components/useDialogs.jsx`), server `POST /api/approvals` returns a 30-minute token (`approvalChecker` in `backend/src/shifts.js`), sent as `approvalToken`. If it runs out the screen asks again (error text "Manager approval needed." must stay in English, `needsApproval` matches it). Held orders are cancelled without a PIN. Managers set their PIN in Home > Set my manager PIN (as before).
- **Void / refund with reason**: cancelling a sent order needs a reason; billed orders are refunded with `POST /api/orders/:id/refund` (Orders > Refund button; reason + PIN). A refund cancels the bill, a cash refund is recorded as a Pay Out in the refunder's open shift, the sale stays in the shift where it was taken (shift summary counts refunded bills), loyalty points are reversed. Reports and dashboards exclude refunded bills (status CANCELLED). Columns: cancelReason, cancelledByName, cancelApprovedByName, refundedAt, refundReason, refundedByName, refundAmount.
- **Split payment**: new "Split" tile in the payment dialog (2 to 5 parts of cash / card / wallet, change comes out of cash). Rule in `shared/pricing.js` `checkSplit` (tested). Saved as `paymentMethod = 'split'` with `Order.paymentSplits` (amounts net of change). `shared/cash.js` totals expand the parts, so drawer cash and shift totals are right. Reports > by payment and the Dashboard payment chart count each part under its own method (`paymentParts` in backend/src/admin.js).
- **Stock on sale**: when a bill is first paid (or put on credit) the ingredients of its lines leave stock as CONSUMPTION movements (reason SALE, refType ORDER) in the order's outlet (`backend/src/stockSale.js`), using changed quantities (extra / less / none). Stock can go negative; no auto sold-out switch yet; a refund does NOT put stock back (food was made).
- **Who handled it**: orders store createdBy (cashier who took it), paidBy, discount approver; shown on Orders cards and the receipt (cashier line).
- **Popups**: the browser `confirm` boxes in Promotions, Loyalty, Recipes and held-order cancel are now proper dialogs (`useAsk`). Still window.confirm: kitchen batches/requirements, stock count, modifiers, purchase orders.
- **Loading screen**: `components/SplashScreen.jsx` (NEXORA wordmark where the O is an orange ring with a gap that spins like a loading symbol, "POINT OF SALE" under it; a plain letter O would look still when turned). Shown while signing in (covers the login page), while permissions load (Shell) and while the POS menu loads (App). It fades in after 250 ms so a quick load never flashes it, and stops spinning for people who set reduced motion.
- **Hover hints** on the POS action row now sit on a wrapper (a disabled MUI button gets no mouse events, so the hint never showed).
- Role permissions: roles are tabs on top, main menus start folded (click to expand, Expand all / Collapse all, count of allowed per menu), Full screen button (Esc exits), Comfortable/Compact row size remembered in localStorage `touchpos.permDense`.
- **Role permissions screen** (Users & Roles > Role permissions) is now one table: a row per page, columns Open page / Create / Edit / Delete / Approve or Pay / Other, a band per module with Allow all / none, sticky header and a Find a page box (`RolePermissions` in `frontend/src/pages/UsersPage.jsx`, column rule `permColumn`). Same save rules as before. Only `admin` and `cashier` users exist: create a Manager user to hold a manager PIN.
- **Polish**: "Use another menu" button on Open shift (earlier today); dead "Tags" button removed from the POS action row (6 buttons now); Notes needs an item in the cart.
- Tests: new `backend/test/pos-controls-flow.mjs`; discounts and permissions flow tests now send an approval token for cashier discounts. **3 shared tests fail and did before these changes** (`shared/permissions.test.js` x2, a navigation test): stale expectations, not looked at yet.
- Run mode on the PC: the app is served by `vite preview` (built `frontend/dist`), so after any frontend change run `npm run build` in frontend and Ctrl+Shift+R.
- Chrome menu freeze (22 Dec): turn off Chrome Settings > System > "Use graphics acceleration when available"; see the 22 Dec section below.
- Still to do on the POS list (updated 23 Dec): quick PIN login, favourites / combos, table merge / split bill, Staff on Duty / Leftovers / Wastage payment types, offline message, customer display, outlet filter on Orders and Reports, printer settings, translation review.

## Shifts, drawer and End of Day (19 Dec) - POS Home button
Modelled on the Foodics sample POS. The "More" button on the POS action row is now **Home**.
- **Open shift is mandatory** (opening cash, 0 allowed). A cashier (anyone with `shift.operate`) cannot take payment without an open shift: the server says "Open your shift first" and the POS shows an Open Shift dialog. Every paid order is stamped with `Order.shiftId`.
- **Home menu** (`frontend/src/components/CashDesk.jsx`): shift summary, Close Till (one counted total; a note is needed if short/over), Cash Spot Check, Drawer Operations (Pay In / Pay Out with a reason), House Account Payment (jumps to Orders > Unpaid, where the existing "Settle credit" works), Product availability (ingredient sold-out switches, same flag as Masters > Ingredients), Refresh menu, Set my manager PIN.
- **Pay Out** needs permission `drawer.payout` (Manager) or a **manager PIN**: a manager sets a 4-6 digit PIN once (Home > Set my manager PIN, asks for their password; only a bcrypt hash is stored in `User.pinHash`); the cashier types it to approve. 5 wrong PINs lock for 60 seconds. Cannot pay out more than the drawer holds.
- Expected cash = opening + cash sales + pay ins - pay outs (`shared/cash.js`, tested). Card and credit sales are not drawer cash.
- **Finance > Cash Register & Cash Closing** (`pages/CashRegisterPage.jsx`): shifts per day with differences and movements; managers (`day.close`) see all cashiers plus the day summary and **End of Day** (blocked while any shift is open; one close per day, snapshot saved in `DayClose`). Cashiers see their own shifts only.
- Business day uses env `SHOP_TIMEZONE` (default Asia/Muscat). Set it on Azure if the shop is elsewhere.
- Backend: `backend/src/shifts.js`, test `backend/test/shifts-flow.mjs` (`npm run test:shifts`). Other flow tests got a one-line `shift` stand-in because payments now need a shift. Translations `rows12.js`.
- If a role's permissions were saved in Users & Roles, new defaults are NOT added automatically; migration `20261219040000_grant_new_permissions` adds the till/cash/discount keys to saved Cashier and Manager lists. For any future permission, tick it in Users & Roles or add a similar migration.
- NOT done: Devices, Sync/Diagnostics/Support screens, denomination counting, shift reports under Reports (the Cash Register page covers it), Pay Out cash refunds, product-level sold-out (only ingredient-based). Not yet clicked through in a browser on the PC.

## Discounts: Amount / Percent / Predefined (19 Dec)
The POS Discount button now has three choices, like the Foodics sample video: **Amount** (fixed money off), **Percent** (typed %), **Predefined** (Marketing > Discount Presets, e.g. Staff Discount 30%, Cafe Samples 100%; five seeded by the migration).
- A preset only sets the percent and a reason label; the server reads the percent from the preset, so the screen cannot fake it. The reason prints on the receipt. Switched-off presets are hidden from cashiers.
- Amount is saved on `Order.discountAmount`; it comes off after offers and before VAT, never below zero. If a percent is also sent, the percent wins.
- Same permission as before (`orders.discount`); managing presets needs `discounts.edit` (Manager). Pricing rule is in `shared/pricing.js` (`extra.amount`).
- Files: `backend/src/discounts.js`, `frontend/src/pages/DiscountsPage.jsx`, `backend/test/discounts-flow.mjs` (`npm run test:discounts`), translations `rows11.js`.
- NOT done: manager PIN pad before a discount, Staff on Duty / Leftovers / Wastage payment types, coupon-style codes for discounts. Not yet clicked through on the PC.

## Payroll (19 Dec)

- Code: rules in `shared/payroll.js` (pure, tested in `shared/payroll.test.js`), routes in `backend/src/payroll.js`, screens in `frontend/src/pages/payroll/` (Employees, Attendance, Salary, Payslips, PayrollPosting) with `components/payrollKit.jsx`, translations `rows10.js`, test `backend/test/payroll-flow.mjs` (`npm run test:payroll`). Migration `20261219000000_payroll`: tables Employee, AttendanceRecord, SalaryRun, Payslip, PayrollPosting.
- Pay rules (change them in `shared/payroll.js` only): a month is always 30 pay days, so one day = fixed pay (basic + housing + transport + other) / 30. Absent, unpaid leave and half days (0.5) are deducted; days before the joining date or after the leaving date are unpaid too; paid leave, weekly off, holidays and days nobody marked are paid. Overtime = hours x basic / 30 / 8 x 1.25. Social security = employee percent x (basic + housing). Net below zero blocks approval. Late minutes are recorded but not deducted.
- Flow: Employee Master -> Attendance (daily marking, monthly summary) -> Salary run (DRAFT: recalculate from attendance, adjust bonus / advance recovery / other deduction per payslip) -> APPROVED (attendance for that month is locked) -> PAID (bank or cash, date) -> Payslips (approved or paid runs only; print) -> Payroll Posting. One run per month (cancel a draft or approved run to start again; a run already sent to Finance cannot be cancelled).
- Payroll Posting writes balanced entries into `PayrollPosting` (ACCRUAL when approved: Dr Salaries & Wages Expense, Cr Salaries Payable / Social Security Payable / Employee Advances / Other Payroll Deductions Payable; PAYMENT when paid: Dr Salaries Payable, Cr Bank or Cash). Nothing reads them yet: the Finance module must pick up rows with status POSTED.
- Permissions added: employees.edit, attendance.mark, salary.process (create / adjust / cancel runs), salary.approve (Manager only), salary.pay, payroll_posting.post. Pay figures are shown only to people with employees.view or salary.view. Roles with a customised list need the new keys ticked on Users & Roles.
- Not done: leave balances and leave requests (leave is just a mark per day), late-minute deduction, employer social security cost, end-of-service benefit, payroll by outlet (runs cover everyone; the employee has an outlet for filtering later), bank file export, linking an Employee to a User login, payslip email.
- Also fixed: `frontend/test/nav-icons.test.mjs` still listed the old `home` key for the POS screen; it now lists `pos`.

## Central Kitchen (18 Dec)

- Code: `backend/src/kitchen.js`; screens in `frontend/src/pages/kitchen/`, shared `components/BatchBoard.jsx` (used by Production and Sub Kitchen) and `components/kitchenKit.jsx`. Translations `rows9.js`. Test `backend/test/kitchen-flow.mjs`.
- Flow: Outlet requirement (OPEN, PARTIAL, FULFILLED, CANCELLED) -> production plan (required minus kitchen finished stock minus planned batches) -> Batch PLANNED -> COMPLETED (raw materials leave stock at average cost as CONSUMPTION; materials = recipe x produced qty with yield, or typed in via API `materials`) -> quality check (passed + rejected = produced; rejects need a reason; only passed goes to finished stock) -> Distribution (DISPATCHED takes finished goods out of the kitchen, outlet confirms RECEIVED to add them) -> requirement auto-closes.
- Finished goods have their own ledger `FinishedMovement` (per outlet and product), separate from raw-material stock. Batch cost per unit = material cost / passed qty.
- Sub Kitchen = batches with kind LOCAL inside any outlet: materials from that outlet's stock, result stays in that outlet, no quality check.
- The central kitchen is the MAIN outlet. Batches cannot be started for a product without a recipe.
- Not done: batch labour/overhead cost, selling finished goods at the POS from finished stock (POS does not read it), expiry on finished goods.

## Inventory and Purchase (18 Dec)

- Stock is a ledger: `StockMovement` (signed qty in the ingredient unit, per outlet). On hand = sum. Types: OPENING, PURCHASE, PURCHASE_RETURN, ADJUSTMENT, WASTAGE, TRANSFER_IN/OUT, COUNT, CONSUMPTION and PRODUCTION (last two are not written yet).
- Code: `backend/src/inventory.js`, `backend/src/purchase.js`; screens in `frontend/src/pages/inventory/` and `pages/purchase/`; shared UI in `components/stockKit.jsx` and `purchaseKit.jsx`. Translations `rows7.js` (inventory) and `rows8.js` (purchase).
- Purchase flow: Request (PENDING, APPROVED, REJECTED, ORDERED) -> Order (DRAFT, APPROVED, PARTIAL, RECEIVED, CANCELLED) -> GRN (adds stock, weighted-average cost on `Ingredient.costPerUnit`, batch and expiry) -> Supplier invoice (due date = invoice date + supplier terms; payments) -> Return (reduces stock; credit at the GRN price).
- Buying uses purchase units (kg, litre); stock and API use the ingredient unit. The UI converts with `Ingredient.factor`.
- Not done yet: stock is NOT reduced when a sale is made (recipes are not consumed at POS), no finance posting from GRN/invoices/payments, FIFO batch consumption, Orders and Reports are not filtered by outlet.
- Tests: `npm test` in backend (inventory-flow, purchase-flow added). `shared/navigation.test.js` line 21 uses a still-planned page (now `finance/general_ledger`); change it whenever that page gets built.

## Phase 1 of the Bakery & Cafe plan (18 Dec) - sidebar, navigation, permissions
Full request is the 7-phase "Nexora Bakery & Cafe POS" brief; only Phase 1 is done. Phases 2-7 are NOT started.
- Menu (redesigned 18 Dec, UI only): shared/navigation.js is the single list of groups and pages (description, status ready/planned, phase, default roles) plus the address helpers (resolveRoute, routePath). frontend/src/Shell.jsx draws a compact sidebar of the 7 modules; components/ModuleLanding.jsx draws a module's tiles; components/Breadcrumb.jsx the breadcrumb. The URL hash (#/<module>/<page>) is the only navigation state, so back / forward work. A wrong, unbuilt or not allowed address opens the module's tiles or the person's start page. frontend/src/navIcons.jsx holds the icons. Adding a built page = set status 'ready' in navigation.js and add one allowedPage('key') line in Shell.jsx.
- Roles: ADMIN, MANAGER, CASHIER, KITCHEN_STAFF, INVENTORY_MANAGER, ACCOUNTANT (User.role is a plain string, so no data change). shared/permissions.js holds every permission key ("<page>.view" and action keys such as orders.pay), the standard permissions per role, and the rules (an action brings the page it needs; ADMIN is never restricted).
- Saved changes: table RolePermission (one row per changed role; no row = standard permissions). Table AuditLog records role changes and user create / role change (viewer page is still to do: Administration > Audit Logs). Migration 20261218000000_roles_permissions only adds these two tables.
- Server: backend/src/permissions.js (needs / needsAny / writesNeed / audit / roleRoutes). Every request loads the person's permissions, so a change applies on the next click. /api/auth/me and login return `permissions`. Routes now check permissions instead of fixed role names (orders.create / pay / discount / void / status, customers, products, ingredients, recipes, promotions, loyalty, reports, settings, users, roles). The standard permissions reproduce what Admin, Manager and Cashier could already do.
- Screens: Users & Roles has a "Role permissions" tab. Create / edit / delete buttons are hidden when the permission is missing; POS buttons (Kitchen, Void, Discount, Collect Payment, Pay, status) follow orders.* permissions.
- Tests: `npm test` in backend (shared rules + offers flow + permissions flow) and in frontend (shared rules + menu icon / page checks). Not run against the real PostgreSQL: run `npm run db:setup` once, restart the backend, then log in again (or refresh) so the browser receives `permissions`.
- Left for later: reading master lists (GET /api/products, /api/ingredients, /api/recipes, /api/categories) is still open to every logged-in user; four window.confirm dialogs remain (Promotions, Loyalty, Recipes, Orders held-cancel) to be replaced by MUI dialogs; kitchen staff still see the POS cart panel on Orders (a kitchen display is a later item); pages not in the 7 phases yet: Reservations, Delivery Orders, Sales History, Employees, Campaigns, Outlet Management, Printer & Receipt, Audit Logs viewer, Sync & Backup.

## OPEN ISSUE (17 Dec evening) - Promotions / Loyalty buttons not working: continue here first
Symptom (user): the Promotions and Loyalty screens open, but "Create offer" and "Create program" do not work when clicked. The exact on-screen or console error was NOT captured yet.
Already checked:
- `npm run db:setup` on the user's PC says "No pending migrations" and generates the Prisma client without errors, so migration 20261217020000_promotions_loyalty is applied and the schema is valid.
- In a simulated browser (jsdom, mocked API) both dialogs open with no console errors, and `npm run test:offers` (backend, stand-in database) creates an offer and a program through the real routes. So the problem is most likely in the user's running setup or the real database, not the basic code path.
Not yet confirmed (do these first, tomorrow):
1. Was the backend restarted (Ctrl+C, `npm run dev`) after `db:setup`, and the browser hard-refreshed (Ctrl+F5)? An old backend has no /api/promotions or /api/loyalty routes.
2. Ask the user exactly what happens: nothing opens, or the dialog opens and saving fails. Get the browser console error (F12), the Network tab response of POST /api/promotions and POST /api/loyalty/programs, and any red lines in the backend window.
3. Try the API directly with the real database to see the real error (login first, then POST /api/promotions with title, type PERCENT_DISCOUNT, products [{productId, discountPercent}], startDate and endDate as YYYY-MM-DD). Possible causes not testable here: a Prisma error on the real PostgreSQL (for example the Json columns or the default value on the unused columns), or the user's MUI version differing from the one used in the test.
4. The Prisma schema could not be checked by the assistant (engine download blocked); `db:setup` succeeding on the user's PC now shows it is valid.
Do not change recipe pricing code (shared/pricing.js customize) while fixing this.

## Decisions
- OMR only (17 Dec): product prices, ingredient costs and extra-ingredient prices (RecipeItem.stepPrice, 'Extra price' on Recipes) are all OMR. Migration 20261217010000_omr_extras converts old extra prices (>= 5, entered in the old currency) by dividing by 100. Seed files hold OMR values.
- Changing an order that is Ready or Completed is deliberately NOT allowed (user said no on 14 Dec).
- Prices are always recalculated on the server. Billed orders cannot be changed or cancelled.
- Card / Wallet only record an optional reference; no payment gateway.

## Still to do (older list)
1. Ingredient stock quantity: deduct on sale and auto-disable when not enough (today it is a manual switch)
2. Saved favourites / predefined combinations
3. Customer display or QR ordering
4. User management screen (today logins are added with `npm run user:add`), Quick PIN login for counters, and showing who took each order / payment (orders do not store the user yet)
5. Customers screen, sync, more reports (stock, ingredient usage, cashier-wise), product photo upload
Not done from the old billing: split payment, separate card detail fields, store credit, gift card, cheque, bank transfer.

## Testing status
Shared rule tests (node --test shared/*.test.js, 19 tests incl. offers and points) pass. `npm run test:offers` in backend runs the promotions + loyalty flow (create offer, preview, order with free item, pay with points, earn, welcome points, credit) against a stand-in database: passes. The new migration and the Promotions / Loyalty screens are NOT yet run on the real PostgreSQL or clicked through in a browser (the frontend does build). Login routes were tested with a stand-in database (15 checks: wrong password, disabled user, role 403, lockout, 30-day token) and the login page was checked in a browser at desktop and phone width; NOT yet run against the real PostgreSQL. Server routes were checked with a stand-in database and
screens with a mock API. NOT verified by the assistant on the real PostgreSQL, printer or barcode scanner.
seed:recipes has not been run against a real database.
Orders completed before payments existed show under Unpaid.

## Working notes for an assistant
- Do not redesign; keep the layout. Theme is the Kayal / Nexora POS look (orange #F26B21, navy sidebar #1F2A3C, grey page, Inter font), changed on 15 Dec at the user's request. Improve in small steps and keep what works.
- Never commit or share backend/.env. The folder is a git repository; commit and push only when the user asks.
- Database changes: add a new hand-written SQL migration under backend/prisma/migrations, then `npm run db:setup`.

## Home page and POS rename (18 Dec)
- The billing screen (formerly "Home / Dashboard" under Sales) is now **POS** (`pos`, `#/sales/pos`). Its permission `home.view` became `pos.view`; role lists saved earlier still work (mapped in `shared/permissions.js`, `LEGACY`).
- New top-level **Home** menu item (`dashboard`, `#/home/dashboard`) with today's numbers, live shop status, and charts (sales trend, payment methods, sales by category, top products). Data: `GET /api/dashboard?days=7|30&tz=` in `backend/src/admin.js`, protected by `dashboard.view`.
- `dashboard.view` defaults to Manager and Accountant (Admin always). Roles with an admin-customised list need it ticked on Users & Roles.
- Cashiers have no Home access, so they land directly on the POS after login. Groups with `direct: true` open their single page without a tiles screen.

## Language and dark mode (18 Dec)
- Languages: English, Arabic (right-to-left) and Hindi, chosen in the top bar (also on the login page); stored in `localStorage` key `touchpos.lang`. Dark / light toggle is a pill switch in the top bar (`touchpos.mode`: light | dark | system).
- Code: `frontend/src/i18n.js` (`t("English text", [values])`, the English text is the key; `{0}` placeholders), `translations/rows1-6.js` (each row `[English, Arabic, Hindi]`) merged in `translations/index.js`, `components/Preferences.jsx` (toggle + language menu), `theme.js` (`buildTheme(accent, sidebar, mode, direction)`, colour variables `--line`, `--track`, `--topbar`, `--soft-bg`), `main.jsx` (right-to-left emotion cache, language and mode state).
- **Every new screen text must go through `t()` and get a row in a translations file**, otherwise it shows in English. A missing translation never breaks anything.
- Translations are machine-written: have a native speaker check them (receipts, payment wording first). Only singular / plural, no Arabic dual forms. Server error messages translate only when the text matches a row exactly. Dark mode was swept for hard-coded light colours but check each screen.
- Not seen on a real device by the assistant: Arabic layout of the receipt and POS screen.

## Menu follows the architecture document (18 Dec)
- `shared/navigation.js` now has 11 groups: Home, Sales, Masters, Marketing, Purchase, Inventory, Central Kitchen, Finance & Accounts, Payroll, Reports & Analytics, Administration. Items not built are dimmed `planned` tiles with their phase. Phases: 2 Masters + Outlets, 3 Marketing, 4 Purchase, 5 Inventory + KDS, 6 Central Kitchen, 7 Finance, 8 Payroll, 9 Reports / MIS, 10 Currency & Localization.
- Employees moved from Masters to Payroll (Employee Master); same permission key `employees`.
- Not built at all yet: purchase, stock, central kitchen, finance, payroll, multi-outlet stock, automatic stock consumption and finance posting from sales.

## Phase 2 masters (18 Dec)
- Outlets: table `Outlet` (exactly one `isMain`); `Order.outletId` and `User.outletId`. A new order gets the cashier's own outlet, else the main outlet. Old orders and users were set to the main outlet by the migration. Admin only by default (`outlets.edit`). No outlet filtering of reports / orders yet.
- Categories: `Category.parentId` (two levels only). `GET /api/menu` lists main categories only, with the products of their subcategories. Products page shows `Bakery > Cakes` paths; filtering by a main category includes its subcategories. The old Categories window in Products still works (it sends no parentId, which leaves the position unchanged). Editing categories needs `categories.edit` or `products.edit`.
- Units: table `Unit` (kind WEIGHT / VOLUME / COUNT / OTHER, factor to the kind's base unit, one base per kind). Making another unit the base rescales the rest. The migration added a unit for every unit text already on ingredients. Ingredient forms suggest units and suppliers (free text still allowed; ingredient unit and supplier are still plain text, not links).
- Suppliers: table `Supplier`; the migration created one from every distinct supplier name on ingredients.
- Modifiers: tables `ModifierGroup`, `ModifierOption`, `ProductModifierGroup`. Setup screen only: choosing extras at the POS and charging for them is NOT built yet.
- Code: `backend/src/phase2.js` (routes and checks), `frontend/src/components/MasterPage.jsx` (generic list + form used by Outlets, Units, Suppliers, Categories), `pages/ModifiersPage.jsx`.
- Tests: `backend/test/phase2-rules.mjs`, `backend/test/phase2-flow.mjs` (stand-in database), plus the updated permissions / offers flows; run `npm test` in backend.
- Permissions added: categories.edit, uom.edit, modifiers.edit, suppliers.edit, outlets.edit. Roles with a customised list need them ticked on Users & Roles.
