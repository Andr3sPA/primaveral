ALTER TABLE "MenuItem"
ADD COLUMN "weightGrams" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Order"
ADD COLUMN "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "shippingCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "shippingCarrier" TEXT,
ADD COLUMN "shippingBaseCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "shippingMarginPercent" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN "shippingWeightGrams" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "actualShippingCost" DOUBLE PRECISION,
ADD COLUMN "actualShippingWeightGrams" INTEGER;

UPDATE "Order"
SET "subtotal" = "total";

CREATE TABLE "ShippingRate" (
  "id" TEXT NOT NULL,
  "packageWeightGrams" INTEGER NOT NULL DEFAULT 0,
  "destinationMunicipality" TEXT NOT NULL,
  "destinationDepartment" TEXT NOT NULL,
  "minWeightGrams" INTEGER NOT NULL,
  "maxWeightGrams" INTEGER NOT NULL,
  "cost" INTEGER NOT NULL,
  "marginPercent" INTEGER NOT NULL DEFAULT 20,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShippingRate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ShippingRate_active_destinationDepartment_destinationMunicipality_idx"
ON "ShippingRate"("active", "destinationDepartment", "destinationMunicipality");
