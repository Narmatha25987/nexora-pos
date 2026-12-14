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
Open the left sidebar: Ingredients and Recipes. There is no login yet, so anyone using the screen can edit them.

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
