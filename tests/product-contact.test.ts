import assert from "node:assert/strict";
import test from "node:test";
import {
  createAvailabilityWhatsAppUrl,
  createOrderSupportWhatsAppUrl,
  createProductInquiryWhatsAppUrl,
  createShippingQuoteSupportWhatsAppUrl,
} from "../src/lib/social-links";
import { getProductImages } from "../src/lib/product-images";
import {
  filterCatalogProducts,
  getCatalogFilterOptions,
  type CatalogFilters,
} from "../src/lib/catalog-filters";

test("availability contact link includes the product and selected variants", () => {
  const url = new URL(
    createAvailabilityWhatsAppUrl({
      productName: "Blusa bordada",
      productUrl: "https://primaveral.example/menu/product-1",
      size: "M",
      color: "Azul",
    }),
  );

  assert.equal(
    url.origin + url.pathname,
    "https://api.whatsapp.com/message/L4SSJI6CVEXJL1",
  );
  assert.match(url.searchParams.get("text") ?? "", /Blusa bordada/);
  assert.match(url.searchParams.get("text") ?? "", /Talla: M/);
  assert.match(url.searchParams.get("text") ?? "", /Color: Azul/);
  assert.match(
    url.searchParams.get("text") ?? "",
    /https:\/\/primaveral\.example\/menu\/product-1/,
  );
});

test("availability contact link includes product details when no variants apply", () => {
  const url = new URL(
    createAvailabilityWhatsAppUrl({
      productName: "Bolso",
      productUrl: "https://primaveral.example/menu/product-2",
    }),
  );

  assert.match(url.searchParams.get("text") ?? "", /Bolso/);
  assert.doesNotMatch(url.searchParams.get("text") ?? "", /Talla:|Color:/);
});

test("product price inquiry opens the existing WhatsApp chat with the exact product", () => {
  const productName = "Vestido Ñandú & Sol";
  const productUrl = "https://primaveral.example/menu/product-3";
  const url = new URL(
    createProductInquiryWhatsAppUrl({ productName, productUrl }),
  );

  assert.equal(
    url.origin + url.pathname,
    "https://api.whatsapp.com/message/L4SSJI6CVEXJL1",
  );
  assert.equal(
    url.searchParams.get("text"),
    `Hola, quisiera consultar el precio y la disponibilidad de ${productName}.\nProducto: ${productUrl}`,
  );
  assert.match(url.search, /%C3%91/);
  assert.match(url.search, /%2Fmenu%2Fproduct-3/);
});

