import "server-only";
import { z } from "zod";
import {
  COLOMBIA_DEPARTMENTS,
  COLOMBIA_MUNICIPALITIES,
  normalizeColombiaDestination,
} from "@/lib/colombia-locations";
import {
  calculateProductWeightGrams,
  quoteShipping,
  type ProductWeight,
  type ShippingLine,
  type ShippingQuote,
  type ShippingRate,
  type ShippingSettings,
} from "@/server/shipping/shipping";

export const ENVIA_SHIPPING_RATE_ID_PREFIX = "envia:interrapidisimo:";
export const ENVIA_QUOTE_SAFETY_BUFFER_COP = 2000;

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

const ENVIA_DEPARTMENT_CODES: Record<string, string> = {
  "05": "AN",
  "08": "AT",
  "11": "DC",
  "13": "BL",
  "15": "BY",
  "17": "CL",
  "18": "CA",
  "19": "CU",
  "20": "CE",
  "23": "CO",
  "25": "CN",
  "27": "CH",
  "41": "HU",
  "44": "LG",
  "47": "MA",
  "50": "ME",
  "52": "NA",
  "54": "NS",
  "63": "QU",
  "66": "RI",
  "68": "SN",
  "70": "SU",
  "73": "TO",
  "76": "VC",
  "81": "AR",
  "85": "CS",
  "86": "PU",
  "88": "SA",
  "91": "AM",
  "94": "GU",
  "95": "GA",
  "97": "VA",
  "99": "VI",
};

export function isEnviaShippingRateId(id: string) {
  return /^envia:interrapidisimo:[a-z0-9_-]+$/.test(id);
}

export function parseEnviaShippingRates(
  value: unknown,
  shippingWeightGrams: number,
  packageWeightGrams: number,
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
    const shippingFixedSurchargeCop = ENVIA_QUOTE_SAFETY_BUFFER_COP;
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
        shippingMarginPercent: 0,
        shippingFixedSurchargeCop,
        shippingCost: shippingBaseCost + shippingFixedSurchargeCop,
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

  if (
    !enabled ||
    !token ||
    !originStreet ||
    !originPostalCode ||
    !/^\d{6}$/.test(originPostalCode) ||
    !originPhone
  ) {
    return null;
  }

  return {
    token,
    originStreet,
    originPostalCode,
    originPhone,
  };
}

export function getEnviaDestinationCodes(
  municipalityName: string,
  departmentName: string,
) {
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
  const departmentCode = ENVIA_DEPARTMENT_CODES[department?.id.slice(2) ?? ""];
  if (!/^\d{5}$/.test(municipalityCode) || !departmentCode) {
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
  declaredValue,
  shippingWeightGrams,
  packageWeightGrams,
  token,
  originStreet,
  originPostalCode,
  originPhone,
}: {
  address: string;
  municipality: string;
  department: string;
  postalCode: string;
  declaredValue: number;
  shippingWeightGrams: number;
  packageWeightGrams: number;
  token: string;
  originStreet: string;
  originPostalCode: string;
  originPhone: string;
}) {
  const destinationCodes = getEnviaDestinationCodes(municipality, department);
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
          state: "AN",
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
          postalCode: postalCode || "000",
        },
        packages: [
          {
            type: "box",
            content: "Textiles",
            amount: 1,
            declaredValue,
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
    const responseBody: unknown = await response.json();
    if (
      typeof responseBody === "object" &&
      responseBody !== null &&
      "meta" in responseBody &&
      responseBody.meta === "error"
    ) {
      console.warn("Envia rejected the Inter Rapidísimo rate request.");
      return [];
    }
    const rates = parseEnviaShippingRates(
      responseBody,
      shippingWeightGrams,
      packageWeightGrams,
    );
    if (!rates.length) {
      console.warn(
        "Envia returned no usable Inter Rapidísimo rates; no Envia price is available.",
      );
    }
    return rates;
  } catch {
    console.warn("Envia quote request failed; no Envia price is available.");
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
  declaredValue,
}: {
  lines: ShippingLine[];
  products: ProductWeight[];
  rates: ShippingRate[];
  municipality: string;
  department: string;
  settings: ShippingSettings;
  address?: string;
  postalCode?: string;
  declaredValue: number;
}): Promise<ShippingQuote> {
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
    !configuredQuote.available &&
    configuredQuote.reason !== "rate_unavailable"
  ) {
    return configuredQuote;
  }

  if (!configuration) {
    return configuredQuote.available
      ? configuredQuote
      : { available: false, reason: "quote_provider_not_configured" };
  }

  if (!address || address.trim().length < 8) {
    return configuredQuote.available
      ? configuredQuote
      : { available: false, reason: "quote_details_required" };
  }

  if (!Number.isSafeInteger(declaredValue) || declaredValue < 0) {
    return configuredQuote;
  }

  const productWeightGrams = calculateProductWeightGrams({
    lines,
    products,
    settings,
  });
  if (productWeightGrams === null) return configuredQuote;
  const shippingWeightGrams =
    productWeightGrams + settings.defaultPackageWeightGrams;
  if (!Number.isSafeInteger(shippingWeightGrams)) return configuredQuote;

  const enviaRates = await requestEnviaRates({
    ...configuration,
    address: address.trim(),
    municipality,
    department,
    postalCode: postalCode && /^\d{6}$/.test(postalCode) ? postalCode : "000",
    declaredValue,
    shippingWeightGrams,
    packageWeightGrams: settings.defaultPackageWeightGrams,
  });

  return enviaRates.length
    ? { available: true as const, options: enviaRates }
    : configuredQuote;
}
