ALTER TABLE "Order" ADD COLUMN "paymentMethod" TEXT;
ALTER TABLE "Order" ADD COLUMN "receivedAmount" DECIMAL(12,3);
ALTER TABLE "Order" ADD COLUMN "changeAmount" DECIMAL(12,3);
ALTER TABLE "Order" ADD COLUMN "paymentReference" TEXT;
ALTER TABLE "Order" ADD COLUMN "paidAt" TIMESTAMP(3);