test("order support link shares useful order context through the existing WhatsApp chat", () => {
  const url = new URL(
    createOrderSupportWhatsAppUrl({
      orderId: "order-123",
      createdAt: new Date("2026-06-03T12:00:00.000Z"),
      status: "En preparación",
      items: [
        { name: "Blusa bordada", quantity: 2 },
        { name: "Bolso", quantity: 1 },
      ],
      total: "$ 180.000",
    }),
  );
  const message = url.searchParams.get("text") ?? "";

  assert.equal(
    url.origin + url.pathname,
    "https://api.whatsapp.com/message/L4SSJI6CVEXJL1",
  );
  assert.match(message, /Pedido: #order-123/);
  assert.match(message, /Estado: En preparación/);
  assert.match(message, /Blusa bordada \(cantidad: 2\)/);
  assert.match(message, /Bolso \(cantidad: 1\)/);
  assert.match(message, /Total: \$ 180\.000/);
  assert.match(message, /¿Me pueden ayudar, por favor\?/);
  assert.doesNotMatch(message, /reembolso|devolución/i);
});

test("shipping quote support link shares the selected destination through WhatsApp", () => {
  const url = new URL(
    createShippingQuoteSupportWhatsAppUrl({
      municipality: "Bogotá\nOtra instrucción",
      department: "Bogotá D.C.",
    }),
  );
  const message = url.searchParams.get("text") ?? "";

  assert.equal(
    url.origin + url.pathname,
    "https://api.whatsapp.com/message/L4SSJI6CVEXJL1",
  );
  assert.match(message, /no pude calcular el costo de envío/i);
  assert.match(message, /Municipio: Bogotá Otra instrucción\nDepartamento:/);
  assert.match(message, /Departamento: Bogotá D\.C\.\n/);
  assert.match(message, /confirmar el valor antes de pagar/);
});

test("product gallery keeps old single-image products compatible", () => {
  assert.deepEqual(getProductImages("https://example.com/primary.jpg", []), [
    "https://example.com/primary.jpg",
  ]);
  assert.deepEqual(
    getProductImages("https://example.com/old-primary.jpg", [
      "https://example.com/front.jpg",
      "https://example.com/back.jpg",
    ]),
    ["https://example.com/front.jpg", "https://example.com/back.jpg"],
  );
  assert.deepEqual(getProductImages(null, []), []);
});

test("catalog filters combine types with AND and selections within a type with OR", () => {
  const products = [
    {
      id: "blue-blouse",
      name: "Blusa azul",
      productGroup: "BORDADOS",
      embroiderySubgroup: "BLUSAS",
      available: true,
      stock: 3,
      sizes: ["S", "M"],
      colors: ["Azul"],
      price: 80000,
      fulfillmentType: "READY_TO_SHIP",
    },
    {
      id: "pink-blouse",
      name: "Blusa rosada",
      productGroup: "BORDADOS",
      embroiderySubgroup: "BLUSAS",
      available: true,
      stock: 1,
      sizes: ["M"],
      colors: ["Rosado"],
      price: 100000,
      fulfillmentType: "SOURCED_TO_ORDER",
    },
    {
      id: "unavailable-dress",
      name: "Vestido azul",
      productGroup: "BORDADOS",
      embroiderySubgroup: "VESTIDOS",
      available: true,
      stock: 0,
      sizes: ["L"],
      colors: ["Azul"],
      price: 120000,
      fulfillmentType: "READY_TO_SHIP",
    },
  ];
  const filters: CatalogFilters = {
    query: "blusa",
    groups: ["BORDADOS"],
    subgroups: ["BLUSAS"],
    availability: ["available"],
    sizes: ["S", "M"],
    colors: ["Azul", "Rosado"],
    fulfillmentTypes: ["READY_TO_SHIP", "SOURCED_TO_ORDER"],
    minPrice: 80000,
    maxPrice: 100000,
  };

  assert.deepEqual(
    filterCatalogProducts(products, filters).map((product) => product.id),
    ["blue-blouse", "pink-blouse"],
  );
  assert.deepEqual(
    filterCatalogProducts(products, { ...filters, colors: ["Verde"] }),
    [],
  );
});

test("catalog filter options use loaded product data and tolerate missing legacy fields", () => {
  const options = getCatalogFilterOptions([
    {
      name: "Prenda",
      productGroup: "BORDADOS",
      available: true,
      stock: 1,
      sizes: ["M", "S", "M"],
      colors: ["Azul"],
      price: 50000,
    },
    { name: "Producto antiguo", price: 90000 },
  ]);

  assert.deepEqual(options.sizes, ["M", "S"]);
  assert.deepEqual(options.colors, ["Azul"]);
  assert.deepEqual(options.groups, ["BORDADOS"]);
  assert.deepEqual(options.fulfillmentTypes, ["READY_TO_SHIP"]);
  assert.deepEqual(options.availability, ["available", "unavailable"]);
  assert.equal(options.minPrice, 50000);
  assert.equal(options.maxPrice, 90000);
  assert.deepEqual(
    filterCatalogProducts([{ name: "Producto antiguo", price: 90000 }], {
      query: "",
      groups: [],
      subgroups: [],
      availability: ["available"],
      sizes: [],
      colors: [],
      fulfillmentTypes: [],
      minPrice: null,
      maxPrice: null,
    }),
    [],
  );
});
