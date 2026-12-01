import {
  isColombiaDestination,
  normalizeColombiaDestination,
} from "@/lib/colombia-locations";

export type ShippingRate = {
  id: string;
  packageWeightGrams: number;
  destinationMunicipality: string;
  destinationDepartment: string;
  minWeightGrams: number;
  maxWeightGrams: number;
  cost: number;
  marginPercent: number;
  active: boolean;
};

export type ShippingSettings = {
  defaultGarmentWeightGrams: number;
  defaultPackageWeightGrams: number;
  fallbackBaseCost: number;
  marginPercent: number;
};

export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  defaultGarmentWeightGrams: 500,
  defaultPackageWeightGrams: 200,
  fallbackBaseCost: 20000,
  marginPercent: 20,
};

export const NATIONAL_SHIPPING_ESTIMATE_ID = "national-estimate";

export type ShippingLine = {
  productId: string;
  quantity: number;
};

export type ProductWeight = {
  id: string;
  weightGrams: number;
};

export type ShippingQuote =
  | {
      available: false;
      reason: "weight_not_configured" | "invalid_destination";
    }
  | {
      available: true;
      options: Array<{
        id: string;
        carrier: string;
        originMunicipality: "Medellín";
        originDepartment: "Antioquia";
        packageWeightGrams: number;
        shippingWeightGrams: number;
        shippingBaseCost: number;
        shippingMarginPercent: number;
        shippingFixedSurchargeCop?: number;
        shippingCost: number;
        provisional: boolean;
        provider?: "envia";
        service?: string;
      }>;
    };

export function quoteShipping({
  lines,
  products,
  rates,
  municipality,
  department,
  settings,
}: {
  lines: ShippingLine[];
  products: ProductWeight[];
  rates: ShippingRate[];
  municipality: string;
  department: string;
  settings: ShippingSettings;
}): ShippingQuote {
  const productsById = new Map(
    products.map((product) => [product.id, product]),
  );
  let productWeightGrams = 0;
  for (const line of lines) {
    const product = productsById.get(line.productId);
    if (!product) {
      return { available: false, reason: "weight_not_configured" };
    }
    const weightGrams =
      product.weightGrams > 0
        ? product.weightGrams
        : settings.defaultGarmentWeightGrams;
    productWeightGrams += weightGrams * line.quantity;
  }

  if (!Number.isSafeInteger(productWeightGrams) || productWeightGrams <= 0) {
    return { available: false, reason: "weight_not_configured" };
  }

  if (!isColombiaDestination(municipality, department)) {
    return { available: false, reason: "invalid_destination" };
  }
  const destination = normalizeColombiaDestination(municipality, department);
  const options = rates
    .filter((rate) => {
      const rateDestination = normalizeColombiaDestination(
        rate.destinationMunicipality,
        rate.destinationDepartment,
      );
      return (
        rate.active &&
        rateDestination.municipality === destination.municipality &&
        rateDestination.department === destination.department &&
        productWeightGrams + rate.packageWeightGrams >= rate.minWeightGrams &&
        productWeightGrams + rate.packageWeightGrams <= rate.maxWeightGrams
      );
    })
    .map((rate) => {
      const shippingCost = Math.ceil(
        rate.cost * (1 + settings.marginPercent / 100),
      );
      return {
        id: rate.id,
        carrier: "Inter Rapidísimo" as const,
        originMunicipality: "Medellín" as const,
        originDepartment: "Antioquia" as const,
        packageWeightGrams: rate.packageWeightGrams,
        shippingWeightGrams: productWeightGrams + rate.packageWeightGrams,
        shippingBaseCost: rate.cost,
        shippingMarginPercent: settings.marginPercent,
        shippingCost,
      };
    })
    .sort((first, second) => first.shippingCost - second.shippingCost);

  if (options.length) {
    return {
      available: true,
      options: options.map((option) => ({ ...option, provisional: false })),
    };
  }

  const packageWeightGrams = settings.defaultPackageWeightGrams;
  return {
    available: true,
    options: [
      {
        id: NATIONAL_SHIPPING_ESTIMATE_ID,
        carrier: "Inter Rapidísimo",
        originMunicipality: "Medellín",
        originDepartment: "Antioquia",
        packageWeightGrams,
        shippingWeightGrams: productWeightGrams + packageWeightGrams,
        shippingBaseCost: settings.fallbackBaseCost,
        shippingMarginPercent: settings.marginPercent,
        shippingCost: Math.ceil(
          settings.fallbackBaseCost * (1 + settings.marginPercent / 100),
        ),
        provisional: true,
      },
    ],
  };
}
