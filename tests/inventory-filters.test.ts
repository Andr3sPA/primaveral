import assert from "node:assert/strict";
import test from "node:test";
import {
  filterInventoryProducts,
  type InventoryFilterProduct,
  type InventoryFilters,
} from "../src/lib/inventory-filters";

const products = [
  {
    id: "blue-blouse",
    name: "Blusa bordada azul",
    productGroup: "BORDADOS",
    embroiderySubgroup: "BLUSAS",
    available: true,
    stock: 3,
    fulfillmentType: "READY_TO_SHIP",
    currency: "$",
    price: 80000,
  },
  {
    id: "pink-blouse",
    name: "Blusa rosada",
    productGroup: "BORDADOS",
    embroiderySubgroup: "BLUSAS",
    available: false,
    stock: 0,
    fulfillmentType: "SOURCED_TO_ORDER",
    currency: "$",
    price: 100000,
  },
  {
    id: "blue-dress",
    name: "Vestido azul",
    productGroup: "BORDADOS",
    embroiderySubgroup: "VESTIDOS",
    available: true,
    stock: 2,
    fulfillmentType: "SOURCED_TO_ORDER",
    currency: "$",
    price: 120000,
  },
  {
    id: "girls-dress",
    name: "Vestido para niñas",
    productGroup: "BORDADOS",
    embroiderySubgroup: "NINAS",
    available: true,
    stock: 1,
    fulfillmentType: "READY_TO_SHIP",
    currency: "$",
    price: 90000,
  },
];

const noFilters: InventoryFilters = {
  query: "",
  productGroup: "",
  embroiderySubgroup: "",
  availability: "all",
  stock: "all",
  fulfillmentType: "",
  currency: "",
  minPrice: null,
  maxPrice: null,
};

void test("inventory filters combine name, category, availability, stock, delivery, and price", () => {
  const filtered = filterInventoryProducts(products, {
    ...noFilters,
    query: "BORDADA",
    productGroup: "BORDADOS",
    embroiderySubgroup: "BLUSAS",
    availability: "available",
    stock: "in-stock",
    fulfillmentType: "READY_TO_SHIP",
    currency: "$",
    minPrice: 70000,
    maxPrice: 90000,
  });

  assert.deepEqual(
    filtered.map((product) => product.id),
    ["blue-blouse"],
  );
});

void test("inventory name search ignores accents and stock filters distinguish zero from positive stock", () => {
  assert.deepEqual(
    filterInventoryProducts(products, {
      ...noFilters,
      query: "ninas",
    }).map((product) => product.id),
    ["girls-dress"],
  );
  assert.deepEqual(
    filterInventoryProducts(products, {
      ...noFilters,
      query: "vestido",
      stock: "in-stock",
    }).map((product) => product.id),
    ["blue-dress", "girls-dress"],
  );
  assert.deepEqual(
    filterInventoryProducts(products, {
      ...noFilters,
      stock: "out-of-stock",
    }).map((product) => product.id),
    ["pink-blouse"],
  );
});

void test("inventory filters tolerate missing optional values", () => {
  const legacyProduct: InventoryFilterProduct = { name: "Prenda antigua" };

  assert.deepEqual(filterInventoryProducts([legacyProduct], noFilters), [
    legacyProduct,
  ]);
  assert.deepEqual(
    filterInventoryProducts([legacyProduct], {
      ...noFilters,
      availability: "available",
    }),
    [],
  );
});
