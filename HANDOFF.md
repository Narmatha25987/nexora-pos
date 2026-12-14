# Nexora Touch POS - handoff notes (last updated 14 Dec 2026)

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
3. To run once after today's work: `npm run db:setup` (payment columns) and `npm run seed:recipes` (sample recipes).

## Built
- POS screen: categories, product photos, search / barcode, current order panel, discount, notes, KOT, bottom nav
- Ingredient panel: add, reduce or remove ingredients within recipe limits, extra charges, special instructions
- Collapsible sidebar, Recipes screen, Ingredients screen (Available switch = out of stock)
- Dine in / takeaway, tables, customers, hold / resume, kitchen statuses, orders list
- Payments: Cash (with change), UPI, Card, Wallet, Credit (needs customer, settle from Orders > Unpaid), bill print, F9
- "Back: change ingredients" on a sent order until billed, only while New or In preparation; reprint ticket = CHANGED ORDER
- seed:recipes adds made-up recipes to products with none (not Oat Milk, Almond Milk, Water Bottle)

## Decisions
- Changing an order that is Ready or Completed is deliberately NOT allowed (user said no on 14 Dec).
- Prices are always recalculated on the server. Billed orders cannot be changed or cancelled.
- UPI / Card / Wallet only record an optional reference; no payment gateway.

## Still to do (suggested order)
1. Ingredient stock quantity: deduct on sale and auto-disable when not enough (today it is a manual switch)
2. Saved favourites / predefined combinations
3. Customer display or QR ordering
4. Login / user roles (there is none at all - needed before real use)
5. Product master screen, reports, settings, customers screen, sync
Not done from the old billing: split payment, separate card / UPI detail fields, store credit, gift card, cheque, bank transfer.

## Testing status
Shared rule tests (node --test shared/*.test.js) pass. Server routes were checked with a stand-in database and
screens with a mock API. NOT verified by the assistant on the real PostgreSQL, printer or barcode scanner.
seed:recipes has not been run against a real database.
Orders completed before payments existed show under Unpaid.

## Working notes for an assistant
- Do not redesign; keep the layout and the orange / brown theme. Improve in small steps and keep what works.
- Never commit or share backend/.env. The folder is not a git repository, so take a copy before big changes.
- Database changes: add a new hand-written SQL migration under backend/prisma/migrations, then `npm run db:setup`.
