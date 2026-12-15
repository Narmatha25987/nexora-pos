# Nexora Touch POS (separate app, local database)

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
Roles: ADMIN and MANAGER can edit Recipes and Ingredients; CASHIER can only sell.
Add or reset a login (in `backend`): `npm run user:add -- <username> "<Full name>" <ADMIN|MANAGER|CASHIER> <password>`.
`JWT_SECRET` in `backend/.env` signs the login tokens (copy it from `.env.example` and use your own long random text).
"Remember me" keeps the login for 30 days, otherwise 12 hours. Five wrong passwords lock that username for one minute.

## Products, Reports, Settings
- Products (admin, manager): add or edit products, prices, barcodes, categories, hide a product. Ingredients are set in Recipes.
- Reports (admin, manager): sales by day, payment mode, dine in / takeaway and top products. A bill counts on the day it was paid.
- Customers (admin, manager): list with bills, total spent, credit owing and last visit; edit name or mobile.
- Users & Roles (admin only): add users, change role, reset password, switch a login off. You cannot remove your own admin access, and one active admin must always remain.
- Settings: everyone can pick a colour theme (saved per user on that computer). Admin also sets shop name, tables, currency, decimals, tax. Changing currency does not convert prices.
- Sidebar groups: Sales (Home, Orders, Tables), Masters (Customers, Products, Ingredients, Recipes, Inventory), Administration (Reports, Users & Roles, Settings, Sync). Inventory and Sync are greyed out until they are built. The arrow beside the logo collapses the menu.

## Photos
`frontend/public/product-images/<product-name>.jpg`, e.g. `cheese-croissant.jpg`.

## Currency
The `Setting` table holds currencyCode, decimals, taxName and taxPercent.
For Oman later: OMR, 3, VAT, 5. Product prices are not converted automatically: enter the OMR prices.
The sample prices are placeholders.

## Still to build
Payment, stock deduction, ingredient availability,
saved favourites, product master screen, customer QR ordering, customer reports, reports, sync.

## Payments
Collect Payment offers Cash, UPI, Card, Wallet and Credit. Cash shows the change to return. UPI, Card and Wallet
record an optional reference; take the money on your own app or card machine first. Credit needs a customer and is
settled later from Orders > Unpaid. F9 = Pay & Print.

## Sample recipes
`npm run seed:recipes` (in backend) adds made-up recipes to products that have none. Existing recipes are not changed.
