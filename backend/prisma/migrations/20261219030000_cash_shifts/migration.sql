-- Cashier shifts (opening cash, pay in/out, spot checks, close till) and end-of-day closing.
ALTER TABLE "User" ADD COLUMN "pinHash" TEXT;
ALTER TABLE "Order" ADD COLUMN "shiftId" INTEGER;
CREATE INDEX "Order_shiftId_idx" ON "Order"("shiftId");

CREATE TABLE "Shift" (
  "id" SERIAL PRIMARY KEY,
  "userId" INTEGER NOT NULL,
  "userName" TEXT NOT NULL,
  "outletId" INTEGER,
  "businessDay" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "openingCash" DECIMAL(12,3) NOT NULL,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  "expectedCash" DECIMAL(12,3),
  "countedCash" DECIMAL(12,3),
  "difference" DECIMAL(12,3),
  "closeNote" TEXT
);
CREATE INDEX "Shift_userId_status_idx" ON "Shift"("userId", "status");
CREATE INDEX "Shift_businessDay_idx" ON "Shift"("businessDay");

-- type: IN (pay in), OUT (pay out) or CHECK (spot count; amount = counted cash)
CREATE TABLE "CashMovement" (
  "id" SERIAL PRIMARY KEY,
  "shiftId" INTEGER NOT NULL,
  "type" TEXT NOT NULL,
  "amount" DECIMAL(12,3) NOT NULL,
  "reason" TEXT,
  "expectedCash" DECIMAL(12,3),
  "difference" DECIMAL(12,3),
  "userId" INTEGER NOT NULL,
  "userName" TEXT NOT NULL,
  "approvedById" INTEGER,
  "approvedByName" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CashMovement_shiftId_idx" ON "CashMovement"("shiftId");

CREATE TABLE "DayClose" (
  "id" SERIAL PRIMARY KEY,
  "businessDay" TEXT NOT NULL,
  "closedById" INTEGER NOT NULL,
  "closedByName" TEXT NOT NULL,
  "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "snapshot" TEXT NOT NULL
);
CREATE UNIQUE INDEX "DayClose_businessDay_key" ON "DayClose"("businessDay");
