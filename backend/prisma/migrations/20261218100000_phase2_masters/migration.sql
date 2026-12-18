-- Phase 2 masters: outlets, subcategories, units, suppliers, modifiers.

-- AlterTable
ALTER TABLE "Category" ADD COLUMN "parentId" INTEGER;
ALTER TABLE "Order" ADD COLUMN "outletId" INTEGER;
ALTER TABLE "User" ADD COLUMN "outletId" INTEGER;

-- CreateTable
CREATE TABLE "Outlet" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "isMain" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Outlet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Unit" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'COUNT',
    "factor" DECIMAL(14,6) NOT NULL DEFAULT 1,
    "isBase" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Supplier" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactPerson" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "vatNumber" TEXT,
    "paymentTermsDays" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ModifierGroup" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "multiple" BOOLEAN NOT NULL DEFAULT true,
    "maxSelect" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ModifierGroup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ModifierOption" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ModifierOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProductModifierGroup" (
    "productId" INTEGER NOT NULL,
    "groupId" INTEGER NOT NULL,

    CONSTRAINT "ProductModifierGroup_pkey" PRIMARY KEY ("productId","groupId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Outlet_code_key" ON "Outlet"("code");
CREATE UNIQUE INDEX "Unit_code_key" ON "Unit"("code");
CREATE UNIQUE INDEX "Supplier_code_key" ON "Supplier"("code");
CREATE UNIQUE INDEX "ModifierGroup_name_key" ON "ModifierGroup"("name");
CREATE INDEX "ModifierOption_groupId_idx" ON "ModifierOption"("groupId");
CREATE INDEX "Category_parentId_idx" ON "Category"("parentId");
CREATE INDEX "Order_outletId_idx" ON "Order"("outletId");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Order" ADD CONSTRAINT "Order_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "User" ADD CONSTRAINT "User_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ModifierOption" ADD CONSTRAINT "ModifierOption_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ModifierGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductModifierGroup" ADD CONSTRAINT "ProductModifierGroup_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductModifierGroup" ADD CONSTRAINT "ProductModifierGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ModifierGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Starting data. The shop becomes the main outlet and every old order belongs to it.
INSERT INTO "Outlet" ("code", "name", "isMain") SELECT 'MAIN', COALESCE((SELECT "shopName" FROM "Setting" WHERE "id" = 1), 'Main outlet'), true;
UPDATE "Order" SET "outletId" = (SELECT "id" FROM "Outlet" WHERE "isMain" LIMIT 1);
UPDATE "User" SET "outletId" = (SELECT "id" FROM "Outlet" WHERE "isMain" LIMIT 1);

INSERT INTO "Unit" ("code", "name", "kind", "factor", "isBase") VALUES
  ('g', 'Gram', 'WEIGHT', 1, true), ('kg', 'Kilogram', 'WEIGHT', 1000, false),
  ('ml', 'Millilitre', 'VOLUME', 1, true), ('l', 'Litre', 'VOLUME', 1000, false),
  ('pcs', 'Piece', 'COUNT', 1, true), ('dozen', 'Dozen', 'COUNT', 12, false);
-- Units already used by ingredients that are not in the list above are kept as they are.
INSERT INTO "Unit" ("code", "name", "kind", "factor", "isBase")
  SELECT DISTINCT u, u, 'OTHER', 1, false FROM (
    SELECT "unit" AS u FROM "Ingredient" UNION SELECT "purchaseUnit" FROM "Ingredient" WHERE "purchaseUnit" IS NOT NULL
  ) x WHERE u <> '' AND lower(u) NOT IN (SELECT lower("code") FROM "Unit");

-- Suppliers named on ingredients become supplier records.
INSERT INTO "Supplier" ("code", "name")
  SELECT 'SUP-' || lpad(row_number() OVER (ORDER BY s)::text, 3, '0'), s
  FROM (SELECT DISTINCT trim("supplier") AS s FROM "Ingredient" WHERE "supplier" IS NOT NULL AND trim("supplier") <> '') x;
