# BSmart POS

Point-of-sale web app for a clothing brand's billing counter. Built for apparel
retail: Size × Colour variants, garment barcodes, slab-based GST, exchanges with
store credit, and an 80mm thermal receipt — running as an installable PWA on
the counter terminal.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind
- PostgreSQL on [Neon](https://neon.tech) (`neon.ts` declares the branch policy;
  pooled `DATABASE_URL` for the app, unpooled `DATABASE_URL_UNPOOLED` for Prisma Migrate)
- Prisma 7 with the `@prisma/adapter-pg` driver adapter
- Zustand cart persisted to IndexedDB (Dexie); offline sales queue in an outbox
  table and replay with a client UUID so they can never double-charge
- `jose`-signed session cookie; bcrypt passwords for staff login, bcrypt
  4-digit PINs for fast counter switching

## Running it

```bash
npm install
npm run db:setup   # prisma migrate deploy + generate + seed
npm run build
npm start          # http://localhost:3000
```

`.env.local` is pulled from Neon by `neon deploy`. `AUTH_SECRET` must be set.

## Seeded logins

| Role | Email | Password | PIN |
| --- | --- | --- | --- |
| Owner | owner@bsmart.test | bsmart123 | 9999 |
| Manager | manager@bsmart.test | bsmart123 | 2345 |
| Cashier | cashier@bsmart.test | bsmart123 | 1234 |

## How the counter works

1. Sign in (or unlock with a PIN), then **Open shift** with the drawer float —
   billing is locked until a shift is open.
2. On `/pos`, scan a garment with any USB/Bluetooth keyboard-wedge scanner, or
   tap a style and pick size/colour. Scans are detected by keystroke cadence,
   so normal typing never triggers them.
3. Attach a customer phone (creates the customer on first sale), park carts
   that are waiting on a size check, and check out with any mix of cash, UPI
   (QR), card reference, and store credit. Change is calculated for cash.
4. Every completed sale decrements stock and writes an append-only
   `stock_movements` row in one transaction; the ledger sum always equals
   current stock.
5. Close the shift to see counted-vs-expected cash variance.

Exchanges and returns live on `/exchange` (manager and above): look up an
invoice by number or phone, return units, or swap to a scanned replacement —
the price difference tops up by cash or lands as store credit automatically.

## Reports

`/reports` shows today's revenue, bill count, AOV, payment mix, top sellers,
low-stock rows, and a dead-stock table (no sales in N days) with the retail
value locked in unsold stock.

## Printing

- Receipts print on 80mm rolls via a dedicated print-only DOM node
  (`#receipt-root`, `@page { size: 80mm auto }`, monospace, no fills).
- Garment hang-tags with Code-128 barcodes print from Catalog → select
  variants → Print tags.

## Ledger check

`npx tsx scripts/ledger-check.mjs` prints recent movements and asserts the
stock-vs-ledger invariant for a variant.
