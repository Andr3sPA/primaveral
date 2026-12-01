import "server-only";
import { z } from "zod";
import {
  COLOMBIA_DEPARTMENTS,
  COLOMBIA_MUNICIPALITIES,
  normalizeColombiaDestination,
} from "@/lib/colombia-locations";
import {
  quoteShipping,
  type ProductWeight,
  type ShippingLine,
  type ShippingRate,
  type ShippingSettings,
} from "@/server/shipping/shipping";

export const ENVIA_PRICE_UPLIFT_DEFAULT = 40;
export const ENVIA_FIXED_SURCHARGE_COP_DEFAULT = 4000;
const ENVIA_FIXED_SURCHARGE_COP_MAX = 20000;
export const ENVIA_SHIPPING_RATE_ID_PREFIX = "envia:interrapidisimo:";

const responseSchema = z.object({
  data: z.array(
    z
      .object({
        carrier: z.string(),
        service: z.string().max(80),
        totalPrice: z.coerce.number().finite().positive(),
        currency: z.string().optional(),
      })
      .passthrough(),
  ),
});

export function isEnviaShippingRateId(id: string) {
  return /^envia:interrapidisimo:[a-z0-9_-]+$/.test(id);
}

export function parseEnviaShippingRates(
  value: unknown,
  shippingWeightGrams: number,
  packageWeightGrams: number,
  upliftPercent = ENVIA_PRICE_UPLIFT_DEFAULT,
  fixedSurchargeCop = ENVIA_FIXED_SURCHARGE_COP_DEFAULT,
) {
  const parsed = responseSchema.safeParse(value);
  if (!parsed.success) return [];

  return parsed.data.data.flatMap((rate) => {
    const carrierId = rate.carrier.toLowerCase().replace(/[^a-z0-9]/g, "");
    const serviceId = rate.service.toLowerCase();
    if (
      carrierId !== "interrapidisimo" ||
      !/^[a-z0-9_-]+$/.test(serviceId) ||
      (rate.currency && rate.currency.toUpperCase() !== "COP")
    ) {
      return [];
    }

    const shippingBaseCost = Math.ceil(rate.totalPrice);
    return [
      {
        id: `${ENVIA_SHIPPING_RATE_ID_PREFIX}${serviceId}`,
        carrier: "Inter Rapidísimo",
        service: rate.service,
        originMunicipality: "Medellín" as const,
        originDepartment: "Antioquia" as const,
        packageWeightGrams,
        shippingWeightGrams,
        shippingBaseCost,
        shippingMarginPercent: upliftPercent,
        shippingFixedSurchargeCop: fixedSurchargeCop,
        shippingCost:
          Math.ceil(shippingBaseCost * (1 + upliftPercent / 100)) +
          fixedSurchargeCop,
        provisional: false,
        provider: "envia" as const,
      },
    ];
  });
}

function readConfiguration() {
  const enabled = process.env.ENVIA_QUOTES_ENABLED === "true";
  const token = process.env.ENVIA_TOKEN?.trim();
  const originStreet = process.env.ENVIA_ORIGIN_STREET?.trim();
  const originPostalCode = process.env.ENVIA_ORIGIN_POSTAL_CODE?.trim();
  const originPhone = process.env.ENVIA_ORIGIN_PHONE?.trim();
  const configuredUplift = Number(process.env.ENVIA_PRICE_UPLIFT_PERCENT);
  const upliftPercent = Number.isInteger(configuredUplift)
    ? configuredUplift
    : ENVIA_PRICE_UPLIFT_DEFAULT;
  const configuredSurcharge = process.env.ENVIA_FIXED_SURCHARGE_COP;
  const fixedSurchargeCop =
    configuredSurcharge === undefined
      ? ENVIA_FIXED_SURCHARGE_COP_DEFAULT
      : configuredSurcharge.trim()
        ? Number(configuredSurcharge)
        : Number.NaN;

  if (
    !enabled ||
    !token ||
    !originStreet ||
    !originPostalCode ||
    !/^\d{6}$/.test(originPostalCode) ||
    !originPhone ||
    upliftPercent < 30 ||
    upliftPercent > 40 ||
    !Number.isInteger(fixedSurchargeCop) ||
    fixedSurchargeCop < 0 ||
    fixedSurchargeCop > ENVIA_FIXED_SURCHARGE_COP_MAX
  ) {
    return null;
  }

  return {
    token,
    originStreet,
    originPostalCode,
    originPhone,
    upliftPercent,
    fixedSurchargeCop,
  };
}

