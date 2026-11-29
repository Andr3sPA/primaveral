import { normalizeSearchText } from "./normalize-search-text.js";

export type InventoryAvailabilityFilter = "all" | "available" | "unavailable";
export type InventoryStockFilter = "all" | "in-stock" | "out-of-stock";

export type InventoryFilterProduct = {
  name: string;
  productGroup?: string | null;
  embroiderySubgroup?: string | null;
  available?: boolean | null;
  stock?: number | null;
  fulfillmentType?: string | null;
  currency?: string | null;
  price?: number | null;
};

export type InventoryFilters = {
  query: string;
  productGroup: string;
  embroiderySubgroup: string;
  availability: InventoryAvailabilityFilter;
  stock: InventoryStockFilter;
  fulfillmentType: string;
  currency: string;
  minPrice: number | null;
  maxPrice: number | null;
};

export function filterInventoryProducts<T extends InventoryFilterProduct>(
  products: T[],
  filters: InventoryFilters,
) {
  const query = normalizeSearchText(filters.query.trim());

  return products.filter((product) => {
    const price = product.price;

    return (
      (!query || normalizeSearchText(product.name).includes(query)) &&
      (!filters.productGroup ||
        product.productGroup === filters.productGroup) &&
      (!filters.embroiderySubgroup ||
        product.embroiderySubgroup === filters.embroiderySubgroup) &&
      (filters.availability === "all" ||
        (filters.availability === "available" && product.available === true) ||
        (filters.availability === "unavailable" &&
          product.available === false)) &&
      (filters.stock === "all" ||
        (filters.stock === "in-stock" &&
          typeof product.stock === "number" &&
          product.stock > 0) ||
        (filters.stock === "out-of-stock" && product.stock === 0)) &&
      (!filters.fulfillmentType ||
        product.fulfillmentType === filters.fulfillmentType) &&
      (!filters.currency || product.currency === filters.currency) &&
      (filters.minPrice === null ||
        (typeof price === "number" && price >= filters.minPrice)) &&
      (filters.maxPrice === null ||
        (typeof price === "number" && price <= filters.maxPrice))
    );
  });
}
