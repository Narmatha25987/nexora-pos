-- Company details printed on the bill.
ALTER TABLE "Setting" ADD COLUMN "address" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Setting" ADD COLUMN "phone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Setting" ADD COLUMN "vatNumber" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Setting" ADD COLUMN "receiptFooter" TEXT NOT NULL DEFAULT '';
