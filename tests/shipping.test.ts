import assert from "node:assert/strict";
import test from "node:test";
import { amountInWompiCents } from "../src/server/payments/wompi";
import {
  COLOMBIA_DEPARTMENTS,
  COLOMBIA_MUNICIPALITIES,
  getMunicipalitiesForDepartment,
  isColombiaDestination,
} from "../src/lib/colombia-locations";
import {
  DEFAULT_SHIPPING_SETTINGS,
  NATIONAL_SHIPPING_ESTIMATE_ID,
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
    department: "Bogotá, D.C.",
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
        provisional: false,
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
        provisional: false,
      },
    ],
  });
});

test("shipping quote uses the default garment weight and a nationwide fallback", () => {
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
    municipality: "Puerto Carreño",
    department: "Vichada",
    settings: DEFAULT_SHIPPING_SETTINGS,
  });

  assert.deepEqual(missingWeight, {
    available: false,
    reason: "weight_not_configured",
  });
  assert.equal(missingTariff.available, true);
  if (!missingTariff.available) return;
  assert.deepEqual(missingTariff.options[0], {
    id: NATIONAL_SHIPPING_ESTIMATE_ID,
    carrier: "Inter Rapidísimo",
    originMunicipality: "Medellín",
    originDepartment: "Antioquia",
    packageWeightGrams: 200,
    shippingWeightGrams: 700,
    shippingBaseCost: 20000,
    shippingMarginPercent: 20,
    shippingCost: 24000,
    provisional: true,
  });
});

test("the national fallback uses configured package weight, base cost and margin", () => {
  const quote = quoteShipping({
    lines: [{ productId: "blouse", quantity: 2 }],
    products: [{ id: "blouse", weightGrams: 0 }],
    rates: [],
    municipality: "Puerto Nariño",
    department: "Amazonas",
    settings: {
      defaultGarmentWeightGrams: 450,
      defaultPackageWeightGrams: 350,
      fallbackBaseCost: 25000,
      marginPercent: 28,
    },
  });

  assert.equal(quote.available, true);
  if (!quote.available) return;
  assert.equal(quote.options[0]?.shippingWeightGrams, 1250);
  assert.equal(quote.options[0]?.shippingCost, 32000);
  assert.equal(quote.options[0]?.provisional, true);
  assert.equal(
    amountInWompiCents(50000 + quote.options[0]!.shippingCost),
    8200000,
  );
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
      ...DEFAULT_SHIPPING_SETTINGS,
      defaultGarmentWeightGrams: 500,
      marginPercent: 25,
    },
  });
  assert.equal(quote.available, true);
  if (!quote.available) return;
  assert.equal(quote.options[0]?.shippingWeightGrams, 1200);
  assert.equal(quote.options[0]?.shippingCost, 12500);
  assert.equal(quote.options[0]?.provisional, false);
});

test("shipping quote rejects destinations outside the Colombia catalog", () => {
  const quote = quoteShipping({
    lines: [{ productId: "blouse", quantity: 1 }],
    products: [{ id: "blouse", weightGrams: 500 }],
    rates: [],
    municipality: "Miami",
    department: "Florida",
    settings: DEFAULT_SHIPPING_SETTINGS,
  });

  assert.deepEqual(quote, {
    available: false,
    reason: "invalid_destination",
  });
});

test("legacy Bogotá and Cundinamarca names match the Bogotá D.C. catalog entry", () => {
  assert.equal(isColombiaDestination("Bogotá", "Cundinamarca"), true);
  assert.equal(isColombiaDestination("Bogotá, D.C.", "Bogotá, D.C."), true);
});

test("location selectors include all Colombian departments and municipalities", () => {
  assert.equal(COLOMBIA_DEPARTMENTS.length, 33);
  assert.equal(COLOMBIA_MUNICIPALITIES.length, 1122);
  assert.ok(
    getMunicipalitiesForDepartment("Vichada").some(
      (municipality) => municipality.name === "Puerto Carreño",
    ),
  );
  assert.ok(
    getMunicipalitiesForDepartment("Amazonas").some(
      (municipality) => municipality.name === "Leticia",
    ),
  );
  assert.ok(
    getMunicipalitiesForDepartment("Vaupés").some(
      (municipality) => municipality.name === "Mitú",
    ),
  );
  assert.equal(isColombiaDestination("Bogota", "Cundinamarca"), true);
  assert.equal(isColombiaDestination("Puerto Carreño", "Vichada"), true);
  assert.equal(isColombiaDestination("Miami", "Florida"), false);
});