function getDestinationCodes(municipalityName: string, departmentName: string) {
  const destination = normalizeColombiaDestination(
    municipalityName,
    departmentName,
  );
  const municipality = COLOMBIA_MUNICIPALITIES.find((entry) => {
    const normalized = normalizeColombiaDestination(
      entry.name,
      entry.departmentName,
    );
    return (
      normalized.municipality === destination.municipality &&
      normalized.department === destination.department
    );
  });
  if (!municipality) return null;

  const department = COLOMBIA_DEPARTMENTS.find(
    (entry) => entry.id === municipality.departmentId,
  );
  const municipalityCode = municipality.id.slice(2);
  const departmentCode = department?.id.slice(2);
  if (
    !/^\d{5}$/.test(municipalityCode) ||
    !/^\d{2}$/.test(departmentCode ?? "")
  ) {
    return null;
  }

  return {
    city: `${municipalityCode}000`,
    state: departmentCode,
  };
}

async function requestEnviaRates({
  address,
  municipality,
  department,
  postalCode,
  shippingWeightGrams,
  packageWeightGrams,
  upliftPercent,
  fixedSurchargeCop,
  token,
  originStreet,
  originPostalCode,
  originPhone,
}: {
  address: string;
  municipality: string;
  department: string;
  postalCode: string;
  shippingWeightGrams: number;
  packageWeightGrams: number;
  upliftPercent: number;
  fixedSurchargeCop: number;
  token: string;
  originStreet: string;
  originPostalCode: string;
  originPhone: string;
}) {
  const destinationCodes = getDestinationCodes(municipality, department);
  if (!destinationCodes) return [];

  try {
    const response = await fetch("https://api.envia.com/ship/rate/", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        origin: {
          name: "Primaveral",
          phone: originPhone,
          street: originStreet,
          city: "05001000",
          state: "05",
          country: "CO",
          postalCode: originPostalCode,
        },
        destination: {
          name: "Cotización",
          phone: "0000000000",
          street: address,
          city: destinationCodes.city,
          state: destinationCodes.state,
          country: "CO",
          postalCode,
        },
        packages: [
          {
            type: "box",
            content: "Textiles",
            amount: 1,
            declaredValue: 1,
            weight: Math.max(0.01, shippingWeightGrams / 1000),
            weightUnit: "KG",
            lengthUnit: "CM",
            dimensions: { length: 30, width: 20, height: 10 },
          },
        ],
        shipment: { type: 1, carrier: "interrapidisimo" },
        settings: { currency: "COP" },
      }),
    });

    if (!response.ok) throw new Error("Envia returned a non-success status.");
    const rates = parseEnviaShippingRates(
      await response.json(),
      shippingWeightGrams,
      packageWeightGrams,
      upliftPercent,
      fixedSurchargeCop,
    );
    if (!rates.length) {
      console.warn(
        "Envia returned no usable Inter Rapidísimo rates; using configured shipping estimates.",
      );
    }
    return rates;
  } catch {
    console.warn(
      "Envia quote request failed; using configured shipping estimates.",
    );
    return [];
  }
}

export async function quoteShippingWithEnvia({
  lines,
  products,
  rates,
  municipality,
  department,
  settings,
  address,
  postalCode,
}: {
  lines: ShippingLine[];
  products: ProductWeight[];
  rates: ShippingRate[];
  municipality: string;
  department: string;
  settings: ShippingSettings;
  address?: string;
  postalCode?: string;
}) {
  const configuredQuote = quoteShipping({
    lines,
    products,
    rates,
    municipality,
    department,
    settings,
  });
  const configuration = readConfiguration();
  if (
    !configuredQuote.available ||
    !configuration ||
    !address ||
    address.trim().length < 8 ||
    !postalCode ||
    !/^\d{6}$/.test(postalCode)
  ) {
    return configuredQuote;
  }

  const weightQuote = quoteShipping({
    lines,
    products,
    rates: [],
    municipality,
    department,
    settings,
  });
  if (!weightQuote.available) return configuredQuote;
  const weight = weightQuote.options[0];
  if (!weight) return configuredQuote;

  const enviaRates = await requestEnviaRates({
    ...configuration,
    address: address.trim(),
    municipality,
    department,
    postalCode,
    shippingWeightGrams: weight.shippingWeightGrams,
    packageWeightGrams: weight.packageWeightGrams,
  });

  return enviaRates.length
    ? { available: true as const, options: enviaRates }
    : configuredQuote;
}
