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
      reason: "weight_not_configured" | "no_rate";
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
        shippingCost: number;
      }>;
    };

export function normalizeLocation(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLocaleLowerCase("es-CO");
}

export function quoteShipping({
  lines,
  products,
  rates,
  municipality,
  department,
}: {
  lines: ShippingLine[];
  products: ProductWeight[];
  rates: ShippingRate[];
  municipality: string;
  department: string;
}): ShippingQuote {
  const productsById = new Map(products.map((product) => [product.id, product]));
  let productWeightGrams = 0;
  for (const line of lines) {
    const product = productsById.get(line.productId);
    if (!product || product.weightGrams <= 0) {
      return { available: false, reason: "weight_not_configured" };
    }
    productWeightGrams += product.weightGrams * line.quantity;
  }

  if (!Number.isSafeInteger(productWeightGrams) || productWeightGrams <= 0) {
    return { available: false, reason: "weight_not_configured" };
  }

  const destinationMunicipality = normalizeLocation(municipality);
  const destinationDepartment = normalizeLocation(department);
  const options = rates
    .filter(
      (rate) =>
        rate.active &&
        normalizeLocation(rate.destinationMunicipality) ===
          destinationMunicipality &&
        normalizeLocation(rate.destinationDepartment) ===
          destinationDepartment &&
        productWeightGrams + rate.packageWeightGrams >= rate.minWeightGrams &&
        productWeightGrams + rate.packageWeightGrams <= rate.maxWeightGrams,
    )
    .map((rate) => {
      const shippingCost = Math.ceil(
        rate.cost * (1 + rate.marginPercent / 100),
      );
      return {
        id: rate.id,
        carrier: "Inter Rapidísimo" as const,
        originMunicipality: "Medellín" as const,
        originDepartment: "Antioquia" as const,
        packageWeightGrams: rate.packageWeightGrams,
        shippingWeightGrams: productWeightGrams + rate.packageWeightGrams,
        shippingBaseCost: rate.cost,
        shippingMarginPercent: rate.marginPercent,
        shippingCost,
      };
    })
    .sort((first, second) => first.shippingCost - second.shippingCost);

  return options.length
    ? { available: true, options }
    : { available: false, reason: "no_rate" };
}
