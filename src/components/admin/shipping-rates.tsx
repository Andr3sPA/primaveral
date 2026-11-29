"use client";

import * as React from "react";
import { toast } from "sonner";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { formatCOP } from "@/lib/format-currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ShippingRate = RouterOutputs["shipping"]["getRates"][number];
type RateFields = Omit<ShippingRate, "id" | "createdAt" | "updatedAt">;

const emptyRate: RateFields = {
  destinationMunicipality: "",
  destinationDepartment: "",
  packageWeightGrams: 0,
  minWeightGrams: 1,
  maxWeightGrams: 1,
  cost: 0,
  marginPercent: 20,
  active: true,
};

function toFields(rate: ShippingRate): RateFields {
  return {
    destinationMunicipality: rate.destinationMunicipality,
    destinationDepartment: rate.destinationDepartment,
    packageWeightGrams: rate.packageWeightGrams,
    minWeightGrams: rate.minWeightGrams,
    maxWeightGrams: rate.maxWeightGrams,
    cost: rate.cost,
    marginPercent: rate.marginPercent,
    active: rate.active,
  };
}

function RateForm({
  initialValue,
  submitLabel,
  saving,
  onSubmit,
}: {
  initialValue: RateFields;
  submitLabel: string;
  saving: boolean;
  onSubmit: (value: RateFields) => void;
}) {
  const [fields, setFields] = React.useState(initialValue);
  const formId = React.useId();
  const updateText = (
    field: "destinationMunicipality" | "destinationDepartment",
    value: string,
  ) => setFields((current) => ({ ...current, [field]: value }));
  const updateNumber = (
    field:
      | "packageWeightGrams"
      | "minWeightGrams"
      | "maxWeightGrams"
      | "cost"
      | "marginPercent",
    value: string,
  ) =>
    setFields((current) => ({
      ...current,
      [field]: value === "" ? 0 : Number(value),
    }));

  return (
    <form
      id={formId}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(fields);
      }}
    >
      {(
        [
          ["destinationMunicipality", "Municipio de destino"],
          ["destinationDepartment", "Departamento de destino"],
        ] as const
      ).map(([field, label]) => (
        <div key={field} className="space-y-1.5">
          <Label htmlFor={`${formId}-${field}`}>{label}</Label>
          <Input
            id={`${formId}-${field}`}
            value={fields[field] || ""}
            onChange={(event) => updateText(field, event.target.value)}
            minLength={2}
            maxLength={100}
            required
            className="min-h-11"
          />
        </div>
      ))}
      {(
        [
          ["packageWeightGrams", "Peso estimado del empaque (g)", 0, 10000],
          ["minWeightGrams", "Peso mínimo (gramos)", 1, 100000],
          ["maxWeightGrams", "Peso máximo (gramos)", 1, 100000],
          ["cost", "Tarifa base consultada (COP)", 1, 100000000],
          ["marginPercent", "Margen de seguridad (%)", 1, 100],
        ] as const
      ).map(([field, label, min, max]) => (
        <div key={field} className="space-y-1.5">
          <Label htmlFor={`${formId}-${field}`}>{label}</Label>
          <Input
            id={`${formId}-${field}`}
            type="number"
            min={min}
            max={max}
            step={1}
            value={fields[field]}
            onChange={(event) => updateNumber(field, event.target.value)}
            required
            className="min-h-11"
          />
        </div>
      ))}
      <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2 lg:col-span-3">
        <input
          type="checkbox"
          checked={fields.active}
          onChange={(event) =>
            setFields((current) => ({
              ...current,
              active: event.target.checked,
            }))
          }
          className="size-4"
        />
        Tarifa activa para cotizar
      </label>
      <Button
        type="submit"
        disabled={saving}
        className="min-h-11 sm:col-span-2 lg:col-span-3 lg:w-fit"
      >
        {saving ? "Guardando..." : submitLabel}
      </Button>
    </form>
  );
}

export function ShippingRates() {
  const utils = api.useUtils();
  const { data: rates, isLoading, error } = api.shipping.getRates.useQuery();
  const createRate = api.shipping.createRate.useMutation({
    onSuccess: async () => {
      toast.success("Tarifa de envío creada.");
      await utils.shipping.getRates.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });
  const updateRate = api.shipping.updateRate.useMutation({
    onSuccess: async () => {
      toast.success("Tarifa de envío actualizada.");
      await utils.shipping.getRates.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });
  const deleteRate = api.shipping.deleteRate.useMutation({
    onSuccess: async () => {
      toast.success("Tarifa eliminada.");
      await utils.shipping.getRates.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });

  return (
    <div className="space-y-8">
      <section className="space-y-4 rounded-xl border p-4 sm:p-6">
        <div>
          <h2 className="text-xl font-semibold">Añadir tarifa</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Configura tarifas de Inter Rapidísimo desde Medellín. Ingresa el
            valor real consultado con la transportadora; el margen protege
            contra diferencias de peso, empaque y tarifa, y se muestra como un
            precio estimado al cliente. Sin una tarifa y pesos configurados no
            se habilita el pago.
          </p>
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm leading-6">
          Origen fijo: Medellín, Antioquia · Transportadora: Inter Rapidísimo.
          El 20% de margen inicial es configurable en cada rango. El peso
          cotizado suma el estimado de las prendas y el empaque.
        </p>
        <RateForm
          initialValue={emptyRate}
          submitLabel="Crear tarifa"
          saving={createRate.isPending}
          onSubmit={(value) => createRate.mutate(value)}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Rangos por destino y peso</h2>
        {isLoading && <p role="status">Cargando tarifas...</p>}
        {error && (
          <p role="alert" className="text-red-700">
            No fue posible cargar las tarifas: {error.message}
          </p>
        )}
        {rates?.length === 0 && (
          <p className="rounded-xl border border-dashed p-6 text-sm leading-6">
            Aún no hay tarifas configuradas. El envío no estará disponible
            durante el checkout hasta registrar costos reales.
          </p>
        )}
        {rates?.map((rate) => (
          <article
            key={rate.id}
            className="space-y-4 rounded-xl border p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">
                  Inter Rapidísimo · Medellín → {rate.destinationMunicipality},{" "}
                  {rate.destinationDepartment}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {rate.active ? "Activa" : "Inactiva"} · Base{" "}
                  {formatCOP(rate.cost)} + {rate.marginPercent}% ={" "}
                  {formatCOP(Math.ceil(rate.cost * (1 + rate.marginPercent / 100)))}{" "}
                  estimado · Empaque {rate.packageWeightGrams} g
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={deleteRate.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `¿Eliminar la tarifa para ${rate.destinationMunicipality}?`,
                    )
                  ) {
                    deleteRate.mutate(rate.id);
                  }
                }}
              >
                Eliminar
              </Button>
            </div>
            <RateForm
              initialValue={toFields(rate)}
              submitLabel="Guardar cambios"
              saving={updateRate.isPending}
              onSubmit={(value) =>
                updateRate.mutate({ id: rate.id, ...value })
              }
            />
          </article>
        ))}
      </section>
    </div>
  );
}
