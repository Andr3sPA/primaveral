"use client";

import Link from "next/link";
import Image from "next/image";
import { PackagePlus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/trpc/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  EMBROIDERY_SUBGROUPS,
  getProductCategoryLabel,
  PRODUCT_GROUPS,
} from "@/lib/product-categories";
import {
  filterInventoryProducts,
  type InventoryAvailabilityFilter,
  type InventoryFilters,
  type InventoryStockFilter,
} from "@/lib/inventory-filters";
import EditMenuItemDialog from "@/components/InventoryTable/EditMenuItemDialog";
import { useMemo, useState } from "react";

export default function InventoryPage() {
  const [filters, setFilters] = useState<InventoryFilters>({
    query: "",
    productGroup: "",
    embroiderySubgroup: "",
    availability: "all",
    stock: "all",
    fulfillmentType: "",
    currency: "",
    minPrice: null,
    maxPrice: null,
  });
  const utils = api.useUtils();
  const products = api.menu.getMenuItems.useQuery();
  const inventory = useMemo(() => products.data ?? [], [products.data]);
  const filteredProducts = useMemo(
    () => filterInventoryProducts(inventory, filters),
    [filters, inventory],
  );
  const currencies = useMemo(
    () =>
      [...new Set(inventory.map((product) => product.currency))].sort(
        (left, right) => left.localeCompare(right, "es"),
      ),
    [inventory],
  );
  const activeFiltersCount =
    Number(filters.query.trim() !== "") +
    Number(filters.productGroup !== "") +
    Number(filters.embroiderySubgroup !== "") +
    Number(filters.availability !== "all") +
    Number(filters.stock !== "all") +
    Number(filters.fulfillmentType !== "") +
    Number(filters.currency !== "") +
    Number(filters.minPrice !== null) +
    Number(filters.maxPrice !== null);
  const updateFilter = <K extends keyof InventoryFilters>(
    key: K,
    value: InventoryFilters[K],
  ) => setFilters((current) => ({ ...current, [key]: value }));
  const clearFilters = () =>
    setFilters({
      query: "",
      productGroup: "",
      embroiderySubgroup: "",
      availability: "all",
      stock: "all",
      fulfillmentType: "",
      currency: "",
      minPrice: null,
      maxPrice: null,
    });
  const toggle = api.menu.toggleAvailability.useMutation({
    onSuccess: () => void utils.menu.getMenuItems.invalidate(),
    onError: (error) => toast.error(error.message),
  });
  const updateStock = api.menu.updateStock.useMutation({
    onSuccess: () => {
      toast.success("Stock actualizado");
      void utils.menu.getMenuItems.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const remove = api.menu.deleteMenuItem.useMutation({
    onSuccess: (result) => {
      toast.success(
        result.status === "archived"
          ? "La prenda tiene pedidos asociados y se ocultó para conservar su historial."
          : "Producto eliminado",
      );
      void utils.menu.getMenuItems.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
      <div className="flex flex-col gap-5 border-b border-stone-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm tracking-[0.2em] text-stone-500 uppercase">
            Administración
          </p>
          <h1 className="mt-2 text-3xl font-medium">Inventario</h1>
          <p className="mt-2 text-stone-500">
            Controla disponibilidad y unidades de cada prenda.
          </p>
        </div>
        <Button asChild className="w-full rounded-full sm:w-auto">
          <Link href="/menu/register">
            <PackagePlus className="mr-2 h-4 w-4" /> Nuevo producto
          </Link>
        </Button>
      </div>

      {products.isLoading ? (
        <div className="mt-8 grid gap-4">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-24 animate-pulse rounded-2xl bg-stone-100"
            />
          ))}
        </div>
      ) : products.error ? (
        <p className="mt-8 rounded-2xl bg-red-50 p-5 text-red-700">
          {products.error.message}
        </p>
      ) : (
        <>
          <section
            aria-label="Filtros del inventario"
            className="mt-6 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-medium">Filtrar productos</h2>
                <p className="mt-1 text-sm text-stone-500">
                  Combina criterios para encontrar una prenda.
                </p>
              </div>
              {activeFiltersCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-10 rounded-full"
                  onClick={clearFilters}
                >
                  Limpiar filtros ({activeFiltersCount})
                </Button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">
                Buscar por nombre
                <Input
                  type="search"
                  value={filters.query}
                  onChange={(event) =>
                    updateFilter("query", event.target.value)
                  }
                  placeholder="Ej. blusa bordada"
                  className="h-11"
                />
              </label>
              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">
                Grupo
                <select
                  value={filters.productGroup}
                  onChange={(event) =>
                    updateFilter("productGroup", event.target.value)
                  }
                  className="h-11 w-full rounded-md border border-stone-300 bg-white px-3 text-sm font-normal"
                >
                  <option value="">Todos los grupos</option>
                  {PRODUCT_GROUPS.map((group) => (
                    <option key={group.value} value={group.value}>
                      {group.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">
                Subgrupo
                <select
                  value={filters.embroiderySubgroup}
                  onChange={(event) =>
                    updateFilter("embroiderySubgroup", event.target.value)
                  }
                  className="h-11 w-full rounded-md border border-stone-300 bg-white px-3 text-sm font-normal"
                >
                  <option value="">Todos los subgrupos</option>
                  {EMBROIDERY_SUBGROUPS.map((subgroup) => (
                    <option key={subgroup.value} value={subgroup.value}>
                      {subgroup.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">
                Disponibilidad
                <select
                  value={filters.availability}
                  onChange={(event) =>
                    updateFilter(
                      "availability",
                      event.target.value as InventoryAvailabilityFilter,
                    )
                  }
                  className="h-11 w-full rounded-md border border-stone-300 bg-white px-3 text-sm font-normal"
                >
                  <option value="all">Todos los estados</option>
                  <option value="available">Disponible</option>
                  <option value="unavailable">Oculto</option>
                </select>
              </label>
              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">
                Stock
                <select
                  value={filters.stock}
                  onChange={(event) =>
                    updateFilter(
                      "stock",
                      event.target.value as InventoryStockFilter,
                    )
                  }
                  className="h-11 w-full rounded-md border border-stone-300 bg-white px-3 text-sm font-normal"
                >
                  <option value="all">Cualquier stock</option>
                  <option value="in-stock">Con unidades</option>
                  <option value="out-of-stock">Sin unidades</option>
                </select>
              </label>
              <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">
                Modalidad de entrega
                <select
                  value={filters.fulfillmentType}
                  onChange={(event) =>
                    updateFilter("fulfillmentType", event.target.value)
                  }
                  className="h-11 w-full rounded-md border border-stone-300 bg-white px-3 text-sm font-normal"
                >
                  <option value="">Todas las modalidades</option>
                  <option value="READY_TO_SHIP">Lista para preparar</option>
                  <option value="SOURCED_TO_ORDER">Por encargo</option>
                </select>
              </label>
              {currencies.length > 1 && (
                <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">
                  Moneda
                  <select
                    value={filters.currency}
                    onChange={(event) =>
                      updateFilter("currency", event.target.value)
                    }
                    className="h-11 w-full rounded-md border border-stone-300 bg-white px-3 text-sm font-normal"
                  >
                    <option value="">Todas las monedas</option>
                    {currencies.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <fieldset className="min-w-0">
                <legend className="mb-1.5 text-sm font-medium text-stone-700">
                  Rango de precio
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block min-w-0 space-y-1.5 text-sm text-stone-600">
                    Desde
                    <Input
                      type="number"
                      min={0}
                      value={filters.minPrice ?? ""}
                      onChange={(event) =>
                        updateFilter(
                          "minPrice",
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        )
                      }
                      aria-label="Precio mínimo"
                      className="h-11"
                    />
                  </label>
                  <label className="block min-w-0 space-y-1.5 text-sm text-stone-600">
                    Hasta
                    <Input
                      type="number"
                      min={0}
                      value={filters.maxPrice ?? ""}
                      onChange={(event) =>
                        updateFilter(
                          "maxPrice",
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        )
                      }
                      aria-label="Precio máximo"
                      className="h-11"
                    />
                  </label>
                </div>
              </fieldset>
            </div>
          </section>
          <p className="mt-5 text-sm text-stone-500" aria-live="polite">
            Mostrando {filteredProducts.length} de {inventory.length} productos
          </p>
          {filteredProducts.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-600">
              {inventory.length === 0
                ? "Aún no hay productos en el inventario."
                : "No encontramos productos con esos filtros."}
            </p>
          ) : (
            <div className="mt-4 grid gap-4">
              {filteredProducts.map((product) => (
                <Card key={product.id} className="border-stone-200 shadow-none">
                  <CardContent className="flex flex-col gap-5 p-4 sm:p-5 md:flex-row md:items-center">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                      {product.image && (
                        <Image
                          src={product.image}
                          alt=""
                          width={80}
                          height={80}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <EditMenuItemDialog
                        menuItem={product}
                        trigger={
                          <button
                            type="button"
                            className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-md px-2 text-left text-base font-semibold text-[#48235c] hover:bg-[#f5eaf4] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#684281]"
                            aria-label={`Editar ${product.name}`}
                          >
                            <span>Editar {product.name}</span>
                            <Pencil
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                          </button>
                        }
                      />
                      <p className="mt-1 text-sm text-stone-500">
                        {getProductCategoryLabel(
                          product.productGroup,
                          product.embroiderySubgroup,
                        )}{" "}
                        ·{" "}
                        {product.price === null
                          ? "Precio por consultar"
                          : `${product.currency}${product.price.toFixed(2)}`}
                      </p>
                      <button
                        className={`mt-3 rounded-full px-3 py-1 text-xs font-medium ${product.available ? "bg-emerald-100 text-emerald-700" : "bg-stone-100 text-stone-500"}`}
                        onClick={() =>
                          toggle.mutate({
                            id: product.id,
                            available: !product.available,
                          })
                        }
                      >
                        {product.available ? "Disponible" : "Oculto"}
                      </button>
                    </div>
                    <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">
                      <label className="text-sm text-stone-500">Stock</label>
                      <Input
                        type="number"
                        min={0}
                        defaultValue={product.stock}
                        className="w-24"
                        onBlur={(event) => {
                          const stock = Number(event.target.value);
                          if (
                            Number.isInteger(stock) &&
                            stock >= 0 &&
                            stock !== product.stock
                          )
                            updateStock.mutate({ id: product.id, stock });
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="ml-auto min-h-10 min-w-10 text-stone-400 hover:text-red-600 md:ml-0"
                        onClick={() => {
                          if (window.confirm(`¿Eliminar ${product.name}?`))
                            remove.mutate(product.id);
                        }}
                        aria-label={`Eliminar ${product.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
