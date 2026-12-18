-- Central kitchen: outlet requirements, production batches, finished stock, distribution.

CREATE TABLE "OutletRequirement" (
    "id" SERIAL NOT NULL,
    "outletId" INTEGER NOT NULL,
    "requiredDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "username" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutletRequirement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequirementLine" (
    "id" SERIAL NOT NULL,
    "requirementId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "qty" DECIMAL(14,3) NOT NULL,
    "sentQty" DECIMAL(14,3) NOT NULL DEFAULT 0,

    CONSTRAINT "RequirementLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProductionBatch" (
    "id" SERIAL NOT NULL,
    "batchNo" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CENTRAL',
    "outletId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "plannedQty" DECIMAL(14,3) NOT NULL,
    "producedQty" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "passedQty" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "rejectedQty" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "qcStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "qcNote" TEXT,
    "materialCost" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "note" TEXT,
    "username" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "ProductionBatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BatchMaterial" (
    "id" SERIAL NOT NULL,
    "batchId" INTEGER NOT NULL,
    "ingredientId" INTEGER NOT NULL,
    "qty" DECIMAL(14,3) NOT NULL,
    "unitCost" DECIMAL(12,5) NOT NULL,

    CONSTRAINT "BatchMaterial_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FinishedMovement" (
    "id" SERIAL NOT NULL,
    "outletId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "qty" DECIMAL(14,3) NOT NULL,
    "type" TEXT NOT NULL,
    "unitCost" DECIMAL(12,5),
    "refType" TEXT,
    "refId" INTEGER,
    "username" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinishedMovement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Distribution" (
    "id" SERIAL NOT NULL,
    "fromOutletId" INTEGER NOT NULL,
    "toOutletId" INTEGER NOT NULL,
    "requirementId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'DISPATCHED',
    "note" TEXT,
    "username" TEXT,
    "receivedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedAt" TIMESTAMP(3),

    CONSTRAINT "Distribution_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DistributionLine" (
    "id" SERIAL NOT NULL,
    "distributionId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "qty" DECIMAL(14,3) NOT NULL,
    "unitCost" DECIMAL(12,5) NOT NULL DEFAULT 0,

    CONSTRAINT "DistributionLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductionBatch_batchNo_key" ON "ProductionBatch"("batchNo");
CREATE INDEX "RequirementLine_requirementId_idx" ON "RequirementLine"("requirementId");
CREATE INDEX "ProductionBatch_status_qcStatus_idx" ON "ProductionBatch"("status", "qcStatus");
CREATE INDEX "BatchMaterial_batchId_idx" ON "BatchMaterial"("batchId");
CREATE INDEX "FinishedMovement_outletId_productId_idx" ON "FinishedMovement"("outletId", "productId");
CREATE INDEX "DistributionLine_distributionId_idx" ON "DistributionLine"("distributionId");

ALTER TABLE "OutletRequirement" ADD CONSTRAINT "OutletRequirement_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RequirementLine" ADD CONSTRAINT "RequirementLine_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "OutletRequirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequirementLine" ADD CONSTRAINT "RequirementLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductionBatch" ADD CONSTRAINT "ProductionBatch_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductionBatch" ADD CONSTRAINT "ProductionBatch_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BatchMaterial" ADD CONSTRAINT "BatchMaterial_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ProductionBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BatchMaterial" ADD CONSTRAINT "BatchMaterial_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FinishedMovement" ADD CONSTRAINT "FinishedMovement_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FinishedMovement" ADD CONSTRAINT "FinishedMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Distribution" ADD CONSTRAINT "Distribution_fromOutletId_fkey" FOREIGN KEY ("fromOutletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Distribution" ADD CONSTRAINT "Distribution_toOutletId_fkey" FOREIGN KEY ("toOutletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Distribution" ADD CONSTRAINT "Distribution_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "OutletRequirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DistributionLine" ADD CONSTRAINT "DistributionLine_distributionId_fkey" FOREIGN KEY ("distributionId") REFERENCES "Distribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DistributionLine" ADD CONSTRAINT "DistributionLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
