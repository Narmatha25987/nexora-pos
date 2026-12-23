-- POS controls: split payment, who handled the order, manager approvals, cancel reasons and refunds.
ALTER TABLE "Order" ADD COLUMN "paymentSplits" JSONB;
ALTER TABLE "Order" ADD COLUMN "createdById" INTEGER;
ALTER TABLE "Order" ADD COLUMN "createdByName" TEXT;
ALTER TABLE "Order" ADD COLUMN "paidById" INTEGER;
ALTER TABLE "Order" ADD COLUMN "paidByName" TEXT;
ALTER TABLE "Order" ADD COLUMN "discountApprovedByName" TEXT;
ALTER TABLE "Order" ADD COLUMN "cancelReason" TEXT;
ALTER TABLE "Order" ADD COLUMN "cancelledByName" TEXT;
ALTER TABLE "Order" ADD COLUMN "cancelApprovedByName" TEXT;
ALTER TABLE "Order" ADD COLUMN "refundedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "refundReason" TEXT;
ALTER TABLE "Order" ADD COLUMN "refundedByName" TEXT;
ALTER TABLE "Order" ADD COLUMN "refundAmount" DECIMAL(12,3);
