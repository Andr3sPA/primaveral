import assert from "node:assert/strict";
import test from "node:test";
import { COLOMBIA_MUNICIPALITIES } from "../src/lib/colombia-locations";
import {
  getEnviaDestinationCodes,
  isEnviaShippingRateId,
  parseEnviaShippingRates,
  quoteShippingWithEnvia,
} from "../src/server/shipping/envia";
import { DEFAULT_SHIPPING_SETTINGS } from "../src/server/shipping/shipping";

test("Envia Inter Rapidísimo quote rounds COP and adds the fixed safety buffer", () => {
  const rates = parseEnviaShippingRates(
    {
      data: [
        {
          carrier: "interRapidisimo",
          service: "ground_small",
          totalPrice: 16940.25,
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
    shippingBaseCost: 16941,
    shippingMarginPercent: 0,
    shippingFixedSurchargeCop: 2000,
    shippingCost: 18941,
    provisional: false,
    provider: "envia",
  });
  assert.equal(isEnviaShippingRateId(rates[0]!.id), true);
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

test("Envia destination codes cover major Colombian cities and regions", () => {
  const destinations = [
    ["Bogotá, D.C.", "Bogotá, D.C.", "11001000", "DC"],
    ["Bogotá, D.C.", "Cundinamarca", "11001000", "DC"],
    ["Medellín", "Antioquia", "05001000", "AN"],
    ["Cali", "Valle del Cauca", "76001000", "VC"],
    ["Barranquilla", "Atlántico", "08001000", "AT"],
    ["Cartagena de Indias", "Bolívar", "13001000", "BL"],
    ["Bucaramanga", "Santander", "68001000", "SN"],
    ["Pasto", "Nariño", "52001000", "NA"],
    ["Leticia", "Amazonas", "91001000", "AM"],
    ["Quibdó", "Chocó", "27001000", "CH"],
    ["Riohacha", "La Guajira", "44001000", "LG"],
    ["Villavicencio", "Meta", "50001000", "ME"],
    ["Puerto Carreño", "Vichada", "99001000", "VI"],
    [
      "San Andrés",
      "Archipiélago de San Andrés, Providencia y Santa Catalina",
      "88001000",
      "SA",
    ],
    [
      "Providencia",
      "Archipiélago de San Andrés, Providencia y Santa Catalina",
      "88564000",
      "SA",
    ],
  ] as const;

  for (const [municipality, department, city, state] of destinations) {
    assert.deepEqual(getEnviaDestinationCodes(municipality, department), {
      city,
      state,
    });
  }
  for (const municipality of COLOMBIA_MUNICIPALITIES) {
    const codes = getEnviaDestinationCodes(
      municipality.name,
      municipality.departmentName,
    );
    assert.ok(codes);
    assert.match(codes.city, /^\d{8}$/);
    assert.match(codes.state, /^[A-Z]{2}$/);
  }
  assert.equal(getEnviaDestinationCodes("Bogot", "Cundinamarca"), null);
});

test("simulated rate requests use Envia department codes without requiring a Colombian postal code", async () => {
  const keys = [
    "ENVIA_QUOTES_ENABLED",
    "ENVIA_TOKEN",
    "ENVIA_ORIGIN_STREET",
    "ENVIA_ORIGIN_POSTAL_CODE",
    "ENVIA_ORIGIN_PHONE",
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const requestBodies: Record<string, unknown>[] = [];

  process.env.ENVIA_QUOTES_ENABLED = "true";
  process.env.ENVIA_TOKEN = "test-token";
  process.env.ENVIA_ORIGIN_STREET = "Carrera 52 # 50-55";
  process.env.ENVIA_ORIGIN_POSTAL_CODE = "050021";
  process.env.ENVIA_ORIGIN_PHONE = "3000000000";
  globalThis.fetch = async (_input, init) => {
    requestBodies.push(
      JSON.parse(String(init?.body)) as Record<string, unknown>,
    );
    return new Response(
      JSON.stringify({
        meta: "rate",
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
    const destinations = [
      ["Bogotá", "Cundinamarca", "11001000", "DC"],
      ["Medellín", "Antioquia", "05001000", "AN"],
      ["Cali", "Valle del Cauca", "76001000", "VC"],
      ["Barranquilla", "Atlántico", "08001000", "AT"],
      ["Leticia", "Amazonas", "91001000", "AM"],
      ["Puerto Carreño", "Vichada", "99001000", "VI"],
    ] as const;

    for (const [municipality, department, city, state] of destinations) {
      const quote = await quoteShippingWithEnvia({
        lines: [{ productId: "blouse", quantity: 1 }],
        products: [{ id: "blouse", weightGrams: 1250 }],
        rates: [],
        municipality,
        department,
        settings: DEFAULT_SHIPPING_SETTINGS,
        address: "Carrera 10 # 20-30",
        declaredValue: 25000,
      });

      assert.equal(quote.available, true);
      if (!quote.available) continue;
      assert.equal(quote.options[0]?.id, "envia:interrapidisimo:ground_small");
      assert.equal(quote.options[0]?.shippingBaseCost, 10000);
      assert.equal(quote.options[0]?.shippingCost, 12000);
      assert.equal(quote.options[0]?.shippingMarginPercent, 0);
      assert.equal(quote.options[0]?.shippingFixedSurchargeCop, 2000);

      const requestBody = requestBodies.at(-1);
      const destination = requestBody?.destination as
        | { city?: string; state?: string; postalCode?: string }
        | undefined;
      const origin = requestBody?.origin as
        | { city?: string; state?: string }
        | undefined;
      assert.equal(destination?.city, city);
      assert.equal(destination?.state, state);
      assert.equal(destination?.postalCode, "000");
      assert.equal(origin?.city, "05001000");
      assert.equal(origin?.state, "AN");
      assert.equal(
        (requestBody?.shipment as { carrier?: string } | undefined)?.carrier,
        "interrapidisimo",
      );
      assert.equal(
        ((requestBody?.packages as
          | Array<{
              declaredValue?: number;
              weight?: number;
              weightUnit?: string;
              lengthUnit?: string;
              dimensions?: {
                length?: number;
                width?: number;
                height?: number;
              };
            }>
          | undefined) ?? [])[0]?.declaredValue,
        25000,
      );
      const packageDetails = ((requestBody?.packages as
        | Array<{
            weight?: number;
            weightUnit?: string;
            lengthUnit?: string;
            dimensions?: {
              length?: number;
              width?: number;
              height?: number;
            };
          }>
        | undefined) ?? [])[0];
      assert.equal(packageDetails?.weight, 1.45);
      assert.equal(packageDetails?.weightUnit, "KG");
      assert.equal(packageDetails?.lengthUnit, "CM");
      assert.deepEqual(packageDetails?.dimensions, {
        length: 30,
        width: 20,
        height: 10,
      });
    }

    assert.equal(requestBodies.length, destinations.length);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("missing Envia setup or address details is not reported as missing coverage", async () => {
  const keys = [
    "ENVIA_QUOTES_ENABLED",
    "ENVIA_TOKEN",
    "ENVIA_ORIGIN_STREET",
    "ENVIA_ORIGIN_POSTAL_CODE",
    "ENVIA_ORIGIN_PHONE",
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  for (const key of keys) delete process.env[key];
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(null, { status: 500 });
  };

  try {
    const baseInput = {
      lines: [{ productId: "blouse", quantity: 1 }],
      products: [{ id: "blouse", weightGrams: 500 }],
      rates: [],
      municipality: "Bogotá",
      department: "Cundinamarca",
      settings: DEFAULT_SHIPPING_SETTINGS,
      declaredValue: 25000,
    };

    assert.deepEqual(await quoteShippingWithEnvia(baseInput), {
      available: false,
      reason: "quote_provider_not_configured",
    });

    process.env.ENVIA_QUOTES_ENABLED = "true";
    process.env.ENVIA_TOKEN = "test-token";
    process.env.ENVIA_ORIGIN_STREET = "Carrera 52 # 50-55";
    process.env.ENVIA_ORIGIN_POSTAL_CODE = "050021";
    process.env.ENVIA_ORIGIN_PHONE = "3000000000";

    assert.deepEqual(await quoteShippingWithEnvia(baseInput), {
      available: false,
      reason: "quote_details_required",
    });
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("Envia HTTP 200 error responses do not masquerade as an uncovered destination", async () => {
  const keys = [
    "ENVIA_QUOTES_ENABLED",
    "ENVIA_TOKEN",
    "ENVIA_ORIGIN_STREET",
    "ENVIA_ORIGIN_POSTAL_CODE",
    "ENVIA_ORIGIN_PHONE",
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  const warnings: string[] = [];
  let fetchCalls = 0;
  process.env.ENVIA_QUOTES_ENABLED = "true";
  process.env.ENVIA_TOKEN = "test-token";
  process.env.ENVIA_ORIGIN_STREET = "Carrera 52 # 50-55";
  process.env.ENVIA_ORIGIN_POSTAL_CODE = "050021";
  process.env.ENVIA_ORIGIN_PHONE = "3000000000";
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify({
        meta: "error",
        error: { code: 400, message: "Invalid department code" },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  console.warn = (...messages) => {
    warnings.push(messages.join(" "));
  };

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
      declaredValue: 25000,
    });

    assert.deepEqual(quote, {
      available: false,
      reason: "rate_unavailable",
    });
    assert.equal(fetchCalls, 1);
    assert.match(
      warnings[0] ?? "",
      /Envia rejected the Inter Rapidísimo rate request/,
    );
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
