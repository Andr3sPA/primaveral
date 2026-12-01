import assert from "node:assert/strict";
import test from "node:test";
import { amountInWompiCents } from "../src/server/payments/wompi";
import {
  DEFAULT_SHIPPING_SETTINGS,
  quoteShipping,
  type ShippingRate,
} from "../src/server/shipping/shipping";

const rates: ShippingRate[] = [
  {
    id: "rate-slow",
    packageWeightGrams: 300,
    destinationMunicipality: "Bogotá",
    destinationDepartment: "Cundinamarca",
    minWeightGrams: 1300,
    maxWeightGrams: 1600,
    cost: 9000,
    marginPercent: 20,
    active: true,
  },
  {
    id: "rate-fast",
    packageWeightGrams: 0,
    destinationMunicipality: "Bogotá",
    destinationDepartment: "Cundinamarca",
    minWeightGrams: 1000,
    maxWeightGrams: 2000,
    cost: 12000,
    marginPercent: 10,
    active: true,
  },
  {
    id: "rate-inactive",
    packageWeightGrams: 0,
    destinationMunicipality: "Bogotá",
    destinationDepartment: "Cundinamarca",
    minWeightGrams: 1,
    maxWeightGrams: 5000,
    cost: 100,
    marginPercent: 20,
    active: false,
  },
];

test("shipping quote uses synthetic weights, destination and tariff ranges", () => {
  const quote = quoteShipping({
    lines: [
      { productId: "blouse", quantity: 2 },
      { productId: "dress", quantity: 1 },
    ],
    products: [
      { id: "blouse", weightGrams: 400 },
      { id: "dress", weightGrams: 200 },
    ],
    rates,
    municipality: "Bogota",
    department: "CUNDINAMARCA",
    settings: DEFAULT_SHIPPING_SETTINGS,
  });

  assert.deepEqual(quote, {
    available: true,
    options: [
      {
        id: "rate-slow",
        carrier: "Inter Rapidísimo",
        originMunicipality: "Medellín",
        originDepartment: "Antioquia",
        packageWeightGrams: 300,
        shippingWeightGrams: 1300,
        shippingBaseCost: 9000,
        shippingMarginPercent: 20,
        shippingCost: 10800,
      },
      {
        id: "rate-fast",
        carrier: "Inter Rapidísimo",
        originMunicipality: "Medellín",
        originDepartment: "Antioquia",
        packageWeightGrams: 0,
        shippingWeightGrams: 1000,
        shippingBaseCost: 12000,
        shippingMarginPercent: 20,
        shippingCost: 14400,
      },
    ],
  });
});

test("shipping quote uses the default garment weight and requires a real rate", () => {
  const missingWeight = quoteShipping({
    lines: [{ productId: "blouse", quantity: 1 }],
    products: [],
    rates,
    municipality: "Bogotá",
    department: "Cundinamarca",
    settings: DEFAULT_SHIPPING_SETTINGS,
  });
  const missingTariff = quoteShipping({
    lines: [{ productId: "blouse", quantity: 1 }],
    products: [{ id: "blouse", weightGrams: 500 }],
    rates: [],
    municipality: "Bogotá",
    department: "Cundinamarca",
    settings: DEFAULT_SHIPPING_SETTINGS,
  });

  assert.deepEqual(missingWeight, {
    available: false,
    reason: "weight_not_configured",
  });
  assert.deepEqual(missingTariff, { available: false, reason: "no_rate" });
});

test("checkout total and Wompi amount include the selected synthetic shipping fee", () => {
  const quote = quoteShipping({
    lines: [{ productId: "blouse", quantity: 2 }],
    products: [{ id: "blouse", weightGrams: 500 }],
    rates,
    municipality: "Bogotá",
    department: "Cundinamarca",
    settings: DEFAULT_SHIPPING_SETTINGS,
  });
  assert.equal(quote.available, true);
  if (!quote.available) return;

  const subtotal = 50000;
  const total = subtotal + quote.options[0]!.shippingCost;
  assert.equal(total, 60800);
  assert.equal(amountInWompiCents(total), 6080000);
});

test("shipping quote applies general garment weight and safety margin", () => {
  const quote = quoteShipping({
    lines: [{ productId: "blouse", quantity: 2 }],
    products: [{ id: "blouse", weightGrams: 0 }],
    rates: [
      {
        ...rates[0]!,
        packageWeightGrams: 200,
        minWeightGrams: 1200,
        maxWeightGrams: 1200,
        cost: 10000,
      },
    ],
    municipality: "Bogotá",
    department: "Cundinamarca",
    settings: {
      defaultGarmentWeightGrams: 500,
      marginPercent: 25,
    },
  });
  assert.equal(quote.available, true);
  if (!quote.available) return;
  assert.equal(quote.options[0]?.shippingWeightGrams, 1200);
  assert.equal(quote.options[0]?.shippingCost, 12500);
});
