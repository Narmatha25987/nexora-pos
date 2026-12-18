-- Promotions and loyalty points. Nothing here changes existing prices, recipes or orders.
ALTER TABLE "Customer" ADD COLUMN "loyaltyPoints" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Order" ADD COLUMN "promoDiscount" DECIMAL(12,3) NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "promoDetails" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Order" ADD COLUMN "couponCode" TEXT;
ALTER TABLE "Order" ADD COLUMN "pointsRedeemed" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "pointsDiscount" DECIMAL(12,3) NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "pointsEarned" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "OrderLine" ADD COLUMN "isFree" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "Promotion" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL,
    "discountPercent" DECIMAL(5,2),
    "discountAmount" DECIMAL(12,3),
    "categoryId" INTEGER,
    "products" JSONB NOT NULL DEFAULT '[]',
    "buyGetRows" JSONB NOT NULL DEFAULT '[]',
    "minBillAmount" DECIMAL(12,3),
    "couponCode" TEXT,
    "applicableDays" TEXT,
    "startTime" TEXT,
    "endTime" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Promotion_code_key" ON "Promotion"("code");

CREATE TABLE "LoyaltyProgram" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "earnPointsOn" TEXT NOT NULL DEFAULT 'total-bill',
    "pointsType" TEXT NOT NULL DEFAULT 'fixed',
    "pointsValue" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "billAmount" DECIMAL(12,3) NOT NULL DEFAULT 1,
    "allowPointsRedemption" BOOLEAN NOT NULL DEFAULT true,
    "redemptionPoints" INTEGER NOT NULL DEFAULT 100,
    "redemptionAmount" DECIMAL(12,3) NOT NULL DEFAULT 1,
    "minimumPointsRequired" INTEGER NOT NULL DEFAULT 0,
    "maximumDiscountPerBill" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "welcomePointsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "welcomePointsValue" INTEGER NOT NULL DEFAULT 0,
    "pointsIssued" INTEGER NOT NULL DEFAULT 0,
    "pointsRedeemed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyProgram_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LoyaltyProgram_code_key" ON "LoyaltyProgram"("code");

CREATE TABLE "LoyaltyTransaction" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "orderId" INTEGER,
    "programId" INTEGER,
    "type" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyTransaction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LoyaltyTransaction_customerId_idx" ON "LoyaltyTransaction"("customerId");
ALTER TABLE "LoyaltyTransaction" ADD CONSTRAINT "LoyaltyTransaction_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LoyaltyTransaction" ADD CONSTRAINT "LoyaltyTransaction_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
