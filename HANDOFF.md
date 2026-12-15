# Nexora Touch POS - handoff notes (last updated 15 Dec 2026)

Read this and README.md before changing anything.

## What this is
A separate Touch POS with recipe / ingredient customisation (Foodics-style restaurant and bakery).
Folder: D:\narmatha\Recipe. Local PostgreSQL database `nexora_touch_pos`. INR now, OMR (3 decimals) later.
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
- Payments: Cash (with change), UPI, Card, Wallet, Credit (needs customer, settle from Orders > Unpaid), bill print, F9
- "Back: change ingredients" on a sent order until billed, only while New or In preparation; reprint ticket = CHANGED ORDER
- Login (15 Dec): full-page login in the same style as the other Nexora POS (menu photos behind, Welcome back card, username + password, show/hide, Remember me, Forgot Password note, server status chip). JWT in the Authorization header, bcrypt passwords, `User` table, roles ADMIN / MANAGER / CASHIER. Cashiers do not see Recipes or Ingredients, and the API refuses their changes (403). Log out is at the bottom of the sidebar. A rejected token sends the user back to the login page. `npm run user:add` creates or resets a login.
- Products, Reports, Settings screens (15 Dec): Products (add / edit / hide, categories), Reports (sales summary by date range), Settings (shop, tables, currency, tax; admin only). Backend: backend/src/admin.js. Products and Reports are for ADMIN / MANAGER, Settings only ADMIN.
- Sidebar (15 Dec) grouped like the Kayal POS: Sales (Home, Orders, Tables - three views of the POS screen, chosen from the sidebar; the old bottom tabs are gone, only '+ New order' remains), Masters (Customers, Products, Ingredients, Recipes, Inventory - not built), Administration (Reports, Users & Roles, Settings, Sync - not built). Collapse arrow beside the logo. Customers and Users & Roles screens added (backend/src/people.js). Colour theme and sidebar colour pickers in Settings (theme.js: ACCENTS and SIDEBARS, per user in localStorage). Sidebar colours are dark, gradient or light (light ones switch the menu text to navy); the sidebar is 248px wide (72px collapsed). Not brought over from Kayal POS (not a fit for recipes yet): price lists, promotions, sales returns, expense book, shift management, synchronization.
- seed:recipes adds made-up recipes to products with none (not Oat Milk, Almond Milk, Water Bottle)

## Decisions
- Changing an order that is Ready or Completed is deliberately NOT allowed (user said no on 14 Dec).
- Prices are always recalculated on the server. Billed orders cannot be changed or cancelled.
- UPI / Card / Wallet only record an optional reference; no payment gateway.

## Still to do (suggested order)
1. Ingredient stock quantity: deduct on sale and auto-disable when not enough (today it is a manual switch)
2. Saved favourites / predefined combinations
3. Customer display or QR ordering
4. User management screen (today logins are added with `npm run user:add`), Quick PIN login for counters, and showing who took each order / payment (orders do not store the user yet)
5. Customers screen, sync, more reports (stock, ingredient usage, cashier-wise), product photo upload
Not done from the old billing: split payment, separate card / UPI detail fields, store credit, gift card, cheque, bank transfer.

## Testing status
Shared rule tests (node --test shared/*.test.js) pass. Login routes were tested with a stand-in database (15 checks: wrong password, disabled user, role 403, lockout, 30-day token) and the login page was checked in a browser at desktop and phone width; NOT yet run against the real PostgreSQL. Server routes were checked with a stand-in database and
screens with a mock API. NOT verified by the assistant on the real PostgreSQL, printer or barcode scanner.
seed:recipes has not been run against a real database.
Orders completed before payments existed show under Unpaid.

## Working notes for an assistant
- Do not redesign; keep the layout. Theme is the Kayal / Nexora POS look (orange #F26B21, navy sidebar #1F2A3C, grey page, Inter font), changed on 15 Dec at the user's request. Improve in small steps and keep what works.
- Never commit or share backend/.env. The folder is not a git repository, so take a copy before big changes.
- Database changes: add a new hand-written SQL migration under backend/prisma/migrations, then `npm run db:setup`.
