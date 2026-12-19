-- Named discount presets for the cashier (Staff 30%, Cafe samples 100% ...). An order keeps the preset's id and name.
CREATE TABLE "DiscountPreset" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "percent" DECIMAL(5,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DiscountPreset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DiscountPreset_name_key" ON "DiscountPreset"("name");

ALTER TABLE "Order" ADD COLUMN "discountPresetId" INTEGER;
ALTER TABLE "Order" ADD COLUMN "discountReason" TEXT;

INSERT INTO "DiscountPreset" ("name", "percent") VALUES
  ('Staff Discount 30%', 30),
  ('Cafe Discount 10%', 10),
  ('Cafe Samples 100%', 100),
  ('Cafe Discount 20%', 20),
  ('Yesterday''s Batch 50%', 50);

-- A fixed amount discount (instead of a percentage) on the order.
ALTER TABLE "Order" ADD COLUMN "discountAmount" DECIMAL(12,3) NOT NULL DEFAULT 0;
