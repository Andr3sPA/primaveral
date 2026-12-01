import assert from "node:assert/strict";
import test from "node:test";
import {
  isEnviaShippingRateId,
  parseEnviaShippingRates,
  quoteShippingWithEnvia,
} from "../src/server/shipping/envia";
import { DEFAULT_SHIPPING_SETTINGS } from "../src/server/shipping/shipping";

test("Envia Inter Rapidísimo quote receives one uplift and fixed buffer", () => {
  const rates = parseEnviaShippingRates(
    {
      data: [
        {
          carrier: "interRapidisimo",
          service: "ground_small",
          totalPrice: 16940,
          currency: "COP",
        },
        {
          carrier: "coordinadora",
          service: "express",
          totalPrice: 10000,
          currency: "COP",
        },
      ],
    },
    700,
    200,
  );

  assert.equal(rates.length, 1);
  assert.deepEqual(rates[0], {
    id: "envia:interrapidisimo:ground_small",
    carrier: "Inter Rapidísimo",
    service: "ground_small",
    originMunicipality: "Medellín",
    originDepartment: "Antioquia",
    packageWeightGrams: 200,
    shippingWeightGrams: 700,
    shippingBaseCost: 16940,
    shippingMarginPercent: 40,
    shippingFixedSurchargeCop: 4000,
    shippingCost: 27716,
    provisional: false,
    provider: "envia",
  });
  assert.equal(isEnviaShippingRateId(rates[0]!.id), true);

  const higherUpliftRate = parseEnviaShippingRates(
    {
      data: [
        {
          carrier: "interRapidisimo",
          service: "ground_small",
          totalPrice: 16940,
          currency: "COP",
        },
      ],
    },
    700,
    200,
    40,
  );
  assert.equal(higherUpliftRate[0]?.shippingCost, 27716);
  assert.equal(
    parseEnviaShippingRates(
      {
        data: [
          {
            carrier: "interRapidisimo",
            service: "ground_small",
            totalPrice: 16940,
            currency: "COP",
          },
        ],
      },
      700,
      200,
      40,
      0,
    )[0]?.shippingCost,
    23716,
  );
});

test("Envia quote parser rejects other currencies and malformed rate IDs", () => {
  const rates = parseEnviaShippingRates(
    {
      data: [
        {
          carrier: "interRapidisimo",
          service: "express:label",
          totalPrice: 10000,
          currency: "COP",
        },
        {
          carrier: "interRapidisimo",
          service: "ground_small",
          totalPrice: 10000,
          currency: "USD",
        },
      ],
    },
    700,
    200,
  );

  assert.deepEqual(rates, []);
  assert.equal(
    isEnviaShippingRateId("envia:interrapidisimo:express:label"),
    false,
  );
});

test("live quote requests only Inter Rapidísimo and uses the municipality catalog", async () => {
  const keys = [
    "ENVIA_QUOTES_ENABLED",
    "ENVIA_TOKEN",
    "ENVIA_ORIGIN_STREET",
    "ENVIA_ORIGIN_POSTAL_CODE",
    "ENVIA_ORIGIN_PHONE",
    "ENVIA_PRICE_UPLIFT_PERCENT",
    "ENVIA_FIXED_SURCHARGE_COP",
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;

  process.env.ENVIA_QUOTES_ENABLED = "true";
  process.env.ENVIA_TOKEN = "test-token";
  process.env.ENVIA_ORIGIN_STREET = "Carrera 52 # 50-55";
  process.env.ENVIA_ORIGIN_POSTAL_CODE = "050021";
  process.env.ENVIA_ORIGIN_PHONE = "3000000000";
  process.env.ENVIA_PRICE_UPLIFT_PERCENT = "40";
  process.env.ENVIA_FIXED_SURCHARGE_COP = "4000";
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        data: [
          {
            carrier: "interRapidisimo",
            service: "ground_small",
            totalPrice: 10000,
            currency: "COP",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const quote = await quoteShippingWithEnvia({
      lines: [{ productId: "blouse", quantity: 1 }],
      products: [{ id: "blouse", weightGrams: 500 }],
      rates: [],
      municipality: "Bogotá",
      department: "Cundinamarca",
      settings: DEFAULT_SHIPPING_SETTINGS,
      address: "Carrera 10 # 20-30",
      postalCode: "110111",
    });

    assert.equal(quote.available, true);
    if (!quote.available) return;
    assert.equal(quote.options[0]?.id, "envia:interrapidisimo:ground_small");
    assert.equal(quote.options[0]?.shippingCost, 18000);
    assert.equal(quote.options[0]?.shippingMarginPercent, 40);
    assert.equal(quote.options[0]?.shippingFixedSurchargeCop, 4000);
    assert.equal(
      (requestBody?.shipment as { carrier?: string } | undefined)?.carrier,
      "interrapidisimo",
    );
    assert.equal(
      (
        requestBody?.destination as
          | { city?: string; state?: string }
          | undefined
      )?.city,
      "11001000",
    );
    assert.equal(
      (
        requestBody?.destination as
          | { city?: string; state?: string }
          | undefined
      )?.state,
      "11",
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Envia failures retain the configured national estimate", async () => {
  const keys = [
    "ENVIA_QUOTES_ENABLED",
    "ENVIA_TOKEN",
    "ENVIA_ORIGIN_STREET",
    "ENVIA_ORIGIN_POSTAL_CODE",
    "ENVIA_ORIGIN_PHONE",
    "ENVIA_PRICE_UPLIFT_PERCENT",
    "ENVIA_FIXED_SURCHARGE_COP",
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  let fetchCalls = 0;
  process.env.ENVIA_QUOTES_ENABLED = "true";
  process.env.ENVIA_TOKEN = "test-token";
  process.env.ENVIA_ORIGIN_STREET = "Carrera 52 # 50-55";
  process.env.ENVIA_ORIGIN_POSTAL_CODE = "050021";
  process.env.ENVIA_ORIGIN_PHONE = "3000000000";
  process.env.ENVIA_PRICE_UPLIFT_PERCENT = "40";
  process.env.ENVIA_FIXED_SURCHARGE_COP = "4000";
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("test network failure");
  };
  console.warn = () => {};

  try {
    const quote = await quoteShippingWithEnvia({
      lines: [{ productId: "blouse", quantity: 1 }],
      products: [{ id: "blouse", weightGrams: 500 }],
      rates: [],
      municipality: "Bogotá",
      department: "Bogotá, D.C.",
      settings: DEFAULT_SHIPPING_SETTINGS,
      address: "Carrera 10 # 20-30",
      postalCode: "110111",
    });

    assert.equal(quote.available, true);
    if (!quote.available) return;
    assert.equal(quote.options[0]?.id, "national-estimate");
    assert.equal(quote.options[0]?.shippingCost, 24000);

    process.env.ENVIA_FIXED_SURCHARGE_COP = "";
    const invalidSurchargeQuote = await quoteShippingWithEnvia({
      lines: [{ productId: "blouse", quantity: 1 }],
      products: [{ id: "blouse", weightGrams: 500 }],
      rates: [],
      municipality: "Bogotá",
      department: "Bogotá, D.C.",
      settings: DEFAULT_SHIPPING_SETTINGS,
      address: "Carrera 10 # 20-30",
      postalCode: "110111",
    });

    assert.equal(invalidSurchargeQuote.available, true);
    if (!invalidSurchargeQuote.available) return;
    assert.equal(invalidSurchargeQuote.options[0]?.shippingCost, 24000);
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
