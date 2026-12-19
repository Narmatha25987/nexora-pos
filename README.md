# Nexora Point of Sale (separate app, local database)

Menu, ingredient customization, kitchen orders (KOT) and order status. Payment is not built yet.

## Needs (on this computer)
Node.js 20 or newer, and PostgreSQL running on localhost.

## First run
1. Create an empty database called `nexora_touch_pos` (pgAdmin, or `createdb -U postgres nexora_touch_pos`).
2. In `backend`: copy `.env.example` to `.env` and put your PostgreSQL password in it.
3. In `backend`:
       npm install
       npm run db:setup
       npm run seed
       npm run dev
4. In a second window, in `frontend`:
       npm install
       npm run dev
5. Open http://localhost:5180

## Updating after new code
Stop the backend first, then in `backend`: `npm run db:setup`, `npm run seed`, `npm run dev`.

## Masters
Open the left sidebar: Ingredients and Recipes. Only ADMIN and MANAGER logins can see and change them.

## Login
Everyone must log in. `npm run seed` creates two first logins when there are no users yet:
`admin` / `Admin@123` (ADMIN) and `cashier` / `Cashier@123` (CASHIER). Change them before real use.
Roles: ADMIN, MANAGER, CASHIER, KITCHEN_STAFF, INVENTORY_MANAGER and ACCOUNTANT. What each role may open and do is set on Users & Roles > Role permissions (page level and action level). Until an admin changes a role it uses the standard permissions in `shared/permissions.js`. ADMIN always has everything.
Add or reset a login (in `backend`): `npm run user:add -- <username> "<Full name>" <ROLE> <password>` (ROLE is any of the six roles above).
`JWT_SECRET` in `backend/.env` signs the login tokens (copy it from `.env.example` and use your own long random text).
"Remember me" keeps the login for 30 days, otherwise 12 hours. Five wrong passwords lock that username for one minute.

## Products, Reports, Settings
- Products (admin, manager): add or edit products, prices, barcodes, categories, hide a product. Ingredients are set in Recipes.
- Reports (admin, manager): sales by day, payment mode, dine in / takeaway and top products. A bill counts on the day it was paid.
- Customers (admin, manager): list with bills, total spent, credit owing and last visit; edit name or mobile.
- Users & Roles (admin only by default): add users, change role, reset password, switch a login off, and edit each role's permissions (Role permissions tab; every change is saved in the audit log). You cannot remove your own admin access, and one active admin must always remain.
- Settings: everyone can pick a colour theme (saved per user on that computer). Admin also sets shop name, tables, tax. Currency is fixed to OMR.
- Navigation: the sidebar holds only the seven main modules (Sales, Masters, Marketing, Inventory & Purchase, Finance & Accounts, Reports & Analytics, Administration). A module opens a landing page of tiles (name, short description); a tile opens the page. Pages not built yet are dimmed tiles with the phase that builds them. A person only sees modules and tiles their role may open. Addresses look like `#/masters` and `#/masters/customers`, so browser back / forward and bookmarks work. The POS screens keep their own layout with only a slim breadcrumb bar above them.

## Promotions and Loyalty (Masters)
- Promotions (admin, manager): offers that apply by themselves at billing. Types: percent off products, flat amount off products, Buy X Get Y free, minimum-bill discount, coupon code, happy hours, weekend / day offer, category discount. An offer only discounts the menu price, never paid extra ingredients. The cashier types a coupon code with the Coupon button on the order. The offers and any free items show on the order and the bill.
- Loyalty (admin, manager): programs say how points are earned (on the bill amount, % of the bill, or per visit), what points are worth when spent (for example 100 points = 1.000 OMR, with an optional minimum and a maximum discount per bill) and optional welcome points. The Customer points tab shows balances and history; an admin can adjust a balance with a reason.
- At billing: pick a customer, then in Collect Payment type the points to use (or "Use all"). Points come off before tax. Points are earned when the bill is paid (credit bills earn when they are settled). Run `npm run db:setup` once to add the new tables.

## Photos
`frontend/public/product-images/<product-name>.jpg`, e.g. `cheese-croissant.jpg`.

## Currency
The `Setting` table holds currencyCode, decimals, taxName and taxPercent.
The shop bills only in OMR (3 decimals) with VAT 5%. Enter product prices in OMR.
Extra-ingredient prices ("Extra price" on the Recipes screen) are also in OMR, e.g. 0.300 for extra cheese.
The sample prices are placeholders.

## Still to build
Payment, stock deduction, ingredient availability,
saved favourites, product master screen, customer QR ordering, customer reports, reports, sync.

## Payments
Collect Payment offers Cash, Card, Wallet and Credit. Cash shows the change to return. Card and Wallet
record an optional reference; take the money on your own app or card machine first. Credit needs a customer and is
settled later from Orders > Unpaid. F9 = Pay & Print.

## Sample recipes
`npm run seed:recipes` (in backend) adds made-up recipes to products that have none. Existing recipes are not changed.
