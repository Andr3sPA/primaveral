CREATE TABLE "ShippingSettings" (
  "id" TEXT NOT NULL DEFAULT 'primary',
  "defaultGarmentWeightGrams" INTEGER NOT NULL DEFAULT 500,
  "marginPercent" INTEGER NOT NULL DEFAULT 20,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShippingSettings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "ShippingSettings" ("id", "defaultGarmentWeightGrams", "marginPercent", "updatedAt")
VALUES ('primary', 500, 20, CURRENT_TIMESTAMP);
